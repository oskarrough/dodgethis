import T from '../tune.js'
import { makeSegment } from './arch-route.js'
import { createDraught } from './workshop-draught.js'

// The potter's workshop hangs off the east edge of the terrace before the Great Gate. Everything in
// it is planned from the door sill: x runs to your right as you walk in, z is negative ahead of you
// and y is up from the floor. `sill` alone says where in the World that is.
export const sill = { x: -26, y: 2.7, z: -19.9 }

export const room = {
	x0: -3.4,
	x1: 3.4,
	north: -6.9, // the inside of the window wall
	south: -0.35, // the inside of the door wall
	ceiling: 3.5,
	wall: 0.35,
	door: { x: -0.3, half: 0.6, top: 2.05 },
	window: { x0: -1.2, x1: 2.95, low: 0.3, top: 3.25 },
	side: { z0: -4.9, z1: -3.5, low: 0.8, top: 2.2 }, // in the wall on your left
	garden: { north: -17.4, half: 3.7, y: -0.18 },
}

export const kiln = {
	x0: 1,
	x1: 2.75,
	front: -1.9,
	top: 2.85,
	hearth: { x0: 1.35, x1: 2.4, front: -2.2, top: 0.2 },
	mouth: { half: 0.38, low: 0.2, top: 0.7 }, // of the firebox, in the middle of the front
	deep: 0.62,
}
const kilnMiddle = (kiln.x0 + kiln.x1) / 2
export const logs = { x0: kiln.x1, x1: room.x1, front: -2.25, top: 0.6 }

export const bench = { x0: -0.1, x1: room.x1, front: -4.75, top: 0.5 }
export const wheel = { x: 1.72, z: -5.5, top: 0.6, radius: 0.4 }
export const pot = { radius: 0.17, height: 0.27 }
export const table = { x0: room.x0, x1: -2.5, z0: -4.95, z1: -2.9, top: 0.62 }
export const farBench = { x0: room.x0, x1: -2, z0: room.north, z1: -6.25, top: 0.54 }
export const corner = { x0: room.x0 + 0.02, x1: -2.45, z1: -6.58, levels: [1.25, 1.62, 1.98, 2.34] }
export const radiator = { x0: -2, x1: -1.25, z1: -6.7, top: 0.62 }
export const ledge = { x0: -1.25, x1: 2.95, z1: -6.66, top: 0.78 } // across the big window
export const drying = {
	x0: 3,
	z0: bench.front,
	z1: logs.front,
	levels: [0.12, 0.6, 1.08, 1.56, 2.04],
}
export const nook = { x0: room.x0, x1: -1.9, z0: -0.95, z1: room.south, top: 0.54 }
// The rolling chair. `floor` is as far as its middle goes: well short of the door, and with room
// for you to pass on one side or the other wherever it stops.
export const chair = {
	x: 0.1,
	z: -3.5,
	yaw: 0.6,
	radius: 0.34,
	high: 0.84,
	reach: 0.22, // from its middle to its back
	floor: { x: [-1.2, 1.6], z: [-4, -2.8] },
}

// Furniture you bump into. What you can stand on leaves room for your head, the rest reaches the
// ceiling, and every gap narrower than you are is filled.
export const furniture = [
	// x0, x1, z0, z1, top, and where it starts if not at the floor
	[kiln.x0, kiln.x1, kiln.front, room.south, room.ceiling, kiln.mouth.top],
	[kiln.x0, kilnMiddle - kiln.mouth.half, kiln.front, room.south, kiln.mouth.top],
	[kilnMiddle + kiln.mouth.half, kiln.x1, kiln.front, room.south, kiln.mouth.top],
	[kiln.x0, kiln.x1, kiln.front, room.south, kiln.mouth.low],
	[kiln.x0, kiln.x1, kiln.front + kiln.deep, room.south, kiln.mouth.top],
	[kiln.hearth.x0, kiln.hearth.x1, kiln.hearth.front, kiln.front, kiln.hearth.top],
	[logs.x0, logs.x1, logs.front, room.south, logs.top],
	[bench.x0, bench.x1, room.north, bench.front, bench.top],
	[table.x0, table.x1, table.z0, table.z1, table.top],
	[farBench.x0, farBench.x1, farBench.z0, farBench.z1, farBench.top],
	[corner.x0, corner.x1, room.north, corner.z1, room.ceiling],
	[radiator.x0, radiator.x1, room.north, radiator.z1, radiator.top],
	[ledge.x0, ledge.x1, room.north, ledge.z1, ledge.top],
	[drying.x0, room.x1, drying.z0, drying.z1, room.ceiling],
	[nook.x0, nook.x1, nook.z0, nook.z1, nook.top],
	[nook.x0, nook.x1, room.south - 0.27, room.south, room.ceiling],
]

// Quarter turn: walking in, you face east.
export const toWorld = ({ x, y = 0, z }) => ({ x: sill.x - z, y: sill.y + y, z: sill.z + x })
export const toRoom = ({ x, y = 0, z }) => ({ x: z - sill.z, y: y - sill.y, z: sill.x - x })

