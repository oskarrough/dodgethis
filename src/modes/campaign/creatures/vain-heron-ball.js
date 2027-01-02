import * as THREE from 'three'
import T from '../tune.js'
import { heronPose } from './heron.js'
import {
	admiring,
	aimed,
	bill,
	blend,
	offended,
	risen,
	standing,
	tucked,
} from './vain-heron-poses.js'
import { wrap } from './motion.js'
import { bereftPose } from './vain-heron-spot.js'

// What the vain Heron does about a ball in his pool. He looks at it, and at you, then takes it up by
// the end of his bill, holds it well away from himself, and flings it back at the spot where you
// stood when it landed. One that lies too far off gets the two looks and nothing more. If you call it
// home before he has done with it, he is left with a look for you alone.
//
// An errand is planned once and is then a function of its age, so Studio can scrub it. Places are in
// metres from where he settles, with the ground he stands on at 0.

const { sin, cos, atan2, hypot, abs, max, exp, PI } = Math
const { smoothstep: ease, clamp, lerp } = THREE.MathUtils

const closest = 1.1 // metres from his feet: nearer than this, he could not get his bill to it
const furthest = 3.1
const afloat = T.ballRadius + 0.02 // the height of its middle as it bobs
const grip = 0.07 // how far the ball's middle lies beyond the end of his bill
export const aloft = 2.2 // seconds, time enough for you to run back
export const bristling = 0.8 // how far his feathers stand up over it

// At arm's length, like something the cat brought in.
const stretched = { x: 0.1, y: 2.5, z: 0.68 }
const disgusted = {
	...standing,
	coil: 1,
	head: stretched,
	tip: aimed(stretched, 0.1),
	cock: 0.32,
	seethe: 1,
}
const dipped = { x: 0.08, y: 2.1, z: 0.5 }
const wound = { ...standing, coil: 1, head: dipped, tip: aimed(dipped, 0.6) }
const thrown = { x: 0.06, y: 2.9, z: 0.3 }
const tossed = { ...standing, coil: 1, head: thrown, tip: aimed(thrown, -0.95) }
const upright = { ...risen, coil: 1 }

function stab(reach) {
	const pose = heronPose({ stride: 0, reach, attackAt: 0, downAt: null }, 0.84)
	const lifted = ({ x, y, z }) => ({ x, y: y + afloat - 0.03, z })
	// He picks it up. Nothing is stuck and nothing shudders.
	return {
		...standing,
		...pose,
		stuck: 0,
		stuckAge: 0,
		head: lifted(pose.head),
		tip: lifted(pose.tip),
	}
}

export const fromBird = ({ x, z, yaw }, at) => ({
	x: x + cos(yaw) * at.x + sin(yaw) * at.z,
	y: at.y,
	z: z + cos(yaw) * at.z - sin(yaw) * at.x,
})

// The end of his bill, and `beyond` it, wherever his head is turned.
export function billEnd({ head, tip, turn }, beyond = 0) {
	const k = 1 + beyond / bill
	const dx = (tip.x - head.x) * k
	const dz = (tip.z - head.z) * k
	return {
		x: head.x + dx * cos(turn) + dz * sin(turn),
		y: head.y + (tip.y - head.y) * k,
		z: head.z + dz * cos(turn) - dx * sin(turn),
	}
}

// How far round he must turn his head to see it. Behind him, he looks round by the front.
export function towards(place, at) {
	return clamp(wrap(atan2(at.x - place.x, at.z - place.z) - place.yaw), -2.3, 2.3)
}

// Where a ball that came down at `from` comes to rest, and whether he can take it from there.
export function settleBall(from, stand, pool) {
	let x = clamp(from.x + 0.05 * from.vx, pool.west + 0.45, pool.east - 0.2)
	let z = clamp(from.z + 0.05 * from.vz, pool.north + 0.2, pool.south - 0.4)
	const dx = x - stand.x
	const dz = z - stand.z
	const d = hypot(dx, dz)
	if (d < closest) {
		// The rings he stands in the middle of carry it out from between his feet.
		x = stand.x + (d > 0.05 ? (dx / d) * closest : 0)
		z = stand.z + (d > 0.05 ? (dz / d) * closest : closest)
	}
	return { x, z, near: d <= furthest }
}

export function bobAt(from, to, age) {
	const k = 1 - exp(-4 * age)
	return {
		x: lerp(from.x, to.x, k),
		y: lerp(from.y, afloat + 0.014 * (1 + sin(3.4 * age)), ease(age, 0, 0.14)),
		z: lerp(from.z, to.z, k),
	}
}

const turning = (angle) => (abs(angle) < 0.05 ? 0 : 0.35 + 0.3 * abs(angle))

// The facing nearest to `spot` that keeps an outstretched bill clear of the two walls. Over the lip,
// at 0, there is always room.
function facing(stand, spot, pool) {
	const wanted = atan2(spot.x - stand.x, spot.z - stand.z)
	const length = 2.6
	for (let k = 1; k > 0; k -= 0.05) {
		const yaw = wanted * k
		if (
			stand.x + sin(yaw) * length < pool.east - 0.15 &&
			stand.z + cos(yaw) * length > pool.north + 0.15
		)
			return yaw
	}
	return 0
}

