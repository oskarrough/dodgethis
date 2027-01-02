import * as T from './measures.js'
import { bump, clamp, easeOver as ease } from './motion.js'

// How Tinaja feels about her last spit. She feels everything, and one thing at a time: each feeling is
// struck at once and held, so that you can read it from where you stand. `beat` is one exchange as the
// timeline remembers it (`spitAt`, `next` warning, then `missAt`, `popAt`, `catchAt`, `throwAt`,
// `crackAt`, `hitAt`), so any instant can be asked for in any order. `ball` and `hand` are where she
// would have to look: [bearing, elevation] in radians from her face. `aimed` is 1 while you are looking
// straight at her, and `fallen` is the last neighbour to go down: `at` a time, with the `look` to it.
//
// The clay is round, so `spin` never moves it from where a throw lands. `lean`, `squash` and `jump` do.
// Keep the first under three degrees or so and the others at nothing until she has won, when nothing
// can hit her any more.
const { sin, exp, abs, PI } = Math
// A blow at `age` 0, ringing down like fired clay: quick, dry and soon over.
const rattle = (age, speed = 44, fade = 9) => (age > 0 ? exp(-age * fade) * sin(age * speed) : 0)
const rest = {
	lean: 0, // radians over the edge of the foot
	toward: 0, // which edge: 0 is the one facing you
	spin: 0,
	squash: 0, // how much lower and wider she sits
	jump: 0, // metres
	bow: 0, // metres the face sinks down the belly
	brow: 0, // metres it lifts
	bend: 0, // radians: positive worries, negative glowers
	cock: 0, // 1 lifts the end of one brow and not the other
	open: 1, // height of the eyes
	lid: 0, // how much of them the upper lid covers
	cheek: 0, // and how far a smile pushes up from below
	wink: 0, // 1 shuts one of them
	pupil: 0,
	x: 0, // gaze, -1 to 1
	y: 0,
	droop: 0, // radians the handles sag outwards, or fly up when it is negative
	swell: 0, // how much bigger they are blown up
	land: 0, // 1 once she has dropped out of an unfinished hop
}

const HOLD = 0.5 // she stays turned away while the blow rocks her
const HOME = 0.4 // seconds before her next warning that she starts to compose herself
const TURN = 1.05 // seconds after a miss that she turns her shoulder
const minds = ({ missAt, next }) => missAt !== undefined && next - missAt > TURN + 0.75
// Struck once she had turned away from you.
const slighted = (beat) =>
	minds(beat) && beat.throwAt === undefined && beat.crackAt - beat.missAt > TURN + 0.2

// Taking aim. It is on her face before the coil has fairly begun and stays put until the ball is gone,
// so the coil and her handles still tell you when.
const aiming = { open: 2.3, lid: 0.12, cheek: 0.2, bend: -0.42, brow: 0.04, pupil: 1 }
// The clay is what you aim at and may not swell, so her handles show the breath going in. They spread and
// fill like cheeks, she holds it until the ball leaves her, and then they clap to her sides.
const breath = { droop: 1.45, swell: 0.55, time: 0.3 }
const breathBefore = { droop: 1.25, swell: 0, time: T.windup } // Studio's Before, until Oskar has compared them
// Look what she has got in her mouth! She looks at you over it with her brows up until it is time to aim.
const keeping = { open: 3.1, cheek: 0.24, brow: 0.2, bend: 0.12, pupil: 1.1, droop: -0.3 }
// This one is going to hit you. She is sure of it.
const hopeful = { open: 2.7, cheek: 0.2, brow: 0.16, pupil: 1.1, droop: -0.15 }

function feel(scene) {
	const {
		t,
		windup,
		beat,
		ball = [0, 0],
		hand = [0, 0],
		aimed = 0,
		fallen,
		news,
		gulpAt,
		vexed,
		keeps,
		glares,
		before,
	} = scene
	const { time, ...drawn } = before ? breathBefore : breath
	const pose = { ...rest }
	const mix = (target, k) => {
		if (k) for (const key in target) pose[key] += (target[key] - pose[key]) * k
	}
	if (keeps) mix(keeping, 1)
	if (glares) mix(aiming, 0.85)
	const won = beat?.hitAt !== undefined
	if (windup > 0 && !won) {
		mix(aiming, ease(T.windup - windup, 0, 0.12))
		mix(drawn, ease(T.windup - windup, 0, time))
		return pose
	}
	if (beat) exchange(mix, pose, { t, beat, ball, hand, aimed, drawn })
	if (fallen && !won) {
		const { spitAt = -Infinity, catchAt = -Infinity, next = Infinity } = beat ?? {}
		const later = [spitAt, catchAt].filter((at) => at > fallen.at)
		const cut = later.length ? ease(t, Math.min(...later), 0.1) : 0
		bereft(mix, t - fallen.at, fallen.look, (1 - cut) * (1 - ease(t, next - HOME, 0.32)))
	}
	if (vexed?.dizzy) reel(mix, pose, t - vexed.at)
	else if (vexed) vex(mix, pose, t - vexed.at, vexed.bell)
	if (news) realise(mix, pose, t - news.at, { ...news, hand })
	if (gulpAt !== undefined) swallow(mix, pose, t - gulpAt)
	return pose
}

