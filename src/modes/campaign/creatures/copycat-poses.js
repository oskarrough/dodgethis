import { standing } from './copycat-figure.js'
import { bump, clamp, ease, easeOver } from './motion.js'

// What the Copycat's whole outline does at each beat. `age` is the time in that beat, `look` the
// way round its body to you, and `stride` how far its feet have carried it, in strides.

const { sin, cos, abs, floor, PI } = Math
const mix = (a, b, k) => a + (b - a) * k
const both = (n) => [n, n]

// Everything about it that means you. The brow goes up first, off the eyes altogether.
export const adoring = {
	...standing,
	open: 1.25,
	brow: 1,
	bend: 0.45,
	crest: -0.05,
	arms: both(0.75),
}

// Along the kerb, heel to toe, with an arm out either side and its mind on its feet.
export const kerbStep = 0.85 // seconds to a step
export const kerbStride = 0.17
export function kerbPose(t) {
	const step = t / kerbStep
	const part = step % 1
	const lead = floor(step) % 2
	const forward = mix(-kerbStride / 2, kerbStride / 2, ease(part * 1.5))
	const foot = (i) =>
		i === lead
			? [forward, 0.09 * bump(part * 1.5), 0]
			: [mix(kerbStride / 2, -kerbStride / 2, part), 0, 0]
	// Every so often it very nearly goes.
	const slip = bump(((step + 1.5) % 7) / 1.8)
	const sway = 0.1 * sin(PI * step) + 0.26 * slip * sin(t * 9)
	return {
		...standing,
		roll: sway,
		gaze: [0, -0.9],
		open: 0.85 + 0.3 * slip,
		brow: 0.3 + 0.5 * slip,
		bend: 0.6,
		crest: 0.3 - sway,
		arms: [1.5 + sway * 2.2, 1.5 - sway * 2.2],
		feet: [foot(0), foot(1)],
	}
}

// Up on its toes and down again, for as long as you are worth looking at.
export function adorePose(age, look = 0) {
	const keen = 1 - 0.65 * easeOver(age, 2, 1.5)
	const hop = abs(sin(age * 7.4))
	const spring = keen * hop
	return {
		...adoring,
		look,
		gaze: [0, 0.35],
		y: 0.1 * spring,
		squash: 1 + 0.07 * keen * (hop - 0.5),
		roll: 0.05 * sin(age * 3.7),
		arms: both(0.75 + 0.9 * spring),
		crest: -0.05 + 0.12 * cos(age * 14.8) * keen,
		feet: standing.feet.map(([z, y]) => [z, y, 0.5 * spring]),
	}
}

// It has seen you: one foot still in the air, and the brow already gone up.
export const spotPose = (age, look) => ({
	...adoring,
	look,
	open: 1.35,
	rise: 0.05 * ease(age / 0.12),
	crest: -0.2,
	arms: both(1.7),
	feet: [
		[0.06, 0.11, 0.3],
		[0, 0, 0],
	],
})

// Off the kerb on its side, with everything still pointing at you.
export const fallPose = (age, look, side) => ({
	...adoring,
	look,
	open: 1.35,
	down: ease(age / 0.32),
	roll: side * 1.1 * ease(age / 0.38),
	arms: [1.9 + 0.8 * sin(age * 30), 1.9 - 0.8 * sin(age * 30)],
	crest: -0.3,
	feet: [
		[0.1, 0.05, 0.5],
		[-0.05, 0.02, -0.4],
	],
})
export const lyingPose = (age, look, side) => ({
	...fallPose(1, look, side),
	squash: 1 - 0.22 * Math.exp(-age * 9) * cos(age * 26),
	arms: both(0.9),
	feet: [
		[0.08 * sin(age * 17), 0.03, 0.4],
		[-0.08 * sin(age * 17), 0.03, -0.4],
	],
})

