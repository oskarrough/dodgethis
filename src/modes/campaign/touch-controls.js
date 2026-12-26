import { stickVector } from '../../core/intents.js'
import T from './tune.js'
import './touch-controls.css'

// The World's one touch input. It outlives the walk and each fight, so a thumb held on the stick
// carries across the change; whoever has the controls owns it for the length of its own scope.
// A touch on the court in play reveals it. A real mouse or key puts it away again.

// Ink first, cream over it, like the sight.
const icon = (d) =>
	`<svg viewBox="0 0 32 32" aria-hidden="true"><path class="ink" d="${d}"/><path d="${d}"/></svg>`
const buttons = {
	act: ['Catch / throw', '<i></i>'],
	jump: ['Jump', icon('M7 19 16 10 25 19')],
	dash: ['Dash', icon('M8 8 16 16 8 24M17 8 25 16 17 24')],
	beckon: ['Call ball / beckon', icon('M10 27V18Q10 14 14 14H21Q25 14 25 10 25 6 21 6 17 6 17 10')],
	retry: ['Retry', icon('M24 11A10 10 0 1 0 26 18M25 5V12H18')],
	// Shown only while you carry paint (graffiti.js): the next thing to come into your hand.
	paint: ['Ball / paint', icon('M11 27V13Q11 10 14 10H18Q21 10 21 13V27ZM14 10V6H18V10')],
}

// A tap on the scene is over within this many milliseconds and wanders less than this many pixels,
// which is where the replay camera starts to turn.
const TAP = { time: 500, wander: 5 }

