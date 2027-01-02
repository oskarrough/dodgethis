import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { styleId } from '../../../core/stylepass.js'
import T from '../tune.js'
import { skin, through } from './skin.js'

// What Gabán is made of (gaban-figure.js moves him): a coat of heavy locks laid over each other like tiles,
// open in front on a bare belly with a rolled edge, six sleeves that bend without a joint, and paws and
// feet with real toes. He faces +z. A ball meets `T.profiles.gaban` and none of this.

const { sin, cos, PI, max, abs, sqrt, exp, hypot } = Math
const { lerp, mapLinear, smoothstep } = THREE.MathUtils
const sides = [1, -1]
const v = (x, y, z) => new THREE.Vector3(x, y, z)
const swell = (x, wide) => exp(-((x / wide) ** 2))

export const LEGS = 0.2 // the coat ends here; under it are his legs
const turned = new THREE.SplineCurve(
	[[0.01, LEGS], ...T.profiles.gaban.filter(([, y]) => y > LEGS)].map(
		([r, y]) => new THREE.Vector2(r, y),
	),
)
export const outline = turned.getPoints(42)
for (const p of outline) p.x = max(0.001, p.x)
export function radiusAt(y) {
	const at = outline.findIndex((p) => p.y >= y)
	const i = at < 0 ? outline.length - 1 : max(1, at)
	return mapLinear(y, outline[i - 1].y, outline[i].y, outline[i - 1].x, outline[i].x)
}

