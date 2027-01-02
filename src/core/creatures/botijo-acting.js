import * as T from './measures.js'
import { clamp, easeOver as ease } from './motion.js'

// How Botijo carries himself in a fight. He feels nothing at all, as he would be the first to tell you.
// His lids and his brow know better, and so does the bail, which is loose in its lugs. Whatever happens
// gets as far as his eyes, and then he shuts the lids on it. The scene is the one described in
// tinaja-acting.js, and any instant can be asked for in any order.
//
// Until he has won he can still be hit, so nothing moves but his face and a tremor in the bail. He never
// rolls round on his foot: that is Tinaja's.
const { sin, cos, exp, abs, atan2, hypot, PI } = Math
const rest = {
	bail: 0, // radians it has swung up and over, about the end that stays in its lug
	tip: 0, // radians it has tipped back, with both ends in their lugs
	loose: 0, // 1 once the other end is out, and held back far enough to pass behind his mouth
	lean: 0, // radians over the edge of the foot
	toward: 0, // which edge: 0 is the front
	stretch: 0, // how much taller he makes himself
	land: 0, // 1 once he has dropped out of an unfinished hop
	// His face, in the same words as Tinaja's.
	bow: 0,
	brow: 0,
	bend: 0,
	cock: 0,
	open: 1,
	lid: 0,
	cheek: 0,
	wink: 0,
	pupil: 0,
	x: 0,
	y: 0,
}

const HANG = 2.55 // where the hoop meets his shoulder, and can fall no further

// Seconds after the hit. The camera has turned to him by 0.6 at the latest. In an ordinary knockout
// the replay cuts in at about 1.18 and runs to about 1.58. So he leaves the bail hanging for as long
// as you are there to see it, and puts it right in the replay.
export const POP = 0.44
export const CLAP = 0.7
export const TOSS = 1.24
const THROWN = TOSS + 0.03
const CLICK = 1.45

function bailAt(age) {
	if (age < POP) return 0.03 * ease(age, 0.28, 0.1) * abs(sin(70 * (age - POP)))
	if (age < CLAP) {
		// It springs out, and gathers speed once it is over the top.
		const k = (age - POP) / (CLAP - POP)
		return HANG * (0.35 * k + 0.65 * k ** 3)
	}
	if (age < THROWN) return HANG - 0.35 * exp(-9 * (age - CLAP)) * abs(sin(14 * (age - CLAP)))
	if (age < CLICK) return HANG * (1 - (age - THROWN) / (CLICK - THROWN))
	return 0.12 * exp(-16 * (age - CLICK)) * abs(sin(32 * (age - CLICK)))
}

// He draws himself up as if it were nothing. One end of the bail springs out of its lug, and the whole
// hoop goes over his head and knocks against his shoulder, where it hangs like an earring. He keeps
// perfectly still. Much later, one sharp toss sends it back.
function pride(age) {
	const proud = ease(age, 0.1, 0.25)
	const back = 0.04 * proud
	const aside = 0.11 * sin(PI * clamp((age - TOSS) / 0.16))
	return {
		...modesty(age),
		bail: bailAt(age),
		loose: ease(age, POP - 0.02, 0.05) * (1 - ease(age, CLICK - 0.04, 0.04)),
		lean: hypot(back, aside),
		toward: atan2(aside, -back),
		stretch: 0.06 * proud,
		land: ease(age, 0, 0.13),
	}
}

function mixer(pose) {
	return (target, k) => {
		if (k) for (const key in target) pose[key] += (target[key] - pose[key]) * k
	}
}

// Oh, it was nothing. He closes his eyes on the compliment. They fly open when the bail goes, and close
// again as if it hadn't. Last of all one of them opens, to see whether you are impressed. The replay
// stops on that.
const PEEK = 1.38
function modesty(age) {
	const pose = { ...rest }
	const mix = mixer(pose)
	const shut = { open: 2.2, lid: 0.74, pupil: 0, brow: 0.08, bend: 0.12, x: 0, y: 0 }
	mix({ open: 2.2, pupil: 0.9, brow: 0.04 }, ease(age, 0, 0.07))
	mix(shut, ease(age, 0.16, 0.12))
	mix({ open: 2.5, lid: 0, pupil: 0.8, y: 1 }, ease(age, POP + 0.02, 0.05))
	mix(shut, ease(age, CLAP + 0.06, 0.12))
	mix(
		{ open: 2.9, lid: 0.3, wink: -1, cock: -0.7, brow: 0.05, bend: 0, pupil: 1.15 },
		ease(age, PEEK, 0.12),
	)
	return pose
}

