import { fontFamily, watchFont } from '../../../core/fonts.js'
import T from './jars-tune.js'
import './jars-scrubber.css'

// Tactile time instrument for the jar court:
// - Horizontal drag on the groove seeks 1:1 across the recorded fight.
// - Pulling upward (or holding Shift) unfurls a cylindrical vernier drum whose tick spacing stretches
//   continuously down to 1/32x, rolling 1:1 under your finger without jumping on entry or release.
// - Magnetic impact detents in fine gear, flywheel inertia on a flick,
//   1x / 1/4x hands-free preview, and a direct toggle between Kappa's eyes and independent 3D camera.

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

function formatTime(t, gear) {
	const digits = gear <= 0.14 ? 3 : gear <= 0.58 ? 2 : 1
	return `${Math.max(0, t).toFixed(t < 0.1 ? 3 : digits)} s`
}

export function createJarScrubber(parent, signal, { onToggleCamera } = {}) {
	const root = document.createElement('section')
	root.className = 'jars-scrubber'
	root.setAttribute('aria-label', 'Time scrubber')
	root.hidden = true
	root.innerHTML = `
		<i class="jars-tone" aria-hidden="true"></i>
		<div class="jars-scrub-row">
			<button type="button" class="jars-scrub-play" data-quiet aria-label="Preview recording" title="Preview recording">
				<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"></svg>
			</button>
			<button type="button" class="jars-scrub-speed" data-quiet aria-label="Preview speed" title="Toggle slow-motion preview">1×</button>
			<div class="jars-scrub-stage">
				<small class="jars-scrub-hint">Pull up for finer control</small>
				<canvas class="jars-scrub-canvas" tabindex="0" role="slider" aria-label="Fight time" title="Drag up for finer control"></canvas>
				<div class="jars-scrub-loupe" aria-hidden="true">
					<span class="jars-scrub-now">0.0 s</span>
					<span class="jars-scrub-delta"></span>
					<span class="jars-scrub-gear" hidden></span>
				</div>
			</div>
			<button type="button" class="jars-scrub-cam" data-quiet aria-label="Independent 3D camera (V)" title="Toggle Kappa POV / Free 3D camera (V)" aria-pressed="false">
				<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6Z"/>
					<circle cx="12" cy="12" r="3"/>
				</svg>
			</button>
			<button type="button" class="jars-scrub-live" data-quiet aria-label="Jump to live moment" title="Return to live edge" aria-current="true">
				<i aria-hidden="true"></i><span>LIVE</span>
			</button>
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
	const playSvg = playBtn.querySelector('svg')
	const speedBtn = root.querySelector('.jars-scrub-speed')
	const camBtn = root.querySelector('.jars-scrub-cam')
	const liveBtn = root.querySelector('.jars-scrub-live')
	const stage = root.querySelector('.jars-scrub-stage')
	const canvas = root.querySelector('.jars-scrub-canvas')
	const loupeNow = root.querySelector('.jars-scrub-now')
	const loupeDelta = root.querySelector('.jars-scrub-delta')
	const loupeGear = root.querySelector('.jars-scrub-gear')
	const ctx = canvas.getContext('2d')

	const PLAY_PATH = '<path d="M6 4.5L19 12L6 19.5Z"/>'
	const PAUSE_PATH =
		'<rect x="5.5" y="4.5" width="4.2" height="15" rx="1"/><rect x="14.3" y="4.5" width="4.2" height="15" rx="1"/>'
	playSvg.innerHTML = PLAY_PATH

	let timeline = null
	let edgeName = 'Live'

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
		cssH = 86,
		dpr = 1
	function measure() {
		const rect = canvas.getBoundingClientRect()
		if (rect.width <= 0 || rect.height <= 0) return
		const nextDpr = Math.min(2.5, window.devicePixelRatio || 1)
		if (Math.abs(rect.width - cssW) < 0.5 && Math.abs(rect.height - cssH) < 0.5 && nextDpr === dpr)
			return
		cssW = rect.width
		cssH = rect.height
		dpr = nextDpr
		canvas.width = Math.round(cssW * dpr)
		canvas.height = Math.round(cssH * dpr)
		profile = null
		dirty = true
	}
	const ro = new ResizeObserver(() => measure())
	ro.observe(stage)
	signal.addEventListener('abort', () => ro.disconnect(), { once: true })

	const trackPad = 12
	const trackWidth = () => Math.max(40, cssW - trackPad * 2)
	const xForTime = (t) => {
		const span = Math.max(1e-4, endT - startT)
		return trackPad + clamp((t - startT) / span, 0, 1) * trackWidth()
	}
	const timeForX = (x) => {
		const span = Math.max(0, endT - startT)
		return startT + clamp((x - trackPad) / trackWidth(), 0, 1) * span
	}

	function emitSeek(nextT) {
		currentT = clamp(nextT, startT, endT)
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

			globalThis.navigator?.vibrate?.(4)
		}
		// Smooth inflection well: pauses gently over the exact contact instant without trapping the finger.
		return candidateT - T.time.magnetPull * (window / Math.PI) * Math.sin((Math.PI * diff) / window)
	}

	function setPreviewPlaying(on) {
		if (previewPlaying === on) return
		previewPlaying = on
		playSvg.innerHTML = on ? PAUSE_PATH : PLAY_PATH
		playBtn.setAttribute('aria-pressed', String(on))
		playBtn.title = on ? 'Pause preview' : 'Preview recording'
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
	}

	camBtn.onclick = () => {
		onToggleCamera?.()
	}

	liveBtn.onclick = () => {
		setPreviewPlaying(false)
		velocity = 0
		springTarget = endT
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
			const grabbedThumb = Math.abs(localX - thumbX) <= 22
			if (!grabbedThumb) {
				rawT = timeForX(localX)

				emitSeek(rawT)
			} else {
				rawT = currentT
			}
			drag = {
				id: e.pointerId,
				rect,
				grabOffset: grabbedThumb ? thumbX - localX : 0,
				lastX: e.clientX,
				lastMoveAt: performance.now(),
				trackCenterY: rect.bottom - 22,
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
			const upPull = Math.max(0, drag.trackCenterY - e.clientY)
			const downPull = Math.max(0, e.clientY - (drag.trackCenterY + 26))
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
			emitSeek(nextT)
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
			emitSeek(rawT)
		},
		{ passive: false, signal },
	)

	// Keyboard time manipulation while paused:
	// - `,` / `.` : exact 1/60 s frame step (Shift: 1/240 s micro-step)
	// - `←` / `→` : tap steps 1/30 s, hold shuttles smoothly
	// - `[` / `]` : jump between recorded fight events
	// - `V`       : toggle Kappa POV / Free 3D camera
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

				emitSeek(rawT)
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

					emitSeek(rawT)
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
			if (y === undefined) line.moveTo(nextX, nextY)
			else if (Math.abs(nextY - y) < 0.1) {
				x = nextX
				return
			} else {
				line.lineTo(x, y)
				line.lineTo(nextX, nextY)
			}
			x = nextX
			y = nextY
		})
		line.lineTo(x, y)
		const wash = new Path2D(line)
		wash.lineTo(x, bottom)
		wash.lineTo(trackPad, bottom)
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
		const grooveH = 20
		const grooveY = cssH - 28
		const grooveMidY = grooveY + grooveH / 2
		const needleX = xForTime(currentT)

		// 1. Unfurled Cylindrical Vernier Drum (when pulling upward for fine-seeking)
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

			// Physical paper & brass cylinder body
			g.save()
			g.globalAlpha = clamp(fv * 1.15, 0, 1)
			roundRectPath(g, drumLeft, drumY, drumW, drumH, 6)
			g.fillStyle = CREAM
			g.fill()
			g.clip()

			// Cylindrical edge shading so spinning ticks feel wrapped around a real wheel
			const cyl = g.createLinearGradient(drumLeft, 0, drumRight, 0)
			cyl.addColorStop(0, 'rgba(38, 68, 95, 0.22)')
			cyl.addColorStop(0.14, 'rgba(246, 207, 156, 0.16)')
			cyl.addColorStop(0.5, 'rgba(255, 253, 244, 0)')
			cyl.addColorStop(0.86, 'rgba(246, 207, 156, 0.16)')
			cyl.addColorStop(1, 'rgba(38, 68, 95, 0.22)')
			g.fillStyle = cyl
			g.fillRect(drumLeft, drumY, drumW, drumH)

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
			roundRectPath(g, drumLeft, drumY, drumW, drumH, 6)
			g.strokeStyle = INK
			g.lineWidth = 1.5
			g.stroke()
			g.restore()
		}

		// 2. Main Inlaid Timeline Groove
		g.save()
		roundRectPath(g, left, grooveY, w, grooveH, 6)
		g.fillStyle = CREAM
		g.fill()
		g.clip()

		// Warm wash fill up to `currentT`
		g.fillStyle = WASH
		g.fillRect(left, grooveY, Math.max(0, needleX - left), grooveH)

		// Subtle recessed top lip inside the groove
		g.fillStyle = 'rgba(38, 68, 95, 0.08)'
		g.fillRect(left, grooveY, w, 2.5)

		profile ??= speedProfile(grooveY, grooveH)
		g.save()
		g.fillStyle = g.strokeStyle = INK
		g.globalAlpha = 0.12
		g.fill(profile.wash)
		g.globalAlpha = 0.45
		g.lineJoin = 'round'
		g.lineWidth = 1.25
		g.stroke(profile.line)
		g.restore()

		// Ruled time graduations along the groove floor
		const pxPerSecMain = w / span
		const mainSteps = [0.2, 0.5, 1, 2, 5, 10, 15, 30]
		const tickStep = mainSteps.find((s) => s * pxPerSecMain >= 12) ?? 30
		const majorMult = tickStep < 1 ? Math.round(1 / tickStep) : 5
		const firstMain = Math.ceil(startT / tickStep) * tickStep
		g.strokeStyle = INK
		for (let t = firstMain; t <= endT + 1e-7; t += tickStep) {
			const tx = xForTime(t)
			const isMajor = Math.round(t / tickStep) % majorMult === 0
			g.globalAlpha = isMajor ? 0.48 : 0.22
			g.lineWidth = isMajor ? 1.3 : 1
			g.beginPath()
			g.moveTo(tx, grooveY + grooveH)
			g.lineTo(tx, grooveY + grooveH - (isMajor ? 6.5 : 3.5))
			g.stroke()
		}
		g.restore()

		// Groove ink border
		roundRectPath(g, left, grooveY, w, grooveH, 6)
		g.strokeStyle = INK
		g.lineWidth = 1.5
		g.stroke()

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

		// 3. Inlaid Fight Event Gems along the Groove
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
				drawMarkerGem(g, m.kind, mx, grooveMidY, 0.88, !!m.precision)
			}
		}

		// 4. Physical Gnomon Thumb / Playhead Needle
		const pressed = !!drag
		const thumbW = 13
		const thumbH = 28
		const thumbX = needleX - thumbW / 2
		const thumbY = grooveMidY - thumbH / 2 + (pressed ? 1 : 0)

		// Offset physical shadow under the thumb
		if (!pressed) {
			roundRectPath(g, thumbX + 1.5, thumbY + 2, thumbW, thumbH, 4)
			g.fillStyle = INK
			g.fill()
		}

		// Thumb body (warm Ball gold when at live or dragging, paper-cream otherwise)
		const atLive = endT - currentT < 0.0001
		roundRectPath(g, thumbX, thumbY, thumbW, thumbH, 4)
		g.fillStyle = pressed || atLive ? GOLD : PAPER
		g.fill()
		g.strokeStyle = INK
		g.lineWidth = 1.6
		g.stroke()

		// 3 knurled grip grooves cut into the thumb face
		g.strokeStyle = INK
		g.lineWidth = 1.15
		g.globalAlpha = 0.72
		for (const dy of [-4, 0, 4]) {
			g.beginPath()
			g.moveTo(needleX - 3.2, grooveMidY + dy + (pressed ? 1 : 0))
			g.lineTo(needleX + 3.2, grooveMidY + dy + (pressed ? 1 : 0))
			g.stroke()
		}
		g.globalAlpha = 1

		// Subtle upward pull-chevron cue when idle or dragging coarsely
		if (fineVisual < 0.35) {
			g.save()
			g.globalAlpha = (1 - fineVisual / 0.35) * (pressed ? 0.85 : 0.45)
			g.strokeStyle = INK
			g.lineWidth = 1.5
			g.lineCap = 'round'
			g.lineJoin = 'round'
			const cy = thumbY - 5.5
			g.beginPath()
			g.moveTo(needleX - 3.6, cy + 2.2)
			g.lineTo(needleX, cy - 1.2)
			g.lineTo(needleX + 3.6, cy + 2.2)
			g.stroke()
			g.restore()
		}

		g.restore()

		// Update floating Loupe readout position & numbers
		const loupePct = clamp(needleX, 46, Math.max(46, cssW - 46))
		stage.style.setProperty('--loupe-x', `${loupePct.toFixed(1)}px`)
		stage.style.setProperty('--loupe-lift', `${(8 + fineVisual * 34).toFixed(1)}px`)
		canvas.setAttribute('aria-valuenow', currentT.toFixed(3))
		loupeNow.textContent = formatTime(currentT, gear)
		const behind = endT - currentT
		loupeDelta.textContent =
			behind < 0.0001 ? edgeName : `-${formatTime(behind, gear > 0.5 ? 1 : gear)}`
		const gl = gearLabel(gear)
		loupeGear.hidden = !gl
		if (gl) loupeGear.textContent = gl
	}

	function open(source, time, end, label) {
		timeline = source
		startT = source.start
		endT = end
		currentT = rawT = time
		edgeName = label
		markers = source.timelineMarkers()
		profile = null
		canvas.setAttribute('aria-valuemin', startT.toFixed(3))
		canvas.setAttribute('aria-valuemax', endT.toFixed(3))
		liveBtn.querySelector('span').textContent = label
		liveBtn.title = `Return to ${label.toLowerCase()}`
		liveBtn.setAttribute('aria-label', liveBtn.title)
		visible = true
		root.hidden = false
		measure()
		dirty = true
	}

	function close() {
		setPreviewPlaying(false)
		visible = false
		root.hidden = true
		timeline = null
		profile = null
		markers = []
		drag = null
		hoverX = lastMagnetT = springTarget = null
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
			emitSeek(rawT)
		}

		// Hands-free recorded playback (1x or 1/4x slow-motion)
		if (previewPlaying && !drag) {
			const rate = slowPreview ? 0.25 : 1
			gear = slowPreview ? 0.25 : 1
			const next = currentT + realDt * rate
			if (next >= endT) {
				rawT = endT
				emitSeek(endT)
				setPreviewPlaying(false)
			} else {
				rawT = next
				emitSeek(next)
			}
		}

		// Smooth spring glide (LIVE button or `[` / `]` event jump)
		if (springTarget !== null && !drag) {
			const diff = springTarget - currentT
			if (Math.abs(diff) < 0.004) {
				const finalT = springTarget
				springTarget = null
				rawT = finalT
				emitSeek(finalT)
			} else {
				const next = currentT + diff * (1 - Math.exp((-realDt * 4) / T.time.resumeZip))
				rawT = next
				emitSeek(next)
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
			emitSeek(rawT)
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

		const atLive = endT - currentT < 0.0001
		liveBtn.setAttribute('aria-current', String(atLive))
		camBtn.setAttribute('aria-pressed', String(cameraDetached))
		root.classList.toggle('scrubbed', !atLive || cameraDetached)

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