// `kind` is 'fetch', 'snub' for a ball too far off, or 'stare' when there is no ball any more.
// `stand` is where he stands and the way he faces there by habit; `yaw` and `pose` are how the errand
// finds him. `lost` is the side of his bill the ball has just washed the ink from, if there was any and
// he was fond of it (vain-heron-spot.js).
export function planErrand({ kind, stand, yaw, pose, ball, spot, pool, lost = 0 }) {
	const notice = kind === 'stare' ? 0 : 1.3
	const away = notice + (kind === 'fetch' ? 1.35 : 1.8)
	const pride = pose.affront?.pride ?? 0
	const plan = { kind, stand, pose, pride, ball, notice, away, yaw, lost }
	if (kind !== 'fetch') {
		const home = away + turning(stand.yaw - yaw)
		const turns = [{ from: yaw, to: stand.yaw, start: away, end: home }]
		return { ...plan, turns, home, end: home + 1 }
	}
	const down = atan2(ball.x - stand.x, ball.z - stand.z)
	const out = facing(stand, spot, pool)
	const poise = away + max(0.45, turning(down - yaw))
	const pick = poise + 0.4
	const lift = pick + 0.12
	const swing = lift + 0.3
	const show = swing + max(0.4, turning(out - down))
	const hold = show + 0.45
	const wind = hold + 0.8
	const whip = wind + 0.32
	const calm = whip + 0.6
	const home = calm + turning(stand.yaw - out)
	return {
		...plan,
		stab: stab(hypot(ball.x - stand.x, ball.z - stand.z)),
		turns: [
			{ from: yaw, to: down, start: away, end: poise },
			{ from: down, to: out, start: swing, end: show },
			{ from: out, to: stand.yaw, start: calm, end: home },
		],
		poise,
		pick,
		lift,
		show,
		hold,
		wind,
		whip,
		release: whip + 0.14,
		calm,
		home,
		end: home + 0.9,
	}
}

// All his turns go round by way of the lip, as in his routine.
export function errandPlace({ stand, turns, yaw }, age) {
	for (const { from, to, start, end } of turns)
		if (age > start) yaw = lerp(from, to, ease(age, start, end))
	return { x: stand.x, z: stand.z, yaw }
}

function glare(place, ball) {
	const head = { x: 0.08, y: 2.45, z: 0.42 }
	const far = max(0.3, hypot(ball.x - place.x, ball.z - place.z) - head.z)
	return {
		...standing,
		coil: 1,
		head,
		tip: aimed(head, atan2(head.y - afloat, far)),
		turn: towards(place, ball),
		cock: -0.25,
		seethe: 1,
	}
}

// `gaze` is the turn of his head towards you.
export function errandPose(plan, age, gaze) {
	const { kind, notice, away, turns, home, end } = plan
	let pose = plan.pose
	const then = (next, start, stop) => {
		if (age > start) pose = blend(pose, next, ease(age, start, stop))
	}
	let { pride } = plan
	if (plan.lost) ({ pose, pride } = bereftPose(plan, age, gaze))
	else {
		if (kind !== 'stare') then(glare(errandPlace(plan, age), plan.ball), 0, 0.5)
		then({ ...upright, turn: gaze, cock: 0.2 }, notice, notice + 0.45)
	}
	if (kind === 'fetch') {
		const { poise, pick, lift, show, hold, wind, whip, calm } = plan
		then(tucked, away, away + 0.45)
		then(plan.stab, poise, pick)
		then(tucked, lift, lift + 0.5)
		// He would sooner not be touching it.
		then({ ...disgusted, turn: 0.03 * sin(26 * age) }, show, hold)
		then(wound, wind, whip)
		then(tossed, whip, whip + 0.18)
		then(upright, whip + 0.3, calm)
	}
	then(admiring, home, end)
	for (const { from, to, start, end: stop } of turns) {
		if (age <= start || age >= stop || abs(to - from) < 0.05) continue
		const k = (age - start) / (stop - start)
		const planted = 1 - ease(k, 0, 0.2) * (1 - ease(k, 0.8, 1))
		pose = { ...pose, coil: pose.coil * planted, stride: 2 * PI * ease(k, 0, 1) }
	}
	// Caught in the middle of a step, he puts the foot down first.
	const { stride } = plan.pose
	if (stride && age < 0.45) pose = { ...pose, stride: lerp(stride, 2 * PI, ease(age, 0, 0.45)) }
	const up = plan.lost ? away : notice
	return offended(pose, lerp(pride, bristling, ease(age, up, up + 0.5)))
}

// The ball from the moment he has it until he lets go.
export function ballInBill(plan, age, bobbing) {
	const at = fromBird(errandPlace(plan, age), billEnd(errandPose(plan, age, 0), grip))
	const k = ease(age, plan.pick, plan.lift)
	return {
		x: lerp(bobbing.x, at.x, k),
		y: max(T.ballRadius + 0.01, lerp(bobbing.y, at.y, k)),
		z: lerp(bobbing.z, at.z, k),
	}
}

export function planLob(from, to, time) {
	return {
		from,
		time,
		vx: (to.x - from.x) / time,
		vy: (to.y - from.y) / time + 0.5 * T.ballGravity * time,
		vz: (to.z - from.z) / time,
	}
}

export const lobAt = ({ from, vx, vy, vz }, t) => ({
	x: from.x + vx * t,
	y: from.y + vy * t - 0.5 * T.ballGravity * t * t,
	z: from.z + vz * t,
})
