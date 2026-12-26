import { el } from '../core/dom.js'

// The same instant as impact.webp, traced through the foreground to the empty studio.
// Back to front: frame x/y, width/height, sheet x/y, travel in pixels and turn in degrees.
const pieces = [
	[790, 80, 896, 896, 0, 0, 0, 0], // studio
	[992, 162, 672, 720, 896, 0, 4, 0.12], // jar
	[816, 298, 400, 640, 1568, 0, 8, -0.4],
	[950, 590, 80, 80, 1424, 720, 15, -2.8],
	[820, 198, 544, 752, 1216, 896, 13, 0.4],
	[998, 272, 80, 144, 1344, 720, 19, 2.1],
	[852, 470, 80, 112, 1504, 720, 23, -3],
	[1178, 106, 144, 160, 1200, 720, 15, -2.6],
	[892, 144, 672, 816, 0, 896, 21, -0.5],
	[1228, 484, 224, 336, 1760, 896, 11, 0.8],
	[1194, 222, 144, 160, 896, 720, 14, -1.7],
	[1220, 310, 160, 160, 1040, 720, 18, 2.2],
	[888, 732, 80, 64, 1584, 720, 28, -3.6],
	[974, 450, 224, 224, 1760, 1232, 38, -1.7], // Ball
	[1026, 120, 544, 736, 672, 896, 30, 0.8],
]

async function load(name) {
	const image = new Image()
	image.fetchPriority = 'low'
	image.src = `/splash/impact-${name}.webp`
	try {
		await image.decode()
	} catch {
		return // Each sheet is optional. The still is always underneath.
	}
	return image.src
}

