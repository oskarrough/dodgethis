import { AQUEDUCT_TOWER } from './aqueduct-current.js'
import { waterTower } from './architecture.js'
import { buildPotterRoom } from './potter-room.js'

// The narrow bank between the two falls. Local to the Aqueduct in the World.
export const towerGap = [-3.57, 0.9]

// An orange tree above the turn, where the steps go on to the right: x, z, y and size.
export const towerTree = [-2.05, -14.5, 0.9 * AQUEDUCT_TOWER.lipY + 0.48, 0.32]

export function buildTowerStair({ block, vault }) {
	const lip = AQUEDUCT_TOWER.lipY
	const step = lip / 20
	const [bank, half] = towerGap

	// The stair turns behind the lower fall, then climbs the outside of the bowed jamb.
	// The two arches carrying the stair meet at right angles beneath the far turn.
	const lower = 5 * step - 0.35
	const upper = 14 * step - 0.35
	vault('oxide', -5.4, -9.35, 6.3, 1.8, -20, lower, 2.58, -2.6, {
		side: true,
		rise: 3.2,
	})
	vault('biscuit', -3.5, -13.45, 5.7, 1.9, -20, upper, 2.25, -1.1, {
		rise: 3.65,
	})
	for (let i = 0; i < 5; i++) {
		block('sand', bank, -3.75 - i / 2, 2 * half, 0.5, -0.34, (i + 1) * step, 0.035)
	}
	block('sand', -4.57, -7, 3.8, 2, lower, 5 * step, 0.065)
	for (let i = 0; i < 9; i++) {
		block('sand', -5.3, -8.25 - i / 2, 2.2, 0.5, lower, (i + 6) * step, 0.035)
	}
	block('sand', -5.45, -13.45, 2.1, 1.9, upper, 14 * step, 0.065)

	// Cheeks climb with both flights and close the first landing, so a careless step meets a wall.
	// All of them are low enough to hop over.
	const cheek = (x, z, w, d, foot) => block('biscuit', x, z, w, d, foot - 0.35, foot + 0.48, 0.045)
	for (const side of [-1, 1]) {
		const x = bank + side * (half + 0.11)
		cheek(x, -3.87, 0.22, 0.26, step) // from the back of the kerb
		for (let i = 1; i < 5; i++) cheek(x, -3.75 - i / 2, 0.22, 0.5, (i + 1) * step)
	}
	cheek(-5.57, -5.89, 1.76, 0.22, 5 * step)
	cheek(bank + half + 0.11, -7.05, 0.22, 2.1, 5 * step)
	// A ledge before the tower's foot: whoever walks straight on stops while the next flight is in view.
	block('biscuit', -3.27, -7.5, 1.2, 1, 5 * step - 0.35, 5 * step + 0.46, 0.06)
	for (let i = 0; i < 9; i++) {
		cheek(-6.34, -8.25 - i / 2, 0.22, 0.5, (i + 6) * step)
		// On the right the tower's own jamb is wall enough until here.
		if (i > 4) cheek(-4.09, -8.25 - i / 2, 0.22, 0.5, (i + 6) * step)
	}
	for (let i = 0; i < 4; i++) cheek(-4.15 + i / 2, -12.39, 0.5, 0.22, (i + 15) * step)

	// Turn east above Mirrors. Low cheeks catch the ends of the long runs without
	// closing the view down to the glass or the way north to Heltborg.
	block('biscuit', -6.34, -7, 0.22, 1.92, 5 * step, 5 * step + 0.48, 0.045)
	block('biscuit', -5.45, -14.26, 2.06, 0.24, 14 * step, 14 * step + 0.48, 0.045)
	block('biscuit', -6.38, -13.33, 0.22, 1.62, 14 * step, 14 * step + 0.48, 0.045)
	for (let i = 0; i < 4; i++) {
		block('sand', -4.15 + i / 2, -13.45, 0.5, 1.9, upper, (i + 15) * step, 0.035)
		// The cheek climbs with them, so walking at the Heron on the causeway leads you up the steps.
		const top = (i + 15) * step
		block('biscuit', -4.15 + i / 2, -14.26, 0.5, 0.24, top, top + 0.48, 0.045)
	}
	block('sand', -1.45, -13.45, 1.9, 1.9, upper, 18 * step, 0.065)
	// As far as the flight to the lit room.
	block('biscuit', -2.05, -14.26, 0.7, 0.24, 18 * step, 18 * step + 0.48, 0.045)
	// The pot for `towerTree`.
	block('oxide', -2.05, -14.6, 0.66, 0.46, 18 * step - 0.5, 18 * step + 0.52, 0.06)
	block('biscuit', -0.64, -13.45, 0.24, 1.86, 18 * step, 18 * step + 0.48, 0.045)

	// The last two steps face home. A thinner, lower arch just inside the white one
	// frames the crown when you look back upstream from the water's edge.
	for (let i = 0; i < 2; i++) {
		const top = (19 + i) * step
		block('porcelain', -1.45, -12.25 + i / 2, 1.9, 0.5, top - 0.68, top, 0.035)
	}
	block('porcelain', -1.45, -11.0875, 2.96, 0.825, 4.32, lip, 0.06)
	vault('oxide', -1.45, -11.09, 2.88, 0.68, lip, 8.82, 1, 6.9, {
		rise: 1.46,
		bevel: 0.065,
	})
	// Meet the existing spout rather than laying a second surface under the water.
	block('porcelain', -1.45, -9.525, 2.4, 2.3, 4.4, lip, 0.055)
}