export function createTouchControls(canvas, run) {
	const { signal } = run
	const layer = document.createElement('div')
	layer.className = 'touch-controls'
	layer.dataset.quiet = ''
	layer.hidden = true
	layer.innerHTML = `<div class="touch-stick"><i></i></div>${Object.entries(buttons)
		.map(
			([name, [label, face]]) =>
				`<button type="button" tabindex="-1" class="touch-${name}" data-touch="${name}" aria-label="${label}">${face}</button>`,
		)
		.join('')}`
	document.body.append(layer)
	const stick = layer.querySelector('.touch-stick')
	const knob = stick.firstElementChild
	const nodes = Object.fromEntries(
		[...layer.querySelectorAll('[data-touch]')].map((node) => [node.dataset.touch, node]),
	)
	const touchAction = canvas.style.touchAction
	canvas.style.touchAction = 'none' // or the browser scrolls and zooms the drags away

	let owner = null
	let using = false // the last hand on the game was a finger
	let shown = false
	let played = false // the newest touch is ours to answer, not a card's or the replay's
	let move = null
	const pointers = new Map() // id → { role, x, y, steering } and the stick's floating centre

	// Every finger that came down while a tap could skip or retry: id → { x, y, at, still, lens, action }.
	// One still down from play is not among them, so it neither taps nor spoils another's tap.
	const taps = new Map()

	const live = () => !!owner?.live()
	const held = (role) => [...pointers.values()].some((p) => p.role === role)

	function show(on) {
		shown = on
		layer.hidden = !on || !live()
		document.body.classList.toggle('touch-play', on)
	}

	function restStick() {
		move = null
		stick.removeAttribute('style')
		knob.removeAttribute('style')
		delete stick.dataset.held
	}

	// Let go of everything without firing any of it.
	function cancel() {
		if (held('beckon')) owner?.release()
		pointers.clear()
		taps.clear()
		restStick()
		for (const node of Object.values(nodes)) delete node.dataset.held
	}

	function putAway() {
		using = false
		taps.clear()
		if (!shown) return
		cancel()
		show(false)
	}

	function press(e, role) {
		e.preventDefault()
		played = true
		if (role === 'stick' && held('stick')) return
		const { pointerId: id, clientX: x, clientY: y } = e
		pointers.set(id, { role, x, y, steering: role === 'look' })
		if (role === 'stick') {
			move = { x: 0, z: 0 }
			stick.dataset.held = ''
			stick.style.cssText = `left:${x}px;top:${y}px;bottom:auto`
			return
		}
		if (role === 'look') return
		nodes[role].dataset.held = ''
		if (role === 'act') owner.act()
		else if (role === 'beckon') owner.beckon()
		else if (role === 'paint') owner.swap?.()
		else if (role !== 'retry') run.intents.press('local', role)
	}

	// The centre trails a thumb that runs past the rim, so turning back always answers at once.
	function push(p, x, y) {
		const reach = T.touch.stick
		const far = Math.hypot(x - p.x, y - p.y)
		if (far > reach) {
			p.x += (x - p.x) * (1 - reach / far)
			p.y += (y - p.y) * (1 - reach / far)
			stick.style.left = `${p.x}px`
			stick.style.top = `${p.y}px`
		}
		const dx = x - p.x
		const dy = y - p.y
		knob.style.translate = `${dx}px ${dy}px`
		const v = stickVector(dx / reach, dy / reach, T.touch.deadzone)
		move = { x: v.x, z: v.z }
	}

	function drag(e) {
		const p = pointers.get(e.pointerId)
		if (!p || !live()) return
		const { clientX: x, clientY: y } = e
		if (p.role === 'stick') return push(p, x, y)
		if (p.role === 'retry') return
		// A thumb can throw or hang in the air and steer the eye without lifting.
		const dx = x - p.x
		const dy = y - p.y
		if (!p.steering && Math.hypot(dx, dy) < T.touch.slop) return
		p.x = x
		p.y = y
		if (p.steering) owner.look(dx * T.touch.look, dy * T.touch.look)
		p.steering = true
	}

	function lift(e) {
		const p = pointers.get(e.pointerId)
		if (!p) return
		pointers.delete(e.pointerId)
		if (p.role === 'stick') return restStick()
		if (p.role === 'look' || held(p.role)) return
		delete nodes[p.role].dataset.held
		if (p.role === 'beckon') owner?.release()
		if (p.role !== 'retry' || e.type !== 'pointerup' || !live()) return
		const box = nodes.retry.getBoundingClientRect()
		const { clientX: x, clientY: y } = e
		if (x > box.left && x < box.right && y > box.top && y < box.bottom) owner.retry?.()
	}

	const spoilTaps = () => {
		for (const tap of taps.values()) tap.action = null
	}

	// The browser's own click misses a second finger and can follow a short drag, so read the finger.
	function startTap(e) {
		if (e.isPrimary) taps.clear() // no other finger is down
		const action = owner?.tap?.()
		if (!action) return
		const scene = e.target === canvas
		if (scene) played = true
		else spoilTaps() // a hand on the timeline or a button is not asking for another go
		// A finger resting on the scene leaves room for a tap; one that has dragged does not.
		const free = scene && [...taps.values()].every((tap) => tap.still)
		const { pointerId: id, clientX: x, clientY: y, timeStamp: at } = e
		// Two that both came down on a free lens are a pinch before either has moved.
		const lens = scene && !!owner.lensFree?.()
		const pinch = lens && [...taps.values()].some((tap) => tap.lens)
		if (pinch) spoilTaps()
		taps.set(id, { x, y, at, still: scene, lens, action: free && !pinch ? action : null })
	}

	// One finger on the move makes a drag or a pinch of all that are down.
	function wander(e) {
		const tap = taps.get(e.pointerId)
		if (!tap || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < TAP.wander) return
		// A thumb pushed where the stick would be, and not one that was down already, sets off walking.
		const pushed = tap.still && taps.size === 1 && tap.x < window.innerWidth / 2
		tap.still = false
		spoilTaps()
		if (pushed && e.type === 'pointermove') owner.push?.()
	}

	function endTap(e) {
		const tap = taps.get(e.pointerId)
		if (!tap) return
		wander(e)
		taps.delete(e.pointerId)
		if (e.type !== 'pointerup') return spoilTaps()
		const { action, at } = tap
		// A tap meant to skip a replay that has since ended must not retry instead.
		if (!action || e.timeStamp - at > TAP.time || owner?.tap?.() !== action) return
		spoilTaps()
		action()
	}

	const early = { capture: true, signal }
	window.addEventListener(
		'pointerdown',
		(e) => {
			if (e.pointerType === 'mouse') return putAway()
			if (e.pointerType !== 'touch') return
			using = true
			played = false
			startTap(e)
		},
		early,
	)
	window.addEventListener(
		'pointermove',
		(e) => {
			// A layout change can report a mouse that never moved.
			if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) putAway()
			else {
				wander(e)
				drag(e)
			}
		},
		early,
	)
	for (const type of ['pointerup', 'pointercancel'])
		window.addEventListener(
			type,
			(e) => {
				endTap(e)
				lift(e)
			},
			early,
		)
	window.addEventListener('keydown', putAway, early)
	window.addEventListener('blur', cancel, { signal })
	// Some phones put the page away without a blur.
	document.addEventListener(
		'visibilitychange',
		() => {
			if (!document.hidden || !using) return
			if (live()) owner.pause()
			cancel()
		},
		{ signal },
	)

	canvas.addEventListener(
		'pointerdown',
		(e) => {
			if (e.pointerType !== 'touch' || !live()) return
			if (!shown) show(true)
			press(e, e.clientX < window.innerWidth / 2 ? 'stick' : 'look')
		},
		{ signal },
	)
	layer.addEventListener(
		'pointerdown',
		(e) => {
			const role = e.target.closest('[data-touch]')?.dataset.touch
			if (role && e.pointerType === 'touch' && live()) press(e, role)
		},
		{ signal },
	)
	// No mouse events, magnifier or long-press menu may follow a touch we answer.
	const plain = (e) => {
		if (played && e.cancelable) e.preventDefault()
	}
	for (const node of [canvas, layer])
		node.addEventListener('touchstart', plain, { passive: false, signal })
	layer.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })

	signal.addEventListener(
		'abort',
		() => {
			owner = null
			cancel()
			layer.remove()
			document.body.classList.remove('touch-play')
			canvas.style.touchAction = touchAction
		},
		{ once: true },
	)

	return {
		// `next`: live(), look(dx, dy) in radians, act(), beckon(), release(), pause() and, in a fight, retry()
		// and tap(), which returns what a tap on the scene would do now, if anything,
		// with push(), a thumb set off on the left while no stick is up,
		// and lensFree(), whether fingers turn the replay camera.
		own(scope, next) {
			owner = next
			nodes.retry.hidden = !next.retry
			nodes.paint.hidden = true
			scope.addEventListener('abort', () => owner === next && (owner = null), { once: true })
		},
		// A finger must never ask for the mouse.
		get using() {
			return using
		},
		// The stick's push while a thumb is on it, else null.
		get move() {
			return move
		},
		held,
		// Fingers already down count for nothing until they lift and come down again.
		drop: cancel,
		shown: () => shown,
		// Phones follow a tap with mouse events of their own. We have already answered those.
		answered: () => using && (played || live()),
		// Once a frame: a pause, a blow or the end of a round takes the controls away.
		// `paint`: the colour of what the can button would bring out next, or null to hide it.
		frame(aim, calling = false, paint = null) {
			const on = live()
			if (!on && pointers.size) cancel()
			if (layer.hidden !== (!shown || !on)) layer.hidden = !shown || !on
			if (nodes.act.dataset.aim !== aim) nodes.act.dataset.aim = aim
			nodes.beckon.toggleAttribute('data-calling', calling)
			if (nodes.paint.hidden !== (paint === null)) nodes.paint.hidden = paint === null
			if (paint !== null) {
				const colour = `#${paint.toString(16).padStart(6, '0')}`
				if (nodes.paint.dataset.next !== colour) {
					nodes.paint.dataset.next = colour
					nodes.paint.style.setProperty('--next', colour)
				}
			}
		},
	}
}
