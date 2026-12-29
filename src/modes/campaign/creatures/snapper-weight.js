import { clamp, ease, wrap } from './motion.js'

// The weight of a Snapper: how his body catches up with what his rules have already decided. The rules turn
// him in a single step and start and stop him dead. Here his head goes first, his legs step round after it,
// and he leans into a start and rocks out of a stop.
// Nothing here is read by the rules. His bite, his path and the target you throw at stay where they were.

const TURN = 18 // how briskly his legs come round, per second
const GO = 11 // and how soon he is up to speed, or standing
const SPRING = { pull: 150, drag: 11 } // the rock of his body on his legs

const loose = (yaw) => ({ face: yaw, spin: 0, go: 0, rock: 0, rocking: 0, shuffle: 0 })

// Called once a step after his rules have moved him. `from` is where he stood before it. The record is
// replaced, never changed, so a frame kept for the replay holds the moment it was taken.
export function carryWeight(s, from, dt) {
	const was = s.weight ?? loose(s.yaw)
	const next = { ...was }
	const off = wrap(s.yaw - was.face)
	next.spin += (TURN * TURN * off - 2 * TURN * was.spin) * dt
	next.face = wrap(was.face + next.spin * dt)
	// A bite carries him by itself, so only his own walking counts as going.
	const speed = s.attackAt === null ? Math.hypot(s.x - from.x, s.z - from.z) / dt / 4.9 : 0
	next.go += (clamp(speed) - was.go) * (1 - Math.exp(-GO * dt))
	// Starting throws his body back over his heels, stopping throws it on over his toes.
	const shove = (was.go - next.go) / dt
	next.rocking += (14 * shove - SPRING.pull * was.rock - SPRING.drag * was.rocking) * dt
	next.rock += next.rocking * dt
	next.shuffle += Math.abs(next.spin) * dt * 1.9 * (1 - next.go)
	s.weight = next
}

// The same pose with his weight in it, for the figure to draw.
export function weighed(pose, s, t) {
	const { weight } = s
	if (!weight || pose.deathAge !== null || pose.dizzy >= 0) return pose
	const { coil, chomp, skid } = pose
	const { spin, go, rock, shuffle } = weight
	// Turning on the spot, he treads round in small steps.
	const stride = pose.stride + shuffle
	const held = 1 - chomp
	const free = (1 - coil) * held
	// Once his heels have stopped sliding he is standing again.
	const still = (1 - go) * free * (skid > 0 ? ease((skid - 0.35) / 0.2) : 1)
	const foot = ((stride % Math.PI) + Math.PI) % Math.PI
	const land = foot < 1.1 ? Math.sin((Math.PI * foot) / 1.1) * go * free : 0
	// Before he bites he rears up with his mouth open, hangs there shivering, and drops his weight
	// into his haunches at the last. It takes just as long as it did.
	// `coil` runs back down as he springs, so `wound` keeps him from rearing a second time on the way.
	const wound = held > 0 ? coil / held : 1
	const drop = ease((wound - 0.72) / 0.28)
	const rear = ease(wound / 0.4) * (1 - drop) * held
	const crouch = drop * held
	const shiver = ease((wound - 0.35) / 0.3) * held * Math.sin(t * 62)
	// Teeth shut on nothing: the rest of him arrives after them.
	const after = skid > 0 ? Math.sin(skid * 17) * Math.exp(-skid * 5) : 0
	const breath = Math.sin(t * 3.4)
	return {
		...pose,
		stride,
		weight: {
			go,
			stepping: clamp(Math.abs(spin) / 5) * free,
			// The head looks first, and the legs come round under it.
			twist: 0.6 * clamp(wrap(s.yaw - weight.face), -1.1, 1.1) * held,
			bank:
				clamp(-0.05 * spin, -0.3, 0.3) * held + 0.035 * shiver + 0.045 * still * Math.sin(t * 1.7),
			pitch: (0.17 * go + rock + 0.1 * land) * free - 0.27 * rear + 0.3 * crouch + 0.34 * after,
			back: -0.2 * rear - 0.42 * crouch,
			// Stopped in mid-stride, he would otherwise hang there with a foot in the air.
			sink:
				0.24 * Math.abs(Math.sin(stride)) * (1 - go) * free -
				0.2 * rear +
				0.16 * crouch +
				0.08 * land +
				0.12 * Math.max(0, after),
			squash: 0.16 * crouch - 0.12 * rear + 0.09 * land + 0.025 * still * breath,
			// Rearing, he drops his chin rather than throw up his brow, and never takes his eyes off you.
			glare: 0.2 * rear,
			gape: 0.7 * rear + 0.3 * crouch + 0.05 * still * (1 + breath),
		},
	}
}
