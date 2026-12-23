import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { clamp } from './motion.js'

// The Copycat's body: a round thing of brown hide on two stub feet, with a paddle for each arm, two
// eyes that can grow as big as saucers and one heavy brow over them. The stiff crest of bark on top
// carries its mood, so that you can read it from behind or a long way off. It faces +z and stands
// 0.96 m tall with the crest up. It has no neck: the face slides round the body to look at you.

const { sin, cos, PI, sqrt, max } = Math
const { lerp } = THREE.MathUtils
const RADIUS = 0.3
const FOOT = 0.065
const HIP = 0.12
const sides = [-1, 1]

// How it stands with nothing on its mind. Angles in radians, lengths in metres.
export const standing = {
	y: 0, // off the ground, feet and all
	rise: 0, // the body off its feet, as on tiptoe
	lean: 0, // forward, over the feet
	roll: 0, // to its right
	down: 0, // 1 when it lies or sits on the ground, its feet in the air
	squash: 1,
	swell: 1, // bigger all round
	crest: 0.35, // 0 stands straight up, 1.4 streams behind, -1.5 hangs over the eyes
	fold: 0, // a bend half way up the crest
	look: 0, // the face round the body, to its left
	open: 0.85, // the eyes
	gaze: [0, 0], // the pupils, across and up, from -1 to 1
	brow: 0.4, // lifted off the eyes, up to 1
	bend: 0.35, // 1 has the inner ends up, and the whole brow pleading
	arms: [0.35, 0.35], // from the sides, up to PI over its head
	swing: [0, 0], // the arms, forward and round
	reach: 0, // 1 has the shoulders round in front, side by side
	feet: [
		[0, 0, 0], // forward, up, toes down
		[0, 0, 0],
	],
}

