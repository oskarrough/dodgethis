import * as THREE from 'three'
import { ends, rolled, soft, thrown, together } from '../creatures/barquero-shapes.js'

// What the traveller is made of (figure.js moves it): a pointed hood bound around the face, a full
// tunic, bell sleeves, a loose fist and round-toed boots. She faces -Z. Seams start at her back, where
// the prints in campaign/outfit.js expect them.

const { sin, cos, abs, sqrt, hypot, min, max, PI } = Math
const { smoothstep, lerp } = THREE.MathUtils
const swell = (x, wide) => Math.exp(-((x / wide) ** 2))

// Push a point in or out from the upright axis.
function swellOut(p, by) {
	const r = hypot(p.x, p.z)
	if (r < 1e-4) return
	p.x *= 1 + by / r
	p.z *= 1 + by / r
}

// --- Hood. `h` runs from 0 at the brim to 1 at the point.
const brim = 0.447
const low = -0.348
const tall = 0.697
const hoodLine = [
	[0.37, 0.045],
	[0.418, 0.008],
	[0.446, 0],
	[0.459, 0.022],
	[0.449, 0.06],
	[0.384, 0.17],
	[0.3, 0.35],
	[0.208, 0.55],
	[0.124, 0.74],
	[0.062, 0.885],
	[0.03, 0.965],
	[0, 1],
]
// The cloth nods forward, a little more towards the point.
const nod = (h) => -0.2 * h - 0.075 * h * h
// How wide the hood is at a height, for whatever lies against it.
const outside = hoodLine.slice(3)
function wide(h) {
	const i = max(
		1,
		outside.findIndex(([, y]) => y >= h),
	)
	const [[r0, y0], [r1, y1]] = [outside[i - 1], outside[i]]
	return lerp(r0, r1, (h - y0) / (y1 - y0))
}
// The opening for her face, in the hood's own space.
const face = { y: -0.2, w: 0.24, h: 0.122 }
const within = (x, y) => hypot(x / face.w, (y - face.y) / face.h)
function front(x, y, out = 0) {
	const h = (y - low) / tall
	const r = wide(h) + out
	return nod(h) - sqrt(max(0, r * r - x * x))
}

export function hoodShape() {
	const around = 64
	const cloth = thrown(
		hoodLine.map(([r, h]) => [r, low + h * tall]),
		{
			around,
			count: 30,
			shape(p, turn) {
				// Start from her brow, so U runs unbroken across the seam at the back.
				p.x *= -1
				p.z *= -1
				const phi = turn + PI
				const h = (p.y - low) / tall
				// Shallow gathers hang from the crown and leave the front smooth about the face.
				const back = smoothstep(cos(phi), -0.55, 0.5)
				swellOut(p, 0.021 * back * cos(7 * phi) * smoothstep(h, 0.03, 0.2) * (1 - h))
				// Two soft creases where the point tips over.
				swellOut(p, -0.007 * (swell(h - 0.69 - 0.04 * cos(phi), 0.035) + swell(h - 0.83, 0.025)))
				p.z += nod(h)
				if (p.z > nod(h)) return
				const near = within(p.x, p.y)
				if (near < 1.02) p.z += 0.12 * (1 - smoothstep(near, 0.86, 1.02))
			},
		},
	)
	const { position, uv } = cloth.attributes
	for (let i = 0; i < position.count; i++) {
		const h = (position.getY(i) - low) / tall
		const lining = i % 31 < 4
		// The seam is as wide at the point as at the brim.
		uv.setXY(i, (uv.getX(i) - 0.5) * min(1, wide(max(0.022, h)) / brim), lining ? 0 : h)
	}
	// Nothing is drawn behind her face.
	const inside = (i) => position.getZ(i) < -0.1 && within(position.getX(i), position.getY(i)) < 0.84
	const kept = []
	const index = cloth.index.array
	for (let i = 0; i < index.length; i += 3) {
		const corner = [index[i], index[i + 1], index[i + 2]]
		if (!corner.every(inside)) kept.push(...corner)
	}
	cloth.setIndex(kept)
	// A rolled binding, sewn around the opening.
	const places = Array.from({ length: 28 }, (_, i) => {
		const a = (i / 28) * 2 * PI
		const x = face.w * cos(a),
			y = face.y + face.h * sin(a)
		return new THREE.Vector3(x, y, front(x, y, 0.004))
	})
	const binding = new THREE.TubeGeometry(
		new THREE.CatmullRomCurve3(places, true),
		56,
		0.021,
		8,
		true,
	)
	for (let i = 0; i < binding.attributes.uv.count; i++) binding.attributes.uv.setXY(i, 0.3, 0.05)
	return together([cloth, soft(binding)])
}

