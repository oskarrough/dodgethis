import { along, length, tower } from './lasagna-coil.js'

// The way Lasagna goes at night, as one line for all of her to follow, nose first: up her own coils
// and off the roof, over the Aqueduct, low across Altamesa's hollow, round the World and home over
// Potter's Yard, where she winds herself on again from the bottom. Every part of her passes where her
// head has been, as with any snake, so the whole journey is one number: how far she has crept.
//
// A place on the way is `q`, metres from the tip of her sleeping tail, and what is kept of it is the
// line under her belly. Her tail lies at `crept`, the rest of her at `crept + s`.

const { hypot, max, min, round, sin, floor, PI, atan2 } = Math
const mix = (a, b, k) => a + (b - a) * k
export const STEP = length / 460 // metres between two kept places

// Round the World, the way of the sun. [x, belly, z]: at least 9 m over any floor.
const ROUND = [
	[26, 22, 71],
	[50, 23, 64],
	[74, 23, 66],
	[93, 25, 50],
	[92, 27, 24],
	[74, 30, 2],
	[50, 33, -9],
	[28, 38, 0],
	[4, 41, 7],
	[-22, 36, 10],
	[-50, 30, 8],
	[-78, 27, 20],
	[-88, 26, 48],
	[-72, 26, 74],
	[-44, 25, 87],
	[-14, 23, 86],
]
const HOMEWARD = 14 // where on that she turns for home
const SWAY = { across: 2.4, up: 1.1, waves: 13 }

const sub = (a, b) => a.map((v, i) => v - b[i])
const unit = (v) => v.map((x) => x / hypot(...v))
const bend = (a, along0, b, along1, k) => {
	const k2 = k * k,
		k3 = k2 * k
	return a.map(
		(v, i) =>
			(2 * k3 - 3 * k2 + 1) * v +
			(k3 - 2 * k2 + k) * along0[i] +
			(3 * k2 - 2 * k3) * b[i] +
			(k3 - k2) * along1[i],
	)
}
// The same curve again in even steps, both ends kept.
function even(points) {
	const at = [0]
	for (let i = 1; i < points.length; i++)
		at.push(at[i - 1] + hypot(...sub(points[i], points[i - 1])))
	const n = round(at.at(-1) / STEP)
	let j = 0
	return Array.from({ length: n + 1 }, (_, i) => {
		const d = (at.at(-1) * i) / n
		while (j < points.length - 2 && at[j + 1] < d) j++
		const k = (d - at[j]) / (at[j + 1] - at[j])
		return points[j].map((v, c) => mix(v, points[j + 1][c], min(1, k)))
	})
}
const curve = (a, da, b, db, pull) => {
	const [u, v] = [da, db].map((d) => unit(d).map((x) => x * pull))
	return Array.from({ length: 400 }, (_, i) => bend(a, u, b, v, i / 399))
}

const lying = Array.from({ length: 461 }, (_, i) => {
	const p = along(i * STEP)
	return [p.x, p.y - p.deep, p.z]
})

const lap = (() => {
	const n = ROUND.length
	const pick = (i) => ROUND[(i + n) % n]
	const raw = []
	for (let i = 0; i < n; i++)
		for (let j = 0; j < 200; j++) {
			const pull = (k) => sub(pick(k + 1), pick(k - 1)).map((v) => v / 2)
			raw.push(bend(pick(i), pull(i), pick(i + 1), pull(i + 1), j / 200))
		}
	// She swims it, with a slow sway from side to side.
	const m = raw.length
	const swayed = raw.map((p, i) => {
		const t = unit(sub(raw[(i + 1) % m], raw[(i + m - 1) % m]))
		const a = (i / m) * 2 * PI * SWAY.waves
		const w = SWAY.across * sin(a)
		return [p[0] + w * t[2], p[1] + SWAY.up * sin(a + 1), p[2] - w * t[0]]
	})
	return even([...swayed, swayed[0]])
})()
const turning = round((lap.length * HOMEWARD) / ROUND.length)
const heading = (list, i) => sub(list[(i + 2) % list.length], list[max(0, i - 2)])