export function copycatFigure() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat = false) =>
		(materials[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const part = (geometry, role, parent, x = 0, y = 0, z = 0, flat = false) => {
		const mesh = new THREE.Mesh(own(geometry), material(role, flat))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	// A slab with its corners struck off, wider at one end than the other.
	const slab = (wide, narrow, length, thick) => {
		const shape = new THREE.Shape()
			.moveTo(-wide / 2, 0)
			.lineTo(wide / 2, 0)
			.lineTo(narrow / 2, length * 0.82)
			.lineTo(narrow * 0.12, length)
			.lineTo(-narrow / 2, length * 0.88)
			.closePath()
		return new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(
			0,
			0,
			-thick / 2,
		)
	}

	const root = new THREE.Group()
	root.name = 'copycat'
	const body = new THREE.Group()
	root.add(body)
	const hide = [
		[0, -0.31],
		[0.13, -0.3],
		[0.23, -0.24],
		[0.29, -0.13],
		[RADIUS, 0],
		[0.285, 0.11],
		[0.235, 0.21],
		[0.15, 0.28],
		[0, 0.31],
	].map(([r, y]) => new THREE.Vector2(r, y))
	part(new THREE.LatheGeometry(hide, 12), 'driftwood', body)
	// The belly is worn pale, which tells its front from its back. It lies on the hide's own facets.
	const worn = hide.slice(1, 5).map(({ x, y }) => new THREE.Vector2(x + 0.006, y - 0.004))
	part(new THREE.LatheGeometry(worn, 4, -PI / 3, (2 * PI) / 3), 'sand', body)

	const face = new THREE.Group()
	body.add(face)
	const eyes = sides.map((side) => {
		const eye = new THREE.Group()
		const turn = side * 0.31
		eye.position.set(sin(turn) * 0.288, 0.075, cos(turn) * 0.288)
		eye.rotation.set(-0.16, turn, 0, 'YXZ')
		face.add(eye)
		const disc = (radius, depth) =>
			new THREE.CylinderGeometry(radius, radius, depth, 14).rotateX(PI / 2)
		part(disc(0.088, 0.03), 'ink', eye, 0, 0, 0, true)
		part(disc(0.073, 0.036), 'cream', eye, 0, 0, 0.004, true)
		return { side, eye, pupil: part(disc(0.036, 0.02), 'ink', eye, 0, 0, 0.02, true) }
	})
	const brows = sides.map((side) => {
		const hinge = new THREE.Group()
		face.add(hinge)
		// The halves overlap in the middle, so a bent brow stays one stroke.
		const stroke = part(new THREE.BoxGeometry(0.2, 0.058, 0.075), 'ink', hinge, side * 0.085)
		stroke.rotation.y = side * 0.3
		return { side, hinge }
	})

	const crest = new THREE.Group()
	crest.position.set(0, 0.27, -0.02)
	body.add(crest)
	const tip = new THREE.Group()
	tip.position.y = 0.13
	crest.add(tip)
	part(slab(0.13, 0.17, 0.16, 0.045), 'terracotta', crest)
	part(slab(0.17, 0.08, 0.2, 0.04), 'terracotta', tip, 0, -0.012)
	for (const side of sides) {
		const splinter = part(
			slab(0.08, 0.05, 0.21, 0.035),
			'terracotta',
			crest,
			side * 0.05,
			0,
			-0.012,
		)
		splinter.rotation.z = -side * 0.42
	}

	const arms = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.265, 0.03, 0)
		shoulder.rotation.order = 'XZY'
		body.add(shoulder)
		part(slab(0.075, 0.125, 0.25, 0.05).rotateX(PI), 'driftwood', shoulder)
		return shoulder
	})

	const feet = sides.map((side) => {
		const foot = new THREE.Group()
		root.add(foot)
		part(new THREE.BoxGeometry(0.13, FOOT, 0.2), 'terracotta', foot, 0, FOOT / 2, 0.035)
		const leg = part(new THREE.CylinderGeometry(0.04, 0.045, 1, 7), 'driftwood', root)
		return { side, foot, leg }
	})

	const shadow = part(new THREE.CircleGeometry(0.29, 18), 'courtShade', root, 0, 0.02, 0, true)
	shadow.rotation.x = -PI / 2

	const planted = new THREE.Vector3()
	const carried = new THREE.Vector3()
	const hip = new THREE.Vector3()
	const up = new THREE.Vector3(0, 1, 0)
	const along = new THREE.Vector3()

	return {
		root,
		draw(pose) {
			const { y, rise, lean, roll, down, squash, swell, reach } = pose
			const wide = swell / sqrt(squash)
			const tall = swell * squash
			const height = FOOT + 0.31 * tall
			// Upright it leans from the feet, and lying down it rolls about its own middle.
			body.position.set(
				-sin(roll) * height * (1 - down),
				y + lerp(height * cos(lean) * cos(roll) + rise, 0.3, down),
				sin(lean) * height * (1 - down),
			)
			body.rotation.set(lean, 0, roll)
			body.scale.set(wide, tall, wide)

			face.rotation.y = pose.look
			const open = max(0.05, pose.open)
			for (const { eye, pupil } of eyes) {
				eye.scale.set(0.82 + 0.3 * open, open * 1.12, 1)
				pupil.position.x = 0.03 * pose.gaze[0]
				pupil.position.y = 0.03 * pose.gaze[1]
			}
			for (const { side, hinge } of brows) {
				// It rides on the eyes when they are open, and leaves them altogether when it lifts.
				const lift = 0.115 + 0.07 * open + 0.1 * pose.brow
				const back = 0.285 - 0.42 * max(0, lift - 0.13)
				hinge.position.set(0, lift + 0.035 * pose.bend, back)
				hinge.rotation.z = -side * 0.5 * pose.bend
			}
			crest.rotation.x = -pose.crest
			tip.rotation.x = -pose.fold
			arms.forEach((arm, i) => {
				arm.position.set(sides[i] * (0.265 - 0.1 * reach), 0.03 - 0.06 * reach, 0.21 * reach)
				arm.rotation.set(-pose.swing[i], 0, sides[i] * pose.arms[i])
			})

			body.updateMatrix()
			feet.forEach(({ side, foot, leg }, i) => {
				const [forward, lift, toes] = pose.feet[i]
				planted.set(side * HIP, y + lift, forward)
				carried.set(side * HIP, -0.36 + lift, forward + 0.03).applyMatrix4(body.matrix)
				foot.position.copy(planted).lerp(carried, down)
				foot.rotation.set(toes + lean * down, 0, roll * down)
				hip.set(side * HIP * 0.8, -0.16, 0).applyMatrix4(body.matrix)
				along.copy(hip).sub(foot.position)
				leg.position.copy(foot.position).addScaledVector(along, 0.5)
				leg.scale.y = max(0.01, along.length())
				leg.quaternion.setFromUnitVectors(up, along.normalize())
			})
			shadow.scale.setScalar(clamp(1 - 0.35 * y, 0.4))
		},
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
