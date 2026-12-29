import { clamp, wrap } from './motion.js'

// The weight every creature that walks is born with: how its body catches up with what its rules have
// already decided. The rules may turn it in a single step and start and stop it dead. Here it comes round
// on a spring, and leans into a start and rocks out of a stop.
// Nothing here is read by the rules. The blow, the path and the target you throw at stay where they were.

const TURN = 18 // how briskly it comes round, per second
const LOOK = 24 // and its head before it
const GO = 11 // and how soon it is up to speed, or standing
const SPRING = { pull: 150, drag: 11 } // the rock of the body on the legs

const loose = (yaw) => ({ face: yaw, spin: 0, look: 0, go: 0, rock: 0, rocking: 0, shuffle: 0 })

// Called once a step after the rules have moved it. `from` is where it stood and faced before, and `pace`
// how fast it walks. The record is replaced, never changed, so a frame kept for the replay holds the
// moment it was taken.
export function carryWeight(s, from, dt, pace) {
	const was = s.weight ?? loose(from.yaw)
	const next = { ...was }
	const off = wrap(s.yaw - was.face)
	next.spin += (TURN * TURN * off - 2 * TURN * was.spin) * dt
	next.face = wrap(was.face + next.spin * dt)
	// How far the head has gone ahead of the rest.
	next.look += (clamp(off, -1.1, 1.1) - was.look) * (1 - Math.exp(-LOOK * dt))
	// A blow carries it by itself, so only its own walking counts as going.
	const speed = s.attackAt === null ? Math.hypot(s.x - from.x, s.z - from.z) / dt / pace : 0
	next.go += (clamp(speed) - was.go) * (1 - Math.exp(-GO * dt))
	// Starting throws the body back over the heels, stopping throws it on over the toes.
	const shove = (was.go - next.go) / dt
	next.rocking += (14 * shove - SPRING.pull * was.rock - SPRING.drag * was.rocking) * dt
	next.rock += next.rocking * dt
	next.shuffle += Math.abs(next.spin) * dt * 1.9
	s.weight = next
}

// Where to draw it facing.
export const facing = (s) => s.weight?.face ?? s.yaw

// What a step of the rules must remember to give everyone their weight after it.
export const stood = (all) => all.map(({ x, z, yaw }) => ({ x, z, yaw }))
export function settle(all, before, dt, pace) {
	if (dt > 0)
		for (const [i, s] of all.entries())
			if (s.downAt === null && before[i]) carryWeight(s, before[i], dt, pace)
}