// Pots drying at every turn of the way here from Level 8, in World coordinates: a small one up on the
// kerb, a tall one and a nest of bowls on the ground beside it, all clear of where you walk.
const drop = (lamp, jar, bowls) => ({
	lamp: { ...lamp, r: 0.13, h: 0.36 },
	jar: { ...jar, r: 0.19, h: 0.5 },
	bowls: { ...bowls, r: 0.2, h: 0.27 },
})
export const drops = [
	// The foot of the ramp, where the way goes west.
	drop(
		{ x: -32.16, y: -0.54, z: 12.5 },
		{ x: -31.76, y: -0.9, z: 12.34 },
		{ x: -31.3, y: -0.9, z: 12.32 },
	),
	// The far corner, where it turns up the long stair.
	drop(
		{ x: -43.45, y: -0.54, z: 12.34 },
		{ x: -43.27, y: -0.9, z: 12.76 },
		{ x: -43.28, y: -0.9, z: 13.24 },
	),
	// Before the small arch: the one you can see from Level 8's door.
	drop(
		{ x: -39.05, y: 2.16, z: -1.74 },
		{ x: -38.74, y: 1.8, z: -2.14 },
		{ x: -38.72, y: 1.8, z: -2.62 },
	),
	// The landing, where it turns east.
	drop(
		{ x: -38.94, y: 2.16, z: -22.24 },
		{ x: -39.34, y: 1.8, z: -22.27 },
		{ x: -39.82, y: 1.8, z: -22.27 },
	),
	// Beside the potter's door.
	drop(
		{ x: -26.16, y: 3.06, z: -21.15 },
		{ x: -26.52, y: 2.7, z: -21.5 },
		{ x: -26.52, y: 2.7, z: -21.98 },
	),
]

export function buildWorkshop(collision) {
	const solid = (x0, x1, z0, z1, low, top) =>
		collision.block(
			'biscuit',
			sill.x - (z0 + z1) / 2,
			sill.z + (x0 + x1) / 2,
			z1 - z0,
			x1 - x0,
			sill.y + low,
			sill.y + top,
		)
	const round = (at, r, low, top) => {
		const { x, z } = toWorld(at)
		const form = { x, z, r, halfX: r, halfZ: r, bottom: sill.y + low, height: sill.y + top }
		collision.geometry.stonework.push(form)
		return form
	}
	round(wheel, wheel.radius, bench.top, wheel.top)
	round(wheel, pot.radius, wheel.top, wheel.top + pot.height)
	for (const pots of drops)
		for (const { x, y, z, r, h } of Object.values(pots))
			round(toRoom({ x, y, z }), r, y - sill.y, y - sill.y + h)
	// These two move with the chair (workshop-chair.js).
	const chairSolids = {
		seat: Object.assign(round(chair, 0.3, 0, 0.43), { turns: true }),
		back: Object.assign(round(chair, 0.12, 0, chair.high), { turns: true }),
	}
	const segment = makeSegment('workshop', (local) => {
		const draw = (clay, x0, x1, z0, z1, low, top, bevel = 0.03) =>
			local.block(
				clay,
				sill.x - (z0 + z1) / 2,
				sill.z + (x0 + x1) / 2,
				z1 - z0,
				x1 - x0,
				sill.y + low,
				sill.y + top,
				bevel,
			)
		const wall = (...at) => {
			draw('sand', ...at)
			solid(...at)
		}
		const { x0, x1, north, south, ceiling, door, window, side, garden } = room
		const [west, east, back] = [x0 - room.wall, x1 + room.wall, north - room.wall]
		const eaves = ceiling + 0.02

		// The door wall, with its lintel.
		wall(west, door.x - door.half, south, 0, 0, eaves)
		wall(door.x + door.half, east, south, 0, 0, eaves)
		wall(door.x - door.half, door.x + door.half, south, 0, door.top, eaves)
		// The window wall.
		wall(west, window.x0, back, north, 0, eaves)
		wall(window.x1, east, back, north, 0, eaves)
		wall(window.x0, window.x1, back, north, 0, window.low)
		wall(window.x0, window.x1, back, north, window.top, eaves)
		// Left, round the small window, and right.
		wall(west, x0, back, side.z0, 0, eaves)
		wall(west, x0, side.z1, 0, 0, eaves)
		wall(west, x0, side.z0, side.z1, 0, side.low)
		wall(west, x0, side.z0, side.z1, side.top, eaves)
		wall(x1, east, back, 0, 0, eaves)
		// Glass keeps you and the ball in.
		solid(window.x0, window.x1, back + 0.1, north - 0.1, window.low, window.top)
		solid(west + 0.1, x0 - 0.1, side.z0, side.z1, side.low, side.top)

		draw('oxide', west - 0.2, east + 0.2, back - 0.25, 0.25, ceiling, ceiling + 0.3, 0.06)
		solid(west - 0.2, east + 0.2, back - 0.25, 0.25, ceiling, ceiling + 0.3)
		draw('oxide', 1.5, 2.3, -1.5, -0.7, ceiling + 0.28, ceiling + 1.25, 0.04)
		draw('umber', 1.42, 2.38, -1.58, -0.62, ceiling + 1.2, ceiling + 1.37, 0.04)
		solid(1.42, 2.38, -1.58, -0.62, ceiling + 0.28, ceiling + 1.37)

		// The floor, the garden's ledge and the arches that carry them.
		draw('biscuit', west, east, back, 0, -0.5, 0)
		solid(west, east, back, 0, -0.5, 0)
		const turf = garden.y - 0.03
		draw('biscuit', -garden.half, garden.half, garden.north, back, -0.7, turf, 0.08)
		solid(-garden.half, garden.half, garden.north, back, -0.7, garden.y)
		for (const [a, b, c, d, top, low = 0] of furniture) solid(a, b, c, d, low, top)
		const deep = -14
		for (const [near, far] of [
			[0, back],
			[back, garden.north],
		]) {
			const long = near - far
			local.vault(
				'oxide',
				sill.x - (near + far) / 2,
				sill.z,
				long,
				2 * garden.half - 0.3,
				sill.y + deep,
				sill.y - 0.45,
				long * 0.34,
				sill.y - 4.6,
				{ rise: 3.1, flare: 0.3 },
			)
		}
	})
	return Object.assign(segment, { chairSolids, draught: createDraught(T.ballRadius) })
}
