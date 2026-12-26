import { bump, clamp, ease, easeOver } from './motion.js'

// What Barquero does once he has said his piece and thinks nobody is about. It is the rehearsal: next time he
// gets in himself (barquero-coracle.js). He looks both ways, lays his pole
// level for a waterline, turns his hat over and poles it across with an empty fist. It comes to rest at the
// very tip. Then he stands the pole up again, which throws the hat home, and only after that does he find you.
//
// Hook: `crossing(t)` is an act of barquero-plea.js. Besides the usual pose it holds `hat` and `pole`, both
// measured from his feet, which barquero.js wears in place of his own.

export const LENGTH = 6

const { PI, sin } = Math
const LEVEL = 0.52 // the pole starts down
const DOFF = 0.84 // the hat leaves his head
const AFLOAT = 1.48
const STROKES = [1.7, 2.36]
const FLICK = 3.98
const FLIGHT = 0.62
const HOME = FLICK + FLIGHT
const FOUND = HOME + 0.34 // he sees you
const AWAY = FOUND + 0.44 // and had been looking at the dock all along

const NEAR = -0.5 // where the hat goes aboard and where it lands, across him
const FAR = 0.83
const FRONT = -0.52 // clear of his collar
const WATER = 0.33 // the level pole, metres above his feet
const CROWN = 0.18 // from the pole up to the brim of a hat lying on its crown
const PALM = { x: 0.17, along: 0.94 } // where he carries the pole, and how far that is from its foot

const mix = (a, b, k) => a + (b - a) * k
const mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k))
// A push, then a long glide.
const surge = (u) => 1 - (1 - ease(clamp(u) ** 0.8)) ** 1.6
const during = (t, from, to, soft) => easeOver(t, from, soft) * (1 - easeOver(t, to - soft, soft))

export function crossing(t) {
	const level = easeOver(t, LEVEL, 0.5) * (1 - easeOver(t, FLICK, 0.52))
	const doff = easeOver(t, DOFF, AFLOAT - DOFF)
	const flight = clamp((t - FLICK - 0.06) / (FLIGHT - 0.06))
	const crossed = 0.42 * surge((t - STROKES[0]) / 0.85) + 0.58 * surge((t - STROKES[1]) / 1)
	const x = mix(NEAR, FAR, crossed)
	const afloat = during(t, AFLOAT - 0.05, FLICK, 0.16)
	// The swell dies away as she comes in.
	const swell = afloat * (1 - 0.8 * easeOver(t, 2.9, 0.5))
	// The pole gives under the hat, whichever side it is, and dips once more before the throw.
	const tilt = 0.075 * (x - PALM.x) * afloat + 0.09 * bump((t - FLICK + 0.16) / 0.2)
	const rise = 0.016 * sin(t * 5.2) * swell
	const y = WATER + CROWN + rise - (x - PALM.x) * tilt

	const stroke = STROKES.reduce((sum, at) => sum + bump((t - at + 0.08) / 0.55), 0)
	const hat = {
		// 1 when it has nothing to do with his head.
		k: doff * (1 - flight),
		at: [
			x,
			// Off over the brow, and home in one high arc.
			y + 0.2 * bump(doff) + 1.5 * flight * (1 - flight) * (1 + flight),
			FRONT - 0.12 * bump(doff),
		],
		roll: -tilt + 0.075 * sin(t * 5.2 + 0.9) * swell + PI * flight,
		tip: -PI * doff + 0.06 * sin(t * 4.1) * swell,
		spin: PI * flight,
	}

	// The free hand: on the brim, then a fist round a pole of its own, then left in the air.
	const brim = [
		mix(-0.31, x - 0.27, doff),
		mix(0.83, y + 0.02, doff) + hat.at[1] - y,
		mix(-0.1, FRONT, doff),
	]
	// Low and to the side, so that nothing comes between you and his eyes.
	const stern = [Math.min(x - 0.24, -0.24) - 0.1 * stroke, y + 0.16 - 0.17 * stroke, FRONT + 0.02]
	let hand = [-0.23, 0.42, -0.12]
	hand = mix3(hand, brim, easeOver(t, DOFF - 0.28, 0.26))
	hand = mix3(hand, stern, easeOver(t, AFLOAT + 0.02, 0.2))
	hand = mix3(hand, [-0.23, 0.42, -0.12], easeOver(t, FLICK + 0.05, 0.35))

	const glance = during(t, 0.05, 0.42, 0.13) - during(t, 0.4, 0.8, 0.13)
	const follow = Math.atan2(-x, 0.62) * easeOver(t, DOFF + 0.3, 0.3) * (1 - easeOver(t, FLICK, 0.3))
	const dock = easeOver(t, FLICK + 0.12, 0.3) * (1 - easeOver(t, FOUND, 0.14)) // eyes off you as it lands
	const innocent = during(t, AWAY, LENGTH, 0.16)
	const landing = bump((t - HOME) / 0.2)
	const tense = bump((t - FLICK + 0.2) / 0.34)
	return {
		busy: during(t, 0, LENGTH, 0.22),
		toward: 'you',
		hop: 0,
		turn: -0.8 * glance + follow - 0.75 * dock - 0.75 * innocent,
		chin: -0.3 * easeOver(t, DOFF + 0.3, 0.3) * (1 - easeOver(t, FLICK, 0.2)) + 0.13 * innocent,
		tilt: 0,
		sag: 0.07 * tense + 0.05 * landing,
		wide: during(t, 3.3, FLICK, 0.2) + during(t, FOUND + 0.04, AWAY + 0.1, 0.1),
		arm: easeOver(t, DOFF - 0.28, 0.2) * (1 - easeOver(t, FLICK + 0.1, 0.35)),
		hand,
		lean: 0.05 * stroke + 0.05 * crossed * afloat,
		hat,
		pole: {
			k: level,
			hand: [PALM.x, WATER + rise * 0.5, FRONT],
			along: PALM.along,
			angle: PI / 2 + tilt,
		},
	}
}
