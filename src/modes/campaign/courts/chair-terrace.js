import {
	DRAIN_BAY as bay,
	DRAIN_BED as bed,
	DRAIN_ROOF as roof,
	drainHook as hook,
	drainWest as x,
} from './aqueduct-drain.js'

// The chair's terrace, off the far end of the Drowned Stair. The passage's middle bay opens south
// onto a low covered terrace and, past a teal gate, a balcony that looks back along the falls. A
// small wooden chair sits by the falls watching the water. Throw a ball past it and it bolts under
// the table, where a plate lies, and the gate sinks. It creeps back out only while it hears your
// feet, so every step you take towards the gate brings it nearer home (creatures/chair.js). A socket
// on the terrace holds the gate too, for as long as your ball stays in it, and a lever on the
// balcony lets you out again.
//
// The terrace and balcony are roofed low and railed: a jump under the roof can't clear the rail,
// and the gap between rail and roof is narrower than a walker, so nobody comes in from the sea.
//
// Distances are `west` of the Water landing's opening, as in aqueduct-drain.js.
export const CHAIR_GATE = 'chair:gate'
const sill = bed + 0.85 // rail tops: above the highest a walker's feet reach under the roof
const eaves = bed + 1.95 // the roof's underside: a walker is 1.15 tall
const slab = bed + 2.25
const north = hook.z - 1.3 // the passage's clear span is 2.6
const south = hook.z + 1.3
const wall = hook.z + 3 // the passage's outer south face
const terrace = { east: 10, west: 14.15, south: 92.1 }
const balcony = { west: 15.65, south: 94.5 }
const gate = { from: 11.2, to: 12.8 }

// Where the chair lives and where it hides, in world coordinates.
export const chairSpots = {
	home: { x: x(13.35), y: bed, z: hook.z + 0.35 }, // just in from the kerb, watching the falls
	hide: { x: x(11.55), y: bed, z: hook.z - 0.55 }, // under the table, on the plate
	table: {
		x: x(11.55),
		z: hook.z - 0.55,
		half: 0.6,
		low: bed + 0.6,
		top: bed + 0.72,
	},
}

export function buildChairTerrace({ block, backdrop }) {
	const mid = (a, b) => (a + b) / 2
	const bx = x(mid(bay.from, bay.to))
	const bw = bay.to - bay.from
	// The middle bay: a plain wall to the north, a lintel at the arches' crown, and to the south a
	// doorway as low as the terrace roof.
	block('porcelain', bx, mid(hook.z - 3, north), bw, north - (hook.z - 3), bed, roof)
	block('porcelain', bx, hook.z, bw, south - north, bed + 2.5, roof)
	block('porcelain', bx, mid(south, wall), bw, wall - south, eaves, roof)

	// The terrace floor and the balcony's, on a pier of their own.
	const tx = x(mid(terrace.east, terrace.west))
	const tw = terrace.west - terrace.east
	block('celadon', tx, mid(wall, terrace.south), tw, terrace.south - wall, -3.2, bed, 0.06)
	const bxw = x(mid(terrace.east, balcony.west))
	const bww = balcony.west - terrace.east
	block(
		'celadon',
		bxw,
		mid(terrace.south, balcony.south),
		bww,
		balcony.south - terrace.south,
		-3.2,
		bed,
		0.06,
	)
	block('celadon', x(12.6), mid(wall, balcony.south), 4.6, balcony.south - wall, -14, -3.1, 0.2)

	// The back wall, up to the roof, along both.
	block('porcelain', x(10.25), mid(wall, balcony.south), 0.5, balcony.south - wall, bed, slab)
	// Rails along the open sides, and posts from the rails to the roof.
	block('oxide', x(14), mid(wall, terrace.south), 0.3, terrace.south - wall, bed, sill, 0.05)
	block(
		'oxide',
		x(mid(terrace.west, balcony.west)),
		terrace.south + 0.15,
		balcony.west - terrace.west,
		0.3,
		bed,
		sill,
		0.05,
	)
	block(
		'oxide',
		x(balcony.west - 0.15),
		mid(terrace.south, balcony.south),
		0.3,
		balcony.south - terrace.south,
		bed,
		sill,
		0.05,
	)
	block('oxide', bxw, balcony.south - 0.15, bww - 0.6, 0.3, bed, sill, 0.05)
	for (const [w, z] of [
		[14, wall + 0.15],
		[14, mid(wall, terrace.south)],
		[balcony.west - 0.15, terrace.south + 0.15],
		[balcony.west - 0.15, balcony.south - 0.15],
		[12.8, balcony.south - 0.15],
	])
		block('porcelain', x(w), z, 0.3, 0.3, sill, eaves, 0.04)

	// The gate wall between them, with the gate in it (the door is in chairDevices).
	const gz = terrace.south + 0.2
	block('porcelain', x(mid(10.5, gate.from)), gz, gate.from - 10.5, 0.4, bed, slab)
	block('porcelain', x(mid(gate.to, terrace.west)), gz, terrace.west - gate.to, 0.4, bed, slab)

	// The roofs, a little proud of the rails.
	block(
		'porcelain',
		x(mid(terrace.east, 14.45)),
		mid(wall, terrace.south),
		14.45 - terrace.east,
		terrace.south - wall,
		eaves,
		slab,
		0.08,
	)
	block(
		'porcelain',
		x(mid(terrace.east, 15.95)),
		mid(terrace.south, 94.8),
		15.95 - terrace.east,
		94.8 - terrace.south,
		eaves,
		slab,
		0.08,
	)

	// The table against the bay's north wall. Its top keeps a walker's feet off the plate, which
	// shows a hand's width beyond it all round; the chair goes under on its own legs.
	const { table } = chairSpots
	block('umber', table.x, table.z, table.half * 2, table.half * 2, table.low, table.top, 0.03)
	backdrop(true)
	for (const sx of [-1, 1])
		for (const sz of [-1, 1])
			block(
				'umber',
				table.x + sx * (table.half - 0.07),
				table.z + sz * (table.half - 0.07),
				0.08,
				0.08,
				bed,
				table.low,
				0.01,
			)
	backdrop(false)

	// The socket's plinth by the terrace rail, and a bench on the balcony facing the falls.
	block('oxide', x(13.45), 90.2, 0.5, 0.5, bed, bed + 0.25, 0.05)
	block('umber', x(14.3), 93.5, 1.4, 0.45, bed, bed + 0.36, 0.04)
}

// Append after every other world device so earlier ones keep their slots in saved frames.
export function chairDevices() {
	return [
		{
			device: 'door',
			id: CHAIR_GATE,
			travel: 0.5, // slow enough to see it start to rise as you come down the terrace
			x: x((gate.from + gate.to) / 2),
			y: bed,
			z: terrace.south + 0.2,
			halfX: (gate.to - gate.from) / 2,
			halfZ: 0.2,
			height: eaves - bed,
		},
		{
			device: 'plate',
			x: chairSpots.hide.x,
			y: bed,
			z: chairSpots.hide.z,
			to: [CHAIR_GATE],
		},
		{ device: 'socket', x: x(13.45), y: bed + 0.25, z: 90.2, to: [CHAIR_GATE] },
		// On the balcony, so a walker shut in after calling the ball home can always get out.
		{ device: 'lever', x: x(11.1), y: bed, z: 93.7, to: [CHAIR_GATE] },
	]
}
