// bun run live [change] — wait until the live site has your change (default @-, the one you just landed).
// Reads the commit the site was built from out of its own scripts, so nobody greps bundles for a word.
// Exit 0: live. Exit 1: not within the wait. A later commit on top of yours counts as live too.
import { join } from 'node:path'

const SITE = 'https://ekko.0sk.ar'
const WAIT = 100 // seconds, under an agent's two-minute call
const SURE = 2 // reads in a row, since a deploy can flicker back to the old build while it spreads

const root = join(import.meta.dir, '..')
function jj(...args) {
	const p = Bun.spawnSync(['jj', '--ignore-working-copy', ...args], { cwd: root, stderr: 'pipe' })
	return {
		ok: p.exitCode === 0,
		out: p.stdout.toString().trim(),
		error: p.stderr.toString().trim(),
	}
}

const text = async (path) => {
	const response = await fetch(`${SITE}/${path}`, {
		cache: 'no-store',
		signal: AbortSignal.timeout(10_000),
	})
	if (!response.ok) throw new Error(`${path || 'the page'} answered ${response.status}`)
	return response.text()
}

async function liveCommit() {
	const page = await text('')
	const files = [...new Set(page.match(/assets\/[^"]+\.js/g) ?? [])]
	// The commit is a constant in the telemetry chunk; the others are only read if it has moved.
	files.sort((a, b) => b.includes('telemetry') - a.includes('telemetry'))
	for (const file of files) {
		const found = (await text(file)).match(/[`"']([0-9a-f]{40})[`"']/)
		if (found) return found[1]
	}
	throw new Error('no commit id in the live scripts')
}

const wanted = Bun.argv[2] ?? '@-'
if (wanted === '--help' || wanted === '-h') {
	console.log(`Usage: bun run live [change]
Wait up to ${WAIT} seconds for ${SITE} to include a jj change (default @-).
Exit 0 when live, 1 otherwise.`)
	process.exit(0)
}
const target = jj('log', '--no-graph', '-r', wanted, '-T', 'commit_id ++ "\\n"')
if (!target.ok || !/^[0-9a-f]{40}$/.test(target.out)) {
	console.error(`live: "${wanted}" is not one change${target.error ? `: ${target.error}` : ''}`)
	process.exit(1)
}

function has(commit) {
	const query = ['log', '--no-graph', '-r', `${target.out} & ::${commit}`, '-T', 'commit_id']
	let found = jj(...query)
	if (!found.ok) {
		jj('git', 'fetch')
		found = jj(...query)
	}
	return found.ok && found.out === target.out
}

const short = target.out.slice(0, 8)
const started = Date.now()
let sure = 0
let last = 'nothing read yet'
while (Date.now() - started < WAIT * 1000) {
	try {
		const commit = await liveCommit()
		last = `the site is on ${commit.slice(0, 8)}`
		sure = has(commit) ? sure + 1 : 0
	} catch (error) {
		last = error.message
		sure = 0
	}
	if (sure >= SURE) {
		console.log(
			`live: ${short} is on the site after ${Math.round((Date.now() - started) / 1000)} s (${last})`,
		)
		process.exit(0)
	}
	await Bun.sleep(sure ? 1500 : 5000)
}
console.error(
	`live: ${short} is not on the site after ${WAIT} s; ${last}. Do other work and run it again.`,
)
process.exit(1)
