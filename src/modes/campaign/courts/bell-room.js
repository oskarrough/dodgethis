// Behind the lit doorway of the bell gable. The walls are sea-green clay under a celadon coping, dark
// enough that the cream bells, the blue-green Tinaja and her gold ball all show against them. The gable's
// porcelain is kept for the way out, which stands over the gates.
export const roomPaving = '#d3ad8b'

export function bellRoom(boxes, { wall, on }) {
	const [behind, left, right, north, jambLeft, jambRight, lowWall, screen] = boxes
	wall(behind, 'lagoon', { cap: 'celadon' })
	wall(left, 'lagoon', { cap: 'celadon', piers: 3.9 })
	wall(right, 'lagoon', { cap: 'celadon', piers: 3.8 })
	wall(north, 'jade', { cap: 'celadon', piers: 3.5 })
	wall(jambLeft, 'porcelain')
	wall(jambRight, 'porcelain')
	wall(lowWall, 'lagoon', { cap: 'porcelain' })
	wall(screen, 'jade', { cap: 'celadon' })

	// The three bells leave three bands in the glaze at the height of their rims.
	for (const side of [left, right]) {
		on([side], ({ block }) => {
			for (const y of [0.48, 0.63, 0.78])
				block('celadon', side.x, side.z, 0.48, 2 * side.halfZ - 0.2, y, y + 0.065, 0.018)
		})
	}
	on([jambLeft, jambRight], ({ block: stone, vault, dome }) => {
		vault('porcelain', -2.5, 6.45, 4.1, 0.8, -0.2, 6.1, 1.1, 3.9, { bevel: 0.07 })
		stone('lagoon', -2.5, 6.45, 4.14, 0.98, 5.3, 5.46, 0.04)
		stone('celadon', -2.5, 6.45, 4.16, 1.06, 6.1, 6.34, 0.06)
		dome('lagoon', -2.5, 6.45, 6.34, 0.5)
	})
}
