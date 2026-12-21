// How Tinaja feels about her last spit. `beat` is one exchange as the timeline remembers it
// (`spitAt`, `next` warning, then `missAt`, `popAt`, `catchAt`, `throwAt`, `crackAt`, `hitAt`), so any
// instant can be asked for in any order. `ball` and `hand` are where she would have to look:
// [bearing, elevation] in radians from her face. `aimed` is 1 while you are looking straight at her.
//
// The clay is round, so `spin` never moves it from where a throw lands. `lean` does. Keep it under
// three degrees or so until she has won, when nothing can hit her any more.
const { sin, exp, PI } = Math
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const ease = (t, from, time) => {
	const k = clamp((t - from) / time)
	return k * k * (3 - 2 * k)
}
// A blow at `age` 0, ringing down like fired clay: quick, dry and soon over.
const rattle = (age, speed = 44, fade = 9) => (age > 0 ? exp(-age * fade) * sin(age * speed) : 0)
const rest = {
	lean: 0, // radians over the edge of the foot
	toward: 0, // which edge: 0 is the one facing you
	spin: 0,
	bow: 0, // metres the face sinks down the belly
	brow: 0, // metres it lifts
	bend: 0, // radians: positive worries, negative glowers
	open: 1, // height of the eyes
	wink: 0, // 1 shuts one of them
	pupil: 0,
	x: 0, // gaze, -1 to 1
	y: 0,
	droop: 0, // radians they sag outwards
	land: 0, // 1 once she has dropped out of an unfinished hop
}

const HOLD = 0.5 // she keeps her back to you while the blow rocks her
const HOME = 0.4 // seconds before her next warning that she starts to compose herself
const minds = ({ missAt, next }) => missAt !== undefined && next - missAt > 1.45
// Struck once she had turned far enough that the crack is somewhere she can't see.
const behind = (beat) =>
	minds(beat) && beat.throwAt === undefined && beat.crackAt - beat.missAt > 0.8

function feel({ t, windup, beat, ball = [0, 0], hand = [0, 0], aimed = 0 }) {
	const pose = { ...rest }
	// The warning is the jar you have always known, unless the round is already hers.
	if (!beat || (windup > 0 && beat.hitAt === undefined)) return pose
	const mix = (target, k) => {
		if (k) for (const key in target) pose[key] += (target[key] - pose[key]) * k
	}
	const { spitAt, next, missAt, side, popAt, catchAt, throwAt, crackAt, hitAt } = beat
	const over = (at, time = 0.14) => (at === undefined ? 0 : ease(t, at, time))
	const watch = {
		x: clamp(ball[0] / 0.35, -1, 1),
		y: clamp(ball[1] / 0.3, -1, 1),
		spin: clamp(ball[0], -0.6, 0.6) * 0.7,
	}
	mix({ ...watch, open: 1.75, pupil: 1, brow: 0.07 }, over(spitAt, 0.12))
	if (hitAt !== undefined) {
		gloat(mix, pose, t - hitAt)
		return pose
	}
	// In a crowd there may be no time to mind. Then she doesn't.
	if (catchAt !== undefined && next - catchAt > 1) dread(mix, pose, t - catchAt, hand, aimed)
	else if (minds(beat)) sulk(mix, (behind(beat) ? Math.min(t, crackAt) : t) - missAt, side)
	else mix(rest, Math.max(over(catchAt), over(missAt), over(popAt)))
	// Your throw and her own next warning both cut her short. She is never late for either.
	let cracked = over(crackAt)
	if (behind(beat)) {
		const spare = next - HOME - crackAt - HOLD
		if (spare >= 0.4) {
			cracked = 0
			affront(mix, pose, t - crackAt, Math.min(0.8, spare))
		} else cracked = ease(t, crackAt + HOLD, 0.14)
	}
	mix(rest, Math.max(over(throwAt), cracked, ease(t, next - HOME, 0.32)))
	return pose
}

// It is in your glove. She follows it down there and only then, still bowed over it, looks up at
// you. From there it is between the two of you: aim, and she shuts her eyes and waits for it;
// look elsewhere, and one eye opens to see what is keeping you.
function dread(mix, pose, age, glove, aimed) {
	const x = clamp(glove[0] / 0.35, -1, 1)
	mix(
		{ spin: 0, lean: 0.05, bow: 0.2, brow: 0.1, open: 2.8, pupil: 1, x, y: -1 },
		ease(age, 0, 0.1),
	)
	mix({ brow: 0.2, bend: 0.45, open: 3.3, x: 0, y: 1, droop: 0.75 }, ease(age, 0.16, 0.28))
	const dare = ease(age, 0.46, 0.1)
	mix({ wink: 1, brow: 0.12, bend: 0.32, open: 3.1, y: 0.4, droop: 0.15 }, dare)
	mix(
		{ lean: -0.05, bow: 0.3, brow: 0, bend: 0.24, open: 0.3, pupil: 0, droop: -0.65 },
		dare * aimed,
	)
}

