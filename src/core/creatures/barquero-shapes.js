import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, easeOver } from './motion.js'

// What Barquero is made of (barquero.js moves it): a heavy felt coat that hangs in folds, a shawl wound twice
// round his neck, a brown old face with a nose and a moustache, and two big hands. He faces -Z, which is
// half a turn round on the wheel.

const { cos, sin, abs, PI, max, hypot, exp } = Math
const TURN = 2 * PI
// A bump of height 1 at 0, `wide` across.
const swell = (x, wide) => exp(-((x / wide) ** 2))
// How far round from `to`, the short way.
const round = (phi, to) => Math.atan2(sin(phi - to), cos(phi - to))

// One normal for all the corners that meet at a point, so no ink runs down a seam.
export function soft(geometry) {
	geometry.computeVertexNormals()
	const { position, normal } = geometry.attributes
	const met = new Map()
	const keys = Array.from({ length: position.count }, (_, i) =>
		[position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 1e5)).join(),
	)
	keys.forEach((key, i) => {
		if (!met.has(key)) met.set(key, new THREE.Vector3())
		const sum = met.get(key)
		sum.x += normal.getX(i)
		sum.y += normal.getY(i)
		sum.z += normal.getZ(i)
	})
	for (const sum of met.values()) sum.normalize()
	keys.forEach((key, i) => normal.setXYZ(i, ...met.get(key)))
	return geometry
}

export function together(list) {
	const whole = mergeGeometries(list)
	for (const g of list) g.dispose()
	return whole
}

// Turned on the wheel through [how wide, how high], then pushed about by `shape(point, phi)`.
// `courses` has V count the rows of a braid instead of running from 0 to 1.
export function thrown(profile, { around = 64, count = 24, shape, courses } = {}) {
	const line = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)))
	const points = line.getPoints(count)
	for (const p of points) p.x = max(0, p.x)
	const geometry = new THREE.LatheGeometry(points, around)
	const { position, uv } = geometry.attributes
	const point = new THREE.Vector3()
	for (let i = 0; i < position.count; i++) {
		point.fromBufferAttribute(position, i)
		shape?.(point, (Math.floor(i / points.length) / around) * TURN)
		position.setXYZ(i, point.x, point.y, point.z)
		if (courses) uv.setY(i, courses * uv.getY(i))
	}
	return soft(geometry)
}

// A round length along a few places, `thick(u)` at each, closed by going thin at the ends.
export function rolled(places, thick, rings = 18, sides = 12) {
	const path = new THREE.CatmullRomCurve3(places.map((p) => new THREE.Vector3(...p)))
	const geometry = new THREE.TubeGeometry(path, rings, 1, sides)
	const { position } = geometry.attributes
	const point = new THREE.Vector3()
	for (let i = 0; i <= rings; i++) {
		const middle = path.getPointAt(i / rings)
		for (let k = 0; k <= sides; k++) {
			const at = i * (sides + 1) + k
			point
				.fromBufferAttribute(position, at)
				.sub(middle)
				.multiplyScalar(thick(i / rings))
			position.setXYZ(at, ...point.add(middle))
		}
	}
	return soft(geometry)
}
// Round at both ends, or only at the far one.
export const ends = (u, near = 0.12, far = 0.12) =>
	Math.sqrt(max(1e-4, 1 - clamp(1 - u / near) ** 2) * max(1e-4, 1 - clamp(1 - (1 - u) / far) ** 2))

// Nine heavy folds, no two as wide, that die away towards his chest. One side laps over the other in front.
const LAP = PI + 0.2
function hang(p, phi) {
	const low = 1 - easeOver(p.y, 0.08, 0.5)
	const warped = phi + 0.22 * sin(2 * phi + 1) + 0.1 * sin(3 * phi)
	const fold = abs(cos(4.5 * warped)) - 0.64
	const d = round(phi, LAP)
	const lap = d < 0 ? 0.014 * swell(d, 0.45) * easeOver(-d, 0, 0.05) : 0
	const r = hypot(p.x, p.z) || 1
	const out = 1 + (0.052 * low * fold + lap) / r
	p.x *= out
	p.z *= out
	if (p.y < 0.2) p.y += 0.011 * (1 + sin(3 * phi + 0.7)) * (1 - p.y / 0.2)
}

