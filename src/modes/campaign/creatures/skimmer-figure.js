import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { clamp, ease } from './motion.js'

// The skimmer: a lean desert animal folded over long hind feet, with two ears like sails and a tail that
// ends in a pair of leaves it can grip with. This is only the figure; skimmer.js flies it. The body faces
// +z. Ears and tail are bent afresh each frame in the space `root` stands in, so they answer to the wind
// and to the stone it holds on to, whichever way the body is turned.

const { sin, cos, PI, max, min, abs } = Math
const { lerp } = THREE.MathUtils
const sides = [-1, 1]

// Fur by where it lies on a form: `uv.x` runs round it with 0.25 on top, `uv.y` from tail to nose.
const coat = /* glsl */ `
uniform vec4 uCoat; // back, flank, belly, stripe
float printId(vec2 uv) {
	float up = sin(uv.x * 6.28318);
	float edge = 0.04 * sin(uv.y * 47.0) + 0.03 * sin(uv.y * 91.0 + uv.x * 20.0);
	return up > 0.66 + edge ? uCoat.x : up < -0.55 + edge ? uCoat.z : uCoat.y;
}`
// The head carries an ivory stripe from each ear to the end of the wedge, over a dark cheek.
const mask = /* glsl */ `
uniform vec4 uCoat;
float printId(vec2 uv) {
	float up = sin(uv.x * 6.28318);
	float stripe = abs(up - mix(0.62, 0.42, uv.y));
	if (stripe < mix(0.2, 0.3, uv.y) && uv.y > 0.1) return uCoat.w;
	if (up > 0.6) return uCoat.x;
	if (up > -0.45 && uv.y > 0.22 && uv.y < 0.8) return uCoat.x;
	return up > -0.35 ? uCoat.y : uCoat.z;
}`
// `uv.x` from root to tip, `uv.y` across from -1 to 1. A rib, branches off it, and between them the
// fine net of a hare's ear against the sun, left out where it would only shimmer.
const veins = /* glsl */ `
uniform vec4 uCoat; // skin, vein, rim, rim's width
uniform vec2 uNet; // length to width, and how many branches
vec2 seed(vec2 p) {
	return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}
float net(vec2 p) {
	vec2 cell = floor(p), f = fract(p);
	float a = 8.0, b = 8.0;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 g = vec2(float(i), float(j));
		float d = length(g + seed(cell + g) - f);
		if (d < a) { b = a; a = d; } else if (d < b) b = d;
	}
	return b - a;
}
float printId(vec2 uv) {
	float away = abs(uv.y);
	if (away > 1.0 - uCoat.w) return uCoat.z;
	float bend = 0.1 * sin(uv.x * 9.0);
	float across = uv.y - bend;
	if (abs(across) < 0.075 * (1.05 - uv.x)) return uCoat.y;
	float along = uv.x * uNet.y - abs(across) * 1.5 + 0.13 * sin(uv.y * 7.0) + (across > 0.0 ? 0.45 : 0.0);
	float px = fwidth(along);
	float branch = abs(fract(along) - 0.5);
	if (px < 0.4 && branch < max(0.085 * (1.15 - away), px * 0.5)) return uCoat.y;
	vec2 p = vec2(uv.x * uNet.x, uv.y) * 4.2;
	float fine = fwidth(p.x) + fwidth(p.y);
	if (fine < 0.22 && net(p) < max(0.05, fine * 0.55)) return uCoat.y;
	return uCoat.x;
}`

// Rings along +z: station, height, half breadth, half depth.
function loft(rings, facets = 14) {
	const points = [],
		uv = [],
		faces = []
	const row = facets + 1
	for (const [i, [z, y, w, h]] of rings.entries())
		for (let j = 0; j <= facets; j++) {
			const a = (2 * PI * j) / facets
			points.push(w * cos(a), y + h * sin(a), z)
			uv.push(j / facets, i / (rings.length - 1))
			if (i && j < facets) {
				const k = i * row + j
				faces.push(k - row, k - row + 1, k, k, k - row + 1, k + 1)
			}
		}
	const g = new THREE.BufferGeometry()
	g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	g.setIndex(faces)
	g.computeVertexNormals()
	return g
}