// Every piece wears one print. The whole part of `uv.x` says what it is made of, and the rest of `uv` is
// where on it you are.
const HIDE = 0
const DEEP = 1
const BARE = 2
const PAW = 3
const LOCK = 4
const EAR = 5
const MUZZLE = 6
const NOSE = 7
const BAND = 8
const id = (role) => `${styleId(role)}.`
export const PELT = {
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float part = floor(uv.x);
	vec2 p = vec2((uv.x - part - .02) / .96, uv.y);
	if (part == ${DEEP}.) return ${id('gabanDeep')};
	if (part == ${BARE}.) {
		// His navel.
		vec2 q = vec2((p.x - .5) * 1.7, p.y - .36);
		q.y += 9. * q.x * q.x;
		return abs(q.y) < .014 && abs(q.x) < .05 ? ${id('gabanDeep')} : ${id('gabanBelly')};
	}
	if (part == ${PAW}.) return ${id('gabanPaw')};
	if (part == ${LOCK}.) {
		// Two strokes of a comb down each lock.
		float comb = abs(abs(p.x - .5) - .1);
		return p.y > .3 && p.y < .82 && comb < .022 * sin((p.y - .3) * 6.) ? ${id('gabanDeep')} : ${id('gabanHide')};
	}
	if (part == ${EAR}.) return p.y > .56 ? ${id('gabanPaw')} : ${id('gabanHide')};
	if (part == ${MUZZLE}.) {
		// The cleft under his nose, and a mouth that gives nothing away.
		vec2 q = vec2(abs(p.x - .5), p.y - .5);
		float mouth = -.16 + .09 * sin(min(q.x, .25) * 12.6) - 1.5 * max(0., q.x - .12) * max(0., q.x - .12);
		if (q.x < .011 && q.y > -.16 && q.y < .2) return ${id('ink')};
		return abs(q.y - mouth) < .024 && q.x < .27 ? ${id('ink')} : ${id('gabanBelly')};
	}
	if (part == ${NOSE}.) return reflect(-uLightDir, normalize(vNormalV)).z > .93 ? ${id('cream')} : ${id('ink')};
	if (part == ${BAND}.) return ${id('gabanBand')};
	return ${id('gabanHide')};
}`,
}
function of(part, geometry) {
	const { uv } = geometry.attributes
	for (let i = 0; i < uv.count; i++) uv.setX(i, part + 0.02 + 0.96 * uv.getX(i))
	return geometry
}
// The print goes by where a point is, across and up, in a window `w` by `h` round `x`, `y`.
function flatOn(geometry, x, y, w, h) {
	const { position, uv } = geometry.attributes
	for (let i = 0; i < uv.count; i++)
		uv.setXY(
			i,
			THREE.MathUtils.clamp((position.getX(i) - x) / w + 0.5, 0, 1),
			(position.getY(i) - y) / h + 0.5,
		)
	return geometry
}
const merged = (parts) => {
	const whole = mergeGeometries(parts)
	for (const g of parts) g.dispose()
	return whole
}

// A grid of `rows` by `columns` whose first and last column may meet.
function sheet(rows, columns, at, closed) {
	const points = []
	const uv = []
	const index = []
	const wide = columns + 1
	for (let i = 0; i <= rows; i++)
		for (let k = 0; k <= columns; k++) {
			points.push(...at(i / rows, k / columns))
			uv.push(k / columns, i / rows)
			const a = i * wide + k
			if (i < rows && k < columns) index.push(a, a + 1, a + wide, a + 1, a + wide + 1, a + wide)
		}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	geometry.setIndex(index)
	geometry.computeVertexNormals()
	if (closed) {
		// One normal down the seam, or ink would run along it.
		const { normal } = geometry.attributes
		const a = v()
		const b = v()
		for (let i = 0; i <= rows; i++) {
			a.fromBufferAttribute(normal, i * wide)
			b.fromBufferAttribute(normal, i * wide + columns)
			a.add(b).normalize()
			for (const k of [0, columns]) normal.setXYZ(i * wide + k, a.x, a.y, a.z)
		}
	}
	return geometry
}
// Turned on the wheel from [how wide, how high], bottom first, then pushed about by `shape(point, phi)`.
function thrown(profile, rows, around, shape) {
	const line = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(
		rows,
	)
	return sheet(
		rows,
		around,
		(i, k) => {
			const { x: r, y } = line[Math.round(i * rows)]
			const phi = k * 2 * PI
			const p = v(sin(phi) * max(0.0005, r), y, cos(phi) * max(0.0005, r))
			shape?.(p, phi)
			return p.toArray()
		},
		true,
	)
}

// A heavy lock from a buried root to its tip, `wide` across and `thick` through. `face` is the side it shows.
const fullness = new THREE.SplineCurve(
	[
		[0, 0.6],
		[0.14, 0.9],
		[0.36, 1],
		[0.64, 0.86],
		[0.87, 0.5],
		[1, 0.02],
	].map(([x, y]) => new THREE.Vector2(x, y)),
)
function lock(part, root, bend, tip, wide, thick, face = v(0, 0, 1), rings = 7, around = 6) {
	const path = new THREE.QuadraticBezierCurve3(root, bend, tip)
	const across = v()
	const out = v()
	return of(
		part,
		sheet(
			rings,
			around,
			(i, k) => {
				const full = max(0.02, fullness.getPoint(i).y)
				const along = path.getTangent(i)
				across.crossVectors(along, face).normalize()
				out.crossVectors(across, along)
				const a = k * 2 * PI
				// A ridge down the middle of it, as a knife would leave.
				const ridge = 1 + 0.22 * swell(Math.atan2(sin(a - PI), cos(a - PI)), 0.5)
				return path
					.getPoint(i)
					.addScaledVector(across, full * wide * sin(a))
					.addScaledVector(out, -full * thick * ridge * cos(a))
					.toArray()
			},
			true,
		),
	)
}

// A tier of his coat: locks round his back and sides, from `y` down to a hem that stands `out` from the
// hide. `from` is the angle at which it stops short of his front.
function tier(part, y, drop, out, from, count, shift = 0) {
	return Array.from({ length: count + (shift ? 1 : 0) }, (_, i) => {
		const a = from + ((i + 0.5 - shift) * (2 * PI - 2 * from)) / count
		// It thins out towards the front, and there it lies flat.
		const side = smoothstep(PI - abs(a - PI), from - 0.1, from + 0.6)
		const long = drop * (0.95 + 0.2 * sin(i * 2.7 + y * 9))
		const lean = 0.09 + 0.1 * sin(i * 1.9 + y * 5) // combed to one side, more or less
		const at = (turn, h, r) => v(sin(a + turn) * r, h, cos(a + turn) * r)
		const low = y - long
		const middle = y - long * 0.55
		const wide = ((0.72 * (2 * PI - 2 * from)) / count) * radiusAt(middle)
		return lock(
			part,
			at(0, y + 0.05, radiusAt(y + 0.05) - 0.04),
			at(0, middle, radiusAt(middle) + 0.07 + 0.3 * out * side),
			at(lean, low, radiusAt(max(0.24, low)) + 0.02 + out * side),
			wide,
			0.085,
			v(sin(a), 0, cos(a)),
		)
	})
}

// A bare patch on his front. `edge(u)` gives [angle, bottom, top] for u from -1 to 1, and it swells by
// `proud` in the middle.
const bellyEdge = (u) => {
	const round = sqrt(max(0, 1 - u ** 4))
	return [0.78 * u, 0.84 - 0.5 * round, 0.84 + 0.52 * round]
}
function belly() {
	const patch = sheet(18, 36, (j, i) => {
		// Columns crowd at the two ends, where the edge turns fastest.
		const u = sin((i - 0.5) * PI)
		const [angle, bottom, top] = bellyEdge(u)
		const w = 2 * j - 1
		const y = lerp(bottom, top, j)
		const dent = 0.035 * swell(angle, 0.07) * swell(y - 0.7, 0.05)
		const r = radiusAt(y) + 0.015 + 0.07 * sqrt(max(0, (1 - u * u) * (1 - w * w))) - dent
		return [sin(angle) * r, y, cos(angle) * r]
	})
	// The coat is turned back round it, in a roll.
	const rim = new THREE.CatmullRomCurve3(
		Array.from({ length: 48 }, (_, i) => {
			const a = (i / 48) * 2 * PI
			const u = Math.sign(sin(a)) * sqrt(abs(sin(a)))
			const [angle, bottom, top] = bellyEdge(u)
			const y = cos(a) > 0 ? top : bottom
			const r = radiusAt(y) + 0.01
			return v(sin(angle) * r, y, cos(angle) * r)
		}),
		true,
	)
	return [of(BARE, patch), of(DEEP, new THREE.TubeGeometry(rim, 72, 0.032, 6, true))]
}

function head() {
	const parts = []
	const muzzle = new THREE.SphereGeometry(1, 32, 22)
	const { position } = muzzle.attributes
	for (let i = 0; i < position.count; i++) {
		const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
		// Two full lips, parted under the nose, over a small chin.
		const lip = swell(abs(x) - 0.42, 0.34) * swell(y + 0.1, 0.55)
		const cleft = swell(x, 0.1) * swell(y + 0.25, 0.4)
		position.setXYZ(
			i,
			0.37 * x * (1 - 0.12 * y),
			1.755 + 0.155 * y - 0.014 * lip,
			0.53 + z * (0.235 + 0.035 * lip - 0.02 * cleft),
		)
	}
	muzzle.computeVertexNormals()
	parts.push(of(MUZZLE, flatOn(muzzle, 0, 1.755, 0.74, 0.34)))

	// Broad on top and narrow below, with a nostril let into each side.
	const nose = new THREE.SphereGeometry(1, 28, 20)
	const n = nose.attributes.position
	for (let i = 0; i < n.count; i++) {
		const [x, y, z] = [n.getX(i), n.getY(i), n.getZ(i)]
		const px = 0.135 * x * (1 + 0.3 * y)
		const hole = swell(abs(px) - 0.062, 0.026) * swell(y + 0.3, 0.3) * max(0, z)
		n.setXYZ(i, px * (1 + 0.1 * hole), 1.865 + 0.078 * y, 0.725 + z * 0.085 - 0.05 * hole)
	}
	nose.computeVertexNormals()
	parts.push(of(NOSE, nose))

	for (const s of sides) {
		// A cup with a thick lip. The left one has been through something.
		const ear = thrown(
			[
				[0, -0.1],
				[0.11, -0.085],
				[0.178, -0.02],
				[0.205, 0.045],
				[0.192, 0.078],
				[0.16, 0.06],
				[0.115, 0.005],
				[0, -0.022],
			],
			22,
			28,
			(p, phi) => {
				const nick = s > 0 ? 0.3 * swell(Math.atan2(sin(phi - 2.5), cos(phi - 2.5)), 0.2) : 0
				const k = 1 - nick * smoothstep(hypot(p.x, p.z), 0.1, 0.19)
				p.x *= k
				p.z *= k * 1.1
			},
		)
			.rotateX(PI / 2)
			.rotateY(s * 0.3)
			.rotateZ(-s * 0.35)
			.translate(s * 0.56, 2.2, -0.01)
		parts.push(of(EAR, ear))
		// Hair at the root of it.
		parts.push(
			lock(
				HIDE,
				v(s * 0.42, 2.14, 0.16),
				v(s * 0.5, 2.18, 0.2),
				v(s * 0.58, 2.27, 0.13),
				0.055,
				0.05,
			),
		)
		// A dark undercoat beneath each cheek ruff.
		parts.push(
			lock(
				DEEP,
				v(s * 0.47, 2, 0.24),
				v(s * 0.61, 1.8, 0.33),
				v(s * 0.78, 1.66, 0.35),
				0.132,
				0.12,
				undefined,
				12,
				10,
			),
			lock(
				LOCK,
				v(s * 0.44, 2.08, 0.19),
				v(s * 0.66, 1.97, 0.27),
				v(s * 0.88, 1.87 + s * 0.025, 0.22),
				0.105,
				0.1,
				undefined,
				12,
				10,
			),
			lock(
				LOCK,
				v(s * 0.42, 2.02, 0.28),
				v(s * 0.57, 1.88, 0.42),
				v(s * 0.76, 1.74, 0.38),
				0.088,
				0.085,
				undefined,
				12,
				10,
			),
			lock(
				LOCK,
				v(s * 0.41, 1.97, 0.3),
				v(s * 0.5, 1.8, 0.52),
				v(s * 0.6, 1.58, 0.62),
				0.1,
				0.085,
				undefined,
				12,
				10,
			),
		)
	}
	// Three short locks on the crown, all combed one way but one.
	parts.push(
		lock(
			DEEP,
			v(-0.2, 2.3, 0.12),
			v(0.02, 2.45, 0.32),
			v(0.28, 2.3, 0.37),
			0.07,
			0.07,
			v(0, 0.6, 0.8),
		),
		lock(
			LOCK,
			v(-0.1, 2.33, 0.16),
			v(-0.22, 2.43, 0.3),
			v(-0.38, 2.25, 0.32),
			0.062,
			0.07,
			v(0, 0.6, 0.8),
		),
		lock(
			LOCK,
			v(-0.05, 2.34, 0.02),
			v(0.1, 2.5, 0.12),
			v(0.25, 2.43, 0.25),
			0.07,
			0.06,
			v(0, 0.8, 0.6),
		),
	)
	return parts
}

// His coat, his front and his head, in one piece.
export function bodyShape() {
	return merged([
		of(
			HIDE,
			sheet(
				outline.length - 1,
				56,
				(i, k) => {
					const { x: r, y } = outline[Math.round(i * (outline.length - 1))]
					const a = k * 2 * PI
					// A ridge of brow to keep the sun out of his eyes.
					const brow = 0.035 * swell(y - 2.215, 0.04) * swell(a > PI ? a - 2 * PI : a, 0.75)
					return [sin(a) * (r + brow), y, cos(a) * (r + brow)]
				},
				true,
			),
		),
		...[
			[2.16, 0.55, 0.13, 1.5, 4],
			[1.8, 0.66, 0.15, 0.95, 6],
			[1.38, 0.72, 0.17, 1.05, 7],
			[0.9, 0.68, 0.17, 1.0, 8],
		].flatMap((row) => tier(LOCK, ...row)),
		// The lining shows under the last of them.
		...tier(DEEP, 0.85, 0.72, 0.15, 1.0, 8, 0.5),
		...belly(),
		...head(),
	])
}

// A leg of his coat and the foot that comes out of it, measured from his hip, which is 0.2 off the floor.
export function legShape(side) {
	const leg = thrown(
		[
			[0, 0.2],
			[0.3, 0.19],
			[0.37, 0.08],
			[0.375, -0.04],
			[0.34, -0.12],
			[0.26, -0.13],
			[0, -0.12],
		].reverse(),
		16,
		24,
	)
	const fringe = Array.from({ length: 11 }, (_, i) => {
		const a = ((i + 0.5) / 11) * 2 * PI
		const at = (r, y) => v(sin(a) * r, y, cos(a) * r)
		return lock(
			i % 2 ? LOCK : HIDE,
			at(0.31, 0.12),
			at(0.43, 0.02),
			at(0.41, -0.13 - 0.025 * (i % 3)),
			0.12,
			0.06,
			at(1, 0),
			7,
		)
	})
	const foot = skin(
		through(
			[
				{ z: -0.2, y: -0.1, w: 0.06, up: 0.05, down: 0.05 },
				{ z: -0.14, y: -0.09, w: 0.19, up: 0.12, down: 0.1 },
				{ z: 0.05, y: -0.08, w: 0.23, up: 0.16, down: 0.11 },
				{ z: 0.28, y: -0.09, w: 0.275, up: 0.15, down: 0.1 },
				{ z: 0.46, y: -0.1, w: 0.27, up: 0.105, down: 0.09 },
				{ z: 0.56, y: -0.11, w: 0.2, up: 0.06, down: 0.05 },
			],
			16,
		),
		20,
	)
	// Four toes, the inner one the largest, each with a blunt nail. Under them he has pads, for when he sits.
	const toes = [-0.2, -0.065, 0.07, 0.195].flatMap((x, i) => {
		const big = [1.18, 1, 0.94, 0.84][i]
		const reach = [0.56, 0.58, 0.55, 0.49][i]
		const put = (g, y, z) => g.scale(big, big, big).translate(x * side, y, z)
		return [
			of(PAW, put(new THREE.SphereGeometry(0.083, 12, 8).scale(0.94, 0.9, 1.25), -0.115, reach)),
			of(
				DEEP,
				put(
					new THREE.SphereGeometry(0.045, 8, 6).scale(0.9, 0.62, 1.1).rotateX(0.5),
					-0.075,
					reach + 0.085 * big,
				),
			),
			of(DEEP, put(new THREE.SphereGeometry(0.05, 8, 5).scale(1, 0.45, 1.1), -0.178, reach)),
		]
	})
	const pad = of(
		DEEP,
		new THREE.SphereGeometry(0.17, 18, 10).scale(1.15, 0.22, 0.85).translate(0, -0.165, 0.3),
	)
	return merged([of(HIDE, leg), ...fringe, of(PAW, foot), ...toes, pad])
}

// A paw: from the wrist at 0 up along +y, its palm to +z, its thumb towards his middle.
export function handShape(side, banded) {
	const palm = skin(
		through(
			[
				{ z: -0.1, y: 0, w: 0.15, up: 0.13 },
				{ z: 0, y: 0, w: 0.18, up: 0.14 },
				{ z: 0.1, y: 0, w: 0.225, up: 0.145 },
				{ z: 0.2, y: 0, w: 0.235, up: 0.135 },
				{ z: 0.28, y: 0.01, w: 0.19, up: 0.1 },
				{ z: 0.32, y: 0.02, w: 0.08, up: 0.05 },
			],
			13,
		),
		18,
	)
	// Each is laid out along +z and curls down, which is where his palm is once the paw is stood up.
	const digit = (long, fat, curl) => [
		of(
			PAW,
			skin(
				through(
					[
						{ z: -0.07, y: 0, w: fat * 0.8, up: fat * 0.8 },
						{ z: 0, y: 0, w: fat, up: fat },
						{ z: long * 0.45, y: -curl * 0.25, w: fat * 0.93, up: fat * 0.93, tip: 0.2 },
						{ z: long * 0.8, y: -curl * 0.65, w: fat, up: fat * 0.95, tip: 0.35 },
						{ z: long * 0.97, y: -curl * 0.95, w: fat * 0.66, up: fat * 0.6, tip: 0.45 },
						{ z: long * 1.02, y: -curl, w: fat * 0.05, up: fat * 0.05, tip: 0.5 },
					],
					10,
				),
				10,
			),
		),
		of(
			DEEP,
			new THREE.SphereGeometry(fat * 0.55, 8, 5)
				.scale(0.95, 0.5, 1.15)
				.rotateX(0.45)
				.translate(0, fat * 0.72 - curl * 0.72, long * 0.86),
		),
	]
	const fingers = [-0.145, 0, 0.14].flatMap((x, i) =>
		digit([0.24, 0.27, 0.22][i], 0.082, 0.06).map((g) => g.rotateY(x * 1.5).translate(x, 0, 0.215)),
	)
	const thumb = digit(0.2, 0.078, 0.02).map((g) => g.rotateY(-0.75).translate(-0.16, -0.05, 0.08))
	const paw = merged([of(PAW, palm), ...fingers, ...thumb])
	// +z becomes +y, and what was below becomes the palm.
	paw.rotateX(-PI / 2)
	if (side < 0) mirror(paw)
	if (!banded) return paw
	// A strip of red wool, wound once and knotted at the back of his wrist.
	const wool = thrown(
		[
			[0.2, -0.2],
			[0.285, -0.19],
			[0.308, -0.14],
			[0.298, -0.095],
			[0.308, -0.05],
			[0.285, 0],
			[0.2, 0.01],
		],
		14,
		28,
		(p) => (p.z *= 0.96),
	)
	const ends = [-1, 1].map((s) =>
		lock(
			BAND,
			v(0, -0.08, -0.27),
			v(s * 0.1, -0.06, -0.36),
			v(s * 0.15, -0.2, -0.34),
			0.05,
			0.022,
			v(0, 0, -1),
		),
	)
	const knot = new THREE.SphereGeometry(0.06, 12, 10).scale(1, 0.9, 0.7).translate(0, -0.08, -0.29)
	return merged([paw, of(BAND, wool), ...ends, of(BAND, knot)])
}
function mirror(geometry) {
	geometry.scale(-1, 1, 1)
	const { index, normal } = geometry
	for (let i = 0; i < index.count; i += 3) {
		const a = index.getX(i)
		index.setX(i, index.getX(i + 1))
		index.setX(i + 1, a)
	}
	return normal
}

// A sleeve laid out straight: `long` from the shoulder at 0 up along +y to the wrist, the point of its elbow
// `upper` along and towards +z. `bentSleeves` bends it.
function sleeve(upper, long, banded) {
	const fore = long - upper
	const arm = thrown(
		[
			[0, -0.3],
			[0.17, -0.26],
			[0.29, -0.12],
			[0.315, 0.02],
			[0.285, upper * 0.42],
			[0.238, upper * 0.8],
			[0.245, upper],
			[0.262, upper + fore * 0.3],
			[0.235, upper + fore * 0.68],
			[0.232, long - 0.1],
			[0.22, long],
			[0.1, long + 0.01],
		],
		24,
		14,
	)
	// Hair off the back of it, longest at the elbow.
	const hair = [
		[LOCK, upper * 0.7, 0.2, 0.1],
		[DEEP, upper * 0.9, -0.15, 0.13],
		[LOCK, upper + fore * 0.16, 0.05, 0.12],
	].map(([part, y, a, out]) => {
		const at = (r, h) => v(sin(a) * r, h, cos(a) * r)
		return lock(
			part,
			at(0.14, y - 0.16),
			at(0.31, y),
			at(0.24 + out, y + 0.22),
			0.19,
			0.085,
			at(1, 0),
		)
	})
	// The end of the sleeve is turned back in a roll, like the edge round his belly. On the
	// lowest pair a red band goes over it.
	const cuff = thrown(
		[
			[0.2, long - 0.11],
			[0.27, long - 0.1],
			[0.3, long - 0.045],
			[0.285, long + 0.015],
			[0.2, long + 0.03],
		],
		10,
		18,
	)
	return merged([of(HIDE, arm), ...hair, of(banded ? BAND : DEEP, cuff)])
}

// All six sleeves in one geometry. `straight` is what they are when nothing bends them, and each of `arms`
// owns the corners from `first` to `last`.
export function sleeveShapes(pairs) {
	const spans = []
	let first = 0
	const list = pairs.flatMap(({ upper, fore }, p) =>
		sides.map(() => {
			const geometry = sleeve(upper, upper + fore, p === 2)
			const last = first + geometry.attributes.position.count
			spans.push({ first, last, long: upper + fore })
			first = last
			return geometry
		}),
	)
	return { straight: merged(list), spans }
}
