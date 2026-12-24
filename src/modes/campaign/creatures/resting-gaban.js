import T from '../tune.js'
import { G, createCoat, politely } from './gaban.js'
import { touch } from './jar-pipe.js'
import { still, throwOf, yourBall } from './your-throw.js'

// Gabán at rest in the World plays catch. Throw your ball at him and he takes it out of the air, looks it
// over and lobs it back to you. Catch that, and up go his arms and out come all six hands for another. It
// goes on for as long as you like, nobody is hurt, and it is all you need to know to beat him.
//
// The ball is yours in the simulation throughout, so a call brings it home out of his hands.
//
// Hook: `const gabans = restingGabans(starts, say)`, then `gabans(dt, sim, challenged)` each frame once the
// walk has posed its creatures. A `dt` of 0 holds everything, and `challenged` is the start now being
// accepted. `gabans.reset()` on a restart.

const EARSHOT = 30 // metres: further off he only stands there

function restingGaban(start, say) {
	const { figure, at, scale, ground, bodies } = start
	const coat = createCoat()
	let t = 0
	let known = null // the throw he has had, or has made himself
	let held = null // the ball in his hands
	let lobbed = null // the ball on its way back to you

	const go = (mode, sim) => {
		Object.assign(coat, { was: coat.mode, mode, since: t })
		if (sim) say({ kind: 'gaban', act: mode, x: at.x, y: ground, z: at.z }, sim.player)
	}
	function lob(sim) {
		const from = { x: at.x, y: ground, z: at.z, scale }
		Object.assign(held, politely(from, sim.player), {
			gravity: T.ballGravity,
			releasedAt: sim.t,
			toss: true,
			bounced: false,
			rest: 0,
		})
		known = throwOf(held)
		lobbed = held
		held = null
		go('guard')
		say({ kind: 'gaban', act: 'lob', x: at.x, y: ground, z: at.z }, sim.player)
	}

	function mind(dt, sim, challenged) {
		const ball = yourBall(sim.balls)
		if (held && (held !== ball || !still(known, ball))) {
			held = null
			go('guard')
		}
		if (held) {
			// Out of sight inside him: the one in his hands is drawn with them.
			const y = ground + scale
			Object.assign(held, { x: at.x, y, z: at.z, vx: 0, vy: 0, vz: 0, rest: 0 })
			if (challenged || t - coat.since > G.look) lob(sim)
			return
		}
		if (lobbed && sim.player.held === lobbed.id) {
			lobbed = null
			coat.soft = true
			go('startle', sim)
		}
		if (coat.mode === 'startle' && t - coat.since > G.soft) go('beg', sim)
		if (coat.mode === 'beg' && (challenged || t - coat.since > G.beg)) go('guard', sim)
		if (!ball || challenged || still(known, ball)) return
		const body = { x: at.x, z: at.z, ground, lip: ground + bodies[0].top, r: bodies[0].r }
		if (!touch(ball, body, dt)) return
		known = throwOf(ball)
		held = ball
		lobbed = null
		go('inspect', sim)
	}

	return {
		step(dt, sim, challenged) {
			const { player } = sim
			if (!held && Math.hypot(player.x - at.x, player.z - at.z) > EARSHOT) return
			t += dt
			mind(dt, sim, challenged)
			figure.draw({ t, coat })
		},
		reset() {
			known = held = lobbed = null
			Object.assign(coat, createCoat())
			figure.draw({ t, coat })
		},
	}
}

export function restingGabans(starts, say) {
	const all = starts
		.filter(({ encounter }) => encounter.jars[0]?.preset === 'gaban')
		.map((start) => restingGaban(start, say))
	const frame = (dt, sim, challenged) => {
		if (dt > 0) for (const one of all) one.step(Math.min(dt, 1 / 20), sim, !!challenged)
	}
	frame.reset = () => all.forEach((one) => one.reset())
	return frame
}
