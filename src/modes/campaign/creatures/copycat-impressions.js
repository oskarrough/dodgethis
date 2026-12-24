import T from '../tune.js'
import { adoring } from './copycat-poses.js'
import { standing } from './copycat-figure.js'
import { bump, clamp, ease } from './motion.js'

// The Copycat does impressions of whoever you have beaten. It means every one of them kindly, has only
// its own round body to do them with, and can't get to the end of any without something going wrong.
// copycat-mind.js decides when; `pose(t, side)` is what its outline does `t` seconds in, with `side`
// 1 or -1 for the way it wobbles, and `cues` are its own few noises.

const { sin, cos, abs, exp, PI } = Math
const both = (n) => [n, n]

// A value that passes through each of these [seconds, value] in turn, resting a moment at every one.
const track =
	(...keys) =>
	(t) => {
		let i = 0
		while (i < keys.length - 1 && t >= keys[i + 1][0]) i++
		const [from, a] = keys[i]
		if (t <= from || i === keys.length - 1) return a
		const [to, b] = keys[i + 1]
		return a + (b - a) * ease((t - from) / (to - from))
	}
// On at `from`, off at `to`, with soft ends `soft` seconds long.
const during = (t, from, to, soft = 0.12) => ease((t - from) / soft) * (1 - ease((t - to) / soft))

// Squat and fat, with its paddles up for her hands. It watches a ball that isn't there come down, gulps
// it, and hops for joy once too often.
const tinaja = {
	time: 4.7,
	cues: [
		[1.42, 'thump'],
		[2.2, 'hop'],
		[2.66, 'hop'],
		[3.12, 'hop'],
		[3.62, 'thump'],
	],
	squash: track(
		[0, 1],
		[0.35, 0.6],
		[0.8, 0.6],
		[1.15, 1.02],
		[1.32, 1.06],
		[1.45, 0.48],
		[1.8, 0.62],
	),
	pose(t, side) {
		const watching = during(t, 0.55, 1.36)
		const gulp = during(t, 1.4, 2.05)
		const joy = during(t, 2.1, 3.55)
		const hops = [2.2, 2.66, 3.12].map((at, i) => bump((t - at) / [0.4, 0.4, 0.5][i]))
		const leap = 0.2 * hops[0] + 0.26 * hops[1] + 0.4 * hops[2]
		const over = ease((t - 3.3) / 0.32) * (1 - ease((t - 4.25) / 0.3))
		return {
			...standing,
			y: leap,
			squash: this.squash(t) + 0.22 * (hops[0] + hops[1] + hops[2]) + 0.38 * ease((t - 3.4) / 0.25),
			swell: 1.12 + 0.12 * gulp * abs(cos((t - 1.4) * 9)),
			down: over,
			roll: side * 1.15 * over + 0.06 * side * sin(t * 9) * gulp,
			open: 0.45 + 0.75 * watching + 0.75 * gulp + 0.7 * joy + 0.9 * over,
			brow: 0.85 + 0.15 * (watching + gulp + joy + over),
			bend: 0.45 + 0.2 * over,
			gaze: [0, watching * track([0.55, 1], [1.05, 1], [1.4, -0.2])(t) - gulp],
			crest: 1.25 - 1.3 * joy - 1.2 * over,
			arms: both(2.35 - 0.8 * gulp + 0.35 * joy - 0.7 * over),
			feet: [
				[0.06 * over, 0.03 * over, 0.5 * leap],
				[-0.08 * over, 0.05 * over, 0.5 * leap],
			],
		}
	},
}

// As tall as so small a thing can be: one paddle up for his spout, the other at his hip for a handle, and
// its eyes nearly shut. Then the top of it starts to go round.
const botijo = {
	time: 5,
	cues: [
		[3.22, 'step'],
		[3.4, 'step'],
		[3.56, 'thump'],
	],
	pose(t, side) {
		const tall =
			ease(t / 0.7) * (1 - 0.75 * ease((t - 3.15) / 0.2)) + 0.75 * ease((t - 3.95) / 0.35)
		const wobble = ease((t - 1.7) / 1.3) * (1 - ease((t - 3.3) / 0.3))
		const alarm = during(t, 2.35, 3.8, 0.2)
		const stagger = during(t, 3.15, 3.6, 0.08)
		const slow = track([0.7, 0], [1.2, 0.45], [1.7, 0.45], [2.2, 0])(t)
		const arms = [2.25 - 0.8 * alarm, 0.85 + 0.7 * alarm]
		return {
			...standing,
			squash: 1 + 0.3 * tall - 0.2 * stagger,
			rise: 0.09 * tall,
			roll: side * 0.42 * wobble * sin((t - 1.7) * 6.4),
			lean: -0.1 * tall + 0.24 * wobble * cos((t - 1.7) * 6.4),
			look: side * slow,
			open: 0.36 + 1 * alarm,
			brow: 0.9 + 0.1 * alarm,
			bend: 0.4 + 0.3 * alarm,
			gaze: [side * alarm * sin((t - 1.7) * 6.4), -0.5 + 0.9 * alarm],
			crest: 0.02 - 0.25 * wobble,
			arms: side > 0 ? arms : arms.reverse(),
			swing: both(0.5 * alarm * sin(t * 15)),
			feet: [0, PI].map((a) => [
				0.1 * stagger * sin(t * 24 + a),
				0.1 * stagger * Math.max(0, cos(t * 24 + a)),
				0,
			]),
		}
	},
}

