// Shared browser-capture plumbing for shot.js and cast.js: a few slots, one agent-browser session, one match boot.
// Every capture takes one of SLOTS locks (flock, so a crashed holder frees it by dying), waits a minute at most
// and then says so, rather than leaving an agent stuck in a queue. Wrap other browser work the same way:
//   bun run capture -- <command…>     bun run capture --status
// A wrapped command draws on the GPU, gets a session of its own if it names none, and is stopped after three minutes.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const SLOTS = [1, 2, 3].map((n) => `/tmp/dodgethis-capture-${n}`)
const root = join(import.meta.dir, '..')

const alive = (pid) => {
	try {
		process.kill(pid, 0)
		return true
	} catch {
		return false
	}
}
function holder(slot) {
	try {
		const info = JSON.parse(readFileSync(`${slot}.holder`, 'utf8'))
		return alive(info.pid) ? info : null
	} catch {
		return null
	}
}
// Holders written before `started` was recorded only carry a UTC clock time.
function startedAt(info) {
	if (info.started != null && Number.isFinite(Number(info.started))) return Number(info.started)
	const match = /^(\d\d):(\d\d):(\d\d)Z$/.exec(info.since ?? '')
	if (!match) return null
	const now = new Date()
	let epoch =
		Date.UTC(
			now.getUTCFullYear(),
			now.getUTCMonth(),
			now.getUTCDate(),
			+match[1],
			+match[2],
			+match[3],
		) / 1000
	if (epoch > now.getTime() / 1000 + 60) epoch -= 86400
	return epoch
}
const duration = (seconds) =>
	seconds < 60
		? `${seconds}s`
		: `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`
const describe = (info) => {
	if (!info) return 'nobody'
	const since = startedAt(info)
	const age = since == null ? null : duration(Math.max(0, Math.round(Date.now() / 1000 - since)))
	return `${info.command} (${age == null ? '' : `for ${age}, `}since ${info.since}, pid ${info.pid})`
}

// Re-runs the calling script under the lock unless it already holds it, then exits with its status.
// Call first in a script. DT_CAPTURE_WAIT is the longest wait in seconds (default 60).
export function holdCaptureLock(script = process.argv[1]) {
	if (process.env.DT_CAPTURE_LOCKED !== '1')
		process.exit(runLocked([process.execPath, script, ...Bun.argv.slice(2)]))
}

