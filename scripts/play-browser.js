// The browser half of `bun run play` (play-link.js). It imports nothing from the repo, so it can also
// be piped to another machine: `bun - <job> < scripts/play-browser.js`. Prints one JSON line.
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const job = JSON.parse(Buffer.from(process.argv.at(-1), 'base64').toString())
// This driver also runs standalone over SSH. Refuse jobs from an unsafe launcher.
const safety = job.args
	.split(/\n|,(?=\s*-)/)
	.filter((arg) => /^\s*-{1,2}(mute-audio|password-store)(?:[=\s]|$)/.test(arg))
if (safety.join(',') !== '--mute-audio,--password-store=basic')
	throw new Error('Missing safe Chrome flags')
const session = `play-${process.pid}`
const end = job.playUntil
const outOfTime = () =>
	new Error(`out of time for play (--time ${job.seconds} includes setup and cleanup)`)
const report = {
	shots: [],
	evals: [],
	errors: [],
	frames: null,
	render: null,
	perfPlace: null,
	tour: null,
	renderer: null,
	viewport: null,
	failed: null,
}

async function agent(args, until = end) {
	const limit = until - Date.now()
	if (limit <= 0) throw outOfTime()
	const child = Bun.spawn(['agent-browser', '--session', session, ...args], {
		env: { ...process.env, AGENT_BROWSER_ARGS: job.args },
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
	if (Date.now() >= until && code !== 0) throw outOfTime()
	if (code !== 0 && !args.includes('--json')) throw new Error(`${args[0]}: ${err.trim() || out}`)
	return out.trim()
}

async function evaluate(js) {
	const reply = JSON.parse(await agent(['--json', 'eval', js]))
	if (!reply.success) throw new Error(String(reply.error).split('\n')[0])
	return reply.data?.result
}

const sleep = (seconds) => {
	if (Date.now() + seconds * 1000 > end) throw outOfTime()
	return Bun.sleep(seconds * 1000)
}

const pageReady = `document.readyState === 'complete' && document.querySelector('body:not([data-booting]) canvas.app')`

async function waitForBoot() {
	for (;;) {
		const state = await evaluate(`(() => {
			const hud = document.querySelector('.hud:not([hidden])')
			if (hud?.textContent.startsWith('boot error — see console')) return hud.textContent
			if (document.readyState === 'complete' && !document.querySelector('canvas.app'))
				return 'not a Ekko game page: ' + location.href
			return Boolean(${pageReady})
		})()`).catch(() => false)
		if (state === true) return
		// Keep the reason beside the marker, so a grep for either finds both.
		if (state) throw new Error(state.replace(/\s*\n\s*/g, ': '))
		await sleep(0.2)
	}
}

// Chrome can drop even loopback requests when the host network changes. A failed
// import stays failed for that document. Reopen once, before running any inputs.
async function openGame(url) {
	await agent(['open', url])
	try {
		await waitForBoot()
	} catch (error) {
		if (!error.message.includes('Failed to fetch dynamically imported module')) throw error
		const log = JSON.parse(await agent(['--json', 'network', 'requests', '--type', 'script']))
		if (
			!log.data?.requests?.some(
				(request) =>
					request.error === 'net::ERR_NETWORK_CHANGED' && request.url.startsWith(`${job.origin}/`),
			)
		)
			throw error
		console.warn('play: Chrome dropped scripts on a network change; reopening once')
		await agent(['open', url])
		await waitForBoot()
	}
}

function missingDtError(js, error) {
	return (
		error.message.endsWith('ReferenceError: dt is not defined') ||
		(/^\s*(?:window|globalThis)\s*\.\s*dt\s*\./.test(js) &&
			error.message.startsWith('Evaluation error: TypeError: Cannot read properties of undefined'))
	)
}

async function checkDt() {
	if (
		await evaluate(`Boolean(${pageReady} && typeof window.dt === 'undefined')`).catch(() => false)
	)
		throw new Error('window.dt is unavailable; add the debug flag to the URL (?debug or &debug)')
}

// Only a standalone dt chain (possibly called or compared to a literal) needs dt on every poll.
// A compound wait may still succeed once another branch becomes true.
const dtWait =
	/^\s*(?:(?:window|globalThis)\s*\.\s*)?dt(?:\s*(?:\?\.|\.)\s*[\w$]+)*(?:\s*(?:\?\.)?\(\s*\))?(?:\s*===?\s*(?:"[^"\\\r\n]*"|'[^'\\\r\n]*'|-?\d+(?:\.\d+)?|true|false|null))?\s*$/

async function until(js, pace = 0.2) {
	const expectsDt = dtWait.test(js)
	while (!(await evaluate(`Boolean(${js})`).catch(() => false))) {
		if (expectsDt) await checkDt()
		await sleep(pace)
	}
}

let cdpSocket = null
async function applyEmulation() {
	const [width, height] = job.size
	const calls = []
	if (job.cpu > 1) calls.push(['Emulation.setCPUThrottlingRate', { rate: job.cpu }])
	if (job.dpr > 0)
		calls.push([
			'Emulation.setDeviceMetricsOverride',
			{ width, height, deviceScaleFactor: job.dpr, mobile: false },
		])
	if (!calls.length) return
	const pages = await fetch(`http://${new URL(await agent(['get', 'cdp-url'])).host}/json/list`)
	const page = (await pages.json()).find((p) => p.type === 'page')
	const socket = new WebSocket(page.webSocketDebuggerUrl)
	await new Promise((resolve, reject) => {
		socket.onopen = resolve
		socket.onerror = () => reject(new Error('cdp: no browser connection'))
	})
	cdpSocket = socket
	let id = 0
	const send = (method, params = {}) =>
		new Promise((resolve, reject) => {
			const call = ++id
			const onMessage = ({ data }) => {
				const reply = JSON.parse(data)
				if (reply.id !== call) return
				socket.removeEventListener('message', onMessage)
				if (reply.error) reject(new Error(`cdp ${method}: ${reply.error.message}`))
				else resolve(reply.result)
			}
			socket.addEventListener('message', onMessage)
			socket.send(JSON.stringify({ id: call, method, params }))
		})
	for (const [method, params] of calls) await send(method, params)
}

async function readEnv() {
	const env = await evaluate(`(() => {
		const renderer = window.game?.renderer
		const gl = renderer?.getContext() ?? document.createElement('canvas').getContext('webgl2')
		const name = gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) ?? null
		return {
			renderer: name,
			viewport: {
				width: window.innerWidth,
				height: window.innerHeight,
				dpr: renderer?.getPixelRatio() ?? window.devicePixelRatio ?? 1,
			},
		}
	})()`)
	if (new RegExp(job.softwareRenderer, 'i').test(env.renderer))
		console.warn(
			`play: drawing in software (${env.renderer}). Frame times and timed inputs are unreliable.` +
				(env.viewport.width * env.viewport.height > 480 * 300
					? ' For faster checks, try --size 480x300.'
					: ''),
		)
	return env
}

function summarize(ms, calls, tris, perfReport = null, wallMs = null) {
	const sorted = [...ms].sort((a, b) => a - b)
	const r1 = (value) =>
		value == null || !Number.isFinite(value) ? null : Math.round(value * 10) / 10
	const at = (arr, q) => (arr.length ? r1(arr[Math.floor((arr.length - 1) * q)]) : null)
	const medInt = (arr) =>
		arr.length
			? Math.round([...arr].sort((a, b) => a - b)[Math.floor((arr.length - 1) * 0.5)])
			: null
	const maxInt = (arr) => (arr.length ? Math.round(Math.max(...arr)) : null)
	const pick = (metric) =>
		metric ? { mean: r1(metric.mean), p95: r1(metric.p95), max: r1(metric.max) } : null
	const frame = { p50: at(sorted, 0.5), p95: at(sorted, 0.95), max: at(sorted, 1) }
	const cpu = pick(perfReport?.ms?.cpu)
	const effectiveHz = wallMs > 0 && sorted.length ? r1(sorted.length / (wallMs / 1000)) : null
	const rafCapped = Boolean(
		frame.p50 != null &&
		frame.p50 >= 16.0 &&
		frame.p50 <= 17.2 &&
		frame.p95 != null &&
		frame.p95 >= 16.0 &&
		frame.p95 <= 17.5 &&
		cpu?.p95 != null &&
		cpu.p95 < 14,
	)
	return {
		frames: sorted.length,
		wallMs: wallMs != null ? Math.round(wallMs) : null,
		effectiveHz,
		perfSamples: perfReport?.samples ?? 0,
		frame,
		cpu,
		sim: pick(perfReport?.ms?.simulation),
		pres: pick(perfReport?.ms?.presentation),
		render: pick(perfReport?.ms?.render),
		calls: medInt(calls),
		callsMax: maxInt(calls),
		triangles: medInt(tris),
		trianglesMax: maxInt(tris),
		rafCapped,
	}
}

async function sampleFrames({ seconds = 2, warmupFrames = 12, sweep = null } = {}) {
	const result = await evaluate(`new Promise((resolve) => {
		const ms = [], calls = [], tris = []
		const sweep = ${JSON.stringify(sweep)}
		const duration = ${seconds * 1000}
		const warmup = ${Math.max(0, Math.round(warmupFrames))}
		const perf = window.game?.perf
		let left = warmup
		let t0 = 0
		let last = 0
		const tick = (now) => {
			if (left > 0) {
				left--
				requestAnimationFrame(tick)
				return
			}
			if (!last) {
				t0 = now
				last = now
				if (perf) { perf.enabled = true; perf.reset() }
				requestAnimationFrame(tick)
				return
			}
			ms.push(now - last)
			const info = window.game?.renderer?.info?.render
			if (info) {
				calls.push(info.calls)
				tris.push(info.triangles)
			}
			last = now
			const elapsed = now - t0
			if (sweep && window.game?.jars?.aimAt) {
				const p = window.game.jars.sim.player
				const angle = sweep.yaw + (elapsed / duration) * Math.PI * 2
				const eye = p.y + 1.62
				window.game.jars.aimAt(
					p.x - Math.sin(angle) * 10,
					eye + Math.tan(sweep.pitch) * 10,
					p.z - Math.cos(angle) * 10,
				)
			}
			if (elapsed < duration) requestAnimationFrame(tick)
			else {
				const perfReport = perf ? perf.report() : null
				if (perf) perf.enabled = false
				resolve({ ms, calls, tris, perf: perfReport, wallMs: elapsed })
			}
		}
		requestAnimationFrame(tick)
	})`)
	return summarize(result.ms, result.calls, result.tris, result.perf, result.wallMs)
}

async function runTour(tour) {
	const parseAt = (link) => new URL(link, job.origin).searchParams.get('at').split(',').map(Number)
	const warmupFrames = tour.warmupFrames ?? 12
	const sampleSeconds = tour.sampleSeconds ?? 2
	const challengeSeconds = tour.challengeSeconds ?? 4.5
	const rows = []
	report.tour = rows
	const visit = async (suffix, extraQuery, captureBoot) => {
		await agent(['open', `${job.origin}${tour.spots[0].link}${extraQuery}`])
		await until('window.game?.jars?.world', 0.05)
		if (!report.renderer) {
			const env = await readEnv()
			report.renderer = env.renderer
			report.viewport = env.viewport
		}
		if (captureBoot) {
			await evaluate('window.game.jars.play()')
			const postPlay = await sampleFrames({ seconds: 1.5, warmupFrames: 0 })
			rows.push({ name: 'World post-play (1.5s)', ...postPlay })
		} else {
			await evaluate('window.game.jars.play()')
			await sleep(0.4)
		}
		for (const spot of tour.spots) {
			const [x, y, z, yaw, pitch] = parseAt(spot.link)
			await evaluate(`window.game.jars.teleport(${x}, ${y}, ${z}, ${yaw}, ${pitch})`)
			await sleep(0.3)
			if (tour.shots)
				await shoot(`${spot.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${suffix}`)
			const stats = await sampleFrames({
				seconds: sampleSeconds,
				warmupFrames,
				sweep: { yaw, pitch },
			})
			rows.push({ name: `${spot.name} (${suffix})`, ...stats })
		}
	}
	await visit('day', '', true)
	await visit('night', '&night', false)
	// Opening of a Challenge: stand before Gabán on Level 2 and press Enter.
	await agent(['open', `${job.origin}${tour.challenge.link}`])
	await until('window.game?.jars?.world', 0.1)
	await evaluate('window.game.jars.play()')
	await sleep(0.6)
	await evaluate(`(() => {
		window.__tourChallenge = { ms: [], calls: [], tris: [], perf: null, done: false }
		const c = window.__tourChallenge
		const perf = window.game?.perf
		const duration = ${challengeSeconds * 1000}
		let t0 = 0
		let last = 0
		const tick = (now) => {
			if (!last) {
				t0 = now
				last = now
				if (perf) { perf.enabled = true; perf.reset() }
				requestAnimationFrame(tick)
				return
			}
			c.ms.push(now - last)
			const info = window.game?.renderer?.info?.render
			if (info) {
				c.calls.push(info.calls)
				c.tris.push(info.triangles)
			}
			last = now
			if (now - t0 < duration) requestAnimationFrame(tick)
			else {
				c.perf = perf ? perf.report() : null
				c.wallMs = now - t0
				if (perf) perf.enabled = false
				c.done = true
			}
		}
		requestAnimationFrame(tick)
	})()`)
	await agent(['keydown', 'Enter'])
	await sleep(0.1)
	await agent(['keyup', 'Enter'])
	await until('window.__tourChallenge?.done', 0.15)
	const level = await evaluate('window.game?.jars?.level')
	if (level !== 2) throw new Error(`Challenge did not start (level=${level})`)
	const ch = await evaluate('window.__tourChallenge')
	rows.push({
		name: tour.challenge.name,
		...summarize(ch.ms, ch.calls, ch.tris, ch.perf, ch.wallMs),
	})
}

let dir
async function shoot(name, includeDebug = false) {
	const file = join(dir, `${name}.jpg`)
	// Hide only the pixels. Backquote would change diagnostics and could affect later rounds.
	const pausedPerf = await evaluate(`(() => {
		if (!${includeDebug}) {
			const style = document.createElement('style')
			style.id = 'play-shot'
			style.textContent = '.tuner, .hud, .combat, .frame-meter { opacity: 0 !important }'
			document.head.append(style)
		}
		if (window.__play) __play.on = false
		const was = Boolean(window.game?.perf?.enabled)
		if (was) window.game.perf.enabled = false
		return was
	})()`)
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
	report.shots.push({ name, data: (await readFile(file)).toString('base64') })
	await evaluate(`(() => {
		document.querySelector('style#play-shot')?.remove()
		if (window.__play) { __play.on = true; __play.last = 0 }
		if (${Boolean(pausedPerf)} && window.game?.perf) window.game.perf.enabled = true
	})()`)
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

// A frame-time ring for the report. A reload loses it, so it goes back in afterwards.
async function installPlay() {
	const warmup = job.fps ? (job.sampling?.warmupFrames ?? 12) : 0
	const trackPerf = Boolean(job.fps)
	await evaluate(`new Promise((resolve) => {
		let left = ${Math.max(0, Math.round(warmup))}
		const start = () => {
			window.__play = { on: true, last: 0, startAt: performance.now(), ms: [], calls: [], tris: [] }
			const canvas = document.querySelector('canvas.app')
			__play.pointerLock = []
			const record = (event) => {
				if (event.repeat) return
				const target = document.pointerLockElement
				const lock = !target ? 'free' : target === canvas ? 'canvas' : 'other'
				const input = event.code ?? ['left', 'middle', 'right'][event.button]
				const ms = Math.round(performance.now() - __play.startAt)
				__play.pointerLock.push(ms + 'ms ' + event.type + (input ? ' ' + input : '') + '=' + lock)
			}
			for (const type of ['mousedown', 'mouseup', 'keydown', 'keyup', 'pointerlockchange', 'pointerlockerror'])
				window.addEventListener(type, record, true)
			const perf = ${trackPerf ? 'window.game?.perf' : 'null'}
			if (perf) { perf.enabled = true; perf.reset() }
			const tick = (now) => {
				if (__play.on && __play.last && __play.ms.length < 20000) {
					__play.ms.push(now - __play.last)
					if (${trackPerf}) {
						const info = window.game?.renderer?.info?.render
						if (info) {
							__play.calls.push(info.calls)
							__play.tris.push(info.triangles)
						}
					}
				}
				__play.last = __play.on ? now : 0
				requestAnimationFrame(tick)
			}
			requestAnimationFrame(tick)
			resolve()
		}
		const warm = () => {
			if (left-- > 0) requestAnimationFrame(warm)
			else start()
		}
		requestAnimationFrame(warm)
	})`)
}

async function step(text) {
	const colon = text.indexOf(':')
	const verb = colon < 0 ? text : text.slice(0, colon)
	const rest = colon < 0 ? '' : text.slice(colon + 1)
	if (verb === 'wait') await sleep(Number(rest))
	else if (verb === 'until') await until(rest)
	else if (verb === 'eval') {
		const result = await evaluate(rest).catch(async (error) => {
			if (missingDtError(rest, error)) await checkDt()
			throw error
		})
		report.evals.push([rest, result])
	} else if (verb === 'key') {
		const [keys, seconds = 0.1] = rest.split(':')
		for (const key of keys.split('+')) await agent(['keydown', key])
		await sleep(Number(seconds))
		for (const key of keys.split('+')) await agent(['keyup', key])
	} else if (verb === 'move') await agent(['mouse', 'move', ...point(rest)])
	else if (verb === 'click' || verb === 'right') {
		await agent(['mouse', 'move', ...point(rest)])
		for (const half of ['down', 'up'])
			await agent(['mouse', half, verb === 'right' ? 'right' : 'left'])
	} else if ((verb === 'down' || verb === 'up') && /^(left|right|middle)?$/.test(rest))
		await agent(['mouse', verb, button(rest)])
	else if (verb === 'down' || verb === 'up') await agent([`key${verb}`, rest])
	else if (verb === 'reload') {
		await agent(['reload'])
		await waitForBoot()
		await installPlay()
	} else if (verb === 'touch') await touch(rest)
	else if (verb === 'shot' || verb === 'debug-shot')
		await shoot(rest || `shot${report.shots.length + 1}`, verb === 'debug-shot')
	else throw new Error(`unknown step "${text}"`)
}

async function play() {
	if (end - Date.now() < 500) throw new Error('not enough time left to start the browser')
	dir = await mkdtemp(join(tmpdir(), 'dt-play-'))
	const [width, height] = job.size
	// The idle timeout reaps the browser even if this process is killed before it can.
	await agent(['--idle-timeout', '2m', 'open', 'about:blank'])
	await agent(['set', 'viewport', String(width), String(height)])
	await applyEmulation()
	if (job.tour) {
		await runTour(job.tour)
	} else {
		// The save goes in on a plain page of the same site, before the game boots for the first
		// time and has a chance to read or rewrite it. Never again, so a later reload keeps the walk.
		if (job.save) {
			await agent(['open', `${job.origin}/favicon.png`])
			await evaluate(
				`localStorage.setItem(${JSON.stringify(job.save.key)}, ${JSON.stringify(job.save.value)})`,
			)
		}
		const entry = new URL(job.url)
		const resume = job.save && /^\/play\/?$/.test(entry.pathname)
		if (resume) entry.pathname = '/'
		await openGame(entry.href)
		if (resume) {
			await evaluate(`document.querySelector('[data-save=pick][data-index="0"]').click()`)
			await until(`!!document.querySelector('.jars-place')`, 0.1)
		}
		const env = await readEnv()
		report.renderer = env.renderer
		report.viewport = env.viewport
		await sleep(job.settle)
		await installPlay()
		for (const text of job.steps) {
			try {
				await step(text)
			} catch (error) {
				throw new Error(`step "${text.slice(0, 60)}": ${error.message}`)
			}
		}
		report.render = await evaluate(
			'window.game?.renderer ? { calls: window.game.renderer.info.render.calls, triangles: window.game.renderer.info.render.triangles } : null',
		)
	}
}

async function finish() {
	if (!dir) return
	// Diagnostics share half a second at the limit. Leave the rest for close and the report.
	const last = Math.min(end + 500, Date.now() + 1000)
	try {
		const raw = JSON.parse(
			await agent(
				[
					'--json',
					'eval',
					`(() => {
						const p = window.__play
						const perf = window.game?.perf
						const perfReport = ${Boolean(job.fps)} && perf ? perf.report() : null
						if (${Boolean(job.fps)} && perf) perf.enabled = false
						return {
							pointerLock: p?.pointerLock,
							ms: p?.ms ?? [],
							calls: p?.calls ?? [],
							tris: p?.tris ?? [],
							wallMs: p?.startAt ? performance.now() - p.startAt : null,
							perf: perfReport,
						}
					})()`,
				],
				last,
			),
		).data?.result
		report.pointerLock = raw?.pointerLock
		const ms = [...(raw?.ms ?? [])].sort((a, b) => a - b)
		const at = (q) => Math.round(ms[Math.floor((ms.length - 1) * q)] * 10) / 10
		if (ms.length) report.frames = { count: ms.length, median: at(0.5), p95: at(0.95), max: at(1) }
		if (job.fps) {
			report.perfPlace = summarize(
				raw?.ms ?? [],
				raw?.calls ?? [],
				raw?.tris ?? [],
				raw?.perf,
				raw?.wallMs,
			)
		}
		const errors = await agent(['errors'], last)
		if (errors) report.errors = errors.split('\n')
	} catch (error) {
		report.failed ??= error.message
	}
	if (cdpSocket) cdpSocket.close()
	await agent(['close'], Math.min(end + 2000, Date.now() + 2000)).catch((error) => {
		report.failed ??= `closing browser: ${error.message}`
	})
	await rm(dir, { recursive: true, force: true })
}

// A CDP connection or touch can hang without an agent command in flight.
let timer
try {
	await Promise.race([
		play(),
		new Promise((_, reject) => {
			timer = setTimeout(() => reject(outOfTime()), Math.max(0, end - Date.now()))
		}),
	])
} catch (error) {
	report.failed = error.message
} finally {
	clearTimeout(timer)
	await finish()
}
console.log(JSON.stringify(report))
process.exit(report.failed ? 1 : 0)
