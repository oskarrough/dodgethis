// Vite injects this only on /play?bench. Direct World links draw before boot finishes.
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
	const response = await fetch('/__bench', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ renderer, location, ...timings }),
	})
	if (response.status !== 204) throw new Error(`Save failed (${response.status})`)
	line.textContent = 'Benchmark: saved to runs/bench/latest.json'
} catch (error) {
	line.textContent = `Benchmark: ${error.message}`
}
