// Where Lasagna lies: the line her back follows from the tip of her tail by the bridge, round her
// tower, over the roof and out past its rim to her head, which hangs there facing the Aqueduct. The
// tower's builder cuts the treads from it and creatures/lasagna-figure.js draws her on it, so what you
// see is what you stand on.
//
// Angles run in turns from east through south, seen from above, which is also the way up.
// `s` is metres along her back from the tail. Heights are the World's.

export const tower = { x: 26, z: 105, court: 0.9, half: 10.5, drum: 4.6, roof: 14.3 }

const TAIL_AT = 0.625 // north-west, facing the bridge
const LYING = 0.45 // turns over which the tail thickens on the paving, and lifts you with it
const TURNS = 2 // full turns of stair above that
const LANDING = 0.07 // level with the roof
const RADIUS = 6.2
const TALL = 2.6 // through the thickest of her
const LOOK = 0.637 // the way she faces: the Aqueduct's deck
const NAPE = 16.4 // the top of her neck, where the head begins
export const TREAD = 0.2 // m, each scute above the last

const { min, max, sin, cos, hypot, PI, abs } = Math
const clamp = (x) => min(1, max(0, x))
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const mix = (a, b, k) => a + (b - a) * k

const UP = LYING + TURNS
const pitch = (tower.roof - tower.court - TALL) / TURNS
const polar = (turns, r) => [tower.x + r * cos(turns * 2 * PI), tower.z + r * sin(turns * 2 * PI)]

// Tail and coils, `u` turns from the tip.
function coil(u) {
	const thick = sin((clamp(u / LYING) * PI) / 2)
	const [x, z] = polar(TAIL_AT + u, RADIUS + 4 * (1 - ease(u / 0.17)))
	const deep = 0.2 + (TALL - 0.2) * clamp(u / LYING)
	const y =
		u < LYING ? tower.court + deep : min(tower.roof, tower.court + TALL + pitch * (u - LYING))
	return { x, z, y, deep, wide: 0.5 + 1.1 * thick }
}

// The neck: in over the rim, round the west of the roof and out again.
const inner = 2.7
const legs = (() => {
	const from = TAIL_AT + UP + LANDING - 3
	const tangent = (turns) => [-sin(turns * 2 * PI), cos(turns * 2 * PI)]
	const a = polar(from, RADIUS),
		b = polar(0.375, inner),
		c = polar(LOOK, tower.drum - 0.5)
	const [ax, az] = tangent(from),
		[bx, bz] = tangent(0.375)
	const out = [cos(LOOK * 2 * PI), sin(LOOK * 2 * PI)]
	return [
		[a, [a[0] + 2.8 * ax, a[1] + 2.8 * az], [b[0] - 2.8 * bx, b[1] - 2.8 * bz], b],
		[b, [b[0] + 2.6 * bx, b[1] + 2.6 * bz], [c[0] - 2.9 * out[0], c[1] - 2.9 * out[1]], c],
	]
})()
function neck(k) {
	const leg = legs[k < 0.5 ? 0 : 1]
	const t = clamp(k < 0.5 ? 2 * k : 2 * k - 1)
	const at = (i) =>
		(1 - t) ** 3 * leg[0][i] +
		3 * (1 - t) ** 2 * t * leg[1][i] +
		3 * (1 - t) * t * t * leg[2][i] +
		t ** 3 * leg[3][i]
	return {
		x: at(0),
		z: at(1),
		y: mix(tower.roof, NAPE, ease(k / 0.85)),
		deep: mix(TALL, 1.55, ease(k / 0.7)),
		wide: mix(1.6, 1.36, ease(k)),
	}
}

