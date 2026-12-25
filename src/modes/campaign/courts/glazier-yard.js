// The glazier's yard, in the Baths' own clay. The wall on the glaze side is dipped in celadon and
// the one on the sand side left bare, so the lanes differ above the floor too. Botijo stands on a
// pedestal in the mouth of the kiln arch: run to the arch and you run to him. The stage before him
// is knee-high and can't be climbed, so whoever reaches the end looks over it at him, not at a wall.
export const yardPaving = '#a9685c'

export function glazierYard(boxes, { wall, on }) {
	const [
		behind,
		left,
		right,
		jambLeft,
		jambRight,
		west,
		east,
		north,
		divider,
		block,
		pedestal,
		stage,
	] = boxes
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
	wall(stage, 'sand', { cap: 'celadon' })
	wall(pedestal, 'porcelain', { cap: 'celadon' })

	on([north], ({ block: stone, vault, dome }) => {
		stone('sand', 37, -21.72, 5.6, 1, -0.2, 7)
		vault('celadon', 37, -22, 7.2, 1.8, -0.2, 8.2, 2.3, 4.4, { flare: 0.3, bevel: 0.16 })
		stone('porcelain', 37, -22, 7.5, 2.1, 8.1, 8.6, 0.12)
		dome('biscuit', 37, -22.2, 8.55, 1.5)
		vault('porcelain', 31.4, -22.9, 4, 1.5, -0.2, 5.4, 1.2, 3.1, { bevel: 0.14 })
		vault('porcelain', 42.6, -22.9, 4, 1.5, -0.2, 5.4, 1.2, 3.1, { bevel: 0.14 })
	})
}
