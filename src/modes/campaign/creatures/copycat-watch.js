import './copycat-watch.css'

// The Copycat bridge race's pocket stopwatch (ink & cream, Redaction numerals) and optional
// keyboard-only A/D rhythm sprint. Never interrupts the walk or leaks outside the bridge race.

const { abs, cos, max, min, sin, PI } = Math
const fmt = (s) => `${s.toFixed(3)}s`

// SVG pocket chronograph: 1 revolution = 1.000 s on the main oxide sweep hand, 0–10 s sub-dial.
function dialSvg() {
	const ticks = []
	for (let i = 0; i < 50; i++) {
		const a = (i / 50) * PI * 2 - PI / 2
		const major = i % 5 === 0
		const r0 = major ? 20.5 : 22.8
		const r1 = 25.4
		const x1 = (32 + cos(a) * r0).toFixed(2)
		const y1 = (40 + sin(a) * r0).toFixed(2)
		const x2 = (32 + cos(a) * r1).toFixed(2)
		const y2 = (40 + sin(a) * r1).toFixed(2)
		ticks.push(
			`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#26445f" stroke-width="${major ? 1.5 : 0.75}" stroke-linecap="round"/>`,
		)
	}
	const subTicks = []
	for (let i = 0; i < 10; i++) {
		const a = (i / 10) * PI * 2 - PI / 2
		const x1 = (32 + cos(a) * 5.2).toFixed(2)
		const y1 = (30 + sin(a) * 5.2).toFixed(2)
		const x2 = (32 + cos(a) * 6.8).toFixed(2)
		const y2 = (30 + sin(a) * 6.8).toFixed(2)
		subTicks.push(
			`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#26445f" stroke-width="${i % 5 === 0 ? 1.1 : 0.7}" stroke-linecap="round"/>`,
		)
	}
	return `<svg class="copycat-dial" viewBox="0 0 64 72" aria-hidden="true">
		<g class="cw-crown">
			<rect x="29" y="5" width="6" height="6" rx="1" fill="#fbf0d9" stroke="#26445f" stroke-width="1.8"/>
			<rect x="26" y="2" width="12" height="4.2" rx="1.6" fill="#fbf0d9" stroke="#26445f" stroke-width="1.8"/>
		</g>
		<g transform="rotate(34 32 40)">
			<rect x="29.6" y="7" width="4.8" height="4.5" rx="1" fill="#fbf0d9" stroke="#26445f" stroke-width="1.6"/>
		</g>
		<circle cx="32" cy="40" r="28" fill="#fbf0d9" stroke="#26445f" stroke-width="2.2"/>
		<circle class="cw-pace" cx="32" cy="40" r="26" fill="none" stroke="#d95c3c" stroke-width="2.6" stroke-linecap="round" transform="rotate(-90 32 40)"/>
		<circle cx="32" cy="40" r="25.2" fill="#fffdf4" stroke="#26445f" stroke-width="1.1"/>
		${ticks.join('')}
		<circle cx="32" cy="30" r="7.2" fill="#fbf0d9" stroke="#26445f" stroke-width="0.9"/>
		${subTicks.join('')}
		<g class="cw-sub" transform="rotate(0 32 30)">
			<line x1="32" y1="30" x2="32" y2="24.2" stroke="#26445f" stroke-width="1.35" stroke-linecap="round"/>
			<circle cx="32" cy="30" r="1.2" fill="#26445f"/>
		</g>
		<g class="cw-hand" transform="rotate(0 32 40)">
			<line x1="32" y1="46.5" x2="32" y2="17" stroke="#c94b3b" stroke-width="1.85" stroke-linecap="round"/>
			<circle cx="32" cy="40" r="2.6" fill="#fbf0d9" stroke="#26445f" stroke-width="1.4"/>
		</g>
	</svg>`
}

