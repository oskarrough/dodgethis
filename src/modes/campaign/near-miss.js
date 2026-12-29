import './near-miss.css'

// The Near miss trial in ink (/play?level=5&trial=miss). A shot you slip past drags brush strokes in from
// the side it skimmed. A rim of short strokes stays for as long as the fight is slow and draws back as
// it recovers. Catch the next ball and one stroke of the brush rings it in your glove.
const INK = '#26445f'
const GOLD = '#ffc044'
const CREAM = '#fff7e6'
const SWEEP = 0.56 // seconds from the first stroke to the last of them leaving
const RING = 0.17 // for the brush to go round the ball
const DRAWINGS = 3 // the lingering ink cycles through so many drawings, as hand-drawn film does
const PER_SECOND = 9

const clamp = (v) => Math.min(1, Math.max(0, v))
const out = (v) => 1 - (1 - clamp(v)) ** 3
// The same number for the same stroke of the same drawing, so ink holds still between them.
const noise = (a, b) => {
	const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
	return n - Math.floor(n)
}

export function createNearMiss(signal) {
	const el = document.createElement('div')
	el.className = 'near-miss'
	el.setAttribute('aria-hidden', 'true')
	el.hidden = true
	const canvas = document.createElement('canvas')
	const glow = document.createElement('i')
	el.append(glow, canvas)
	document.body.append(el)
	signal.addEventListener('abort', () => el.remove())
	const pen = canvas.getContext('2d')
	const calm = matchMedia('(prefers-reduced-motion: reduce)')
	let side = 1
	let age = Infinity // since the dodge
	let ringAge = null // since the catch, while that ball is held
	let rim = 0

	// One loaded brush from `a` to `b`, swelling early and running dry. `at(t)` gives the middle of it.
	function brush(at, width, seed, colour, extra = 0) {
		const steps = 14
		const left = []
		const right = []
		for (let i = 0; i <= steps; i++) {
			const t = i / steps
			const [x, y] = at(t)
			const [px, py] = at(t - 0.01)
			const [nx, ny] = at(t + 0.01)
			const l = Math.hypot(nx - px, ny - py) || 1
			const body = Math.min(1, t / 0.14) ** 0.6 * (1 - t) ** 0.75
			const rough = 0.82 + 0.36 * noise(seed, i)
			const w = (body * width * rough) / 2 + (i === 0 || i === steps ? 0 : extra)
			left.push([x - ((ny - py) / l) * w, y + ((nx - px) / l) * w])
			right.unshift([x + ((ny - py) / l) * w, y - ((nx - px) / l) * w])
		}
		pen.fillStyle = colour
		pen.beginPath()
		for (const [x, y] of [...left, ...right]) pen.lineTo(x, y)
		pen.fill()
	}
	const line = (x0, y0, x1, y1, bend) => (t) => {
		const sag = bend * 4 * t * (1 - t)
		return [x0 + (x1 - x0) * t - (y1 - y0) * sag, y0 + (y1 - y0) * t + (x1 - x0) * sag]
	}
	function inked(at, width, seed, dry = false) {
		brush(at, width, seed, INK, 2.2)
		brush(at, width, seed, GOLD)
		// A dry streak where the hairs parted.
		if (dry) brush((t) => at(0.12 + t * 0.6), width * 0.24, seed + 5, CREAM)
	}

	function sweep(w, h) {
		const count = 9
		const edge = side < 0 ? 0 : w
		for (let i = 0; i < count; i++) {
			const t = (age - 0.045 * noise(i, 1)) / SWEEP
			if (t <= 0 || t >= 1) continue
			const row = (i + 0.2 + 0.6 * noise(i, 2)) / count
			const high = Math.abs(row - 0.5) * 2
			// They run at the middle of the view and stop well short of it, most of all at eye level.
			const reach = (0.17 + 0.17 * high + 0.07 * noise(i, 3)) * w
			const head = out(t / 0.2)
			const tail = clamp((t - 0.34) / 0.66) ** 1.6
			const y = h * (row * 1.16 - 0.08)
			const fall = (h / 2 - y) * (reach / (w / 2)) * 0.8
			const from = -0.12 + 1.12 * tail
			const x = (k) => edge - side * reach * k
			inked(
				line(
					x(from),
					y + fall * from,
					x(head),
					y + fall * head,
					0.035 * side * (row < 0.5 ? 1 : -1),
				),
				h * (0.02 + 0.03 * noise(i, 4)) * (1 - 0.7 * tail),
				i,
				true,
			)
		}
	}

	// Thick on the side the shot went by and nearly gone on the other. Between drawings each stroke only
	// trembles, or the edge of the view would flicker.
	function rimStrokes(w, h, drawing, amount) {
		const count = 34
		const unit = Math.min(w, h)
		for (let i = 0; i < count; i++) {
			const angle =
				((i + 1.5 * noise(i, 6) + 0.12 * noise(i + drawing * 100, 6)) / count) * Math.PI * 2
			const c = Math.cos(angle)
			const s = Math.sin(angle)
			const near = 0.5 + 0.5 * c * side
			if (noise(i, 10) > 0.3 + 0.8 * near) continue
			const k = Math.min(w / 2 / Math.abs(c), h / 2 / Math.abs(s))
			const tremble = 0.88 + 0.24 * noise(i + drawing * 100, 7)
			const long = unit * (0.03 + 0.13 * noise(i, 7) ** 2) * (0.5 + 0.9 * near) * tremble * amount
			const at = (r) => [w / 2 + c * r, h / 2 + s * r]
			inked(
				line(...at(k + unit * 0.03), ...at(k - long), 0.05 * (noise(i, 8) - 0.5)),
				unit * (0.008 + 0.014 * noise(i, 9)) * (0.6 + 0.6 * near) * Math.min(1, amount * 1.5),
				i + drawing * 100,
			)
		}
	}

	function ringBall({ x, y, r }, drawing, still) {
		const drawn = still ? 1 : out(ringAge / RING)
		const radius = r * 1.5 + 5
		const start = -2.3 + (still ? 0 : 0.05 * drawing)
		inked(
			(t) => {
				const a = start + 5.5 * drawn * t
				const wide = radius * (1 + 0.07 * t + 0.03 * Math.sin(a * 2 + drawing))
				return [x + Math.cos(a) * wide, y + Math.sin(a) * wide]
			},
			radius * 0.46,
			40 + drawing,
			true,
		)
		const burst = (ringAge - 0.05) / 0.26
		if (still || burst <= 0 || burst >= 1) return
		for (let i = 0; i < 9; i++) {
			const a = ((i + 0.5 * noise(i, 11)) / 9) * Math.PI * 2
			const near = radius * (1.35 + 0.9 * out(burst))
			const far = near + radius * (0.4 + 0.5 * noise(i, 12)) * (1 - burst)
			inked(
				line(
					x + Math.cos(a) * near,
					y + Math.sin(a) * near,
					x + Math.cos(a) * far,
					y + Math.sin(a) * far,
					0,
				),
				radius * 0.17,
				60 + i,
			)
		}
	}

	return {
		dodge(from) {
			side = from
			age = 0
			ringAge = null
		},
		caught() {
			ringAge = 0
		},
		// `left` is the seconds of slow fight still to come, `ball` the held one on screen, if you see it.
		frame({ dt, playing, left, ball }) {
			if (!playing) {
				// Paused, it waits under the card. Won or lost, it is gone.
				el.hidden = true
				return
			}
			age += dt
			if (ringAge !== null) ringAge = left > 0 && ball ? ringAge + dt : null
			// Once the ball is in the glove, the rim gives way to the ring.
			const target = left > 0 ? clamp(left / 0.4) * (ringAge === null ? 1 : 0.6) : 0
			rim += (target - rim) * Math.min(1, 16 * dt)
			const still = calm.matches
			el.hidden = rim < 0.01 && (still || age > SWEEP)
			if (el.hidden) return
			const w = innerWidth
			const h = innerHeight
			const sharp = Math.min(1.5, devicePixelRatio)
			if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) {
				canvas.width = Math.round(w * sharp)
				canvas.height = Math.round(h * sharp)
			}
			pen.setTransform(sharp, 0, 0, sharp, 0, 0)
			pen.clearRect(0, 0, w, h)
			glow.style.opacity = rim
			const drawing = still ? 0 : Math.floor(age * PER_SECOND) % DRAWINGS
			pen.globalAlpha = still ? rim : 1
			if (rim > 0.01) rimStrokes(w, h, drawing, still ? 1 : rim)
			if (!still) sweep(w, h)
			pen.globalAlpha = 1
			if (ringAge !== null) ringBall(ball, drawing, still)
			// Nothing is ever drawn over the sight.
			const middle = pen.createRadialGradient(w / 2, h / 2, 34, w / 2, h / 2, 74)
			middle.addColorStop(0, '#000')
			middle.addColorStop(1, 'transparent')
			pen.globalCompositeOperation = 'destination-out'
			pen.fillStyle = middle
			pen.fillRect(w / 2 - 80, h / 2 - 80, 160, 160)
			pen.globalCompositeOperation = 'source-over'
		},
		reset() {
			age = Infinity
			ringAge = null
			rim = 0
		},
	}
}
