import * as THREE from 'three'
import { bump } from './motion.js'
import { admiring, aimed, blend, offended, risen, standing } from './vain-heron-poses.js'

// Once you have beaten Heltborg the vain Heron puts up with you, and when you come back after a real
// absence he finds a use for you. He is not glad to see you. He is glad to be seen. One eye comes up from
// the water, goes back to it as if it had found nothing there, and then he rises with every feather on
// end and combs a wing with his bill, for anybody who might be looking. In the middle of a stroke he
// stops to make sure that somebody is.
//
// If you are, he shows you his better side and goes back to the water well satisfied. If you are not, all
// his feathers fall, and he waits. Look round at him then and he has never been doing anything but this.
//
// It runs as an errand does (`run` in vain-heron.js), and is a function of its age and of when you were
// `seen` to be watching, so Studio can scrub it.

const { sin, cos, abs, min, max, floor } = Math
const { smoothstep: ease, clamp, lerp } = THREE.MathUtils

// In seconds. One eye comes up at 0, then
const LOOKED = 0.85 // back to the water
const UP = 1.35 // up he comes
const COMB = 2 // out goes a wing, and his bill to the shoulder of it
const STROKES = 2.45
const STROKE = 0.6
const STILL = STROKES + 2.5 * STROKE // half way down the third stroke
const GLANCE = STILL + 0.12 // only his eye slides round to you
export const CHECK = GLANCE + 0.5 // and then his head
const SURE = 0.35 // seconds of looking at you before he believes it
const DROP = 1.1 // seconds without you before his feathers fall
export const PATIENCE = 5 // and before he gives you up
// From the moment he is sure of you.
const SHOW = 0.45
const BOW = 2.2
const DOWN = 3.2

const tall = { x: 0.06, y: 2.98, z: 0.34 }
const grand = { ...risen, coil: 0, head: tall, tip: aimed(tall, -0.22) }
const sunk = { x: 0.08, y: 2.2, z: 0.44 }
const crushed = { ...standing, coil: 0.6, head: sunk, tip: aimed(sunk, 0.75), mope: 1 }

// He holds one wing out to the side and draws his bill along it, `down` it from 0 at the shoulder to 1 at
// the tip. The eyes look the way the bill does, so with his bill out to the side you can still see one.
function combing({ side, heading, yours }, down) {
	const out = lerp(-0.4, 0.68, down)
	// Over towards you at the shoulder, or his bill would go through his neck.
	const clear = 0.3 * yours * (1 - down)
	const head = {
		x: out * sin(heading) + clear * cos(heading),
		y: 2.74 - 0.3 * down,
		z: 0.4 + out * cos(heading) - clear * sin(heading),
	}
	return {
		...standing,
		lunge: 0.45,
		head,
		tip: aimed(head, 0.72 - 0.56 * down),
		arch: 0.45,
		turn: heading,
		glance: -yours, // intent on his feathers
		spread: { side, heading, raise: 0.3, out: 1 },
	}
}

// How far the end of his bill is from the nearer wall with his head turned by `turn`, or less than 0
// if it is in it. Places are in metres from where he settles.
function room({ x, z, yaw }, turn, pool, reach = 1.95) {
	const at = yaw + turn
	return min(pool.east - (x + reach * sin(at)), z + reach * cos(at) - pool.north)
}

// Which wing, and which way to hold it: broadside on to you, where the walls allow.
function wingFor(place, gaze, pool) {
	let best = null
	for (const side of [-1, 1])
		for (let far = 1.15; far <= 2.4; far += 0.05) {
			const heading = side * far
			const cramped = max(0, 0.15 - room(place, heading, pool, 2.35))
			const cost = 9 * cramped + abs(abs(heading - gaze) - 0.95)
			if (!best || cost < best.cost) best = { side, heading, cost, yours: gaze < heading ? -1 : 1 }
		}
	return best
}

