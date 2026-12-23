import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { jarFace } from './jar-face.js'

// Tinaja: a broad, shaggy thing with a bare cream front, a curl on top and six arms. Four of them
// insist that she isn't interested. The lowest two, with the red wristbands, ask for the ball.
// She faces +z. A ball still meets the old outline, `T.profiles.tinaja`: her belly fills it, but her
// muzzle, arms and hair stand outside it and the top of her head is above it.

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
	[1.07, 0.5],
	[1.1, 0.76],
	[1.08, 1],
	[1.02, 1.2],
	[0.92, 1.38],
	[0.8, 1.55],
	[0.69, 1.74],
	[0.55, 1.9],
	[0.3, 1.99],
	[0.01, 2],
].map(([r, y]) => new THREE.Vector2(r, y))
function radiusAt(y) {
	const i = max(
		1,
		outline.findIndex((p) => p.y >= y),
	)
	return mapLinear(y, outline[i - 1].y, outline[i].y, outline[i - 1].x, outline[i].x)
}

// One tuft of hair: a flat wedge lying on the hide at `angle`, its point hanging `length` below.
function lock(angle, y, length, width, flare) {
	const wedge = new THREE.ConeGeometry(width, length, 4, 1).toNonIndexed()
	wedge.rotateY(PI / 4).scale(1, 1, 0.42)
	wedge.rotateX(PI).translate(0, -length * 0.42, 0)
	// `flare` is how far it stands off the slope it lies on.
	const slope = Math.atan2(radiusAt(max(0.14, y - length)) - radiusAt(y), length)
	wedge.rotateX(-slope - flare)
	wedge.translate(0, y, radiusAt(y) - 0.03).rotateY(angle)
	return wedge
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

// The curl: a thick horn of hair that rises from her crown and rolls over on itself.
function curl() {
	const spine = new THREE.CatmullRomCurve3([
		v(0, 1.66, -0.1),
		v(-0.1, 1.94, -0.08),
		v(0, 2.18, -0.04),
		v(0.24, 2.31, 0),
		v(0.5, 2.28, 0),
		v(0.66, 2.12, 0),
		v(0.61, 1.96, 0),
		v(0.48, 1.95, 0),
		v(0.44, 2.03, 0),
	])
	const STEPS = 13
	const AROUND = 6
	const points = []
	const index = []
	for (let i = 0; i <= STEPS; i++) {
		const u = i / STEPS
		const at = spine.getPoint(u)
		const along = spine.getTangent(u)
		const out = v(along.y, -along.x, 0)
		const r = 0.56 * (1 - u) ** 2 + 0.085 * (1 - u ** 7)
		for (let j = 0; j < AROUND; j++) {
			const a = (j / AROUND) * 2 * PI
			points.push(at.x + out.x * cos(a) * r, at.y + out.y * cos(a) * r, sin(a) * r * 0.85)
			if (i === STEPS) continue
			const k = i * AROUND + j
			const n = i * AROUND + ((j + 1) % AROUND)
			index.push(k, k + AROUND, n, n, k + AROUND, n + AROUND)
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	geometry.setAttribute(
		'uv',
		new THREE.BufferAttribute(new Float32Array((points.length / 3) * 2), 2),
	)
	geometry.setIndex(index)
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

// The same with a ragged cuff of hair at the far end, hanging off the side away from her.
function shaggyLimb(from, middle, to) {
	const tufts = [-1, 0, 1].map((i) =>
		new THREE.ConeGeometry(0.15, 0.34, 4, 1)
			.scale(1, 1, 0.5)
			.rotateX(PI - 0.5)
			.translate(0, 0.62 - 0.08 * abs(i), middle + 0.03)
			.rotateY(i * 0.75),
	)
	return merged([limb(from, middle, to), ...tufts])
}

// Where each pair hangs from, and how long the halves of an arm are. From the top: the folded pair,
// the pair on her hips, and the pair that gives her away.
const pairs = [
	{ shoulder: [0.9, 1.24, 0.3], upper: 0.74, fore: 1.26, thick: 1.02, hand: 1 },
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
const folded = [
	{
		wrist: [-0.62, 1.08, 1.02],
		elbow: [0.5, -0.8, 0.7],
		fingers: [-0.85, 0.45, -0.5],
		palm: [-0.3, -0.3, -1],
		curl: 0.4,
	},
	{
		wrist: [-0.58, 1.02, 1.12],
		elbow: [0.5, -0.8, 0.95],
		fingers: [-0.85, 0.4, -0.6],
		palm: [-0.3, 0, -1],
		curl: 0.4,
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

// At rest, and with her honest pair held out by as much as `asking`.
export function tinajaStances(asking = 0) {
	const honest = mixed(idle, ask, asking)
	return {
		open: 1.6,
		lid: 0.32,
		brow: -0.075,
		bend: -0.07,
		cock: 0.12,
		arms: [folded[0], folded[1], onHip, onHip, honest, honest],
	}
}

export function tinajaFigure() {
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
	const hide = material('tinajaHide')
	const bare = material('tinajaBelly')
	const paw = material('tinajaPaw')
	const ink = material('ink', true)

	const first = -FACET / 2
	add(new THREE.LatheGeometry(outline, SIDES, first), hide)
	const shag = []
	const row = (y, from, count, length, width, flare) => {
		for (const side of sides)
			for (let i = 0; i < count; i++) {
				const a = lerp(from, PI, (i + 0.5) / count)
				const uneven = 1 + 0.22 * sin(i * 2.7 + y * 9)
				shag.push(lock(side * a, y, length * uneven, width, flare))
			}
	}
	row(1.72, 1.15, 4, 0.5, 0.34, 0.62)
	row(1.42, 1.25, 5, 0.6, 0.36, 0.6)
	row(1, 1.2, 5, 0.58, 0.36, 0.5)
	row(0.6, 1.1, 5, 0.46, 0.34, 0.45)
	add(merged(shag), hide)
	add(curl(), hide)

	// Her front, and the great blunt muzzle over it, with its edge turned down.
	add(
		patch((u) => {
			const round = sqrt(max(0, 1 - u ** 4))
			return [0.92 * u, 0.62 - 0.48 * round, 0.7 + 0.5 * round]
		}, 0.07),
		bare,
	)
	const lip = (u) => 1.6 - 0.12 * u * u + 0.03 * cos(u * PI)
	const muzzle = 0.2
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
	smirk.position.set(sin(0.66) * 1.04, 1.42, cos(0.66) * 1.04)
	smirk.rotation.y = 0.66

	const look = jarFace(body, {
		body: outline,
		first,
		facet: FACET,
		y: 1.72,
		size: 0.98,
		add,
		ink,
		eye: material('eye', true),
	})

	for (const side of sides) {
		const foot = new THREE.Group()
		foot.position.set(side * 0.62, 0, 0.5)
		foot.rotation.y = side * 0.32
		root.add(foot)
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
			const upper = add((p ? shaggyLimb : limb)(0.2 * thick, 0.21 * thick, 0.19 * thick), hide)
			const elbow = add(new THREE.IcosahedronGeometry(0.205 * thick, 1), hide)
			const fore = add((p ? shaggyLimb : limb)(0.2 * thick, 0.225 * thick, 0.145 * thick), hide)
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
				add(new THREE.LatheGeometry(band, 12), material('tinajaBand'), hand)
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

	return {
		root,
		act(pose) {
			look(pose)
			// Told once per arm: her left and then her right, from the top pair down.
			arms.forEach((arm, i) => reach(arm, pose.arms[i]))
		},
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
