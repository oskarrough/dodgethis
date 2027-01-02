import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { figureParts } from './figure-parts.js'
import { POINTS } from './king.js'

// The king, after a child's drawing: a fat lumpy caterpillar, green, with ringed yellow
// spots, a crown, sly eyes, a slanted grin with the teeth hanging out, and a red zigzag fringe that carries
// him like a carpet. He is thrown, pinched and glazed in one piece: a single hide runs from his rump into his
// head, and his colours are painted under the glaze. This is only the figure; king-view.js poses it. It faces
// +z, its middle at the origin.

const { sin, cos, PI, min, max, sqrt, hypot } = Math
const turn = PI * 2
const sides = [-1, 1]
const smoothstep = THREE.MathUtils.smoothstep
// His lumps from the rump to the shoulders: z, height of the middle, radius.
const LUMPS = [
	[-1.02, -0.06, 0.4],
	[-0.55, 0.02, 0.5],
	[-0.02, -0.02, 0.47],
	[0.46, 0.05, 0.52],
]
const HEAD = 0.62
const NECK = new THREE.Vector3(0, 0.2, 0.92) // the middle of his head, at rest
const TEETH = 9

// --- Clay ---

// A smooth run through rows of numbers, from 0 to 1.
const through = (rows) => (v) => {
	const at = min(max(v, 0), 1) * (rows.length - 1)
	const i = min(rows.length - 2, Math.floor(at))
	const k = at - i
	const row = (n) => rows[min(rows.length - 1, max(0, n))]
	return rows[0].map((_, n) => {
		const [a, b, c, d] = [row(i - 1)[n], row(i)[n], row(i + 1)[n], row(i + 2)[n]]
		return b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)))
	})
}

// A skin over `at(u, v, p)`, which puts p where the clay is. It is lit by its true curve, so no seam shows,
// and looks away from `from`: its own middle, unless you say otherwise.
function skin(across, along, at, { from, uv = (u, v) => [u, v] } = {}) {
	const E = 1e-3
	const geometry = new THREE.PlaneGeometry(1, 1, across, along)
	const { position, normal, uv: print } = geometry.attributes
	const [p, a, b, c, d] = Array.from({ length: 5 }, () => new THREE.Vector3())
	for (let j = 0, n = 0; j <= along; j++)
		for (let i = 0; i <= across; i++, n++) {
			const u = i / across
			const v = j / along
			at(u, v, p)
			position.setXYZ(n, p.x, p.y, p.z)
			print.setXY(n, ...uv(u, v, p))
			const w = min(1 - E, max(E, v)) // a pole has no breadth of its own
			at(u - E, w, a)
			at(u + E, w, b)
			at(u, max(0, v - E), c)
			at(u, min(1, v + E), d)
			b.sub(a).cross(d.sub(c)).normalize()
			normal.setXYZ(n, b.x, b.y, b.z)
		}
	const middle = from ?? new THREE.Box3().setFromBufferAttribute(position).getCenter(c)
	let out = 0
	for (let n = 0; n < position.count; n++)
		out += p.fromBufferAttribute(position, n).sub(middle).dot(a.fromBufferAttribute(normal, n))
	// PlaneGeometry winds its faces against u × v.
	if (out < 0) for (let n = 0; n < normal.array.length; n++) normal.array[n] *= -1
	else {
		const index = geometry.index.array
		for (let n = 0; n < index.length; n += 3) [index[n], index[n + 1]] = [index[n + 1], index[n]]
	}
	return geometry
}
// Thrown on the wheel, about z: rows of [radius, z].
const thrown = (around, rows, more = 2, options) => {
	const wall = through(rows)
	return skin(
		around,
		(rows.length - 1) * more,
		(u, v, p) => {
			const [r, z] = wall(v)
			p.set(r * sin(u * turn), r * cos(u * turn), z)
		},
		options,
	)
}
// Rolled between the palms: `path(v)` gives [x, y, z, radius], and `out` is the way the coil faces.
function coil(around, along, path, out = new THREE.Vector3(0, 0, 1)) {
	const t = new THREE.Vector3()
	const b = new THREE.Vector3()
	return skin(around, along, (u, v, p) => {
		const [x, y, z, r] = path(v)
		const [x0, y0, z0] = path(max(0, v - 0.01))
		const [x1, y1, z1] = path(min(1, v + 0.01))
		b.copy(out)
			.cross(t.set(x1 - x0, y1 - y0, z1 - z0))
			.normalize()
		t.normalize().cross(b)
		p.set(x, y, z)
			.addScaledVector(b, r * cos(u * turn))
			.addScaledVector(t, r * sin(u * turn))
	})
}
// The teeth and the crown face a little towards the sky, so that they gleam in his own shade.
const gleaming = (geometry, up = 0.75) => {
	const { normal } = geometry.attributes
	const n = new THREE.Vector3()
	for (let i = 0; i < normal.count; i++) {
		n.fromBufferAttribute(normal, i)
		n.y += up
		normal.setXYZ(i, ...n.normalize())
	}
	return geometry
}
const merged = (parts) => {
	const whole = mergeGeometries(parts)
	for (const g of parts) g.dispose()
	return whole
}

