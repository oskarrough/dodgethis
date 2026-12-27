import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { bump, clamp, ease } from './motion.js'

// Momo's body and the doorway he fills. He is an old dogfish with loose hide, a ridge of worn horn
// down his back and a long soft nose. Only his front half is out of doors; the rest is in the dark.
// He is built facing +Z with the wall at his back, from the floor up, in metres.
//
// `pose` takes: `lift` (his head, from the floor to its full height), `gape` (his jaw), `turn` (his head, in
// radians), `lids` (one for each eye, 0 open and 1 shut), `ears` (back), `flick` (one ear), `breath` and `curl`
// (his tongue).

const { cos, sin, PI } = Math
const SIDES = 16
const HEAD = 1.5 // the skull is drawn at two thirds of a metre, and he is bigger than that
const HINGE = new THREE.Vector3(0, -0.055, 0.03)

// One skin over a row of cross-sections, each { x, y, z, w, up, down, tip }: half as wide as `w`, reaching `up`
// and `down` from its middle, and tipped back by `tip`. U runs round from the belly, V from tail to nose.
function skin(sections, sides = SIDES) {
	const position = []
	const uv = []
	const index = []
	sections.forEach(({ x = 0, y, z, w, up, down = up, tip = 0 }, i) => {
		for (let k = 0; k <= sides; k++) {
			const a = (k / sides) * PI * 2
			const high = -cos(a) * (cos(a) > 0 ? down : up)
			position.push(x - sin(a) * w, y + high * cos(tip), z - high * sin(tip))
			uv.push(k / sides, i / (sections.length - 1))
		}
	})
	const row = sides + 1
	for (let i = 0; i < sections.length - 1; i++)
		for (let k = 0; k < sides; k++) {
			const a = i * row + k
			index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
		}
	// A flat end at the tail and another at the nose.
	for (const [at, turned] of [
		[0, false],
		[sections.length - 1, true],
	]) {
		const { x = 0, y, z } = sections[at]
		const middle = position.length / 3
		position.push(x, y, z)
		uv.push(0.5, at ? 1 : 0)
		for (let k = 0; k < sides; k++) {
			const a = at * row + k
			index.push(middle, ...(turned ? [a + 1, a] : [a, a + 1]))
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	geometry.setIndex(index)
	return smooth(geometry, sections.length, sides)
}

// The two edges that meet under the belly share one normal, or a seam of ink would run along it.
function smooth(geometry, rows, sides = SIDES) {
	geometry.computeVertexNormals()
	const { normal } = geometry.attributes
	for (let i = 0; i < rows; i++) {
		const a = i * (sides + 1)
		const b = a + sides
		const n = [0, 1, 2].map((c) => normal.getComponent(a, c) + normal.getComponent(b, c))
		const long = Math.hypot(...n) || 1
		for (const at of [a, b]) normal.setXYZ(at, n[0] / long, n[1] / long, n[2] / long)
	}
	normal.needsUpdate = true
	return geometry
}

// Smooth curves through a few measured sections.
function through(sections, count) {
	const keys = ['x', 'y', 'z', 'w', 'up', 'down', 'tip']
	const at = (i) => sections[clamp(i, 0, sections.length - 1)]
	const value = (s, key) => s[key] ?? (key === 'down' ? s.up : 0)
	return Array.from({ length: count }, (_, n) => {
		const u = (n / (count - 1)) * (sections.length - 1)
		const i = Math.min(sections.length - 2, Math.floor(u))
		const k = u - i
		return Object.fromEntries(
			keys.map((key) => {
				const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((j) => value(at(j), key))
				return [
					key,
					b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a))),
				]
			}),
		)
	})
}

