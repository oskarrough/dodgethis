import { keyCapHtml } from '../../../core/keycap.js'
import './copycat-watch.css'

// The Copycat bridge race's pocket stopwatch (ink & cream, Redaction numerals) and optional
// keyboard-only A/D rhythm sprint. Never interrupts the walk or leaks outside the bridge race.

const { cos, min, sin, PI } = Math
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
				<div class="copycat-result"><span class="copycat-outcome"></span><span class="copycat-time">0.000s</span></div>
				<div class="copycat-best" hidden>${STAR_SVG}<span>Best</span><span class="copycat-best-val"></span></div>
			</div>
		</div>
		<div class="copycat-stride" hidden>
			Alternate ${keyCapHtml('A')} ${keyCapHtml('D')} to sprint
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
	const [capA, capD] = strideRow.querySelectorAll('.key-cap')
	const outcome = root.querySelector('.copycat-outcome')
	let learned = false

	document.body.append(strideRow)
	signal.addEventListener('abort', () => strideRow.remove(), { once: true })

	let lastPhase = ''
	let lastText = ''
	let lastBest = ''

	function hide() {
		strideRow.hidden = true
		root.hidden = true
	}

	function update({
		visible,
		phase,
		elapsed,
		time,
		won,
		best,
		newBest,
		fading,
		keyboard,
		sprint,
		atFinish,
	}) {
		// Show the beat until the runner has picked it up.
		if (sprint.cadence >= 0.9) learned = true
		strideRow.hidden = !visible || !keyboard || learned || !((atFinish && !fading) || sprint.active)
		if (!strideRow.hidden) {
			const nextA = sprint.lastKey
				? sprint.lastKey === 'KeyD'
				: Math.floor(performance.now() * 0.003) % 2 === 0
			capA.classList.toggle('cue', nextA)
			capD.classList.toggle('cue', !nextA)
			capA.classList.toggle('hit', sprint.flash && !nextA)
			capD.classList.toggle('hit', sprint.flash && nextA)
		}
		const show = visible && phase !== 'idle'
		root.hidden = !show
		if (!show) return
		root.classList.toggle('fading', !!fading)
		if (phase !== lastPhase) {
			root.dataset.phase = phase
			lastPhase = phase
			if (phase === 'done') outcome.textContent = won ? 'You won' : 'Copycat won'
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
	}

	return { update, hide }
}

// Two fresh, opposite taps commit a stride. A held key still steers.
export function raceSprint() {
	// Two to four footfalls a second, with time to lift one finger after the other lands.
	const beat = 0.56
	const recover = 0.85
	let active = false
	let clock = 0
	let cadence = 0
	let lastKey = null
	let lastAt = -Infinity
	let pendingCue = false
	let steps = [] // the last few footfalls of an unbroken run, heel and beat

	function reset() {
		active = false
		clock = cadence = 0
		lastKey = null
		lastAt = -Infinity
		pendingCue = false
		steps = []
	}

	function stroke(code) {
		if (!active || (code !== 'KeyA' && code !== 'KeyD')) return
		const gap = clock - lastAt
		if (lastKey && code !== lastKey && gap <= recover) {
			cadence = gap <= beat ? min(1, cadence + 0.5) : 0.5
			pendingCue = true
		} else {
			cadence = 0
			steps = []
		}
		steps = [...steps.slice(-5), { left: code === 'KeyA', at: clock }]
		lastKey = code
		lastAt = clock
	}

	function stride(move, dir, yaw, dt) {
		if (!dir || dir * sin(yaw) < 0.65 || move.z > 0 || !(dt > 0)) {
			if (active) reset()
			return move
		}
		active = true
		clock += dt
		const idle = clock - lastAt
		if (idle > recover) lastKey = null
		if (idle > beat) {
			cadence = 0
			return move
		}
		// The first foot gives the other one a beat to join it, without a sideways lurch.
		if (!cadence) return { x: 0, z: move.z < 0 ? -1 : 0 }

		// Project the bridge axis into camera space, even with Copycat off to one side.
		const speed = -dir * (1.7 + 0.3 * cadence)
		return { x: speed * cos(yaw), z: speed * sin(yaw) }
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
		// How you were running, or nothing if it wasn't by alternate feet.
		get steps() {
			return cadence && steps.length > 2 ? steps : null
		},
		get state() {
			return { active, cadence, lastKey, flash: clock - lastAt < 0.14 }
		},
	}
}