// Taking aim: a cold eye, there before the coil has fairly begun and unchanged until the ball is gone.
const aiming = { open: 2.5, lid: 0.42, bend: -0.16, brow: -0.01, pupil: 1.1 }
// He crouches until the ball leaves him (`jarPose` in sim.js), and his bail is drawn back like the arm of a
// catapult. It stays back until the ball leaves him, and then it swings home and rattles.
const COCKED = 1.15
function tipAt({ t, windup, beat, before }) {
	if (before) return 0 // Studio's Before, until Oskar has compared them
	if (windup > 0) return COCKED * ease(T.windup - windup, 0, 0.3)
	const age = t - (beat?.spitAt ?? -Infinity)
	return age < 1 ? COCKED * exp(-13 * age) * cos(24 * age) : 0
}
const HOME = 0.4 // seconds before his next warning that he is composed again

function guard({ t, windup, beat, ball = [0, 0], hand = [0, 0], aimed = 0, fallen }) {
	const pose = { ...rest }
	const mix = mixer(pose)
	if (windup > 0) {
		mix(aiming, ease(T.windup - windup, 0, 0.12))
		return pose
	}
	const { spitAt, next = Infinity, missAt, popAt, catchAt, throwAt, crackAt } = beat ?? {}
	const over = (at, time = 0.14) => (at === undefined ? 0 : ease(t, at, time))
	const composing = ease(t, next - HOME, 0.3)
	if (beat) {
		// His eyes go after the ball. The rest of him has no idea there is one.
		mix(aiming, 1)
		mix(
			{ lid: 0.25, bend: 0, x: clamp(ball[0] / 0.35, -1, 1), y: clamp(ball[1] / 0.3, -1, 1) },
			over(spitAt, 0.12),
		)
		if (catchAt !== undefined && next - catchAt > 0.8) worry(mix, pose, t - catchAt, hand, aimed)
		else if (missAt !== undefined && next - missAt > 0.8) pique(mix, t - missAt)
		else mix(rest, Math.max(over(catchAt), over(missAt), over(popAt)))
		mix(rest, Math.max(over(throwAt), over(crackAt), composing))
	}
	if (fallen) {
		const later = [spitAt, catchAt].filter((at) => at > fallen.at)
		const cut = later.length ? ease(t, Math.min(...later), 0.1) : 0
		unmoved(mix, t - fallen.at, fallen.look, (1 - cut) * (1 - composing))
	}
	return pose
}

// You caught it. His eyes go to your glove, and for a moment they are perfectly round. Then he lowers the
// lids and takes an interest in something over there. Aim at him and he has to look at you after all.
// The bail chatters throughout.
function worry(mix, pose, age, glove, aimed) {
	mix(
		{
			open: 2.6,
			lid: 0,
			pupil: 0.75,
			brow: 0.07,
			bend: 0.22,
			x: clamp(glove[0] / 0.35, -1, 1),
			y: -0.6,
		},
		ease(age, 0, 0.07),
	)
	mix({ x: 0, y: 0 }, ease(age, 0.2, 0.1))
	const calm = ease(age, 0.55, 0.16)
	mix({ open: 2.4, lid: 0.36, pupil: 1, x: -1, brow: 0.05, bend: 0.34 }, calm)
	mix({ x: 0, lid: 0.1, pupil: 0.8, open: 2.5, bend: 0.36 }, calm * aimed)
	const ring = 0.13 * exp(-6 * age) + 0.022 * ease(age, 0.4, 0.2)
	pose.bail = ring * abs(sin(31 * age))
}

// It missed. One hard look at you, with a twitch in the lid. Then he closes his eyes and lifts his brow:
// he had meant it to go there.
function pique(mix, age) {
	mix({ open: 2.3, lid: 0, bend: 0, brow: 0.04, pupil: 0.8, x: 0, y: 0 }, ease(age, 0.08, 0.08))
	const twitch =
		0.16 * abs(sin(24 * (age - 0.62))) * ease(age, 0.62, 0.02) * (1 - ease(age, 0.86, 0.02))
	mix({ open: 2.6, lid: 0.3 + twitch, bend: -0.36, brow: -0.01, pupil: 1.1 }, ease(age, 0.36, 0.1))
	mix({ open: 2.2, lid: 0.74, bend: 0.12, brow: 0.08, pupil: 0 }, ease(age, 1.25, 0.16))
}

// One of the others has gone to pieces. Only his eyes go to look. They come back to you rather rounder.
function unmoved(mix, age, [bearing, rise], k) {
	if (age > 1.9) return
	const now = k * (1 - ease(age, 1.6, 0.3))
	const there = { x: Math.sign(bearing) * clamp(abs(bearing) / 0.35), y: clamp(rise / 0.3, -1, 0) }
	mix(
		{ ...there, open: 2.3, lid: 0.12, pupil: 1, brow: 0.04, bend: 0.1 },
		now * ease(age, 0.1, 0.1),
	)
	mix(
		{ x: 0, y: 0, open: 2.5, lid: 0, pupil: 0.8, bend: 0.32, brow: 0.06 },
		now * ease(age, 0.8, 0.1),
	)
}

export const botijoAct = (scene) => ({
	...(scene.beat?.hitAt === undefined ? guard(scene) : pride(scene.t - scene.beat.hitAt)),
	tip: tipAt(scene),
})
