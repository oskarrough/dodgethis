import { clamp, wrap } from './motion.js'

// The weight every creature that walks is born with: how its body catches up with what its rules have
// already decided. The rules may turn it in a single step and start and stop it dead. Here it comes round
// on a spring, and leans into a start and rocks out of a stop.
// Nothing here is read by the rules. The blow, the path and the target you throw at stay where they were.

// How a creature carries itself, unless its own rules say otherwise when they `settle` it. `pace` is always its own.
const usual = {
	turn: 18, // how briskly it comes round, per second
	look: 24, // and its head before it
	quick: 11, // and how soon it is up to speed, or standing
	shove: 14, // how hard a start or a stop sets its body rocking on its legs
	pull: 150, // and the spring it rocks on
	drag: 11,
	tread: 1.9, // how much it steps as it turns on the spot
}

const loose = (yaw) => ({ face: yaw, spin: 0, look: 0, go: 0, rock: 0, rocking: 0, shuffle: 0 })

// Called once a step after the rules have moved it. `from` is where it stood and faced before, and `gait`
// how it moves (`usual`, and its walking `pace`). The record is replaced, never changed, so a frame kept for the replay holds the
// moment it was taken.
export function carryWeight(s, from, dt, gait) {
	const { turn, look, quick, shove, pull, drag, tread, pace } = { ...usual, ...gait }
	const was = s.weight ?? loose(from.yaw)
	const next = { ...was }
	const off = wrap(s.yaw - was.face)
	next.spin += (turn * turn * off - 2 * turn * was.spin) * dt
	next.face = wrap(was.face + next.spin * dt)
	// How far the head has gone ahead of the rest.
	next.look += (clamp(off, -1.1, 1.1) - was.look) * (1 - Math.exp(-look * dt))
	// A blow carries it by itself, so only its own walking counts as going.
	const speed = s.attackAt === null ? Math.hypot(s.x - from.x, s.z - from.z) / dt / pace : 0
	next.go += (clamp(speed) - was.go) * (1 - Math.exp(-quick * dt))
	// Starting throws the body back over the heels, stopping throws it on over the toes.
	next.rocking += ((shove * (was.go - next.go)) / dt - pull * was.rock - drag * was.rocking) * dt
	next.rock += next.rocking * dt
	next.shuffle += Math.abs(next.spin) * dt * tread * (1 - next.go)
	s.weight = next
}

// Where to draw it facing. A blow aimed along its yaw brings it all the way round as `sure` goes to 1.
export const facing = (s, sure = 0) =>
	s.weight ? s.yaw - wrap(s.yaw - s.weight.face) * (1 - sure) : s.yaw

// What a step of the rules must remember to give everyone their weight after it.
export const stood = (all) => all.map(({ x, z, yaw }) => ({ x, z, yaw }))
export function settle(all, before, dt, gait) {
	if (dt > 0)
		for (const [i, s] of all.entries())
			if (s.downAt === null && before[i]) carryWeight(s, before[i], dt, gait)
}