// --- His hide ---

// How wide his body is at z: four lumps run together with a soft fold between, and a neck into the head.
function girth(z) {
	let sum = 0
	for (const [i, [at, , r]] of LUMPS.entries()) {
		// Pinched in between, and round at his rump.
		const off = (z - at) * (i || z > at ? 1.3 : 1)
		sum += max(0, r * r - off * off) ** 6
	}
	if (z > 0.46) sum += 0.36 ** 12
	return sum ** (1 / 12)
}
// Something each lump has, such as its height, shared out along him. `of(i)` is lump i's.
function shared(z, of) {
	let i = 0
	while (i < LUMPS.length - 2 && z > LUMPS[i + 1][0]) i++
	const k = smoothstep(z, LUMPS[i][0], LUMPS[i + 1][0])
	return of(i) * (1 - k) + of(i + 1) * k
}
const RINGS = 46
const AROUND = 36
// Each ring of the hide: where it is, how wide, and how far along the skin from his rump.
const rings = []
for (let j = 0; j <= RINGS; j++) {
	const v = j / RINGS
	// Close together over the rump, where he rounds off.
	const z = -1.42 + 2.38 * (v < 0.12 ? (v * v) / 0.24 : v - 0.06) * (1 / 0.94)
	const r = girth(z)
	const last = rings.at(-1)
	const s = last ? last.s + hypot(z - last.z, r - last.r) : 0
	rings.push({ z, r, s, y: shared(z, (i) => LUMPS[i][1]) })
}
const alongTo = (z) => {
	const j = max(
		1,
		rings.findIndex((ring) => ring.z >= z),
	)
	const [a, b] = [rings[j - 1], rings[j]]
	return a.s + ((b.s - a.s) * (z - a.z)) / (b.z - a.z)
}

const id = (role) => `${styleId(role)}.`
const list = (name, kind, rows) =>
	`const ${kind} ${name}[${rows.length}] = ${kind}[${rows.length}](${rows
		.map((row) => `${kind}(${[row].flat().map((n) => n.toFixed(4))})`)
		.join(',')});`
// The sun makes one small wet spot, which slides over him as he turns.
const SHINE = /* glsl */ `
bool wet() { return reflect(-uLightDir, normalize(vNormalV)).z > .988; }`
const GLAZE = {
	glsl: /* glsl */ `${SHINE}
float printId(vec2 uv) { return wet() ? ${id('cream')} : uStyleId; }`,
}

// Spots on each flank, one up on the back, and one beneath, for whoever he sits on:
// [angle from the top of his back, metres along him, size, his girth there].
const spots = LUMPS.flatMap(([z, , r], i) => {
	const odd = i % 2
	const size = [0.1, 0.14, 0.085, 0.13][i]
	return [
		[1.45 + 0.2 * odd, 0.12 - 0.3 * odd, size],
		[-1.5 + 0.2 * odd, 0.1 - 0.25 * odd, size],
		[odd ? 0.5 : 2.6, 0.95, size * 0.9],
		[odd ? 0.7 : -0.6, -1.15, size * 0.9],
	].map(([a, b, wide]) => {
		const at = z + r * cos(a) * cos(b)
		return [Math.atan2(sin(a) * cos(b), sin(b)), alongTo(at), wide, girth(at)]
	})
})
// U runs round him from the belly, V is metres along the skin.
const HIDE = {
	glsl: /* glsl */ `${SHINE}
${list('SPOTS', 'vec4', spots)}
${list(
	'LUMPS',
	'float',
	LUMPS.map(([z]) => alongTo(z)),
)}
float printId(vec2 uv) {
	if (wet()) return ${id('cream')};
	float a = (uv.x - .5) * ${turn};
	float near = 9.;
	for (int i = 0; i < ${spots.length}; i++) {
		vec4 s = SPOTS[i];
		float off = a - s.x;
		off -= ${turn} * floor(off / ${turn} + .5);
		vec2 q = vec2(off * s.w, uv.y - s.y);
		// Laid on with a loaded brush, so no two are quite round.
		float b = atan(q.y, q.x);
		near = min(near, length(q) / s.z + .05 * sin(2. * b + float(i)) + .025 * sin(5. * b + 2.3 * float(i)));
	}
	if (near < .74) return ${id('pufferStraw')};
	if (near < 1.) return ${id('ink')};
	// The dark of his back hangs over every lump like icing.
	float fold = 9.;
	for (int i = 0; i < ${LUMPS.length}; i++) fold = min(fold, abs(uv.y - LUMPS[i]));
	float hem = .36 + 4. * fold * fold + .03 * sin(23. * uv.y + 2. * sign(a)) + .012 * sin(61. * uv.y);
	return cos(a) > hem ? ${id('kingDeep')} : uStyleId;
}`,
}

