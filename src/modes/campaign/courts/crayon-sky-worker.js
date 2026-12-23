import { STICK, crayonBox } from '../../../core/crayon.js'
import { REACH, SHEET, SUNSET, TILE } from './crayon-sky-sheet.js'

// Draws the World's crayon dusk off the page's thread, once, and sends it over in pieces small enough
// to hand to the graphics card one a frame. The whole sky is one round sheet seen from below: the
// zenith in the middle, the horizon near the rim, so no stroke meets a seam.
const { chance, rnd, pick, sheet, mark, stroke, arc, from, noise } = crayonBox(9)
const { sin, cos, PI, hypot, abs, min, max, sqrt, atan2, asin, acos, exp } = Math
const RAD = PI / 180
const clamp = (v, a = 0, b = 1) => max(a, min(b, v))
const MIDDLE = SHEET / 2

// ---------- directions, and where they fall on the sheet ----------
const norm = ([x, y, z]) => {
	const l = hypot(x, y, z) || 1
	return [x / l, y / l, z / l]
}
const cross = (a, b) => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
// Degrees round from the sunset, and degrees up.
const toward = (round, up) => {
	const a = SUNSET.heading + round * RAD
	return [sin(a) * cos(up * RAD), sin(up * RAD), cos(a) * cos(up * RAD)]
}
const onSheet = ([x, y, z]) => {
	const r = ((90 - asin(clamp(y, -1, 1)) / RAD) / REACH) * MIDDLE
	const flat = hypot(x, z) || 1
	return [MIDDLE + (x / flat) * r, MIDDLE + (z / flat) * r]
}
const offSheet = (px, py) => {
	const dx = px - MIDDLE
	const dy = py - MIDDLE
	const r = hypot(dx, dy) || 1e-6
	const up = (90 - (r / MIDDLE) * REACH) * RAD
	return [(dx / r) * cos(up), sin(up), (dy / r) * cos(up)]
}
const sunset = toward(0, SUNSET.up)
const heightOf = (p) => asin(clamp(p[1], -1, 1)) / RAD
const fromSun = (p) => acos(clamp(dot(p, sunset), -1, 1)) / RAD

// ---------- the sky's own sticks ----------
const SKY = [
	'cream',
	'paleyellow',
	'gold',
	'apricot',
	'coral',
	'rose',
	'rosedust',
	'mauve',
	'lilac',
	'periwinkle',
	'cerulean',
	'azure',
	'cobalt',
	'cobalt',
	'violetblue',
	'ultramarine',
	'ultramarine',
	'indigo',
]
// Gold about the sunset, a rose belt all round the horizon, deep blue overhead.
const skyTone = (p) => {
	const up = max(0, heightOf(p))
	const far = 1 - exp(-fromSun(p) / 48)
	const belt = exp(-((up / 16) ** 2)) * 0.24 * far
	const warp =
		(noise(p[0] * 5 + 40, p[2] * 5 + p[1] * 7 + 40) - 0.5) * 0.17 +
		(noise(p[0] * 17 + 90, p[2] * 17 + p[1] * 21 + 90) - 0.5) * 0.07
	return clamp(0.01 + far * 0.6 + (up / 90) ** 0.75 * 0.4 - belt + warp)
}
// The hand swings round the sunset and settles flat towards the horizon.
function skyFlow(p) {
	const flat = norm(cross([0, 1, 0], p))
	let ring = norm(cross(sunset, p))
	if (dot(ring, flat) < 0) ring = ring.map((v) => -v)
	const k = clamp((24 - heightOf(p)) / 18) * 0.85
	return norm([0, 1, 2].map((i) => ring[i] * (1 - k) + flat[i] * k))
}
function trail(p, degrees, { step = 1, drift = 0.12, flow = skyFlow } = {}) {
	const points = [onSheet(p)]
	for (let gone = 0; gone < degrees; gone += step) {
		const f = flow(p)
		const side = cross(p, f)
		const lean = rnd(-drift, drift)
		p = norm([0, 1, 2].map((i) => p[i] + (f[i] + side[i] * lean) * step * RAD))
		points.push(onSheet(p))
	}
	return points
}
// Somewhere on the sheet, in the round.
const anywhere = () => {
	const a = rnd(0, 2 * PI)
	const r = sqrt(chance()) * MIDDLE
	return offSheet(MIDDLE + cos(a) * r, MIDDLE + sin(a) * r)
}