// Stagger the spots around each section. The pale flank runs higher under his chin.
const hide = /* glsl */ `
uniform vec4 uCut; // folds, from, to, edge of the pale belly
uniform vec2 uGrid;
uniform float uSnore;
const float fin = ${styleId('momoFin')}.;
const float ivory = ${styleId('momoSpot')}.;
const float belly = ${styleId('momoBelly')}.;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float mottle(vec2 p) {
	vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
	return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float printId(vec2 uv) {
	float spine = abs(uv.x - .5);
	float edge = mottle(uv * vec2(8., 6.)) - .5 + .26 * (mottle(uv * vec2(23., 17.)) - .5);
	float rim = spine + .055 * edge;
	#ifdef FACE
		// Three crescents behind each eye part with his breath.
		for (int k = 0; k < 3; k++) {
			float g = float(k);
			float h = (spine - .204) / (.058 - .006 * g);
			float slit = uv.y - (.227 + .041 * g + .021 * h * h);
			float wide = (1. - h * h) * (.009 + .009 * uSnore);
			if (abs(slit) < wide) return slit < -.006 ? ${styleId('momoGum')}. : fin;
		}
		if (uv.y > .86 + .06 * edge && rim < uCut.w) return fin;
	#endif
	#ifdef PAW
		if (uv.y > .85 + .12 * edge) return belly;
	#endif
	if (rim > uCut.w) return belly;
	vec2 grid = uv * uGrid;
	grid.x += .5 * mod(floor(grid.y), 2.);
	vec2 i = floor(grid);
	vec2 p = fract(grid) - .5 + .51 * (vec2(hash(i), hash(i + 33.)) - .5);
	if (length(p) < .105 + .126 * hash(i + 9.) && hash(i + 43.) > .17) return ivory;
	if (uv.y > uCut.y && uv.y < uCut.z) {
		float fold = fract(uv.y * uCut.x + .55 * mottle(uv * vec2(9., 5.)) + 1.1 * spine);
		if (fold < .09 && mottle(uv * vec2(15., 31.) + 7.) > .39) return fin;
	}
	return rim < .036 ? fin : ${styleId('momoBack')}.;
}`