// `gaze` is the turn of his head towards you as he begins. `best` gives the turn that shows you his
// better side, if he has settled which that is.
export function planPreen({ stand, yaw, pose, pool, gaze, best }) {
	const place = { x: stand.x, z: stand.z, yaw }
	return {
		kind: 'preen',
		stand,
		yaw,
		turns: [],
		pose,
		pride: pose.affront?.pride ?? 0,
		wing: wingFor(place, gaze, pool),
		// His better side is the one there is room to show.
		better:
			best ??
			((gaze) =>
				room(place, gaze + 1.25, pool) > room(place, gaze - 1.25, pool)
					? gaze + 1.25
					: gaze - 1.25),
	}
}

// `seen` is his age when he was sure of you, or null for as long as he is not.
export const preenOver = (age, seen) =>
	seen === null ? age >= CHECK + PATIENCE + 1.2 : age >= seen + DOWN
export const sure = (age, watching) => age >= CHECK + SURE && watching && age < CHECK + PATIENCE

export function preenPose(plan, age, gaze, seen = null) {
	const { side, heading, yours } = plan.wing
	let pose = plan.pose
	let pride = plan.pride
	const then = (next, start, stop) => {
		if (age > start) pose = blend(pose, next, ease(age, start, stop))
	}
	const bristle = (to, start, stop) => {
		pride = lerp(pride, to, ease(age, start, stop))
	}
	// Bent over the water he can only spare you an eye.
	then({ ...admiring, turn: clamp(gaze, -0.6, 0.6), cock: 0.34 * (gaze < 0 ? -1 : 1) }, 0, 0.3)
	then(admiring, LOOKED, LOOKED + 0.3)
	bristle(0, 0, 0.6)
	then(grand, UP, UP + 0.5)
	bristle(1.15, UP, UP + 0.35)
	const n = clamp((age - STROKES) / STROKE, 0, 2.5)
	// Down slowly and back quickly, and each harder than the last.
	const part = n % 1
	const down = part < 0.7 ? ease(part, 0, 0.7) : 1 - ease(part, 0.7, 1)
	then(combing(plan.wing, down * (0.86 + 0.07 * floor(n))), COMB, STROKES)
	if (age > GLANCE)
		pose = { ...pose, glance: yours * lerp(-1, 1, ease(age, GLANCE, GLANCE + 0.14)) }
	// Caught with his bill in his feathers, he has only his head to turn.
	const watching = { ...grand, turn: gaze, cock: 0.16 * side }
	then(watching, CHECK, CHECK + 0.16 + 0.07 * abs(heading - gaze))
	if (age > CHECK) {
		const fallen = CHECK + DROP
		const before = seen === null ? age : min(age, seen)
		const k = ease(before, fallen, fallen + 0.35)
		const back = seen === null ? 0 : ease(age, seen, seen + 0.2)
		const low = k * (1 - back)
		pose = blend(pose, { ...crushed, turn: 0.7 * gaze }, low)
		pride *= 1 - low
	}
	if (seen === null) {
		const given = CHECK + PATIENCE
		then(admiring, given, given + 1.2)
		return offended(pose, pride)
	}
	// This side. You may look at it for as long as you like, up to about a second and a half.
	const shown = { ...grand, turn: plan.better(gaze), cock: 0.1 * bump((age - seen - 1) / 0.9) }
	then(shown, seen + SHOW, seen + SHOW + 0.45)
	then(admiring, seen + BOW, seen + DOWN)
	bristle(0, seen + BOW, seen + DOWN)
	return offended(pose, max(0, pride))
}

// Studio's clip: you are looking the other way when he checks, and then you are not.
const TURNED = CHECK + 2.6
export const preenClip = {
	end: TURNED + DOWN + 0.4,
	seen: TURNED,
	markers: [
		{ t: UP, kind: 'arrive' },
		{ t: CHECK, kind: 'look' },
		{ t: TURNED, kind: 'look' },
	],
}
