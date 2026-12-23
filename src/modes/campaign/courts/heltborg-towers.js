// The slim upright slabs gathered round Heltborg's outer towers, as a potter would stand
// them on edge: each of its own height, stepping in as they rise, with tall slots left open.
//
// They are drawn only. The old masses still stand inside each bundle, dark now, and they are
// what a ball strikes and what a bold jump from the roof can land on. So no slab here may rise
// through one of those tops, or stand anywhere a traveller can walk.
//
// West is -x and the sun comes from there; the causeway arrives from +z. `turn` swings a slab's
// face from south towards east, in radians. An outline runs in [across, height] on that face.

const FOOT = -12 // metres; every slab stands in the cloud
const { cos, sin, PI } = Math

// Part of an ellipse, as points: from angle a to b round (x, y).
function arc(x, y, rx, ry, a, b, n = 12) {
	return Array.from({ length: n + 1 }, (_, i) => {
		const t = a + ((b - a) * i) / n
		return [x + rx * cos(t), y + ry * sin(t)]
	})
}
const window = (x, y, w = 0.5, h = 1.3) => [
	[x - w / 2, y],
	[x + w / 2, y],
	[x + w / 2, y + h],
	[x - w / 2, y + h],
]
// A slot with a round head.
const slot = (x, low, high, half) => [
	[x - half, low],
	[x + half, low],
	...arc(x, high - half, half, half, 0, PI),
]

// One slab, `w` across and `d` thick. `west` and `east` round its shoulders, each [across, down];
// `flare` splays the foot; `gate` is an opening that runs right down into the cloud.
function fin(clay, x, z, w, d, top, options = {}) {
	const { turn = 0, flare = 0.9, west, east, gate, holes = [], bevel = 0.09 } = options
	const side = (s, shoulder) => {
		const [across, down] = shoulder ?? [0, 0]
		const spring = top - down
		const edge = Array.from({ length: 9 }, (_, i) => {
			const t = i / 8
			return [s * (w / 2 + flare * (1 - t) ** 3), FOOT + (spring - FOOT) * t]
		})
		if (!shoulder) return edge
		const round = arc(s * (w / 2 - across), spring, s * across, down, 0, PI / 2, 14)
		return [...edge, ...round.slice(1)]
	}
	const outline = [...side(-1, west), ...side(1, east).reverse()]
	if (gate) {
		const [at, half, high] = gate
		outline.push([at + half, FOOT], ...arc(at, high - half, half, half, 0, PI), [at - half, FOOT])
	}
	return { clay, x, z, turn, d, top, outline, holes, bevel }
}

// A hoop of clay no thicker than a wrist from down here, sprung off the side of a slab.
function hoop(clay, x, z, r, rise, foot, d, turn = 0) {
	const t = 0.34
	const outline = [
		[-r, foot],
		...arc(0, rise, r, r, PI, 0, 28),
		[r, foot + 6],
		[r - t, foot + 6],
		...arc(0, rise, r - t, r - t, 0, PI, 28),
		[-r + t, foot],
	]
	return { clay, x, z, turn, d, top: rise + r, outline, holes: [], bevel: 0.05 }
}

const ochre = 'biscuit',
	red = 'oxide',
	pale = 'sand'