// All scowl. It stamps, and bites the air with its paddles for a jaw, and the third time they stay shut.
const SNAPS = [1.35, 1.85, 2.35]
const snapper = {
	time: 5,
	cues: [
		[0.62, 'step'],
		[0.94, 'step'],
		[1.35, 'spot'],
		[1.85, 'spot'],
		[2.35, 'spot'],
		[4, 'joy'],
	],
	// The jaw, from 0 shut to 1 wide.
	jaw: track(
		[0.95, 0.35],
		[1.2, 1],
		[1.35, 0],
		[1.45, 0],
		[1.7, 1],
		[1.85, 0],
		[1.95, 0],
		[2.2, 1.15],
		[2.35, 0],
		[3.92, 0],
		[4.02, 1.5],
		[4.5, 1],
	),
	pose(t, side) {
		const fierce = ease(t / 0.3) * (1 - ease((t - 2.75) / 0.2))
		const stamp = [0.42, 0.74].map((at) => bump((t - at) / 0.24))
		const lunge = SNAPS.reduce((sum, at) => sum + bump((t - at + 0.16) / 0.38), 0)
		const stuck = during(t, 2.75, 3.95, 0.1)
		const tug = stuck * during(t, 3.05, 3.95, 0.1)
		const free = during(t, 3.96, 4.6, 0.09)
		const jaws = ease((t - 0.7) / 0.25) * (1 - ease((t - 4.35) / 0.3))
		const jaw = this.jaw(t)
		return {
			...standing,
			lean: 0.06 * fierce + 0.2 * lunge - 0.3 * tug * abs(sin((t - 3.05) * 7)) - 0.34 * free,
			roll: side * 0.24 * tug * sin((t - 3.05) * 14) + 0.12 * (stamp[0] - stamp[1]),
			squash: 1 - 0.14 * fierce + 0.12 * lunge + 0.1 * tug,
			rise: 0.03 * tug,
			look: 0,
			open: 0.85 - 0.15 * fierce + 0.45 * stuck + 0.45 * free,
			brow: 0.45 - 0.45 * fierce + 0.4 * stuck + 0.5 * free,
			bend: 0.4 - 1.5 * fierce + 0.45 * stuck,
			gaze: [0, 0.1 - 1 * stuck],
			crest: 0.35 + 0.6 * fierce - 0.8 * free,
			reach: jaws * (1 - 0.6 * clamp(jaw)),
			arms: both(0.35 + jaws * (-0.67 + 2 * jaw)),
			swing: both(jaws * (1.6 - 0.75 * jaw)),
			feet: stamp.map((up, i) => [
				-0.1 * free * (i ? -1 : 1),
				0.16 * up + 0.03 * tug * (i ? 1 : 0),
				-0.2 * up,
			]),
		}
	},
}

// Up it goes, a gulp of air at a time, and holds it, and holds it. Then it doesn't.
const puffer = {
	time: 5,
	cues: [
		[0.3, 'step'],
		[0.75, 'step'],
		[1.2, 'step'],
		[2.95, 'skid'],
		[3.62, 'thump'],
	],
	air: track(
		[0.1, 0],
		[0.4, 0.35],
		[0.55, 0.3],
		[0.85, 0.68],
		[1, 0.62],
		[1.35, 1],
		[2.9, 1.06],
		[3.25, -0.2],
		[4.2, -0.2],
		[4.7, 0],
	),
	pose(t, side) {
		const air = this.air(t)
		const full = during(t, 1.3, 2.88, 0.1)
		const strain = full * ease((t - 1.6) / 1.2)
		const go = t - 2.9
		const away = bump(go / 0.72)
		const flat = ease((t - 3.45) / 0.16) * (1 - ease((t - 4.35) / 0.4))
		const pant = flat * sin(t * 15)
		return {
			...standing,
			swell: 1 + 0.42 * air,
			squash: 1 - 0.04 * full - 0.42 * flat + 0.04 * pant,
			y: 0.34 * away,
			rise: -0.03 * flat,
			roll: 0.035 * strain * sin(t * 47) + side * 0.7 * away * sin(go * 17),
			lean: -0.5 * away * cos(go * 13) - 0.08 * full,
			open: 0.95 + 0.4 * strain + 0.3 * away - 0.6 * flat,
			brow: 0.4 + 0.6 * strain + 0.4 * flat,
			bend: 0.35 - 0.5 * full * (1 - strain) + 0.4 * strain + 0.4 * flat,
			gaze: [strain * 0.8 * sin(t * 9), 0.2 * strain - 0.4 * flat],
			crest: 0.35 - 0.35 * air + 0.8 * away + 0.9 * flat,
			fold: 0.5 * flat,
			arms: both(0.35 + 1.15 * clamp(air) + 0.9 * away * (1 + 0.3 * sin(go * 40)) + 0.6 * flat),
			feet: both(0).map((_, i) => [0.08 * away * (i ? 1 : -1), 0, 0.7 * away]),
		}
	},
}

