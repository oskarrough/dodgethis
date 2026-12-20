const ivory = 'porcelain'
const red = 'oxide'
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
	wall(north, ochre, { cap: 'sand' })
	wall(west, ivory, { piers: 4 })
	wall(east, ochre, { piers: 4 })
	wall(left, red)
	wall(right, red)
	for (const b of entry) wall(b, b.height < 3 ? ochre : ivory)

	on([north], ({ block, vault }) => {
		block(ochre, -6, -6.59, 15.4, 1.94, -0.2, 3.17)
		vault(red, -6, -6.18, 11.6, 1.62, 3.12, 11.85, 4.55, 6.35, {
			rise: 4.24,
			flare: 0.48,
			bevel: 0.18,
		})
		vault(jade, -6, -7.27, 10.6, 0.84, 3.1, 10.93, 4.04, 6.05, { rise: 4.05 })
	})
	for (const [support, x, top, finish] of [
		[left, -11.68, 13.95, ivory],
		[right, -0.32, 9.7, ochre],
	]) {
		on([support], ({ block, vault, dome }) => {
			block(red, x, -4.35, 3.37, 2.98, 3.08, 5.17, 0.21)
			vault(finish, x, -4.32, 3.16, 2.73, 5.03, top, 0.85, top - 4.2, {
				rise: 1.45,
				flare: 0.32,
				bow: -0.14,
				lights: [-0.59, 0, 0.59].map((u) => [u, top - 2.05, 0.18, top - 0.74, 0.32]),
			})
			dome(finish, x, -4.32, top - 0.07, 1.31)
		})
	}
	// The return face of the gatehouse is visible on the turn to the exit.
	on([entry.at(-1)], ({ block, vault }) => {
		block(ochre, -6, 6.23, 8, 2.16, -0.2, 3.17)
		vault(ivory, -6, 6.33, 7.46, 1.92, 3.05, 7.72, 2.63, 4.24, { rise: 2.45 })
	})
}

// A narrow street turning right. The galleries ride on the insides of the
// buildings, not over the roadway. Leave the north end low for the city gate.
function street([north, west, east, long, short, south], { wall, on }) {
	wall(north, ochre, { piers: 4.5 })
	wall(west, ivory, { piers: 3.6 })
	wall(east, red)
	wall(long, ochre, { cap: ivory, piers: 3.2 })
	wall(short, ochre, { cap: ivory })
	wall(south, red)

	on([long, short], ({ block, vault, tree }) => {
		block(ochre, -2.05, 3.45, 9.16, 4.12, -0.25, 4.74)
		vault(ivory, -5.43, 3.32, 4.03, 2.71, 4.64, 12.62, 1.27, 7.57, {
			side: true,
			rise: 1.77,
			bevel: 0.14,
			lights: [-0.8, 0.1, 1].map((u) => [u, 10.16, 0.24, 11.69, 0.34]),
		})
		block(ivory, -5.24, 3.34, 2.66, 3.31, 12.48, 13.27)
		for (const x of [-2.46, 0.64]) {
			vault(red, x, 2.1, 3.1, 1.52, 4.63, 8.67, 1.14, 6.4, { rise: 1.4 })
		}
		block(ivory, -0.91, 2.66, 6.56, 2.74, 8.53, 8.98)
		tree(0.55, 2.87, 8.98, 0.66)
	})

	on([west], ({ block, vault, dome, tree }) => {
		block(ivory, -15.83, -0.08, 2.87, 10.85, -0.2, 3.52)
		for (const z of [-3.58, -0.08, 3.42]) {
			vault(ochre, -15.26, z, 3.5, 1.65, 3.44, 7.95, 1.22, 5.58, {
				side: true,
				rise: 1.51,
			})
		}
		block(red, -15.68, -0.08, 2.72, 10.8, 7.87, 8.29)
		block(ivory, -15.74, -2.8, 2.64, 4.6, 8.21, 9.49)
		dome(ochre, -15.74, -2.8, 9.42, 1.27)
		tree(-15.53, 1.4, 8.29, 0.53)
	})

	// A double reveal closes the second vista when the player rounds the corner.
	on([east], ({ block, vault }) => {
		block(red, 4.89, -2, 2.94, 7, -0.2, 3.56)
		vault(jade, 4.03, -2, 6.78, 1.12, 3.48, 10.42, 2.62, 6.21, {
			side: true,
			rise: 3.02,
			bevel: 0.16,
		})
		vault(ivory, 5.31, -2, 6, 1.7, 3.48, 9.62, 2.25, 5.92, { side: true, rise: 2.81 })
	})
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