// Runs a command in a free slot, leaving a note of who holds it, and exits with its status.
// wait, in seconds, defaults to DT_CAPTURE_WAIT or 60.
export function runLocked(
	command,
	env = {},
	{ wait = Number(process.env.DT_CAPTURE_WAIT ?? 60), retry = true } = {},
) {
	const note =
		'printf \'{"pid":%s,"command":"%s","since":"%s","started":%s}\' "$$" "$DT_CAPTURE_NOTE" "$(date -u +%H:%M:%S)Z" "$(date +%s)" > "$DT_CAPTURE_HOLDER"; ' +
		'"$@"; code=$?; rm -f "$DT_CAPTURE_HOLDER"; exit $code'
	const label = command.map((part) => part.split('/').pop()).join(' ')
	const giveUp = Date.now() + wait * 1000
	for (let told = false; ; Bun.sleepSync(1000)) {
		for (const slot of SLOTS) {
			const child = Bun.spawnSync(
				// -o: a browser left open by the command must not keep the slot after it ends.
				['flock', '-n', '-o', '-E', '200', `${slot}.lock`, 'sh', '-c', note, 'sh', ...command],
				{
					stdio: ['inherit', 'inherit', 'inherit'],
					env: {
						...process.env,
						...env,
						DT_CAPTURE_LOCKED: '1',
						DT_CAPTURE_HOLDER: `${slot}.holder`,
						DT_CAPTURE_NOTE: label.replace(/["\\]/g, "'").slice(0, 120),
					},
				},
			)
			if (child.exitCode !== 200) return child.exitCode ?? 1
		}
		if (!told && wait > 0) console.error(`all browser slots busy; waiting up to ${wait}s`)
		told = true
		if (Date.now() >= giveUp) {
			const held = SLOTS.map((slot, index) => {
				const info = holder(slot)
				return `slot ${index + 1}: ${info ? describe(info) : 'held by an unmarked process'}`
			}).join('; ')
			console.error(
				`nothing was run: ${
					wait > 0 ? `no browser slot came free in ${wait}s` : 'all browser slots are busy'
				}; ${held}${retry ? '; run the same command again.' : '.'}`,
			)
			return 200
		}
	}
}

export function run(cmd, args, { quiet = false, env } = {}) {
	const p = Bun.spawnSync([cmd, ...args], { stdout: 'pipe', stderr: 'pipe', env })
	const text = p.stdout.toString().trim()
	if (p.exitCode !== 0 && !quiet)
		throw new Error(`${cmd} ${args[0]}: ${p.stderr.toString().trim() || text}`)
	return text
}

// WSLg exposes the Windows GPU through GL. Asking for Vulkan there can silently pick SwiftShader.
export function chromeArgs({ remoteWsl = false, checkout = false, uncapped = false } = {}) {
	const wsl = remoteWsl || existsSync('/dev/dxg')
	let args = `--enable-gpu,--use-angle=${wsl ? 'gl' : 'vulkan'},--ignore-gpu-blocklist`
	if (wsl) {
		// Keep the WSL play workaround confined to the server we start, never arbitrary URLs.
		if (checkout) args += ',--disable-gpu-sandbox,--disable-gpu-watchdog'
		args += ',--disable-gpu-compositing'
	}
	if (uncapped) args += ',--disable-gpu-vsync,--disable-frame-rate-limit'
	return args
}
export const GPU_ARGS = chromeArgs()
export const UNCAPPED_ARGS = chromeArgs({ uncapped: true })

// Mute the device, not the page: Web Audio analysers must still see the mix.
// agent-browser splits on newlines or commas before flags, not commas inside a value.
export function safeChromeArgs(args = process.env.AGENT_BROWSER_ARGS ?? '') {
	const custom = args
		.split(/\n|,(?=\s*-)/)
		.map((arg) => arg.trim())
		.filter(
			(arg) =>
				arg.startsWith('-') &&
				arg !== '--' &&
				!/^-{1,2}(?:mute-audio|password-store)(?:[=\s]|$)/.test(arg),
		)
	return ['--mute-audio', '--password-store=basic', ...custom].join(',')
}

// Explicit CLI flags take precedence over the environment.
function protectLaunchFlags(args) {
	for (const [i, arg] of args.entries()) {
		if (arg === '--args' && args[i + 1] != null) args[i + 1] = safeChromeArgs(args[i + 1])
		if (arg.startsWith('--args=')) args[i] = `--args=${safeChromeArgs(arg.slice(7))}`
	}
}

// Any command can restart a lost browser, including diagnostics after a failed capture.
export function browserSession(name, { args } = {}) {
	const session = `${name}-${process.pid}`
	const env = { ...process.env, AGENT_BROWSER_ARGS: safeChromeArgs(args) }
	const agent = (rest, quiet = false) =>
		run('agent-browser', ['--session', session, ...rest], { quiet, env })
	const browser = (...rest) => {
		protectLaunchFlags(rest)
		return agent(rest)
	}
	// A page-side throw comes back as its own message and stack, not agent-browser's JSON around it.
	const evaluate = (js) => {
		let text
		try {
			text = agent(['--json', 'eval', js])
		} catch (error) {
			text = error.message.slice(error.message.indexOf('{'))
		}
		const reply = JSON.parse(text)
		if (!reply.success)
			throw new Error(String(reply.error).replace(/^Evaluation error: (\w*Error: )?/, ''))
		return reply.data?.result
	}
	return {
		session,
		browser,
		evaluate,
		errors: () => agent(['errors'], true),
		console: () => agent(['console'], true),
		close: () => agent(['close'], true),
	}
}

// The shared dev server's URL, started if needed.
export const devServer = () => run('sh', [join(root, 'scripts/dev-agent.sh')])

// Waits for a match to land: the HUD is up and the descent over.
export function waitForMatch({ browser }) {
	browser(
		'wait',
		'--timeout',
		'90000',
		'--fn',
		"window.dt?.screen()==='match' && !document.querySelector('.moba-front')",
	)
	browser('wait', '1500')
}

// Opens `page` at 1600×900 and waits for the match to land (retries once); the HUD is up and the descent over.
export function bootMatch({ browser }, page, { width = 1600, height = 900 } = {}) {
	const boot = () => {
		browser('set', 'viewport', String(width), String(height))
		browser('open', page)
		waitForMatch({ browser })
	}
	try {
		boot()
	} catch (error) {
		console.error(`boot failed, retrying once: ${error.message}`)
		boot()
	}
}

if (import.meta.main) {
	const args = Bun.argv.slice(2).filter((argument) => argument !== '--')
	if (args[0] === '--status') {
		for (const slot of SLOTS) console.log(describe(holder(slot)))
	} else if (!args.length) {
		console.error('usage: bun run capture -- <command…> | bun run capture --status')
		process.exit(1)
	} else {
		const session = process.env.AGENT_BROWSER_SESSION ?? `capture-${process.pid}`
		if (args[0].split('/').pop() === 'agent-browser') protectLaunchFlags(args)
		const env = {
			AGENT_BROWSER_SESSION: session,
			AGENT_BROWSER_ARGS: safeChromeArgs(process.env.AGENT_BROWSER_ARGS ?? GPU_ARGS),
		}
		const code = runLocked(['timeout', '-k', '5', '180', ...args], env)
		if (code === 124) console.error('capture stopped after 180s; split it into shorter runs')
		if (code !== 200)
			run('agent-browser', ['--session', session, 'close'], {
				quiet: true,
				env: { ...process.env, ...env },
			})
		process.exit(code)
	}
}
