import { el } from '../../../core/dom.js'

// The same instant as impact.webp, traced through the foreground to the empty studio.
// Back to front: frame x/y, width/height, sheet x/y, travel in pixels and turn in degrees.
const pieces = [
	[760, 104, 928, 912, 0, 0, 0, 0], // covers the still, including the shadows on the floor
	[1034, 140, 640, 736, 928, 0, 4, 0.12], // jar
	[854, 244, 400, 592, 1568, 0, 8, -0.4],
	[778, 170, 560, 768, 1232, 944, 13, 0.4],
	[1016, 232, 80, 112, 1792, 1424, 20, -3.3],
	[976, 680, 96, 112, 1872, 1424, 17, 2.1],
	[968, 736, 64, 112, 1968, 1424, 24, -3],
	[1244, 196, 304, 352, 1568, 592, 11, -0.8],
	[1354, 486, 224, 256, 1792, 944, 15, 1.3],
	[896, 114, 688, 880, 0, 912, 22, -0.45],
	[1306, 374, 128, 80, 1792, 1536, 26, 2.6],
	[1046, 426, 224, 224, 1792, 1200, 38, -1.7], // Ball
	[1098, 138, 544, 864, 688, 912, 30, 0.8],
]

export function mountImpact(home, signal) {
	const motion = matchMedia(
		'(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (aspect-ratio > 4/5)',
	)
	const frame = el('div', 'front-impact')
	frame.setAttribute('aria-hidden', 'true')
	function resize() {
		frame.style.scale = Math.max(innerWidth / 1920, innerHeight / 1080)
	}
	function aim(x, y) {
		frame.classList.toggle('shifted', x !== 0 || y !== 0)
		frame.style.setProperty('--pan', x)
		frame.style.setProperty('--lift', y)
	}
	function center() {
		aim(0, 0)
	}
	async function prepare() {
		if (!motion.matches) {
			frame.remove()
			center()
			return
		}
		if (!frame.childElementCount) {
			const sheet = new Image()
			sheet.fetchPriority = 'low'
			sheet.src = '/splash/impact-depth.webp'
			try {
				await sheet.decode()
			} catch {
				return // Keep the original print if the sheet couldn't load.
			}
			if (signal.aborted || !motion.matches || frame.childElementCount) return
			for (const [x, y, w, h, u, v, travel, turn] of pieces) {
				const part = el('div', '', frame)
				part.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;
					background:url("${sheet.src}") -${u}px -${v}px no-repeat;--travel:${travel}px;--turn:${turn}deg`
			}
		}
		resize()
		home.prepend(frame)
	}
	motion.addEventListener('change', prepare, { signal })
	window.addEventListener('resize', resize, { signal })
	window.addEventListener('blur', center, { signal })
	home.addEventListener('pointerleave', center, { signal })
	home.addEventListener(
		'pointermove',
		(event) => {
			if (!motion.matches || event.pointerType !== 'mouse') return
			aim((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1)
		},
		{ signal },
	)
	prepare()
}