const STAR_SVG = `<svg class="copycat-star" viewBox="0 0 12 12" aria-hidden="true"><polygon points="6,0.8 7.5,4.2 11.2,4.6 8.4,7.1 9.2,10.8 6,8.9 2.8,10.8 3.6,7.1 0.8,4.6 4.5,4.2" fill="#c94b3b"/></svg>`

export function raceWatch(signal) {
	if (typeof document === 'undefined') {
		return { update() {}, hide() {} }
	}
	const root = document.createElement('div')
	root.className = 'copycat-watch'
	root.hidden = true
	root.innerHTML = `
		<div class="copycat-watch-row">
			${dialSvg()}
			<div class="copycat-readout" hidden>
				<div class="copycat-time">0.000s</div>
				<div class="copycat-best" hidden>${STAR_SVG}<span>Best</span><span class="copycat-best-val"></span></div>
			</div>
		</div>
		<div class="copycat-stride" hidden>
			<span class="copycat-cap" data-k="KeyA">A</span>
			<span class="copycat-cap" data-k="KeyD">D</span>
		</div>
	`
	document.body.append(root)
	signal.addEventListener('abort', () => root.remove(), { once: true })

	const hand = root.querySelector('.cw-hand')
	const sub = root.querySelector('.cw-sub')
	const pace = root.querySelector('.cw-pace')
	const readout = root.querySelector('.copycat-readout')
	const timeEl = root.querySelector('.copycat-time')
	const bestRow = root.querySelector('.copycat-best')
	const bestVal = root.querySelector('.copycat-best-val')
	const star = root.querySelector('.copycat-star')
	const strideRow = root.querySelector('.copycat-stride')
	const capA = root.querySelector('[data-k="KeyA"]')
	const capD = root.querySelector('[data-k="KeyD"]')

	let lastPhase = ''
	let lastText = ''
	let lastBest = ''

	function hide() {
		root.hidden = true
	}

	function update({ visible, phase, elapsed, time, won, best, newBest, fading, keyboard, sprint }) {
		const show = visible && phase !== 'idle'
		root.hidden = !show
		if (!show) return
		root.classList.toggle('fading', !!fading)
		if (phase !== lastPhase) {
			root.dataset.phase = phase
			lastPhase = phase
		}
		root.dataset.won = won ? 'true' : 'false'

		const shown = phase === 'done' ? time : phase === 'running' ? elapsed : 0
		const sweepDeg = ((shown % 1) * 360).toFixed(2)
		const subDeg = (((shown % 10) / 10) * 360).toFixed(2)
		hand.setAttribute('transform', `rotate(${sweepDeg} 32 40)`)
		sub.setAttribute('transform', `rotate(${subDeg} 32 30)`)
		pace.style.setProperty('--pace', (phase === 'running' ? (sprint?.cadence ?? 0) : 0).toFixed(3))

		const done = phase === 'done' && Number.isFinite(time)
		readout.hidden = !done
		if (done) {
			const text = fmt(time)
			if (text !== lastText) {
				timeEl.textContent = text
				lastText = text
			}
			const hasBest = Number.isFinite(best) && best > 0
			bestRow.hidden = !hasBest
			if (hasBest) {
				const bText = fmt(best)
				if (bText !== lastBest) {
					bestVal.textContent = bText
					lastBest = bText
				}
				bestRow.classList.toggle('is-new', !!newBest)
				star.hidden = !newBest
			}
		}

		// Quiet A/D cue only for keyboard players during an active race.
		const showCaps = !!keyboard && (phase === 'armed' || phase === 'running') && sprint?.active
		strideRow.hidden = !showCaps
		if (showCaps) {
			const cadence = sprint.cadence ?? 0
			const hitKey = sprint.flash > 0 ? sprint.lastKey : null
			// Gently alternate a subtle highlight while idle; once pumping, cue the opposite key.
			const cueKey =
				cadence > 0.08 && sprint.lastKey
					? sprint.lastKey === 'KeyA'
						? 'KeyD'
						: 'KeyA'
					: Math.floor((sprint.clock ?? 0) * 2.6) % 2 === 0
						? 'KeyA'
						: 'KeyD'
			capA.classList.toggle('hit', hitKey === 'KeyA')
			capD.classList.toggle('hit', hitKey === 'KeyD')
			capA.classList.toggle('cue', hitKey !== 'KeyA' && cueKey === 'KeyA')
			capD.classList.toggle('cue', hitKey !== 'KeyD' && cueKey === 'KeyD')
		}
	}

	return { update, hide }
}

