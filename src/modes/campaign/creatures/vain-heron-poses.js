import * as THREE from 'three'
import { createHeron, heronPose } from './heron.js'

// The attitudes the vain Heron strikes in the Baths, for his routine (vain-heron.js) and for what he
// does about your ball (vain-heron-ball.js).

const { sin, cos, max, hypot } = Math
const { lerp } = THREE.MathUtils

export const bill = 1.65

export const aimed = (head, pitch, yaw = 0) => ({
	x: head.x + bill * cos(pitch) * sin(yaw),
	y: head.y - bill * sin(pitch),
	z: head.z + bill * cos(pitch) * cos(yaw),
})

export const standing = {
	...heronPose(createHeron(0, 0, 0), 0),
	arch: 0,
	turn: 0,
	cock: 0,
	glance: 0,
	// What he does while he holds it (vain-heron-life.js).
	dote: 0,
	tower: 0,
	seethe: 0,
	mope: 0,
}

// Feet planted, neck arched over and the long bill a hand's breadth above the water.
const low = { x: 0, y: 0.92, z: 1.12 }
export const admiring = {
	...standing,
	coil: 1,
	lunge: 1,
	body: { x: 0, y: 1.36, z: -0.02 },
	head: low,
	tip: aimed(low, 0.49),
	arch: 0.5,
	// One eye to the water.
	turn: 0.22,
	cock: -0.28,
	dote: 1,
}

// Upright again, bill nearly level, so that what he caught can run out of the end of it.
const high = { x: 0.1, y: 2.72, z: 0.5 }
export const risen = { ...standing, head: high, tip: aimed(high, 0.2, 0.1), tower: 1 }

// Drawn in, with the bill hanging. He can turn about like this without touching either wall.
const drawnIn = { x: 0.06, y: 2.25, z: 0.36 }
export const tucked = { ...standing, coil: 1, head: drawnIn, tip: aimed(drawnIn, 1.2) }

// Chin drawn in and nose in the air, which also keeps the bill out of the wall when he gets there.
export function aloof({ x, y, z }, nod) {
	const head = { x, y, z: z - 0.25 + nod }
	return { head, tip: aimed(head, 0.12) }
}

const between = (a, b, k) => ({
	x: lerp(a.x, b.x, k),
	y: lerp(a.y, b.y, k),
	z: lerp(a.z, b.z, k),
})

const moods = ['dote', 'tower', 'seethe', 'mope']
const blended = ['coil', 'lunge', 'stuck', 'arch', 'turn', 'cock', 'glance', ...moods]

// Halfway between two poses, with the bill kept to its length.
export function blend(a, b, k) {
	if (k <= 0) return a
	if (k >= 1) return b
	const head = between(a.head, b.head, k)
	const tip = between(a.tip, b.tip, k)
	const d = { x: tip.x - head.x, y: tip.y - head.y, z: tip.z - head.z }
	const stretch = bill / (hypot(d.x, d.y, d.z) || 1)
	const pose = {
		...b,
		stuckAge: max(a.stuckAge, b.stuckAge),
		body: between(a.body, b.body, k),
		head,
		tip: { x: head.x + d.x * stretch, y: head.y + d.y * stretch, z: head.z + d.z * stretch },
	}
	for (const key of blended) pose[key] = lerp(a[key], b[key], k)
	const out = lerp(a.spread?.out ?? 0, b.spread?.out ?? 0, k)
	if (out) pose.spread = { ...(b.spread ?? a.spread), out }
	return pose
}

export const offended = (pose, pride) => ({
	...pose,
	// Feathers up as after a blow, without the blow (creatures/blow.js).
	affront: { age: 9, shove: 0, whip: 0, pride, back: { x: 0, z: 0 }, force: 0, y: 0 },
})
