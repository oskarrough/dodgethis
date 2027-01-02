// Vite injects this only on /play?bench. Direct World links draw before boot finishes.
// The plain run comes first, so the probes below never touch its numbers.
const line = document.createElement('output')
line.style.cssText =
	'position:fixed;top:8px;left:8px;z-index:2147483647;background:#111;color:white;padding:6px;font:14px monospace;pointer-events:none'
document.body.append(line)
line.textContent = 'Benchmark: loading World…'
try {
	while (document.body.hasAttribute('data-booting')) await new Promise(requestAnimationFrame)
	const game = window.game
	if (!game.jars?.world) throw new Error('Open a World link to run the benchmark.')
	const gl = game.renderer.getContext()
	const debug = gl.getExtension('WEBGL_debug_renderer_info')
	const renderer = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
	const location = { at: new URLSearchParams(window.location.search).get('at'), ...game.place() }
	line.textContent = 'Benchmark: running…'
	const timings = await game.benchmark()
	line.textContent = 'Benchmark: timing each pass…'
	const passes = await timePasses(game)
	line.textContent = 'Benchmark: timing our own code, the picture freezes…'
	const withoutDraws = await timeWithoutDraws(game)
	const response = await fetch('/__bench', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ renderer, location, ...timings, passes, withoutDraws }),
	})
	if (response.status !== 204) throw new Error(`Save failed (${response.status})`)
	line.textContent = 'Benchmark: saved to runs/bench/latest.json'
	if (response.headers.has('X-Bench-Busy')) line.textContent += ' (busy server, check timings)'
} catch (error) {
	line.textContent = `Benchmark: ${error.message}`
}

// Submission and GPU time per frame for each pass. `gpu` is null where the browser has no timer queries.
async function timePasses(game, frames = 300) {
	const { renderer, scene } = game
	const gl = renderer.getContext()
	const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
	const totals = {}
	const pending = []
	const render = renderer.render
	let inside = false
	let dropped = 0
	const collect = () => {
		// Reading the flag clears it, and it spoils every query still in flight.
		if (timer && gl.getParameter(timer.GPU_DISJOINT_EXT))
			for (const { query } of pending.splice(0)) {
				gl.deleteQuery(query)
				dropped++
			}
		while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
			const { query, total } = pending.shift()
			total.gpu += gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
			total.timed++
			gl.deleteQuery(query)
		}
	}
	renderer.render = function (drawn, camera) {
		if (inside) return render.call(this, drawn, camera)
		const name =
			drawn === scene
				? ({ 1: 'surfaces', 2: 'paint', 4: 'glow' }[camera.layers.mask] ?? 'other')
				: 'screen'
		const total = (totals[name] ??= { submit: 0, gpu: 0, timed: 0, renders: 0, calls: 0 })
		const query = timer && gl.createQuery()
		const calls = renderer.info.render.calls
		inside = true
		if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
		const start = performance.now()
		try {
			render.call(this, drawn, camera)
		} finally {
			total.submit += performance.now() - start
			if (query) {
				gl.endQuery(timer.TIME_ELAPSED_EXT)
				pending.push({ query, total })
			}
			total.renders++
			total.calls += renderer.info.render.calls - calls
			inside = false
		}
	}
	try {
		for (let i = 0; i < frames; i++) {
			await new Promise(requestAnimationFrame)
			collect()
		}
	} finally {
		renderer.render = render
	}
	for (let i = 0; i < 60 && pending.length; i++) {
		await new Promise(requestAnimationFrame)
		collect()
	}
	const report = Object.entries(totals).map(([name, { submit, gpu, timed, renders, calls }]) => [
		name,
		{
			submitMs: submit / frames,
			gpuMs: timed ? ((gpu / timed) * renders) / frames : null,
			calls: calls / frames,
		},
	])
	return { frames, dropped: dropped + pending.length, ...Object.fromEntries(report) }
}

// The same frames with every draw skipped: what is left is our JavaScript and the state changes.
// Render time above this is the draws themselves or waiting behind them.
async function timeWithoutDraws(game) {
	const gl = game.renderer.getContext()
	const draws = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']
	for (const name of draws) gl[name] = () => {}
	try {
		return (await game.benchmark({ seconds: 3, warmup: 0.5 })).ms
	} finally {
		for (const name of draws) delete gl[name]
	}
}