// One hide, laid anew in every frame: its rings keep their shape and slide past one another, and the light on
// them leans as they do.
function hide() {
	const geometry = new THREE.PlaneGeometry(1, 1, AROUND, RINGS)
	const { position, normal, uv } = geometry.attributes
	for (const [j, { z, r, s }] of rings.entries()) {
		const before = rings[max(0, j - 1)]
		const after = rings[min(RINGS, j + 1)]
		const back = j ? (after.r - before.r) / (after.z - before.z) : 1e3
		for (let i = 0; i <= AROUND; i++) {
			const n = j * (AROUND + 1) + i
			const a = (i / AROUND - 0.5) * turn
			position.setXYZ(n, r * sin(a), r * cos(a), z)
			normal.setXYZ(n, sin(a) / hypot(1, back), cos(a) / hypot(1, back), -back / hypot(1, back))
			uv.setXY(n, i / AROUND, s)
		}
	}
	const still = { position: position.array.slice(), normal: normal.array.slice() }
	position.setUsage(THREE.DynamicDrawUsage)
	normal.setUsage(THREE.DynamicDrawUsage)
	geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.4)
	return {
		geometry,
		// `shift(z, to)` says how far the ring at z has gone, in to.x and to.y.
		lay(shift) {
			const was = { x: 0, y: 0 }
			const to = { x: 0, y: 0 }
			for (const [j, { z, y }] of rings.entries()) {
				shift(z - 0.02, was)
				shift(z + 0.02, to)
				const [leanX, leanY] = [(to.x - was.x) / 0.04, (to.y - was.y) / 0.04]
				shift(z, to)
				for (let i = 0; i <= AROUND; i++) {
					const n = 3 * (j * (AROUND + 1) + i)
					position.array[n] = still.position[n] + to.x
					position.array[n + 1] = still.position[n + 1] + y + to.y
					normal.array[n + 2] =
						still.normal[n + 2] - leanX * still.normal[n] - leanY * still.normal[n + 1]
				}
			}
			position.needsUpdate = normal.needsUpdate = true
		},
	}
}

// The tail is one pinched coil over its four joints, in hoops of light and dark.
const TAIL = {
	glsl: /* glsl */ `${SHINE}
float printId(vec2 uv) {
	if (wet()) return ${id('cream')};
	float hoop = sin(uv.y * ${(PI * 7).toFixed(4)} + .22 * sin(uv.x * ${turn} * 2.) + .1 * sin(uv.x * ${turn} * 5.));
	return hoop > .1 ? ${id('kingDeep')} : uStyleId;
}`,
}
function whip() {
	const [around, along] = [18, 26]
	const geometry = new THREE.PlaneGeometry(1, 1, around, along)
	const { position, normal } = geometry.attributes
	position.setUsage(THREE.DynamicDrawUsage)
	normal.setUsage(THREE.DynamicDrawUsage)
	geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, -1.3), 2)
	const thick = (v) =>
		(0.25 - 0.1 * v + 0.014 * cos(v * PI * 7)) * sqrt(1 - max(0, v - 0.84) ** 2 / 0.0257)
	const curve = new THREE.CatmullRomCurve3(Array.from({ length: 6 }, () => new THREE.Vector3()))
	const [p, t, x, y] = Array.from({ length: 4 }, () => new THREE.Vector3())
	return {
		geometry,
		lay(joints) {
			joints.forEach((joint, i) => curve.points[i].copy(joint))
			for (let j = 0; j <= along; j++) {
				const v = j / along
				const r = thick(v)
				const taper = (thick(min(1, v + 0.01)) - thick(max(0, v - 0.01))) / 0.026
				curve.getPoint(v, p)
				curve.getTangent(v, t)
				x.set(1, 0, 0).addScaledVector(t, -t.x).normalize()
				y.copy(t).cross(x)
				for (let i = 0; i <= around; i++) {
					const n = j * (around + 1) + i
					const c = cos((i / around) * turn)
					const s = sin((i / around) * turn)
					const [nx, ny, nz] = [x.x * c + y.x * s, x.y * c + y.y * s, x.z * c + y.z * s]
					position.setXYZ(n, p.x + r * nx, p.y + r * ny, p.z + r * nz)
					normal.setXYZ(n, nx - taper * t.x, ny - taper * t.y, nz - taper * t.z)
				}
			}
			position.needsUpdate = normal.needsUpdate = true
		},
	}
}