export const line = []
{
	const add = (p) => {
		const last = line.at(-1)
		p.s = last ? last.s + hypot(p.x - last.x, p.y - last.y, p.z - last.z) : 0
		line.push(p)
	}
	for (let i = 0; i < 1400; i++) add(coil(((UP + LANDING) * i) / 1400))
	for (let i = 0; i <= 300; i++) add(neck(i / 300))
	// `outX, outZ`: level, square to her, and away from the tower on the coils.
	line.forEach((p, i) => {
		const a = line[max(0, i - 1)],
			b = line[min(line.length - 1, i + 1)]
		const d = hypot(b.x - a.x, b.z - a.z)
		p.outX = (b.z - a.z) / d
		p.outZ = -(b.x - a.x) / d
	})
}
export const length = line.at(-1).s
const landingAt = line[Math.round((1400 * UP) / (UP + LANDING))].s

export function along(s) {
	let lo = 0,
		hi = line.length - 1
	while (hi - lo > 1) {
		const mid = (lo + hi) >> 1
		if (line[mid].s <= s) lo = mid
		else hi = mid
	}
	const a = line[lo],
		b = line[hi]
	const k = clamp((s - a.s) / (b.s - a.s))
	const p = {}
	for (const key in a) p[key] = mix(a[key], b[key], k)
	return p
}

// Her scutes: each one level, a tread above the one before.
export const scutes = []
{
	let from = 0
	let top = tower.court + TREAD
	const close = (to) => {
		if (to - from > 1e-4) scutes.push({ from, to, top })
		from = to
	}
	for (const p of line) {
		if (p.y < top + TREAD / 2) continue
		close(p.s)
		// The landing sits level with the roof.
		top = abs(top + TREAD - tower.roof) < TREAD / 2 ? tower.roof : top + TREAD
	}
	close(length)
}
// Her raised outer edge, too high to walk over, and gone once her neck is in over the roof.
export const lipAt = (s) => 0.55 * ease((s - 6) / 4) * (1 - ease((s - landingAt - 9) / 2))

// Her head, in its own space before `size`: +Z ahead, the jaw's hinge at the origin.
// [z, half width, brow height, jaw height]
export const head = (() => {
	const p = line.at(-1)
	const size = 1.9
	return {
		x: p.x,
		y: NAPE - 1.62,
		z: p.z,
		dx: p.outZ * -1,
		dz: p.outX,
		size,
		nod: 0.42, // radians her nose hangs below level
		crown: { on: [0.1, 1.27, 0.85], roll: -0.16 }, // on her brow, in the sky
		// In bed it sits cocked on her nape, on the side of the roof, where whoever threw can see it:
		// metres along her, across her as a share of her width, and which way it leans.
		nape: { s: 114.1, across: -0.5, tip: -0.28, roll: 0.22 },
	}
})()
const HEAD = [
	[-0.6, 0.7, 0.8, -0.02],
	[0, 0.86, 0.98, -0.02],
	[0.6, 1.2, 1.2, -0.02],
	[1.2, 1.36, 1.27, 0],
	[1.8, 1.27, 1.17, 0.02],
	[2.4, 1.04, 0.95, 0.06],
	[2.9, 0.77, 0.73, 0.12],
	[3.15, 0.47, 0.55, 0.2],
]
export const SQUARE = 0.72 // of her head's section: 1 is round, 0 a box
export function headAt(z) {
	let i = 1
	while (i < HEAD.length - 1 && HEAD[i][0] < z) i++
	const k = clamp((z - HEAD[i - 1][0]) / (HEAD[i][0] - HEAD[i - 1][0]))
	const [, wide, top, low] = HEAD[i - 1].map((v, j) => mix(v, HEAD[i][j], k))
	return { wide, top, low }
}
// From her head's space to the World's.
export function headPoint([x, y, z]) {
	const { size, nod, dx, dz } = head
	const ahead = size * (z * cos(nod) + y * sin(nod))
	const up = size * (y * cos(nod) - z * sin(nod))
	return [head.x + dx * ahead + dz * size * x, head.y + up, head.z + dz * ahead - dx * size * x]
}
