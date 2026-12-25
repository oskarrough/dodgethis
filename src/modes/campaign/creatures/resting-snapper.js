import { rebound, touch } from './jar-pipe.js'
import { clamp, ease } from './motion.js'
import { snapperHeight, snapperPose } from './snapper.js'
import { still, throwOf, yourBall } from './your-throw.js'

// The Snapper at rest in the World until you have beaten him. Your ball knocks him over backwards on his
// stalk, he springs up again and claps his jaws at you. Once beaten he plays fetch (fetching-snapper.js).
//
// `answers(start, ball)` hears of a ball that hits him, and says whether he takes it for a Challenge.
//
// Hook: `const snappers = restingSnappers(starts, cleared, answers, cue)`, then `snappers(dt, sim)` each frame
// once the walk has posed its creatures. A `dt` of 0 holds him. `snappers.reset()` on a restart.

const LONG = 0.95 // seconds, no longer than the beckon he answers
const { cos, exp, sin } = Math
const still0 = snapperPose({ stride: 0, attackAt: null, downAt: null }, 0)

function restingSnapper(start, answers, cue) {
	const { figure, at, bodies } = start
	let touched = null
	let struck = null // { age, push, clapped }

	function draw() {
		const { age, push } = struck
		const spring = exp(-5 * age) * cos(15 * age) * clamp(age / 0.04)
		const cross = ease(age, 0.3, 0.42) * (1 - ease(age, 0.8, LONG))
		const clap = cross * Math.abs(sin((age - 0.3) * 13))
		const way = push - figure.root.rotation.y
		figure.draw(
			{
				...still0,
				center: still0.center - 0.12 * spring,
				whip: {
					x: sin(way),
					z: cos(way),
					bend: spring,
					late: 0.3 * exp(-4 * age) * sin(15 * age),
					askew: 0,
					wince: 1 - ease(age, 0.12, 0.24),
					daze: 0,
					gape: 0.7 * clap,
					scowl: cross,
				},
			},
			0,
		)
	}

	return {
		start,
		step(dt, sim) {
			const ball = yourBall(sim.balls)
			const { ground } = start // he may be up at the turn (landing-snapper.js)
			const body = { x: at.x, z: at.z, ground, lip: ground + snapperHeight, r: bodies[0].r }
			const hit = ball && !start.astray && !still(touched, ball) && touch(ball, body, dt)
			if (hit) {
				touched = throwOf(ball)
				struck = { age: 0, push: Math.atan2(ball.vx, ball.vz), clapped: false }
				answers(start, ball)
				if (start.keeps) {
					// He snaps it up (landing-snapper.js).
					start.mouthful = ball
					struck = null
					return cue('clack', at)
				}
				rebound(ball, body, hit, sim.t)
				cue('crack', at)
			}
			if (!struck) return
			struck.age += dt
			if (!struck.clapped && struck.age > 0.42) {
				struck.clapped = true
				cue('clack', at)
			}
			// On his way to his post the walk moves his feet.
			if (start.astray) struck = null
			else if (struck.age < LONG) draw()
			else this.reset()
		},
		reset() {
			if (struck) start.bow(0)
			struck = null
		},
	}
}

export function restingSnappers(starts, cleared, answers, cue) {
	const all = starts
		.filter(({ first }) => first.preset === 'snapper')
		.map((start) => restingSnapper(start, answers, cue))
	const frame = (dt, sim) => {
		for (const one of all)
			if (cleared.has(one.start.island.name)) one.reset()
			else if (dt > 0) one.step(Math.min(dt, 1 / 20), sim)
	}
	frame.reset = () => all.forEach((one) => one.reset())
	return frame
}
