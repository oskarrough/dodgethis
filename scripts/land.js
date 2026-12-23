// bun run land [--dry-run] [change…] — put your committed changes on main, checked and tested.
// Copies the changes onto main@origin in a throwaway git worktree, so nothing of yours or anyone
// else's is rewritten on the way, runs check and test there, and pushes without force: the server
// refuses anything but a step forward. With no change named it lands @-, if that is the only one waiting.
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
		const waiting = log('(main@origin..@-) ~ empty()')
		if (!waiting.length)
			throw new Error('Nothing to land. Commit first: jj commit -m "…" -- <paths>')
		if (waiting.length > 1)
			throw new Error(
				`Several changes are waiting and some may not be yours. Name the ones to land:\n${log(union(waiting), title).join('\n')}`,
			)
		return waiting
	}
	const ids = log(union(names.map((name) => `(${name})`)))
	const waiting = new Set(log('main@origin..all()'))
	for (const id of ids) {
		const [line] = log(id, title)
		if (!waiting.has(id)) throw new Error(`Already on main: ${line}`)
		if (log(`${id} & description(exact:"")`).length) throw new Error(`No description: ${line}`)
		if (log(`${id} & (conflicts() | merges() | empty())`).length)
			throw new Error(`Conflicted, empty or a merge: ${line}`)
	}
	return ids
}

function copyOnto(tree, head, ids) {
	sh(['git', 'reset', '--hard', '--quiet', head], { cwd: tree })
	for (const id of ids) {
		if (sh(['git', 'cherry-pick', '--allow-empty', id], { cwd: tree, ok: true })) continue
		const files = sh(['git', 'diff', '--name-only', '--diff-filter=U'], { cwd: tree })
		throw new Error(
			`CONFLICT landing ${log(id, title)[0]}\n${files}\nNothing was pushed or changed. Rebase your change onto main@origin, resolve it and land again.`,
		)
	}
}

const remoteHead = () => sh(['git', 'ls-remote', 'origin', 'refs/heads/main']).split('\t')[0]

// Drop the originals now that main has their copies, but only when nothing else sits on them.
function tidy(ids, landed) {
	const set = union(ids)
	const others = log(`(${set}):: ~ (${set}) ~ @`)
	if (others.length) return 'Other work sits on your old changes, so they were left where they are.'
	const under = log('@-')[0]
	if (ids.includes(under)) {
		if (log(`(main@origin..@-) ~ (${set}) ~ empty()`).length)
			return 'Your checkout holds other unlanded changes, so it was left where it is.'
		sh(['jj', 'rebase', '-s', '@', '-d', landed])
		if (log('@ & conflicts()').length) {
			sh(['jj', 'rebase', '-s', '@', '-d', under])
			return 'Uncommitted edits here clash with main, so this checkout was left where it was.'
		}
	} else if (log(`(${set}):: & @`).length) return 'Your old changes were left where they are.'
	sh(['jj', 'abandon', set])
	return under === log('@-')[0] ? '' : 'This checkout now sits on the new main.'
}

function land(args) {
	const dry = args.includes('--dry-run')
	sh(['jj', 'git', 'fetch'])
	const ids = chosen(args.filter((a) => a !== '--dry-run'))
	const scratch = mkdtempSync(join(tmpdir(), 'dodgethis-land-'))
	const tree = join(scratch, 'tree')
	try {
		sh(['git', 'worktree', 'add', '--quiet', '--detach', tree, 'origin/main'])
		for (let attempt = 1; attempt <= 3; attempt++) {
			const head = remoteHead()
			sh(['git', 'fetch', '--quiet', 'origin', 'main'])
			copyOnto(tree, head, ids)
			sh(['bun', 'install', '--frozen-lockfile', '--silent'], { cwd: tree })
			for (const step of ['check', 'test']) sh(['bun', 'run', step], { cwd: tree, quiet: false })
			const landed = sh(['git', 'rev-parse', 'HEAD'], { cwd: tree })
			if (remoteHead() !== head) {
				console.log('main moved while testing; going again on the new head')
				continue
			}
			if (dry) {
				console.log(`Would land on ${head.slice(0, 8)}:\n${log(union(ids), title).join('\n')}`)
				return
			}
			if (
				!sh(['git', 'push', '--no-verify', 'origin', 'HEAD:refs/heads/main'], {
					cwd: tree,
					ok: true,
				})
			) {
				if (remoteHead() === head) throw new Error('The push was refused; nothing landed.')
				continue
			}
			sh(['jj', 'git', 'fetch'])
			if (!log(`${landed} & ::main@origin`).length)
				throw new Error(`Pushed ${landed.slice(0, 8)} but main@origin does not contain it!`)
			console.log(`Landed ${landed.slice(0, 8)} on main:\n${log(union(ids), title).join('\n')}`)
			console.log(tidy(ids, landed))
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