export const coatShape = () =>
	thrown(
		[
			[0.285, 0.035],
			[0.318, 0.05],
			[0.288, 0.18],
			[0.232, 0.37],
			[0.187, 0.54],
			[0.178, 0.63],
			[0.165, 0.69],
			[0.1, 0.715],
			[0, 0.72],
		],
		{ around: 90, count: 20, shape: hang },
	)
// The hem is a second, darker cloth, and turns in under him.
export const hemShape = () =>
	thrown(
		[
			[0, 0.03],
			[0.2, 0.024],
			[0.29, 0.004],
			[0.328, 0.008],
			[0.339, 0.035],
			[0.331, 0.08],
			[0.319, 0.108],
			[0.3, 0.112],
		],
		{ around: 90, count: 16, shape: hang },
	)

// Two turns of a shawl. The under one comes to a point a little to one side of his chin.
export const shawlShape = () => {
	const wind = (point, top) => (p, phi) => {
		const d = round(phi, PI)
		const front = swell(d, 0.5)
		const crease = 0.006 * sin(4 * phi + 30 * p.y) + 0.004 * sin(7 * phi - 40 * p.y)
		const r = hypot(p.x, p.z) || 1
		p.x *= 1 + crease / r
		p.z *= 1 + crease / r
		if (p.z < 0) p.z *= 1.28
		p.x -= 0.045 * front
		p.y -= front * (p.y < top ? point : 0.045) - 0.008 * sin(2 * phi + 0.5)
	}
	const under = thrown(
		[
			[0.14, 0.64],
			[0.2, 0.618],
			[0.24, 0.622],
			[0.243, 0.65],
			[0.215, 0.69],
			[0.15, 0.7],
		],
		{ around: 60, count: 14, shape: wind(0.13, 0.665) },
	)
	const over = thrown(
		[
			[0.14, 0.69],
			[0.19, 0.683],
			[0.222, 0.695],
			[0.23, 0.722],
			[0.212, 0.752],
			[0.18, 0.762],
			[0.14, 0.75],
		],
		{ around: 60, count: 14, shape: wind(0.045, 0) },
	)
	return together([under, over])
}

// A horn toggle on a loop of cord, lying on the coat where it laps.
export const togglesShape = () =>
	together(
		[
			[0.53, 0.2],
			[0.42, 0.227],
			[0.3, 0.262],
		].map(([y, r]) =>
			rolled(
				[
					[-0.034, 0.005, 0],
					[0, 0, -0.008],
					[0.034, -0.004, 0],
				],
				(u) => 0.0135 * ends(u, 0.25, 0.25) * (1 - 0.3 * swell(u - 0.5, 0.12)),
				10,
				8,
			)
				.scale(1, 1, 1.4)
				.translate(0, y, -r)
				.rotateY(-0.16),
		),
	)

// Two round-toed clogs under the hem.
export const clogsShape = () =>
	together(
		[-1, 1].map((side) => {
			const clog = new THREE.SphereGeometry(1, 20, 14).scale(0.062, 0.05, 0.1)
			const { position } = clog.attributes
			for (let i = 0; i < position.count; i++) {
				const z = position.getZ(i)
				const y = max(0, position.getY(i) + 0.012)
				position.setY(i, y + 9 * max(0, -z - 0.045) ** 2)
			}
			return soft(clog)
				.rotateY(-side * 0.16)
				.translate(side * 0.09 + 0.01, 0, -0.178 - 0.012 * side)
		}),
	)

