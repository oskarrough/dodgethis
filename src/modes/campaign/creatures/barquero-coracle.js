import { bump, clamp, easeOver as ease } from './motion.js'

// A ferryman without water. He has sent his hat across empty (barquero-crossing.js), knocked at the dry
// dock with his pole and listened. If you are still standing there he looks over each shoulder, turns his hat upside down, hops in and punts it about on the top of his post. The last
// shove is too good, and round he goes. When the hat has done turning he is face to face with you. He hops
// out, the hat goes back on his head and nothing whatever has happened.
//
// barquero-plea.js plays `coracling(t)` as one of his acts; barquero.js wears its `craft`.

const { PI, sin, cos } = Math

export const LENGTH = 5.9
const OFF = 0.72 // the hat leaves his head
const IN = 1.3 // both feet in it
const SHOVES = [1.42, 2.08, 2.74]
const WHIRL = SHOVES[2] + 0.12
const SEEN = 4.45 // it has stopped, and there you are
const OUT = 4.95
const ON = 5.38
const DECK = 0.15 // metres his hem stands above the post, on the upturned brim

const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const during = (t, from, to, soft = 0.2) => ease(t, from, soft) * (1 - ease(t, to - soft, soft))

// Turns made so far: two honest shoves that hardly bring her round, then one that gets away from him.
function turns(t) {
	const u = clamp((t - WHIRL) / (SEEN - WHIRL))
	return (
		0.1 * (ease(t, SHOVES[0] + 0.1, 0.5) + ease(t, SHOVES[1] + 0.1, 0.5)) +
		1.8 * (1 - (1 - u) ** 2.4)
	)
}

export function coracling(t) {
	const glance = during(t, 0.08, 0.42, 0.13) - during(t, 0.4, 0.76, 0.13)
	const doff = during(t, 0.55, 1.02, 0.16)
	const off = ease(t, OFF, IN - OFF - 0.08) - ease(t, OUT, ON - OUT)
	const afloat = ease(t, IN - 0.05, 0.12) * (1 - ease(t, OUT, 0.15))
	const whirl = during(t, WHIRL, SEEN + 0.05, 0.25)
	const caught = during(t, SEEN - 0.05, OUT + 0.05, 0.1)
	const straighten = during(t, ON - 0.02, LENGTH - 0.02, 0.18)
	const landed = bump((t - IN) / 0.26) + bump((t - ON) / 0.24)

	// The pole goes in ahead of him and comes out behind, and swings forward again clear of the stone.
	let z = -0.36
	let clear = 0.2
	let effort = 0
	for (const at of SHOVES) {
		if (t < at) break
		const push = ease(t, at, 0.34)
		const recover = ease(t, at + 0.36, 0.26)
		z = -0.36 + 0.78 * push * (1 - recover)
		clear = 0.2 * (1 - ease(t, at - 0.08, 0.08)) + 0.26 * bump((t - at - 0.36) / 0.28)
		effort = bump((t - at) / 0.42)
	}
	// Let go, he carries it across him like a man on a tightrope, until he remembers himself.
	const across = ease(t, WHIRL + 0.18, 0.3) * (1 - ease(t, OUT - 0.05, 0.35))
	const foot = mix([0.47, clear - DECK, z], [-0.92, 0.36, -0.36], across)
	const grip = mix([0.4, 0.62 - 0.08 * effort, z * 0.35 - 0.04], [0.36, 0.42, -0.35], across)

	const wobble = afloat * (0.05 + 0.1 * whirl) * (1 - 0.8 * caught)
	let hand = [-0.3, 0.6, -0.2]
	hand = mix(hand, [-0.35, 0.93, -0.1], doff)
	hand = mix(hand, [-0.46, 0.78 + 0.06 * sin(t * 9), -0.06], afloat * (1 - across))
	hand = mix(hand, [-0.34, 0.4, -0.35], across)
	hand = mix(hand, [-0.33, 0.93, -0.1], straighten)
	return {
		busy: during(t, 0, LENGTH, 0.25),
		toward: 'you',
		hop: 0.3 * bump((t - 0.98) / (IN - 0.98)) + 0.26 * bump((t - OUT) / (ON - OUT)),
		turn: 0.95 * glance,
		chin: 0.12 * whirl - 0.1 * effort + 0.2 * straighten - 0.12 * doff,
		tilt: 0.3 * ease(t, ON - 0.1, 0.1) * (1 - ease(t, ON + 0.2, 0.16)),
		sag: 0.07 * landed + 0.06 * effort,
		wide: caught + 0.5 * whirl,
		arm: Math.max(doff, afloat, across, straighten),
		hand,
		craft: {
			off, // 0 on his head, 1 underfoot
			side: 0.3 * Math.sqrt(Math.max(0, sin(PI * off))), // out from him early, so it clears the coat
			loft: 0.3 * bump((t - OUT) / (ON - OUT)),
			flip: PI * (ease(t, OFF, IN - OFF - 0.08) + ease(t, OUT, ON - OUT)),
			raise: DECK * ease(t, 1.12, IN - 1.12) * (1 - ease(t, OUT + 0.15, ON - OUT - 0.15)),
			pitch: wobble * cos(t * 7.4) - 0.09 * effort * afloat,
			roll: wobble * sin(t * 7.4),
			punt: ease(t, IN - 0.2, 0.25) * (1 - ease(t, OUT + 0.05, 0.4)),
			spin: 2 * PI * turns(t),
			foot,
			grip,
		},
	}
}
