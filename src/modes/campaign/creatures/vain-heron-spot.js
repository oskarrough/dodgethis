import * as THREE from 'three'
import { bump, wrap } from './motion.js'
import { admiring, aimed, blend, offended, risen, standing } from './vain-heron-poses.js'

// Dip your ball in the ink at Heltborg's gate, carry it to the Baths and drop it in the vain Heron's
// pool, and the ink is on his bill from the moment he picks it up to fling it back. The Heron on the
// causeway can't be rid of such a spot fast enough. This one bends to his reflection, stops dead, looks
// at it from one side and then the other, and finds that it is magnificent.
//
// From then on he neither strikes at the water nor stalks about in it. He bends to admire it and comes
// up to be admired, and wherever you stand he holds his head so that you see that side. A clean ball in
// his water washes it off. He looks for it, and then he has to fling your ball back all the same.
//
// It runs as an errand does (`run` in vain-heron.js), and is a function of its age and of the turn of
// his head that shows you the spot, so Studio can scrub it.

const { sin, exp, PI } = Math
const { smoothstep: ease, clamp, lerp } = THREE.MathUtils

// In seconds from when he is back at the water.
const DEAD = 0.6 // he sees it
const ONE = 1.5 // from one side
const OTHER = 2.5 // from the other
const AGAIN = 3.45 // and from the first again, to be sure
export const FOUND = 4.2 // it is magnificent, and up he comes to show you
const SHOWN = FOUND + 0.75

// Then, over and over.
const SHOW = 3.6 // held up for you
const BOW = 1.1
const GAZE = 6 // seconds bent over it
const RISE = 0.8
const ROUND = SHOW + BOW + GAZE + RISE

const broadside = 1.2 // how far his bill points away from you, in radians
const furthest = 1.7 // and how far round he can turn his head for it
const behind = 1.6 // past here, on his plain side, he would sooner swing it the other way round

// The side towards the open court, from where he stands. The one bearing he cannot show it to is then
// over the wall.
export const spotSide = ({ yaw }) => (wrap(-PI / 4 - yaw) > 0 ? 1 : -1)

// The turn of his head that shows you the spot. `last` is the turn he has now, which he keeps to until
// you are well round the back of him.
export function showing(place, at, side, last) {
	const bearing = side * wrap(Math.atan2(at.x - place.x, at.z - place.z) - place.yaw)
	const wait = last === null ? 0 : side * last > 0 ? 0.2 : -0.2
	const round = bearing < wait - behind ? bearing + 2 * PI : bearing
	return side * clamp(round - broadside, -furthest, furthest)
}

// He follows you, but a head like that is not to be hurried.
export const easeTurn = (from, to, dt) =>
	from + clamp((to - from) * (1 - exp(-6 * dt)), -4 * dt, 4 * dt)

const proud = { x: 0.06, y: 2.94, z: 0.36 }
const tall = { ...risen, coil: 0, head: proud, tip: aimed(proud, -0.1) }
const start = { x: 0, y: 1.02, z: 1.04 }
const struck = { ...admiring, head: start, tip: aimed(start, 0.5), turn: 0, cock: 0 }
const near = { x: 0, y: 0.88, z: 1.14 }
const cheek = (side) => ({
	...admiring,
	head: near,
	tip: aimed(near, 0.44),
	turn: -0.62 * side,
	cock: 0.42 * side,
	glance: 0.8 * side,
})

// `fresh` if he has yet to find it.
export const planSpot = ({ stand, yaw, pose, side, fresh }) => ({
	kind: 'spot',
	stand,
	yaw,
	turns: [],
	pose,
	pride: pose.affront?.pride ?? 0,
	side,
	fresh,
})

// Held up to you, and then admired, with that side still towards you.
function flaunt(side, age, turn) {
	const u = age % ROUND
	const up = u < SHOW + BOW ? 1 - ease(u, SHOW, SHOW + BOW) : ease(u, ROUND - RISE, ROUND)
	const held = { ...tall, turn, cock: 0.12 * side * bump((u - 0.9) / 1.8), glance: 0.7 * side }
	const sway = 0.09 * sin(((u - SHOW - BOW) / GAZE) * 2 * PI) * (1 - up)
	const bent = { ...admiring, turn: turn + sway, cock: 0.24 * side }
	return { pose: blend(bent, held, up), pride: lerp(0.2, 1, up) }
}

export function spotPose({ side, fresh, pose: found, pride: ruffled }, age, turn) {
	let pose = found
	let pride = ruffled
	const then = (next, begin, end) => {
		if (age > begin) pose = blend(pose, next, ease(age, begin, end))
	}
	const bristle = (to, begin, end) => {
		pride = lerp(pride, to, ease(age, begin, end))
	}
	if (!fresh) {
		// He knows all about it, and goes straight back to it.
		const now = flaunt(side, age + SHOW + BOW, turn)
		then(now.pose, 0, 0.8)
		bristle(now.pride, 0, 0.8)
		return offended(pose, pride)
	}
	then({ ...admiring, turn: -0.12, cock: 0.1 }, 0, DEAD)
	bristle(0.1, 0, DEAD)
	then(struck, DEAD, DEAD + 0.1)
	bristle(1, DEAD, DEAD + 0.12)
	then(cheek(side), ONE, ONE + 0.4)
	bristle(0.3, ONE, ONE + 0.5)
	then(cheek(-side), OTHER, OTHER + 0.4)
	then(cheek(side), AGAIN, AGAIN + 0.3)
	const now = flaunt(side, Math.max(0, age - SHOWN), turn)
	then(now.pose, FOUND, SHOWN)
	bristle(now.pride, FOUND, FOUND + 0.4)
	return offended(pose, pride)
}

// The loss of it takes exactly as long as the two looks he gives any other ball, to `away`, so that the
// fling comes no later for it.
const sunk = { x: 0.08, y: 2.1, z: 0.48 }
const crushed = { ...standing, coil: 0.6, head: sunk, tip: aimed(sunk, 0.95), mope: 1 }

export function bereftPose({ lost: side, pose: found, pride: ruffled, away }, age, gaze) {
	let pose = found
	const then = (next, begin, end) => {
		if (age > begin) pose = blend(pose, next, ease(age, begin, end))
	}
	then(cheek(side), 0, 0.45)
	then(cheek(-side), 0.8, 1.05)
	then(cheek(side), 1.25, 1.45)
	// It is not there. He looks up at you as if you might have it.
	then({ ...crushed, turn: 0.75 * gaze, cock: 0.14 * side }, 1.65, 2.15)
	const slow = 0.05 * sin(5 * (age - 2.15)) * ease(age, 2.15, 2.3)
	pose = { ...pose, turn: pose.turn + slow * (1 - ease(age, away - 0.2, away)) }
	return { pose, pride: ruffled * (1 - ease(age, 0, 0.5)) }
}
