import { bump } from './motion.js'

// The vain Heron is never quite still. His routine and his errands say where he holds his head; this
// says what the rest of him does while he holds it. It runs on the clock and not on the beat, so he
// breathes through from one into the next, and it only changes how he is drawn.
//
// Each attitude (vain-heron-poses.js) names its own kind of stillness, from 0 to 1, and `blend` carries
// one over into the other:
//   dote    bent over his reflection, he weaves to see more of it and dips closer when he likes it
//   tower   drawn up before you, he grows taller, looks down his bill and sinks back
//   seethe  his bill is busy with your ball, so only his feathers can say what he thinks of it
//   mope    the spot is gone, or nobody was watching, and he sighs
//
// Only `dote`, `tower` and `mope` may move his head. A ball in his bill is a real ball.

const { sin } = Math

// Once in every `each` seconds, for `long` of them.
const now = (t, each, long) => bump((t % each) / long)

export function alive(pose, t) {
	const { dote = 0, tower = 0, seethe = 0, mope = 0 } = pose
	const breath = sin(1.9 * t)
	const weave = 0.6 * sin(0.83 * t) + 0.4 * sin(1.37 * t + 1)
	const closer = now(t, 4.3, 2.1)
	const taller = now(t, 3.1, 2.4)
	const sigh = now(t, 2.7, 2.2)
	// It comes over him in gusts.
	const shudder = sin(23 * t) * now(t, 1.3, 0.7)

	const x = 0.07 * weave * dote
	const y = -0.05 * closer * dote + 0.08 * taller * tower - 0.09 * sigh * mope
	const z = 0.06 * closer * dote - 0.05 * taller * tower + 0.03 * sigh * mope
	// The end of his bill keeps clear of the water, and comes down last when he looks along it at you.
	const dip = 0.02 * closer * dote - 0.07 * taller * tower - 0.05 * sigh * mope
	const { body, head, tip } = pose
	return {
		...pose,
		body: {
			x: body.x + 0.03 * weave * dote,
			y: body.y + 0.017 * breath + 0.04 * taller * tower - 0.04 * sigh * mope,
			z: body.z,
		},
		head: { x: head.x + x, y: head.y + y, z: head.z + z },
		tip: { x: tip.x + x, y: tip.y + y + dip, z: tip.z + z },
		cock: pose.cock + 0.1 * weave * dote + 0.07 * weave * tower,
		weight: {
			pitch: 0.025 * breath + 0.04 * closer * dote - 0.08 * taller * tower + 0.06 * sigh * mope,
			bank: 0.04 * weave * dote + 0.02 * shudder * seethe,
			wings:
				0.04 * breath +
				0.16 * closer * dote +
				0.14 * taller * tower +
				(0.12 + 0.1 * shudder) * seethe -
				0.05 * sigh * mope,
			crest: 0.5 * closer * dote + 0.4 * taller * tower + 0.25 * shudder * seethe - 0.5 * mope,
		},
	}
}