function exchange(mix, pose, { t, beat, ball, hand, aimed, drawn }) {
	const { spitAt, next, missAt, side, popAt, catchAt, throwAt, crackAt, hitAt } = beat
	const over = (at, time = 0.14) => (at === undefined ? 0 : ease(t, at, time))
	const watch = {
		x: clamp(ball[0] / 0.35, -1, 1),
		y: clamp(ball[1] / 0.3, -1, 1),
		spin: clamp(ball[0], -0.6, 0.6) * 0.7,
	}
	mix({ ...aiming, ...drawn }, 1)
	mix({ ...rest, ...hopeful, ...watch }, over(spitAt, 0.12))
	if (hitAt !== undefined) return gloat(mix, pose, t - hitAt)
	// In a crowd there may be no time to mind. Then she doesn't.
	if (catchAt !== undefined && next - catchAt > 0.8) dread(mix, t - catchAt, hand, aimed)
	else if (missAt !== undefined && next - missAt > 0.8)
		sulk(mix, (slighted(beat) ? Math.min(t, crackAt) : t) - missAt, side, minds(beat))
	else mix(rest, Math.max(over(catchAt), over(missAt), over(popAt)))
	// Your throw and her own next warning both cut her short. She is never late for either.
	let cracked = over(crackAt)
	if (slighted(beat)) {
		const spare = next - HOME - crackAt - HOLD
		if (spare >= 0.4) {
			cracked = 0
			affront(mix, pose, t - crackAt, Math.min(0.8, spare))
		} else cracked = ease(t, crackAt + HOLD, 0.14)
	}
	mix(rest, Math.max(over(throwAt), cracked, ease(t, next - HOME, 0.32)))
}

// Oh no. It is in your glove. Her eyes go to it and then straight up to you, as wide as they will open.
// From there it is between the two of you: aim, and she screws them shut and waits for it; look
// elsewhere, and one opens to see what is keeping you.
function dread(mix, age, glove, aimed) {
	const shock = {
		spin: 0,
		lean: -0.045,
		open: 3.4,
		lid: 0,
		cheek: 0,
		pupil: 0.62,
		brow: 0.2,
		bow: 0.1,
	}
	mix(
		{ ...shock, bend: 0.2, x: clamp(glove[0] / 0.35, -1, 1), y: -1, droop: -0.12 },
		ease(age, 0, 0.07),
	)
	mix({ x: 0, y: 0, brow: 0.2, bend: 0.52, droop: 0.7 }, ease(age, 0.22, 0.12))
	const dare = ease(age, 0.62, 0.12)
	mix({ bow: 0.14, brow: 0.16, open: 3, pupil: 0.8, droop: 0.2 }, dare)
	const flinch = { lean: -0.05, bow: 0.16, brow: 0.02, bend: 0.4, open: 2, droop: -0.15 }
	mix({ ...flinch, lid: 0.8, cheek: 0.5, pupil: 0 }, dare * aimed)
}

// It went past you. The smile stays on a moment after the reason for it has gone. Then she looks at you,
// still standing there, and glares; and if there is time she turns her shoulder and glares over that.
function sulk(mix, age, side, turns) {
	mix(
		{ x: 0, y: 0, spin: 0, open: 3.2, cheek: 0, brow: 0.22, pupil: 0.7, droop: 0 },
		ease(age, 0.12, 0.1),
	)
	const cross = { open: 2.5, lid: 0.16, cheek: 0.16, brow: -0.01, bend: -0.55, pupil: 1 }
	mix({ ...cross, bow: 0.05, droop: 0.5 }, ease(age, 0.42, 0.1))
	if (!turns) return
	let turned = 0
	for (let i = 0; i < 3; i++) turned += ease(age, TURN + i * 0.13, 0.1) / 3
	mix({ spin: -side * 0.6, x: side, lid: 0.3, bend: -0.4 }, turned)
}

