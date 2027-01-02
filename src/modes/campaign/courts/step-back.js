import { clayWorld } from './architecture.js'

// A balcony without a rail on its south side, a yard below it, and a room beyond the yard's only
// doorway. `high` is how far the balcony stands above the yard, in metres. Its lip is at z = 0.
const tread = 0.24
const run = 0.5

export function buildStepBack({ high }) {
	const world = clayWorld()
	const { block, vault, geometry } = world

	// The yard and the room behind the doorway.
	for (const x of [-3.65, 3.65]) block('sand', x, 5.7, 5.1, 21.4, -12, 0, 0.05)
	block('celadon', 0, 5.7, 2.2, 21.4, -12, 0, 0.04)
	block('oxide', -6.1, 2.6, 0.4, 14, -0.4, 2.6, 0.1)
	block('oxide', 6.1, 2.6, 0.4, 14, -0.4, 2.6, 0.1)
	vault('porcelain', 0, 9.8, 12.4, 0.6, -0.3, 5, 1.3, 1.9, { rise: 1.3, bevel: 0.1 })
	block('biscuit', -4, 13, 0.4, 6, -0.4, 3.4, 0.1)
	block('biscuit', 4, 13, 0.4, 6, -0.4, 3.4, 0.1)
	block('umber', 0, 16, 8.4, 0.4, -0.4, 3.4, 0.1)

	// The balcony, with a low kerb on three sides.
	block('biscuit', 0, -4.7, 6.8, 9.4, -12, high - 0.3, 0.1)
	block('sand', 0, -4.7, 7, 9.4, high - 0.3, high, 0.06)
	block('oxide', -3.3, -4.7, 0.4, 9.4, high, high + 0.6, 0.08)
	block('oxide', 0, -9.2, 7, 0.4, high, high + 0.6, 0.08)

	// The stair back up, against the east side. Its head is the gap in that kerb.
	const steps = Math.ceil(high / tread)
	const foot = 2.4
	const head = foot - steps * run
	for (let i = 0; i < steps; i++)
		block(
			'slate',
			4.6,
			foot - (i + 0.5) * run,
			2.2,
			run + 0.02,
			-12,
			((i + 1) * high) / steps,
			0.03,
		)
	block('sand', 4.6, head - 0.9, 2.2, 1.8, -12, high, 0.06)
	block('oxide', 5.6, head - 0.9, 0.3, 1.8, high, high + 0.6, 0.06)
	block('oxide', 4.6, head - 1.95, 2.3, 0.3, high - 0.3, high + 0.6, 0.06)
	kerb(0, head)
	kerb(head - 1.8, -9.4)
	function kerb(south, north) {
		if (south - north > 0.3)
			block('oxide', 3.3, (south + north) / 2, 0.4, south - north, high, high + 0.6, 0.08)
	}

	world.backdrop()
	vault('biscuit', -9.5, 15, 5, 2.4, -16, 9, 1.4, 4.5, { rise: 1.7, flare: 0.8, bevel: 0.12 })
	vault('oxide', 9.5, 18, 5, 2.4, -16, 11, 1.4, 6, { rise: 1.7, flare: 0.8, bevel: 0.12 })
	vault('porcelain', 0, -17, 8, 2.4, -16, 10, 2.4, 5, { rise: 2.6, flare: 0.5, bevel: 0.12 })
	world.backdrop(false)

	return { approach: true, floors: [0, high], ...geometry }
}

// The same fight with its balcony at another height: whoever stands on it goes up or down with it.
export function raised(encounter, high) {
	const lift = (who) => (who.y ? { ...who, y: high } : who)
	return {
		...encounter,
		balcony: { ...encounter.balcony, high },
		spawn: lift(encounter.spawn),
		jars: encounter.jars.map(lift),
	}
}
