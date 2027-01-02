const ivory = 'porcelain'
const ochre = 'biscuit'
const jade = 'celadon'

export function lowerCourts(level, boxes, kit) {
	if (level === 3) kiln(boxes, kit)
	if (level === 4) street(boxes, kit)
	if (level === 5) baths(boxes, kit)
}

// The two heavy jambs are the ambush pockets. The great arch actually opens
// above the far wall; its deeper, smaller lining picks up the distant lantern.
function kiln([north, west, east, left, right, ...entry], { wall, on }) {
	wall(north, ivory, { cap: jade })
	wall(west, ivory, { cap: jade, piers: 4 })
	wall(east, ivory, { cap: jade, piers: 4 })
	wall(left, jade)
	wall(right, jade)
	for (const b of entry) wall(b, b.height < 3 ? jade : ivory)

	on([north], ({ block, vault }) => {
		block(ivory, -6, -6.59, 15.4, 1.94, -0.2, 3.17)
		vault('lagoon', -6, -6.18, 11.6, 1.62, 3.12, 11.85, 4.55, 6.35, {
			rise: 4.24,
			flare: 0.48,
			bevel: 0.18,
		})
		vault(jade, -6, -7.27, 10.6, 0.84, 3.1, 10.93, 4.04, 6.05, { rise: 4.05 })
	})
	for (const [support, x, top] of [
		[left, -11.68, 13.95],
		[right, -0.32, 9.7],
	]) {
		on([support], ({ block, vault, dome }) => {
			block('lagoon', x, -4.35, 3.37, 2.98, 3.08, 5.17, 0.21)
			vault(ivory, x, -4.32, 3.16, 2.73, 5.03, top, 0.85, top - 4.2, {
				rise: 1.45,
				flare: 0.32,
				bow: -0.14,
				lights: [-0.59, 0, 0.59].map((u) => [u, top - 2.05, 0.18, top - 0.74, 0.32]),
			})
			dome(ivory, x, -4.32, top - 0.07, 1.31)
		})
	}
	// The return face of the gatehouse is visible on the turn to the exit.
	on([entry.at(-1)], ({ block, vault }) => {
		block(ivory, -6, 6.23, 8, 2.16, -0.2, 3.17)
		vault(ivory, -6, 6.33, 7.46, 1.92, 3.05, 7.72, 2.63, 4.24, { rise: 2.45 })
	})
}

// A narrow street turning right. The galleries ride on the insides of the
// buildings, not over the roadway. Leave the north end low for the city gate.
function street([north, west, east, long, short, south, ...piers], { wall, on }) {
	wall(north, ivory, { cap: jade, piers: 4.5 })
	wall(west, ivory, { piers: 3.6 })
	wall(east, 'lagoon')
	wall(long, jade, { cap: ivory, piers: 3.2 })
	wall(short, jade, { cap: ivory })
	wall(south, 'lagoon')
	// Two piers of the loggia, gnawed at the height of a Snapper's jaws.
	for (const pier of piers) wall(pier, ivory, { cap: 'lagoon', gnawed: true })
	on(piers, ({ block, vault }) => {
		const [a, b] = piers
		const middle = (a.x + b.x) / 2
		vault(ivory, middle, a.z, b.x - a.x + 1, 0.94, 3.36, 6.3, 1.78, 3.9, { rise: 1.7 })
		block('lagoon', middle, a.z, b.x - a.x + 1.3, 1.2, 6.24, 6.6, 0.1)
		for (const { x, z } of piers)
			vault(jade, x, (z + north.z) / 2, z - north.z + 0.5, 0.8, 3.36, 5.7, 1.2, 3.7, {
				side: true,
				rise: 1.2,
			})
	})

	on([long, short], ({ block, vault, tree }) => {
		block(ivory, -2.05, 3.45, 9.16, 4.12, -0.25, 4.74)
		vault(ivory, -5.43, 3.32, 4.03, 2.71, 4.64, 12.62, 1.27, 7.57, {
			side: true,
			rise: 1.77,
			bevel: 0.14,
			lights: [-0.8, 0.1, 1].map((u) => [u, 10.16, 0.24, 11.69, 0.34]),
		})
		block(ivory, -5.24, 3.34, 2.66, 3.31, 12.48, 13.27)
		for (const x of [-2.46, 0.64]) {
			vault('lagoon', x, 2.1, 3.1, 1.52, 4.63, 8.67, 1.14, 6.4, { rise: 1.4 })
		}
		block(ivory, -0.91, 2.66, 6.56, 2.74, 8.53, 8.98)
		tree(0.55, 2.87, 8.98, 0.66)
	})

	// The loggia over the west door. Its arcade stands on the outer face, so from the floor
	// behind it the widest arch frames the Water gate at the far end of the bridge. The
	// openings differ, as a hand would cut them, and a low sill stops each one.
	on([west], ({ block, vault, dome, tree }) => {
		block(ivory, -15.83, -0.08, 2.87, 10.85, -0.2, loggiaFloor)
		for (const [z, r, spring, rise, lights] of loggiaArches) {
			vault(jade, loggiaArcade, z, 3.5, 1.65, 3.44, 7.95, r, spring, {
				side: true,
				rise,
				lights,
			})
			block(ivory, loggiaSill, z, 0.37, 2 * r + 0.04, 3.44, loggiaFloor + 0.34, 0.04)
		}
		block('lagoon', -15.68, -0.08, 2.72, 10.8, 7.87, 8.29)
		block(ivory, -15.74, -2.8, 2.64, 4.6, 8.21, 9.49)
		dome('lagoon', -15.74, -2.8, 9.42, 1.27)
		tree(-15.53, 1.4, 8.29, 0.53)
	})

	// A double reveal closes the second vista when the player rounds the corner.
	on([east], ({ block, vault }) => {
		block('lagoon', 4.89, -2, 2.94, 7, -0.2, 3.56)
		vault(jade, 4.03, -2, 6.78, 1.12, 3.48, 10.42, 2.62, 6.21, {
			side: true,
			rise: 3.02,
			bevel: 0.16,
		})
		vault(ivory, 5.31, -2, 6, 1.7, 3.48, 9.62, 2.25, 5.92, { side: true, rise: 2.81 })
	})
}

