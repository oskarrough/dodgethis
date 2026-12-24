// Behind the lit doorway of the bell gable. The walls are its red clay under a celadon coping, dark
// enough that the cream bells, the blue-green Tinaja and her gold ball all show against them. The gable's
// porcelain is kept for the way out, which stands over the gates.
export const roomPaving = '#b8735c'

export function bellRoom(boxes, { wall, on }) {
	const [behind, left, right, north, jambLeft, jambRight, herWall, screen, block] = boxes
	wall(behind, 'oxide', { cap: 'celadon' })
	wall(left, 'oxide', { cap: 'celadon', piers: 3.9 })
	wall(right, 'oxide', { cap: 'celadon', piers: 3.8 })
	wall(north, 'umber', { cap: 'celadon', piers: 3.5 })
	wall(jambLeft, 'porcelain')
	wall(jambRight, 'porcelain')
	wall(herWall, 'oxide', { cap: 'biscuit' })
	wall(screen, 'umber', { cap: 'celadon' })
	wall(block, 'oxide', { cap: 'biscuit' })

	on([jambLeft, jambRight], ({ block: stone, vault, dome }) => {
		vault('porcelain', -2.5, -9.3, 4.1, 0.8, -0.2, 6.1, 1.1, 3.9, { bevel: 0.07 })
		stone('biscuit', -2.5, -9.3, 4.14, 0.98, 5.3, 5.46, 0.04)
		stone('celadon', -2.5, -9.3, 4.16, 1.06, 6.1, 6.34, 0.06)
		dome('oxide', -2.5, -9.3, 6.34, 0.5)
	})
}
