import { bump, ease, wrap } from './motion.js'
import { SULK } from './heron-sulk.js'
import { aimed, blend, offended } from './vain-heron-poses.js'

// The long look. He bends over the pieces and considers them with the one eye and then with the other,
// in case it should turn out to be you after all. Then the head comes up, and he has you in the corner of
// one eye. He never points the bill at you: it is beneath him.
const over = { x: 0, y: 1.3, z: 0.92 }
const low = { x: 0.04, y: 2.3, z: 0.52 }
const high = { x: 0.06, y: 2.95, z: 0.3 }
const SIDELONG = 0.95 // radians to one side of you that the bill stops

export function sulking(pose, bird, t) {
	if (!bird.sulk) return pose
	const { left } = bird.sulk
	// Walked out on, he stops where he had got to.
	const age = Math.min(t, left ?? t) - bird.sulk.at
	const { peer, other, turn, said, end } = SULK
	const plain = { arch: 0, turn: 0, cock: 0, glance: 0, ...pose }
	const then = (head, pitch, rest) => ({
		...pose,
		coil: 0.55,
		lunge: 0.5,
		stuck: 0,
		stuckAge: 0,
		body: { x: 0, y: 1.42, z: -0.04 },
		head,
		tip: aimed(head, pitch),
		arch: 0.35,
		turn: 0,
		cock: 0,
		glance: 0,
		...rest,
	})
	// First the one eye, a hop of the head, and then the other.
	const swapped = ease((age - other) / 0.16)
	const side = 1 - 2 * swapped
	const hop = bump((age - other) / 0.16)
	const dab = { ...over, y: over.y + 0.16 * hop }
	let now = blend(
		plain,
		then(dab, 0.72, { turn: 0.5 * side, cock: -0.42 * side, glance: 0.7 * side }),
		ease((age - peer) / 0.45),
	)
	if (age > turn) {
		const to = wrap((bird.gaze ?? bird.yaw) - bird.yaw)
		const way = to > 0 ? 1 : -1
		const stare = then(low, 0.06, {
			turn: to - way * SIDELONG,
			cock: 0.1 * way,
			glance: way * 0.9,
			coil: 0.3,
			lunge: 0.25,
		})
		now = blend(now, stare, ease((age - turn) / 0.42))
	}
	// Words fail him. Up goes the nose, and he remembers that he was after you.
	if (age > said) {
		now = blend(now, then(high, -0.4, { coil: 0, lunge: 0, arch: 0 }), ease((age - said) / 0.3))
		now = blend(now, plain, ease((age - said - 0.35) / 0.35))
	}
	// You left. In the middle of it. Now he does point the bill at you.
	if (left !== undefined) {
		const since = t - left
		const out = ease((since - SULK.snub + 0.16) / 0.16)
		const affront = then(high, 0.1, { coil: 0, lunge: 0, arch: 0, cock: 0.25 })
		now = blend(blend(now, affront, ease(since / 0.14)), plain, out)
		return offended(now, ease(since / 0.14) * (1 - out))
	}
	if (age < peer) return pose
	const pride = ease((age - turn - 0.25) / 0.3) * (1 - ease((age - said - 0.35) / 0.35))
	return pride > 0 && age < end ? offended(now, pride) : now
}