// From the Water bridge a flight climbs the loggia's outer face, curls round its north
// pier on a landing and comes in behind the arches. World only: the fight never sees it.
export const loggiaFloor = 3.52
const loggiaArcade = -16.44
const loggiaSill = -17.08
const loggiaArches = [
	[-3.58, 0.9, 4.75, 0.95, [-0.42, 0.42].map((u) => [u, 6.3, 0.15, 6.6, 0.18])],
	[-0.08, 0.55, 6.35, 0.55, [[1.08, 6.9, 0.13, 7.12, 0.15]]],
	[3.42, 1.3, 5.75, 1.75, []],
]

export function buildLoggiaStair({ block }) {
	// Half-metre treads, so the next riser never catches a foot still on this one.
	const face = -17.265,
		outer = -18.6,
		rise = loggiaFloor / 16,
		going = 0.5
	const flight = 1 - 15 * going
	for (let i = 0; i < 15; i++) {
		const top = (i + 1) * rise
		const z = 1 - going * (i + 0.5)
		block('sand', (face + outer) / 2, z, face - outer, going, top - 0.14, top, 0.035)
		block(ivory, outer + 0.06, z, 0.12, going, top - 0.3, top + 0.34, 0.03)
	}
	// The landing turns east round the north pier and meets the loggia floor. It stands on
	// its own pier, clear of the north wall and of the bridge below.
	const east = -14.5,
		north = flight - 1.2,
		low = loggiaFloor - 0.32,
		rail = loggiaFloor + 0.34
	block(ivory, -17.75, flight - 0.6, 1.7, 1.2, -11, low + 0.02, 0.12)
	block(ochre, (outer + east) / 2, flight - 0.6, east - outer, 1.2, low, loggiaFloor, 0.05)
	block(
		ochre,
		(face + east) / 2,
		(flight - 5.505) / 2,
		east - face,
		-5.505 - flight,
		low,
		loggiaFloor,
		0.05,
	)
	block(ivory, (outer + east) / 2, north + 0.06, east - outer, 0.12, low, rail, 0.03)
	block(ivory, outer + 0.06, flight - 0.6, 0.12, 1.2, low, rail, 0.03)
}

function baths([north, south, west, east, lip], { wall, on }) {
	wall(north, ivory)
	wall(south, 'sand')
	wall(west, ochre, { piers: 4.65 })
	wall(east, ivory, { piers: 4.65 })
	// A single dip-glazed basin edge, exactly the height of the fish cover.
	wall(lip, jade)

	on([north], ({ block, vault }) => {
		block(ivory, -10, -28.81, 19.2, 2.84, -0.3, 3.35)
		for (const x of [-16.24, -10, -3.76]) {
			vault(ivory, x, -28.24, 6.24, 1.62, 3.26, 12.41, 2.6, 7.94, {
				rise: 3.42,
				bevel: 0.16,
			})
			vault(ochre, x, -29.52, 6.24, 1.19, 3.23, 11.66, 2.25, 7.68, { rise: 3.25 })
		}
		block('sand', -10, -28.73, 19.02, 2.77, 12.25, 12.88, 0.18)
	})
	for (const side of [-1, 1]) {
		on([side < 0 ? west : east], ({ block, vault, dome }) => {
			const x = -10 + 9.82 * side
			block(ochre, x, -24.59, 2.83, 6.12, -0.32, 3.37)
			vault(jade, x, -24.59, 5.58, 2.51, 3.26, 8.24, 1.74, 5.51, {
				side: true,
				rise: 1.93,
				flare: 0.26,
			})
			dome(ivory, x, -24.59, 8.19, 1.23)
		})
	}
}
