// The browser half of `bun run play` (play-link.js). It imports nothing from the repo, so it can also
// be piped to another machine: `bun - <job> < scripts/play-browser.js`. Prints one JSON line.
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const job = JSON.parse(Buffer.from(process.argv.at(-1), 'base64').toString())
const session = `play-${process.pid}`
const end = Date.now() + job.seconds * 1000
const report = { shots: [], evals: [], errors: [], frames: null, renderer: null, failed: null }

async function agent(args, { limit = end - Date.now() } = {}) {
	if (limit <= 0) throw new Error(`out of time after ${job.seconds}s`)
	const child = Bun.spawn(['agent-browser', '--session', session, ...args], {
		stdout: 'pipe',
		stderr: 'pipe',
		timeout: limit,
		killSignal: 'SIGKILL',
	})
	const [out, err, code] = await Promise.all([
		new Response(child.stdout).text(),
		new Response(child.stderr).text(),
		child.exited,
	])
	if (Date.now() >= end && code !== 0) throw new Error(`out of time after ${job.seconds}s`)
	if (code !== 0 && !args.includes('--json')) throw new Error(`${args[0]}: ${err.trim() || out}`)
	return out.trim()
}

async function evaluate(js) {
	const reply = JSON.parse(await agent(['--json', 'eval', js]))
	if (!reply.success) throw new Error(String(reply.error).split('\n')[0])
	return reply.data?.result
}

const sleep = (seconds) => {
	if (Date.now() + seconds * 1000 > end) throw new Error(`out of time after ${job.seconds}s`)
	return Bun.sleep(seconds * 1000)
}

async function until(js) {
	while (!(await evaluate(`Boolean(${js})`).catch(() => false))) await sleep(0.2)
}

let dir
async function shoot(name) {
	const file = join(dir, `${name}.jpg`)
	await evaluate('window.__play && (__play.on = false)')
	for (const quality of [85, 65, 40]) {
		await agent([
			'screenshot',
			'--screenshot-format',
			'jpeg',
			'--screenshot-quality',
			`${quality}`,
			file,
		])
		if ((await stat(file)).size < 500_000) break
	}
	await evaluate('window.__play && (__play.on = true, __play.last = 0)')
	report.shots.push({ name, data: (await readFile(file)).toString('base64') })
}

// A real finger, sent as the browser's own touch input. It may slide to a second point, then rests.
async function touch(text) {
	const [path, seconds = 0.08] = text.split(':')
	const [from, to = from] = path.split('>').map((at) => at.split(',').map(Number))
	const pages = await fetch(`http://${new URL(await agent(['get', 'cdp-url'])).host}/json/list`)
	const page = (await pages.json()).find((p) => p.type === 'page' && p.url.startsWith('http'))
	const socket = new WebSocket(page.webSocketDebuggerUrl)
	await new Promise((resolve, reject) => {
		socket.onopen = resolve
		socket.onerror = () => reject(new Error('touch: no browser connection'))
	})
	let id = 0
	const send = (type, at) =>
		new Promise((resolve, reject) => {
			const call = ++id
			socket.addEventListener('message', ({ data }) => {
				const reply = JSON.parse(data)
				if (reply.id !== call) return
				if (reply.error) reject(new Error(`touch: ${reply.error.message}`))
				else resolve()
			})
			const touchPoints = at ? [{ x: at[0], y: at[1] }] : []
			socket.send(
				JSON.stringify({
					id: call,
					method: 'Input.dispatchTouchEvent',
					params: { type, touchPoints },
				}),
			)
		})
	try {
		await send('touchStart', from)
		if (to !== from)
			for (let i = 1; i <= 10; i++) {
				await send(
					'touchMove',
					from.map((v, k) => v + ((to[k] - v) * i) / 10),
				)
				await sleep(0.016)
			}
		await sleep(Number(seconds))
		await send('touchEnd')
	} finally {
		socket.close()
	}
}

const point = (text) => text.split(',').map((n) => String(Math.round(Number(n))))
const button = (name) => name || 'left'

async function step(text) {
	const colon = text.indexOf(':')
	const verb = colon < 0 ? text : text.slice(0, colon)
	const rest = colon < 0 ? '' : text.slice(colon + 1)
	if (verb === 'wait') await sleep(Number(rest))
	else if (verb === 'until') await until(rest)
	else if (verb === 'eval') report.evals.push([rest, await evaluate(rest)])
	else if (verb === 'key') {
		const [keys, seconds = 0.1] = rest.split(':')
		for (const key of keys.split('+')) await agent(['keydown', key])
		await sleep(Number(seconds))
		for (const key of keys.split('+')) await agent(['keyup', key])
	} else if (verb === 'move') await agent(['mouse', 'move', ...point(rest)])
	else if (verb === 'click' || verb === 'right') {
		await agent(['mouse', 'move', ...point(rest)])
		for (const half of ['down', 'up'])
			await agent(['mouse', half, verb === 'right' ? 'right' : 'left'])
	} else if (verb === 'down' || verb === 'up') await agent(['mouse', verb, button(rest)])
	else if (verb === 'touch') await touch(rest)
	else if (verb === 'shot') await shoot(rest || `shot${report.shots.length + 1}`)
	else throw new Error(`unknown step "${text}"`)
}

try {
	dir = await mkdtemp(join(tmpdir(), 'dt-play-'))
	const [width, height] = job.size
	// The idle timeout reaps the browser even if this process is killed before it can.
	await agent(['--idle-timeout', '2m', '--args', job.args, 'open', 'about:blank'])
	await agent(['set', 'viewport', String(width), String(height)])
	await agent(['open', job.url])
	await until('window.dt && document.readyState === "complete"')
	await sleep(job.settle)
	report.renderer = await evaluate(`(() => {
		const gl = document.createElement('canvas').getContext('webgl2')
		return gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
	})()`)
	await evaluate(`(() => {
		window.__play = { on: true, last: 0, ms: [] }
		const tick = (now) => {
			if (__play.on && __play.last && __play.ms.length < 20000) __play.ms.push(now - __play.last)
			__play.last = __play.on ? now : 0
			requestAnimationFrame(tick)
		}
		requestAnimationFrame(tick)
	})()`)
	for (const text of job.steps) {
		try {
			await step(text)
		} catch (error) {
			throw new Error(`step "${text.slice(0, 60)}": ${error.message}`)
		}
	}
} catch (error) {
	report.failed = error.message
} finally {
	const last = { limit: 10_000 }
	try {
		const ms = JSON.parse(
			JSON.parse(await agent(['--json', 'eval', 'JSON.stringify(window.__play?.ms ?? [])'], last))
				.data.result,
		).sort((a, b) => a - b)
		const at = (q) => Math.round(ms[Math.floor((ms.length - 1) * q)] * 10) / 10
		if (ms.length) report.frames = { count: ms.length, median: at(0.5), p95: at(0.95), max: at(1) }
		const errors = await agent(['errors'], last)
		if (errors) report.errors = errors.split('\n')
	} catch (error) {
		report.failed ??= error.message
	}
	await agent(['close'], last).catch(() => {})
	if (dir) await rm(dir, { recursive: true, force: true })
}
console.log(JSON.stringify(report))
process.exit(report.failed ? 1 : 0)
