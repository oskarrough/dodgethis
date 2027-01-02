import T from '../tune.js'
import { bump, easeOver } from './motion.js'
import { RADIUS, SHORE, soporFigure, STRETCH } from './sopor-figure.js'
import { still, throwOf, yourBall } from './your-throw.js'

// West Glass, against the short kerb between the Orchard road and the owl's door.
// Local +z runs east, out across the water. His curled arm is on your right.
// What he is made of, and how he moves, is in sopor-figure.js.
const bank = -7.76
const mid = 55.35
const grip = { x: 0.68, y: 0.764 }
const release = 1.05
const { PI, hypot } = Math

export function sopor(walk, signal, version = 'now') {
	const { pool, ripple, above, below, dispose } = soporFigure()
	pool.position.set(bank, 0, mid)
	pool.rotation.y = PI / 2
	walk.add(pool)
	signal.addEventListener('abort', dispose)
	let caught, age, time, rally, tug, wave, beat, stir, interrupted, settling
	function reset() {
		caught = null
		age = rally = tug = beat = 10
		time = wave = stir = interrupted = settling = 0
		ripple.visible = false
		above(0, 0)
		below(0, 0)
	}
	reset()
	function step(sim, dt) {
		const p = sim.player
		pool.visible = hypot(p.x - bank, p.z - mid) < 32
		if (!pool.visible && !caught) return
		time += dt
		age += dt
		rally += dt
		tug += dt
		beat += dt
		settling += dt
		const ball = yourBall(sim.balls)
		if (caught && !still(caught, ball)) caught = null
		if (ball && !ball.bounced && !ball.lies) {
			// A throw against the sleeping shell glances down into the waiting arm.
			const shell =
				hypot((ball.x - bank) / 0.74, (ball.y - 0.46) / 0.59, (ball.z - mid + 0.08) / 0.91) < 1
			// Meet a low throw one substep before the paving does.
			const left = ball.vy < 0 ? (ball.y - T.ballRadius) / -ball.vy : -1
			const x = ball.x + left * ball.vx
			const z = ball.z + left * ball.vz
			const waterHit = left >= 0 && left <= 1 / 100 && hypot(x - bank - SHORE, z - mid) < RADIUS
			if (shell || waterHit) {
				caught = { ...throwOf(ball), x: ball.x, z: ball.z, y: ball.y, start: shell ? -0.22 : 0 }
				if (waterHit && rally < 10 && hypot(x - bank - STRETCH * grip.y, z - mid + grip.x) < 0.39)
					tug = 0
				// The catch starts at once, but both arms finish leaving their last pose.
				interrupted = stir
				settling = version === 'before' ? 10 : 0
				beat = 10
				age = caught.start
				Object.assign(ball, { vx: 0, vy: 0, vz: 0, bounced: true, turnedAt: sim.t })
			}
		}
		const grasp = easeOver(age, 0, 0.35) * (1 - easeOver(age, release - 0.2, 0.2))
		const pull = easeOver(tug, 0.16, 0.46) * (1 - easeOver(tug, 1.65, 0.52))
		// A moment after the return the sleeper stirs. The culprit snaps back
		// into his pose, holds its breath, then risks another look.
		const remaining = 1 - easeOver(settling, 0, 0.2)
		stir = interrupted * remaining + easeOver(beat, 0.61, 0.33) * (1 - easeOver(beat, 1.14, 0.44))
		const hiding = beat > 0.85 && beat < 2.32
		const offer =
			hypot(p.x - bank, p.z - mid) < 7
				? beat < 3.14
					? bump((beat - 2.44) / 0.7)
					: easeOver(age, 1.4, 0.4) * (bump((time % 3) / 0.85) + bump(((time % 3) - 0.85) / 0.85))
				: 0
		wave += (offer - wave) * Math.min(1, dt * 13)
		above(time, pull, stir, hiding)
		below(time, 0, hiding ? stir : 0, hiding, grasp, wave, remaining)
		ripple.visible = age >= 0 && age < release
		if (ripple.visible) {
			ripple.scale.setScalar(0.26 + 0.77 * age)
			ripple.position.z = SHORE
		}
		if (!caught) return
		const take = easeOver(age, caught.start, 0.21 - caught.start)
		ball.x = caught.x + (bank + STRETCH * grip.y - caught.x) * take
		ball.z = caught.z + (mid - grip.x - caught.z) * take + 0.16 * grasp
		ball.y =
			caught.y +
			(0.2 - caught.y) * easeOver(age, caught.start, 0.09 - caught.start) +
			0.07 * grasp +
			0.25 * easeOver(age, release - 0.2, 0.2)
		ball.vy = 0
		if (age < release) return
		const target = sim.hand()
		const flight = 0.56
		ball.vx = (target.x - ball.x) / flight
		ball.vz = (target.z - ball.z) / flight
		ball.vy = (target.y - ball.y) / flight + 0.5 * T.ballGravity * flight
		ball.turnedAt = sim.t
		caught = null
		rally = 0
		if (tug > 2.17) beat = 0
	}
	// Crossing the glass or leaving for a Challenge ends the game of catch.
	function away(sim) {
		if (still(caught, yourBall(sim.balls))) sim.callHome()
		reset()
	}
	const berth = { ground: 0, bodies: [{ r: 0.54, y: 0, top: 0.97 }], figure: { root: pool } }
	return { step, reset, away, berth }
}