function drawSky() {
	const on = sheet(SHEET)
	on.ctx.fillStyle = `rgb(${STICK.paper})`
	on.ctx.fillRect(0, 0, SHEET, SHEET)

	// Soft pastel on its side, laid in thick.
	for (let pass = 0; pass < 2; pass++) {
		const gap = pass ? 38 : 34
		for (let gy = 0; gy < SHEET; gy += gap)
			for (let gx = 0; gx < SHEET; gx += gap * 1.3) {
				const x = gx + rnd(-20, 20)
				const y = gy + rnd(-20, 20)
				if (hypot(x - MIDDLE, y - MIDDLE) > MIDDLE + 20) continue
				const p = offSheet(x, y)
				mark(on, trail(p, rnd(4, 9)), {
					c: from(SKY, skyTone(p), 0.035),
					w: rnd(28, 50),
					press: pass ? 2 : 3,
					hairs: 6,
					cap: 'butt',
					wob: 1.2,
				})
			}
	}
	// The neighbouring stick, dragged lightly over the top.
	for (let i = 0; i < 9000; i++) {
		const p = anywhere()
		mark(on, trail(p, rnd(2, 7)), {
			c: from(SKY, skyTone(p) + pick([-0.1, -0.06, 0.05, 0.08]), 0.02),
			w: rnd(8, 24),
			press: pick([0, 1, 1]),
			hairs: 4,
			cap: 'butt',
			a: 0.95,
		})
	}
	// Light fanning out of the sunset, lifted with a paler stick.
	for (let ray = 0; ray < 11; ray++) {
		const lean = PI * (0.04 + 0.92 * ((ray + rnd(-0.3, 0.3)) / 10))
		for (let strand = 0; strand < 8; strand++) {
			const a = lean + rnd(-0.04, 0.04)
			const start = rnd(8, 16)
			const long = rnd(12, 40)
			const points = []
			for (let i = 0; i <= 8; i++) {
				const d = (start + (long * i) / 8) * RAD
				const right = norm(cross([0, 1, 0], sunset))
				const up = cross(sunset, right)
				points.push(
					[0, 1, 2].map((k) => sunset[k] * cos(d) + (right[k] * cos(a) + up[k] * sin(a)) * sin(d)),
				)
			}
			mark(on, points.map(onSheet), {
				c: from(SKY, skyTone(points[4]) - 0.11, 0.03),
				w: rnd(8, 26),
				press: 0,
				hairs: 3,
				cap: 'butt',
				a: 0.55,
			})
		}
	}
	// Coloured pencil: little flocks of hatching, an odd colour over each field.
	for (let i = 0; i < 1900; i++) {
		const p = anywhere()
		const tone = skyTone(p)
		const c =
			tone > 0.6
				? pick(['violet', 'turquoise', 'magenta', 'cerulean', 'indigo', 'periwinkle'])
				: tone > 0.33
					? pick(['turquoise', 'rose', 'violet', 'cream', 'azure', 'magenta'])
					: pick(['magenta', 'vermilion', 'cream', 'lilac', 'coral', 'gold'])
		const [x, y] = onSheet(p)
		// The hand always leans the same way to someone looking up at it.
		const lean = atan2(y - MIDDLE, x - MIDDLE) + 0.55 + rnd(-0.16, 0.16)
		const reach = rnd(18, 56)
		const gap = rnd(3.5, 6.5)
		const lines = 4 + ((chance() * 9) | 0)
		for (let line = 0; line < lines; line++) {
			const ox = x - line * gap * sin(lean) + rnd(-2, 2)
			const oy = y + line * gap * cos(lean) + rnd(-2, 2)
			const hx = (cos(lean) * reach * rnd(0.7, 1.1)) / 2
			const hy = (sin(lean) * reach * rnd(0.7, 1.1)) / 2
			mark(on, stroke(ox - hx, oy - hy, ox + hx, oy + hy, rnd(-0.04, 0.04), 3), {
				c,
				w: rnd(1.3, 2.4),
				press: pick([1, 2]),
				a: rnd(0.35, 0.65),
			})
		}
	}
	// High streaks of cloud, lit from underneath.
	for (let i = 0; i < 46; i++) {
		const middle = toward(rnd(-180, 180), rnd(12, 48))
		const tone = skyTone(middle)
		const long = rnd(10, 30)
		for (let strand = 0; strand < 18; strand++) {
			const p = norm([
				middle[0] + rnd(-0.03, 0.03),
				middle[1] - strand * 0.0009 + rnd(-0.008, 0.008),
				middle[2] + rnd(-0.03, 0.03),
			])
			mark(on, trail(p, long * rnd(0.3, 1), { drift: 0.05 }), {
				c: from(SKY, tone - (strand > 9 ? 0.32 : 0.18), 0.06),
				w: rnd(2, 8),
				press: pick([1, 2, 3]),
				hairs: 2,
				a: 0.9,
			})
		}
	}
	drawClouds(on)
	// First stars, pressed in with the corner of a crayon.
	for (let i = 0; i < 420; i++) {
		const p = anywhere()
		if (skyTone(p) < 0.7 || heightOf(p) < 18) continue
		const [x, y] = onSheet(p)
		const w = rnd(1.6, 3.6)
		const c = pick(['cream', 'cream', 'paleyellow', 'peach', 'turquoise'])
		mark(on, stroke(x - 0.6, y, x + 0.6, y + 0.4, 0, 2), { c, w, press: 3, wob: 0.2 })
		if (chance() < 0.18) {
			const arm = w * rnd(2.5, 4)
			mark(on, stroke(x - arm, y, x + arm, y, 0, 2), { c, w: 1.2, press: 2, a: 0.8 })
			mark(on, stroke(x, y - arm, x, y + arm, 0, 2), { c, w: 1.2, press: 2, a: 0.8 })
		}
	}
	return on
}

