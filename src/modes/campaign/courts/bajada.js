import { clayWorld } from './architecture.js'

// Four decks step down towards -Z. Each one's edge hides the jar below it until you run up to
// the drop, so she draws breath as you leap and her ball meets you where you land.
export function buildBajada() {
	const world = clayWorld()
	const { block, vault, geometry } = world
	// A paved deck on a tall pierced pier, with a pale lip on the side you leave by.
	function deck(clay, pier, x, z, w, d, top, lip) {
		block(clay, x, z, w, d, top - 0.9, top, 0.1)
		vault(pier, x, z, w - 0.7, d - 0.7, -30, top - 0.84, w * 0.27, top - 6, { rise: w * 0.3 })
		if (lip) block('porcelain', ...lip, top - 0.3, top + 0.05, 0.02)
	}
	deck('sand', 'oxide', 0, 12.5, 6, 9, 9, [0, 8.25, 5.7, 0.5])
	deck('biscuit', 'oxide', -5.5, 2, 6, 8, 6, [-2.76, -0.3, 0.5, 3.2])
	deck('celadon', 'biscuit', 2.3, -5.3, 7.4, 13.4, 3, [2.3, -11.75, 7.1, 0.5])
	deck('sand', 'oxide', -3, -20.6, 8, 12.8, 0)

	// The wall across the way. You go round by the red arch on the left, or ring the bell
	// in the small light and leap through the window while the shutter is down.
	vault('oxide', -5.5, 2, 7, 1.2, 6, 14.2, 2.6, 8.9, { rise: 2.6, bevel: 0.14 })
	vault('porcelain', 2.25, 2, 8.5, 1.2, -30, 18, 2.4, -6, {
		rise: 2.6,
		bevel: 0.12,
		lights: [
			[-2.05, 6.4, 1.35, 10, 1.35],
			[0.85, 8.6, 0.85, 9.9, 0.85],
			[-2.4, 13.4, 0.3, 15.6, 0.3],
			[-1.2, 13.4, 0.3, 16.2, 0.3],
			[0, 13.4, 0.3, 16.6, 0.3],
		],
	})
	// The bell stands out on a ledge, where the ball can reach it from the left of the first deck.
	block('porcelain', 3.1, 2.75, 1.9, 0.9, 8.25, 8.6, 0.05)
	// The window's doorstep reaches out to meet a running jump. A dash carries you clean over it.
	block('porcelain', 0.2, 3.45, 3, 1.9, 5.95, 6.4, 0.06)
	// A pale tile on the third deck, framed by the window from where you ring the bell.
	block('porcelain', 2.7, -6.9, 2.8, 2.8, 2.8, 3.04, 0.02)
	// Flat throws want a raised mouth, or the edge of the deck you stand on can stop the ball.
	block('porcelain', 3.8, -10.2, 1.5, 1.5, 2.9, 4.2, 0.08)
	block('porcelain', -2.6, -24.6, 1.5, 1.5, 0, 0.8, 0.08)
	// The first jar's plinth, in the lee of the arch, and the third's, standing in the cloud.
	block('porcelain', -7.1, -0.6, 1.7, 1.7, 5.9, 7.2, 0.08)
	vault('umber', -5.6, -12.6, 2.6, 2.4, -30, 1.7, 0.6, -4, { rise: 0.7 })
	block('porcelain', -5.6, -12.6, 2.3, 2.3, 1.6, 2.2, 0.08)

	// The last one waits under a tall gate at the bottom.
	vault('celadon', -3, -26.3, 7.8, 1.1, 0, 10.5, 2.5, 5.4, { rise: 2.5, flare: 0.25 })
	block('porcelain', -3, -26.3, 8.4, 1.5, 10.4, 11.1, 0.1)
	// The way back: one long stair in the open, from the last deck to a balcony over the first.
	// You hop down from it, and it is too high to climb from there, so nobody skips the leaps.
	const treads = 45
	const run = 32 / treads
	const rise = 11.25 / treads
	block('sand', 5.5, -21, 9, 3, -0.9, 0, 0.1)
	for (let i = 0; i < treads; i++) {
		const top = (i + 1) * rise
		block('sand', 8.8, -19.5 + (i + 0.5) * run, 2.4, run, top - 0.9, top, 0.035)
		if (i % 9 === 4) block('oxide', 8.8, -19.5 + (i + 0.5) * run, 1.5, 0.9, -30, top - 0.85)
	}
	block('biscuit', 6.65, 14, 6.7, 3, 10.35, 11.25, 0.1)
	block('oxide', 8.8, 14, 1.7, 1.7, -30, 10.4)
	world.freezeStatic()

	return {
		doorsHold: true,
		floors: [0, 0.8, 2.2, 3, 4.2, 6, 6.4, 7.2, 8.6, 9],
		buildings: [],
		...geometry,
	}
}