// The room behind the lit window, inside its walls. Local to the Aqueduct in the World.
export const towerRoom = {
	x0: -2.9,
	x1: 0.9,
	north: -12.4,
	south: -9.025, // the back of the window wall, 0.9 m thick
	// High enough for a standing eye to clear the Aqueduct's own gate and find Potter's Yard.
	floor: 10.5,
	spring: 11.75,
	rise: 0.9,
	// A niche in the inside of the window wall, with the sill for its floor. Behind the panes.
	sill: { x: -2.275, half: 0.575, top: 10.9, front: -8.67, spring: 11.6, rise: 0.6 },
	// In the north wall, against the east one: you come in with the window across the room.
	door: { x: 0.28, half: 0.62, spring: 11.75, rise: 0.42, outside: -12.7 },
}

// The shaft is cut in three. The south length keeps the face Potter's Yard sees, the next
// carries the sill, and the north one is hollowed out above the arch for the room, which
// runs on behind it.
export function buildTowerRoom({ block, vault }) {
	const { x0, x1, north, south, floor, spring, rise, sill, door } = towerRoom
	const { x, z, w, d, low, top, radius, spring: shoulder, options } = waterTower
	const [front, back] = [z + d / 2, z - d / 2]
	const middle = (x0 + x1) / 2
	const half = (x1 - x0) / 2
	const wall = 0.35
	const shaft = (near, far, lights, bevel) =>
		vault('porcelain', x, (near + far) / 2, w, near - far, low, top, radius, shoulder, {
			...options,
			lights,
			bevel,
		})
	// Lap the lengths by more than their bevels, so no seam shows down the outside.
	shaft(front, sill.front, options.lights)
	const [, ...others] = options.lights
	shaft(
		sill.front + 0.13,
		south,
		[
			[sill.x - x, sill.top, sill.half, sill.spring, sill.rise],
			// The other two windows start below this floor as well, so their feet are filled in.
			...others.map(([at, , ...head]) => [at, sill.top, ...head]),
		],
		0.03,
	)
	shaft(south + 0.2, back, [[middle - x, floor, half, spring, rise]])

	const wide = 2 * (half + wall)
	const roof = top - 0.05
	vault(
		'porcelain',
		middle,
		(back + 0.15 + north - 0.1) / 2,
		wide,
		back + 0.25 - north,
		floor,
		roof,
		half,
		spring,
		{ rise },
	)
	// The floor runs out under the north wall to a threshold for the last step.
	const threshold = door.outside - 0.2
	block(
		'porcelain',
		middle,
		(back + threshold) / 2,
		wide,
		back - threshold,
		floor - 0.5,
		floor,
		0.05,
	)
	const jamb = x1 + wall - door.x
	const thick = north - door.outside
	vault(
		'porcelain',
		door.x,
		north - thick / 2,
		2 * jamb,
		thick,
		floor,
		roof,
		door.half,
		door.spring,
		{
			rise: door.rise,
			bevel: 0.06,
		},
	)
	const blind = [x0 - wall, door.x - jamb]
	block(
		'porcelain',
		(blind[0] + blind[1]) / 2,
		north - thick / 2,
		blind[1] - blind[0],
		thick,
		floor,
		roof,
		0.06,
	)
	// Corbels either side, clear of the arch below.
	for (const [a, b] of [
		[x0 - wall, -2.6],
		[0.1, x1 + wall],
	])
		block('porcelain', (a + b) / 2, -11.55, b - a, 1.9, floor - 0.95, floor - 0.45, 0.08)

	buildPotterRoom(block, towerRoom)
}

