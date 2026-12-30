import { bump, clamp, easeOver as ease } from './motion.js'

// Tinaja in the mouth of her kiln, on the day one of her tosses gets away from her. It comes down on one
// handle, then on the other, and by the grace of God lands back on her rim. She has never been calmer.
// She finds something to look at over there. Then her eyes slide round to see whether you saw.
//
// It lasts as long as three of her ordinary tosses, begins as one does and ends where the next begins.
const { PI, sin, sign } = Math
// Where the ball touches down: metres to your right of the door's middle and over her rim.
const flights = [
	{ at: 0, time: 0.9, from: [0, 0], to: [0.96, 0.02], peak: 0.72 },
	{ at: 0.9, time: 0.38, from: [0.96, 0.02], to: [-0.96, 0.02], peak: 0.42 },
	{ at: 1.28, time: 0.34, from: [-0.96, 0.02], to: [0.4, 0.3], peak: 0.3 },
	{ at: 1.62, time: 0.68, from: [0.4, 0.3], to: [0, -0.06], peak: 0.75 },
]
const CAUGHT = 2.3 // on the rim, dead centre, as if she had meant it
const AWAY = 2.62 // whatever is that over there
const YOU = 3.3 // did you see?
const TOO_HOT = 4.0 // it has been burning her all this while
export const LASTS = 4.5

export function fumble(age, pose) {
	const mix = (target, k) => {
		for (const key in target) pose[key] += (target[key] - pose[key]) * k
	}
	const flight = flights.findLast((f) => age >= f.at)
	const u = clamp((age - flight.at) / flight.time)
	const ball = flight.from.map((v, i) => v + (flight.to[i] - v) * u)
	ball[1] += 4 * flight.peak * u * (1 - u)

	// She is after it, always a little late.
	const step =
		0.16 * ease(age, 0.5, 0.36) - 0.32 * ease(age, 0.96, 0.28) + 0.2 * ease(age, 1.34, 0.26)
	const x = step - 0.04 * ease(age, 1.8, 0.4)
	const chase = ease(age, 0.32, 0.12) * (1 - ease(age, CAUGHT, 0.1))
	mix(
		{
			open: 3.3,
			pupil: 0.8,
			brow: 0.22,
			bend: 0.4,
			x: clamp(ball[0] / 0.6, -1, 1),
			y: clamp(ball[1] / 0.5, -1, 1),
		},
		chase,
	)
	const reach = clamp((ball[0] - x) / 0.8, -1, 1) * chase
	pose.toward = (sign(reach) || 1) * (PI / 2)
	pose.lean = 0.15 * Math.abs(reach)
	pose.jump = 0.12 * bump((age - 0.62) / 0.26) + 0.17 * bump((age - 0.97) / 0.28)
	pose.squash = 0.2 * bump((age - CAUGHT + 0.03) / 0.26) - 0.07 * chase

	// Composure itself.
	const calm = ease(age, CAUGHT + 0.08, 0.16) * (1 - ease(age, TOO_HOT, 0.12))
	mix({ open: 2.7, pupil: 1, lid: 0.42, cheek: 0.1, brow: 0.05, bend: 0, x: 0, y: 0 }, calm)
	mix({ x: -1, spin: -0.42 }, calm * ease(age, AWAY, 0.22))
	// Her eyes come round first and the rest of her stays where it was.
	mix({ x: 1, open: 3.1, lid: 0.12, brow: 0.16, cock: 0.8 }, calm * ease(age, YOU, 0.09))
	mix(
		{ open: 2.6, lid: 0.7, cheek: 0.6, bend: 0.4, pupil: 0 },
		ease(age, TOO_HOT, 0.1) * (1 - ease(age, 4.3, 0.2)),
	)
	pose.squash += 0.16 * ease(age, TOO_HOT + 0.1, 0.32)

	const tremble = calm * ease(age, CAUGHT + 0.5, 1.2) // which she hopes you will not notice
	const hands = [-1, 1].map((side, i) => {
		const struck = side > 0 ? [0.9] : [1.28]
		const blow = struck.reduce((sum, at) => sum + bump((age - at) / 0.22), 0)
		return {
			lift: 0.07 * chase - 0.12 * blow,
			droop:
				-0.7 * chase * clamp(0.5 + side * reach) +
				0.7 * blow +
				0.09 * tremble * sin(age * 62 + i * 2),
		}
	})
	return { ball, x, pose: { ...pose, hands } }
}
