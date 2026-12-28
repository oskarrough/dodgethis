// The kilns stand beyond the yard. Keep the low piers bare on top: a ball
// can clear either one on the way back to the pots.
export function potteryWorks([north, south, west, east, left, right], { wall, on }) {
	wall(north, 'sand', { cap: 'oxide' })
	wall(south, 'oxide', { cap: 'sand', piers: 4 })
	wall(west, 'oxide', { cap: 'biscuit', piers: 3.2 })
	wall(east, 'biscuit', { cap: 'oxide', piers: 3.2 })
	for (const pier of [left, right]) {
		wall(pier, 'oxide', { cap: 'sand' })
		on([pier], ({ block }) => {
			block('celadon', pier.x, pier.z, 1, 2.2, 1.94, 2.13, 0.06)
			block('umber', pier.x, pier.z, 1, 2.2, 0.46, 0.59, 0.04)
		})
	}

	on([north, west, east, south], ({ block, vault, dome, tree }) => {
		function kiln(x, z, y, clay) {
			block('umber', x, z, 4.7, 4.6, -0.1, 3.77)
			vault(clay, x, z, 4.5, 4.3, 3.65, y, 1.24, y - 3.18, {
				rise: 1.53,
				flare: 0.21,
				lights: [-0.66, 0, 0.66].map((dx) => [dx, y - 1.18, 0.17, y - 0.69, 0.22]),
			})
			block('oxide', x, z - 1.6, 3, 1.2, 3.62, y - 1.52)
			block('sand', x, z, 4.65, 4.51, y - 0.21, y + 0.12)
			dome('oxide', x, z, y + 0.06, 2.1)
			block('umber', x, z, 1.2, 1.2, y + 1.8, y + 3.66, 0.56)
			block('biscuit', x, z, 1.44, 1.44, y + 3.35, y + 3.82)
		}
		kiln(-14.35, -10.6, 9.5, 'oxide')
		kiln(4.21, -12.64, 7.68, 'biscuit')
		kiln(-14.6, 11, 7.5, 'oxide')
		block('oxide', 3.65, -6.6, 4.7, 6, -0.1, 4.26)
		tree(3.2, -5.7, 4.26, 0.86)

		// Yesterday's firing, set out in the sun.
		block('oxide', -11.2, -9.18, 5.5, 2.11, -0.1, 3.92)
		for (const [x, h] of [
			[-11.96, 1.17],
			[-10.87, 1.38],
			[-9.74, 0.93],
		]) {
			block('biscuit', x, -8.7, 1, 1, 3.9, 3.92 + h, 0.49)
			block('sand', x, -8.7, 0.63, 0.63, 3.74 + h, 4.08 + h, 0.15)
		}

		// A narrow fillet of the same glaze goes round the yard.
		for (const { x } of [west, east]) block('celadon', x, 0, 0.5, 16, 0.48, 0.61, 0.04)
		block('celadon', -6, south.z, 13, 0.5, 0.48, 0.61, 0.04)
		block('biscuit', -14.8, 1, 3.46, 8.44, -0.1, 3.98)
		tree(-14.55, -0.8, 3.97, 0.77)

		// Drying gallery on the sunny side.
		block('oxide', 2.84, 1.9, 3.5, 10.2, -0.1, 3.69)
		for (const z of [-1.5, 1.9, 5.3]) {
			vault('biscuit', 1.82, z, 3.4, 1.44, 3.59, 7.1, 1.28, 5.35, { side: true })
		}
		block('oxide', 2.85, 1.9, 3.56, 10.34, 7, 7.31)
	})
}

// A length of channel on the west wall, with the older spans carrying on
// across the valley. Keep the sky clear above the two Herons.
export function aqueductTerrace([north, south, west, east], { wall, on }) {
	for (const end of [north, south]) wall(end, 'celadon', { cap: 'porcelain' })
	for (const side of [west, east]) wall(side, 'slate', { cap: 'porcelain' })

	on([west, north, south, east], ({ block, vault }) => {
		for (const { x } of [west, east]) {
			block('celadon', x, 0, 0.49, 16, 0.41, 1.33, 0.04)
			for (const z of [-6, -2, 2, 6]) {
				vault('celadon', x, z, 4, 0.5, 1.28, 3.39, 1.58, 1.98, {
					side: true,
					rise: 1.05,
					bevel: 0.06,
				})
			}
		}
		block('slate', -16, 0, 3, 16, -0.1, 3.61)
		for (const z of [-4, 4]) {
			vault('porcelain', -15.91, z, 8, 2.44, 3.48, 10.34, 3.28, 6.32, { side: true, flare: 0.25 })
		}
		block('celadon', -16, 0, 3.05, 16.25, 10.2, 10.96)
		block('porcelain', -16, 0, 3.26, 16.4, 10.94, 11.16)
		block('celadon', 4.4, -10.8, 3.6, 4.7, -0.1, 4.26)
		vault('porcelain', 4.4, -10.8, 3.56, 1.96, 4.12, 9.2, 1.21, 7.12)
		block('celadon', 4.4, -10.8, 3.85, 2.3, 9.08, 9.61)
	})
}

// Peaje. The toll collector lives above the gate. The beams beneath his
// windows keep the same green glaze as the shutter in the opening below.
export function tollhouse([left, right, back, sill, west, east, rear, wing, south], { wall, on }) {
	for (const pier of [left, right]) wall(pier, 'oxide', { cap: 'sand', piers: 3 })
	wall(back, 'umber', { cap: 'biscuit' })
	wall(sill, 'oxide', { cap: 'celadon' })
	wall(wing, 'oxide', { cap: 'porcelain' })
	for (const side of [west, east, rear, south]) wall(side, 'biscuit', { cap: 'sand', piers: 3.1 })
	on([left, right], ({ block, vault, dome }) => {
		block('umber', -6, -7, 6.4, 1.74, 3.1, 3.54, 0.08)
		block('celadon', -6, -6.68, 7.3, 1.38, 3.38, 3.65, 0.07)
		for (const x of [-8, -6, -4])
			vault('sand', x, -6.83, 2, 1.24, 3.6, 5.54, 0.66, 4.48, { bevel: 0.06 })
		block('oxide', -6, -7.08, 7.06, 2.06, 5.47, 5.76)
		for (const { x, z } of [left, right]) {
			block('biscuit', x, z, 2.45, 2.45, 5.18, 5.73)
			dome('oxide', x, z, 5.7, 1.25)
			block('sand', x, z, 0.36, 0.36, 6.86, 7.54, 0.17)
		}
	})
	on([west], ({ block, tree }) => {
		block('oxide', -13.6, -1.5, 3.1, 5.2, -0.1, 3.18)
		tree(-13, -1.6, 3.18, 0.85)
	})
}