// A look over the shoulder, then down into a sprinter's crouch. Only the feet keep still.
export function markPose(age, look) {
	const beat = age % 1.85
	const set = easeOver(beat, 0.55, 0.22) * (1 - easeOver(beat, 1.5, 0.26))
	const wiggle = set * sin(age * 21)
	return {
		...adoring,
		look: look * (1 - set),
		gaze: [0, 0.45],
		lean: 0.08 + 0.5 * set,
		squash: 1.06 - 0.22 * set,
		roll: 0.22 * wiggle,
		crest: 0.05 + 0.95 * set + 0.2 * wiggle,
		arms: [0.85, 0.65],
		swing: [1.35 * set, -1.55 * set],
		feet: [
			[0.16, 0, 0],
			[-0.16, 0.02, 0.5],
		],
	}
}

// Flat out it is mostly arms. `speed` in m/s; the feet go far faster than it does.
export function runPose(stride, speed, look) {
	const flat = clamp(speed / 4.5)
	const phase = stride * PI
	const foot = (a) => [0.23 * flat * sin(a), 0.17 * flat * Math.max(0, cos(a)), 0.7 * cos(a) * flat]
	return {
		...standing,
		look,
		lean: 0.36 * flat,
		roll: 0.2 * flat * sin(phase),
		y: 0.05 * flat * abs(sin(phase)),
		open: 1,
		brow: 0.55,
		bend: 0.6,
		crest: 0.35 + 0.8 * flat + 0.12 * sin(phase * 2),
		fold: 0.35 * flat,
		arms: [1.25 + 0.7 * sin(phase * 1.3), 1.25 + 0.7 * cos(phase * 1.1)],
		swing: [1.1 * sin(phase * 1.3), 1.1 * cos(phase * 1.1)],
		feet: [foot(phase), foot(phase + PI)],
	}
}

// A cheeky glance over its shoulder while still sprinting flat out.
export const beamPose = (stride, speed, look) => ({
	...runPose(stride, speed, look),
	open: 1.35,
	brow: 1,
})

// Your jump, as it understands it, and the face-first landing.
export const hopPose = (u, look) => ({
	...adoring,
	look,
	lean: mix(-0.25, 1.15, ease((u - 0.22) / 0.72)),
	squash: 1.08,
	crest: mix(0.8, -0.4, u),
	arms: [2.5 + 0.4 * sin(u * 40), 2.5 - 0.4 * sin(u * 40)],
	feet: [
		[0.12, 0.05, 0.6],
		[-0.14, 0.08, 0.9],
	],
})
export const splatPose = (age) => {
	const kick = ease((age - 0.14) / 0.15) * 0.07 * sin(age * 28)
	return {
		...standing,
		down: 1,
		lean: 1.45,
		squash: 0.82 + 0.14 * Math.exp(-age * 8) * cos(age * 25),
		open: 0.12,
		brow: 0,
		crest: -0.5,
		arms: both(1.65),
		feet: [
			[kick, 0.03, 0.65],
			[-kick, 0.03, 0.65],
		],
	}
}

// Heels down and leaning back, then right over its toes with the arms going round.
export const brakePose = (age, look) => ({
	...adoring,
	look,
	lean: -0.42,
	crest: -0.7,
	open: 1.3,
	arms: both(1.7),
	swing: both(0.9),
	feet: [
		[0.2, 0, -0.45],
		[0.12, 0, -0.45],
	],
})
export const teeterTime = 0.7
export function teeterPose(age) {
	const u = age / teeterTime
	const left = 1 - ease((u - 0.55) / 0.45)
	return {
		...adoring,
		open: 1.3,
		lean: 0.48 * left * cos(u * 5) + 0.05,
		rise: 0.05 * left,
		roll: 0.12 * left * sin(age * 17),
		crest: -0.6 * left,
		arms: both(1.35 + 0.25 * left),
		swing: [age * 21 * left, age * 21 * left + PI * left],
		feet: [
			[0.03, 0, 0.55 * left],
			[-0.03, 0, 0.55 * left],
		],
	}
}

