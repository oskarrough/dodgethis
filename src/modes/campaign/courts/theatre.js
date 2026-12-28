// After you. Both wings carry the arch, so taking either away in the editor strikes the set.
export function theatre([left, right, back, ...yard], { wall, on }) {
	wall(left, 'oxide', { cap: 'biscuit' })
	wall(right, 'oxide', { cap: 'biscuit' })
	wall(back, 'umber', { cap: 'sand' })
	for (const side of yard) wall(side, 'biscuit', { cap: 'porcelain', piers: 3 })

	// Lap the thin backcloth over the bevels where the wings meet it.
	on([left, right, back], ({ block }) => {
		block('umber', back.x, back.z, 4.7, 0.26, -0.1, 2.55, 0.03)
	})

	on([left, right], ({ vault, block, dome }) => {
		const x = -5.75
		vault('porcelain', x, -0.83, 5.2, 0.88, -0.1, 3.92, 2.24, 2.68, {
			rise: 0.88,
			bevel: 0.055,
		})
		vault('oxide', x, -0.8, 6.72, 0.96, -0.1, 4.26, 2.51, 2.75, { rise: 1.04 })
		block('sand', x, -0.87, 6.94, 1.25, 4.14, 4.38, 0.07)
		for (const side of [-1, 1]) {
			const post = x + side * 2.95
			for (const dx of [-0.2, 0, 0.2]) {
				block('biscuit', post + dx, -0.46, 0.21, 0.4, -0.1, 4.2, 0.1)
			}
			for (const y of [0.32, 2.7, 3.91])
				block('porcelain', post, -0.5, 0.78, 0.62, y, y + 0.16, 0.06)
			block('oxide', post, -0.92, 0.73, 0.74, 4.36, 4.76)
			dome('sand', post, -0.92, 4.71, 0.39)
			block('porcelain', post, -0.92, 0.16, 0.16, 5.03, 5.38, 0.07)
			for (const dx of [3.95, 4.98, 6.01]) {
				vault('biscuit', x + side * dx, -0.76, 1.04, 0.68, -0.1, 3.04, 0.39, 2.24, { bevel: 0.055 })
			}
		}

		// The touring company takes its jug along on a cart.
		for (const dx of [-0.56, 0.56]) {
			block('umber', x + dx, -0.56, 0.44, 0.44, 4.35, 4.79, 0.21)
			block('porcelain', x + dx, -0.35, 0.16, 0.14, 4.49, 4.65, 0.07)
		}
		block('oxide', x, -0.8, 1.84, 0.92, 4.71, 4.86, 0.06)
		block('sand', x, -0.8, 1.06, 1.06, 4.83, 5.83, 0.47)
		vault('porcelain', x, -0.8, 0.93, 0.2, 5.32, 6.42, 0.34, 5.92, { bevel: 0.045 })
		block('porcelain', x - 0.33, -0.84, 0.37, 0.35, 5.47, 5.94, 0.1)
		block('sand', x + 0.47, -0.76, 0.29, 0.25, 5.43, 5.75, 0.07)
		block('porcelain', x + 0.61, -0.76, 0.37, 0.33, 5.69, 5.86, 0.07)
	})
}