// A hanging lock, full in the middle and turned in at the point.
const lockOfHair = (long) =>
	loft(
		[
			[0, 0, 0.02, 0.012],
			[0.2, 0.012, 0.05, 0.03],
			[0.55, 0.018, 0.05, 0.03],
			[0.85, 0.004, 0.026, 0.016],
			[1, -0.012, 0.002, 0.002],
		].map(([z, y, w, h]) => [z * long, y, w, h]),
		6,
	).rotateX(PI / 2)

// A strip of skin that is bent into place every frame. `shape(u)` gives its two edges.
function sail(own, material, long, wide) {
	const g = own(new THREE.PlaneGeometry(1, 1, wide, long))
	const { position, normal, uv } = g.attributes
	for (const field of [position, normal]) field.setUsage(THREE.DynamicDrawUsage)
	for (let i = 0; i <= long; i++)
		for (let j = 0; j <= wide; j++) uv.setXY(i * (wide + 1) + j, i / long, (2 * j) / wide - 1)
	const mesh = new THREE.Mesh(g, material)
	mesh.frustumCulled = false
	return {
		mesh,
		// `at(u, v, out)` places one point.
		bend(at) {
			for (let i = 0; i <= long; i++)
				for (let j = 0; j <= wide; j++) {
					at(i / long, (2 * j) / wide - 1, spare)
					position.setXYZ(i * (wide + 1) + j, spare.x, spare.y, spare.z)
				}
			position.needsUpdate = true
			g.computeVertexNormals()
		},
	}
}
const spare = new THREE.Vector3()
const spot = new THREE.Vector3()

const SIZE = 1.22 // the whole of it, against the measures below
const EAR = 1.75
// Widest a third of the way out, and frayed towards the tip where the wind has had it.
const breadth = (u) => 0.035 + 0.25 * sin(PI * min(1, u * 0.93 + 0.03) ** 0.72) * (1 - 0.25 * u)
const fray = (u, torn) =>
	u < 0.7
		? 0
		: (u - 0.7) * (torn ? 1.5 : 0.7) * abs(sin(u * 43)) + (torn && u > 0.8 && u < 0.88 ? 0.42 : 0)

