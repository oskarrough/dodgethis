import * as THREE from 'three'
import { heronPose } from './heron.js'
import { wrap } from './motion.js'
import { aloof, blend, offended, risen, standing, tucked } from './vain-heron-poses.js'

// How the vain Heron leaves, as long as you have not beaten Heltborg and so are nobody he need put up
// with. He comes up from the water and holds your eye. Then he tucks in his bill, turns his back on you,
// and walks out through a seam like the one the flock comes in by. It opens flat against the north wall,
// so that the stone hides whatever of him has gone through.
//
// It is planned once and is then a function of its age, so Studio can scrub it. Nothing you do hurries it.
// Places are in metres from where he settles, with the ground he stands on at 0.

const { abs, max, sqrt, ceil, floor, PI } = Math
const { smoothstep: ease, lerp } = THREE.MathUtils

const rise = 0.7 // seconds to come up from the water
const beat = 1.4 // and to look at you, once he is up
const tuck = 0.5
const opening = 1.2 // the seam stands open this long before he goes in, as at Heltborg
const closing = 0.8
const speed = 0.95 // m/s
const start = 0.5 // seconds to reach it
const stride = PI / 1.05 // radians a metre
const tail = 1.3 // metres of him behind his feet
const proud = 0.12 // metres the seam stands off the wall
const upright = { ...risen, coil: 1 }

const walked = (s) =>
	s <= 0 ? 0 : s < start ? (speed * s * s) / (2 * start) : speed * (s - start / 2)
const timeFor = (d) =>
	d < (speed * start) / 2 ? sqrt((2 * start * d) / speed) : d / speed + start / 2

// `place` and `pose` are how it finds him. `struck` is when and where his bill last met the water, by the
// age of the exit, or null.
export function planExit({ place, pose, struck, pool }) {
	const hold = rise + beat
	const by = wrap(PI - place.yaw)
	const turn = hold + tuck
	const walk = turn + 0.6 + 0.5 * abs(by)
	const wall = place.z - pool.north
	const through = walk + timeFor(max(0, wall - proud - 0.6)) // his breast is at the seam
	const gone = walk + timeFor(wall + tail)
	return {
		place,
		pose,
		pride: pose.affront?.pride ?? 0,
		struck,
		by,
		hold,
		turn,
		open: walk - opening,
		walk,
		through,
		gone,
		end: gone + closing,
		seam: { x: place.x, z: pool.north + proud },
	}
}

export const exitPlace = ({ place, by, turn, walk }, age) => ({
	x: place.x,
	z: place.z - walked(age - walk),
	yaw: place.yaw + by * ease(age, turn, walk),
})

export const seamOpen = ({ open, gone }, age) =>
	ease(age, open, open + 1.05) * (1 - ease(age, gone + 0.12, gone + closing))

// `gaze` is the turn of his head towards you.
export function exitPose({ pose, pride, by, hold, turn, walk }, age, gaze) {
	pose = blend(pose, { ...upright, turn: gaze, cock: 0.2 }, ease(age, 0, rise))
	// Caught in the middle of a step, he puts the foot down first.
	const caught = pose.stride || 0
	if (caught)
		pose = { ...pose, stride: lerp(caught, 2 * PI * ceil(caught / (2 * PI)), ease(age, 0, 0.45)) }
	if (age > hold) pose = blend(pose, tucked, ease(age, hold, turn))
	if (age > turn && age < walk && abs(by) > 0.05) {
		const k = (age - turn) / (walk - turn)
		const planted = 1 - ease(k, 0, 0.2) * (1 - ease(k, 0.8, 1))
		pose = { ...pose, coil: pose.coil * planted, stride: 2 * PI * ease(k, 0, 1) }
	}
	if (age > walk) {
		const step = stride * walked(age - walk)
		const going = {
			...standing,
			...heronPose({ stride: step, reach: 3, attackAt: null, downAt: null }, 0),
		}
		// The bill goes in first.
		pose = {
			...blend(pose, { ...going, ...aloof(going.head, 0) }, ease(age, walk, walk + 0.6)),
			stride: step,
		}
	}
	return offended(pose, lerp(pride, 0.8, ease(age, 0.2, rise)))
}

// His last footfall on the way out: which foot, and when it came down.
export function lastStep({ walk }, age) {
	const n = floor((stride * walked(age - walk)) / PI)
	return n < 1 ? null : { side: n % 2 ? 1 : -1, at: walk + timeFor((n * PI) / stride) }
}
