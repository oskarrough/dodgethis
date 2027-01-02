import { clayWorld } from './architecture.js'

// An open court with steps on two sides. Tinaja stands on the high tier ahead and Botijo on the
// low one to the left. Both can be climbed: the stair on the right goes up to her, and the low
// tier and the block in the middle are each one leap from the paving. A Snapper has no way up, so
// he bites the riser. Heights in metres.
const low = 1.2
const high = 2.64
const tread = 0.24
const run = 0.5

export function buildGradas() {
	const world = clayWorld()
	const { block, vault, geometry } = world

	// The paving, with a pale green way from where you start to the high tier.
	block('sand', -4.15, 0.9, 5.7, 15.8, -12, 0, 0.06)
	block('celadon', 0, 0.9, 2.6, 15.8, -12, 0, 0.04)
	block('sand', 4.15, 0.9, 5.7, 15.8, -12, 0, 0.06)

	// The block in the middle.
	block('jade', 0, 1.1, 3.1, 2.7, -0.3, 0.84, 0.05)
	block('porcelain', 0, 1.1, 3.3, 2.9, 0.84, 1, 0.05)

	// Botijo's tier, and two steps from it up to hers.
	block('oxide', -8.5, -0.5, 3, 13, -12, low - 0.18, 0.08)
	block('porcelain', -8.45, -0.5, 3.1, 13, low - 0.18, low, 0.05)
	const between = Math.round((high - low) / tread)
	for (let i = 0; i < between; i++)
		block(
			'biscuit',
			-8.5,
			-4 - (i + 0.5) * run,
			3,
			run + 0.02,
			low - 0.1,
			low + (i + 1) * tread,
			0.03,
		)

	// Tinaja's tier.
	block('oxide', -1.5, -8.9, 17, 3.8, -12, high - 0.2, 0.08)
	block('porcelain', -1.5, -8.85, 17, 3.9, high - 0.2, high, 0.05)

	// The stair on the right, from the paving to the high tier.
	const steps = Math.round(high / tread)
	for (let i = 0; i < steps; i++)
		block('biscuit', 5.7, -7 + (steps - i - 0.5) * run, 2.6, run + 0.02, -12, (i + 1) * tread, 0.03)

	// Kerbs where the court meets the sky.
	block('jade', 7.2, 0.9, 0.4, 15.8, -12, 0.75, 0.07)
	block('jade', 0, 9, 14.8, 0.4, -12, 0.75, 0.07)
	block('jade', -10.2, -2.4, 0.4, 17.2, -12, low + 0.75, 0.07)
	block('jade', -8.6, 6.2, 3, 0.4, -12, low + 0.75, 0.07)
	block('jade', -1.5, -11, 17.4, 0.4, -12, high + 0.75, 0.07)
	block('jade', 7.2, -8.9, 0.4, 4.2, -12, high + 0.75, 0.07)

	// Heltborg beyond the kerbs: an arch to frame Tinaja, and towers to either side.
	world.backdrop()
	vault('porcelain', 1.3, -13.6, 8.6, 1.8, -16, 11, 2.7, 5.4, {
		rise: 2.7,
		flare: 0.5,
		bevel: 0.12,
	})
	vault('oxide', -9, -16, 6, 3, -16, 14, 1.5, 7.5, {
		rise: 1.9,
		flare: 0.7,
		bevel: 0.14,
		lights: [[0, 11, 0.4, 12, 0.4]],
	})
	vault('jade', 11.5, -12, 5, 2.6, -16, 9, 1.3, 4.5, { rise: 1.6, flare: 0.7, bevel: 0.12 })
	world.backdrop(false)

	// Where the Snapper can stand, clear of the tiers and the stair.
	const paving = { west: -6.2, east: 3.6, north: -6.2, south: 8 }
	return { approach: true, floors: [0, 1, low, high], paving, buildings: [], ...geometry }
}
