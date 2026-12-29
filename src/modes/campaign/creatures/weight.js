import { clamp, wrap } from './motion.js'

// Weight: how a creature's body catches up with what its rules have already decided. Rules turn it in a
// single step and start and stop it dead. This carries the difference along from step to step, and each
// creature's own `weighed` puts it in the pose (snapper-weight.js, heron-weight.js).
// Nothing here is read by the rules. Its attack, its path and the target you throw at stay where they were.

export const loose = (yaw) => ({ face: yaw, spin: 0, go: 0, rock: 0, rocking: 0, shuffle: 0 })

// Called once a step after the rules have moved it. `from` is where it stood before, and which way it faced. The record is
// replaced, never changed, so a frame kept for the replay holds the moment it was taken.
// `turn` is how briskly its legs come round, per second, and `quick` how soon it is up to speed. `pull` and
// `drag` are the spring its body rocks on, `shove` how hard a start or a stop sets it rocking, `pace` its
// walking speed and `tread` how much it steps as it turns on the spot.
export function carry(s, from, dt, { turn, quick, pull, drag, shove, pace, tread }) {
	const was = s.weight ?? loose(from.yaw)
	const next = { ...was }
	next.spin += (turn * turn * wrap(s.yaw - was.face) - 2 * turn * was.spin) * dt
	next.face = wrap(was.face + next.spin * dt)
	// An attack carries it by itself, so only its own walking counts as going.
	const speed = s.attackAt === null ? Math.hypot(s.x - from.x, s.z - from.z) / dt / pace : 0
	next.go += (clamp(speed) - was.go) * (1 - Math.exp(-quick * dt))
	// Starting throws the body back over the heels, stopping throws it on over the toes.
	next.rocking += ((shove * (was.go - next.go)) / dt - pull * was.rock - drag * was.rocking) * dt
	next.rock += next.rocking * dt
	next.shuffle += Math.abs(next.spin) * dt * tread * (1 - next.go)
	s.weight = next
}
