import { standing } from './copycat-figure.js'
import { bump, ease, easeOver } from './motion.js'

// What the Copycat's whole outline does at each beat. `age` is the time in that beat.

const { sin, cos, abs, PI } = Math
const mix = (a, b, k) => a + (b - a) * k

// Everything about it that means you. The brow goes up first, off the eyes altogether.
export const adoring = {
	...standing,
	open: 1.25,
	brow: 1,
	bend: 0.45,
	crest: -0.05,
	arms: [0.75, 0.75],
}

// Along the kerb, heel to toe, with an arm out either side.
export const kerbStep = 0.85 // seconds to a step
export function kerbPose(t) {
	const step = t / kerbStep
	const part = step % 1
	const lead = Math.floor(step) % 2
	const stride = 0.17
	const forward = mix(-stride / 2, stride / 2, ease(part * 1.5))
	const foot = (i) =>
		i === lead ? [forward, 0.09 * bump(part * 1.5), 0] : [mix(stride / 2, -stride / 2, part), 0, 0]
	// Every so often it very nearly goes.
	const slip = bump(((step + 1.5) % 7) / 1.8)
	const sway = 0.1 * sin(PI * step) + 0.26 * slip * sin(t * 9)
	return {
		...standing,
		roll: sway,
		look: 0,
		gaze: [0, -0.9],
		open: 0.55 + 0.4 * slip,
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
		arms: [0.75 + 0.9 * spring, 0.75 + 0.9 * spring],
		crest: -0.05 + 0.12 * cos(age * 14.8) * keen,
		feet: standing.feet.map(([z, y]) => [z, y, 0.5 * spring]),
	}
}