const tip = lying[0]
const off = even(curve(lying.at(-1), [head(460)[0], 0, head(460)[1]], lap[0], heading(lap, 0), 48))
function head(i) {
	const p = along(i * STEP)
	return [-p.outZ, p.outX]
}
const yard = [-4, 14, 115]
const home = even([
	...curve(lap[turning], heading(lap, turning), yard, [1, -0.25, 0.1], 46),
	...curve(yard, [1, -0.25, 0.1], tip, [head(0)[0], 0, head(0)[1]], 34).slice(1),
])

// One list: her bed, the way off, a lap and a little of the next, the way home, and her bed again.
const SPARE = 8
const places = [
	...lying,
	...off.slice(1),
	...lap.slice(1),
	...lap.slice(1, SPARE + 1),
	...home,
	...lying.slice(1),
	...Array.from({ length: 4 }, (_, i) => {
		const [a, b] = lying.slice(-2)
		return b.map((v, c) => v + (v - a[c]) * (i + 1))
	}),
]
// While she is off her round to catch someone (courts/lasagna-catch.js), her own trail is kept after
// the list, from two places behind her tail to two before her nose, and `crept` is STRAY.
export const STRAY = 5000
export const TRAIL = lying.length + 4
export const sky = {
	places,
	enter: (lying.length + off.length - 2) * STEP, // where the lap begins
	lap: (lap.length - 1) * STEP,
	spare: (SPARE + 1) * STEP,
	turning: turning * STEP, // from the start of a lap to where the way home leaves it
	home: (home.length - 1) * STEP,
}

// Where in the list `q` falls, when she turned for home at `turned` (or Infinity).
export function placeOf(q, turned) {
	if (q < sky.enter) return max(0, q)
	if (q < turned) return sky.enter + ((q - sky.enter) % sky.lap)
	return sky.enter + sky.lap + sky.spare + q - turned
}
export function skyAt(q, turned) {
	const u = placeOf(q, turned) / STEP
	const i = min(floor(u), places.length - 2)
	const a = places[i],
		b = places[i + 1]
	return a.map((v, c) => mix(v, b[c], min(1, u - i)))
}
// Her heading and climb there, in radians. Heading 0 looks south.
export function bearing(q, turned) {
	const a = skyAt(q - 0.4, turned),
		b = skyAt(q + 0.4, turned)
	const x = b[0] - a[0],
		z = b[2] - a[2]
	return { yaw: atan2(x, z), climb: atan2(b[1] - a[1], hypot(x, z)) }
}

// The same in a shader: `track` holds the list, `way` is [crept, turned].
export const SKY_GLSL = /* glsl */ `
	uniform highp sampler2D track;
	uniform highp vec2 way;
	vec3 skyAt(float q) {
		float u = q > ${(STRAY - 100).toFixed(1)} ? ${((places.length + 2) * STEP).toFixed(4)} + q - ${STRAY.toFixed(1)}
			: q < ${sky.enter.toFixed(4)} ? max(0., q)
			: q < way.y ? ${sky.enter.toFixed(4)} + mod(q - ${sky.enter.toFixed(4)}, ${sky.lap.toFixed(4)})
			: ${(sky.enter + sky.lap + sky.spare).toFixed(4)} + q - way.y;
		u /= ${STEP.toFixed(8)};
		float i = min(floor(u), ${(places.length + TRAIL - 2).toFixed(1)});
		return mix(
			texelFetch(track, ivec2(int(i), 0), 0).xyz,
			texelFetch(track, ivec2(int(i) + 1, 0), 0).xyz,
			min(1., u - i));
	}
	vec2 ahead(float q) {
		return normalize(skyAt(q + .4).xz - skyAt(q - .4).xz);
	}
	// 1 where a fin has room to open: past the roof, and not yet back over the court.
	float room(float q) {
		return smoothstep(${(length + 2).toFixed(2)}, ${(length + 14).toFixed(2)}, q)
			* (1. - smoothstep(-34., -14., q - way.y - ${sky.home.toFixed(4)}));
	}`

// Standing here you'd be left behind, or in her way, as she goes: anywhere on the tower or her.
export const underfoot = (p) =>
	p.y > tower.court + 0.3 && hypot(p.x - tower.x, p.z - tower.z) < tower.half * 1.6