// And when she wasn't looking! She stops dead until the clay is quiet, then grinds round to see who would
// do such a thing. Her eyes are on you before the rest of her is, and narrow once she has you in front.
function affront(mix, pose, age, time) {
	mix({ open: 3.1, lid: 0, cheek: 0, pupil: 0.8, brow: 0.22, bend: 0, y: 0 }, ease(age, 0, 0.08))
	mix({ spin: 0 }, ease(age, HOLD, time))
	mix({ x: clamp(-pose.spin / 0.35, -1, 1) }, ease(age, 0, 0.08))
	mix(
		{ open: 2.5, lid: 0.16, cheek: 0.16, brow: 0, bend: -0.55, pupil: 1, droop: 0.5 },
		ease(age, HOLD + time * 0.55, time * 0.4),
	)
}

// One of the others has gone to pieces. She looks at what is left of it, and then she looks at you.
function bereft(mix, age, [bearing, rise], k) {
	if (age > 1.9) return
	const there = clamp(bearing, -0.9, 0.9)
	const horror = { open: 3.2, lid: 0, cheek: 0, pupil: 0.8, brow: 0.22, bend: 0.3, droop: 0.5 }
	const gone = 1 - ease(age, 1.6, 0.3)
	const x = clamp((bearing - there) / 0.35 + Math.sign(bearing) * 0.8, -1, 1)
	mix({ ...horror, spin: there, x, y: clamp(rise / 0.3, -1, 0) }, k * gone * ease(age, 0.06, 0.14))
	mix({ spin: 0, x: 0, y: 0, open: 3.4, pupil: 0.6, bend: 0.55 }, k * gone * ease(age, 0.72, 0.14))
}

// It hit you! She can hardly believe it, and then there is no holding her: up and down she goes with her
// handles going like wings. The camera has turned to her by 0.6 s, in time for that. By the end she has decided
// that it was only to be expected, and that is the face she keeps, for as long as you care to look. The
// replay stops on it.
const HOPS = [0.3, 0.58, 0.86]
const HOP = 0.28
const SMUG = 1.14
// Chin up, one brow up, and looking down at you past her own cheeks.
const proud = {
	open: 3,
	lid: 0.4,
	cheek: 0.24,
	bow: 0.1,
	brow: 0.08,
	bend: -0.04,
	cock: 0.75,
	pupil: 1,
	y: -0.2,
	droop: 0.42,
}
function gloat(mix, pose, age) {
	mix({ ...rest, land: 1, open: 3.4, bow: 0.12, brow: 0.2, pupil: 0.8 }, ease(age, 0, 0.1))
	const joy = ease(age, 0.2, 0.12)
	mix({ open: 2.9, cheek: 0.74, bow: 0.12, brow: 0.17, bend: 0.05, pupil: 0, droop: 0.35 }, joy)
	const smug = ease(age, SMUG, 0.16)
	// She has no arms to wave, so she waves these.
	pose.droop += 0.5 * joy * (1 - smug) * sin(age * 34)
	for (const [i, at] of HOPS.entries()) {
		const u = (age - at) / HOP
		pose.jump += (0.3 - 0.05 * i) * bump(u)
		pose.squash += 0.15 * bump((age - at + 0.09) / 0.15) - 0.07 * bump(u)
		pose.lean += (i % 2 ? -0.1 : 0.1) * bump(u)
	}
	pose.squash += 0.12 * bump((age - HOPS.at(-1) - HOP + 0.03) / 0.2)
	pose.toward = PI / 2
	if (!smug) return
	mix(proud, smug)
	// Rocking a little on her foot, from one side to the other, thoroughly pleased.
	pose.toward = PI + 0.75 * sin((age - SMUG) * 3.4)
	pose.lean = 0.13 * smug
	pose.spin = 0.08 * sin((age - SMUG) * 3.4) * smug
	pose.x = 0
}

// The last bell has rung, and she rang it. She looks at the bell. She turns right round to look at the
// gate. She comes back to you, appalled. Then her eyes slide off to see whether anybody else noticed, and
// by the time you reach her this is precisely what she had in mind. She keeps that face as you go by.
// `bell`, `gate` and `hand` are where those are from her face.
const GATE = 0.7
const YOU = 1.45
const ASIDE = 2.35
const MEANT = 2.85
const SWAY = 1.8
function realise(mix, pose, age, { bell, gate, hand }) {
	const to = ([bearing, rise], most) => {
		const spin = clamp(bearing, -most, most)
		return { spin, x: clamp((bearing - spin) / 0.35, -1, 1), y: clamp(rise / 0.3, -1, 1) }
	}
	const shock = { ...rest, open: 3, pupil: 0.8, brow: 0.2, droop: -0.2 }
	mix({ ...shock, ...to(bell, 0.9) }, ease(age, 0, 0.12))
	mix({ ...to(gate, 2.5), droop: 0.3 }, ease(age, GATE, 0.2))
	const you = ease(age, YOU, 0.16)
	mix(
		{ ...to(hand, 0), y: 0, open: 3.5, pupil: 0.55, brow: 0.22, bend: 0.55, bow: 0.1, droop: 0.75 },
		you,
	)
	const aside = ease(age, ASIDE, 0.1)
	mix({ x: gate[0] < 0 ? 1 : -1, open: 2.6, pupil: 0.8, bend: 0.3 }, aside)
	const meant = ease(age, MEANT, 0.18)
	mix({ ...proud, x: 0 }, meant)
	pose.toward = PI
	pose.lean = 0.1 * meant
	// She sways once as if to a tune, handles and all, but her eyes stay on you to see whether you believe
	// it. Then she holds still.
	const sung = age - MEANT
	const tune = sung < SWAY ? sin((sung / SWAY) * 2 * PI) * ease(sung, 0.1, 0.5) : 0
	pose.spin += 0.09 * tune
	pose.x -= 0.26 * tune
	pose.droop += 0.12 * tune
}

