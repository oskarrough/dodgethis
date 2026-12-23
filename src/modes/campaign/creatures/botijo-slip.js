import { absence } from './absence.js'
import { bump, clamp, easeOver as ease, wrap } from './motion.js'

// The sundial is far too grand to be glad that you are back. He sees you, draws himself up and tells the
// time harder than ever. Then his spout swings round to you, all by itself, and nods. He is appalled. He
// whips it back to the hour, a little past it in his haste, and looks up at the sun as if that had slipped.
//
// Hook: `botijoSlip` in `sundialBotijo` (sundial-botijo.js). It bends only how he is drawn. The hour he
// keeps, and the way a ball leaves him, never hear of it. Each pose is a function of its age alone.
const FAR = 32 // metres that count as gone: beyond the Sluice, so to wait at its gate is not to leave
const GONE = 20 // seconds
const GREET = 15 // the whole hollow, and the rim where the stair from the Sluice comes up
const DIGNITY = 1.2 // seconds you must have had him in view, for a sundial has to be one before he can slip
const ASIDE = 0.8 // radians: with his spout nearer to you than this already, nobody would see it move
const YIELD = 0.25 // seconds to be back on the hour for a ball, which he keeps for a whole one

const { sin, exp } = Math

// In seconds. He sees you at 0, then
const TWITCH = 0.7 // the spout stirs, and is put back
const SWING = 1.1 // it gets away from him
const THERE = 1.6 // it is pointing at you, and nods
const CAUGHT = 2.05 // he notices
const WHIP = 2.45 // back
const HOUR = 2.75 // on the hour, near enough
const SUN = 3.6 // up at the sun
const END = 5.2

// `turn` is how far of the way to you his spout has gone, `past` radians beyond the hour on the far side,
// `tip` radians forward, `squash` as everywhere, and `bail` the swing of his loose handle.
function slipped(t) {
	const since = t - HOUR
	const rung = since > 0 ? exp(-5 * since) : 0
	return {
		turn:
			0.09 * bump((t - TWITCH) / 0.26) +
			ease(t, SWING, THERE - SWING) * (1 - ease(t, WHIP, HOUR - WHIP)),
		past: 0.3 * rung * sin(13 * Math.max(0, since)),
		tip:
			-0.045 * ease(t, 0.1, 0.3) * (1 - ease(t, SWING, 0.3)) +
			0.17 * bump((t - THERE + 0.06) / 0.42) -
			0.05 * ease(t, CAUGHT, 0.08) * (1 - ease(t, SUN - 0.3, 0.3)) -
			0.13 * ease(t, SUN, 0.35) * (1 - ease(t, SUN + 0.95, 0.45)),
		squash:
			-0.05 * ease(t, 0, 0.14) * (1 - ease(t, SWING, 0.3)) -
			0.08 * ease(t, CAUGHT, 0.07) * (1 - ease(t, SUN + 0.95, 0.5)) +
			0.05 * bump((t - WHIP) / (HOUR - WHIP)),
		// It has never understood dignity, and goes on rattling after the rest of him has stopped.
		bail: 0.12 * rung * Math.abs(sin(24 * Math.max(0, since))),
	}
}

// The slip as he wears it, with your bearing from the hour, and how much of it is left in him.
const worn = (t, swing, weight) => {
	const { turn, past, tip, squash, bail } = slipped(t)
	return {
		turn: weight * (turn * swing - Math.sign(swing) * past),
		tip: weight * tip,
		squash: weight * squash,
		bail: weight * bail,
		presence: weight * ease(t, 0, 0.2) * (1 - ease(t, END - 0.5, 0.5)),
	}
}
export const composed = { turn: 0, tip: 0, squash: 0, bail: 0, presence: 0 }

export function botijoSlip() {
	const missed = absence({ far: FAR, gone: GONE, near: GREET })
	let beheld = 0 // seconds you have had him in view
	let age = null // or null when he is only a sundial
	let swing = 0
	let weight = 0
	let stopping = false

	return {
		// `aside` is your bearing from the hour he shows, `taken` anything else he has to do.
		step(dt, { distance, aside, taken, seen }) {
			missed.step(dt, distance)
			if (age === null) {
				if (!missed.due || taken || distance > GREET || !seen()) {
					beheld = 0
					return composed
				}
				beheld += dt
				if (beheld < DIGNITY || Math.abs(aside) < ASIDE) return composed
				missed.greeted()
				age = 0
				swing = aside
				weight = 1
				stopping = false
				beheld = 0
			}
			age += dt
			// The same way round to you, wherever you and the sun have got to.
			swing += wrap(aside - swing)
			if (taken) stopping = true
			if (stopping) weight = clamp(weight - dt / YIELD)
			if (age >= END || weight === 0) {
				age = null
				return composed
			}
			return worn(age, swing, ease(weight, 0, 1))
		},
		state: () => ({ due: missed.due, age }),
	}
}

// Studio's clip, for somebody standing where the camera is.
export const slipClip = {
	end: END + 0.3,
	markers: [
		{ t: THERE, kind: 'arrive' },
		{ t: HOUR, kind: 'land' },
	],
	at: (t, swing) => (t < END ? worn(t, swing, 1) : composed),
}
