import { clamp, ease, wrap } from './motion.js'
import { carry } from './weight.js'

// The weight of a Snapper. His head goes first and his legs step round after it, and he leans into a start
// and rocks out of a stop.

export const carryWeight = (s, from, dt) =>
	carry(s, from, dt, {
		turn: 18,
		quick: 11,
		pull: 150,
		drag: 11,
		shove: 14,
		pace: 4.9,
		tread: 1.9,
	})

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