// ---------- clouds: heaps of round lobes, each wound up out of curved strokes ----------
const CLOUD = {
	row: [
		'violetblue',
		'violetblue',
		'violet',
		'periwinkle',
		'lilac',
		'lilac',
		'mauve',
		'rosedust',
		'rose',
		'peach',
	],
	rim: ['rose', 'coral', 'apricot', 'gold', 'paleyellow', 'cream'],
	hatch: ['indigo', 'violetblue', 'magenta', 'turquoise'],
}
// Banks standing on the horizon: degrees round from the sunset, how wide, how tall.
const BANKS = [
	[-172, 34, 9],
	[-128, 26, 6],
	[-96, 40, 11],
	[-52, 30, 7],
	[-20, 24, 4],
	[14, 26, 4.5],
	[40, 22, 6],
	[72, 38, 12],
	[112, 28, 7],
	[146, 36, 10],
]

function drawClouds(on) {
	for (const [round, wide, tall] of BANKS) {
		const lobes = []
		const size = 1.6 + tall * 0.17
		const count = Math.round(wide * 0.9)
		for (let i = 0; i < count; i++) {
			const u = chance()
			const bump = max(0, sin(PI * u)) ** 0.8 * (0.55 + 0.6 * noise(round + u * 4, 7))
			const lift = bump * chance()
			lobes.push({
				x: round + (u - 0.5) * wide,
				y: 1 + lift * tall,
				r: size * (0.5 + 0.7 * bump * chance() + 0.25 * chance()),
				lift,
			})
		}
		// Small knuckles, so the outline is never a row of balls.
		for (let i = 0; i < count * 1.6; i++) {
			const under = lobes[(chance() * count) | 0]
			const a = rnd(0.4, 2.7)
			lobes.push({
				x: under.x + cos(a) * under.r * 0.92,
				y: under.y + sin(a) * under.r * 0.7,
				r: under.r * rnd(0.22, 0.5),
				lift: under.lift + 0.3,
			})
		}
		lobes.sort((a, b) => b.y - b.r * 0.4 - (a.y - a.r * 0.4))
		for (const lobe of lobes) drawLobe(on, lobe)
	}
}