// --- His head ---

// Pressed out from within: [which way, how far, how wide].
const PRESSED = [
	...sides.flatMap((side) => [
		[side * 0.8, -0.34, 0.52, 0.055, 0.36], // jowls
		[side * 0.42, 0.52, 0.72, 0.045, 0.27], // the brow over each eye
	]),
	[0.05, -0.33, 0.94, 0.035, 0.5], // muzzle
	[0, 0.5, 0.86, -0.04, 0.13], // the furrow in his brow
	[0, -0.9, 0.35, 0.03, 0.4], // chin
].map(([x, y, z, out, wide]) => ({ to: new THREE.Vector3(x, y, z).normalize(), out, wide }))
function skull() {
	return skin(52, 36, (u, v, p) => {
		const a = (u - 0.5) * turn
		p.set(sin(a) * sin(v * PI), -cos(v * PI), cos(a) * sin(v * PI))
		let r = 1
		for (const { to, out, wide } of PRESSED)
			r += out * Math.exp(-p.distanceToSquared(to) / wide ** 2)
		p.multiplyScalar(HEAD * r)
	})
}
const FACE = {
	glsl: /* glsl */ `${SHINE}
float printId(vec2 uv) {
	if (wet()) return ${id('cream')};
	float a = (uv.x - .5) * ${turn}, t = uv.y * ${PI};
	vec3 p = vec3(sin(a) * sin(t), -cos(t), cos(a) * sin(t));
	// Under the crown the skin has never seen the sun.
	float bald = length(p.xz - vec2(0., .03));
	if (p.y > 0. && bald > .43 && bald < .5) return uStyleId;
	float peak = .2 * exp(-a * a / .03);
	float hem = .47 - peak + .03 * sin(7. * a + 1.) + .012 * sin(19. * a);
	if (p.y > hem) return ${id('kingDeep')};
	// Freckles on his jowls.
	vec2 q = vec2(abs(a) - 1.02, p.y + .1);
	float f = min(length(q) / .042, min(length(q - vec2(.13, .05)) / .03, length(q - vec2(.1, -.09)) / .034));
	return f < 1. ? ${id('kingDeep')} : uStyleId;
}`,
}

// The eye is a dome as wide as 1, flattened where it is hung. U and V are seen from the front.
const EYE = () => ({
	uniforms: { uLook: { value: new THREE.Vector2() }, uPupil: { value: 0.38 }, uShut: { value: 0 } },
	glsl: /* glsl */ `
uniform vec2 uLook;
uniform float uPupil;
uniform float uShut; // what shows under a closed lid is the lower one
float printId(vec2 uv) {
	if (uShut > .5) return ${id('kingGreen')};
	if (length(uv) > .93) return ${id('ink')};
	vec2 q = uv - uLook;
	if (length(q - uPupil * vec2(-.36, .4)) < uPupil * .27) return uStyleId;
	return length(q) < uPupil ? ${id('ink')} : uStyleId;
}`,
})
const EYEBALL = 0.184
const DEEP = 0.125
// A heavy lid with a rolled edge, which slides round the eye on a hinge through its two corners.
const hood = through([
	[1, 0.16],
	[1.02, 0.01],
	[1.1, -0.05],
	[1.17, 0.05],
	[1.17, 0.25],
	[1.13, 0.7],
	[1.12, 1.3],
	[1.1, 2],
])
const LASH = {
	glsl: /* glsl */ `${SHINE}
float printId(vec2 uv) {
	if (uv.y > .1 && uv.y < .46) return ${id('ink')};
	return wet() ? ${id('cream')} : uStyleId;
}`,
}
const eyelid = () =>
	skin(
		18,
		14,
		(u, v, p) => {
			const [r, a] = hood(v)
			const b = PI * u
			p.set(r * cos(b), r * sin(b) * sin(a), r * sin(b) * cos(a))
		},
		{ from: new THREE.Vector3() },
	)