// His whole head, bald on top, because you will see it. Its print goes by where a point is, across and up.
function faceOn(geometry) {
	const { position, uv } = geometry.attributes
	for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i), position.getY(i))
	return geometry
}
export function headShape() {
	const skull = new THREE.SphereGeometry(1, 40, 30)
	const { position } = skull.attributes
	for (let i = 0; i < position.count; i++) {
		const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
		const before = clamp(-z * 1.6)
		const jaw = y < 0 ? 1 + 0.1 * y : 1
		const px = 0.157 * x * jaw
		const py = y > 0 ? 0.172 * y : 0.13 * y
		let out = 0.158 * jaw
		const at = (cx, cy, wx, wy = wx) => swell(abs(px) - cx, wx) * swell(py - cy, wy) * before
		out += 0.013 * swell(py - 0.056, 0.016) * before * swell(px, 0.12) // the brow
		out -= 0.011 * at(0.062, 0.01, 0.03, 0.03) // where his eyes lie
		out += 0.014 * at(0.096, -0.034, 0.032, 0.024) // cheekbones
		position.setXYZ(i, px, py, z * out)
	}
	const nose = rolled(
		[
			[0, 0.052, -0.15],
			[0, 0.02, -0.172],
			[0, -0.012, -0.196],
			[0.002, -0.034, -0.196],
			[0.002, -0.042, -0.168],
		],
		(u) => (0.013 + 0.0175 * swell(u - 0.68, 0.24)) * ends(u, 0.05, 0.22),
		22,
		16,
	)
	const wings = [-1, 1].map((side) =>
		new THREE.SphereGeometry(0.0165, 14, 10)
			.scale(1, 0.85, 1.1)
			.translate(side * 0.0235, -0.03, -0.172),
	)
	const ears = [-1, 1].flatMap((side) => [
		rolled(
			[
				[side * 0.15, 0.03, -0.008],
				[side * 0.177, 0.042, 0.006],
				[side * 0.187, 0.015, 0.014],
				[side * 0.174, -0.02, 0.004],
				[side * 0.15, -0.032, -0.006],
			],
			(u) => 0.0125 * ends(u, 0.1, 0.1) * (1 + 0.25 * u),
			18,
			10,
		),
		new THREE.SphereGeometry(0.022, 12, 10)
			.scale(0.5, 1.1, 0.7)
			.translate(side * 0.163, 0.006, 0.006),
	])
	return faceOn(together([soft(skull), nose, ...wings, ...ears]))
}
// The moustache hides his mouth. What hair he has goes round the back, from ear to ear.
export function whiskersShape() {
	const locks = [-1, 1].flatMap((side) => [
		rolled(
			[
				[side * 0.002, -0.05, -0.18],
				[side * 0.034, -0.05, -0.186],
				[side * 0.07, -0.068, -0.17],
				[side * 0.096, -0.102, -0.148],
				[side * 0.101, -0.132, -0.143],
			],
			(u) => 0.0235 * ends(u, 0.16, 0.1) * (1 - 0.68 * u),
			14,
			10,
		),
		rolled(
			[
				[side * 0.012, -0.062, -0.178],
				[side * 0.034, -0.074, -0.18],
				[side * 0.056, -0.1, -0.168],
				[side * 0.063, -0.126, -0.16],
			],
			(u) => 0.0185 * ends(u, 0.16, 0.1) * (1 - 0.62 * u),
			12,
			9,
		),
	])
	// Combed down and a little to one side, and gone by the time it reaches his temples.
	const fringe = thrown(
		[
			[0.14, 0.088],
			[0.162, 0.074],
			[0.176, 0.04],
			[0.181, 0],
			[0.172, -0.03],
			[0.145, -0.036],
		],
		{
			around: 88,
			count: 10,
			shape(p, phi) {
				const d = round(phi, 0)
				const low = clamp((0.05 - p.y) / 0.08)
				const r = hypot(p.x, p.z)
				const comb = 0.0035 * abs(sin(11 * d + 22 * p.y)) * clamp((0.085 - p.y) / 0.03)
				const k = (1 + comb / r) * (1 - 0.3 * easeOver(abs(d), 1.3, 0.3))
				p.x *= k
				p.z *= k
				p.y -= low * 0.011 * abs(sin(5.5 * d + 0.6))
			},
		},
	)
	return together([...locks, fringe])
}
// A brow over one eye, which goes up with it.
export const browShape = (side) =>
	rolled(
		[
			[-side * 0.03, -0.004, 0.004],
			[0, 0.008, -0.006],
			[side * 0.03, 0.004, 0.006],
			[side * 0.046, -0.012, 0.022],
		],
		(u) => 0.0125 * ends(u, 0.2, 0.1) * (1 - 0.45 * u),
		16,
		10,
	)

// The hat, hollow under the crown. The brim has sagged, and it is worn back where he has mended it.
export const MENDED = PI + PI / 8
export const brimAt = (phi) => 1 - 0.078 * swell(round(phi, MENDED), 0.3)
const sag = (r, phi) => (r / 0.32) ** 2 * (0.008 * sin(2 * phi + 0.4) + 0.005 * sin(3 * phi + 2))
function brim(p, phi) {
	const r = hypot(p.x, p.z)
	const edge = easeOver(r, 0.2, 0.12)
	const k = 1 + (brimAt(phi) - 1) * edge + 0.004 * edge * sin(23 * phi)
	p.x *= k
	p.z *= k
	p.y += sag(r, phi)
}
export const hatShape = () =>
	thrown(
		[
			[0.16, 0.004],
			[0.24, 0],
			[0.31, 0.002],
			[0.326, 0.012],
			[0.318, 0.026],
			[0.25, 0.046],
			[0.187, 0.067],
			[0.166, 0.085],
			[0.158, 0.118],
			[0.147, 0.142],
			[0.125, 0.154],
			[0.07, 0.15],
			[0, 0.144],
		],
		{ around: 72, count: 36, shape: brim, courses: 30 },
	)
