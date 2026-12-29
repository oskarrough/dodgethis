import T from './tune.js'

const contact = T.radius + T.ballRadius
const narrow = 0.45 // metres of daylight between ball and body, beyond which it was never close
const teleport = 1 // metres between two frames, farther than any dash

// Watches the live round, and changes nothing in it, for a creature's shot that goes by with hardly any
// air to spare. It speaks once per ball, as the ball draws level: `side` is where it passed on screen,
// `closeness` runs from 0 to 1, and `dodged` is its id if it was once coming
// straight for you and you were moving as it passed. A ball still under your glove, or one that lands on
// you, is no close call.
export function createCloseCall() {
	let seen = new WeakMap() // ball → where it was last frame, and the closest pass still to be told
	let me = null
	return {
		step(sim, catchable, moving) {
			const p = sim.player
			const jumped = !me || Math.hypot(p.x - me.x, p.z - me.z) > teleport || sim.t < me.t
			if (jumped) seen = new WeakMap()
			me = { x: p.x, z: p.z, t: sim.t }
			let call = null
			for (const ball of sim.balls) {
				if (ball.owner !== 'jar' || ball.bounced || ball.gone) continue
				const x = ball.x - p.x
				const z = ball.z - p.z
				const past = seen.get(ball)
				if (!past) {
					seen.set(ball, { x, z, meant: false, told: false, pass: null })
					continue
				}
				if (past.told) continue
				const dx = x - past.x
				const dz = z - past.z
				const speed = Math.hypot(ball.vx, ball.vz)
				past.meant ||=
					x * ball.vx + z * ball.vz < 0 && Math.abs(x * ball.vz - z * ball.vx) < contact * speed
				const k = -(past.x * dx + past.z * dz) / (dx * dx + dz * dz)
				if (k > 0 && k <= 1) {
					const at = { x: past.x + dx * k, z: past.z + dz * k }
					const gap = Math.hypot(at.x, at.z) - contact
					const height = ball.y - p.y
					const c = Math.cos(p.yaw)
					const s = Math.sin(p.yaw)
					const right = at.x * c - at.z * s
					const front = -(at.x * s + at.z * c)
					// One that crosses in front of your face is plain to see already.
					past.pass =
						gap < narrow &&
						height > 0.25 &&
						height < T.height + T.ballRadius &&
						front <= Math.abs(right) &&
						sim.cameraReach({ x: p.x, y: p.y + T.eye, z: p.z }, ball) === 1
							? {
									side: right < 0 ? -1 : 1,
									closeness: 1 - Math.max(0, gap) / narrow,
									dodged: past.meant && moving && !ball.blind ? ball.id : null,
								}
							: null
				}
				past.x = x
				past.z = z
				if (!past.pass || ball.id === catchable) continue
				past.told = true
				// Two at once make one sound, but a dodge counts whichever came closer.
				const dodged = past.pass.dodged ?? call?.dodged ?? null
				if (!call || past.pass.closeness > call.closeness) call = past.pass
				call.dodged = dodged
			}
			return call
		},
	}
}