function drawLobe(on, { x, y, r, lift }) {
	const flat = 0.72
	const put = (points) => points.map(([round, up]) => onSheet(toward(round, up)))
	// Light comes from wherever the sunset is; a cloud next to it is all shade and burning rim.
	const near = exp(-abs(x) / 50)
	const lamp = atan2(SUNSET.up - y + 6, -x || 1)
	const lx = cos(lamp) * 0.75
	const ly = sin(lamp) * 0.75 + 0.2
	const px = r * (SHEET / 2 / REACH)
	const strokes = px < 16 ? 26 : px < 36 ? 54 : 84
	for (let i = 0; i < strokes; i++) {
		const rho = sqrt(chance())
		const a = rnd(0, 2 * PI)
		const nx = cos(a) * rho
		const ny = sin(a) * rho
		const lit = nx * lx + ny * ly + sqrt(1 - rho * rho) * -0.3
		const tone = clamp((lit + 0.55) / 1.35) * 0.85 + lift * 0.18 + near * 0.12
		const span = rnd(0.35, 0.9) / (rho + 0.35)
		const reach = r * rnd(0.2, 0.42) * sqrt(1 - rho * rho * 0.8)
		const path =
			i % 3
				? arc(x, y, r * rho, r * rho * flat, a - span / 2, a + span / 2, 5)
				: stroke(
						x + nx * r - reach * 0.5,
						y + (ny * r - reach * 0.85) * flat,
						x + nx * r + reach * 0.5,
						y + (ny * r + reach * 0.85) * flat,
						0,
						3,
					)
		mark(on, put(path), {
			c: from(CLOUD.row, tone, 0.09),
			w: max(1.8, px * 0.17) * rnd(0.7, 1.4),
			press: i < strokes * 0.55 ? 3 : 2,
			hairs: px < 16 ? 1 : 2,
		})
	}
	// Pencil in the shade, and the conté line under its belly.
	if (px > 20)
		for (let i = 0; i < px / 5; i++) {
			const s = rnd(-0.7, 0.7) * r
			const chord = sqrt(r * r - s * s) * rnd(0.3, 0.7)
			mark(on, put(stroke(x + s - chord * 0.3, y - chord * flat, x + s + chord * 0.3, y, 0, 3)), {
				c: pick(CLOUD.hatch),
				w: rnd(1.2, 2.2),
				press: 2,
				a: rnd(0.35, 0.7),
			})
		}
	if (px > 12)
		for (let a = PI + rnd(0.2, 0.6); a < 2 * PI - 0.3; a += rnd(0.5, 1.3))
			mark(on, put(arc(x, y, r, r * flat, a, a + rnd(0.3, 0.8), 4)), {
				c: 'indigo',
				w: clamp(px / 30, 1.1, 2.2),
				press: 2,
				a: 0.35,
			})
	// The rim that faces the sunset, in crayon.
	const rims = px < 16 ? (chance() < 0.5 ? 1 : 0) : Math.round((px / 9) * (0.35 + lift))
	for (let i = 0; i < rims; i++) {
		const off = rnd(-0.85, 0.85)
		const span = rnd(0.1, 0.3)
		const k = rnd(0.88, 1)
		mark(on, put(arc(x, y, r * k, r * k * flat, lamp + off - span, lamp + off + span, 4)), {
			c: from(CLOUD.rim, (1 - abs(off)) * 0.6 + near * 0.5, 0.12),
			w: max(1.8, px * rnd(0.06, 0.13)),
			press: pick([2, 3]),
			hairs: px < 16 ? 1 : 2,
			a: 0.95,
		})
	}
}

// ---------- the sun, wound up out of crayon, and rings round it the way a child draws light ----------
function drawHalo() {
	const on = sheet(TILE)
	const middle = TILE / 2
	const sun = middle / SUNSET.halo
	const rings = ['paleyellow', 'gold', 'gold', 'apricot', 'coral', 'rose', 'magenta', 'mauve']
	const count = 22
	for (let ring = 0; ring < count; ring++) {
		const k = ring / (count - 1)
		const radius = sun * 1.12 + k * (middle * 0.94 - sun * 1.12) + rnd(-2, 2)
		for (let a = rnd(0, 1); a < 2 * PI + 0.6;) {
			const span = rnd(0.12, 0.5) * (60 / (radius + 20)) + 0.08
			mark(on, arc(middle, middle, radius, radius, a, a + span), {
				c: from(rings, k, 0.08),
				w: rnd(2, 5),
				press: ring < 6 ? 2 : pick([0, 1, 1]),
				hairs: 2,
				a: 0.95 - k * 0.5,
			})
			a += span + rnd(0.03, 0.3) + k * 0.2
		}
	}
	for (let i = 0; i < 260; i++) {
		const radius = sqrt(chance()) * sun
		const a = rnd(0, 2 * PI)
		mark(on, arc(middle, middle, radius, radius, a, a + rnd(0.5, 1.6) * (14 / (radius + 6))), {
			c: radius > sun * 0.8 ? pick(['paleyellow', 'gold']) : pick(['cream', 'cream', 'paleyellow']),
			w: rnd(3, 6),
			press: 3,
			hairs: 2,
		})
	}
	return on
}

// ---------- a tile of plain strokes, each its own grey: the order marks arrive in ----------
function drawStrokes() {
	const on = sheet(TILE, { tiles: true })
	on.ctx.fillStyle = '#808080'
	on.ctx.fillRect(0, 0, TILE, TILE)
	for (let i = 0; i < 1500; i++) {
		const x = rnd(0, TILE)
		const y = rnd(0, TILE)
		const lean = 1.15 + rnd(-0.14, 0.14)
		const long = rnd(24, 80)
		mark(on, stroke(x, y, x + cos(lean) * long, y + sin(lean) * long, rnd(-0.06, 0.06)), {
			c: (chance() * 32) << 3,
			w: rnd(5, 13),
			press: 3,
			hairs: 3,
			cap: 'butt',
		})
	}
	return on
}

function send(name, { ctx, size }) {
	for (let y = 0; y < size; y += TILE)
		for (let x = 0; x < size; x += TILE) {
			const { data } = ctx.getImageData(x, y, TILE, TILE)
			postMessage({ name, x, y, data }, [data.buffer])
		}
}
const began = performance.now()
send('strokes', drawStrokes())
send('halo', drawHalo())
send('sky', drawSky())
postMessage({ done: Math.round(performance.now() - began) })
close()