export const liningShape = () =>
	thrown(
		[
			[0, 0.128],
			[0.1, 0.126],
			[0.138, 0.11],
			[0.15, 0.05],
			[0.164, 0.003],
		],
		{ around: 36, count: 10 },
	)
export const bandShape = () =>
	thrown(
		[
			[0.166, 0.072],
			[0.181, 0.076],
			[0.1815, 0.09],
			[0.174, 0.105],
			[0.158, 0.108],
		],
		{ around: 48, count: 10 },
	)

// Eased square at the ends, as it was sawn, and round where his hands have been.
export const poleShape = (profile) =>
	thrown(profile, {
		around: 20,
		count: 12,
		shape(p, phi) {
			const sawn = max(1 - easeOver(p.y, 0.2, 0.2), easeOver(p.y, 0.8, 0.25))
			const k = 1 + sawn * (0.92 / max(abs(cos(phi)), abs(sin(phi))) ** 0.8 - 1)
			const knot = 0.14 * swell(p.y - 1.32, 0.03) * max(0, cos(phi - 2.6))
			p.x *= k + knot
			p.z *= k + knot
			p.x += 0.005 * sin(p.y * 5) * sin((PI * p.y) / 1.9)
		},
	})

// A fist round a pole that runs up Y, the wrist at +Z. It is his right hand: knuckles out at +X.
export function fistShape() {
	const about = (phi, y, r) => [r * sin(phi), y, r * cos(phi)]
	const fingers = [0.053, 0.019, -0.015, -0.047].map((y, i) => {
		const r = 0.052
		const from = 0.95
		const long = [3.5, 3.75, 3.65, 3.3][i]
		return rolled(
			[0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => about(from + long * u, y + 0.004 * sin(PI * u), r)),
			(u) =>
				[0.0185, 0.0195, 0.0185, 0.0165][i] *
				ends(u, 0.1, 0.09) *
				(1 + 0.1 * (swell(u - 0.17, 0.07) + swell(u - 0.52, 0.06)) - 0.12 * u),
			18,
			10,
		)
	})
	const thumb = rolled(
		[
			[-0.012, 0.01, 0.078],
			[-0.052, 0.045, 0.05],
			[-0.062, 0.074, 0.005],
			[-0.034, 0.082, -0.046],
			[0.008, 0.08, -0.06],
		],
		(u) => 0.0215 * ends(u, 0.15, 0.13) * (1 - 0.18 * swell(u - 0.55, 0.14)),
		16,
		10,
	)
	const palm = new THREE.SphereGeometry(1, 18, 12)
		.scale(0.045, 0.068, 0.046)
		.rotateY(0.5)
		.translate(0.018, 0, 0.056)
	const wrist = rolled(
		[
			[0.01, 0, 0.05],
			[0.004, 0, 0.1],
			[0, 0, 0.15],
		],
		() => 0.037,
		8,
		14,
	)
	return together([...fingers, thumb, palm, wrist])
}