export function momoFigure(scene, at) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat = false, side = THREE.FrontSide) =>
		(materials[role + flat + side] ??= own(makeStyleMaterial(role, { flat, side })))
	const coat = (around, along, folds, from, to, belly, detail = '') =>
		own(
			makeStyleMaterial('momoBack', {
				print: {
					glsl: detail ? `#define ${detail}\n${hide}` : hide,
					uniforms: {
						uGrid: { value: new THREE.Vector2(around, along) },
						uCut: { value: new THREE.Vector4(folds, from, to, belly) },
						uSnore: { value: 0 },
					},
				},
			}),
		)
	const part = (geometry, paint, parent, x = 0, y = 0, z = 0) => {
		const mesh = new THREE.Mesh(own(geometry), typeof paint === 'string' ? material(paint) : paint)
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	const merge = (parts) => {
		const whole = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
		for (const g of parts) g.dispose()
		return whole
	}
	const block = (w, h, d, x, y, z, turn = 0) =>
		new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z)

	const root = new THREE.Group()
	root.name = 'momo'
	root.position.set(at.x, at.y, at.z)
	root.rotation.y = at.face
	scene.add(root)

	// The doorway: old blocks, none quite the size of the next, under a beam that has begun to sag.
	part(new THREE.PlaneGeometry(1.64, 1.72), material('hole', true), root, 0, 0.86, 0.012)
	part(
		merge(
			[-1, 1].flatMap((side) =>
				[0.46, 0.38, 0.44, 0.42].map((h, i, all) => {
					const low = all.slice(0, i).reduce((a, b) => a + b, 0)
					const w = 0.27 + 0.05 * ((i + (side > 0 ? 1 : 0)) % 2)
					return block(w, h - 0.018, 0.4 - 0.025 * (i % 2), side * (0.81 + w / 2), low + h / 2, 0.2)
				}),
			),
		),
		'terracotta',
		root,
	)
	part(
		merge([
			block(2.36, 0.2, 0.46, 0, 1.79, 0.23, 0.012),
			block(0.09, 0.09, 0.09, -0.92, 1.8, 0.48),
			block(0.09, 0.09, 0.09, 0.92, 1.82, 0.48),
		]),
		'driftwood',
		root,
	)
	part(block(1.62, 0.035, 0.5, 0, 0.018, 0.25), 'terracotta', root)
	// The straw he has trodden out over the sill.
	const straw = Array.from({ length: 46 }, (_, i) => {
		const r = (n) => {
			const s = sin(i * 91.7 + n * 47.3) * 4375.5
			return s - Math.floor(s)
		}
		const x = (r(1) - 0.5) * 1.7
		return new THREE.BoxGeometry(0.012, 0.01, 0.16 + 0.16 * r(2))
			.rotateX((r(3) - 0.5) * 0.2)
			.rotateY(r(4) * PI)
			.translate(x, 0.03 + 0.03 * r(5), 0.36 + 0.75 * r(6) * (1 - 0.3 * Math.abs(x)))
	})
	part(merge(straw), 'pufferHoney', root)
	part(new THREE.CircleGeometry(1, 28), material('courtShade', true), root, 0, 0.006, 0.7)
		.rotateX(-PI / 2)
		.scale.set(0.74, 1.15, 1)

	// The barrel of his ribs, the dip behind the withers, the withers, and the deep chest.
	const body = new THREE.Group()
	root.add(body)
	const barrel = coat(25, 9, 17, 0.18, 0.97, 0.255)
	const blades = coat(8, 5, 9, 0.3, 0.8, 0.255)
	part(
		skin(
			through(
				[
					{ z: -0.05, y: 0.5, w: 0.62, up: 0.46, down: 0.48 },
					{ z: 0.2, y: 0.49, w: 0.63, up: 0.43, down: 0.47 },
					{ z: 0.44, y: 0.48, w: 0.57, up: 0.42, down: 0.45 },
					{ z: 0.68, y: 0.49, w: 0.5, up: 0.48, down: 0.42 },
					{ z: 0.86, y: 0.45, w: 0.36, up: 0.33, down: 0.32 },
					{ z: 0.97, y: 0.41, w: 0.2, up: 0.17, down: 0.2 },
				],
				22,
			),
			24,
		),
		barrel,
		body,
	)
	// The horn on his back, in overlapping plates, chipped and worn flat.
	part(
		merge(
			[0.02, 0.17, 0.31, 0.45, 0.58, 0.7, 0.81].map((z, i) => {
				const high = [0.95, 0.93, 0.905, 0.9, 0.935, 0.95, 0.86][i]
				const plate = new THREE.CylinderGeometry(0.05, 0.12 - 0.006 * i, 0.07, 6, 1)
				return plate
					.scale(1, 1, 0.95)
					.rotateX(-0.32)
					.rotateY(0.2 * sin(i * 5))
					.translate(0.012 * sin(i * 9), high, z)
			}),
		).toNonIndexed(),
		'momoBelly',
		body,
	)
	for (const side of [-1, 1]) {
		// The shoulder blade under the hide, the upper arm folded against his ribs, then a forearm along the floor.
		const blade = part(
			skin(
				through(
					[
						{ z: 0.62, y: 0.76, w: 0.03, up: 0.05 },
						{ z: 0.66, y: 0.64, w: 0.1, up: 0.15 },
						{ z: 0.72, y: 0.46, w: 0.14, up: 0.19 },
						{ z: 0.7, y: 0.3, w: 0.13, up: 0.17 },
						{ z: 0.6, y: 0.17, w: 0.09, up: 0.1 },
					].map((s) => ({ ...s, tip: 1.2 })),
					11,
				),
				12,
			),
			blades,
			body,
			side * 0.43,
		)
		blade.rotation.z = side * 0.13
		part(
			skin(
				through(
					[
						{ x: side * 0.52, y: 0.14, z: 0.5, w: 0.07, up: 0.08 },
						{ x: side * 0.52, y: 0.15, z: 0.64, w: 0.115, up: 0.12 },
						{ x: side * 0.49, y: 0.12, z: 0.94, w: 0.085, up: 0.09 },
						{ x: side * 0.46, y: 0.12, z: 1.16, w: 0.095, up: 0.1 }, // the wrist
						{ x: side * 0.45, y: 0.08, z: 1.29, w: 0.08, up: 0.075 },
						{ x: side * 0.45, y: 0.07, z: 1.41, w: 0.125, up: 0.075 },
						{ x: side * 0.45, y: 0.05, z: 1.5, w: 0.1, up: 0.04 },
					],
					19,
				),
				12,
			),
			coat(7, 10, 15, 0.45, 0.8, 0.32, 'PAW'),
			root,
		)
		part(
			merge(
				[-1, 0, 1].map((toe) =>
					new THREE.CylinderGeometry(0.018, 0.042, 0.075, 6)
						.scale(1, 1, 0.7)
						.rotateX(PI / 2 - 0.25)
						.translate(side * 0.45 + toe * 0.078, 0.045, 1.52 - 0.025 * Math.abs(toe)),
				),
			),
			'ink',
			root,
		)
		// A bald callus where he kneels.
		part(
			new THREE.SphereGeometry(0.055, 8, 5),
			'enamelDusk',
			root,
			side * 0.46,
			0.18,
			1.14,
		).scale.set(1.1, 0.7, 1.2)
	}

	// The neck is drawn afresh as his head comes up, thick at the withers, with a dewlap under it.
	const LINKS = 13
	const link = Array.from({ length: LINKS }, () => ({ y: 0, z: 0, w: 0.1, up: 0.1, down: 0.1 }))
	const neck = part(skin(link), coat(14, 6, 15, 0.05, 0.98, 0.17), root)
	neck.frustumCulled = false

	const head = new THREE.Group()
	head.rotation.order = 'YXZ'
	head.scale.setScalar(HEAD)
	root.add(head)
	const face = coat(11, 8, 24, 0.5, 0.79, 0.235, 'FACE')
	part(
		skin(
			through(
				[
					{ z: -0.13, y: 0.0, w: 0.09, up: 0.08, down: 0.06 },
					{ z: -0.04, y: 0.01, w: 0.15, up: 0.125, down: 0.07 },
					{ z: 0.08, y: 0.015, w: 0.165, up: 0.15, down: 0.055 }, // brow
					{ z: 0.18, y: 0.0, w: 0.13, up: 0.12, down: 0.042 },
					{ z: 0.31, y: -0.01, w: 0.09, up: 0.085, down: 0.035 }, // the narrow bridge
					{ z: 0.42, y: -0.012, w: 0.1, up: 0.1, down: 0.035 }, // and the soft nose over the end of it
					{ z: 0.5, y: -0.03, w: 0.1, up: 0.085, down: 0.045, tip: -0.35 },
					{ z: 0.55, y: -0.06, w: 0.06, up: 0.045, down: 0.035, tip: -0.6 },
				],
				27,
			),
			18,
		),
		face,
		head,
	)
	for (const side of [-1, 1]) {
		const nostril = part(new THREE.SphereGeometry(0.022, 8, 6), material('hole', true), head)
		nostril.position.set(side * 0.05, -0.005, 0.532)
		nostril.scale.set(0.55, 1.15, 0.6)
		nostril.rotation.z = side * 0.5
	}
	// Soft gums. Of his old grinders only a pair at the top and one below remain.
	const oval = (w, h, d, x, y, z) =>
		new THREE.SphereGeometry(1, 16, 10).scale(w, h, d).translate(x, y, z)
	part(oval(0.087, 0.027, 0.207, 0, -0.045, 0.255), 'momoGum', head)
	part(oval(0.071, 0.032, 0.183, 0, -0.049, 0.244), 'momoPalate', head)
	part(
		merge([-1, 1].map((side) => oval(0.019, 0.026, 0.022, side * 0.052, -0.062, 0.305))),
		'momoSpot',
		head,
	)

	const jaw = new THREE.Group()
	jaw.position.copy(HINGE)
	head.add(jaw)
	part(
		skin(
			through(
				[
					{ z: -0.03, y: -0.01, w: 0.11, up: 0.04, down: 0.06 },
					{ z: 0.07, y: -0.025, w: 0.115, up: 0.022, down: 0.075 },
					{ z: 0.2, y: -0.025, w: 0.085, up: 0.014, down: 0.05 },
					{ z: 0.33, y: -0.022, w: 0.07, up: 0.014, down: 0.042 },
					{ z: 0.42, y: -0.018, w: 0.066, up: 0.014, down: 0.04 },
					{ z: 0.465, y: -0.02, w: 0.035, up: 0.008, down: 0.02 },
				],
				18,
			),
			14,
		),
		'momoBelly',
		jaw,
	)
	part(oval(0.077, 0.021, 0.22, 0, -0.009, 0.217), 'momoGum', jaw)
	part(oval(0.018, 0.021, 0.021, -0.021, 0.001, 0.395), 'momoSpot', jaw)

	// One soft tongue. Roll the last half up in an arc without a hinge across the middle.
	const tongue = part(
		skin(
			through(
				[
					{ z: 0, y: 0, w: 0.045, up: 0.017 },
					{ z: 0.08, y: 0, w: 0.068, up: 0.027 },
					{ z: 0.19, y: 0, w: 0.066, up: 0.025 },
					{ z: 0.27, y: 0, w: 0.069, up: 0.024 },
					{ z: 0.31, y: 0, w: 0.054, up: 0.019 },
					{ z: 0.33, y: 0, w: 0.012, up: 0.006 },
				],
				26,
			),
		),
		'momoTongue',
		jaw,
		0,
		0.013,
		0.047,
	)
	tongue.frustumCulled = false
	let lastCurl = 0
	const flatTongue = tongue.geometry.attributes.position.clone()
	function rollTongue(curl) {
		if (curl === lastCurl) return
		lastCurl = curl
		const { position } = tongue.geometry.attributes
		const radius = 0.17 / Math.max(0.001, 1.74 * curl)
		for (let i = 0; i < position.count; i++) {
			const z = flatTongue.getZ(i)
			if (z <= 0.16) continue
			const a = (z - 0.16) / radius
			const r = radius - flatTongue.getY(i)
			position.setY(i, radius - r * cos(a))
			position.setZ(i, 0.16 + r * sin(a))
		}
		position.needsUpdate = true
		smooth(tongue.geometry, 26)
	}

	// The skin of each cheek, which stretches between the lips as the jaw drops and folds in as it shuts.
	const cheekUp = [
		[0.118, -0.035, 0.0],
		[0.122, -0.04, 0.08],
		[0.104, -0.04, 0.16],
		[0.085, -0.042, 0.215],
	]
	const cheekLow = [
		[0.106, 0.0, 0.0],
		[0.108, -0.005, 0.08],
		[0.094, -0.012, 0.14],
		[0.082, -0.014, 0.19],
	]
	const cheeks = [-1, 1].map((side) => {
		const geometry = new THREE.BufferGeometry()
		const rows = 10
		// The last column of either cheek meets its fellow at the back of the mouth.
		const across = cheekUp.length + 1
		geometry.setAttribute(
			'position',
			new THREE.BufferAttribute(new Float32Array(rows * across * 3), 3),
		)
		const index = []
		for (let r = 0; r < rows - 1; r++)
			for (let k = 0; k < across - 1; k++) {
				const a = r * across + k
				index.push(a, a + across, a + 1, a + 1, a + across, a + across + 1)
			}
		geometry.setIndex(index)
		const mesh = part(geometry, material('momoPalate', false, THREE.DoubleSide), head)
		mesh.frustumCulled = false
		return { side, geometry, rows, across }
	})
	const low = new THREE.Vector3()
	function stretch(open) {
		for (const { side, geometry, rows, across } of cheeks) {
			const { position } = geometry.attributes
			for (let k = 0; k < across - 1; k++) {
				low
					.set(...cheekLow[k])
					.applyAxisAngle(xAxis, open)
					.add(HINGE)
				for (let r = 0; r < rows; r++) {
					const u = r / (rows - 1)
					// Taut at the corner and hollow at the lip.
					const hollow = 0.013 * sin(PI * u) * (0.3 + k / (across - 1))
					const back = 0.078 * sin(PI * u) * (k / (across - 2)) * Math.min(1, open * 2)
					position.setXYZ(
						r * across + k,
						side * (cheekUp[k][0] + (low.x - cheekUp[k][0]) * u - hollow),
						cheekUp[k][1] + (low.y - cheekUp[k][1]) * u,
						cheekUp[k][2] + (low.z - cheekUp[k][2]) * u - back,
					)
				}
			}
			for (let r = 0; r < rows; r++) {
				const i = r * across + across - 1
				position.setXYZ(i, 0, position.getY(i - 1), position.getZ(i - 1) - 0.055)
			}
			position.needsUpdate = true
			geometry.computeVertexNormals()
		}
	}
	const xAxis = new THREE.Vector3(1, 0, 0)

	// Small amber eyes set well round the sides, each under a fold of brow and over a bag.
	const eyes = [-1, 1].map((side) => {
		const eye = new THREE.Group()
		eye.position.set(side * 0.132, 0.062, 0.125)
		eye.rotation.set(-0.06, side * 0.82, 0, 'YXZ')
		head.add(eye)
		part(new THREE.SphereGeometry(0.031, 14, 10), 'ink', eye)
		const iris = part(
			new THREE.CircleGeometry(0.0205, 16),
			material('ammo', true),
			eye,
			0,
			0,
			0.0305,
		)
		part(new THREE.PlaneGeometry(0.026, 0.007), material('ink', true), iris, 0, 0, 0.001)
		part(new THREE.CircleGeometry(0.0045, 8), material('cream', true), iris, 0.008, 0.009, 0.002)
		const shell = (r, reach) => new THREE.SphereGeometry(r, 14, 7, 0, PI * 2, 0, reach)
		const lid = part(shell(0.0365, PI / 2), 'driftwood', eye)
		const bag = part(shell(0.036, PI / 2), 'driftwood', eye)
		bag.rotation.x = PI - 0.5
		const brow = part(
			skin(
				through(
					[
						{ x: -0.055, y: -0.008, z: 0, w: 0.008, up: 0.008 },
						{ x: -0.02, y: 0.006, z: 0.012, w: 0.016, up: 0.014 },
						{ x: 0.03, y: 0.004, z: 0.012, w: 0.015, up: 0.013 },
						{ x: 0.06, y: -0.014, z: 0, w: 0.007, up: 0.007 },
					].map((s) => ({ ...s, z: s.z + s.x * 0.01 })),
					9,
				),
				8,
			),
			'driftwood',
			eye,
			0,
			0.034,
			0.012,
		)
		return { side, iris, lid, brow }
	})

	// Long lop ears. Something once took a piece out of the left one.
	const ears = [-1, 1].map((side) => {
		const ear = new THREE.Group()
		ear.position.set(side * 0.125, 0.075, -0.05)
		ear.rotation.order = 'ZYX'
		head.add(ear)
		const outline = new THREE.Shape()
		outline.moveTo(-0.028, 0)
		outline.bezierCurveTo(-0.075, -0.08, -0.07, -0.2, -0.012, -0.27)
		if (side > 0) outline.lineTo(0.008, -0.225)
		outline.lineTo(0.02, -0.255)
		outline.bezierCurveTo(0.07, -0.18, 0.062, -0.07, 0.03, 0)
		const flap = new THREE.ExtrudeGeometry(outline, {
			depth: 0.01,
			bevelEnabled: false,
			curveSegments: 8,
		})
		const inner = new THREE.ShapeGeometry(outline, 8).scale(0.7, 0.82, 1)
		for (const g of [flap, inner]) {
			// It curls like a leaf.
			const p = g.attributes.position
			for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 5.5 * p.getX(i) ** 2)
			g.computeVertexNormals()
		}
		const leaf = new THREE.Group()

		ear.add(leaf)
		part(flap, 'momoFin', leaf)
		part(inner, material('momoBack', false, THREE.DoubleSide), leaf, 0, -0.012, 0.0125)
		return { side, ear, leaf }
	})

	const A = new THREE.Vector3()
	const B = new THREE.Vector3()
	const C = new THREE.Vector3()
	const back = new THREE.Vector3()
	const spot = new THREE.Vector3()
	const side = new THREE.Vector3()
	const over = new THREE.Vector3()
	const along = new THREE.Vector3()
	const curve = new THREE.QuadraticBezierCurve3(A, B, C)

	function pose({ lift, gape, turn, lids, ears: laid, flick, breath, curl, shake = 0 }) {
		body.scale.set(1 + 0.018 * breath, 1 + 0.022 * breath, 1)
		const nod = -0.16 * lift - 0.34 * gape
		head.position.set(
			0.26 * sin(turn) * lift,
			0.19 + 0.6 * lift + 0.05 * gape + 0.012 * breath * lift,
			0.98 + 0.12 * lift - 0.1 * gape,
		)
		head.rotation.set(0.03 * (1 - lift) + nod + shake, turn, 0.05 * (1 - lift))
		const open = 1.04 * gape - 0.055
		jaw.rotation.x = open
		stretch(open)
		tongue.rotation.x = -0.14 * curl
		rollTongue(curl)
		const snore = clamp(breath, 0, 1)
		face.uniforms.uSnore.value = snore
		for (const { side: s, ear, leaf } of ears) {
			const fan = 0.24 * snore + 0.76 * gape
			leaf.scale.x = 1 + 0.44 * fan
			leaf.rotation.y = s * (1.15 - 0.46 * fan)
			const jump = s > 0 ? flick : 0
			ear.rotation.set(
				-0.35 * lift + 0.75 * laid,
				0,
				s * (0.32 + 0.42 * (1 - lift) + 0.25 * laid + 0.28 * fan + 0.8 * jump),
			)
		}
		eyes.forEach(({ side: s, lid, brow }, i) => {
			const shut = lids[i]
			lid.rotation.x = -0.75 + 1.5 * shut
			brow.position.y = 0.036 - 0.009 * shut
			brow.rotation.z = s * (0.12 - 0.2 * shut)
		})

		head.updateMatrix()
		A.set(0, 0.52 + 0.01 * breath, 0.62)
		C.set(0, 0.005, -0.07).applyMatrix4(head.matrix)
		back.set(0, 0, -1).applyQuaternion(head.quaternion)
		B.copy(C).addScaledVector(back, 0.22)
		B.y += 0.07 + 0.08 * lift
		const { position } = neck.geometry.attributes
		const sag = 0.05 + 0.05 * lift
		for (let i = 0; i < LINKS; i++) {
			const u = i / (LINKS - 1)
			curve.getPoint(u, spot)
			curve.getTangent(u, along)
			side.set(along.z, 0, -along.x).normalize()
			over.crossVectors(along, side).normalize()
			// Loose hide gathers behind his head.
			const roll = 1 + 0.045 * sin(u * 26) * ease((u - 0.15) / 0.3)
			const w = (0.33 + (0.2 - 0.33) * ease(u)) * roll
			const up = (0.33 + (0.18 - 0.33) * ease(u)) * roll
			const down = (0.3 + (0.125 - 0.3) * ease(u) + sag * bump(u)) * roll
			for (let k = 0; k <= SIDES; k++) {
				const a = (k / SIDES) * PI * 2
				const high = -cos(a) * (cos(a) > 0 ? down : up)
				position.setXYZ(
					i * (SIDES + 1) + k,
					spot.x - sin(a) * w * side.x + high * over.x,
					Math.max(0.012, spot.y + high * over.y),
					spot.z - sin(a) * w * side.z + high * over.z,
				)
			}
		}
		position.needsUpdate = true
		smooth(neck.geometry, LINKS)
	}

	return {
		root,
		head,
		pose,
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
