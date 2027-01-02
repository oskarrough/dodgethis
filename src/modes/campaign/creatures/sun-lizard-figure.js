import * as THREE from 'three'
import { clamp } from './motion.js'
import { figureParts } from './figure-parts.js'

// The sun lizard: a flat teal wedge of a body, a heavy brow, and a russet tail that is only ever on loan.
// It faces +z. `tail` hangs on the trunk, or lies wherever `loose` puts it when it has come off.

const SIZE = 1.5
const TALL = 0.05 // from the stone to the middle of him, lying down
const RUMP = -0.16
export const RUMP_AT = RUMP * SIZE // in metres, when he lies at home
const JOINTS = 7
const JOINT = 0.064
const sides = [-1, 1]

// A faceted tube along z from sections of [z, radius].
function hull(sections) {
	const geometry = new THREE.LatheGeometry(
		sections.map(([z, r]) => new THREE.Vector2(r, z)),
		7,
	)
	geometry.rotateX(Math.PI / 2)
	const flat = geometry.toNonIndexed()
	geometry.dispose()
	flat.computeVertexNormals()
	return flat
}

export function sunLizardFigure() {
	const { part, dispose } = figureParts()
	const root = new THREE.Group()
	root.name = 'sun-lizard'
	root.rotation.order = 'YXZ'
	root.scale.setScalar(SIZE)
	const trunk = new THREE.Group()
	root.add(trunk)
	part(
		hull([
			[-0.18, 0],
			[-0.17, 0.044],
			[-0.07, 0.08],
			[0.05, 0.082],
			[0.11, 0.054],
			[0.15, 0.042],
			[0.16, 0],
		]),
		'seaTeal',
		trunk,
	).scale.y = 0.62
	// Worn scutes down the spine.
	for (let i = 0; i < 4; i++)
		part(new THREE.ConeGeometry(0.017, 0.03, 4), 'godmodeDeep', trunk, 0, 0.054, 0.08 - i * 0.055)

	const head = new THREE.Group()
	head.position.set(0, 0.012, 0.14)
	head.rotation.order = 'ZYX'
	trunk.add(head)
	part(
		hull([
			[-0.03, 0],
			[-0.02, 0.048],
			[0.04, 0.068],
			[0.11, 0.04],
			[0.135, 0.012],
			[0.14, 0],
		]),
		'seaTeal',
		head,
	).scale.y = 0.68
	const eyes = sides.map((side) => {
		const brow = part(new THREE.BoxGeometry(0.03, 0.014, 0.05), 'godmodeDeep', head)
		brow.position.set(side * 0.042, 0.049, 0.045)
		brow.rotation.z = -side * 0.35
		const eye = part(new THREE.SphereGeometry(0.02, 8, 6), 'cream', head)
		eye.position.set(side * 0.053, 0.028, 0.056)
		part(new THREE.SphereGeometry(0.012, 6, 5), 'ink', eye, side * 0.011, 0, 0.005)
		return eye
	})

	const legs = [-1, 1].flatMap((end) =>
		sides.map((side) => {
			const leg = part(new THREE.CylinderGeometry(0.013, 0.018, 1, 5), 'seaTeal', root)
			const foot = part(new THREE.BoxGeometry(0.036, 0.012, 0.05), 'godmodeDeep', root)
			return { end, side, leg, foot }
		}),
	)

	const tail = new THREE.Group()
	const joints = []
	for (let i = 0, at = tail; i < JOINTS; i++) {
		const joint = new THREE.Group()
		joint.position.z = i ? -JOINT : 0
		at.add(joint)
		const wide = 0.042 * (1 - i / JOINTS) + 0.004
		const bone = new THREE.CylinderGeometry(wide, wide - 0.006, JOINT * 1.08, 6)
		bone.rotateX(-Math.PI / 2).translate(0, 0, -JOINT / 2)
		part(bone, i % 2 ? 'skimmerIvory' : 'skimmerFur', joint)
		joints.push((at = joint))
	}

	const hip = new THREE.Vector3()
	const toe = new THREE.Vector3()
	const up = new THREE.Vector3(0, 1, 0)
	return {
		root,
		tail,
		dispose,
		// `press` lifts him on his arms, `stride` walks, `hot` is the diagonal pair he holds off the stone
		// (-1, 0 or 1) and `wag` bends each joint of the tail.
		draw({
			along,
			out,
			up: high,
			yaw,
			pitch,
			spin,
			press,
			stride,
			pace,
			hot,
			nod,
			look,
			turn,
			shut,
			wag,
		}) {
			root.position.set(out, high, along)
			root.rotation.set(pitch, yaw, 0)
			root.rotateY(spin)
			const tall = TALL + 0.055 * press
			trunk.position.y = tall
			trunk.rotation.x = -0.28 * press
			// His tail stays level behind him, clear of the stone.
			if (tail.parent === trunk) tail.rotation.x = 0.28 * press
			trunk.rotation.y = 0.16 * pace * Math.sin(stride)
			head.rotation.set(nod, look, turn)
			for (const eye of eyes) eye.scale.y = 1 - 0.9 * clamp(shut)
			for (const { end, side, leg, foot } of legs) {
				const pair = end * side
				const swing = Math.sin(stride + (pair > 0 ? 0 : Math.PI))
				const lift = Math.max(0, Math.cos(stride + (pair > 0 ? 0 : Math.PI))) * pace
				const cool = Math.max(0, hot * pair)
				hip.set(side * 0.045, tall + end * 0.02 * press, end * 0.095)
				toe.set(
					side * (0.09 + 0.03 * cool),
					0.008 + 0.03 * lift + 0.05 * cool,
					end * 0.115 + 0.045 * swing * pace,
				)
				foot.position.copy(toe)
				foot.rotation.y = side * 0.5
				leg.position.addVectors(hip, toe).multiplyScalar(0.5)
				toe.sub(hip)
				leg.scale.y = toe.length()
				leg.quaternion.setFromUnitVectors(up, toe.normalize())
			}
			joints.forEach((joint, i) => joint.rotation.set(0, wag(i), 0))
		},
		wear() {
			trunk.add(tail)
			tail.position.set(0, 0, RUMP)
			tail.rotation.set(0, 0, 0)
			tail.scale.setScalar(1)
		},
		// On the stone by itself, in the space he is drawn in.
		drop({ along, high, yaw, roll }) {
			root.parent.add(tail)
			tail.position.set(0, TALL * 0.75 * SIZE + high, along)
			tail.rotation.set(0, yaw, roll)
			tail.scale.setScalar(SIZE)
		},
	}
}