// The grin, across from one corner to the other. It lies on the round of his muzzle, so that it still fits
// when it is turned over into a frown.
const gum = (x, y, out) => sqrt(0.64 ** 2 - x * x - y * y) - 0.609 + out
const upper = (t) => 0.06 * (1 - t) ** 2 - 0.06 * t * (1 - t) + 0.1 * t * t
const lower = (t) => 0.06 + 0.04 * t - 0.235 * sin(PI * t) ** 0.8
const wide = (t) => -0.32 + 0.66 * t
function lips() {
	const lip = (edge, thick, out) =>
		coil(9, 22, (v) => {
			const [x, y] = [wide(v), edge(v)]
			return [x, y, gum(x, y, out), thick * sqrt(sin(PI * min(0.995, max(0.005, v)))) + 0.004]
		})
	return merged([lip(upper, 0.036, 0.012), lip(lower, 0.027, 0.006)])
}
const maw = () =>
	skin(
		20,
		5,
		(u, v, p) => {
			const [x, y] = [wide(u), upper(min(1, max(0, u))) * (1 - v) + lower(min(1, max(0, u))) * v]
			p.set(x, y, gum(x, y, 0.014))
		},
		{ from: new THREE.Vector3(0, 0, -2) },
	)
// A tooth hangs from y at x. It is fat at the root, hollow-backed, and its point turns in.
const tooth = (x, y, half, long, out) =>
	skin(10, 7, (u, v, p) => {
		const thick = sqrt(1 - v ** 1.6)
		const down = y - long * v
		p.set(
			x + half * thick * cos(u * turn) + 0.012 * v * v,
			down,
			out(x, down) + 0.034 * thick * sin(u * turn) + 0.012 * sin(PI * v),
		)
	})
const teeth = () =>
	merged(
		Array.from({ length: 5 }, (_, i) => {
			const x = -0.222 + i * 0.116
			const y = upper((x + 0.32) / 0.66)
			const long = y + 0.145 + 0.035 * (i % 2)
			return tooth(x, y, [0.045, 0.056, 0.062, 0.055, 0.046][i], long, (a, b) => gum(a, b, 0.026))
		}),
	)

// --- His crown ---

const RIM = 0.3
// U is the way round the wall of it: past halfway you are inside, where the glaze runs thin.
const GILT = {
	glsl: /* glsl */ `${SHINE}
float printId(vec2 uv) {
	if (uv.x > .5) return ${id('pufferAmber')};
	return wet() ? ${id('cream')} : uStyleId;
}`,
}
const band = () =>
	thrown(
		36,
		[
			[0.272, -0.028],
			[0.3, -0.046],
			[0.322, -0.024],
			[0.302, 0.006],
			[0.3, 0.055],
			[0.312, 0.11],
			[0.336, 0.14],
			[0.322, 0.165],
			[0.3, 0.15],
			[0.284, 0.1],
			[0.272, 0.05],
			[0.27, 0],
			[0.272, -0.028],
		],
		1,
		{ uv: (_u, v) => [v < 0.62 ? 0.25 : 0.75, 0] },
	).rotateX(-PI / 2)
// A leaf of clay bent round the rim at `a`, leaning out, and standing on its own foot at the rim.
const leaf = (a, half, tall, thick = 0.032) =>
	skin(
		14,
		10,
		(u, v, p) => {
			const k = max(0, 1 - v)
			const b = (half * (0.72 * k ** 1.25 + 0.28 * k ** 0.5) * cos(u * turn)) / RIM
			const r = RIM + 0.018 + 0.07 * v * v + thick * (0.45 * k + 0.55 * k ** 0.5) * sin(u * turn)
			const y = -0.05 + (tall + 0.05) * v
			p.set(r * sin(a + b) - RIM * sin(a), y, r * cos(a + b) - RIM * cos(a))
		},
		{ uv: (u) => [u < 0.5 ? 0.25 : 0.75, 0] },
	)