export function skimmerFigure() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const roles = (a, b, c, d) =>
		new THREE.Vector4(styleId(a), styleId(b), styleId(c), typeof d === 'number' ? d : styleId(d))
	const pelt = roles('skimmerBack', 'skimmerFur', 'skimmerSail', 'skimmerIvory')
	const fur = own(
		makeStyleMaterial('skimmerFur', {
			print: { glsl: coat, uniforms: { uCoat: { value: pelt } } },
		}),
	)
	const face = own(
		makeStyleMaterial('skimmerFur', {
			print: { glsl: mask, uniforms: { uCoat: { value: pelt } } },
		}),
	)
	const skin = (a, b, c, rim, net, flat) =>
		own(
			makeStyleMaterial(a, {
				flat,
				side: THREE.DoubleSide,
				print: {
					glsl: veins,
					uniforms: {
						uCoat: { value: roles(a, b, c, rim) },
						uNet: { value: new THREE.Vector2(...net) },
					},
				},
			}),
		)
	const membrane = skin('skimmerSail', 'skimmerVein', 'skimmerIvory', 0.07, [5.5, 7], true)
	const leafskin = skin('skimmerBack', 'skimmerVein', 'skimmerBack', 0.05, [2, 6], false)
	const plain = {}
	const material = (role, flat = false) =>
		(plain[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const add = (geometry, coat, parent, x = 0, y = 0, z = 0) => {
		const mesh = new THREE.Mesh(own(geometry), coat)
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}

	const root = new THREE.Group()
	root.name = 'skimmer'
	const body = new THREE.Group()
	root.add(body)

	// The back goes up over the hips like a hill and comes down to a narrow chest.
	const trunk = new THREE.Group()
	body.add(trunk)
	add(
		loft([
			[-0.5, 0.2, 0.01, 0.01],
			[-0.46, 0.23, 0.1, 0.11],
			[-0.34, 0.34, 0.2, 0.27],
			[-0.16, 0.43, 0.235, 0.33],
			[0.02, 0.44, 0.215, 0.29],
			[0.2, 0.4, 0.17, 0.21],
			[0.36, 0.41, 0.14, 0.17],
			[0.48, 0.45, 0.11, 0.13],
			[0.52, 0.46, 0.01, 0.01],
		]),
		fur,
		trunk,
	)

	const hinds = sides.map((side) => {
		const hip = new THREE.Group()
		hip.position.set(side * 0.17, 0.36, -0.17)
		body.add(hip)
		const thigh = loft([
			[-0.2, 0.0, 0.01, 0.01],
			[-0.18, 0.0, 0.06, 0.14],
			[-0.05, -0.01, 0.105, 0.25],
			[0.1, -0.06, 0.1, 0.235],
			[0.22, -0.14, 0.065, 0.14],
			[0.28, -0.18, 0.01, 0.01],
		])
		add(thigh, fur, hip)
		// The shin folds back under the thigh to the heel, and the long foot runs forward from there.
		const knee = new THREE.Group()
		knee.position.set(side * 0.035, -0.2, 0.17)
		hip.add(knee)
		add(
			loft([
				[-0.32, -0.08, 0.03, 0.03],
				[-0.15, -0.05, 0.035, 0.04],
				[0.03, 0, 0.05, 0.065],
				[0.06, 0.01, 0.01, 0.01],
			]),
			material('skimmerFur'),
			knee,
		)
		const heel = new THREE.Group()
		heel.position.set(0, -0.085, -0.31)
		knee.add(heel)
		const toes = [-0.032, 0, 0.032].map((x, i) =>
			loft(
				[
					[0.3, -0.03, 0.02, 0.026],
					[0.47, -0.036, 0.02, 0.026],
					[0.53 - 0.03 * abs(i - 1), -0.045, 0.006, 0.01],
				],
				7,
			).translate(x, 0, 0),
		)
		add(
			mergeGeometries([
				loft(
					[
						[-0.05, 0, 0.01, 0.01],
						[-0.03, 0, 0.034, 0.045],
						[0.12, -0.014, 0.036, 0.042],
						[0.33, -0.028, 0.052, 0.03],
						[0.36, -0.03, 0.01, 0.01],
					],
					10,
				),
				...toes,
			]),
			material('skimmerSail'),
			heel,
		)
		return { side, hip, knee, heel }
	})

	const fores = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.085, 0.36, 0.33)
		body.add(shoulder)
		const limb = loft(
			[
				[-0.05, 0, 0.02, 0.02],
				[0, 0, 0.05, 0.065],
				[0.17, 0, 0.034, 0.038],
				[0.32, 0, 0.026, 0.028],
				[0.35, 0.02, 0.04, 0.04],
				[0.385, 0.03, 0.03, 0.03],
				[0.4, 0.03, 0.005, 0.005],
			],
			9,
		).rotateX(PI / 2)
		add(limb, material('skimmerFur'), shoulder)
		return { side, shoulder }
	})

	const neck = new THREE.Group()
	neck.position.set(0, 0.5, 0.44)
	body.add(neck)
	// Three tiers of long hair hung round the throat.
	const tufts = []
	for (const [tier, count, r, y] of [
		[0, 15, 0.165, -0.03],
		[1, 14, 0.155, 0.04],
		[2, 12, 0.125, 0.1],
	])
		for (let i = 0; i < count; i++) {
			const a = ((i + tier / 2) / count) * 2 * PI
			const long = 0.2 + 0.035 * sin(i * 5.1 + tier) + 0.06 * max(0, cos(a))
			const tuft = lockOfHair(long)
			tuft.translate(0, 0.05, 0).rotateX(-0.36 + 0.08 * tier)
			tuft.translate(0, y, r).rotateY(a)
			tufts.push(tuft)
		}
	const ruff = add(mergeGeometries(tufts), material('skimmerSail'), neck, 0, 0.02, 0)
	ruff.scale.set(1, 1, 1.05)

	const head = new THREE.Group()
	head.position.set(0, 0.15, 0.04)
	neck.add(head)
	// A flat wedge, broad between the ears and nothing at all at the end.
	add(
		loft(
			[
				[-0.15, 0.02, 0.01, 0.01],
				[-0.13, 0.025, 0.08, 0.075],
				[-0.03, 0.03, 0.12, 0.11],
				[0.08, 0.015, 0.112, 0.095],
				[0.2, -0.015, 0.076, 0.062],
				[0.34, -0.05, 0.042, 0.032],
				[0.45, -0.076, 0.018, 0.013],
				[0.47, -0.08, 0.004, 0.004],
			],
			20,
		),
		face,
		head,
	)
	const eyes = sides.map((side) => {
		const eye = new THREE.Group()
		eye.position.set(side * 0.093, 0.03, 0.115)
		eye.rotation.set(0, side * 1.12, side * -0.16)
		head.add(eye)
		const disc = (r, depth) => new THREE.CylinderGeometry(r, r, depth, 20).rotateX(PI / 2)
		add(disc(0.047, 0.02), material('ink', true), eye).scale.x = 1.25
		const iris = add(disc(0.037, 0.012), material('ammo', true), eye, 0, 0, 0.008)
		iris.scale.x = 1.22
		const pupil = add(disc(0.02, 0.01), material('ink', true), eye, 0, 0, 0.012)
		return { side, eye, pupil }
	})

	const ears = sides.map((side) => {
		const ear = sail(own, membrane, 26, 6)
		return { side, ...ear, base: new THREE.Vector3() }
	})

	// The tail: a rope of muscle, then the two leaves.
	const RINGS = 24,
		FACETS = 8
	const rope = own(new THREE.CylinderGeometry(1, 1, 1, FACETS, RINGS, true))
	for (const field of [rope.attributes.position, rope.attributes.normal])
		field.setUsage(THREE.DynamicDrawUsage)
	const tail = new THREE.Mesh(rope, fur)
	tail.frustumCulled = false
	const leaves = sides.map((side) => ({ side, ...sail(own, leafskin, 12, 4) }))

	const all = new THREE.Group()
	all.scale.setScalar(SIZE)
	all.add(root, tail, ...ears.map((e) => e.mesh), ...leaves.map((l) => l.mesh))

	const knots = Array.from({ length: 5 }, () => new THREE.Vector3())
	const curve = new THREE.CatmullRomCurve3(knots)
	const p = new THREE.Vector3(),
		dir = p.clone(),
		out = p.clone(),
		chord = p.clone(),
		lift = p.clone(),
		n = p.clone(),
		b = p.clone(),
		end = p.clone(),
		back = p.clone(),
		right = p.clone(),
		up = p.clone()
	const turn = new THREE.Matrix4()

	// `at` its feet, `yaw`, `pitch` nose up and `roll`; `air` from folded on its haunches (0) to stretched
	// in flight (1), `sail` from ears streaming (0) to ears held out like wings (1), `lay` presses them flat,
	// `wind` the way the air goes past it, `gust` how hard, `look` its head's yaw and pitch, `coil` the
	// crouch before it goes, `comb` draws an ear down through its paws, `drum` a hind foot, `shut` its
	// eyes, `grip` the stone its tail holds, or null, and `hold` how tightly.
	function draw({
		at = [0, 0, 0],
		yaw = 0,
		pitch = 0,
		roll = 0,
		t = 0,
		air = 0,
		sail: open = 0,
		lay = 0,
		wind = [0, 0, -1],
		gust = 0.4,
		look = [0, 0],
		coil = 0,
		comb = 0,
		drum = 0,
		shut = 0,
		grip = null,
		hold = 0,
	} = {}) {
		const ground = 1 - air
		root.position.set(...at).divideScalar(SIZE)
		root.rotation.set(-pitch, yaw, roll, 'YXZ')
		const breath = 0.012 * sin(t * 2.4) * ground
		const wag = coil * sin(t * 17)
		body.position.set(0.018 * wag, -0.05 * coil, 0)
		trunk.position.y = 0.12 * air
		trunk.scale.set(1 - 0.16 * air, 1 - 0.32 * air - 0.12 * coil + breath, 1 + 0.2 * air)
		trunk.rotation.z = 0.05 * wag
		for (const { side, hip, knee, heel } of hinds) {
			const beat = side < 0 ? drum : 0
			hip.position.y = 0.36 - 0.04 * air
			hip.rotation.x = 1.75 * air + 0.05 * wag * side
			hip.rotation.z = -side * 0.12 * air
			knee.rotation.x = -0.12 - 0.62 * air - 0.35 * beat
			heel.rotation.x = 0.12 + 1.95 * air + 0.05 * sin(t * 9 + side) * air - 0.2 * beat
			hip.scale.setScalar(1 - 0.14 * air)
		}
		for (const { side, shoulder } of fores) {
			shoulder.rotation.x =
				1.15 * air - (1.75 + 0.22 * sin(t * 11 + side)) * comb + 0.08 * coil - 0.03
			shoulder.rotation.z = side * (0.05 - 0.2 * comb)
			shoulder.scale.y = 1 - 0.13 * coil
		}
		neck.position.set(0, 0.5 - 0.07 * air - 0.12 * coil, 0.44 + 0.1 * air + 0.06 * coil)
		neck.rotation.set(-0.15 * air, 0.35 * look[0], 0)
		ruff.scale.set(1 + 0.06 * coil, 1 - 0.16 * air, 1.05)
		head.rotation.set(
			0.2 - look[1] - 0.12 * air + 0.55 * comb - 0.12 * coil,
			look[0] * 0.65,
			0.3 * comb,
			'YXZ',
		)
		for (const { side, eye, pupil } of eyes) {
			eye.scale.y = max(0.06, 1 - shut) * (1 - 0.3 * coil)
			pupil.position.x = clamp(side * 0.012 + 0.02 * look[0], -0.02, 0.02)
			pupil.scale.setScalar(1 + 0.45 * coil)
		}
		all.updateWorldMatrix(true, true)
		// From here on in the space of `all`.
		const place = (out, part, x, y, z) => all.worldToLocal(part.localToWorld(out.set(x, y, z)))
		turn.makeRotationFromEuler(root.rotation)
		right.set(1, 0, 0).applyMatrix4(turn)
		up.set(0, 1, 0).applyMatrix4(turn)
		back.set(0, 0, -1).applyMatrix4(turn)
		b.set(...wind).normalize()

		for (const { side, bend, base } of ears) {
			place(base, head, side * 0.066, 0.1, -0.05)
			// Streaming, they lie on the wind one above the other. Held out, they are wings.
			const drawn = comb * (side < 0 ? 1 : 0)
			dir
				.copy(back)
				.multiplyScalar(0.5)
				.addScaledVector(b, 0.7 + 0.4 * gust)
				.addScaledVector(up, (side > 0 ? 0.95 : 0.3) * (1 - 0.8 * lay))
				.addScaledVector(right, side * (0.2 + 0.05 * sin(t * 1.3 + side)))
				.normalize()
			out
				.copy(right)
				.multiplyScalar(side * 0.93)
				.addScaledVector(back, 0.42)
				.addScaledVector(up, 0.34)
			dir.lerp(out, open).normalize()
			chord
				.copy(up)
				.multiplyScalar(0.93)
				.addScaledVector(right, -side * 0.38)
				.lerp(out.copy(back).negate().addScaledVector(up, 0.12), open)
			chord.addScaledVector(dir, -chord.dot(dir)).normalize()
			lift.crossVectors(dir, chord).normalize()
			if (lift.y < 0) lift.negate()
			const ripple = (0.03 + 0.075 * gust) * (1 - 0.7 * open)
			const sag = 0.16 * (1 - gust) * ground
			const span = EAR * (1 - 0.1 * lay)
			bend((u, v, q) => {
				const w =
					breadth(u) *
					(1 - 0.45 * lay) *
					(1 - 0.45 * drawn) *
					(1 - fray(u, side > 0 && v > 0) * abs(v))
				const wave = ripple * u * 2 * sin(7.2 * u - t * (4 + 5 * gust) + side * 0.8)
				const bow = (open * 0.24 * u * (1 - u) - 0.1 * open * u * u) * 1.6
				q.copy(base)
					.addScaledVector(dir, u * span)
					.addScaledVector(chord, v * w + 0.12 * sin(PI * u) * (1 - open))
					.addScaledVector(lift, wave + bow - 0.05 * (1 - v * v) * min(1, u * 5) + 0.04 * v * wave)
				q.y -= sag * u * u
				if (!drawn) return
				// Over beside the cheek and down in a hook, its point between the paws and the mouth.
				const hook = 2.15 * u
				spot
					.copy(base)
					.addScaledVector(back, -0.33 * sin(hook))
					.addScaledVector(right, side * 0.1 * sin(PI * u) + 0.75 * v * w)
					.addScaledVector(up, 0.33 * (cos(hook) - 1) + 0.06 * sin(PI * u))
					.addScaledVector(back, -0.6 * v * w * sin(hook))
					.addScaledVector(up, 0.6 * v * w * cos(hook))
				q.lerp(spot, drawn)
			})
		}

		// The rump's end, and either the stone it holds or the open air behind.
		const [a0, , , , a4] = knots
		place(a0, trunk, 0, 0.23, -0.44)
		const sway = sin(t * 1.7)
		if (hold < 1) {
			// Up behind it in a long S, or streaming out in flight.
			const reach = lerp(0.55, 1.15, air)
			const rise = lerp(1.12, 0.06, air) * (1 - 0.45 * coil)
			const whip = 0.06 * sway + 0.16 * coil * sin(t * 9)
			for (const [i, k, y] of [
				[1, 0.62, 0.02],
				[2, 1.02, 0.3],
				[3, 0.72, 0.72],
				[4, 1, 1],
			])
				knots[i]
					.copy(a0)
					.addScaledVector(back, reach * lerp(k, i / 4, air))
					.addScaledVector(up, rise * y + air * 0.07 * sin(t * 6 - i * 1.3))
					.addScaledVector(right, whip * (i / 4) ** 2)
		}
		if (grip && hold > 0) {
			end.set(...grip).divideScalar(SIZE)
			const slack = max(0, 1.35 - a0.distanceTo(end))
			for (let i = 1; i <= 4; i++) {
				const u = i / 4
				p.lerpVectors(a0, end, u)
				p.addScaledVector(back, slack * 0.55 * sin(PI * u))
				p.y -= slack * 0.25 * sin(PI * u)
				knots[i].lerp(p, hold)
			}
		}
		const { position, normal } = rope.attributes
		for (let i = 0; i <= RINGS; i++) {
			const u = i / RINGS
			curve.getPoint(u, p)
			curve.getTangent(u, dir)
			n.crossVectors(right, dir).normalize()
			out.crossVectors(dir, n)
			const r = lerp(0.075, 0.02, ease(u * 1.15))
			for (let j = 0; j <= FACETS; j++) {
				const a = (2 * PI * j) / FACETS
				chord.copy(out).multiplyScalar(cos(a)).addScaledVector(n, sin(a))
				const k = (RINGS - i) * (FACETS + 1) + j
				position.setXYZ(k, p.x + chord.x * r, p.y + chord.y * r, p.z + chord.z * r)
				normal.setXYZ(k, chord.x, chord.y, chord.z)
			}
		}
		position.needsUpdate = normal.needsUpdate = true

		// The leaves hang open like a pair of hands, and close round whatever it holds.
		curve.getTangent(1, dir)
		for (const { side, bend } of leaves) {
			out
				.copy(back)
				.multiplyScalar(0.8)
				.addScaledVector(up, side * 0.42 - 0.1)
			out.addScaledVector(dir, 0.35).normalize()
			chord.crossVectors(out, right).normalize()
			chord.addScaledVector(right, 0.5)
			chord.addScaledVector(out, -chord.dot(out)).normalize()
			const long = 0.52
			bend((u, v, q) => {
				const w = 0.115 * sin(PI * min(1, u + 0.015) ** 0.8) + 0.004
				q.copy(a4)
					.addScaledVector(out, u * long)
					.addScaledVector(chord, v * w)
				// It droops at the point, or wraps down over the edge of the stone.
				q.y += (0.12 * sin(PI * u) - 0.13 * u * u + 0.02 * abs(v)) * (1 - hold)
				if (!hold) return
				// Out over the top of the kerb to either side, then down its face.
				const reach = u * 0.42
				const edge = 0.135
				spot.copy(a4)
				spot.x += side * min(reach, edge)
				spot.y += 0.03 - max(0, reach - edge)
				spot.z += v * w * 1.15
				q.lerp(spot, hold)
			})
		}
	}

	return {
		root: all,
		draw,
		dispose: () => {
			for (const thing of owned) thing.dispose()
		},
	}
}
