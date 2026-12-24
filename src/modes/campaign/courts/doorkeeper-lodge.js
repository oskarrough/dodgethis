import { plateHalf } from '../devices.js'

// The doorkeeper's lodge, at the end of the west bridge where the road turns down to the Snapper.
// Walk straight on instead and you come to a porch, a teal door and a small pot standing on the
// slab that opens it. He is far too light (creatures/doorkeeper.js). Behind the door his three
// little ones sleep in the wall, each behind a shutter with a bell over it.
//
// The slab has room for a walker beside him, and lies far enough from the door that nobody
// strolls through on borrowed weight. Whoever dashes through all the same has opened it for good.
export const LODGE_GATE = 'doorkeeper:gate'
const y = 0.9 // the west landing's deck
const middle = 76.5
const half = 2.2
const porch = { east: -55.2, west: -61.4 }
const room = { east: -62, west: -66.4 }
const back = -67.3
const gate = { x: -61.7, half: 0.9, height: 2.2 }
const slab = { x: -57.3, y, z: 77.45 }
const sill = y + 0.42 // the little ones' floor
const nook = { half: 0.38, tall: 0.72 }
const beds = [75.15, middle, 77.85]

export const lodgeSpots = {
	slab,
	// Back in the corner of the slab, which leaves the rest of it plainly empty.
	keeper: { x: slab.x - 0.3, y, z: slab.z + 0.3 },
	gate: { x: gate.x, y, z: middle, height: gate.height },
	little: beds.map((z) => ({ x: room.west - 0.42, y: sill, z })),
	stairs: { x: -53, z: 73 }, // the way on, down to the Snapper
	// Past the door, with the whole of the walker clear of it.
	within: ({ x, y: at, z }) =>
		x < room.east && x > back && Math.abs(z - middle) < half && at > y - 0.5 && at < y + 2.6,
}

const shutter = (i) => `doorkeeper:bed-${i}`

export function buildDoorkeeperLodge({ block, dome }) {
	const mid = (a, b) => (a + b) / 2
	const top = y + 3
	block('sand', mid(porch.east, back), middle, porch.east - back, half * 2, y - 2.4, y, 0.08)
	block('porcelain', -61.6, middle, 5.6, 3.2, y - 12, y - 2.3, 0.2)
	for (const s of [-1, 1]) {
		// The porch's kerbs run on from the landing's; the lodge's walls stand taller behind them.
		const kerb = middle + s * (half - 0.14)
		block(
			'biscuit',
			mid(porch.east, porch.west),
			kerb,
			porch.east - porch.west,
			0.28,
			y,
			y + 0.35,
			0.05,
		)
		block('porcelain', mid(porch.west, back), kerb, porch.west - back, 0.28, y, y + 2.1, 0.05)
		block('celadon', mid(room.east, back), kerb, room.east - back, 0.44, y + 2.1, y + 2.26, 0.05)
		// Either side of the door, a pier with a little cap.
		const pier = half + 0.25 - gate.half
		const z = middle + s * (gate.half + pier / 2)
		block('porcelain', gate.x, z, 0.6, pier, y, y + gate.height, 0.05)
		dome('biscuit', gate.x, middle + s * 1.95, top + 0.14, 0.34)
	}
	block('oxide', gate.x, middle, 0.6, half * 2 + 0.5, y + gate.height, top, 0.06)
	block('celadon', gate.x, middle, 0.86, half * 2 + 0.76, top, top + 0.14, 0.05)

	// The wall the little ones sleep in: a sill, the cheeks between their beds, a head and a back.
	const deep = room.west - back
	const x = mid(room.west, back)
	const head = sill + nook.tall
	block('oxide', x, middle, deep, half * 2, y, sill, 0.03)
	block('oxide', x, middle, deep, half * 2, head, head + 0.24, 0.05)
	block('oxide', back + 0.06, middle, 0.12, half * 2, sill, head, 0.01)
	const edges = [
		middle - half,
		...beds.flatMap((z) => [z - nook.half, z + nook.half]),
		middle + half,
	]
	for (let i = 0; i < edges.length; i += 2)
		block('oxide', x, mid(edges[i], edges[i + 1]), deep, edges[i + 1] - edges[i], sill, head, 0.02)

	// A window over the shelf, with the sky behind the bells. A hop clears the shelf alone, so the walls'
	// coping runs on across it; the glazing bars stand behind the bells, out of the way of a throw.
	// Any further back and the front of the shelf is a step to hop again from.
	const pane = room.west - 0.49
	block('celadon', pane, middle, 0.16, half * 2, y + 2.1, y + 2.26, 0.05)
	for (const z of [middle - half + 0.2, 75.825, 77.175, middle + half - 0.2])
		block('porcelain', pane, z, 0.12, 0.16, head + 0.2, y + 2.14, 0.03)
}

// Append after every other world device so earlier ones keep their slots in saved frames.
export function doorkeeperDevices() {
	return [
		{
			device: 'door',
			id: LODGE_GATE,
			travel: 0.4,
			x: gate.x,
			y,
			z: middle,
			halfX: 0.16,
			halfZ: gate.half,
			height: gate.height,
		},
		{ device: 'plate', ...slab, to: [LODGE_GATE] },
		...beds.flatMap((z, i) => [
			{
				device: 'door',
				id: shutter(i),
				travel: 0.35,
				x: room.west - 0.1,
				y: sill,
				z,
				halfX: 0.05,
				halfZ: nook.half,
				height: nook.tall,
			},
			{
				device: 'target',
				// At the very front of the shelf, or its edge stops a ball thrown from close below.
				x: room.west - 0.12,
				y: sill + nook.tall + 0.24,
				z,
				r: 0.25,
				centre: 0.34,
				stays: true, // once awake, a second ball does not send them back to sleep
				to: [shutter(i)],
			},
		]),
	]
}

// Feet on the slab, for the keeper's own weight.
export const onSlab = ({ x, z }) =>
	Math.abs(x - slab.x) <= plateHalf && Math.abs(z - slab.z) <= plateHalf