// What is left in the rim when one has snapped off: bare clay, and a ragged edge.
const stump = (a) =>
	skin(16, 5, (u, v, p) => {
		const k = v < 0.6 ? 1 : max(0, (1 - v) / 0.4) ** 0.5
		const c = cos(u * turn)
		const b = (0.105 * c * (0.9 + 0.1 * k)) / RIM
		const r = RIM + 0.024 + 0.024 * k * sin(u * turn)
		const y = 0.08 + min(1, v / 0.6) * (0.1 + 0.03 * sin(5 * c + a))
		p.set(r * sin(a + b), y, r * cos(a + b))
	})

// --- His fringe ---

const frond = through([
	[0.06, 0.035, 0],
	[0.135, 0.062, 0.012],
	[0.158, 0.058, 0.02],
	[0.138, 0.044, 0.02],
	[0.1, 0.032, 0.022],
	[0.055, 0.021, 0.045],
	[0.001, 0.001, 0.1],
])
const RED = {
	glsl: /* glsl */ `${SHINE}
float printId(vec2 uv) {
	if (wet()) return ${id('cream')};
	float rib = abs(fract(uv.x * 2.) - .5);
	return rib < .05 * (1.1 - uv.y) && uv.y > .12 && uv.y < .86 ? ${id('momoGum')} : uStyleId;
}`,
}
const petal = () =>
	skin(10, 9, (u, v, p) => {
		const [half, thick, flick] = frond(v)
		p.set(flick + thick * sin(u * turn), -v, half * cos(u * turn))
	})

