// A box of dry sticks: soft pastel, conté, coloured pencil and wax crayon on cream paper. Every mark
// is a stroke through the paper's tooth; nothing here is an image. It draws on any 2D canvas, in the
// page or in a worker, and the same seed always gives the same hand.
//   const { sheet, mark, stroke, arc, rnd, pick } = crayonBox(9)
export const STICK = {
	navy: [24, 30, 86],
	indigo: [34, 38, 112],
	ultramarine: [36, 44, 150],
	violetblue: [64, 52, 168],
	violet: [98, 72, 190],
	cobalt: [44, 84, 200],
	azure: [62, 128, 222],
	cerulean: [98, 170, 226],
	turquoise: [96, 204, 196],
	periwinkle: [128, 136, 228],
	lilac: [170, 148, 224],
	mauve: [204, 146, 208],
	rosedust: [220, 140, 170],
	magenta: [226, 84, 150],
	rose: [244, 142, 158],
	coral: [250, 158, 122],
	vermilion: [236, 98, 66],
	apricot: [255, 190, 122],
	peach: [255, 208, 168],
	gold: [255, 214, 104],
	paleyellow: [255, 240, 170],
	cream: [255, 248, 224],
	paper: [240, 228, 202],
}

const TOOTH = 128
const COVER = [0.2, 0.4, 0.64, 0.9] // how much of the paper each pressure fills
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t
const hash = (x, y) => {
	const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
	return s - Math.floor(s)
}