// An open left hand: fingers up Y from the wrist, palm towards -Z, thumb at +X.
export const KNUCKLE = 0.034
export function palmShape() {
	const palm = new THREE.SphereGeometry(1, 20, 14).scale(0.063, 0.062, 0.031)
	const { position } = palm.attributes
	// Hollow, with a heel and a pad under the thumb.
	for (let i = 0; i < position.count; i++) {
		const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
		if (z < 0) position.setZ(i, z + 0.017 * swell(hypot(x, y - 0.006), 0.036))
	}
	const thumb = rolled(
		[
			[0.02, -0.04, -0.006],
			[0.058, -0.014, -0.02],
			[0.085, 0.02, -0.034],
			[0.094, 0.058, -0.044],
		],
		(u) => 0.0225 * ends(u, 0.2, 0.15) * (1 - 0.2 * swell(u - 0.55, 0.15)),
		20,
		12,
	)
	const wrist = rolled(
		[
			[0, -0.03, 0],
			[0, -0.08, 0.002],
			[0, -0.13, 0.002],
		],
		() => 0.036,
		8,
		14,
	)
	return together([soft(palm), thumb, wrist])
}
// They hinge on the knuckles, which are at nought.
export const fingersShape = () =>
	together(
		[
			[0.043, 0.082, -0.16],
			[0.0145, 0.096, -0.05],
			[-0.0145, 0.09, 0.06],
			[-0.042, 0.068, 0.2],
		].map(([x, long, splay]) =>
			rolled(
				[
					[0, -0.012, 0.002],
					[0, long * 0.35, -0.002],
					[0, long * 0.7, -0.012],
					[0, long, -0.03],
				],
				(u) => 0.0178 * ends(u, 0.14, 0.16) * (1 + 0.09 * swell(u - 0.5, 0.09) - 0.14 * u),
				14,
				10,
			)
				.rotateZ(splay)
				.translate(x, 0, 0),
		),
	)
// The turned-back cuff, from the wrist at nought towards the elbow, which is down.
export const cuffShape = () =>
	thrown(
		[
			[0.08, -0.056],
			[0.094, -0.048],
			[0.1, -0.02],
			[0.099, 0.006],
			[0.088, 0.014],
			[0.077, 0.006],
			[0.06, -0.03],
			[0.035, -0.055],
		],
		{
			around: 32,
			count: 14,
			shape(p, phi) {
				p.y += 0.004 * sin(3 * phi) + 0.003 * sin(5 * phi + 1)
			},
		},
	)

// A sleeve that is bent afresh each time his hand moves: full at the shoulder, creased at the elbow.
const RINGS = 18
const AROUND = 16
export function sleeveShape() {
	const row = AROUND + 1
	const geometry = new THREE.BufferGeometry()
	for (const [name, width] of [
		['position', 3],
		['normal', 3],
		['uv', 2],
	])
		geometry.setAttribute(
			name,
			new THREE.BufferAttribute(new Float32Array((RINGS + 1) * row * width), width),
		)
	const { position, normal, uv } = geometry.attributes
	position.setUsage(THREE.DynamicDrawUsage)
	normal.setUsage(THREE.DynamicDrawUsage)
	const index = []
	for (let i = 0; i <= RINGS; i++)
		for (let k = 0; k <= AROUND; k++) {
			const a = i * row + k
			uv.setXY(a, k / AROUND, i / RINGS)
			if (i < RINGS && k < AROUND) index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
		}
	geometry.setIndex(index)
	geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 1.2)
	const thick = (u) =>
		0.072 + 0.012 * u - 0.03 * clamp(1 - u / 0.12) ** 2 + 0.0035 * swell(u - 0.5, 0.2) * sin(u * 38)
	const middle = new THREE.Vector3()
	const along = new THREE.Vector3()
	const wide = new THREE.Vector3()
	const high = new THREE.Vector3()
	const out = new THREE.Vector3()
	// From the shoulder to the wrist, by way of the elbow.
	function bend(from, by, to) {
		const long = max(0.1, from.distanceTo(to))
		for (let i = 0; i <= RINGS; i++) {
			const u = i / RINGS
			middle
				.copy(from)
				.multiplyScalar((1 - u) ** 2)
				.addScaledVector(by, 2 * u * (1 - u))
				.addScaledVector(to, u * u)
			along
				.subVectors(by, from)
				.multiplyScalar(1 - u)
				.addScaledVector(out.subVectors(to, by), u)
				.normalize()
			if (!i) wide.set(0, 0, 1)
			// Carried along from ring to ring, so that the cloth never twists.
			wide.addScaledVector(along, -wide.dot(along)).normalize()
			high.crossVectors(along, wide)
			const r = thick(u)
			const slope = (thick(u + 0.01) - thick(u - 0.01)) / (0.02 * long)
			for (let k = 0; k <= AROUND; k++) {
				const a = (k / AROUND) * TURN
				const v = i * row + k
				out.copy(wide).multiplyScalar(cos(a)).addScaledVector(high, sin(a))
				position.setXYZ(v, middle.x + r * out.x, middle.y + r * out.y, middle.z + r * out.z)
				out.addScaledVector(along, -slope).normalize()
				normal.setXYZ(v, out.x, out.y, out.z)
			}
		}
		position.needsUpdate = true
		normal.needsUpdate = true
	}
	return { geometry, bend }
}