export function heltborgTowers(block) {
	const slabs = [
		// East of the gate: a slab with shelves, the hoop over it, the needle's eye, and the pinnacle.
		fin(red, 19.9, 8.4, 1.5, 1.9, 19.2, { turn: -0.12, holes: [window(0, 13, 0.3, 1.6)] }),
		hoop(ochre, 21.9, 7.7, 2.3, 26.6, 17.5, 0.55, -0.12),
		fin(ochre, 25, 7.3, 1.7, 1.2, 33.4, { turn: -0.1, holes: [window(0.1, 27.5, 0.3, 1.6)] }),
		fin(ochre, 25, 9.1, 4, 1.2, 22.6, {
			turn: -0.14,
			west: [1.6, 2.2],
			east: [1.6, 2.2],
			gate: [0, 1, 20.8],
		}),
		// The slab with the small door, over an arch of its own.
		fin(ochre, 29.6, 7.8, 3, 1.4, 28.6, {
			turn: -0.16,
			east: [1.2, 1.2],
			gate: [0.1, 0.95, 3.4],
			holes: [
				window(-0.75, 7, 0.7, 1.75),
				window(0.7, 20.4, 0.34, 1.5),
				window(0.7, 11, 0.34, 1.3),
			],
		}),
		fin(ochre, 31.6, 3.4, 3.6, 1.4, 25.4, { turn: -0.2, gate: [-0.2, 0.65, 23.4] }),
		fin(red, 29.4, 0.6, 1.5, 3.4, 28),
		fin(ochre, 33.7, 6.6, 2.6, 1.4, 20.4, {
			turn: -0.2,
			flare: 2.2,
			holes: [window(0.3, 16.4, 0.36, 1.5), window(0.4, 3, 0.34, 1.3)],
		}),
		// The low arch at its foot, and thin slabs behind it.
		fin(ochre, 15.9, 8.3, 4, 1.2, 10.8, {
			flare: 0.4,
			turn: -0.1,
			west: [2.7, 4.4],
			gate: [0.1, 1.1, 8],
			holes: [],
		}),
		fin(red, 17.3, 4.3, 1.1, 3.6, 20.4, { holes: [slot(0, 12, 18, 0.17)] }),
		fin(ochre, 16.8, -1.9, 3.6, 1, 17.4, { west: [1.5, 1.5], gate: [0.2, 0.7, 15.6] }),
		fin(red, 21.8, -5.6, 1.4, 4, 24.6),
		fin(ochre, 19.8, -11.6, 1.6, 4.6, 27.4),
		fin(red, 13.4, -8.6, 2.6, 0.9, 25, { east: [1.4, 2], gate: [-0.2, 0.5, 23] }),

		// West: the swept shoulder over its own deep arch.
		{
			...fin(ochre, 0, 0, 1, 1, 1),
			x: -15.1,
			z: 10.6,
			d: 1.3,
			turn: 0.06,
			top: 20.4,
			outline: [
				[-4.2, FOOT],
				[-3.5, 1],
				[-3.35, 5.4],
				...arc(-0.95, 5.4, 2.4, 3.6, PI, PI / 2, 12).slice(1),
				...arc(-0.95, 11.6, 1.55, 2.6, -PI / 2, 0, 12).slice(1),
				[0.6, 17.6],
				...arc(1.9, 17.6, 1.3, 2.8, PI, PI / 2, 10).slice(1),
				[2.9, 20.4],
				[2.95, 2],
				[3.3, FOOT],
				[2, FOOT],
				...arc(-0.2, 3.6, 2.1, 2.9, 0, PI, 20),
				[-2.5, FOOT],
			],
			holes: [slot(1.8, 9.6, 15.4, 0.2), window(2.1, 17, 0.3, 1.1)],
		},
		// The pinnacle, its two slotted companions and the long outer flank.
		fin(ochre, -19.8, 11, 1.5, 2.1, 27.4, { turn: 0.14, holes: [window(0.1, 21.5, 0.34, 1.7)] }),
		fin(ochre, -23.4, 10.9, 3.1, 1.3, 18.6, {
			turn: 0.14,
			west: [1.7, 2.4],
			gate: [-0.35, 0.55, 16.4],
		}),
		fin(red, -26.6, 6.4, 1.2, 4.4, 25),
		fin(ochre, -30, 6.4, 3.4, 1.4, 17.8, {
			turn: 0.2,
			flare: 2.6,
			west: [2.3, 7],
			gate: [0.7, 0.45, 13.5],
			holes: [window(-0.6, 7, 0.36, 1.5)],
		}),
		fin(red, -23, 0.6, 1.5, 4.6, 26.4),
		fin(ochre, -18.7, 3.45, 2.7, 0.9, 27.6, { turn: 0.05, holes: [slot(0.2, 22.6, 26.6, 0.4)] }),
		// Two tall eyes beside the gate tower, with the sky in them.
		fin(ochre, -14.25, 4.15, 1.8, 1.1, 32, { gate: [0.05, 0.42, 30.2], west: [0.7, 1] }),
		fin(red, -13.7, 1, 2.6, 1, 30.4, { gate: [0, 0.6, 28.4] }),
		fin(ochre, -13.4, -3.4, 1.1, 3, 25.6),
		fin(red, -18.7, -10.6, 1.5, 5, 29.6),
		fin(ochre, -14.6, -7.4, 3.6, 0.9, 26.4, { east: [1.7, 2.2], gate: [0.1, 0.7, 23.4] }),
		fin(ochre, -12.6, -15.4, 3.4, 1, 27.8, { west: [1.6, 2], gate: [0.2, 0.55, 24] }),

		// Behind the arcade, for whoever looks back from the north.
		fin(red, -1.6, -22.2, 2.2, 1.2, 28, { gate: [0, 0.5, 26] }),
		fin(ochre, 2.2, -22.4, 3.2, 1, 25.6, { east: [1.6, 2.4], gate: [-0.3, 0.6, 22] }),
		fin(ochre, 6.6, -22.1, 1.5, 1.8, 30.4),
		fin(red, 10.2, -18.6, 1.3, 4, 26.6),
	]
	// Five shelves up the shaft, a teal landing in the other bundle, and a stair to a small door.
	for (const [i, y] of [4.6, 7.4, 10.3, 13.3, 16.4].entries())
		block(pale, 20.5 + i * 0.35, 9.9, 2.5, 1.7, y, y + 0.3, 0.05)
	block('celadon', -21.4, 10.9, 1.9, 1.5, 12.4, 12.75, 0.05)
	for (let i = 0; i < 11; i++)
		block(pale, 25.7 + i * 0.33, 9.2 - i * 0.02, 0.34, 0.9, 3.4 + i * 0.29, 3.9 + i * 0.29, 0.03)
	return slabs
}