export function crayonBox(seed) {
	let state = seed * 2654435761
	const chance = () => {
		state = (state + 0x6d2b79f5) | 0
		let t = Math.imul(state ^ (state >>> 15), 1 | state)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
	const rnd = (a, b) => a + (b - a) * chance()
	const pick = (list) => list[(chance() * list.length) | 0]

	// Pigment only lands on the paper's peaks: each point's height, ranked from 0 to 1.
	const peaks = (() => {
		const n = TOOTH
		const raw = Float32Array.from({ length: n * n }, chance)
		const soft = new Float32Array(n * n)
		for (let y = 0; y < n; y++)
			for (let x = 0; x < n; x++) {
				let sum = 0
				for (let dy = -1; dy <= 1; dy++)
					for (let dx = -1; dx <= 1; dx++) sum += raw[((y + dy + n) % n) * n + ((x + dx + n) % n)]
				soft[y * n + x] = raw[y * n + x] * 0.45 + (sum / 9) * 0.55
			}
		const rank = new Float32Array(n * n)
		Array.from(soft.keys())
			.sort((a, b) => soft[a] - soft[b])
			.forEach((index, place) => (rank[index] = place / (n * n)))
		return rank
	})()

	const patterns = new Map()
	function pigment(ctx, stick, pressure) {
		const key = `${stick}/${pressure}`
		let pattern = patterns.get(key)
		if (pattern) return pattern
		const tile = new OffscreenCanvas(TOOTH, TOOTH)
		const context = tile.getContext('2d', { willReadFrequently: true })
		const image = context.createImageData(TOOTH, TOOTH)
		const [r, g, b] = STICK[stick] ?? [stick, stick, stick]
		const edge = 1 - COVER[pressure]
		for (let i = 0; i < TOOTH * TOOTH; i++) {
			const wobble = STICK[stick] ? (hash(i * 0.37, pressure + 3.1) - 0.5) * 16 : 0
			image.data[i * 4] = clamp(r + wobble, 0, 255)
			image.data[i * 4 + 1] = clamp(g + wobble, 0, 255)
			image.data[i * 4 + 2] = clamp(b + wobble, 0, 255)
			image.data[i * 4 + 3] = clamp((peaks[i] - edge) / 0.14 + 0.5) * 255
		}
		context.putImageData(image, 0, 0)
		pattern = ctx.createPattern(tile, 'repeat')
		patterns.set(key, pattern)
		return pattern
	}

	// `tiles`: marks that run off one side come back on the other.
	function sheet(size, { tiles = false } = {}) {
		const canvas = new OffscreenCanvas(size, size)
		const ctx = canvas.getContext('2d', { willReadFrequently: true })
		ctx.lineJoin = 'round'
		return { ctx, size, tiles }
	}

	// One mark of a dry stick along [[x, y], …]. `c` is the stick (or a grey, 0 to 255), `w` its width,
	// `press` 0 to 3, `hairs` how many strands it splits into, `wob` the shake of the hand.
	function mark(on, points, options) {
		const { c, w = 2, press = 1, a = 1, hairs = 1, cap = 'round', wob = 0.5 } = options
		const { ctx, size, tiles } = on
		const pattern = pigment(ctx, c, press)
		pattern.setTransform(
			new DOMMatrix([1, 0, 0, 1, (chance() * TOOTH) | 0, (chance() * TOOTH) | 0]),
		)
		ctx.strokeStyle = pattern
		ctx.lineCap = cap
		const count = points.length
		const shifts = tiles ? [-size, 0, size] : [0]
		for (let hair = 0; hair < hairs; hair++) {
			const across = hairs > 1 ? ((hair + rnd(-0.4, 0.4)) / (hairs - 1) - 0.5) * w : 0
			const ragged = hairs > 1 && count > 3
			const first = ragged && chance() < 0.3 ? 1 : 0
			const last = count - (ragged && chance() < 0.3 ? 1 : 0)
			ctx.globalAlpha = a * rnd(0.6, 1)
			ctx.lineWidth = hairs > 1 ? (w / hairs) * rnd(1.1, 2.1) : w * rnd(0.8, 1.2)
			const line = []
			for (let i = first; i < last; i++) {
				const before = points[Math.max(0, i - 1)]
				const after = points[Math.min(count - 1, i + 1)]
				const dx = after[0] - before[0]
				const dy = after[1] - before[1]
				const length = Math.hypot(dx, dy) || 1
				line.push([
					points[i][0] - (dy / length) * across + rnd(-wob, wob),
					points[i][1] + (dx / length) * across + rnd(-wob, wob),
				])
			}
			for (const sx of shifts)
				for (const sy of shifts) {
					ctx.beginPath()
					ctx.moveTo(line[0][0] + sx, line[0][1] + sy)
					for (let i = 1; i < line.length - 1; i++) {
						const [x, y] = line[i]
						const [nx, ny] = line[i + 1]
						ctx.quadraticCurveTo(x + sx, y + sy, (x + nx) / 2 + sx, (y + ny) / 2 + sy)
					}
					const [ex, ey] = line[line.length - 1]
					ctx.lineTo(ex + sx, ey + sy)
					ctx.stroke()
				}
		}
	}

	return {
		chance,
		rnd,
		pick,
		sheet,
		mark,
		// A straight pull from one point to another, bowed a little.
		stroke(x0, y0, x1, y1, bow = 0, steps = 4) {
			const dx = x1 - x0
			const dy = y1 - y0
			return Array.from({ length: steps + 1 }, (_, i) => {
				const t = i / steps
				const lift = Math.sin(Math.PI * t) * bow
				return [x0 + dx * t - dy * lift, y0 + dy * t + dx * lift]
			})
		},
		arc(cx, cy, rx, ry, a0, a1, steps = 6) {
			return Array.from({ length: steps + 1 }, (_, i) => {
				const a = lerp(a0, a1, i / steps)
				return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
			})
		},
		// The stick at `t` along a row of them, 0 to 1, read with a shaky hand.
		from: (row, t, shake = 0.08) =>
			row[clamp(Math.round((t + rnd(-shake, shake)) * (row.length - 1)), 0, row.length - 1)],
		// Slow unevenness, 0 to 1.
		noise(x, y) {
			const xi = Math.floor(x)
			const yi = Math.floor(y)
			const xf = x - xi
			const yf = y - yi
			const u = xf * xf * (3 - 2 * xf)
			const v = yf * yf * (3 - 2 * yf)
			return lerp(
				lerp(hash(xi, yi), hash(xi + 1, yi), u),
				lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u),
				v,
			)
		},
	}
}
