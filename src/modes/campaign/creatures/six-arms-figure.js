import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import T from '../tune.js'
import { jarFace } from './jar-face.js'
import { bump, clamp, easeOver as ease } from './motion.js'
import { tipOver } from './tip-over.js'

// A creature without a name or a place in the game yet; see it in Studio. A broad, shaggy thing with a bare cream front and six arms. Four of them insist that she
// isn't interested. The lowest two, with the red wristbands, ask for the ball. She faces +z. A ball
// would meet Tinaja's outline, `T.profiles.tinaja`: her belly fills it, but her arms and
// hair stand outside it. Whoever holds her poses `root`; her own acting happens inside it.

const { sin, cos, PI, max, abs, sqrt } = Math
const { lerp, mapLinear } = THREE.MathUtils
const SIDES = 15
const FACET = (2 * PI) / SIDES
const sides = [-1, 1]
const v = (x, y, z) => new THREE.Vector3(x, y, z)

// Her outline, [radius, height]: a heavy seat, sloping shoulders, and no neck at all.
const outline = [
	[0.01, 0.13],
	[0.68, 0.13],
	[0.94, 0.27],
	[1.08, 0.5],
	[1.12, 0.76],
	[1.08, 1],
	[1.01, 1.2],
	[0.92, 1.38],
	[0.82, 1.55],
	[0.71, 1.74],
	[0.6, 1.88],
	[0.36, 1.97],
	[0.01, 1.99],
].map(([r, y]) => new THREE.Vector2(r, y))
function radiusAt(y) {
	const i = max(
		1,
		outline.findIndex((p) => p.y >= y),
	)
	return mapLinear(y, outline[i - 1].y, outline[i].y, outline[i - 1].x, outline[i].x)
}

