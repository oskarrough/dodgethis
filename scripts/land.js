// bun run land [--dry-run] [change…] — put your committed changes on main, checked and tested.
// Rebases your changes onto main@origin, runs check and test on exactly that commit in a throwaway
// git worktree (other edits in the checkout cannot colour the result), and pushes without force: the
// server refuses anything but a step forward. It stops if other work sits under or on your changes.
// With no change named it lands @-, if that is the only one waiting.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

function sh(command, { cwd = root, quiet = true, ok = false, timeout = 100_000 } = {}) {
	const p = Bun.spawnSync(command, {
		cwd,
		stdout: quiet ? 'pipe' : 'inherit',
		stderr: quiet ? 'pipe' : 'inherit',
		timeout,
	})
	const out = p.stdout?.toString().trim() ?? ''
	if (p.exitCode !== 0 && !ok)
		throw new Error(`${command.join(' ')} failed\n${p.stderr?.toString().trim() ?? ''}\n${out}`)
	return ok ? p.exitCode === 0 : out
}

const log = (revset, template = 'commit_id ++ "\\n"') =>
	sh(['jj', 'log', '-r', revset, '--reversed', '--no-graph', '-T', template])
		.split('\n')
		.filter(Boolean)
const title = 'change_id.short(8) ++ " " ++ description.first_line() ++ "\\n"'
const union = (ids) => ids.join('|')

// The changes to land, oldest first.
function chosen(names) {
	if (!names.length) {
		// Change ids, which still name your work after the rebase; commit ids would not.
		const waiting = log('(main@origin..@-) ~ empty()', 'change_id ++ "\\n"')
		if (!waiting.length)
			throw new Error('Nothing to land. Commit first: jj commit -m "…" -- <paths>')
		if (waiting.length > 1)
			throw new Error(
				`Several changes are waiting and some may not be yours. Name the ones to land:\n${log(union(waiting), title).join('\n')}`,
			)
		return waiting
	}
	const ids = log(union(names.map((name) => `(${name})`)), 'change_id ++ "\\n"')
	const waiting = new Set(log('main@origin..all()', 'change_id ++ "\\n"'))
	for (const id of ids) {
		const [line] = log(id, title)
		if (!waiting.has(id)) throw new Error(`Already on main: ${line}`)
		if (log(`${id} & description(exact:"")`).length) throw new Error(`No description: ${line}`)
		if (log(`${id} & (conflicts() | merges() | empty())`).length)
			throw new Error(`Conflicted, empty or a merge: ${line}`)
	}
	return ids
}

// Only your changes may move: nothing unnamed between them and main, nothing but @ on top.
function alone(ids) {
	const set = union(ids)
	for (const [where, revset] of [
		['under', `(main@origin..(${set})) ~ (${set}) ~ ::main@origin`],
		['on top of', `(${set}):: ~ (${set}) ~ @`],
	]) {
		const others = log(revset, title)
		if (others.length)
			throw new Error(
				`Other work sits ${where} your changes. Name it too if it is yours, or move yours clear of it:\n${others.join('\n')}`,
			)
	}
}

// Moves your changes (and @, if it sits on them) onto main@origin, or back where they were on conflict.
function rebase(ids) {
	const set = union(ids)
	const root = `roots(${set})`
	const [under] = log(`parents(${root})`)
	sh(['jj', 'rebase', '-s', root, '-d', 'main@origin'])
	const clashed = log(`${root}:: & conflicts()`, title)
	if (!clashed.length) return under
	sh(['jj', 'rebase', '-s', root, '-d', under])
	throw new Error(
		`CONFLICT with main in:\n${clashed.join('\n')}\nNothing was pushed and your changes are where they were. Rebase onto main@origin, resolve and land again.`,
	)
}

const remoteHead = () => sh(['git', 'ls-remote', 'origin', 'refs/heads/main']).split('\t')[0]

function land(args) {
	const dry = args.includes('--dry-run')
	sh(['jj', 'git', 'fetch'])
	const ids = chosen(args.filter((a) => a !== '--dry-run'))
	const set = union(ids)
	const scratch = mkdtempSync(join(tmpdir(), 'dodgethis-land-'))
	const tree = join(scratch, 'tree')
	try {
		sh(['git', 'worktree', 'add', '--quiet', '--detach', tree, 'origin/main'])
		for (let attempt = 1; attempt <= 3; attempt++) {
			sh(['jj', 'git', 'fetch'])
			alone(ids)
			const [head] = log('main@origin')
			const under = rebase(ids)
			const [tip] = log(`heads(${set})`)
			sh(['git', 'checkout', '--quiet', '--detach', tip], { cwd: tree })
			sh(['bun', 'install', '--frozen-lockfile', '--silent'], { cwd: tree })
			for (const step of ['check', 'test']) sh(['bun', 'run', step], { cwd: tree, quiet: false })
			const list = log(set, title).join('\n')
			if (dry) {
				sh(['jj', 'rebase', '-s', `roots(${set})`, '-d', under])
				console.log(`Would land on ${head.slice(0, 8)}:\n${list}`)
				return
			}
			if (log(`heads(${set})`)[0] !== tip)
				throw new Error('Your changes were edited while testing; nothing landed. Run it again.')
			const push = ['git', 'push', '--no-verify', 'origin', `${tip}:refs/heads/main`]
			const pushed = Bun.spawnSync(push, { cwd: tree, timeout: 60_000 })
			if (pushed.exitCode !== 0) {
				if (remoteHead() === head)
					throw new Error(
						`The push was refused; nothing landed.\n${pushed.stderr.toString().trim()}`,
					)
				console.log('main moved while testing; going again on the new head')
				continue
			}
			sh(['jj', 'git', 'fetch'])
			if (!log(`${tip} & ::main@origin`).length)
				throw new Error(`Pushed ${tip.slice(0, 8)} but main@origin does not contain it!`)
			// An empty @ elsewhere moves up to the landed result.
			if (!log(`${tip}::@`).length && log('@ & empty() & description(exact:"")').length)
				sh(['jj', 'new', 'main@origin'])
			console.log(`Landed ${tip.slice(0, 8)} on main:\n${list}`)
			return
		}
		throw new Error('main moved three times while testing; nothing landed. Run it again.')
	} finally {
		sh(['git', 'worktree', 'remove', '--force', tree], { ok: true })
		rmSync(scratch, { recursive: true, force: true })
	}
}

try {
	land(Bun.argv.slice(2))
} catch (error) {
	console.error(`land: ${error.message}`)
	process.exit(1)
}