// From the landing above Mirrors, one flight goes on north past the turn for the spout and
// a second comes back beside it, close behind the tower's east jamb. From the Yard the spout
// hides the first and the jamb the second. Neither stands on East Glass; a stone spine under
// the second carries both out from a pier by the landing.
export function buildRoomStair({ block, vault }) {
	const from = 0.9 * AQUEDUCT_TOWER.lipY
	const { floor, door } = towerRoom
	const [out, home] = [10, 13] // treads in each flight
	const step = (floor - from) / (out + home + 2)
	const at = (riser) => from + riser * step
	const [west, inner, east] = [-1.7, -0.15, 1.25]
	const start = -14.4
	const turn = start - out / 2
	const end = turn - 1.3
	const tread = (x0, x1, z, riser) =>
		block('sand', (x0 + x1) / 2, z, x1 - x0, 0.5, at(riser) - 0.7, at(riser), 0.035)
	const landing = at(out + 1)
	for (let i = 0; i < out; i++) {
		const z = start - 0.25 - i / 2
		tread(west, inner, z, i + 1)
		// The ledges beyond this edge look like more steps, with a drop behind them.
		block('biscuit', inner - 0.1, z, 0.18, 0.5, at(i + 1), at(i + 1) + 0.48, 0.035)
	}
	block(
		'sand',
		(west + east) / 2,
		(turn + end) / 2,
		east - west,
		turn - end,
		landing - 0.7,
		landing,
		0.065,
	)

	// Low cheeks close the turn and step up the outer edge of the way home.
	block(
		'biscuit',
		(west + east) / 2,
		end + 0.12,
		east - west - 0.04,
		0.24,
		landing,
		landing + 0.3,
		0.045,
	)
	block('biscuit', east - 0.1, (turn + end) / 2, 0.18, turn - end, landing, landing + 0.48, 0.045)
	for (let i = 0; i < home; i++) {
		const z = turn + 0.25 + i / 2
		const riser = out + 2 + i
		tread(inner, east, z, riser)
		block('biscuit', east - 0.1, z, 0.18, 0.5, at(riser), at(riser) + 0.48, 0.035)
	}

	const lane = (inner + east) / 2
	const deep = east - inner - 0.1
	// Just below the lowest tread standing on a length of the spine that ends at `z`.
	const under = (z) => at(out + 2 + Math.floor((z - turn) * 2 + 1e-6)) - 0.1
	vault('biscuit', lane, -13.2, 2.3, deep, -20, 8.9, 0.62, 2.4, { side: true, rise: 1 })
	const south = door.outside - 0.2
	block('biscuit', lane, (south - 14.35) / 2, deep, south + 14.35, 8.85, under(-14.35), 0.06)

	// The spine is thin, and pierced by two arches that step down with the way home. From the
	// first flight you look out through them, past Mirrors.
	const slim = 0.5
	const arches = [
		// Foot, middle, length, half-width, spring and rise.
		[4.4, -15.4, 2.5, 0.88, 7.25, 0.9],
		[5.2, -17.35, 1.6, 0.52, 6.95, 0.45],
	]
	for (const [low, z, long, r, spring, rise] of arches) {
		const top = under(z - long / 2)
		vault('biscuit', lane, z, long, slim, low, top, r, spring, { side: true, rise, bevel: 0.05 })
		// Fill the steps between the arch's level head and the treads.
		for (let i = 0; i < home; i++) {
			const [near, far] = [
				Math.min(turn + (i + 1) / 2, z + long / 2),
				Math.max(turn + i / 2, z - long / 2),
			]
			const head = at(out + 2 + i) - 0.65
			if (near > far && head > top)
				block('biscuit', lane, (near + far) / 2, slim, near - far, top - 0.1, head, 0.02)
		}
	}
	const last = arches[1][1] - arches[1][2] / 2 + 0.1
	block('biscuit', lane, (last + turn) / 2, slim, last - turn, 6, under(turn), 0.05)
	// A ledge just below each tread of the first flight ties it to the spine.
	const ledge = [inner - 0.03, lane + slim / 2 + 0.02]
	for (let i = 0; i < out; i++)
		block(
			'biscuit',
			(ledge[0] + ledge[1]) / 2,
			start - 0.25 - i / 2,
			ledge[1] - ledge[0],
			0.5,
			at(i + 1) - 0.7,
			at(i + 1) - 0.1,
			0.035,
		)
}