// Very high on one leg with its bill in the air, being admired. It is some time before it notices that it
// is no longer upright.
const heron = {
	time: 5.6,
	cues: [
		[3.62, 'step'],
		[3.7, 'thump'],
	],
	pose(t, side) {
		const grand = ease(t / 0.8) * (1 - ease((t - 3.45) / 0.22))
		const tip = track([1.5, 0], [2.9, 0.34], [3.5, 0.85], [3.72, 0.12], [3.9, 0])(t)
		const alarm = during(t, 2.85, 4.1, 0.15)
		const caught = exp(-abs(t - 3.72) * 9)
		const again = ease((t - 4.3) / 0.4)
		const up = grand * (1 - ease((t - 3.4) / 0.2))
		const tucked = [0.02, 0.3 * up, 0.5 * up]
		const leg = [0, 0, 0.12 * up]
		return {
			...standing,
			rise: 0.27 * grand + 0.03 * again,
			squash: 1 + 0.36 * grand - 0.24 * caught + 0.08 * again,
			roll: side * tip,
			lean: -0.16 * grand,
			look: -side * 0.35 * during(t, 0.9, 2.7, 0.35),
			open: 0.42 + 1 * alarm + 0.05 * again,
			brow: 1,
			bend: 0.4 + 0.3 * alarm,
			gaze: [side * alarm, 0.75 * (1 - alarm) - 0.4 * alarm],
			crest: 1.15 * grand + 0.5 * again,
			fold: 0.25 * grand,
			arms: both(0.12 + 1.6 * alarm + 0.4 * alarm * sin(t * 26)),
			feet: side > 0 ? [leg, tucked] : [tucked, leg],
		}
	},
}

export const impressions = { tinaja, botijo, snapper, puffer, heron }

// First a little look, to be sure that you are attending.
export const slyTime = 0.75
export const slyPose = (age, look) => ({
	...standing,
	look,
	lean: 0.16 * bump(age / 0.7),
	rise: 0.05 * ease(age / 0.25),
	open: 0.7,
	brow: 1,
	bend: 0.3,
	gaze: [age < 0.4 ? 0 : 0.9 * bump((age - 0.4) / 0.35), 0.4],
	crest: 0.1 - 0.35 * bump(age / 0.3),
	arms: both(0.2),
	swing: both(0.5),
})

// Afterwards: was that good?
export const hopefulPose = (age, look) => {
	const keen = 1 - ease((age - 1.3) / 0.6)
	return {
		...adoring,
		look,
		rise: 0.08 * keen * ease(age / 0.3),
		lean: 0.12 * keen,
		roll: 0.07 * sin(age * 3.2),
		open: 1.15 + 0.2 * keen,
		bend: 0.75,
		gaze: [0, 0.7],
		crest: 0.05 - 0.2 * bump((age - 0.35) / 0.3),
		arms: both(0.2),
		swing: both(0.9 * keen + 0.3),
	}
}

// Whose they are, by the level you beat. It is whoever keeps the ring, except on Level 2, whose win
// brings the Botijo to Altamesa. It hasn't learnt Gabán.
function creatureOf({ island, heron: bird, encounter: { jars, snappers } }) {
	if (bird) return 'heron'
	if (island.level === 2) return 'botijo'
	if (jars.length) return T.shooters.find(({ preset }) => preset === jars[0].preset).id
	return snappers?.length ? 'snapper' : null
}

// The creatures you have beaten that it can do, the latest first and none of them twice.
export function repertoire(starts, cleared) {
	const won = [...cleared]
		.reverse()
		.map((name) => starts.find(({ island }) => island.name === name))
	return [...new Set(won.filter(Boolean).map(creatureOf))].filter((id) => id in impressions)
}