// Optional arcade sprint: alternating fresh A/D keystrokes while running forward on the bridge race.
// Rewards rhythm (0.12–0.38 s between alternating taps), ignores key-repeat and frantic mash,
// preserves steering on held A/D, and zeroes immediately off the bridge.
export function raceSprint() {
	let clock = 0
	let active = false
	let cadence = 0 // 0..1
	let lastKey = null
	let lastAt = -Infinity
	let dampen = 0 // brief lateral softening right on an alternating stroke
	let flash = 0
	let pendingCue = false

	function reset() {
		cadence = 0
		lastKey = null
		lastAt = -Infinity
		dampen = 0
		flash = 0
		pendingCue = false
		active = false
	}

	function stroke(code) {
		if (!active || (code !== 'KeyA' && code !== 'KeyD')) return
		const gap = clock - lastAt
		if (lastKey && code !== lastKey) {
			if (gap >= 0.12 && gap <= 0.38) {
				// Sweet-spot alternating rhythm.
				cadence = min(1, cadence + 0.36)
				dampen = 0.14
				pendingCue = true
			} else if ((gap >= 0.085 && gap < 0.12) || (gap > 0.38 && gap <= 0.56)) {
				// Slightly quick or slow, still alternating.
				cadence = min(1, cadence + 0.16)
				dampen = 0.12
				pendingCue = true
			}
			// Below 0.085 s (frantic/macro mash) or > 0.56 s (idle): no cadence reward.
		}
		lastKey = code
		lastAt = clock
		flash = 0.14
	}

	// Called once per sim frame in stepWalk before sim.step. Returns move untouched outside the race.
	function stride(move, onRaceBridge, dir, yaw, dt) {
		if (!onRaceBridge || !(dt > 0)) {
			if (active || cadence > 0) reset()
			return move
		}
		active = true
		clock += dt
		dampen = max(0, dampen - dt)
		flash = max(0, flash - dt)

		// Player world-space wish direction from local move (x right, z back; forward is move.z < 0).
		const s = sin(yaw),
			c = cos(yaw)
		const mx = move.x * c + move.z * s
		// Bridge +u is west (-x), so dir > 0 heads west (mx < 0) and dir < 0 heads east (mx > 0).
		const alongRace = -mx * dir
		const pushingForward = move.z < -0.2 && alongRace > 0.35

		if (!pushingForward) {
			cadence = max(0, cadence - dt * 3.5)
			return move
		}

		// Gentle decay between strokes; rhythm sustains peak, stopping strokes winds smoothly down.
		const idle = clock - lastAt
		const decay = idle > 0.42 ? 1.5 : 0.75
		cadence = max(0, cadence - dt * decay)

		if (cadence <= 0.001 && dampen <= 0) return move

		const boost = 1 + 0.34 * cadence // up to 1.34× walk speed (~6.10 m/s), still below Copycat's 7.5 m/s
		// Keep held steering intact; only soften the tiny sideways kick on the beat of an alternating tap
		// while restoring the full forward stride component that diagonal normalization would otherwise dip.
		if (dampen > 0 && abs(move.x) > 0) {
			const forward = max(abs(move.z), min(1, Math.hypot(move.x, move.z)))
			return { x: move.x * 0.25, z: -forward * boost }
		}
		return { x: move.x, z: move.z * boost }
	}

	function takeCue() {
		if (!pendingCue) return false
		pendingCue = false
		return true
	}

	return {
		stroke,
		stride,
		reset,
		takeCue,
		get state() {
			return { active, cadence, lastKey, flash, clock }
		},
	}
}