// The shade she looks out of: a bowl set back from the binding.
export function shadeShape() {
	const rings = 6,
		around = 40
	const places = [],
		index = []
	for (let j = 0; j <= rings; j++)
		for (let i = 0; i < around; i++) {
			const a = (i / around) * 2 * PI,
				k = j / rings
			const x = k * face.w * cos(a),
				y = face.y + k * face.h * sin(a)
			places.push(x, y, front(x, y) + 0.034 * (1 - k ** 4))
			if (!j) continue
			const u = j * around + i,
				v = j * around + ((i + 1) % around)
			index.push(u - around, v - around, u, u, v - around, v)
		}
	const shade = new THREE.BufferGeometry()
	shade.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
	shade.setIndex(index)
	shade.computeVertexNormals()
	return shade
}
// Where an eye sits on that shade, `out` in front of it.
export function eyeAt(x, y, out) {
	const k = min(1, within(x, y))
	return new THREE.Vector3(x, y, front(x, y) + 0.034 * (1 - k ** 4) - out)
}
export const eyeShape = () => new THREE.SphereGeometry(1, 14, 10).scale(0.03, 0.061, 0.022)

// --- Tunic. Eight uneven folds fall from under the scarf and die away before her shoulders.
const tunicTall = 0.645
function hang(p, phi) {
	const loose = 1 - smoothstep(p.y, 0.06, 0.45)
	// The belly panel lies flatter than the sides.
	const side = 0.45 + 0.55 * smoothstep(cos(phi), -0.95, -0.3)
	swellOut(p, 0.013 * loose * side * cos(8 * phi + 0.5 * sin(2 * phi)))
	p.z *= 0.97
}
export function tunicShape() {
	const cloth = thrown(
		[
			[0, 0.05],
			[0.24, 0.045],
			[0.3, 0.012],
			[0.322, 0],
			[0.343, 0.022],
			[0.345, 0.09],
			[0.338, 0.2],
			[0.318, 0.37],
			[0.282, 0.5],
			[0.222, 0.6],
			[0.11, 0.64],
			[0, tunicTall],
		],
		{ around: 64, count: 18, shape: hang },
	)
	// A print runs up the cloth by height, not along the turn of the hem.
	const { position, uv } = cloth.attributes
	for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) / tunicTall)
	return cloth
}
// A leather binding over the hem, for a tunic that hasn't been taken up.
export const bindingShape = () =>
	thrown(
		[
			[0.322, 0.024],
			[0.35, 0.03],
			[0.358, 0.054],
			[0.355, 0.08],
			[0.335, 0.088],
		],
		{ around: 64, count: 6, shape: hang },
	)

// --- Sleeves, from the shoulder at -0.5 to an open cuff at 0.5. figure.js stretches them to fit.
export const sleeveShape = (shoulder, cuff) =>
	thrown(
		[
			[0, -0.5],
			[shoulder * 0.7, -0.48],
			[shoulder, -0.38],
			[shoulder * 1.02, -0.2],
			[lerp(shoulder, cuff, 0.55), 0.12],
			[cuff * 0.99, 0.38],
			[cuff * 1.03, 0.47],
			[cuff * 0.97, 0.5],
			[cuff * 0.82, 0.47],
			[cuff * 0.72, 0.38],
			[0, 0.34],
		],
		{
			around: 28,
			count: 24,
			// Cloth rucks up at the elbow.
			shape: (p, phi) =>
				swellOut(p, 0.007 * swell(p.y + 0.02, 0.24) * sin(24 * p.y + 1.2 * cos(phi))),
		},
	)

// --- The hand she isn't using, hanging with its fingers curled in and the thumb across them.
export function fistShape() {
	const finger = (z, r, drop) =>
		rolled(
			[
				[0.058, 0.03, z * 0.8],
				[0.078, -0.03, z],
				[0.046, -0.086 - drop, z],
				[-0.016, -0.096 - drop, z * 0.96],
				[-0.058, -0.056, z * 0.9],
				[-0.046, -0.01, z * 0.85],
			],
			(u) => r * ends(u, 0.1, 0.14),
			16,
			10,
		)
	return together([
		soft(new THREE.SphereGeometry(1, 20, 14).scale(0.098, 0.1, 0.108)),
		finger(-0.066, 0.039, -0.006),
		finger(0.003, 0.042, 0.004),
		finger(0.07, 0.037, -0.008),
		rolled(
			[
				[0.02, 0.056, -0.06],
				[-0.045, 0.05, -0.106],
				[-0.094, 0.004, -0.084],
				[-0.098, -0.034, -0.03],
			],
			(u) => 0.041 * ends(u, 0.12, 0.2),
			14,
			10,
		),
	])
}

