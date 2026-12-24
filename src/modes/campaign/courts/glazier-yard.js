// The glazier's yard, in the Baths' own clay. The wall on the glaze side is dipped in celadon and
// the one on the sand side left bare, so the lanes differ above the floor too. His kiln arch stands
// behind the end wall, dark inside, so that Botijo shows against it when he peeps over his slab.
export const yardPaving = '#a9685c'

export function glazierYard(boxes, { wall, on }) {
	const [behind, left, right, jambLeft, jambRight, west, east, north, divider, block, slab] = boxes
	wall(behind, 'oxide')
	wall(left, 'oxide', { cap: 'celadon', piers: 3.5 })
	wall(right, 'oxide', { cap: 'sand', piers: 3.5 })
	wall(jambLeft, 'celadon')
	wall(jambRight, 'biscuit')
	wall(west, 'celadon', { cap: 'porcelain', piers: 4.4 })
	wall(east, 'biscuit', { cap: 'sand', piers: 4.4 })
	wall(north, 'umber')
	wall(divider, 'porcelain')
	wall(block, 'oxide', { cap: 'porcelain' })
	wall(slab, 'biscuit', { cap: 'porcelain' })

	on([north], ({ block: stone, vault, dome }) => {
		stone('umber', 38.3, -25.9, 6.2, 0.6, -0.2, 7.4)
		vault('celadon', 38.3, -24.7, 7.2, 1.8, -0.2, 8.6, 2.5, 4.7, { flare: 0.3, bevel: 0.16 })
		stone('porcelain', 38.3, -24.7, 7.5, 2.1, 8.5, 9, 0.12)
		dome('biscuit', 38.3, -24.9, 8.95, 1.5)
		vault('porcelain', 32.6, -24.6, 4.2, 1.5, -0.2, 5.6, 1.25, 3.1, { bevel: 0.14 })
		vault('porcelain', 43.6, -24.6, 3.4, 1.5, -0.2, 5, 1, 2.9, { bevel: 0.14 })
	})
}
