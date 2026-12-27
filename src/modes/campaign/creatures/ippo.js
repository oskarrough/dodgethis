import * as THREE from 'three'
import { onBus } from '../../../core/audio.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { playSound } from '../sound-uses.js'
import T from '../tune.js'
import { bump, clamp, ease, wrap } from './motion.js'
import { still, throwOf, yourBall } from './your-throw.js'

// Ippo, a garden dormouse the size of a small bear, who walks in his sleep with his tail in his arms.
// He dozes on the east kerb of the Arch Road's first landing, north of the Workshop, and every so
// often strolls straight off it. The air has not been told, so it holds him, and each print he
// leaves hangs behind him for a few seconds and will bear you too.
//
// A knock turns him in his sleep: let the ball strike stone and he wanders towards the sound. Out
// east stands a lone chimney with his nest on it, his winter nuts and a goat's bell, and a ball on
// that brings him over with a trail of prints behind him. A ball on Ippo himself wakes him. On stone
// he only opens an eye at you. Over the air his feet carry on a few steps, he looks down, looks
// round at whoever did it, hangs there one beat and drops. The wind under the World has had
// practice: it brings him back up asleep and sets him on his kerb.
//
// Everything here is the walk's own: no save keeps it, and `reset` puts him back on the kerb.
// Every length is in metres, every time in seconds.
export const IPPO = {
	home: { x: -25.94, y: 3.96, z: -45.4 }, // on the kerb, which is this high
	kerb: -25.8, // east of this there is nothing under him
	perch: { x: -16.4, y: 4.86, z: -42.2, half: 1.3, foot: -16 },
	bed: { x: -0.6, z: -0.55 }, // his nest on it, from its middle,
	turn: { x: -20.5, z: -51.5 }, // left alone, he goes this far and comes back
	field: { x0: -25.94, x1: -11, z0: -56, z1: -39.5 }, // he never leaves this air
	near: 55, // nobody nearer than this, and he stays asleep on the kerb
	doze: 7, // on the kerb between strolls
	nest: 9, // on the chimney before he goes home
	pace: 1.45,
	turnRate: 1.9, // radians a second
	stride: 0.45, // between one print and the next
	print: { half: 0.42, thick: 0.1, lasts: 4.2, warn: 1, count: 22 },
	hears: 22, // a knock this near reaches him
	prick: 0.45, // an ear comes round before his feet do
	body: 0.45, // a ball this near his middle has hit him
	middle: 0.49, // above his feet
	stir: 2.2, // one eye open at you, on stone
	woken: { on: 0.75, down: 0.7, back: 0.8, beat: 0.45 }, // feet carry on, he peers down, looks at you, hangs
	gone: 1.7, // in the cloud before the wind has him
	borne: 2.6, // up to the kerb
	deep: 30, // how far he falls out of sight
	bell: { x: 0.8, z: 0.75, reach: 0.7, rest: 1.4 },
}

const { sin, cos, PI, hypot, atan2, min, max, abs } = Math
const { lerp } = THREE.MathUtils
const AWAY = 1e6
const sides = [-1, 1]

// His tail in two shapes, from the rump to the tuft, in his own space (he faces +z): round his right
// side and up to his cheek, and let go, streaming up behind him.
const TAIL = {
	hugged: [
		[0, 0.24, -0.3],
		[0.2, 0.16, -0.5],
		[0.44, 0.22, -0.24],
		[0.42, 0.34, 0.12],
		[0.22, 0.46, 0.35],
		[0.02, 0.54, 0.411],
		[-0.257, 0.678, 0.29],
	],
	loose: [
		[0, 0.24, -0.3],
		[0.03, 0.36, -0.5],
		[0.05, 0.62, -0.6],
		[0.03, 0.9, -0.58],
		[0, 1.18, -0.5],
		[-0.03, 1.44, -0.44],
		[-0.04, 1.7, -0.42],
	],
}
const JOINTS = 26