// She has rung a bell that she never meant to. She gapes at it, and then she rounds on you, and stamps.
const ROUNDS = 0.55
function vex(mix, pose, age, [bearing, rise]) {
	const k = 1 - ease(age, 1.6, 0.3)
	const spin = clamp(bearing, -0.9, 0.9)
	const x = clamp((bearing - spin) / 0.35, -1, 1)
	const gape = { ...rest, open: 3.3, pupil: 0.7, brow: 0.22, droop: -0.3 }
	mix({ ...gape, spin, x, y: clamp(rise / 0.3, -1, 1) }, k * ease(age, 0, 0.1))
	const cross = { spin: 0, x: 0, y: 0, open: 2.4, lid: 0.2, cheek: 0.18, brow: -0.02, bend: -0.6 }
	mix({ ...cross, pupil: 1, droop: 0.55 }, k * ease(age, ROUNDS, 0.12))
	for (const at of [ROUNDS + 0.15, ROUNDS + 0.45]) pose.squash += 0.12 * bump((age - at) / 0.24)
}

// A ball has bounced off her. Her eyes go round.
function reel(mix, pose, age) {
	const turn = age * 11
	const round = {
		open: 3,
		pupil: 0.6,
		brow: 0.18,
		bend: 0.5,
		droop: 0.6,
		x: Math.cos(turn),
		y: sin(turn),
	}
	mix({ ...rest, ...round }, ease(age, 0, 0.08) * (1 - ease(age, 1.5, 0.3)))
	pose.squash += 0.22 * bump(age / 0.3)
}

// Down it goes, eyes shut.
const GULP = 0.45
function swallow(mix, pose, age) {
	const k = bump(age / GULP)
	mix({ lid: 0.9, cheek: 0.5, pupil: 0, bow: 0.1, droop: -0.35 }, k)
	pose.squash += 0.2 * k
}

export function tinajaAct(scene) {
	const pose = feel(scene)
	const { t, beat } = scene
	// The handles are loose in their sockets and hear about everything a moment later.
	const late = (delay) => feel({ ...scene, t: t - delay })
	const quiet = !beat || (scene.windup > 0 && beat.hitAt === undefined)
	const settled = quiet ? 0 : beat.hitAt === undefined ? 1 - ease(t, beat.next - HOME, 0.32) : 1
	const hands = [late(0.05), late(0.085)].map(({ droop, swell, lean, spin, jump }, i) => {
		const hand = { lift: 0, droop, swell }
		if (scene.news) {
			const age = t - scene.news.at - 0.012 * i
			for (const at of [0, YOU]) {
				hand.lift += 0.2 * abs(rattle(age - at, 30, 7))
				hand.droop += 0.22 * rattle(age - at, 47, 7)
			}
			return hand
		}
		if (!settled) return hand
		hand.droop += 0.3 * (i ? 1 : -1) * (pose.spin - spin) + 1.4 * abs(pose.lean - lean)
		hand.droop += 2.2 * (jump - pose.jump)
		const jolt = (at, size) => {
			if (at === undefined) return
			const age = t - at - 0.012 * i
			hand.lift += settled * size * abs(rattle(age, 30, 7))
			hand.droop += settled * size * 1.1 * rattle(age, 47, 7)
		}
		jolt(beat.spitAt, 0.13)
		if (beat.hitAt !== undefined) for (const at of HOPS) jolt(beat.hitAt + at + HOP, 0.12)
		else if (beat.next - beat.catchAt > 0.8) {
			jolt(beat.catchAt, 0.26)
			// A pot can't tremble, but its handles can.
			hand.droop += 0.045 * settled * ease(t, beat.catchAt + 0.4, 0.2) * sin(t * 62 + i * 2)
		}
		if (slighted(beat)) jolt(beat.crackAt, 0.24)
		return hand
	})
	return { ...pose, hands }
}
