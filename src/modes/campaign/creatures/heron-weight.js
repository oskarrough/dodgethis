import { bump, clamp, ease, wrap } from './motion.js'
import { carry } from './weight.js'

// The weight of a Heron. She is all neck and nerves on two reeds: the head turns first and hangs still in the
// air while the body walks on beneath it, and before she strikes she opens her wings and stands tall over
// you. Her head and breast stay close to where the rules have them, since that is what you throw at.

export const carryWeight = (bird, from, dt) =>
	carry(bird, from, dt, {
		turn: 10,
		quick: 8,
		pull: 70,
		drag: 7,
		shove: 6,
		pace: bird.pace ?? 2.15,
		tread: 1.5,
	})

// Which way to draw her facing. By the time the bill comes down she has come all the way round.
export function facing(bird, { coil }) {
	if (!bird.weight) return bird.yaw
	return bird.yaw - wrap(bird.yaw - bird.weight.face) * (1 - coil)
}

// The same pose with her weight in it, for the figure to draw.
export function weighed(pose, bird, t) {
	const { weight } = bird
	if (!weight || pose.deathAge !== null) return pose
	const { coil, lunge, stuck, stuckAge } = pose
	const { spin, go, rock, shuffle } = weight
	const free = 1 - coil
	const still = (1 - go) * free
	const stride = pose.stride + shuffle

	// Up on her toes with her wings open, and then the whole of her sinks down behind the bill.
	const winding = stuckAge > 0 ? 0 : 1 - lunge
	const drop = ease((coil - 0.6) / 0.4) * winding
	const rear = ease(coil / 0.45) * winding - drop
	const shiver = drop * Math.sin(t * 58)

	// The bill is stuck in the paving. She heaves at it twice before it comes, and it comes all at once.
	const heave = stuck === 1 ? bump((stuckAge - 0.65) / 0.34) + bump((stuckAge - 1.12) / 0.4) : 0
	const freed = stuckAge > 0 && stuck < 1 ? bump(1 - stuck) : 0

	// A walking bird leaves her head where it is and then fetches it on ahead of her.
	const foot = ((((stride / Math.PI) % 1) + 1) % 1) / 0.68
	const bob = foot < 1 ? 0.5 - foot : ease((foot - 1) / 0.47) - 0.5
	const nod = 0.17 * bob * go * free
	// Standing, she cocks her head at you, first the one way and then the other.
	const cock = 0.2 * still * Math.tanh(5 * Math.sin(t * 1.15))
	const breath = still * Math.sin(t * 2)

	const move = (p, x, y, z) => ({ x: p.x + x, y: p.y + y, z: p.z + z })
	const neck = [0.03 * still * Math.sin(t * 0.8), 0.09 * rear - 0.03 * drop + 0.012 * breath, nod]
	return {
		...pose,
		stride,
		body: move(
			pose.body,
			0,
			0.13 * rear - 0.12 * drop + 0.01 * breath + 0.07 * heave,
			-0.05 * rear - 0.08 * drop - 0.16 * heave - 0.12 * freed,
		),
		head: move(pose.head, ...neck),
		tip: move(pose.tip, ...neck),
		// The head looks first, and the rest of her comes round under it.
		turn: (pose.turn ?? 0) + 0.8 * clamp(wrap(bird.yaw - weight.face), -1.3, 1.3) * free,
		cock: (pose.cock ?? 0) + cock,
		weight: {
			pitch: rock * free - 0.34 * rear + 0.2 * drop - 0.26 * heave - 0.3 * freed + 0.02 * breath,
			bank: clamp(-0.05 * spin, -0.22, 0.22) * free + 0.05 * shiver,
			wings: Math.max(rear, 0.55 * drop, 0.7 * heave, freed) + 0.25 * Math.abs(rock) * free,
			crest: Math.max(rear, drop, 0.5 * freed),
		},
	}
}