// Nothing has happened. High, careful steps with its paddles tucked up, looking at the sky.
export function tiptoePose(step, look) {
	const part = step % 1
	const lead = floor(step) % 2
	const lifted = bump(part)
	const foot = (i) =>
		i === lead
			? [mix(-0.13, 0.13, ease(part)), 0.25 * lifted, 0.55]
			: [mix(0.13, -0.13, ease(part)), 0, 0.5]
	// It must know whether you have seen. One quick look every third step.
	const peep = floor(step) % 3 === 1
	return {
		...standing,
		look,
		rise: 0.06 + 0.03 * lifted,
		lean: 0.12,
		roll: (lead ? 1 : -1) * 0.09 * lifted,
		open: peep ? 1.2 : 0.8,
		brow: 1,
		bend: 0.6,
		gaze: peep ? [0, 0.1] : [lead ? 0.8 : -0.8, 1],
		crest: 0.1 + 0.15 * lifted,
		arms: both(0.6),
		swing: both(1.9),
		feet: [foot(0), foot(1)],
	}
}

// Standing exactly as you are standing. `peep` is a glance, to see how it is going.
// Keeping still is the one thing it can't copy: it breathes, and shifts from foot to foot.
export const mimicPose = (age, look, pitch, peep) => ({
	...standing,
	squash: 1 + 0.02 * sin(age * 2.9),
	roll: 0.035 * sin(age * 1.45),
	look: peep ? look : 0,
	lean: clamp(-pitch * 0.3, -0.25, 0.25),
	// It arrives a touch too tall.
	rise: 0.05 * (1 - ease((age - 0.25) / 0.3)),
	open: peep ? 1.25 : 0.85,
	brow: peep ? 1 : 0.5,
	gaze: [0, peep ? 0.3 : clamp(pitch * 1.4, -1, 1)],
	crest: 0.05 + 0.08 * sin(age * 2.9 - 0.7),
	arms: both(0.28 + 0.04 * sin(age * 2.9)),
})

// You have set off without it. Its legs go first.
export const caughtPose = (age, look) => ({
	...adoring,
	look,
	open: 1.4,
	y: 0.18 * bump(age / 0.2),
	crest: -0.5,
	arms: both(2.2),
	swing: both(0.6),
	feet: [
		[0.12 * sin(age * 36), 0.1, 0.5],
		[-0.12 * sin(age * 36), 0.1, 0.5],
	],
})
export const scramblePose = (stride, look) => ({
	...runPose(stride, 5.5, look),
	lean: -0.15,
	open: 1.35,
	brow: 1,
})

// It has won, and there is not enough of it to hold that.
export const wonTime = 4.2
export function wonPose(age, look) {
	const leap = abs(sin(age * 6.6))
	if (age < 2.4)
		return {
			...adoring,
			look,
			y: 0.42 * leap,
			squash: 0.92 + 0.16 * leap,
			open: 1.4,
			roll: 0.22 * sin(age * 6.6),
			crest: -0.1 + 0.25 * cos(age * 19),
			arms: both(2.75 - 0.5 * (1 - leap)),
			feet: [
				[0.1 * leap, 0, 0.5 * leap],
				[-0.1 * leap, 0, 0.5 * leap],
			],
		}
	// Over backwards, still running.
	const over = ease((age - 2.4) / 0.3) * (1 - ease((age - 3.8) / 0.35))
	return {
		...adoring,
		look: look * (1 - over),
		down: over,
		lean: -1.25 * over,
		open: 1.3,
		arms: both(mix(0.75, 2.2, over)),
		crest: 0.2 * cos(age * 19),
		feet: [
			[0.13 * over * sin(age * 21), 0.07 * over, 0],
			[-0.13 * over * sin(age * 21), 0.07 * over, 0],
		],
	}
}

