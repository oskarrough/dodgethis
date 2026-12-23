import { fontFamily, watchFont } from '../../../core/fonts.js'
import T from '../tune.js'
import './scrubber.css'

// The replay and Studio scrubber:
// - Horizontal drag on the groove seeks 1:1 across the recorded fight.
// - Pulling upward (or holding Shift) unfurls a cylindrical vernier drum whose tick spacing stretches
//   continuously down to 1/32x, rolling 1:1 under your finger without jumping on entry or release.
// - Magnetic impact detents in fine gear, flywheel inertia on a flick,
//   1x / 1/4x hands-free preview, and a direct toggle between Salvia's eyes and independent 3D camera.

const INK = '#26445f'
const MUTED = '#5f7897'
const CREAM = '#fffdf4'
const PAPER = '#fbf0d9'
const WASH = '#f6cf9c'
const GOLD = '#ffd35d'
const CLAY = '#c96a4b'
const TEAL = '#387369'

function clamp(v, lo, hi) {
	return Math.max(lo, Math.min(hi, v))
}

function gearLabel(gear) {
	if (gear > 0.72) return ''
	if (gear > 0.36) return '½×'
	if (gear > 0.18) return '¼×'
	if (gear > 0.095) return '⅛×'
	if (gear > 0.048) return '1⁄16×'
	return '1⁄32×'
}

// A short recording reads as “28 / 28 ms”, not a pair of near-zero decimals.
function timeReadout(t, end) {
	if (end < 1) return `${Math.round(t * 1000)} / ${Math.round(end * 1000)} ms`
	return `${t.toFixed(2)} / ${end.toFixed(2)} s`
}