// A tier of her coat: a skirt of hair round her back and sides, from `y` down to a ragged hem that
// stands `out` from the hide. `from` is the angle at which it stops short of her front.
function tier(y, drop, out, from, teeth, shift = 0) {
	const points = []
	const STEP = (2 * PI - 2 * from) / teeth
	const at = (a, h, r) => [sin(a) * r, h, cos(a) * r]
	const top = (a) => at(a, y, radiusAt(y) + 0.02)
	const hem = (a, long) => {
		const h = y - drop * long
		// It thins out towards the front, and there it lies flat.
		const side = THREE.MathUtils.smoothstep(PI - abs(a - PI), from - 0.1, from + 0.6)
		return at(a, h, radiusAt(max(0.14, h)) + 0.04 + out * long * side)
	}
	for (let i = 0; i < teeth; i++) {
		const a = from + i * STEP
		const b = a + STEP
		const tip = a + STEP * (0.5 + shift)
		const long = 1 + 0.18 * sin(i * 2.7 + y * 9)
		const [ta, tm, tb] = [top(a), top((a + b) / 2), top(b)]
		const [ha, ht, hb] = [hem(a, 0.55), hem(tip, long), hem(b, 0.55)]
		for (const corner of [ta, ha, tm, tm, ha, ht, tm, ht, hb, tm, hb, tb]) points.push(...corner)
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	geometry.setAttribute(
		'uv',
		new THREE.BufferAttribute(new Float32Array((points.length / 3) * 2), 2),
	)
	geometry.computeVertexNormals()
	return geometry
}
const merged = (parts) => {
	const whole = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
	for (const g of parts) g.dispose()
	return whole
}

// A bare patch on her front. `edge(u)` gives [angle, bottom, top] for u from -1 to 1, and it swells by
// `proud` in the middle.
function patch(edge, proud) {
	const COLUMNS = 20
	const ROWS = 9
	const geometry = new THREE.PlaneGeometry(1, 1, COLUMNS, ROWS)
	const { position } = geometry.attributes
	for (let i = 0; i <= COLUMNS; i++) {
		const u = (2 * i) / COLUMNS - 1
		const [angle, bottom, top] = edge(u)
		for (let j = 0; j <= ROWS; j++) {
			const w = 1 - (2 * j) / ROWS
			const y = lerp(bottom, top, (w + 1) / 2)
			const swell = proud * sqrt(max(0, (1 - u * u) * (1 - w * w)))
			const r = radiusAt(y) + 0.015 + swell
			position.setXYZ(j * (COLUMNS + 1) + i, sin(angle) * r, y, cos(angle) * r)
		}
	}
	geometry.computeVertexNormals()
	return geometry
}

// Half an arm, from 0 to 1 along +y, stretched to the length it has to be.
const limb = (from, middle, to) =>
	new THREE.LatheGeometry(
		[
			[0.01, -0.06],
			[from * 0.8, -0.03],
			[from, 0.1],
			[middle, 0.45],
			[to, 0.95],
			[to * 0.7, 1.02],
			[0.01, 1.03],
		].map(([r, y]) => new THREE.Vector2(r, y)),
		9,
	)

// The side of it that hangs lowest is dark, with a ragged edge. `limb` is turned so that this is +z.
function underside(from, middle, to) {
	const shell = new THREE.LatheGeometry(
		[
			[from + 0.008, 0.06],
			[middle + 0.01, 0.45],
			[to + 0.008, 0.93],
		].map(([r, y]) => new THREE.Vector2(r, y)),
		4,
		-1.15,
		2.3,
	)
	const tufts = [-1, 0, 1].map((i) =>
		new THREE.ConeGeometry(0.13, 0.3, 4, 1)
			.scale(1, 1, 0.5)
			.rotateX(PI - 0.45)
			.translate(0, 0.55 + 0.1 * i, middle)
			.rotateY(i * 0.7),
	)
	return merged([shell, ...tufts])
}

// Where each pair hangs from, and how long the halves of an arm are. From the top: the folded pair,
// the pair on her hips, and the pair that gives her away.
const pairs = [
	{ shoulder: [0.86, 1.12, 0.36], upper: 0.98, fore: 1.42, thick: 1.12, hand: 1.05 },
	{ shoulder: [0.92, 1.12, -0.14], upper: 0.58, fore: 0.56, thick: 1.1, hand: 1.05 },
	{ shoulder: [0.92, 0.6, 0.22], upper: 0.44, fore: 0.42, thick: 1.15, hand: 1.45 },
]

// An arm's pose: where the wrist is, which way the elbow points, which way the fingers and the palm
// face, and how far the fingers curl. All for her left; the right is its mirror image.
const mixed = (a, b, k) => {
	const out = {}
	for (const key in a)
		out[key] = Array.isArray(a[key])
			? a[key].map((n, i) => lerp(n, b[key][i], k))
			: lerp(a[key], b[key], k)
	return out
}
// One forearm lies on top with its hand in plain sight, the other goes under it and tucks its hand away.
const folded = [
	{
		wrist: [-0.56, 1.1, 1.08],
		elbow: [-0.08, -0.54, 0.86],
		fingers: [-0.8, 0.25, -0.55],
		palm: [-0.4, -0.2, -0.9],
		curl: 0.45,
	},
	{
		wrist: [-0.62, 1.04, 0.84],
		elbow: [-0.08, -0.54, 0.7],
		fingers: [-0.6, 0.2, -0.9],
		palm: [-0.8, 0, -0.6],
		curl: 0.3,
	},
]
const onHip = {
	wrist: [1.1, 0.68, 0.42],
	elbow: [1, 0.1, -0.3],
	fingers: [-0.75, -0.45, 0.6],
	palm: [-0.7, 0, -0.7],
	curl: 0.45,
}
const idle = {
	wrist: [1.24, 0.36, 0.6],
	elbow: [0.6, 0, -1],
	fingers: [0.2, -0.75, 0.6],
	palm: [-0.4, 0.4, 0.8],
	curl: 0.45,
}
const ask = {
	wrist: [1.2, 0.44, 0.82],
	elbow: [0.8, -0.4, -0.5],
	fingers: [0.75, 0.02, 0.62],
	palm: [-0.1, 0.85, 0.6],
	curl: 0.1,
}

// What the top pair does besides sulking. It throws with both hands, from over her head.
const both = (wrist, elbow, fingers, palm, curl) => ({ wrist, elbow, fingers, palm, curl })
const spread = both([1.75, 1.5, 0.7], [0, -1, -0.2], [0.8, 0.6, 0.2], [0, 0.2, 1], 0)
const aloft = both([0.4, 2.12, 0.12], [1, 0.1, 0], [0.1, 1, 0.1], [-1, 0, 0], 0.15)
const flung = both([0.62, 1.3, 1.65], [1, 0, 0], [0.1, -0.1, 1], [0, -1, 0], 0.05)
const clutching = both([0.3, 0.86, 1.2], [1, -0.4, 0.2], [-1, 0.1, -0.1], [0, 0, -1], 0.5)
const cheer = [
	both([1.1, 2.3, 0.4], [1, 0, 0], [0.2, 1, 0], [0, 0, 1], 0),
	both([1.75, 1.5, 0.3], [0, -1, 0], [0.7, 0.7, 0], [0, 0, 1], 0),
	both([1.65, 0.75, 0.6], [0, -1, 0], [0.8, 0.5, 0.2], [0, 0, 1], 0),
]
// On her back, with the ceiling where her front used to look.
const flail = [
	both([1.05, 1.75, 1.35], [1, 0, -0.4], [0.2, 0.3, 1], [-0.5, 0, 0.3], 0),
	both([1.45, 1.1, 1.1], [1, 0, -0.4], [0.5, 0, 1], [-0.5, 0, 0.3], 0),
	both([1.3, 0.35, 1.05], [1, 0, -0.4], [0.3, -0.3, 1], [-0.5, 0, 0.3], 0),
]
const limp = [
	both([1.75, 1.7, -0.35], [1, 0, 0.6], [1, 0.3, -0.1], [0, 0, 1], 0.3),
	both([1.7, 0.95, -0.4], [1, 0, 0.6], [1, 0, -0.1], [0, 0, 1], 0.3),
	// Beaten or not, that pair would like another go.
	both([1.15, 0.3, 1.05], [1, 0, -0.4], [0.35, -0.1, 1], [-0.2, 1, 0.2], 0.1),
]

const still = { lift: 0, droop: 0 }
const rested = { lean: 0, toward: 0, spin: 0, open: 1, hands: [still, still] }

// Where all six arms are in a pose. `windup` runs from 0 to 1 while she takes aim, and `thrown`, `hurt`
// and `joy` say how far she is into those. `hands` are her feelings, as they reach the honest pair.
function armsIn({
	windup = 0,
	thrown = 0,
	hurt = 0,
	joy = 0,
	wave = 0,
	ask: asked,
	open = 1,
	hands = rested.hands,
}) {
	const asking = asked ?? THREE.MathUtils.smoothstep(open, 1.05, 2.1)
	return pairs.flatMap((_, p) =>
		[0, 1].map((i) => {
			let pose = p === 0 ? folded[i] : p === 1 ? onHip : mixed(idle, ask, asking)
			if (p === 0) {
				if (hurt) pose = mixed(pose, clutching, hurt)
				if (thrown) pose = mixed(pose, flung, thrown)
				if (windup) {
					pose = mixed(pose, spread, ease(windup, 0, 0.24))
					pose = mixed(pose, aloft, ease(windup, 0.26, 0.26))
				}
			}
			if (p === 2) {
				const { lift, droop } = hands[i]
				const up = clamp(-0.32 * droop, -0.16, 0.6) + lift
				const [x, y, z] = pose.wrist
				pose = { ...pose, wrist: [x + 0.25 * max(0, up), y + up, z] }
			}
			if (joy) {
				const high = cheer[p]
				const [x, y, z] = high.wrist
				const swing = 0.22 * sin(wave * 30 + p * 2.1 + i * 1.4)
				pose = mixed(pose, { ...high, wrist: [x + swing * 0.6, y + swing, z] }, joy)
			}
			return pose
		}),
	)
}

export function sixArmsFigure() {
	const root = new THREE.Group()
	const body = new THREE.Group()
	root.add(body)
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat = false) =>
		(materials[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const add = (geometry, mat, parent = body) => {
		const mesh = new THREE.Mesh(own(geometry), mat)
		parent.add(mesh)
		return mesh
	}
	const hide = material('sixArmsHide')
	const deep = material('sixArmsDeep')
	const bare = material('sixArmsBelly')
	const paw = material('sixArmsPaw')
	const ink = material('ink', true)

	const first = -FACET / 2
	add(new THREE.LatheGeometry(outline, SIDES, first), hide)
	// Each tier has a longer one in shadow under it, which shows between its points.
	const coat = [
		[1.9, 0.66, 0.36, 1.0, 9],
		[1.48, 0.66, 0.4, 1.18, 11],
		[1, 0.58, 0.28, 1.1, 11],
	]
	const hair = own(makeStyleMaterial('sixArmsHide', { side: THREE.DoubleSide }))
	const shaded = own(makeStyleMaterial('sixArmsDeep', { side: THREE.DoubleSide }))
	add(merged(coat.map((t) => tier(...t))), hair)
	add(
		merged(coat.map(([y, drop, out, from, n]) => tier(y - 0.03, drop * 1.3, out, from, n, 0.45))),
		shaded,
	)

	// The hide round her eyes, and a ragged fringe that stops just short of her brow.
	add(
		patch((u) => [1.02 * u, 1.3, 1.9 - 0.12 * u * u], 0),
		material('sixArmsFace'),
	)
	add(
		merged(
			[-0.8, -0.45, -0.12, 0.22, 0.55, 0.88].map((a, i) =>
				new THREE.ConeGeometry(0.17, 0.3 + 0.07 * (i % 2), 4, 1)
					.toNonIndexed()
					.scale(1, 1, 0.45)
					.rotateX(PI - 0.75)
					.rotateZ(0.25 - 0.1 * i)
					.translate(0, 1.95, 0.56)
					.rotateY(a),
			),
		),
		deep,
	)

	// Her front, and the great blunt muzzle over it, with its edge turned down.
	add(
		patch((u) => {
			const round = sqrt(max(0, 1 - u ** 4))
			return [0.92 * u, 0.62 - 0.48 * round, 0.7 + 0.5 * round]
		}, 0.07),
		bare,
	)
	const lip = (u) => 1.45 - 0.12 * u * u + 0.03 * cos(u * PI)
	const muzzle = 0.11
	add(
		patch((u) => {
			const round = sqrt(max(0, 1 - abs(u) ** 5))
			return [0.94 * u, lip(u) - 0.06 - 0.36 * round, lip(u)]
		}, muzzle),
		bare,
	)
	// The corner of a smile she hasn't noticed.
	const smirk = add(
		new THREE.ExtrudeGeometry(
			new THREE.Shape()
				.moveTo(-0.075, 0)
				.lineTo(-0.02, -0.026)
				.lineTo(0.045, 0.016)
				.lineTo(0.06, 0.075)
				.lineTo(0.035, 0.03)
				.lineTo(-0.02, -0.002)
				.closePath(),
			{ depth: 0.02, bevelEnabled: false },
		),
		ink,
	)
	smirk.position.set(sin(0.66) * 1.045, 1.27, cos(0.66) * 1.045)
	smirk.rotation.y = 0.66

	const look = jarFace(body, {
		body: outline,
		first,
		facet: FACET,
		y: 1.6,
		size: 0.98,
		add,
		ink,
		eye: material('eye', true),
	})

	const feet = []
	for (const side of sides) {
		const foot = new THREE.Group()
		foot.position.set(side * 0.62, 0, 0.5)
		foot.rotation.y = side * 0.32
		body.add(foot)
		feet.push(foot)
		add(new THREE.CylinderGeometry(0.2, 0.3, 0.24, 9).scale(1, 1, 1.15), hide, foot).position.y =
			0.12
		for (const x of [-0.17, 0, 0.17])
			add(new THREE.SphereGeometry(0.115, 8, 6).scale(1, 0.85, 1.25), hide, foot).position.set(
				x,
				0.095,
				0.31 - abs(x) * 0.35,
			)
	}

	const digit = (length, r) =>
		new THREE.CapsuleGeometry(r, length, 3, 8).translate(0, length / 2, 0)
	const arms = pairs.flatMap((pair, p) =>
		[1, -1].map((side) => {
			const { thick, hand: size } = pair
			const upper = add(limb(0.2 * thick, 0.21 * thick, 0.19 * thick), hide)
			add(underside(0.2 * thick, 0.21 * thick, 0.19 * thick), deep, upper)
			const elbow = add(new THREE.IcosahedronGeometry(0.205 * thick, 1), hide)
			const fore = add(limb(0.2 * thick, 0.225 * thick, 0.145 * thick), hide)
			add(underside(0.2 * thick, 0.225 * thick, 0.145 * thick), deep, fore)
			const hand = new THREE.Group()
			hand.scale.setScalar(size)
			body.add(hand)
			add(new THREE.SphereGeometry(0.17, 10, 8).scale(1, 1.05, 0.58), paw, hand).position.y = 0.14
			const fingers = [-1, 0, 1].map((i) => {
				const finger = new THREE.Group()
				finger.position.set(i * 0.105, 0.24 - abs(i) * 0.03, 0)
				finger.rotation.z = -i * 0.2
				hand.add(finger)
				const root = add(digit(0.1, 0.062), paw, finger)
				const tip = add(digit(0.09, 0.06), paw, root)
				tip.position.y = 0.1
				return { root, tip }
			})
			const thumb = add(digit(0.15, 0.062), paw, hand)
			thumb.position.set(-0.12 * side, 0.1, 0.02)
			if (p === 2) {
				const band = [
					[0.15, -0.13],
					[0.185, -0.12],
					[0.19, 0.02],
					[0.155, 0.04],
				].map(([r, y]) => new THREE.Vector2(r / size, y / size))
				add(new THREE.LatheGeometry(band, 12), material('sixArmsBand'), hand)
			}
			return { pair, side, upper, elbow, fore, hand, fingers, thumb }
		}),
	)

	const from = v(),
		wrist = v(),
		bend = v(),
		joint = v(),
		along = v(),
		x = v(),
		y = v(),
		z = v()
	const basis = new THREE.Matrix4()
	const stretch = (mesh, a, b) => {
		along.copy(b).sub(a)
		mesh.position.copy(a)
		mesh.scale.y = along.length()
		// Turned about its own length so that the hair hangs down.
		y.copy(along).normalize()
		z.set(0, -1, 0).addScaledVector(y, y.y)
		if (z.lengthSq() < 0.01) z.set(0, 0, -1).addScaledVector(y, y.z)
		x.crossVectors(y, z.normalize())
		mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z))
	}
	function reach({ pair, side, upper, elbow, fore, hand, fingers, thumb }, pose) {
		const set = (to, [a, b, c]) => to.set(a * side, b, c)
		set(from, pair.shoulder)
		set(wrist, pose.wrist)
		along.copy(wrist).sub(from)
		const far = along.length()
		along.divideScalar(far)
		// The elbow lies where the two halves meet, on the side it is asked to point.
		const k = max(1, (far * 1.02) / (pair.upper + pair.fore))
		const a = pair.upper * k,
			b = pair.fore * k
		const down = (a * a - b * b + far * far) / (2 * far)
		set(bend, pose.elbow)
		bend.addScaledVector(along, -bend.dot(along)).normalize()
		joint
			.copy(from)
			.addScaledVector(along, down)
			.addScaledVector(bend, sqrt(max(0, a * a - down * down)))
		stretch(upper, from, joint)
		stretch(fore, joint, wrist)
		elbow.position.copy(joint)
		set(y, pose.fingers).normalize()
		set(z, pose.palm)
		z.addScaledVector(y, -z.dot(y)).normalize()
		x.crossVectors(y, z)
		hand.position.copy(wrist)
		hand.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z))
		for (const { root, tip } of fingers) root.rotation.x = tip.rotation.x = pose.curl * 1.4
		thumb.rotation.set(0.3 + pose.curl * 0.5, 0, side * (0.95 - 0.5 * pose.curl))
	}

	// The ball she is about to throw. It leaves her hands where the real one starts.
	const { scale } = T.shooters.find((j) => j.id === 'tinaja')
	const ball = add(new THREE.IcosahedronGeometry(T.ballRadius / scale, 2), material('ammo'))
	ball.position.set(0, T.profiles.tinaja.at(-1)[1] + 0.22, 0.12)
	// Struck once, she wears a plaster on the place and says no more about it.
	const plaster = new THREE.Group()
	body.add(plaster)
	const strip = new THREE.BoxGeometry(0.44, 0.15, 0.05)
	for (const a of [-0.75, 0.75])
		add(strip.clone().rotateZ(a), material('sixArmsBand'), plaster).position.z = a > 0 ? 0.02 : 0
	strip.dispose()
	plaster.visible = false

	const FOOT = outline[1].x
	function act(pose) {
		const { lean, toward, spin, squash = 0, jump = 0, open = 1, lid = 0 } = pose
		tipOver(body, FOOT, lean, toward, spin)
		body.position.y += jump
		body.scale.set(1 + 0.7 * squash, 1 - squash, 1 + 0.7 * squash)
		show(pose, open, lid)
		ball.visible = pose.windup > 0.28
		armsIn(pose).forEach((arm, i) => reach(arms[i], arm))
		for (const [i, foot] of feet.entries()) foot.rotation.set(0, sides[i] * 0.32, 0)
	}
	// Her head is low and the muzzle comes up close under her eyes, so the same feelings move less.
	function show(pose, open, lid) {
		look({
			...pose,
			open: 1.5 + 0.42 * (open - 1),
			lid: max(lid, 0.32 * (1 - THREE.MathUtils.smoothstep(open, 1, 1.6))),
			bow: 0.25 * (pose.bow ?? 0),
			brow: -0.06 + 0.5 * (pose.brow ?? 0),
			bend: -0.07 + (pose.bend ?? 0),
		})
	}

	// Beaten, she goes over on her back, and all six arms have something to say about it. `age` is in
	// seconds since the blow, and without one she has been lying there a while.
	const DOWN = 0.42
	function topple(age) {
		const fall = age < DOWN ? (age / DOWN) ** 2 : 1 - 0.07 * bump((age - DOWN) / 0.22)
		const a = (fall * PI) / 2
		const flat = 0.24 * ease(age, DOWN, 0.1) + 0.12 * bump((age - DOWN) / 0.2)
		let low = 0
		for (const { x: r, y: h } of outline) low = Math.min(low, h * cos(a) - r * sin(a))
		body.position.set(0, -low * (1 - flat), sin(a))
		body.quaternion.setFromAxisAngle(sideways, -a)
		body.scale.set(1 + 0.4 * flat, 1, 1 - flat)
		const spent = ease(age, 1.5, 0.5)
		show({ pupil: 0.7 * (1 - spent), bend: 0.45, brow: 0.2 }, 3.4 - 2.6 * spent, 0)
		ball.visible = false
		const going = ease(age, 0, 0.12)
		const before = armsIn(rested)
		arms.forEach((arm, i) => {
			const p = i >> 1
			const [x, y, z] = flail[p].wrist
			const beat = age * (15 + p * 2) + i * 2.3
			const wild = {
				...flail[p],
				wrist: [x + 0.3 * sin(beat), y + 0.3 * cos(beat * 0.9), z + 0.22 * sin(beat * 1.2)],
			}
			reach(arm, mixed(mixed(before[i], wild, going), limp[p], spent))
		})
		for (const [i, foot] of feet.entries())
			foot.rotation.x = -0.35 + 0.4 * (1 - spent) * sin(age * 19 + i * PI)
	}

	function wound(angle = 0.18, rise = 0.7) {
		const y = clamp(rise, 0.3, 1.2)
		const r = radiusAt(y) + 0.1
		plaster.position.set(sin(angle) * r, y, cos(angle) * r)
		plaster.rotation.set(0, angle, 0)
	}

	act(rested)
	wound()
	return {
		root,
		mouth: T.profiles.tinaja.at(-1)[1],
		act,
		fracture: plaster, // shown once she has been hit
		wound,
		crack(k, _push, age = Infinity) {
			if (k > 0 || (age >= 0 && age < DOWN)) topple(age >= 0 ? Math.min(age, 9) : 9)
		},
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
const sideways = new THREE.Vector3(1, 0, 0)