// It has lost, and shows you: the brow comes down, and then the crest. Then it turns its back, sits
// down hard, and by and by looks round to see how you are taking it.
export const lostTime = 4.9
export const lostSits = 1.55
export function lostPose(age, look) {
	const sunk = ease((age - lostSits + 0.18) / 0.18)
	const flop = ease((age - 0.5) / 0.22)
	const peek = ease((age - 3) / 0.25) * (1 - ease((age - 3.9) / 0.3))
	const mend = ease((age - 4.2) / 0.5)
	const low = sunk * (1 - mend)
	const thump = sunk * Math.exp(-(age - lostSits) * 7)
	const heave = low * bump((age - 2) / 0.8)
	return {
		...standing,
		look: look * peek,
		y: -0.055 * low,
		lean: 0.22 * low * (1 - peek),
		squash: 1 - 0.13 * low - 0.12 * thump + 0.09 * heave,
		open: mix(mix(0.5, 1.15, peek), 0.85, mend),
		gaze: [0, mix(-1, 0.3, peek)],
		brow: mix(0.7 * peek, 0.4, mend),
		bend: mix(0.5 * peek, 0.35, mend),
		crest: mix(0.35, -1.05 + 0.4 * peek, flop * (1 - mend)),
		fold: -0.75 * flop * (1 - mend),
		arms: both(mix(0.35, 0.12, flop)),
		swing: both(0.35 * low),
		feet: [
			[0.2 * low, 0.05 * low, -0.9 * low],
			[0.2 * low, 0.05 * low, -0.9 * low],
		],
	}
}

// The same sulk, caught at your footwork: its feet out in front, going over your last few steps at
// your own uneven beat, and tucked in again before it peeks. `steps` are in seconds from `start`.
export const practiceEnds = 3
export const practiceKick = 0.24
export function practicePose(age, look, steps, start) {
	const pose = lostPose(age, look)
	const out = ease((age - lostSits) / 0.18) * (1 - ease((age - practiceEnds) / 0.14))
	// Its left is on +x, the second foot.
	const kick = [0, 0]
	for (const { left, at } of steps)
		kick[left ? 1 : 0] += out * bump((age - start - at) / practiceKick)
	return {
		...pose,
		open: mix(pose.open, 0.8, out),
		feet: pose.feet.map(([z, y, toes], i) => [
			z + 0.2 * out + 0.04 * kick[i],
			y + 0.15 * kick[i],
			toes - 0.5 * kick[i],
		]),
	}
}

// Hands on its knees, so far as it has either.
export const puffTime = 1.9
export const puffPose = (age, look) => {
	const breath = sin(age * 11)
	return {
		...standing,
		look,
		lean: 0.3 + 0.05 * breath,
		squash: 1 + 0.06 * breath,
		open: 1,
		brow: 0.8,
		bend: 0.9,
		crest: 0.6 + 0.1 * breath,
		arms: both(0.2),
		swing: both(0.7),
	}
}

// Your ball has touched it. It goes round like a top, sits down, and would not part with the memory.
export const boppedTime = 2.3
export function boppedPose(age, look) {
	const spin = 1 - ease((age - 0.5) / 0.4)
	const sat = ease((age - 0.75) / 0.15) * (1 - ease((age - 1.8) / 0.3))
	const dizzy = age * 13
	return {
		...adoring,
		look: age > 1.35 ? look : 0,
		y: 0.12 * bump(age / 0.3) - 0.055 * sat,
		roll: 0.22 * sin(dizzy) * (1 - ease((age - 1) / 0.5)),
		squash: 1 - 0.13 * sat,
		open: 1.3,
		gaze: age > 1.35 ? [0, 0.3] : [cos(dizzy), sin(dizzy)],
		crest: 0.25 * sin(dizzy),
		arms: both(0.6 + 1.1 * spin),
		feet: [
			[0.2 * sat, 0.05 * sat, -0.9 * sat],
			[0.2 * sat, 0.05 * sat, -0.9 * sat],
		],
	}
}