// `loop` wraps a preview that reaches the end back to the start; `autoplay` starts one on open.
export function createScrubber(
	parent,
	signal,
	{ onToggleCamera, sounds, loop = false, autoplay = false } = {},
) {
	const root = document.createElement('section')
	root.className = 'jars-scrubber'
	root.setAttribute('aria-label', 'Time scrubber')
	root.hidden = true
	root.innerHTML = `
		<div class="jars-scrub-row">
			<div class="jars-scrub-stage">
				<small class="jars-scrub-hint">Pull up for finer control</small>
				<canvas class="jars-scrub-canvas" tabindex="0" role="slider" aria-label="Fight time" title="Drag up for finer control"></canvas>
				<div class="jars-scrub-loupe" aria-hidden="true">
					<span class="jars-scrub-now"></span>
					<span class="jars-scrub-gear" hidden></span>
				</div>
			</div>
			<div class="jars-scrub-clock">
				<span class="jars-scrub-time" aria-hidden="true"></span>
				<button type="button" class="jars-scrub-end" data-quiet hidden>
					<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5">
						<path d="M3 12h12m-5-6 6 6-6 6M21 5v14"/>
					</svg>
				</button>
			</div>
			<div class="jars-scrub-keys">
				<button type="button" class="jars-scrub-play" data-quiet aria-label="Preview" aria-pressed="false" title="Play the recording from the needle">
					<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
						<path class="jars-scrub-icon-play" d="M7 4.5v15l12.5-7.5z"/>
						<path class="jars-scrub-icon-pause" d="M6 4.5h4.2v15H6zm7.8 0H18v15h-4.2z"/>
					</svg>
				</button>
				<button type="button" class="jars-scrub-speed" data-quiet aria-label="Preview speed" title="Toggle slow-motion preview" aria-pressed="false">1×</button>
				<button type="button" class="jars-scrub-cam" data-quiet aria-label="Independent 3D camera (V)" title="Toggle Salvia POV / Free 3D camera (V)" aria-pressed="false">
					<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6Z"/>
						<circle cx="12" cy="12" r="3"/>
					</svg>
				</button>
			</div>
		</div>`
	parent.append(root)
	root.addEventListener(
		'click',
		(e) => {
			if (e.detail) e.target.closest('button')?.blur()
		},
		{ signal },
	)

	for (const type of ['pointerdown', 'pointermove', 'mousedown', 'click', 'wheel', 'contextmenu'])
		root.addEventListener(type, (e) => e.stopPropagation(), { signal })

	const playBtn = root.querySelector('.jars-scrub-play')
	const speedBtn = root.querySelector('.jars-scrub-speed')
	const camBtn = root.querySelector('.jars-scrub-cam')
	camBtn.hidden = !onToggleCamera
	const endBtn = root.querySelector('.jars-scrub-end')
	const readout = root.querySelector('.jars-scrub-time')
	const stage = root.querySelector('.jars-scrub-stage')
	const canvas = root.querySelector('.jars-scrub-canvas')
	const loupeNow = root.querySelector('.jars-scrub-now')
	const loupeGear = root.querySelector('.jars-scrub-gear')
	const ctx = canvas.getContext('2d')

	let timeline = null
	let markers = []
	let currentT = 0
	let rawT = 0
	let startT = 0
	let endT = 0
	let visible = false
	let previewPlaying = false
	let slowPreview = false
	let drag = null
	let hoverX = null
	let gear = 1
	let fineVisual = 0 // 0..1 eased height of the unfurled vernier drum
	let velocity = 0 // world seconds per real second (flywheel inertia)
	let springTarget = null

	let lastMagnetT = null
	let lastRatchetQuant = null
	const arrowShuttle = new Set()
	let shuttleAge = 0
	let numberFont = fontFamily('number')
	let dirty = true
	let profile = null

	const unwatch = watchFont('number', () => {
		numberFont = fontFamily('number')
		dirty = true
	})

	signal.addEventListener('abort', unwatch, { once: true })

	let cssW = 0,
		cssH = 0,
		faceH = 0,
		laneH = 0,
		trackPad = 0,
		dpr = 1
	function measure() {
		const rect = canvas.getBoundingClientRect()
		if (rect.width <= 0 || rect.height <= 0) return
		const nextDpr = Math.min(2.5, window.devicePixelRatio || 1)
		if (Math.abs(rect.width - cssW) < 0.5 && Math.abs(rect.height - cssH) < 0.5 && nextDpr === dpr)
			return
		cssW = rect.width
		cssH = rect.height
		faceH = stage.getBoundingClientRect().height
		laneH = clamp(Math.round(faceH * 0.26), 20, 34)
		trackPad = Math.round(laneH * 0.55) + 5
		dpr = nextDpr
		canvas.width = Math.round(cssW * dpr)
		canvas.height = Math.round(cssH * dpr)
		profile = null
		dirty = true
	}
	// The HUD lifts its corner keys over the docked instrument on a phone.
	const ro = new ResizeObserver(() => {
		measure()
		parent.style.setProperty('--jars-scrub-h', `${Math.round(root.offsetHeight)}px`)
	})
	ro.observe(stage)
	ro.observe(root)
	signal.addEventListener('abort', () => ro.disconnect(), { once: true })

	const trackWidth = () => Math.max(40, cssW - trackPad * 2)
	const xForTime = (t) => {
		const span = Math.max(1e-4, endT - startT)
		return trackPad + clamp((t - startT) / span, 0, 1) * trackWidth()
	}
	const timeForX = (x) => {
		const span = Math.max(0, endT - startT)
		return startT + clamp((x - trackPad) / trackWidth(), 0, 1) * span
	}

	function emitSeek(nextT, { playAudio = true, speed = 1 } = {}) {
		const prev = currentT
		const clamped = clamp(nextT, startT, endT)
		const dt = clamped - prev
		currentT = clamped
		if (playAudio && timeline && Math.abs(dt) > 1e-6) {
			// Ratchet divisions adapt automatically to the current vernier gear.
			const div = gear <= 0.12 ? 1 / 60 : gear <= 0.4 ? 0.05 : Math.max(0.08, (endT - startT) / 36)
			const quant = Math.floor(clamped / div)
			if (lastRatchetQuant !== null && quant !== lastRatchetQuant) {
				const pan = ((clamped - startT) / Math.max(0.01, endT - startT)) * 2 - 1
				const rate = 0.88 + clamp(Math.abs(speed), 0, 3) * 0.14 + (1 - gear) * 0.2
				sounds?.tick({ rate, pan: pan * 0.28 })
			}
			lastRatchetQuant = quant

			// Tactile whisper for fight events crossed during this scrub delta.
			const crossed = timeline.eventsBetween?.(prev, clamped) ?? []
			if (crossed.length) {
				const latest = crossed.at(-1)
				sounds?.scrubFact(latest, Math.sign(dt), Math.abs(speed))
			}
			if (
				(clamped <= startT + 1e-6 && prev > startT + 1e-4) ||
				(clamped >= endT - 1e-6 && prev < endT - 1e-4)
			) {
				sounds?.tick({ rate: clamped >= endT - 1e-6 ? 1.32 : 0.76, accent: true })
			}
		}
		dirty = true
	}

	function applyMagnet(candidateT) {
		if (!timeline || gear > 0.48) {
			lastMagnetT = null
			return candidateT
		}
		const window = T.time.magnetWindow * Math.sqrt(gear)
		const near = timeline.nearestMarker(candidateT)
		if (!near) {
			lastMagnetT = null
			return candidateT
		}
		const diff = candidateT - near.t
		if (Math.abs(diff) >= window) {
			lastMagnetT = null
			return candidateT
		}
		if (lastMagnetT !== near.t) {
			lastMagnetT = near.t
			sounds?.tick({ rate: 1.38, accent: true })
			globalThis.navigator?.vibrate?.(4)
		}
		// Smooth inflection well: pauses gently over the exact contact instant without trapping the finger.
		return candidateT - T.time.magnetPull * (window / Math.PI) * Math.sin((Math.PI * diff) / window)
	}

	function setPreviewPlaying(on) {
		if (previewPlaying === on) return
		previewPlaying = on
		playBtn.setAttribute('aria-pressed', String(on))
		playBtn.title = on ? 'Pause the preview' : 'Play the recording from the needle'
		root.classList.toggle('previewing', on)
		dirty = true
	}

	playBtn.onclick = () => {
		if (!timeline || endT <= startT) return
		springTarget = null
		velocity = 0
		if (!previewPlaying && currentT >= endT - 0.02) {
			rawT = startT
			emitSeek(startT)
		}
		setPreviewPlaying(!previewPlaying)
	}

	speedBtn.onclick = () => {
		slowPreview = !slowPreview
		speedBtn.textContent = slowPreview ? '¼×' : '1×'
		speedBtn.setAttribute('aria-pressed', String(slowPreview))
		sounds?.tick({ rate: slowPreview ? 0.85 : 1.18, accent: true })
	}

	camBtn.onclick = () => {
		onToggleCamera?.()
		sounds?.tick({ rate: 1.12, accent: true })
	}

	endBtn.onclick = () => {
		setPreviewPlaying(false)
		velocity = 0
		gear = 1
		springTarget = endT
		sounds?.lockLive()
	}

	// Pointer / Touch Scrubbing + Vertical Fine-Seeking Gesture
	canvas.addEventListener(
		'pointerdown',
		(e) => {
			if (drag || !visible || !timeline || (e.button !== 0 && e.pointerType === 'mouse')) return
			e.preventDefault()
			measure()
			canvas.setPointerCapture(e.pointerId)
			setPreviewPlaying(false)
			velocity = 0
			springTarget = null
			const rect = canvas.getBoundingClientRect()
			const localX = e.clientX - rect.left
			const thumbX = xForTime(currentT)
			const grabbedThumb = rect.bottom - e.clientY <= laneH + 12 && Math.abs(localX - thumbX) <= 22
			if (!grabbedThumb) {
				rawT = timeForX(localX)
				lastRatchetQuant = null
				emitSeek(rawT, { playAudio: true, speed: 1 })
				sounds?.tick({ rate: 1.05, accent: true })
			} else {
				rawT = currentT
				sounds?.tick({ rate: 0.98, accent: true })
			}
			drag = {
				id: e.pointerId,
				rect,
				grabOffset: grabbedThumb ? thumbX - localX : 0,
				lastX: e.clientX,
				lastMoveAt: performance.now(),
				// A press anywhere in the graph starts in coarse gear.
				startY: e.clientY,
				fineEngaged: e.shiftKey,
			}
			gear = e.shiftKey ? 0.16 : 1
			root.classList.add('dragging')
			root.querySelector('.jars-scrub-hint').hidden = true
			dirty = true
		},
		{ signal },
	)

	canvas.addEventListener(
		'pointermove',
		(e) => {
			const rect = drag?.rect ?? canvas.getBoundingClientRect()
			if (!drag) {
				if (e.pointerType === 'mouse') {
					hoverX = clamp(e.clientX - rect.left, trackPad, cssW - trackPad)
					dirty = true
				}
				return
			}
			if (e.pointerId !== drag.id) return
			const now = performance.now()
			const dtReal = Math.max(0.002, (now - drag.lastMoveAt) / 1000)
			const dx = e.clientX - drag.lastX
			drag.lastX = e.clientX
			drag.lastMoveAt = now

			// Vertical distance pulled away from the track groove (upward into the court, or downward, or Shift).
			const upPull = Math.max(0, drag.startY - e.clientY)
			const downPull = Math.max(0, e.clientY - (drag.startY + 26))
			const lift = Math.max(upPull, downPull) + (e.shiftKey ? 105 : 0)
			const pull = Math.max(0, lift - T.time.fineStart)
			gear = pull <= 0 ? 1 : Math.max(T.time.minGear, 1 / (1 + (pull / T.time.fineScale) ** 1.65))
			if (pull > 0) drag.fineEngaged = true

			const span = Math.max(0.001, endT - startT)
			const w = trackWidth()
			let nextT
			if (!drag.fineEngaged) {
				// Coarse 1:1 direct positioning along the bar, decaying initial thumb offset smoothly.
				drag.grabOffset *= Math.exp(-Math.abs(dx) / 28)
				const localX = e.clientX - rect.left + drag.grabOffset
				rawT = timeForX(localX)
				nextT = rawT
			} else {
				// Differential vernier coupling: changing vertical gear never jumps `t`, and lifting off keeps your frame.
				rawT = clamp(rawT + (dx / w) * span * gear, startT, endT)
				nextT = applyMagnet(rawT)
			}
			const instVel = (nextT - currentT) / dtReal
			velocity = velocity * 0.45 + instVel * 0.55
			emitSeek(nextT, { playAudio: true, speed: Math.abs(velocity) })
		},
		{ signal },
	)

	function finishDrag(e) {
		if (!drag || e.pointerId !== drag.id) return
		const idleSinceMove = (performance.now() - drag.lastMoveAt) / 1000
		if (
			drag.fineEngaged ||
			e.type !== 'pointerup' ||
			idleSinceMove > 0.065 ||
			Math.abs(velocity) < 0.18
		)
			velocity = 0
		else velocity = clamp(velocity, -14, 14)
		drag = null
		gear = 1
		lastMagnetT = null
		root.classList.remove('dragging')
		dirty = true
	}
	canvas.addEventListener('lostpointercapture', finishDrag, { signal })
	canvas.addEventListener('pointerup', finishDrag, { signal })
	canvas.addEventListener('pointercancel', finishDrag, { signal })
	canvas.addEventListener(
		'pointerleave',
		() => {
			if (hoverX !== null) {
				hoverX = null
				dirty = true
			}
		},
		{ signal },
	)

	// Wheel / Trackpad scrubbing directly over the scrubber bar
	root.addEventListener(
		'wheel',
		(e) => {
			if (!visible || !timeline) return
			e.preventDefault()
			setPreviewPlaying(false)
			springTarget = null
			const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
			const scale = e.shiftKey ? 0.0007 : 0.0038
			const spanScale = clamp((endT - startT) * 0.12, 0.35, 2.4)
			const step = delta * scale * spanScale
			gear = e.shiftKey ? 0.15 : 0.6
			rawT = clamp(currentT + step, startT, endT)
			velocity = e.shiftKey ? 0 : clamp(step * 18, -8, 8)
			emitSeek(rawT, { playAudio: true, speed: Math.abs(velocity) })
		},
		{ passive: false, signal },
	)

	// Keyboard time manipulation while paused:
	// - `,` / `.` : exact 1/60 s frame step (Shift: 1/240 s micro-step)
	// - `←` / `→` : tap steps 1/30 s, hold shuttles smoothly
	// - `[` / `]` : jump between recorded fight events
	// - `V`       : toggle Salvia POV / Free 3D camera
	window.addEventListener(
		'keydown',
		(e) => {
			if (!visible || !timeline || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
			if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return
			if (e.code === 'Home' || e.code === 'End') {
				e.preventDefault()
				setPreviewPlaying(false)
				velocity = 0
				springTarget = null
				emitSeek(e.code === 'Home' ? startT : endT)
				return
			}
			if (e.code === 'KeyV' && !e.repeat) {
				e.preventDefault()
				e.stopPropagation()
				onToggleCamera?.()
				sounds?.tick({ rate: 1.12, accent: true })
				return
			}
			if (e.code === 'Comma' || e.code === 'Period') {
				e.preventDefault()
				e.stopPropagation()
				setPreviewPlaying(false)
				velocity = 0
				springTarget = null
				const dir = e.code === 'Period' ? 1 : -1
				const frameDt = e.shiftKey ? 1 / 240 : 1 / 60
				gear = e.shiftKey ? 0.08 : 0.25
				rawT = clamp(currentT + dir * frameDt, startT, endT)
				sounds?.tick({ rate: dir > 0 ? 1.14 : 0.88, accent: e.shiftKey })
				emitSeek(rawT, { playAudio: true, speed: 0.5 })
				return
			}
			if ((e.code === 'BracketLeft' || e.code === 'BracketRight') && !e.repeat) {
				e.preventDefault()
				e.stopPropagation()
				setPreviewPlaying(false)
				velocity = 0
				const dir = e.code === 'BracketRight' ? 1 : -1
				const target = timeline.nearestMarker(currentT, dir)
				springTarget = target ? target.t : dir < 0 ? startT : endT
				sounds?.tick({ rate: dir > 0 ? 1.24 : 0.82, accent: true })
				return
			}
			if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
				e.preventDefault()
				e.stopPropagation()
				setPreviewPlaying(false)
				springTarget = null
				velocity = 0
				if (!e.repeat) {
					arrowShuttle.add(`${e.code}:${e.shiftKey ? 'fine' : 'coarse'}`)
					shuttleAge = 0
					const dir = e.code === 'ArrowRight' ? 1 : -1
					const step = e.shiftKey ? 1 / 120 : 1 / 30
					gear = e.shiftKey ? 0.12 : 0.35
					rawT = clamp(currentT + dir * step, startT, endT)
					sounds?.tick({ rate: dir > 0 ? 1.1 : 0.9 })
					emitSeek(rawT, { playAudio: true, speed: 0.6 })
				}
			}
		},
		{ capture: true, signal },
	)

	window.addEventListener(
		'keyup',
		(e) => {
			if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
				for (const key of arrowShuttle) if (key.startsWith(e.code)) arrowShuttle.delete(key)
				if (!arrowShuttle.size && !drag) gear = 1
			}
		},
		{ capture: true, signal },
	)
	window.addEventListener(
		'blur',
		() => {
			arrowShuttle.clear()
			setPreviewPlaying(false)
			springTarget = null
			drag = null
			velocity = 0
			root.classList.remove('dragging')
		},
		{ signal },
	)

	function drawMarkerGem(g, kind, x, y, scale = 1, precision = false) {
		g.save()
		g.translate(x, y)
		g.scale(scale, scale)
		g.lineWidth = 1.35
		g.strokeStyle = INK
		if (kind === 'shatter') {
			g.fillStyle = CLAY
			g.beginPath()
			g.moveTo(0, -5.2)
			g.lineTo(4.4, -0.4)
			g.lineTo(0, 5.2)
			g.lineTo(-4.4, -0.4)
			g.closePath()
			g.fill()
			g.stroke()
			if (precision) {
				g.fillStyle = CREAM
				g.beginPath()
				g.arc(0, -0.4, 1.5, 0, Math.PI * 2)
				g.fill()
			}
		} else if (kind === 'pop') {
			g.fillStyle = GOLD
			g.beginPath()
			for (let i = 0; i < 8; i++) {
				const r = i % 2 === 0 ? 5 : 2.1
				const a = (i * Math.PI) / 4
				if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
				else g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
			}
			g.closePath()
			g.fill()
			g.stroke()
		} else if (kind === 'throw' || kind === 'catch') {
			g.fillStyle = GOLD
			g.beginPath()
			g.arc(0, 0, kind === 'catch' ? 3.8 : 3.3, 0, Math.PI * 2)
			g.fill()
			g.stroke()
			if (kind === 'catch') {
				g.fillStyle = INK
				g.beginPath()
				g.arc(0, 0, 1.15, 0, Math.PI * 2)
				g.fill()
			}
		} else if (kind === 'knock') {
			g.fillStyle = INK
			g.beginPath()
			for (let i = 0; i < 10; i++) {
				const r = i % 2 === 0 ? 5.6 : 2.3
				const a = (i * Math.PI) / 5 - Math.PI / 2
				if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
				else g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
			}
			g.closePath()
			g.fill()
		} else if (kind === 'arrive') {
			g.fillStyle = TEAL
			g.fillRect(-1.4, -4, 2.8, 8)
		} else if (kind === 'crack') {
			g.strokeStyle = CLAY
			g.lineWidth = 1.6
			g.beginPath()
			g.moveTo(-1.5, -3.5)
			g.lineTo(1.2, 0)
			g.lineTo(-1, 3.5)
			g.stroke()
		} else if (kind === 'spit') {
			g.fillStyle = MUTED
			g.beginPath()
			g.arc(0, 0, 1.8, 0, Math.PI * 2)
			g.fill()
		}
		g.restore()
	}

	function roundRectPath(g, x, y, w, h, r) {
		g.beginPath()
		g.roundRect(x, y, w, h, r)
	}

	// The recording stays still while the needle moves. Trace its speed once per
	// opening or resize, in the same world-time coordinates as the event marks.
	function speedProfile(top, height) {
		const line = new Path2D()
		const bottom = top + height
		let x, y
		timeline.forEachSpeed((time, speed) => {
			const nextY = bottom - 2 - clamp(speed, 0, 1) * (height - 5)
			const nextX = xForTime(time)
			if (y === undefined) {
				line.moveTo(0, nextY)
				line.lineTo(nextX, nextY)
			} else if (Math.abs(nextY - y) < 0.1) {
				x = nextX
				return
			} else {
				line.lineTo(x, y)
				line.lineTo(nextX, nextY)
			}
			x = nextX
			y = nextY
		})
		// The trace runs on flat to both edges of its cell, so the graph meets the casing.
		line.lineTo(x, y)
		line.lineTo(cssW, y)
		const wash = new Path2D(line)
		wash.lineTo(cssW, bottom)
		wash.lineTo(0, bottom)
		wash.closePath()
		return { line, wash }
	}

	function paintCanvas() {
		dirty = false
		measure()
		const g = ctx
		g.save()
		g.scale(dpr, dpr)
		g.clearRect(0, 0, cssW, cssH)

		const span = Math.max(0.001, endT - startT)
		const w = trackWidth()
		const left = trackPad
		const right = left + w
		const grooveY = cssH - faceH + 2
		const grooveH = faceH - 6 - laneH
		const laneY = grooveY + grooveH + laneH / 2
		const needleX = xForTime(currentT)

		// Pulling up unfolds the fine scale above the main graph.
		if (fineVisual > 0.015) {
			const fv = fineVisual
			const drumW = Math.min(w, Math.max(180, w * 0.88))
			const drumHalf = drumW / 2
			const drumCenter = clamp(needleX, left + drumHalf, right - drumHalf)
			const drumLeft = drumCenter - drumHalf
			const drumRight = drumCenter + drumHalf
			const drumH = 27 * fv
			const drumY = grooveY - 7 - drumH

			// Loupe projection bracket from main groove up to the vernier drum
			const halfWindow = Math.max(0.04, span * gear * 0.44)
			const winL = xForTime(currentT - halfWindow)
			const winR = xForTime(currentT + halfWindow)
			g.save()
			g.globalAlpha = 0.22 * fv
			g.fillStyle = WASH
			g.beginPath()
			g.moveTo(winL, grooveY)
			g.lineTo(drumLeft + 4, drumY + drumH)
			g.lineTo(drumRight - 4, drumY + drumH)
			g.lineTo(winR, grooveY)
			g.closePath()
			g.fill()
			g.strokeStyle = INK
			g.globalAlpha = 0.42 * fv
			g.lineWidth = 1
			g.beginPath()
			g.moveTo(winL, grooveY)
			g.lineTo(drumLeft + 4, drumY + drumH)
			g.moveTo(winR, grooveY)
			g.lineTo(drumRight - 4, drumY + drumH)
			g.stroke()
			g.restore()

			// Paper drum: a flat cut strip with one pen line, like the rest of the sheet
			g.save()
			g.globalAlpha = clamp(fv * 1.15, 0, 1)
			roundRectPath(g, drumLeft, drumY, drumW, drumH, 4)
			g.fillStyle = CREAM
			g.fill()
			g.clip()

			// Vernier tick spacing stretches 1:1 with `1 / gear`
			const pxPerSec = w / (span * Math.max(T.time.minGear, gear))
			const stepOptions = [1 / 60, 0.05, 0.1, 0.25, 0.5, 1, 2, 5]
			let minorStep = stepOptions.find((s) => s * pxPerSec >= 8.5) ?? 5
			const majorEvery = minorStep === 1 / 60 ? 6 : minorStep === 0.05 ? 4 : 5
			const visibleSpan = (drumHalf / pxPerSec) * 1.35
			const tFirst = Math.max(startT, Math.floor((currentT - visibleSpan) / minorStep) * minorStep)
			const tLast = Math.min(endT, currentT + visibleSpan)

			g.font = `11px ${numberFont}`
			g.textAlign = 'center'
			g.textBaseline = 'top'
			for (let tickT = tFirst; tickT <= tLast + 1e-7; tickT += minorStep) {
				if (tickT < startT - 1e-6) continue
				const linearOffset = (tickT - currentT) * pxPerSec
				const norm = linearOffset / (drumHalf * 1.08)
				if (Math.abs(norm) >= 1) continue
				// Cylindrical barrel foreshortening near the drum rims
				const projected = Math.sin(norm * (Math.PI * 0.48)) * drumHalf * 0.96
				const tx = drumCenter + projected
				const foreshorten = Math.cos(norm * (Math.PI * 0.46))
				const idx = Math.round(tickT / minorStep)
				const isMajor = idx % majorEvery === 0
				const hTick = (isMajor ? 11 : 5.5) * fv
				g.strokeStyle = INK
				g.globalAlpha = (isMajor ? 0.85 : 0.42) * foreshorten * fv
				g.lineWidth = isMajor ? 1.4 : 1
				g.beginPath()
				g.moveTo(tx, drumY + drumH)
				g.lineTo(tx, drumY + drumH - hTick)
				g.stroke()
				if (isMajor && drumH > 19 && foreshorten > 0.42) {
					g.fillStyle = INK
					g.globalAlpha = 0.78 * foreshorten * fv
					const labelDigits = minorStep * majorEvery < 0.9 ? 1 : 0
					g.fillText(`${tickT.toFixed(labelDigits)}`, tx, drumY + 3)
				}
			}

			// Magnified event gems rolling across the vernier drum
			g.globalAlpha = fv
			for (const m of markers) {
				const linearOffset = (m.t - currentT) * pxPerSec
				const norm = linearOffset / (drumHalf * 1.08)
				if (Math.abs(norm) >= 0.96) continue
				const tx = drumCenter + Math.sin(norm * (Math.PI * 0.48)) * drumHalf * 0.96
				const foreshorten = Math.cos(norm * (Math.PI * 0.46))
				drawMarkerGem(g, m.kind, tx, drumY + drumH * 0.56, 0.95 * foreshorten, !!m.precision)
			}

			// Center brass hairline on the vernier drum
			g.strokeStyle = CLAY
			g.globalAlpha = fv
			g.lineWidth = 1.8
			g.beginPath()
			g.moveTo(drumCenter, drumY)
			g.lineTo(drumCenter, drumY + drumH)
			g.stroke()
			g.restore()

			g.save()
			g.globalAlpha = clamp(fv * 1.15, 0, 1)
			roundRectPath(g, drumLeft, drumY, drumW, drumH, 4)
			g.strokeStyle = INK
			g.lineWidth = 1.2
			g.stroke()
			g.restore()
		}

		// The whole window scrubs. Keep the graduations and event rail off the speed trace.
		g.save()
		g.beginPath()
		g.rect(0, grooveY, cssW, faceH - 4)
		g.clip()
		g.fillStyle = 'rgba(246, 207, 156, 0.38)'
		g.fillRect(0, grooveY, needleX, grooveH)

		// Keep ticks at least six pixels apart, even on a sub-second recording.
		const step = (span * 6) / w
		const decade = 10 ** Math.floor(Math.log10(step))
		const tick = [1, 2, 5, 10].find((n) => n * decade >= step) * decade
		const rulerH = Math.round(faceH * 0.12)
		g.fillStyle = INK
		for (let i = Math.ceil(startT / tick); i * tick <= endT + 1e-8; i++) {
			const major = i % 10 === 0
			const size = major ? 1 : i % 5 === 0 ? 0.72 : 0.4
			g.globalAlpha = major ? 0.9 : 0.52
			g.fillRect(
				Math.round(xForTime(i * tick)),
				grooveY + 2,
				major ? 2 : 1,
				Math.round(size * rulerH),
			)
		}
		g.globalAlpha = 1
		profile ??= speedProfile(grooveY + rulerH + 2, grooveH - rulerH - 2)
		g.fillStyle = 'rgba(38, 68, 95, 0.16)'
		g.fill(profile.wash)
		g.strokeStyle = INK
		g.lineJoin = 'round'
		g.lineWidth = clamp(faceH / 58, 1.2, 2)
		g.stroke(profile.line)

		g.fillStyle = INK
		g.fillRect(0, laneY - 0.6, cssW, 1.2)
		g.restore()

		// Hover preview hairline
		if (hoverX !== null && !drag) {
			g.save()
			g.strokeStyle = INK
			g.globalAlpha = 0.28
			g.lineWidth = 1.2
			g.setLineDash([2.5, 2.5])
			g.beginPath()
			g.moveTo(hoverX, grooveY + 1)
			g.lineTo(hoverX, grooveY + grooveH - 1)
			g.stroke()
			g.restore()
		}

		// Draw subtle events first, major impacts on top so shatters and catches always read cleanly.
		for (const pass of [0, 1]) {
			for (const m of markers) {
				const major =
					m.kind === 'shatter' ||
					m.kind === 'pop' ||
					m.kind === 'catch' ||
					m.kind === 'knock' ||
					m.kind === 'throw'
				if ((pass === 1) !== major) continue
				if (m.t < startT || m.t > endT) continue
				const mx = xForTime(m.t)
				drawMarkerGem(g, m.kind, mx, laneY, laneH / 21, !!m.precision)
			}
		}

		// A hairline gives the exact time without hiding the trace behind a wide handle.
		g.beginPath()
		g.moveTo(needleX, grooveY + 1)
		g.lineTo(needleX, laneY)
		g.strokeStyle = PAPER
		g.lineWidth = 3.5
		g.stroke()
		g.strokeStyle = INK
		g.lineWidth = 1.4
		g.stroke()
		g.beginPath()
		g.moveTo(needleX - 4, grooveY)
		g.lineTo(needleX + 4, grooveY)
		g.lineTo(needleX, grooveY + 6)
		g.closePath()
		g.fillStyle = INK
		g.fill()

		// Flat gold paper tab, one pen line, three grip marks
		const thumbW = 2 * trackPad - 6
		const thumbX = needleX - thumbW / 2
		const thumbY = laneY - laneH / 2 - (drag ? 0 : 2)
		roundRectPath(g, thumbX, thumbY, thumbW, laneH, 4)
		g.fillStyle = GOLD
		g.fill()
		g.strokeStyle = INK
		g.lineWidth = 1.4
		g.stroke()
		g.fillStyle = INK
		for (let i = -1; i <= 1; i++) {
			const x = needleX + i * Math.round(thumbW / 5)
			g.fillRect(x - 0.7, thumbY + 5, 1.4, laneH - 10)
		}
		g.restore()

		// Update floating Loupe readout position & numbers
		const loupePct = clamp(needleX, 72, Math.max(72, cssW - 72))
		stage.style.setProperty('--loupe-x', `${loupePct.toFixed(1)}px`)
		stage.style.setProperty('--loupe-lift', `${(8 + fineVisual * 34).toFixed(1)}px`)
		const time = timeReadout(currentT, endT)
		canvas.setAttribute('aria-valuenow', currentT.toFixed(3))
		canvas.setAttribute('aria-valuetext', time)
		readout.textContent = time
		endBtn.hidden = endT - currentT < 0.0001
		loupeNow.textContent =
			currentT < 1
				? `${Math.round(currentT * 1000)} ms`
				: `${currentT.toFixed(gear <= 0.14 ? 3 : 2)} s`
		const gl = gearLabel(gear)
		loupeGear.hidden = !gl
		if (gl) loupeGear.textContent = gl
	}

	function open(source, time, end, replay, play = autoplay) {
		timeline = source
		startT = source.start
		endT = end
		currentT = rawT = time
		markers = source.timelineMarkers()
		profile = null
		canvas.setAttribute('aria-valuemin', startT.toFixed(3))
		canvas.setAttribute('aria-valuemax', endT.toFixed(3))
		endBtn.title = replay ? 'Jump to end of replay' : 'Return to pause point'
		endBtn.setAttribute('aria-label', endBtn.title)
		endBtn.hidden = end - time < 0.0001
		visible = true
		root.hidden = false
		measure()
		dirty = true
		if (play && endT > startT) setPreviewPlaying(true)
	}

	function close() {
		setPreviewPlaying(false)
		visible = false
		root.hidden = true
		timeline = null
		profile = null
		markers = []
		drag = null
		hoverX = lastMagnetT = lastRatchetQuant = springTarget = null
		velocity = fineVisual = 0
		gear = 1
		arrowShuttle.clear()
		root.classList.remove('dragging')
	}

	function update(realDt, cameraDetached) {
		// Held Left/Right arrow shuttle
		if (arrowShuttle.size === 1 && !drag) {
			const entry = [...arrowShuttle][0]
			const dir = entry.startsWith('ArrowRight') ? 1 : -1
			const fine = entry.endsWith(':fine')
			shuttleAge += realDt
			const ramp = 0.25 + 1.55 * clamp(shuttleAge / 0.55, 0, 1)
			const speed = (fine ? 0.22 : 1) * ramp
			gear = fine ? 0.14 : 0.55
			rawT = clamp(currentT + dir * speed * realDt, startT, endT)
			emitSeek(rawT, { playAudio: true, speed })
		}

		// Hands-free recorded playback (1x or 1/4x slow-motion)
		if (previewPlaying && !drag) {
			const rate = slowPreview ? 0.25 : 1
			gear = slowPreview ? 0.25 : 1
			const next = currentT + realDt * rate
			if (next >= endT && loop) {
				rawT = startT
				emitSeek(startT, { playAudio: false, speed: rate })
			} else if (next >= endT) {
				rawT = endT
				emitSeek(endT, { playAudio: true, speed: rate })
				setPreviewPlaying(false)
				sounds?.lockLive()
			} else {
				rawT = next
				emitSeek(next, { playAudio: true, speed: rate })
			}
		}

		// Smooth spring glide to the end or an event, never a request to resume.
		if (springTarget !== null && !drag) {
			const diff = springTarget - currentT
			if (Math.abs(diff) < 0.004) {
				const finalT = springTarget
				springTarget = null
				rawT = finalT
				emitSeek(finalT, { playAudio: true, speed: 0.5 })
			} else {
				const next = currentT + diff * (1 - Math.exp((-realDt * 4) / T.time.resumeZip))
				rawT = next
				emitSeek(next, { playAudio: true, speed: Math.abs(diff) * 4 })
			}
		}

		// Inertial flywheel coasting after a flick
		if (!drag && !previewPlaying && springTarget === null && Math.abs(velocity) > 0.015) {
			const next = currentT + velocity * realDt
			velocity *= Math.exp(-T.time.wheelFriction * realDt)
			if (next <= startT || next >= endT || Math.abs(velocity) <= 0.015) {
				velocity = 0
				gear = 1
			}
			rawT = clamp(next, startT, endT)
			emitSeek(rawT, { playAudio: true, speed: Math.abs(velocity) })
		}

		// Smoothly unfurl or fold the vernier drum
		const targetFine = drag && drag.fineEngaged ? clamp((1 - gear) * 1.18, 0.22, 1) : 0
		if (Math.abs(targetFine - fineVisual) > 0.002) {
			fineVisual += (targetFine - fineVisual) * Math.min(1, realDt * 18)
			dirty = true
		} else if (fineVisual !== targetFine) {
			fineVisual = targetFine
			dirty = true
		}

		camBtn.setAttribute('aria-pressed', String(cameraDetached))

		if (dirty) paintCanvas()
		return currentT
	}

	return {
		open,
		close,
		cancelGesture() {
			if (!drag && !previewPlaying) return false
			if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
			drag = null
			velocity = 0
			gear = 1
			root.classList.remove('dragging')
			setPreviewPlaying(false)
			dirty = true
			return true
		},
		update,
	}
}
