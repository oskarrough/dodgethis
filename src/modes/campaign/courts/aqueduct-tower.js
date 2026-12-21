import { AQUEDUCT_TOWER } from './aqueduct-current.js'

// The narrow bank between the two falls. Local to the Aqueduct in the World.
export const towerGap = [-3.57, 0.9]

export function buildTowerStair({ block, vault }) {
	const lip = AQUEDUCT_TOWER.lipY
	const step = lip / 20
	const [bank, half] = towerGap

	// The stair turns behind the lower fall, then climbs the outside of the bowed jamb.
	// The two arches carrying the stair meet at right angles beneath the far turn.
	const lower = 5 * step - 0.35
	const upper = 14 * step - 0.35
	vault('oxide', -5.4, -9.35, 6.3, 1.8, -20, lower, 2.58, -2.6, {
		side: true,
		rise: 3.2,
	})
	vault('biscuit', -3.5, -13.45, 5.7, 1.9, -20, upper, 2.25, -1.1, {
		rise: 3.65,
	})
	for (let i = 0; i < 5; i++) {
		block('sand', bank, -3.75 - i / 2, 2 * half, 0.5, -0.34, (i + 1) * step, 0.035)
	}
	block('sand', -4.57, -7, 3.8, 2, lower, 5 * step, 0.065)
	for (let i = 0; i < 9; i++) {
		block('sand', -5.3, -8.25 - i / 2, 2.2, 0.5, lower, (i + 6) * step, 0.035)
	}
	block('sand', -5.45, -13.45, 2.1, 1.9, upper, 14 * step, 0.065)

	// Turn east above Mirrors. Low cheeks catch the ends of the long runs without
	// closing the view down to the glass or the way north to Heltborg.
	block('biscuit', -6.34, -7, 0.22, 1.92, 5 * step, 5 * step + 0.48, 0.045)
	block('biscuit', -5.45, -14.26, 2.06, 0.24, 14 * step, 14 * step + 0.48, 0.045)
	for (let i = 0; i < 4; i++) {
		block('sand', -4.15 + i / 2, -13.45, 0.5, 1.9, upper, (i + 15) * step, 0.035)
	}
	block('sand', -1.45, -13.45, 1.9, 1.9, upper, 18 * step, 0.065)
	block('biscuit', -0.64, -13.45, 0.24, 1.86, 18 * step, 18 * step + 0.48, 0.045)

	// The last two steps face home. A thinner, lower arch just inside the white one
	// frames the crown when you look back upstream from the water's edge.
	for (let i = 0; i < 2; i++) {
		const top = (19 + i) * step
		block('porcelain', -1.45, -12.25 + i / 2, 1.9, 0.5, top - 0.68, top, 0.035)
	}
	block('porcelain', -1.45, -11.0875, 2.96, 0.825, 4.32, lip, 0.06)
	vault('oxide', -1.45, -11.09, 2.88, 0.68, lip, 8.82, 1, 6.9, {
		rise: 1.46,
		bevel: 0.065,
	})
	// Meet the existing spout rather than laying a second surface under the water.
	block('porcelain', -1.45, -9.525, 2.4, 2.3, 4.4, lip, 0.055)
}
