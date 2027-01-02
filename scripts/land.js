// bun run land [--dry-run] [change…] — put your committed changes on main, checked and tested.
// Rebases your changes onto main@origin, runs check and test on exactly that commit in a throwaway
// git worktree (other edits in the checkout cannot colour the result), and pushes without force: the
// server refuses anything but a step forward. It stops if other work sits under or on your changes.
// With no change named it lands @-, if that is the only one waiting.
import { spawn } from 'node:child_process'
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

const root = process.env.LAND_ROOT ?? join(import.meta.dir, '..')
// On disk: a landing installs a whole node_modules, and /tmp is memory with a small quota.
const scratches = join(homedir(), '.cache/dodgethis-land')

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
// All checkouts share one repo, and two fetches at the same moment can't both write its refs.
function fetch() {
	for (let attempt = 1; attempt < 5; attempt++) {
		if (sh(['jj', 'git', 'fetch'], { ok: true })) return
		Bun.sleepSync(attempt * 500 + Math.random() * 1000)
	}
	sh(['jj', 'git', 'fetch'])
}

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
	if (!ids.length) throw new Error('No matching changes to land.')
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

// A detached worker survives SIGKILL of its supervisor. Even older supervisors put
// their PID in the scratch name; a reparented worker must never push.
function requireSupervisor() {
	if (!basename(process.env.LAND_SCRATCH).startsWith(`${process.ppid}-`))
		throw new Error('Landing supervisor exited; cancelling.')
}

// Lock the directory shared by all workspaces. flock takes the worker's open descriptor
// as stdin; the kernel keeps the lock until this worker exits, even on cancellation.
function reserveLanding(names) {
	const repo = openSync(sh(['jj', 'git', 'root']), 'r')
	let pinned
	for (;;) {
		// Bound the lifetime of a waiting flock if the worker is killed outright.
		const p = Bun.spawnSync(['flock', '-w', pinned ? '2' : '0', '-E', '200', '0'], { stdin: repo })
		requireSupervisor()
		if (p.exitCode === 0) return pinned ?? names
		if (p.exitCode !== 200) throw new Error(`Cannot lock the repo: ${p.stderr.toString().trim()}`)
		if (!pinned) {
			// Resolve moving names like @- before waiting. Recheck the IDs after fetching.
			pinned = chosen(names)
			console.log('Waiting for another landing in this repo.')
		}
	}
}

function land(args) {
	const dry = args.includes('--dry-run')
	const names = dry ? args.filter((a) => a !== '--dry-run') : reserveLanding(args)
	fetch()
	const ids = chosen(names)
	const set = union(ids)
	const tree = join(process.env.LAND_SCRATCH, `tree-${process.pid}`)
	sh(['git', 'worktree', 'add', '--quiet', '--detach', tree, 'origin/main'])
	for (let attempt = 1; attempt <= 3; attempt++) {
		fetch()
		alone(ids)
		const [head] = log('main@origin')
		const under = rebase(ids)
		const [tip] = log(`heads(${set})`)
		sh(['git', 'checkout', '--quiet', '--detach', tip], { cwd: tree })
		sh(['bun', 'install', '--frozen-lockfile', '--silent'], { cwd: tree })
		for (const step of ['check', 'test']) {
			if (!dry) requireSupervisor()
			sh(['bun', 'run', step], { cwd: tree, quiet: false })
		}
		const list = log(set, title).join('\n')
		if (dry) {
			sh(['jj', 'rebase', '-s', `roots(${set})`, '-d', under])
			console.log(`Would land on ${head.slice(0, 8)}:\n${list}`)
			return
		}
		if (log(`heads(${set})`)[0] !== tip)
			throw new Error('Your changes were edited while testing; nothing landed. Run it again.')
		const push = ['git', 'push', '--no-verify', 'origin', `${tip}:refs/heads/main`]
		requireSupervisor()
		const pushed = Bun.spawnSync(push, { cwd: tree, timeout: 60_000 })
		if (pushed.exitCode !== 0) {
			// Somebody else's push can be in flight before main has moved: that is a race too.
			const why = pushed.stderr.toString().trim()
			if (remoteHead() === head && !/non-fast-forward|fetch first|cannot lock ref/.test(why))
				throw new Error(`The push was refused; nothing landed.\n${why}`)
			console.log('main moved while testing; going again on the new head')
			continue
		}
		fetch()
		if (!log(`${tip} & ::main@origin`).length)
			throw new Error(`Pushed ${tip.slice(0, 8)} but main@origin does not contain it!`)
		// The shared checkout has its own guard below.
		if (
			!log(`${tip}::@`).length &&
			log('@ & empty() & description(exact:"") ~ present(default@)').length
		)
			sh(['jj', 'new', 'main@origin'])
		console.log(
			`Landed ${tip.slice(0, 8)} on main:\n${list}\nTo test it on the live site: bun run live ${tip.slice(0, 8)}`,
		)
		updateSharedCheckout(tip)
		return
	}
	throw new Error('main moved three times while testing; nothing landed. Run it again.')
}