export function kingFigure(jewel) {
	const { own, part, dispose } = figureParts()
	const group = (parent, x = 0, y = 0, z = 0) => {
		const g = new THREE.Group()
		g.position.set(x, y, z)
		parent.add(g)
		return g
	}
	const glazed = (role, print = GLAZE) => own(makeStyleMaterial(role, { print }))
	const lay = (geometry, coat, parent) => {
		const mesh = new THREE.Mesh(own(geometry), coat)
		parent.add(mesh)
		return mesh
	}

	const root = new THREE.Group()
	root.name = 'king'
	root.rotation.order = 'YXZ'
	const body = group(root)
	body.rotation.order = 'YXZ'

	const coat = hide()
	lay(coat.geometry, glazed('kingGreen', HIDE), body)

	// The tail curls up behind him, and beckons.
	const tail = whip()
	lay(tail.geometry, glazed('kingGreen', TAIL), body)
	const joints = Array.from({ length: 6 }, () => new THREE.Vector3())
	const bend = new THREE.Matrix4()
	const link = new THREE.Matrix4()
	const lean = new THREE.Euler()

	const head = group(body, ...NECK)
	lay(skull(), glazed('kingGreen', FACE), head)

	const skinGlaze = glazed('kingGreen')
	const deepGlaze = glazed('kingDeep')
	const stare = EYE()
	const eyeGlaze = own(makeStyleMaterial('cream', { print: stare, flat: true }))
	const dome = skin(
		24,
		9,
		(u, v, p) => p.set(sin(u * turn) * sin(v * 1.65), cos(u * turn) * sin(v * 1.65), cos(v * 1.65)),
		{ from: new THREE.Vector3(0, 0, -1), uv: (_u, _v, p) => [p.x, p.y] },
	)
	const bag = thrown(
		26,
		[
			[0.17, 0.01],
			[0.184, 0.04],
			[0.207, 0.048],
			[0.23, 0.026],
			[0.262, -0.05],
		],
		1,
		{ from: new THREE.Vector3(0, 0, -1) },
	)
	const lidClay = eyelid()
	const lidGlaze = glazed('kingDeep', LASH)
	const lids = sides.map((side) => {
		const eye = group(head, side * 0.235, 0.14, 0.565)
		eye.rotation.set(-0.2, side * 0.36, 0)
		lay(bag, skinGlaze, eye)
		const ball = group(eye, 0, 0, -0.005)
		ball.rotation.z = side * 0.28
		ball.scale.set(EYEBALL, EYEBALL, DEEP)
		lay(dome, eyeGlaze, ball).rotation.z = -side * 0.28
		return lay(lidClay, lidGlaze, ball)
	})

	const mouth = group(head, 0.03, -0.2, 0.575)
	mouth.rotation.set(0.335, 0.05, 0)
	const grin = group(mouth)
	part(maw(), 'ink', grin, 0, 0, 0, true)
	lay(lips(), deepGlaze, grin)
	const ivory = glazed('cream')
	lay(gleaming(teeth()), ivory, grin)
	const gasp = group(mouth, 0, -0.04, 0.01)
	const rows = [
		[0.13, 0.03],
		[0.155, 0.062],
		[0.19, 0.056],
		[0.212, 0.01],
		[0.222, -0.05],
	]
	const gape = lay(thrown(24, rows, 1, { from: new THREE.Vector3(0, 0, -1) }), deepGlaze, gasp)
	gape.scale.set(0.85, 1.15, 1)
	part(new THREE.CircleGeometry(0.16, 24), 'ink', gasp, 0, 0, 0.032, true).scale.set(0.85, 1.15, 1)
	const tongue = lay(new THREE.SphereGeometry(1, 16, 8), glazed('ammoFletch'), gasp)
	tongue.position.set(0, -0.095, 0.03)
	tongue.scale.set(0.085, 0.07, 0.035)
	lay(
		gleaming(merged(sides.map((side) => tooth(side * 0.062, 0.145, 0.04, 0.105, () => 0.05)))),
		ivory,
		gasp,
	)

	// The crown. Its three tall points are what a child counts.
	const seat = group(head, 0, 0.6, 0.02)
	const crown = group(seat)
	const gilt = glazed('pufferHoney', GILT)
	const enamel = glazed('ammoFletch')
	const third = (i) => (i / POINTS) * turn + 0.5
	const between = Array.from({ length: POINTS }, (_, i) => third(i) + PI / POINTS)
	lay(
		gleaming(
			merged([
				band(),
				...between.map((a) =>
					leaf(a, 0.1, 0.17, 0.026).translate(RIM * sin(a), 0.13, RIM * cos(a)),
				),
			]),
		),
		gilt,
		crown,
	)
	lay(
		merged(
			between.flatMap((a) =>
				[a, a + PI / POINTS].map((b) =>
					new THREE.SphereGeometry(1, 12, 8)
						.scale(0.036, 0.03, 0.024)
						.translate(0, 0.058, 0.3)
						.rotateY(b),
				),
			),
		),
		enamel,
		crown,
	)
	const bead = new THREE.SphereGeometry(0.065, 16, 12)
	const points = Array.from({ length: POINTS }, (_, i) => {
		const a = third(i)
		const point = group(crown, RIM * sin(a), 0.13, RIM * cos(a))
		lay(gleaming(leaf(a, 0.145, 0.4)), gilt, point)
		lay(bead, enamel, point).position.set(0.085 * sin(a), 0.42, 0.085 * cos(a))
		const broken = part(stump(a), 'ammoShaft', crown)
		return { point, broken, home: point.position.clone(), a }
	})
	jewel.scale.setScalar(1.9)
	jewel.position.y = 0.5
	crown.add(jewel)

	// The fringe hangs from both flanks, petal by petal, drawn in one instanced call.
	const fringeMesh = own(
		new THREE.InstancedMesh(own(petal()), glazed('ammoFletch', RED), sides.length * TEETH),
	)
	fringeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
	fringeMesh.frustumCulled = false
	body.add(fringeMesh)
	const fringeDummy = new THREE.Object3D()
	const fringe = sides.flatMap((side) =>
		Array.from({ length: TEETH }, (_, i) => {
			const z = -1.12 + (i * 1.95) / (TEETH - 1)
			const x = side * (0.36 + 0.06 * sin(i * 1.9))
			const length = 0.4 + 0.13 * (i % 2) + 0.06 * sin(i * 4)
			return { side, i, x, z, length }
		}),
	)
	const shifted = { x: 0, y: 0 }

	return {
		root,
		// Every number at rest is a calm, sly king hovering in place.
		draw({
			t = 0,
			pitch = 0, // of the whole body: over 0 the head dips
			roll = 0, // PI is on his back
			sway = 0, // the rump swinging from side to side
			squash = 0,
			nod = 0,
			turn = 0, // of the head
			crane = 0, // the head lifted off to one side, to look back over his shoulder
			lids: lidded = 0.35, // 0 wide open, 1 shut
			gape: agape = false,
			beckon = 0,
			kick = 0, // the fringe thrashing
			splay = 1, // the fringe spread to fly, 0 hanging
			crowned = [0, 0, 0], // the crown off its seat, in his own metres
			tilt = 0, // and how it leans
			left = POINTS,
			snapped = Infinity, // seconds since the last point broke off
			bare = false,
			frown = false,
			jewelled = false,
		}) {
			body.rotation.set(pitch, 0, roll)
			body.scale.set(1 + 0.22 * squash, 1 - 0.3 * squash, 1 + 0.08 * squash)
			// His rump swings the widest, each lump bobs a beat after the one before, and his neck goes where his
			// head goes.
			const shift = (z, to) => {
				const rear = min(1, max(0, (LUMPS[3][0] + 0.45 - z) / 1.93))
				const follow = smoothstep(z, 0.3, NECK.z)
				const bob = shared(z, (i) => 0.05 * sin(t * 5 - i * 1.1)) * (1 - follow)
				to.x = sway * 0.32 * rear * rear - 0.75 * crane * follow
				to.y = bob + 0.5 * crane * follow
			}
			coat.lay(shift)
			head.rotation.set(nod, turn, 0)
			head.position.set(-0.75 * crane, NECK.y + 0.5 * crane, NECK.z)
			// Joint by joint from the rump. The coil starts inside him and ends a little beyond the last.
			bend.makeTranslation(sway * 0.36, 0.12, -1.28)
			joints[0].set(sway * 0.33, 0.02, -1.08)
			for (let i = 0; i < 4; i++) {
				joints[i + 1].setFromMatrixPosition(bend)
				lean.set(
					(i ? 0.42 : -0.75) + beckon * (0.12 + 0.13 * i) * (1 + sin(t * 6 - i * 0.5)),
					0,
					-0.3 * sway,
				)
				bend.multiply(link.makeRotationFromEuler(lean))
				bend.multiply(link.makeTranslation(0, i < 3 ? 0.32 - 0.02 * i : 0.17, 0))
			}
			joints[5].setFromMatrixPosition(bend)
			tail.lay(joints)
			// How high the edge of his lids stands on the eye: flung back at 0, and right down when shut.
			const shut = lidded > 0.9
			const edge = shut ? -0.42 : Math.asin((0.13 - 0.2 * lidded) / 0.19)
			for (const lid of lids) lid.rotation.x = -edge - 0.5 * (1 - smoothstep(lidded, 0, 0.1))
			stare.uniforms.uLook.value.set(0, -0.16 - 0.16 * lidded)
			stare.uniforms.uShut.value = Number(shut)
			eyeGlaze.uniforms.uFlat.value = Number(!shut)
			stare.uniforms.uPupil.value = agape ? 0.23 : 0.38
			grin.visible = !agape
			grin.rotation.z = frown ? PI - 0.1 : 0.2
			gasp.visible = agape
			crown.visible = !bare
			crown.position.set(...crowned)
			crown.rotation.set(0.05, 0, -0.16 + tilt)
			points.forEach(({ point, broken, home, a }, i) => {
				const off = i - left
				point.position.copy(home)
				point.rotation.set(0, 0, 0)
				broken.visible = off >= 0
				point.visible = off < 0 || (off === 0 && snapped < 0.9)
				if (off < 0 || !point.visible) return
				// Off it spins, over your head.
				point.position.x += sin(a) * snapped * 2.6
				point.position.y += 4.4 * snapped - 6 * snapped * snapped
				point.position.z += cos(a) * snapped * 2.6
				point.rotation.set(snapped * 15, 0, snapped * 9)
			})
			jewel.visible = jewelled
			for (let idx = 0; idx < fringe.length; idx++) {
				const { side, i, x, z, length } = fringe[idx]
				const wave = sin(t * 7 - i * 0.95)
				const thrash = sin(t * 21 + i * 2.4 + side)
				const rz =
					side * (0.95 * splay + 0.42 * wave * splay * (1 - kick) + kick * (0.5 + 0.7 * thrash))
				const rx = kick * 0.4 * cos(t * 19 + i * 1.7)
				shift(z, shifted)
				fringeDummy.position.set(x + shifted.x, -0.22 + shifted.y, z)
				fringeDummy.rotation.set(rx, 0, rz)
				if (side < 0) fringeDummy.rotateY(PI)
				fringeDummy.scale.set(1, length, 1)
				fringeDummy.translateY(0.05)
				fringeDummy.updateMatrix()
				fringeMesh.setMatrixAt(idx, fringeDummy.matrix)
			}
			fringeMesh.instanceMatrix.needsUpdate = true
		},
		dispose,
	}
}