function ippoFigure() {
	const root = new THREE.Group()
	root.name = 'ippo'
	root.scale.setScalar(0.85)
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const glaze = {}
	const paint = (role, flat = false) =>
		(glaze[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const part = (geometry, role, parent, x = 0, y = 0, z = 0, flat = false) => {
		const mesh = new THREE.Mesh(own(geometry), paint(role, flat))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	// One skin across the changes of colour. Adjacent strips share their normals, so the
	// light follows the animal underneath rather than the edge of a marking.
	function skin(parent, rows, around, roles, colour) {
		const geometry = own(new THREE.BufferGeometry())
		const points = new THREE.BufferAttribute(new Float32Array(rows * around * 3), 3)
		geometry.setAttribute('position', points)
		const strips = roles.map(() => [])
		for (let i = 0; i < rows - 1; i++) {
			for (let j = 0; j < around; j++) {
				const a = i * around + j
				const b = i * around + ((j + 1) % around)
				strips[colour(i, j)].push(a, b, a + around, b, b + around, a + around)
			}
		}
		let start = 0
		strips.forEach((strip, i) => {
			geometry.addGroup(start, strip.length, i)
			start += strip.length
		})
		geometry.setIndex(strips.flat())
		const mesh = new THREE.Mesh(
			geometry,
			roles.map((role) => paint(role)),
		)
		parent.add(mesh)
		return mesh
	}
	// Each section gives height, width, depth, offset and the two angles where the
	// white gives way to the mask and the mask to the grey. On the belly they coincide.
	function coat(parent, sections) {
		const mesh = skin(parent, sections.length, 24, ['cream', 'hole', 'driftwood'], (i, j) => {
			const band = min(j, 23 - j)
			return band < 4 ? 0 : band < 8 ? 1 : 2
		})
		sections.forEach(([y, w, d, offset, white, mask], i) => {
			const angles = [0, white, mask ?? white, PI]
			for (let j = 0; j < 24; j++) {
				const k = min(j, 24 - j)
				const sector = min(2, Math.floor(k / 4))
				const t = lerp(angles[sector], angles[sector + 1], k / 4 - sector)
				mesh.geometry.attributes.position.setXYZ(
					i * 24 + j,
					(j > 12 ? -1 : 1) * w * sin(t),
					y,
					offset + d * cos(t),
				)
			}
		})
		mesh.geometry.computeVertexNormals()
		return mesh
	}
	const egg = (rx, ry, rz) => new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz)

	// All of him above the feet leans and sinks together.
	const trunk = new THREE.Group()
	root.add(trunk)
	// Pear-shaped, as a dormouse is in autumn: narrow shoulders over heavy haunches.
	const body = coat(trunk, [
		[0.14, 0, 0, 0, 1.3],
		[0.16, 0.18, 0.18, 0, 1.25],
		[0.24, 0.3, 0.31, 0, 1.1],
		[0.38, 0.36, 0.36, 0, 0.98],
		[0.49, 0.35, 0.35, 0, 0.89],
		[0.61, 0.305, 0.3, 0, 0.77],
		[0.72, 0.235, 0.24, 0.018, 0.83],
		[0.82, 0.165, 0.18, 0.038, 1.07],
		[0.93, 0.125, 0.12, 0.06, 1.35],
		[0.97, 0, 0, 0.06, 1.35],
	])

	const head = new THREE.Group()
	head.position.set(0, 0.92, 0.07)
	head.scale.setScalar(1.16)
	head.rotation.order = 'YXZ'
	trunk.add(head)
	// From the nape to the nose. The mask hooks down behind each ear and narrows
	// to a point where the long whiskers spring from the white of the muzzle.
	coat(head, [
		[-0.2, 0, 0, -0.035, 1.3],
		[-0.155, 0.124, 0.118, -0.04, 1.35],
		[-0.09, 0.174, 0.154, -0.044, 0.83, 1.56],
		[-0.035, 0.19, 0.169, -0.042, 0.96, 1.85],
		[0.046, 0.192, 0.164, -0.035, 1.26, 2.02],
		[0.126, 0.163, 0.139, -0.023, 1.25, 2.29],
		[0.18, 0.128, 0.112, -0.004, 1.32, 2.25],
		[0.23, 0.092, 0.083, 0.014, 1.56, 1.95],
		[0.274, 0.078, 0.065, 0.018, 1.67],
		[0.315, 0.055, 0.047, 0.012, 1.7],
		[0.35, 0, 0, 0, 1.7],
	]).rotation.x = PI / 2
	const nose = part(egg(0.036, 0.023, 0.022), 'terracotta', head, 0, 0.009, 0.343)
	nose.rotation.x = -0.36
	const stroke = (parent, role, radius, from, via, to) => {
		const path = new THREE.QuadraticBezierCurve3(
			...[from, via, to].map((p) => new THREE.Vector3(...p)),
		)
		return part(new THREE.TubeGeometry(path, 8, radius, 5), role, parent, 0, 0, 0, true)
	}
	const eyes = sides.map((side) => {
		const eye = new THREE.Group()
		eye.position.set(side * 0.137, 0.053, 0.15)
		eye.rotation.set(-0.2, side * 0.71, 0, 'YXZ')
		head.add(eye)
		// A pale crease in the mask. Only a fright shows the whole white of the eye.
		const lid = stroke(
			eye,
			'cream',
			0.014,
			[-0.064, 0.018, 0.01],
			[0, -0.045, 0.032],
			[0.064, 0.018, 0.01],
		)
		const white = part(egg(0.064, 0.069, 0.026), 'cream', eye, 0, 0, 0.009, true)
		const pupil = part(egg(0.031, 0.038, 0.013), 'hole', white, -side * 0.012, 0, 0.024, true)
		part(egg(0.01, 0.011, 0.005), 'cream', pupil, -0.008, 0.012, 0.012, true)
		const ear = new THREE.Group()
		ear.position.set(side * 0.114, 0.132, -0.06)
		ear.rotation.order = 'YXZ'
		head.add(ear)
		// Big, thin and bare inside, set well apart.
		part(egg(0.105, 0.135, 0.022), 'driftwood', ear, 0, 0.1, 0)
		part(egg(0.08, 0.108, 0.014), 'terracotta', ear, 0, 0.098, 0.014, true)
		for (let i = 0; i < 3; i++) {
			stroke(
				head,
				'cream',
				0.0026,
				[side * 0.05, -0.021 - i * 0.012, 0.293],
				[side * 0.19, 0.01 - i * 0.032, 0.31],
				[side * (0.36 - i * 0.034), -0.017 - i * 0.061, 0.18 + i * 0.05],
			)
		}
		return { side, lid, white, ear }
	})

	// Short forelegs, with the hands a dormouse climbs by.
	const arms = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.176, side < 0 ? 0.745 : 0.69, side < 0 ? 0.138 : 0.16)
		shoulder.rotation.order = 'YXZ'
		trunk.add(shoulder)
		part(new THREE.CapsuleGeometry(0.048, 0.24, 3, 8).translate(0, -0.12, 0), 'driftwood', shoulder)
		const hand = part(egg(0.045, 0.032, 0.054), 'terracotta', shoulder, 0, -0.29, 0.025)
		hand.rotation.x = 1.8
		for (let i = -1; i <= 1; i++) {
			const finger = part(
				new THREE.CapsuleGeometry(0.011, 0.062, 2, 5).rotateX(PI / 2),
				'terracotta',
				hand,
				i * 0.026,
				-0.008,
				0.06,
			)
			finger.rotation.y = i * 0.3
		}
		return { side, shoulder }
	})

	// His haunches fold when he sits, but the soles stay on the kerb.
	const legs = sides.map((side) => {
		const hip = new THREE.Group()
		hip.position.set(side * 0.164, 0.27, 0)
		root.add(hip)
		const thigh = part(egg(0.112, 0.215, 0.14), 'driftwood', hip, 0, 0, 0)
		const foot = new THREE.Group()
		foot.position.set(0, -0.232, 0.025)
		hip.add(foot)
		part(egg(0.053, 0.038, 0.082), 'terracotta', foot, 0, 0, 0.026)
		for (let i = -1; i <= 1; i++) {
			const toe = part(
				new THREE.CapsuleGeometry(0.014, 0.031, 2, 5).rotateX(PI / 2),
				'terracotta',
				foot,
				i * 0.027,
				-0.018,
				0.105,
			)
			toe.rotation.y = i * 0.22
		}
		return { side, hip, thigh, foot }
	})

	// The tail is a string of joints, thin and furred along its length, with the flat black and
	// white brush at the end that tells his kind from any other.
	const curve = (points) =>
		new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
	const hugged = curve(TAIL.hugged).getPoints(JOINTS - 1)
	const looseTail = curve(TAIL.loose).getPoints(JOINTS - 1)
	const centres = hugged.map((p) => p.clone())
	const tail = skin(trunk, JOINTS, 10, ['driftwood', 'hole', 'cream'], (i) =>
		i < 17 ? 0 : i < 21 ? 1 : 2,
	)
	tail.frustumCulled = false
	const tangent = new THREE.Vector3()
	const across = new THREE.Vector3()
	const normal = new THREE.Vector3()
	function sweepTail(loose, breath) {
		for (let i = 0; i < JOINTS; i++) {
			const u = i / (JOINTS - 1)
			centres[i].lerpVectors(hugged[i], looseTail[i], loose)
			centres[i].x += 0.03 * u * sin(breath * 1.3 + u * 4) * (1 + 3 * loose)
		}
		// Carry the flat of the brush back along the curve without a twist at the bend.
		const points = tail.geometry.attributes.position
		across.set(-loose, 1 - loose, 0)
		for (let i = JOINTS - 1; i >= 0; i--) {
			const p = centres[i]
			tangent.subVectors(centres[i + 1] ?? p, centres[i - 1] ?? p).normalize()
			normal.crossVectors(tangent, across).normalize()
			across.crossVectors(normal, tangent)
			const brush = bump((i - 16) / 9)
			const r = i === JOINTS - 1 ? 0 : 0.045 - 0.0006 * i
			for (let j = 0; j < 10; j++) {
				const a = (r + 0.047 * brush) * cos((j * PI) / 5)
				const b = (r + 0.017 * brush) * sin((j * PI) / 5)
				points.setXYZ(
					i * 10 + j,
					p.x + a * across.x + b * normal.x,
					p.y + a * across.y + b * normal.y,
					p.z + a * across.z + b * normal.z,
				)
			}
		}
		points.needsUpdate = true
		tail.geometry.computeVertexNormals()
	}

	return {
		root,
		dispose() {
			root.removeFromParent()
			for (const o of owned) o.dispose()
		},
		// `step` is where he is in his stride, in turns, and `gait` how much of one he is making.
		// `squint` picks one eye, `open` is how wide, `nod` and `turn` his head, `let` how far he has let his tail go,
		// `curl` how far he has sunk on his haunches, `ear` the side whose ear is pricked and `pricked`
		// how far, `flat` both ears laid back, `breath` the slow clock of his sleep.
		draw({
			step,
			gait,
			open,
			squint,
			nod,
			turn,
			tilt,
			let: loose,
			curl,
			ear,
			pricked,
			flat,
			breath,
			reach,
		}) {
			const swell = sin(breath * 1.9)
			trunk.position.y = -0.13 * curl + 0.02 * gait * abs(sin(step * PI * 2))
			trunk.rotation.x = 0.1 + 0.55 * curl + 0.03 * swell
			trunk.rotation.z = 0.05 * gait * sin(step * PI * 2)
			body.scale.set(1 + 0.02 * swell, 1 - 0.01 * swell, 1.08 + 0.03 * swell)
			trunk.rotation.y = turn * 0.18 * (1 - loose)
			head.rotation.set(nod + 0.35 * curl, turn - trunk.rotation.y, tilt)
			for (const { side, lid, white, ear: flap } of eyes) {
				const wide = squint && squint !== side ? 0 : clamp(open)
				white.visible = wide > 0.08
				white.scale.y = max(0.08, wide)
				white.rotation.z = squint ? side * 0.33 : 0
				lid.visible = !white.visible
				const up = side === ear ? pricked : 0
				flap.rotation.set(
					-0.15 - 0.9 * flat + 0.25 * up,
					side * (0.55 - 0.75 * up),
					-side * (0.5 + 0.5 * flat - 0.3 * up) + 0.04 * sin(breath * 0.7 + side),
				)
			}
			for (const { side, shoulder } of arms)
				// Round the tail, or flung wide when there is no tail there to hold.
				shoulder.rotation.set(
					lerp(-1.12, -2.5 * reach, loose),
					0,
					lerp(-side * 0.34, side * (0.9 + 0.5 * reach), loose),
				)
			for (const { side, hip, thigh, foot } of legs) {
				const swing = sin(step * PI * 2 + (side > 0 ? 0 : PI))
				const lift = max(0, cos(step * PI * 2 + (side > 0 ? 0 : PI)))
				hip.position.z = 0.1 * gait * swing
				hip.position.y = 0.27 + 0.07 * gait * lift
				foot.rotation.x = -0.5 * gait * lift
				thigh.scale.y = 1 - 0.25 * curl
				thigh.position.y = -0.054 * curl
			}
			sweepTail(loose, breath)
		},
	}
}

