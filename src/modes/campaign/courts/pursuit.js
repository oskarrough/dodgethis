// The kilns stand beyond the yard. Keep the low piers bare on top: a ball
// can clear either one on the way back to the pots.
export function potteryWorks([north, south, west, east, left, right], { wall, on }) {
	wall(north, 'oxide', { cap: 'sand' })
	wall(south, 'oxide', { cap: 'sand', piers: 4 })
	wall(west, 'sienna', { cap: 'oxide' })
	wall(east, 'sienna', { cap: 'oxide' })
	for (const pier of [left, right]) {
		wall(pier, 'oxide', { cap: 'sand' })
		on([pier], ({ block }) => {
			block('biscuit', pier.x, pier.z, 1, 2.2, 1.94, 2.13, 0.06)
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

		// A narrow fillet of pale clay goes round the yard.
		for (const { x } of [west, east]) block('biscuit', x, 0, 0.5, 16, 0.48, 0.61, 0.04)
		block('biscuit', -6, south.z, 13, 0.5, 0.48, 0.61, 0.04)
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
	for (const end of [north, south]) wall(end, 'sienna', { cap: 'oxide' })
	for (const side of [west, east]) wall(side, 'umber', { cap: 'oxide' })

	on([west, north, south, east], ({ block, vault }) => {
		for (const { x } of [west, east]) {
			block('sienna', x, 0, 0.49, 16, 0.41, 1.33, 0.04)
			for (const z of [-6, -2, 2, 6]) {
				vault('sienna', x, z, 4, 0.5, 1.28, 3.39, 1.58, 1.98, {
					side: true,
					rise: 1.05,
					bevel: 0.06,
				})
			}
		}
		block('umber', -16, 0, 3, 16, -0.1, 3.61)
		for (const z of [-4, 4]) {
			vault('oxide', -15.91, z, 8, 2.44, 3.48, 10.34, 3.28, 6.32, { side: true, flare: 0.25 })
		}
		block('sienna', -16, 0, 3.05, 16.25, 10.2, 10.96)
		block('biscuit', -16, 0, 3.26, 16.4, 10.94, 11.16)
		block('sienna', 4.4, -10.8, 3.6, 4.7, -0.1, 4.26)
		vault('oxide', 4.4, -10.8, 3.56, 1.96, 4.12, 9.2, 1.21, 7.12)
		block('sienna', 4.4, -10.8, 3.85, 2.3, 9.08, 9.61)
	})
}

// The spear rests in a long, shallow cut just below the rim. A single
// shaft runs down each side wall; its point faces north.
export function spearfisher([north, south, west, east], { wall, on }) {
	for (const end of [north, south]) wall(end, 'oxide', { cap: 'sienna' })
	for (const side of [west, east]) {
		wall(side, 'sienna', { cap: 'umber' })
		on([side], ({ block }) => {
			block('biscuit', side.x, 0.6, 0.48, 11.6, 1.9, 1.96, 0.02)
			for (let i = 0; i < 5; i++) {
				const h = 0.16 - 0.03 * i
				block('sand', side.x, -5.3 - 0.21 * i, 0.48, 0.22, 1.93 - h, 1.93 + h, 0.018)
			}
		})
	}
	// Two needles of rock stand behind the corner you start out facing, each pierced near the top
	// like the nostril in his bill. The ledge below them carries a tree and a row of old pots.
	on([north, east], ({ block, vault, tree }) => {
		function needle(x, z, w, top) {
			vault('oxide', x, z, w, 1.7, 2, top, w * 0.17, top - 1.5, { flare: 0.5, bevel: 0.1 })
			block('biscuit', x, z, w * 0.9, 1.5, top - 0.1, top + 0.24, 0.06)
			block('sienna', x, z, w * 0.5, 0.9, top + 0.2, top + 1.9, 0.18)
		}
		block('umber', 2, -9.6, 11, 3.6, -0.1, 3.1)
		block('biscuit', 2, -9.6, 11.2, 3.8, 3.05, 3.3, 0.05)
		needle(-0.6, -10.2, 2.1, 8.6)
		needle(2.5, -10.6, 2.7, 11.4)
		for (const [x, h] of [
			[-3.1, 0.9],
			[-2.2, 1.25],
		]) {
			block('sand', x, -9, 0.8, 0.8, 3.25, 3.3 + h, 0.38)
			block('biscuit', x, -9, 0.5, 0.5, 3.15 + h, 3.44 + h, 0.12)
		}
		tree(5.6, -8.9, 3.28, 0.9)
		block('umber', 3.5, 1, 3.4, 11, -0.1, 2.9)
		block('biscuit', 3.5, 1, 3.6, 11.2, 2.85, 3.06, 0.05)
		tree(3.1, -2.4, 3.04, 0.75)
	})
}

// Verónica. A small plaza for one bird and somebody on foot, with the low sun at your back. The boards
// are red with a pale rail. The south side is low, so that his shadow comes in over it before he does.
export function bullring([north, south, west, east], { wall, on }) {
	for (const side of [north, west, east]) wall(side, 'sienna', { cap: 'porcelain' })
	wall(south, 'sienna', { cap: 'porcelain' })
	on([north], ({ block, vault }) => {
		for (const dx of [-5.2, -2.6, 0, 2.6, 5.2])
			vault('oxide', north.x + dx, north.z - 2.2, 2.6, 1.6, 2.1, 5.1, 0.95, 3.3, {
				rise: 0.95,
				bevel: 0.06,
			})
		block('oxide', north.x, north.z - 2.2, 13.4, 2.4, -0.1, 2.2)
		block('porcelain', north.x, north.z - 2.2, 13.6, 2, 5.05, 5.35, 0.05)
	})
	on([north, west, east], ({ block }) => {
		for (const { x, z, halfX, halfZ } of [north, west, east])
			block('porcelain', x, z, halfX * 2 + 0.05, halfZ * 2 + 0.05, 0.95, 1.07, 0.03)
	})
}

// The faces of the cliff break at the shutters. The narrow dark courses
// stop outside each travelling panel, so the opening reads at a glance.
export function shutters(boxes, { wall, on }) {
	for (const [i, box] of boxes.entries()) {
		if (box.stage) wall(box, 'sand')
		else if (i < 4) wall(box, 'umber', { cap: 'oxide' })
		else {
			wall(box, 'sienna', { cap: 'biscuit' })
			on([box], ({ block }) => {
				for (const y of [0.65, 2.52, 2.71])
					block(
						'umber',
						box.x,
						box.z,
						box.halfX * 2 - 0.04,
						box.halfZ * 2 - 0.04,
						y,
						y + 0.08,
						0.028,
					)
			})
		}
	}
	// The house that works them. Every window has a glazed shutter of its own, and no two hang level.
	on(boxes.slice(4, 6), ({ block, vault, dome, tree }) => {
		block('oxide', -5.75, -8.9, 15, 3.6, -0.1, 3.9)
		block('biscuit', -5.75, -8.9, 15.2, 3.8, 3.85, 4.1, 0.05)
		for (const [i, drop] of [0.5, 1.5, 0.15, 1.05].entries()) {
			const x = -10.6 + 2.6 * i
			vault('sienna', x, -9.3, 2.6, 1.8, 4.05, 7.5, 0.82, 5.9, { rise: 0.82, bevel: 0.06 })
			block('celadon', x, -8.9, 1.5, 0.16, 6.75 - drop, 8.2 - drop, 0.03)
		}
		block('oxide', -6.7, -9.3, 10.6, 2, 7.45, 7.75)
		block('sienna', 0.2, -9.5, 3, 3, 4, 9.2)
		block('biscuit', 0.2, -9.5, 3.3, 3.3, 9.1, 9.45)
		dome('oxide', 0.2, -9.5, 9.4, 1.35)
		tree(-13.6, -8.6, 4.08, 0.95)
	})
}

// Peaje. The toll collector lives above the gate. The beams beneath his
// windows keep the same green glaze as the shutter in the opening below.
export function tollhouse([left, right, back, sill, west, east, rear, wing, south], { wall, on }) {
	for (const pier of [left, right]) wall(pier, 'sienna', { cap: 'biscuit', piers: 3 })
	wall(back, 'umber', { cap: 'biscuit' })
	wall(sill, 'oxide', { cap: 'celadon' })
	wall(wing, 'oxide', { cap: 'porcelain' })
	for (const side of [west, east, rear, south]) wall(side, 'oxide', { cap: 'sienna' })
	on([left, right], ({ block, vault, dome }) => {
		// He keeps his accounts on the lintel.
		for (const dx of [-2.6, -2.36, -2.12, 2.12, 2.36, 2.6])
			block('sand', -6 + dx, -6.11, 0.1, 0.34, 3.39, 3.63, 0.036)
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

// Relevo. A guardhouse where Botijo minds the door. The wall around it is red, so that the glazed door
// and the pot on its plate stand out from across the room, and the watch tower rises behind them.
export function guardhouse(
	[west, east, south, left, right, nookWest, nookEast, nookBack, pier],
	{ wall, on },
) {
	for (const side of [west, east]) wall(side, 'biscuit', { cap: 'oxide', piers: 3.6 })
	wall(south, 'biscuit', { cap: 'oxide' })
	for (const jamb of [left, right]) wall(jamb, 'oxide', { cap: 'porcelain' })
	for (const side of [nookWest, nookEast, nookBack]) wall(side, 'sand', { cap: 'oxide' })
	wall(pier, 'porcelain', { cap: 'celadon' })
	on([nookBack], ({ block, vault, dome, tree }) => {
		const { x } = nookBack
		block('biscuit', x, -10.6, 11.4, 3.8, -0.1, 4.9)
		block('oxide', x, -10.6, 11.7, 4.1, 4.8, 5.1, 0.05)
		for (const dx of [-4.2, 4.2])
			vault('oxide', x + dx, -10.8, 2.7, 2.2, 5, 8.1, 0.8, 6.6, { rise: 0.8, bevel: 0.06 })
		// One bell for the change of the guard, hung over the door.
		vault('biscuit', x + 0.65, -10.8, 4.6, 2.4, 5, 12.6, 1.35, 9.4, {
			rise: 1.35,
			flare: 0.25,
			bevel: 0.1,
		})
		block('celadon', x + 0.65, -10.8, 1.64, 1.64, 8.2, 8.5, 0.14)
		dome('celadon', x + 0.65, -10.8, 8.45, 0.78)
		block('umber', x + 0.65, -10.8, 0.16, 0.16, 9.1, 10.8, 0.03)
		block('porcelain', x + 0.65, -10.8, 5, 2.8, 12.5, 12.9, 0.06)
		dome('oxide', x + 0.65, -10.8, 12.85, 1.4)
		tree(x - 2.2, -9.7, 5.08, 0.85)
	})
}
