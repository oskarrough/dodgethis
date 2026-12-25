import { plateHalf } from '../devices.js'
import { flightRail } from './route-rails.js'
import { rail } from './west-bridge.js'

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
const flight = { foot: [-1.8, 63], steps: 12 } // the stairs, as archipelago.js builds them
// The middle of a step, counted from the top one, 0.
function tread(step) {
	const [low, last] = flight.foot
	const deep = (middle - half - last) / flight.steps
	return {
		y: y - ((y - low) / flight.steps) * (step + 1),
		z: middle - half - deep * (step + 0.5),
	}
}
const beds = [75.15, middle, 77.85]

export const lodgeSpots = {
	slab,
	// At the slab's far edge, so whoever stands on the rest of it has him and the door in one look.
	keeper: { x: slab.x - 0.5, y, z: slab.z + 0.12 },
	gate: { x: gate.x, y, z: middle, height: gate.height },
	// Where he lands in front of whoever runs at the shut gate, how near him they may come, and the free
	// strips along either rail by which he goes home.
	meet: { x: -61.1, z: middle, line: -59.8, half: 1.1, lanes: [75, 78], turn: -60.2 },
	little: beds.map((z) => ({ x: room.west - 0.42, y: sill, z })),
	shutters: { half: nook.half + 0.1, top: sill + nook.tall + 0.1 },
	stairs: { x: -53, z: 73 }, // the way on, down to the Snapper
	below: { x: -53, z: 60 },
	// The bells by their middles, and how far before one a ball is let go to ring it.
	bell: { x: room.west - 0.12, y: sill + nook.tall + 0.58, before: 0.5 },
	// How the little ones leave their room once all three are up: by the walls, round whoever stands in the
	// middle, out of the door and along the rail to the head of the stairs, where they wait.
	exit: {
		floor: y,
		down: room.west + 0.7,
		walls: [75.05, 77.95],
		turn: -64,
		door: [-62.5, -60.9],
		side: 0.45, // either side of the door's middle
	},
	// The last bell's spark: the wall it starts from, and where in the doorway it waits.
	spark: {
		wall: room.west,
		bell: { x: room.west - 0.12, y: sill + nook.tall + 0.58 },
		door: { x: gate.x, y: y + 1.65, z: middle },
	},
	// They wait on the steps.
	lane: [
		{ x: -57, z: 75 },
		{ x: -54, z: 75.1 },
	],
	queue: [
		[-54.1, 1],
		[-54, 5],
		[-51.9, 3],
	].map(([x, step]) => ({ x, ...tread(step) })),
	// Where the Snapper waits for you, before the race's mouth, his way down, and how far he minds you. `midway`
	// is where he comes down if you stand on his flagstone.
	snapper: {
		seat: { x: -51.4, y, z: middle, rest: -Math.PI / 2 },
		head: { x: -53, z: 75 },
		foot: { x: -53, z: flight.foot[1] },
		midway: { x: -53, y: flight.foot[0], z: 59.2 },
		reach: { west: -68, east: -49.6, north: 51, south: 79 },
	},
	ramp: (z) =>
		z > middle - half
			? y
			: y + ((z - middle + half) * (y - flight.foot[0])) / (middle - half - flight.foot[1]),
	// On the post at the head of those stairs, over the rail, where the room's door frames it.
	lamp: { x: -54.73, y: y + 2.98, z: middle - half + 0.14 },
	// Little flags from that post to its fellow across the stairs' head.
	pennants: { from: -54.6, to: -51.4, y: y + 2.56, z: middle - half + 0.14 },
	// Past the door, with the whole of the walker clear of it.
	within: ({ x, y: at, z }) =>
		x < room.east && x > back && Math.abs(z - middle) < half && at > y - 0.5 && at < y + 2.6,
}

const shutter = (i) => `doorkeeper:bed-${i}`

// A fall from the porch or the landing ends on the porch again, facing the stairs.
const stood = { x0: porch.west, x1: -50.6, z0: 71, z1: 83 }
const over = { x0: -64, x1: -46, z0: 66, z1: 87 }
const inside = (box, { x, z }) => x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1
export const backOnPorch = (last, at) =>
	inside(stood, last) && inside(over, at) && Math.abs(last.y - y) < 1
		? { x: -56.6, y, z: 76.4, yaw: -0.8, pitch: 0 }
		: null

export function buildDoorkeeperLodge({ block, dome }) {
	const mid = (a, b) => (a + b) / 2
	const top = y + 3
	block('sand', mid(porch.east, back), middle, porch.east - back, half * 2, y - 2.4, y, 0.08)
	block('porcelain', -61.6, middle, 5.6, 3.2, y - 12, y - 2.3, 0.2)
	for (const s of [-1, 1]) {
		// The west bridge's rail runs along the porch, on the stairs' side as far as their head.
		const kerb = middle + s * (half - 0.14)
		rail({ block }, [porch.west, kerb], [s < 0 ? lodgeSpots.lamp.x + 0.1 : porch.east, kerb])
		block('porcelain', mid(porch.west, back), kerb, porch.west - back, 0.28, y, y + 2.1, 0.05)
		block('celadon', mid(room.east, back), kerb, room.east - back, 0.44, y + 2.1, y + 2.26, 0.05)
		// Either side of the door, a pier with a little cap.
		const pier = half + 0.25 - gate.half
		const z = middle + s * (gate.half + pier / 2)
		block('porcelain', gate.x, z, 0.6, pier, y, y + gate.height, 0.05)
		dome('biscuit', gate.x, middle + s * 1.95, top + 0.14, 0.34)
	}
	const { lamp } = lodgeSpots
	// Past the stairs' head it closes the landing's corner, and goes down the steps on either side
	// as far as the Snapper's court.
	const corner = 2 * lodgeSpots.stairs.x - lamp.x
	rail({ block }, [corner - 0.1, lamp.z], [-50.7, lamp.z])
	const [low, last] = flight.foot
	for (const px of [lamp.x, corner]) {
		flightRail({ block }, px, [y, middle - half], flight.foot, flight.steps)
		// The court's wall ends beside the lowest step. A tall post keeps anyone up there off the bars.
		block('biscuit', px, last + 0.2, 0.34, 0.34, low, low + 5.4, 0.05)
		block('celadon', px, last + 0.2, 0.46, 0.46, low + 5.4, low + 5.5, 0.03)
	}
	block('biscuit', lamp.x, lamp.z, 0.3, 0.3, y, lamp.y - 0.3, 0.05)
	block('celadon', lamp.x, lamp.z, 0.42, 0.42, lamp.y - 0.36, lamp.y - 0.26, 0.03)
	block('biscuit', corner, lamp.z, 0.3, 0.3, y, lamp.y - 0.3, 0.05)
	block('celadon', corner, lamp.z, 0.42, 0.42, lamp.y - 0.36, lamp.y - 0.26, 0.03)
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
			give: 0.03, // or it stops half open against whoever runs at it, as if he had only been too slow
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
