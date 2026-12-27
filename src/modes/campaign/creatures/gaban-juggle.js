import { bump, clamp, ease } from './motion.js'

// The turn Gabán does once you have beaten him on Level 2 and stay for a second game of catch. Your ball
// climbs his six hands, from the lowest to the topmost, and goes up over his head. He takes his bow before
// it has come down. It lands on his crown and bounces your way, and somebody has to catch it.
// Save it and he trusts you: next time he does it with his eyes shut, once round his own back, and throws
// to where you stood when he took the ball. Miss, and he starts again with his eyes open.
//
// `resting-gaban.js` plays it and `gaban-figure.js` draws it, from the time and `turn` alone:
// `beat` seconds from hand to hand, `blind`, and `flip` to begin with the other hand.

const { max, sin, PI } = Math

export const TURN = {
	beat: 0.27, // seconds from one hand to the next, the first time
	quicker: 0.9, // the share of it that is left after each save
	least: 0.17,
	take: 0.35, // from his belly to the first hand
	up: 0.85, // the last throw, over his head
	early: 0.2, // and how soon in it he takes his bow
	send: 0.3, // eyes shut, the last hand draws back and throws
	bow: 1.5, // after a save
	proud: 0.6, // he waits for applause after a blind throw that nobody caught
	shrug: 1.5,
	lost: 5, // the longest he waits for a ball to come down
}
const HANDS = 6
const BEHIND = 2 // the pass that goes round his back, and how many beats it takes
const LONG = 2
const HOLD = 0.35 // the share of a beat that a hand keeps the ball

// Where the hands of each pair wait, topmost first, on his left: the wrist, in his own measure.
export const WAIT = [
	[1.22, 2.05, 1.15],
	[1.62, 1.38, 1.1],
	[1.0, 0.72, 1.45],
]
const PALM = [0.08, 0.36, 0.2] // from the wrist to a ball lying in the hand
const CROWN = [0, 2.6, 0.3]
const BELLY = [0, 1.2, 1.42]

const passes = (blind) => HANDS - 1 + (blind ? LONG - 1 : 0)
export const turnTakes = ({ beat, blind }) =>
	TURN.take + passes(blind) * beat + (blind ? TURN.send : TURN.up)

const handAt = (i, flip) => ({
	pair: 2 - (i >> 1),
	side: (i % 2 ? -1 : 1) * (flip ? -1 : 1),
})
const palmOf = ({ pair, side }) => WAIT[pair].map((n, i) => (n + PALM[i]) * (i ? 1 : side))
const between = (a, b, k) => a.map((n, i) => n + (b[i] - n) * k)

// The ball `age` seconds into his turn, the `hand` that has it or had it last, how deep that hand
// gives under it, and `after`: seconds since the ball left the last hand, or since that hand drew back.
export function turnAt(age, { beat, blind, flip }) {
	let left = age - TURN.take
	if (left < 0) {
		const hand = handAt(0, flip)
		return { ball: between(BELLY, palmOf(hand), ease(age / TURN.take)), hand, step: -1, give: 0 }
	}
	for (let i = 0; i < HANDS - 1; i++) {
		const behind = blind && i === BEHIND
		const long = beat * (behind ? LONG : 1)
		if (left >= long) {
			left -= long
			continue
		}
		const hand = handAt(i, flip)
		const keep = HOLD * beat
		const give = bump(left / keep)
		const k = clamp((left - keep) / (long - keep))
		const ball = between(palmOf(hand), palmOf(handAt(i + 1, flip)), k)
		ball[1] += behind ? 0.2 * bump(k) : 0.55 * bump(k) - 0.16 * give
		if (behind) ball[2] -= 2.9 * Math.sqrt(max(0, sin(PI * k)))
		return { ball, hand, step: i, give }
	}
	const hand = handAt(HANDS - 1, flip)
	const from = palmOf(hand)
	if (blind) {
		const back = bump(clamp(left / TURN.send) * 0.75)
		from[1] -= 0.1 * back
		from[2] -= 0.55 * back
		return { ball: from, hand, step: HANDS - 1, give: 0, back, after: left }
	}
	const k = clamp(left / TURN.up)
	const ball = between(from, CROWN, k)
	ball[1] += 4 * 1.35 * k * (1 - k)
	return { ball, hand, step: HANDS - 1, give: 0, after: left }
}