export function mountImpact(home, signal, knock) {
	const motion = matchMedia('(prefers-reduced-motion: no-preference)')
	const tall = matchMedia('(aspect-ratio <= 4/5)')
	const frame = el('div', 'front-impact')
	home.prepend(frame)
	frame.setAttribute('aria-hidden', 'true')
	const print = el('div', 'front-print', frame)
	const layers = el('div', 'front-depth', print)
	const strip = el('div', 'front-rewind', print)
	const ball = el('div', 'front-orb', frame)
	const gold = el('div', 'front-gold', ball)
	let scale, drag, spring, tick, last, knockTimer
	let loading = false
	let whole = false
	let target = 0,
		time = 0,
		shown = 0

	function aim(x, y) {
		layers.classList.toggle('shifted', x !== 0 || y !== 0)
		home.style.setProperty('--pan', x)
		home.style.setProperty('--lift', y)
	}
	function center() {
		aim(0, 0)
	}
	function resize() {
		// Fit the letters and the jar together, even on a narrow screen. The o is
		// 192 pixels across on this sheet and half an em on the title page.
		scale = Math.max(innerWidth / 1920, Math.min(innerHeight / 1080, innerWidth / 1560))
		frame.style.scale = scale
		home.style.setProperty('--word-size', `${384 * scale}px`)
		home.style.setProperty('--ball-x', `${innerWidth * 0.35 + 414 * scale}px`)
		center()
	}
	async function prepare() {
		resize()
		if (!motion.matches) {
			reset()
			return
		}
		if (loading) return
		loading = true
		const [depth, rewind] = await Promise.all([load('depth'), load('rewind')])
		if (signal.aborted || !depth) return
		for (const [x, y, w, h, u, v, travel, turn] of pieces) {
			const part = el('div', '', layers)
			part.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;
				background:url("${depth}") -${u}px -${v}px no-repeat;--travel:${travel}px;--turn:${turn}deg`
		}
		if (!rewind) return
		const [, , , , u, v] = pieces[13]
		gold.style.background = `url("${depth}") -${u}px -${v}px no-repeat`
		strip.style.backgroundImage = `url("${rewind}")`
		ball.classList.add('ready')
	}
	// The first five exposures have an empty opening. Here the ball is free;
	// at the sixth it passes behind the lip and the traced shadows take over.
	function moveGold(x, y) {
		gold.style.transform = `translate(${x}px, ${y}px) rotate(${Math.sin((x - y) / 110) * 11}deg)`
	}
	function draw(step) {
		if (shown === step) return
		shown = step
		frame.classList.toggle('rewinding', step > 0)
		ball.classList.toggle('loose', step > 0 && step <= 5)
		// The ball rolls into the jar in 24 exposures, six to a row.
		if (step)
			strip.style.backgroundPosition = `${-1040 * ((step - 1) % 6)}px ${-1080 * Math.floor((step - 1) / 6)}px`
	}
	function reset() {
		if (drag && ball.hasPointerCapture(drag.id)) ball.releasePointerCapture(drag.id)
		drag = spring = null
		cancelAnimationFrame(tick)
		clearTimeout(knockTimer)
		tick = last = null
		time = target = whole ? 1 : 0
		draw(time * 24)
		center()
	}
	// The repaired jar takes over the ball's grab target until a fresh leftward pull.
	function mend() {
		whole = true
		drag = null
		ball.style.cssText = 'left:1085px;top:315px;width:555px;height:540px'
		strip.classList.add('whole')
		knockTimer = setTimeout(knock, 300)
	}
	function advance(now) {
		tick = null
		const dt = Math.min(50, now - (last ?? now - 16))
		last = now
		if (target > time) time = Math.min(target, time + dt / 250)
		else time = Math.max(target, time - dt / (drag ? 240 : 380))
		const step = time === 1 ? 24 : Math.min(23, Math.round(time * 24))
		draw(drag || spring ? Math.max(1, step) : step)
		if (spring) {
			const progress = Math.min(1, (now - spring.start) / 380)
			const bounce = (1 - progress) ** 2 * Math.cos(progress * 3.8)
			moveGold(spring.x * bounce, spring.y * bounce)
			if (progress === 1) {
				spring = null
				draw(0)
			}
		} else if (step <= 5 && (!drag || target > 5 / 24)) moveGold(step * 12, -step)

		if (time === 1 && !whole) mend()
		if (spring || time !== target) tick = requestAnimationFrame(advance)
		else last = null
	}
	function seek(value) {
		target = value
		if (tick == null) tick = requestAnimationFrame(advance)
	}
	ball.addEventListener(
		'pointerdown',
		(event) => {
			if (drag || spring || event.button !== 0 || !event.isPrimary || (time && !whole)) return
			event.preventDefault()
			ball.setPointerCapture(event.pointerId)
			drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY }
			if (whole) return
			const rect = ball.getBoundingClientRect()
			const base = frame.getBoundingClientRect()
			const x = (rect.left - base.left) / scale - 990
			const y = (rect.top - base.top) / scale - 467
			drag.x = drag.pan = x
			drag.y = drag.lift = y
			center()
			moveGold(x, y)
			draw(1)
		},
		{ signal },
	)
	ball.addEventListener(
		'lostpointercapture',
		(event) => {
			if (drag?.id !== event.pointerId) return
			if (whole) {
				drag = null
				return
			}
			if (shown <= 5 && target <= 5 / 24)
				spring = { start: performance.now(), x: drag.x, y: drag.y }
			drag = null
			seek(target >= 0.78 ? 1 : 0)
		},
		{ signal },
	)
	ball.addEventListener('pointercancel', reset, { signal })
	home.addEventListener(
		'pointermove',
		(event) => {
			if (drag) {
				if (event.pointerId !== drag.id) return
				const dx = (event.clientX - drag.startX) / scale
				const dy = (event.clientY - drag.startY) / scale
				if (whole) {
					if (-dx < 80 || -dx < Math.abs(dy)) return
					whole = false
					drag = null
					ball.style.cssText = ''
					strip.classList.remove('whole')
					clearTimeout(knockTimer)
					seek(0)
					return
				}
				// Pull into the break only when level with it. A pass above or
				// below the vase keeps the ball in hand, even on a long throw.
				const pull = Math.max(0, Math.min(1, dx / 55, (155 - Math.abs(dy)) / 85))
				drag.x = (dx + drag.pan) * (1 - pull) + 60 * pull
				drag.y = (dy + drag.lift) * (1 - pull) - 5 * pull
				moveGold(drag.x, drag.y)
				seek(Math.min(pull === 1 ? 1 : 5 / 24, Math.max(0, dx / 265)))
			} else if (
				!home.classList.contains('front-intro') &&
				!spring &&
				!time &&
				motion.matches &&
				!tall.matches &&
				event.pointerType === 'mouse'
			) {
				const parallax = 2 / 3
				aim(
					((event.clientX / innerWidth) * 2 - 1) * parallax,
					((event.clientY / innerHeight) * 2 - 1) * parallax,
				)
			}
		},
		{ signal },
	)
	motion.addEventListener('change', prepare, { signal })
	window.addEventListener('resize', resize, { signal })
	window.addEventListener('blur', reset, { signal })
	home.addEventListener('pointerleave', center, { signal })
	signal.addEventListener('abort', reset, { once: true })
	prepare()
	return center
}