function updateSharedCheckout(tip) {
	try {
		if (!log(`present(default@) ~ ${tip}::`).length) return
		if (!log('@ & default@').length) {
			const cwd = sh(['jj', 'workspace', 'root', '--name', 'default'])
			// Check inside jj new, after it snapshots local edits. No matching destination
			// means no checkout. The single parent must already be on main.
			const clean = '@ & default@ & empty() & description(exact:"") ~ merges()'
			const target = `main@origin & descendants(parents(${clean}))`
			if (sh(['jj', 'new', target], { cwd, ok: true })) return
		}
	} catch {
		// A failed local update must not turn a successful push into a failed landing.
	}
	console.warn(`Shared checkout not updated to ${tip.slice(0, 8)}. Use the live site, not :5173.`)
}

const alive = (pid) => {
	try {
		process.kill(pid, 0)
		return true
	} catch {
		return false
	}
}

function discard(scratch) {
	for (const name of readdirSync(scratch))
		if (name.startsWith('tree-'))
			sh(['git', 'worktree', 'remove', '--force', join(scratch, name)], { ok: true })
	rmSync(scratch, { recursive: true, force: true })
}

// A checkout that is behind has an old copy of this script, with old bugs, so main's copy does the
// work, unless the changes here are to the script itself. The copy is told it is the worker
// (LAND_SCRATCH) and so cannot hand over again.
function script(scratch) {
	fetch()
	const latest = sh(['jj', 'file', 'show', '-r', 'main@origin', 'root:scripts/land.js'])
	if (!latest.includes('LAND_SCRATCH') || latest === readFileSync(import.meta.path, 'utf8').trim())
		return import.meta.path
	if (log('(main@origin..@) & files(root:"scripts/land.js")').length) return import.meta.path
	console.log('This checkout has an old land; running the one on main.')
	const copy = join(scratch, 'land.js')
	writeFileSync(copy, `${latest}\n`)
	return copy
}

// The work happens in a child, so this process stays free to stop it and clear up after it.
async function supervise(args) {
	mkdirSync(scratches, { recursive: true })
	for (const name of readdirSync(scratches)) {
		// Left by a landing that was killed outright.
		const pid = Number(name.split('-')[0])
		if (pid && !alive(pid) && existsSync(join(scratches, name))) discard(join(scratches, name))
	}
	const scratch = mkdtempSync(join(scratches, `${process.pid}-`))
	try {
		const child = spawn(process.execPath, [script(scratch), ...args], {
			env: { ...process.env, LAND_ROOT: root, LAND_SCRATCH: scratch },
			stdio: 'inherit',
			detached: true,
		})
		for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
			process.on(signal, () => {
				try {
					process.kill(-child.pid, 'SIGTERM')
				} catch {}
			})
		return await new Promise((done) => child.on('exit', (code) => done(code ?? 1)))
	} finally {
		discard(scratch)
	}
}

try {
	const args = Bun.argv.slice(2)
	if (args.includes('--help') || args.includes('-h')) {
		console.log(`Usage: bun run land [--dry-run] [change…]
Rebase committed changes onto main, run checks and tests, then push.
Without names, land the only change waiting below the working copy.
  --dry-run   Check and test without pushing.
  -h, --help  Show this help.`)
	} else if (process.env.LAND_SCRATCH) land(args)
	else process.exit(await supervise(args))
} catch (error) {
	console.error(`land: ${error.message}`)
	process.exit(1)
}