// --- Boots. Ovals laid one over another, from the welt up over the instep to the ankle:
// height, half-width, half-length and how far back the middle lies.
const last = [
	[-0.078, 0.108, 0.176, -0.008],
	[-0.062, 0.122, 0.191, -0.01],
	[-0.03, 0.127, 0.194, -0.011],
	[0, 0.123, 0.179, 0.001],
	[0.026, 0.115, 0.15, 0.024],
	[0.048, 0.108, 0.126, 0.045],
	[0.07, 0.105, 0.112, 0.056],
	[0.092, 0.104, 0.108, 0.06],
]
const lastAt = new THREE.CatmullRomCurve3(last.map(([, ...row]) => new THREE.Vector3(...row)))
const heights = new THREE.SplineCurve(last.map(([y], i) => new THREE.Vector2(i, y)))
function upon(k, a, out = 0) {
	const row = lastAt.getPoint(k)
	return [
		(row.x + out) * sin(a) * (1 + 0.06 * abs(sin(2 * a))),
		heights.getPoint(k).y,
		row.z - (row.y + out) * cos(a),
	]
}
export function bootShape() {
	const rows = 14,
		around = 28
	const upper = new THREE.PlaneGeometry(1, 1, around, rows)
	const { position } = upper.attributes
	for (let j = 0; j <= rows; j++)
		for (let i = 0; i <= around; i++)
			position.setXYZ(
				j * (around + 1) + i,
				...upon(1 - j / rows, i === around ? 0 : (-i / around) * 2 * PI),
			)
	return soft(upper)
}
// A welted sole, narrow under the arch and raised off the ground there.
export function soleShape() {
	return thrown(
		[
			[0, -0.109],
			[0.8, -0.109],
			[0.95, -0.106],
			[1, -0.094],
			[0.985, -0.08],
			[1.01, -0.068],
			[0.99, -0.055],
			[0.86, -0.05],
		],
		{
			around: 32,
			count: 10,
			shape(p) {
				const arch = swell(p.z - 0.2, 0.26)
				p.x *= 0.142 * (1 - 0.16 * arch)
				p.z = p.z * 0.208 - 0.01
				if (p.y < -0.09) p.y += 0.02 * arch
			},
		},
	)
}
// A wool sock turned down over the ankle, and laces crossed on the instep under a small bow.
export function trimShape() {
	const sock = thrown(
		[
			[0.09, 0.05],
			[0.118, 0.052],
			[0.13, 0.07],
			[0.126, 0.096],
			[0.108, 0.112],
			[0.082, 0.108],
		],
		{ around: 36, count: 7, shape: (p, phi) => swellOut(p, 0.0028 * cos(9 * phi)) },
	).translate(0, 0, 0.06)
	const lace = (from, to, a) =>
		rolled(
			[0, 0.25, 0.5, 0.75, 1].map((u) => upon(lerp(from, to, u), lerp(-a, a, u), 0.006)),
			(u) => 0.015 * ends(u, 0.06, 0.06),
			10,
			6,
		)
	const [x, y, z] = upon(0.72, 0, 0.012)
	const loop = (s) =>
		rolled(
			[
				[x, y, z],
				[x + s * 0.04, y + 0.016, z - 0.022],
				[x + s * 0.074, y - 0.004, z - 0.016],
				[x + s * 0.042, y - 0.018, z - 0.016],
				[x, y, z],
			],
			(u) => 0.014 * ends(u, 0.06, 0.06),
			14,
			6,
		)
	return together([sock, lace(0.42, 0.44, 0.6), lace(0.57, 0.59, 0.66), loop(-1), loop(1)])
}

// --- Scarf. Two turns of wool lie in the one ring, and pinch together towards the knot behind her.
export function wrapShape(radius, tube) {
	const ring = new THREE.TorusGeometry(radius, tube, 12, 48)
	const { position } = ring.attributes
	for (let j = 0; j <= 12; j++)
		for (let i = 0; i <= 48; i++) {
			const u = (i / 48) * 2 * PI,
				v = (j / 12) * 2 * PI
			const crease = swell(Math.atan2(sin(v - 0.25 * sin(u)), cos(v - 0.25 * sin(u))), 0.3)
			const r = tube * (1 + 0.05 * cos(3 * u + 1) - 0.27 * crease)
			const out = radius + r * cos(v)
			position.setXYZ(j * 49 + i, out * cos(u), r * sin(v), out * sin(u))
		}
	// Laying the ring down by swapping two axes turned it inside out.
	const index = ring.index.array
	for (let i = 0; i < index.length; i += 3)
		[index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]
	return soft(ring)
}
export function knotShape(radius) {
	return thrown(
		[
			[0, -1],
			[0.55, -0.86],
			[0.94, -0.42],
			[1.02, 0],
			[0.94, 0.42],
			[0.55, 0.86],
			[0, 1],
		].map(([r, y]) => [r * radius, y * radius]),
		{
			around: 25,
			count: 10,
			// Gathered where the two tails are pulled through.
			shape: (p, phi) => swellOut(p, radius * 0.06 * cos(5 * phi) * (1 - (p.y / radius) ** 2)),
		},
	)
}

// --- The glove's cuff: a soft roll about the wrist, closed inside. It runs back along +Z.
export const cuffShape = () =>
	thrown(
		[
			[0, -0.024],
			[0.05, -0.024],
			[0.061, -0.014],
			[0.063, 0],
			[0.071, 0.008],
			[0.074, 0.018],
			[0.068, 0.027],
			[0.054, 0.024],
			[0, 0.018],
		],
		{ around: 28, count: 18 },
	).rotateX(PI / 2)
