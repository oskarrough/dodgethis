// The glazier's yard, in the Baths' own clay. The west wall is dipped in celadon and the east one
// left bare, so you know which way you face when you have slid about. Botijo stands on a pedestal in
// the middle of the pour, with glaze all round it, before the kiln arch.
export const yardPaving = '#b2785d'

export function glazierYard(boxes, { wall, on }) {
	const [behind, left, right, jambLeft, jambRight, west, east, north, block, pedestal] = boxes
	wall(behind, 'jade')
	wall(left, 'lagoon', { cap: 'celadon', piers: 3.5 })
	wall(right, 'biscuit', { cap: 'sand', piers: 3.5 })
	wall(jambLeft, 'celadon')
	wall(jambRight, 'biscuit')
	wall(west, 'celadon', { cap: 'porcelain', piers: 4.4 })
	wall(east, 'biscuit', { cap: 'sand', piers: 4.4 })
	wall(north, 'jade')
	wall(block, 'lagoon', { cap: 'porcelain' })
	wall(pedestal, 'porcelain', { cap: 'celadon' })

	on([north], ({ block: stone, vault, dome }) => {
		stone('lagoon', 37, -21.72, 5.6, 1, -0.2, 7)
		vault('celadon', 37, -22, 7.2, 1.8, -0.2, 8.2, 2.3, 4.4, { flare: 0.3, bevel: 0.16 })
		stone('porcelain', 37, -22, 7.5, 2.1, 8.1, 8.6, 0.12)
		dome('lagoon', 37, -22.2, 8.55, 1.5)
		vault('porcelain', 31.4, -22.9, 4, 1.5, -0.2, 5.4, 1.2, 3.1, { bevel: 0.14 })
		vault('porcelain', 42.6, -22.9, 4, 1.5, -0.2, 5.4, 1.2, 3.1, { bevel: 0.14 })
	})
}
