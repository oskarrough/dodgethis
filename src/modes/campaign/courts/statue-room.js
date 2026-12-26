// The statue room: a walled stone room hung off the Aqueduct's north-east corner, through a
// doorway at the top of the bell stair. A small stone statue keeps it. At its far end a teal door
// stands shut; a plate in the room opens it, and beyond is a porch where a portal waits to carry
// you down to the forecourt at Heltborg's foot. Coming back through the portal, a plate on the porch
// lets you in.
//
// The portal sleeps until you first step on the porch's plate. It must wake there and at once: the
// statue can come to rest in the doorway behind you, and then the portal is the easy way out.
//
// Local coordinates on island-level-2, as in aqueduct-bell.js (deck top y = 0, north is -z). The
// bell stair's house ends at x = 5.5; the ivory tower stands north of its west half (x < 2.85).

import { plateHalf } from '../devices.js'

const wallTop = 2.9
const doorTop = 2
const base = -1

const west = 5.5
const east = 10.15
const south = -4.5 // the room's inner face; its wall stands clear of the deck corner at z = -4
const wall = { north: -11.7, south: -11.22 } // the door's wall
const porch = -14.2 // the porch's back wall, behind the portal

export const door = { x: 7.75, z: -11.46, halfX: 0.775, halfZ: 0.24, height: doorTop }
// The plate lies in the near half of the room, 4.4 m short of the door: lure the statue onto it and
// the door opens. Stand at the south wall facing away and it comes to rest on the plate; then go round
// it and through the door. It stays put for a few seconds behind your back (`linger` in
// creatures/stone-follower.js), then comes after you and the door shuts. Your own weight buys no such
// time: the door shuts as you step off.
export const lurePlate = { x: 7.75, z: -6.8 }
const porchPlate = { x: 7.75, z: -12.45 } // its square meets the door's outer face
// The plane stands 0.7 m off the back wall, so your eye can cross it (you stop 0.45 m short of stone).
const portal = { x: 7.75, z: -13.5 }

// Where the statue may stand: the room, less its own radius, never in a doorway.
export const statueRoom = {
	x0: west,
	x1: east,
	z0: wall.south,
	z1: south,
	home: { x: 9.4, z: -10.4 }, // by the door, at the room's far end
	plate: lurePlate,
}

export const statueDoor = 'aqueduct:statue-door'

export function statueRoomDevices({ x, y, z }) {
	const id = statueDoor
	return [
		{ device: 'door', id, ...door, x: door.x + x, y, z: door.z + z },
		{ device: 'plate', x: lurePlate.x + x, y, z: lurePlate.z + z, to: [id] },
		{ device: 'plate', x: porchPlate.x + x, y, z: porchPlate.z + z, to: [id] },
	]
}

// The porch's mouth faces the door (+z); the forecourt's faces Heltborg (-z), its back to the kerb.
export function statuePortal({ x, y, z }) {
	return {
		name: 'statue-door',
		earned: [
			{
				flag: 'porchPortal',
				x: porchPlate.x + x,
				y,
				z: porchPlate.z + z,
				halfX: plateHalf,
				halfZ: plateHalf,
			},
		],
		a: { at: { x: portal.x + x, y, z: portal.z + z }, yaw: 0, label: 'Forecourt' },
		b: { at: { x: 4, y: 0, z: 43 }, yaw: Math.PI, label: 'Bell Stair' }, // kerb face at 43.72
	}
}

export function buildStatueRoom(world) {
	const box = (clay, x0, x1, z0, z1, low, top, bevel = 0.06) =>
		world.block(clay, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, low, top, bevel)
	const stone = 'biscuit'
	const trim = 'celadon'
	const paving = 'sand'

	box(paving, west, east, porch, -4, base, 0)
	// West, against the house and on past it; east; south along the deck's corner; the porch's back.
	box(stone, 5.15, west, porch - 0.35, -7.55, base, wallTop)
	box(stone, east, east + 0.35, porch - 0.35, -4, base, wallTop)
	box(stone, west, east, south, -4, base, wallTop)
	box(stone, west, east, porch - 0.35, porch, base, wallTop)
	// The door's wall: two piers and a lintel over the door.
	const d0 = door.x - door.halfX,
		d1 = door.x + door.halfX
	box(stone, west, d0, wall.north, wall.south, 0, wallTop)
	box(stone, d1, east, wall.north, wall.south, 0, wallTop)
	box(stone, d0, d1, wall.north, wall.south, doorTop, wallTop)
	// A celadon rim along every wall head, as on the house.
	for (const [x0, x1, z0, z1] of [
		[5.07, west + 0.08, porch - 0.43, -7.55],
		[east - 0.08, east + 0.43, porch - 0.43, -3.92],
		[west, east, south - 0.08, -3.92],
		[west, east, porch - 0.43, porch + 0.08],
		[west, east, wall.north - 0.08, wall.south + 0.08],
	])
		box(trim, x0, x1, z0, z1, wallTop, wallTop + 0.22, 0.05)
	// From the tower spout you can jump onto the bell house. Carry the roof over
	// the statue and its porch too, or you could drop behind either locked door.
	// The high leaf arches over the low one, admitting a blade of western sun.
	const northEdge = porch - 0.35
	const southEdge = -4
	const span = southEdge - northEdge
	const middle = (northEdge + southEdge) / 2
	box(stone, 5.17, 6.84, northEdge + 0.04, southEdge - 0.04, 3.1, 3.36, 0.055)
	world.vault(paving, 8.6, middle, span, 3.7, 3.09, 4.32, span / 2 - 0.4, 3.51, {
		side: true,
		rise: 0.52,
		bevel: 0.04,
	})

	// Corbelled underneath, like the house beside it.
	box(stone, west + 0.05, east + 0.3, porch - 0.3, -4.05, base - 1.2, base, 0.12)
	box(stone, west + 0.7, east - 0.4, porch + 0.6, -4.6, base - 2.6, base - 1.2, 0.14)
}