// It went past you. She is a moment late looking back, finds you still there, and turns her
// shoulder on you. She always faces you underneath, so walking round her doesn't help.
function sulk(mix, age, side) {
	mix({ x: 0, y: 0, spin: 0, open: 2, brow: 0.12 }, ease(age, 0.28, 0.1))
	mix({ open: 0.7, brow: -0.02, bend: -0.22, pupil: 0 }, ease(age, 0.5, 0.12))
	let turned = 0
	for (let i = 0; i < 3; i++) turned += ease(age, 0.6 + i * 0.14, 0.11) / 3
	mix({ spin: -side * 2.4, droop: 0.35 }, turned)
}

// In the back! She stops dead until the clay is quiet, then grinds round to see who would do such
// a thing. Her eyes are on you before the rest of her is, and narrow once she has you in front.
function affront(mix, pose, age, time) {
	mix({ open: 2.6, pupil: 1, brow: 0.16, bend: 0, y: 0 }, ease(age, 0, 0.08))
	mix({ spin: 0 }, ease(age, HOLD, time))
	mix({ x: clamp(-pose.spin / 0.35, -1, 1) }, ease(age, 0, 0.08))
	mix({ open: 1.9, brow: 0.02, bend: -0.32, droop: 0.5 }, ease(age, HOLD + time * 0.55, time * 0.4))
}

// It hit you. She drops out of her hop, rocks back, very nearly goes over, clatters home, and
// looks to either side in case somebody saw.
function gloat(mix, pose, age) {
	mix({ x: 0, y: 0, spin: 0, land: 1, open: 2.4, brow: 0.17, pupil: 1 }, ease(age, 0, 0.13))
	mix({ open: 0.3, pupil: 0, brow: 0.12, bend: 0.3 }, ease(age, 0.2, 0.12))
	const fright = ease(age, 0.52, 0.07)
	mix({ open: 2.9, pupil: 1, brow: 0.2, y: -1 }, fright)
	pose.toward = PI
	if (age < 0.9) {
		pose.lean = 0.46 * ease(age, 0.18, 0.34) * (1 - clamp((age - 0.74) / 0.16) ** 2)
		pose.lean += 0.02 * sin(age * 40) * fright * (1 - ease(age, 0.74, 0.1))
	} else {
		// Round and round on the foot, faster as it falls, the way a dropped lid settles.
		const roll = age - 0.9
		pose.lean = 0.13 * ease(roll, 0, 0.05) * exp(-roll * 6) * (1 - ease(roll, 0.32, 0.12))
		pose.toward = roll * (11 + 26 * roll)
	}
	mix({ open: 1.7, brow: 0.05, y: 0, x: -1, spin: -0.55 }, ease(age, 1.08, 0.08))
	mix({ x: 1, spin: 0.55 }, ease(age, 1.26, 0.09))
	mix({ open: 0.55, pupil: 0, brow: 0.12, bend: 0.12, x: 0, spin: 0 }, ease(age, 1.45, 0.1))
}

export function tinajaAct(scene) {
	const pose = feel(scene)
	const { t, beat } = scene
	// The handles are loose in their sockets and hear about everything a moment later.
	const late = (delay) => feel({ ...scene, t: t - delay })
	const quiet = !beat || (scene.windup > 0 && beat.hitAt === undefined)
	const settled = quiet ? 0 : beat.hitAt === undefined ? 1 - ease(t, beat.next - HOME, 0.32) : 1
	const hands = [late(0.05), late(0.085)].map(({ droop, lean, spin }, i) => {
		const hand = { lift: 0, droop }
		if (!settled) return hand
		hand.droop += 0.3 * (i ? 1 : -1) * (pose.spin - spin) + 1.4 * Math.abs(pose.lean - lean)
		const jolt = (at, size) => {
			if (at === undefined) return
			const age = t - at - 0.012 * i
			hand.lift += settled * size * Math.abs(rattle(age, 30, 7))
			hand.droop += settled * size * 1.1 * rattle(age, 47, 7)
		}
		jolt(beat.spitAt, 0.13)
		if (beat.hitAt !== undefined) {
			jolt(beat.hitAt + 0.1, 0.16)
			jolt(beat.hitAt + 0.9, 0.28)
		} else if (beat.next - beat.catchAt > 1) {
			jolt(beat.catchAt, 0.26)
			// A pot can't tremble, but its handles can.
			if (pose.open < 0.6) hand.droop += 0.035 * settled * sin(t * 62 + i * 2)
		}
		if (behind(beat)) jolt(beat.crackAt, 0.24)
		return hand
	})
	return { ...pose, hands }
}