// One hanging print: a pad and four toes, drawn flat on the air.
function pawGeometry() {
	const shape = new THREE.Shape()
	shape.absellipse(0, -0.03, 0.085, 0.07, 0, PI * 2)
	const toes = [
		[-0.095, 0.075],
		[-0.035, 0.125],
		[0.035, 0.125],
		[0.095, 0.075],
	].map(([x, y]) => new THREE.Path().absellipse(x, y, 0.03, 0.04, 0, PI * 2))
	const toeShapes = toes.map((path) => new THREE.Shape(path.getPoints(10)))
	return new THREE.ShapeGeometry([shape, ...toeShapes], 10).rotateX(-PI / 2).rotateY(PI)
}

export function ippoStroll(scene, signal) {
	const { home, perch, field, print: P, bell: B } = IPPO
	const bed = { x: perch.x + IPPO.bed.x, y: perch.y, z: perch.z + IPPO.bed.z }
	const root = new THREE.Group()
	root.name = 'ippo-stroll'
	scene.add(root)
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const figure = ippoFigure()
	root.add(figure.root)

	// The chimney: a lone stack up out of the cloud with a wide cap, his nest on it.
	const stack = new THREE.Group()
	stack.position.set(perch.x, 0, perch.z)
	root.add(stack)
	const clay = own(makeStyleMaterial('terracotta'))
	const stone = own(makeStyleMaterial('sand'))
	const piece = (geometry, material, x, y, z) => {
		const mesh = new THREE.Mesh(own(geometry), material)
		mesh.position.set(x, y, z)
		stack.add(mesh)
		return mesh
	}
	const tall = perch.y - 0.22 - perch.foot
	piece(new THREE.BoxGeometry(1.7, tall, 1.7), clay, 0, perch.foot + tall / 2, 0)
	piece(new THREE.BoxGeometry(2.1, 0.14, 2.1), stone, 0, perch.y - 0.29, 0)
	piece(new THREE.BoxGeometry(perch.half * 2, 0.22, perch.half * 2), stone, 0, perch.y - 0.11, 0)
	const straw = own(makeStyleMaterial('pufferStraw'))
	const nest = piece(
		new THREE.TorusGeometry(0.5, 0.13, 6, 9),
		straw,
		IPPO.bed.x,
		perch.y + 0.08,
		IPPO.bed.z,
	)
	nest.rotation.x = PI / 2
	nest.scale.z = 0.8
	for (let i = 0; i < 9; i++) {
		const a = i * 2.4
		const stalk = piece(
			new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4),
			straw,
			IPPO.bed.x + cos(a) * 0.52,
			perch.y + 0.13 + 0.03 * sin(i * 5),
			IPPO.bed.z + sin(a) * 0.52,
		)
		stalk.rotation.set(PI / 2 + 0.3 * sin(i * 3), 0, a + 0.4)
	}
	// What he has put by for the winter: hazelnuts, each with its pale cap.
	const shell = own(makeStyleMaterial('ammoShaft'))
	const cap = own(makeStyleMaterial('sand'))
	const nuts = Array.from({ length: 11 }, (_, i) => {
		const ring = i < 6 ? 0.15 : i < 10 ? 0.08 : 0
		const a = i * 1.1
		const nut = piece(
			new THREE.SphereGeometry(0.06, 8, 6).scale(1, 1.12, 1),
			shell,
			0.75 + cos(a) * ring,
			perch.y + (i < 6 ? 0.06 : i < 10 ? 0.15 : 0.24),
			-0.8 + sin(a) * ring,
		)
		const top = new THREE.Mesh(
			own(new THREE.SphereGeometry(0.042, 7, 4, 0, PI * 2, 0, PI / 2)),
			cap,
		)
		top.position.y = 0.035
		nut.add(top)
		nut.rotation.set(sin(i * 7) * 0.8, a, cos(i * 3) * 0.8)
		return { nut, y: nut.position.y, hop: -10 }
	})
	// And a goat's bell on a crook of driftwood, which is how he is called to supper.
	const wood = own(makeStyleMaterial('driftwood'))
	const crook = piece(
		new THREE.CylinderGeometry(0.03, 0.04, 0.62, 6),
		wood,
		B.x + 0.14,
		perch.y + 0.31,
		B.z,
	)
	crook.rotation.z = 0.12
	piece(
		new THREE.CylinderGeometry(0.022, 0.028, 0.3, 6).rotateZ(PI / 2),
		wood,
		B.x,
		perch.y + 0.6,
		B.z,
	)
	const bell = new THREE.Group()
	bell.position.set(B.x - 0.1, perch.y + 0.59, B.z)
	stack.add(bell)
	const tin = own(makeStyleMaterial('ammoTip'))
	const cup = new THREE.Mesh(
		own(
			new THREE.LatheGeometry(
				[
					[0.012, 0],
					[0.05, -0.012],
					[0.072, -0.07],
					[0.085, -0.17],
					[0.1, -0.2],
				].map(([r, y]) => new THREE.Vector2(r, y)),
				10,
			),
		),
		tin,
	)
	cup.material.side = THREE.DoubleSide
	bell.add(cup)
	const clapper = new THREE.Mesh(own(new THREE.SphereGeometry(0.024, 6, 5)), wood)
	clapper.position.y = -0.2
	bell.add(clapper)

	// The solids. The chimney stands aside until the walk has put you down, so nobody begins on it.
	const stackSolid = {
		x: AWAY,
		z: perch.z,
		halfX: perch.half,
		halfZ: perch.half,
		bottom: perch.foot,
		height: perch.y,
	}
	const paw = own(pawGeometry())
	const chalk = own(makeStyleMaterial('yours', { flat: true }))
	const prints = Array.from({ length: P.count }, (_, i) => {
		const mesh = new THREE.Mesh(paw, chalk)
		mesh.visible = false
		root.add(mesh)
		const solid = {
			x: AWAY,
			z: AWAY,
			halfX: P.half,
			halfZ: P.half,
			bottom: 0,
			height: 0,
			topOnly: true,
		}
		return { mesh, solid, born: -Infinity, side: i % 2 ? 1 : -1 }
	})
	const solids = [stackSolid, ...prints.map((p) => p.solid)]

	const at = { x: 0, y: 0, z: 0 }
	let t = 0
	let mode // dozing, strolling, nesting, stirred, woken, gone, borne
	let age // seconds in this mode
	let yaw
	let goal // where his feet are taking him, or null for the round he makes when left alone
	let out // on that round: still on the way out
	let stride // metres since the last print
	let step // turns of his gait
	let next // which print he lays next
	let heard // the last knock: when, and on which side of him
	let rung = -10 // when the bell last rang
	let beside = false // you, by the bell, and not yet stepped away
	let who = null // whoever hit him, to look round at
	let fell = 0
	let placed = false
	let first = null // the throw whose knock he has already heard
	const known = new WeakSet() // facts already heard
	const pose = {
		step: 0,
		gait: 0,
		open: 0,
		nod: 0.3,
		turn: 0,
		tilt: 0.12,
		let: 0,
		curl: 0,
		ear: 0,
		pricked: 0,
		flat: 0,
		breath: 0,
		reach: 0,
	}

	function enter(now) {
		mode = now
		age = 0
	}
	function start() {
		Object.assign(at, home)
		yaw = PI / 2 // facing east, out over the air
		goal = null
		out = true
		stride = step = next = fell = 0
		heard = { t: -Infinity, side: 1 }
		who = null
		for (const p of prints) lift(p)
		enter('dozing')
	}
	function lift(p) {
		p.solid.x = p.solid.z = AWAY
		p.mesh.visible = false
		p.born = -Infinity
	}
	const onPerch = (x, z, margin = 0) =>
		abs(x - perch.x) < perch.half + margin && abs(z - perch.z) < perch.half + margin
	const aloft = () => at.x > IPPO.kerb && !onPerch(at.x, at.z)

	function lay() {
		const p = prints[next]
		next = (next + 1) % prints.length
		p.born = t
		Object.assign(p.solid, {
			x: at.x,
			z: at.z,
			height: at.y,
			bottom: at.y - P.thick,
		})
		p.mesh.position.set(
			at.x + cos(yaw) * 0.1 * p.side,
			at.y + 0.012,
			at.z - sin(yaw) * 0.1 * p.side,
		)
		p.mesh.rotation.y = yaw
		p.mesh.visible = true
	}

	let ears = null // where the listener stands
	function sound(id, how = {}, gain = 1) {
		if (!ears) return
		const dx = at.x - ears.x
		const dz = at.z - ears.z
		const far = hypot(dx, dz, at.y - ears.y)
		const spatial = {
			gain: gain / (1 + (far / 12) ** 2),
			pan: (dx * cos(ears.yaw) - dz * sin(ears.yaw)) / max(1, far),
		}
		onBus('world', () => playSound(id, { ...how, spatial }))
	}
	function ring() {
		if (t - rung < 0.25) return
		rung = t
		for (const n of nuts) n.hop = t + 0.05 * abs(sin(n.y * 90))
		if (!ears) return
		const dx = perch.x - ears.x
		const dz = perch.z - ears.z
		const far = hypot(dx, dz, perch.y - ears.y)
		const spatial = {
			gain: 1 / (1 + (far / 14) ** 2),
			pan: (dx * cos(ears.yaw) - dz * sin(ears.yaw)) / max(1, far),
		}
		onBus('world', () => playSound('ippo.bell', { spatial }))
	}

	// A knock in his sleep. On the chimney it is supper, on the landing it is home, and anywhere
	// else in his air it is simply somewhere to go.
	function knock(x, z) {
		if (mode !== 'dozing' && mode !== 'strolling' && mode !== 'nesting') return
		if (hypot(x - at.x, z - at.z) > IPPO.hears) return
		const supper = onPerch(x, z, 1.2)
		const landing = x < IPPO.kerb + 0.6
		if (supper) ring()
		if (supper && mode === 'nesting') return
		if (landing && mode === 'dozing') return
		const side = sin(wrap(atan2(x - at.x, z - at.z) - yaw)) < 0 ? -1 : 1
		heard = { t, side }
		goal = supper
			? { ...bed }
			: landing
				? { ...home }
				: {
						x: clamp(x, field.x0, field.x1),
						y: home.y,
						z: clamp(z, field.z0, field.z1),
					}
		if (mode !== 'strolling') enter('strolling')
	}

	function walkTo(to, dt) {
		const dx = to.x - at.x
		const dz = to.z - at.z
		const far = hypot(dx, dz)
		if (far < 0.12) return true
		const turn = wrap(atan2(dx, dz) - yaw)
		yaw += clamp(turn, -IPPO.turnRate * dt, IPPO.turnRate * dt)
		// He does not stride off sideways: the less he faces it, the shorter the step.
		const go = IPPO.pace * max(0.15, cos(min(PI / 2, abs(turn)))) * dt
		const pace = min(go, far)
		at.x += sin(yaw) * pace
		at.z += cos(yaw) * pace
		at.y += (to.y - at.y) * min(1, pace / far)
		step += pace / 0.62
		stride += pace
		if (stride >= IPPO.stride && aloft()) {
			stride = 0
			lay()
			sound('ball.bounce', { small: true, rate: 0.7 }, 0.35)
		}
		return false
	}

	function advance(dt, player) {
		age += dt
		const near = hypot(player.x - home.x, player.z - home.z) < IPPO.near
		if (mode === 'dozing') {
			yaw += clamp(wrap(PI / 2 - yaw), -dt, dt)
			if (age > IPPO.doze && near) {
				// Somebody left on the chimney is fetched, in his fashion.
				goal = onPerch(player.x, player.z) && player.grounded ? { ...bed } : null
				out = true
				enter('strolling')
			}
		} else if (mode === 'strolling') {
			if (t - heard.t < IPPO.prick) return
			const to = goal ?? (out ? { ...IPPO.turn, y: home.y } : home)
			if (!walkTo(to, dt)) return
			if (to.x === home.x && to.z === home.z) {
				Object.assign(at, home)
				goal = null
				enter('dozing')
			} else if (onPerch(to.x, to.z)) {
				goal = null
				enter('nesting')
			} else if (goal) {
				// Nothing here after all. He stands a moment and goes home.
				goal = null
				out = false
				heard = { t: t + 0.6, side: 0 }
			} else out = false
		} else if (mode === 'nesting') {
			if (age > IPPO.nest && near) {
				goal = { ...home }
				enter('strolling')
			}
		} else if (mode === 'stirred') {
			if (age > IPPO.stir) enter(onPerch(at.x, at.z) ? 'nesting' : 'dozing')
		} else if (mode === 'woken') {
			const W = IPPO.woken
			const drop = age - (W.on + W.down + W.back + W.beat)
			if (drop > 0) {
				if (!fell) sound('you.fall', {}, 1.2)
				fell = 0.5 * T.gravity * drop * drop
				if (fell > IPPO.deep) enter('gone')
			}
		} else if (mode === 'gone') {
			if (age > IPPO.gone) {
				Object.assign(at, home)
				yaw = PI / 2
				fell = 0
				sound('you.gust', {}, 0.9)
				enter('borne')
			}
		} else if (mode === 'borne' && age > IPPO.borne) {
			goal = null
			out = true
			enter('dozing')
		}
	}

	function draw(dt, player) {
		const W = IPPO.woken
		pose.breath = t
		const k = 1 - Math.exp(-9 * dt)
		const want = {
			gait: 0,
			open: 0,
			nod: 0.32,
			turn: 0,
			tilt: 0.12,
			let: 0,
			curl: 0,
			pricked: 0,
			flat: 0,
			reach: 0,
		}
		let rise = 0
		let lean = 0
		let shown = true
		const toYou = wrap(atan2(player.x - at.x, player.z - at.z) - yaw)
		if (mode === 'dozing') want.curl = 0.25
		else if (mode === 'nesting') {
			want.curl = 1
			want.nod = 0.55
		} else if (mode === 'strolling') {
			const listening = t - heard.t < IPPO.prick
			want.gait = listening ? 0.25 : 1
			want.pricked = t - heard.t < IPPO.prick + 0.5 ? 1 : 0
			pose.ear = heard.side
			want.nod = 0.26 + 0.05 * sin(t * 1.1)
			want.tilt = 0.14 * sin(t * 0.8)
		} else if (mode === 'stirred') {
			// One eye, and a long look down the nose.
			const u = bump(age / IPPO.stir)
			want.open = u > 0.2 ? 0.39 : 0
			want.turn = clamp(toYou, -2.05, 2.05) * ease(u * 3)
			want.nod = -0.035
			want.tilt = -0.04 * Math.sign(toYou)
			want.flat = 0.5 * u
			want.curl = onPerch(at.x, at.z) ? 0.8 : 0.25
		} else if (mode === 'woken') {
			const down = age - W.on
			const back = down - W.down
			const beat = back - W.back
			const drop = beat - W.beat
			want.open = age > 0.12 ? 1.15 : 0
			// The feet have not heard yet, and step a little faster for a few paces.
			want.gait = down < 0 ? 1 : back < 0 ? 0.35 : 0
			if (down < 0) step += dt * 3.4
			else if (back < 0) step += dt * 1.2
			want.nod = down < 0 ? 0 : back < 0 ? 0.95 : beat < 0 ? 0.12 : -0.035
			want.turn = back < 0 ? 0 : clamp(toYou, -2.72, 2.72)
			want.tilt = 0
			want.flat = back < 0 ? 0 : 1
			want.let = back < 0 ? 0 : 1
			want.reach = beat < 0 ? 0.3 : 1
			// The beat: he stretches up a hand's breadth, as if that might help.
			if (beat > 0 && drop < 0) rise = 0.07 * ease(beat / 0.15)
			if (drop > 0) lean = min(0.5, drop * 1.2)
		} else if (mode === 'gone') shown = false
		else if (mode === 'borne') {
			// Asleep again before the wind has him half-way, flat on his back with his tail in his arms.
			const u = ease(age / IPPO.borne)
			rise = -14 * (1 - u) ** 2 + 1.1 * bump(u) * (1 - u)
			lean = -1.35 * (1 - ease((age - IPPO.borne * 0.72) / (IPPO.borne * 0.28)))
			want.curl = 0.5
			want.nod = 0.5
		}
		for (const key of Object.keys(want)) pose[key] = lerp(pose[key], want[key], k)
		// What a start is: at once, not eased.
		if (mode === 'woken' && age > 0.12 && age < 0.3) pose.open = 1.15
		pose.step = step
		figure.root.visible = shown
		figure.root.position.set(at.x, at.y - fell + rise, at.z)
		figure.root.rotation.set(lean, yaw, 0, 'YXZ')
		pose.squint = mode === 'stirred' ? (toYou < 0 ? -1 : 1) : 0
		figure.draw(pose)

		for (const p of prints) {
			if (p.born === -Infinity) continue
			const left = P.lasts - (t - p.born)
			if (left <= 0) {
				lift(p)
				continue
			}
			// Before it goes it shivers and thins, so nobody is dropped without notice.
			const going = 1 - clamp(left / P.warn)
			const fresh = ease((t - p.born) / 0.12)
			p.mesh.scale.setScalar(1.5 * fresh * (1 - 0.55 * going * going))
			p.mesh.position.y = p.solid.height + 0.012 + 0.02 * going * sin(t * 38 + p.side)
		}
		const swing = bump((t - rung) / B.rest) * sin((t - rung) * 17) * 0.5
		bell.rotation.z = swing
		clapper.position.x = -swing * 0.1
		for (const n of nuts) n.nut.position.y = n.y + 0.14 * bump((t - n.hop) / 0.36)
	}

	signal.addEventListener(
		'abort',
		() => {
			figure.dispose()
			root.removeFromParent()
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)
	start()
	draw(0, { x: home.x, z: home.z + 3 })

	return {
		solids,
		reset: start,
		// Is it a print or the chimney under these feet? The walk remembers no such footing, so a
		// fall, a save or a fight begun out here puts you back on the landing you left.
		bears: (p) =>
			solids.some(
				(o) =>
					abs(p.y - o.height) < 0.3 &&
					abs(p.x - o.x) <= o.halfX + 0.05 &&
					abs(p.z - o.z) <= o.halfZ + 0.05,
			),
		// After every small step of the walk: the ball that finds him, and the knocks he hears.
		ball(sim) {
			for (const fact of sim.facts) {
				if (known.has(fact)) continue
				known.add(fact)
				if (fact.kind !== 'bounce' && fact.kind !== 'wall') continue
				// Only the first knock of a throw: what the ball strikes on its way home is no summons.
				const thrown = sim.balls.find((ball) => ball.id === fact.ball)
				if (!thrown || thrown.owner !== 'you' || still(first, thrown)) continue
				first = throwOf(thrown)
				knock(fact.x, fact.z)
			}
			const b = yourBall(sim.balls)
			if (!b || b.bounced || mode === 'gone' || mode === 'borne' || mode === 'woken') return
			if (hypot(b.x - at.x, b.y - (at.y + IPPO.middle), b.z - at.z) > IPPO.body + T.ballRadius)
				return
			who = sim.player
			first = throwOf(b)
			sound('gaban.hit', { rate: 1.5 }, 0.8)
			enter(aloft() ? 'woken' : 'stirred')
			goal = null
			// The same ball comes back off his coat to the glove.
			const hand = sim.hand()
			const time = 0.7
			b.vx = clamp((hand.x - b.x) / time, -19, 19)
			b.vz = clamp((hand.z - b.z) / time, -19, 19)
			b.vy = clamp((hand.y - b.y) / time + (T.ballGravity * time) / 2, -8, 8)
			b.gravity = T.ballGravity
			b.bounced = true
			b.turnedAt = sim.t
			b.rest = T.linger - time - 0.4
		},
		update(dt, player) {
			if (!placed) {
				// Only once you stand somewhere does the chimney take its place.
				placed = true
				stackSolid.x = perch.x
			}
			if (!dt) return
			ears = player
			t += dt
			// The bell answers a hand as well as a ball, once each time you step up to it.
			const bx = perch.x + B.x
			const bz = perch.z + B.z
			const off = hypot(player.x - bx, player.z - bz)
			if (off > B.reach + 0.2) beside = false
			else if (!beside && off < B.reach && player.grounded && abs(player.y - perch.y) < 0.3) {
				beside = true
				ring()
				knock(bx, bz)
			}
			advance(dt, player)
			draw(dt, who && mode === 'woken' ? who : player)
		},
		get state() {
			return {
				bell: bell.rotation.z,
				mode,
				age,
				at: { ...at },
				yaw,
				goal,
				prints: prints.filter((p) => p.born > -Infinity).length,
			}
		},
	}
}
