import { clayWorld } from './architecture.js'

const jade = 'jade',
	blue = 'lagoon',
	white = 'porcelain',
	celadon = 'celadon',
	pale = 'sand',
	slate = 'slate'

// A terraced spillway for the Water pitch: "I could've caught that on the way down."
// High walk at 3.60 m (15 treads), west mid bastion and east landing at 1.68 m (7 treads),
// lower basin at 0 m. A Snapper rushes you along the high walk; Tinaja lobs a rising throw
// out of the basin; Botijo holds the mid bastion on the left; the east stair is the long way down.
export function buildSpillway() {
	const world = clayWorld()
	const { block, vault, geometry } = world
	const high = 3.6
	const mid = 1.68
	const step = 0.24

	// Lower basin (top = 0 goes into `base` / `onFloor`).
	block(pale, -3.65, -2.7, 3.7, 13.8, -12, 0, 0.12)
	block(celadon, 0, -2.7, 3.6, 13.8, -12, 0, 0.06)
	block(pale, 4.15, -2.7, 4.7, 13.8, -12, 0, 0.12)

	// Low perimeter kerbs around the lower basin, broken at the north spillway outflow.
	block(blue, -5.3, -2.7, 0.42, 13.6, -0.3, 0.55, 0.07)
	block(blue, 6.3, -2.7, 0.42, 13.6, -0.3, 0.55, 0.07)
	block(celadon, -3.55, -9.4, 3.5, 0.42, -0.3, 0.48, 0.07)
	block(celadon, 4.05, -9.4, 4.5, 0.42, -0.3, 0.48, 0.07)

	// Two-stepped spillway plinth for Tinaja so her mouth clears the high walk lip from spawn.
	block(slate, 0.5, -5.8, 3.2, 3.2, -0.2, 0.24, 0.05)
	block(celadon, 0.5, -5.8, 2.2, 2.2, 0, 0.48, 0.05)

	// High walk (y = 3.60): two sunlit sand walks flanking a flush celadon spillway channel.
	block(pale, -4.0, 7.1, 5.0, 5.8, -12, high, 0.08)
	block(celadon, 0, 7.1, 3.0, 5.8, -12, high, 0.05)
	block(pale, 4.0, 7.1, 5.0, 5.8, -12, high, 0.08)

	// Stepped celadon cascade pouring down the north face of the high walk into the basin.
	block(celadon, 0, 3.95, 3.0, 0.5, -12, 3.05, 0.05)
	block(blue, 0, 3.45, 3.0, 0.5, -12, 2.05, 0.05)
	block(jade, 0, 2.95, 3.0, 0.5, -12, 1.0, 0.05)

	// High walk coping and broken front parapet framing the central leap and east stair head.
	block(blue, 0, 9.8, 13.0, 0.44, high - 0.3, high + 0.72, 0.08)
	block(blue, -6.28, 7.1, 0.44, 5.8, high - 0.3, high + 0.85, 0.08)
	block(blue, 6.28, 7.1, 0.44, 5.8, high - 0.3, high + 0.85, 0.08)
	block(blue, -4.2, 4.38, 4.6, 0.44, high - 0.3, high + 0.85, 0.08)
	block(blue, 2.75, 4.38, 1.7, 0.44, high - 0.3, high + 0.85, 0.08)

	// Stone pier on the west high walk: solid stone to bait the Snapper's bite if fighting up top.
	block(jade, -4.5, 8.0, 0.9, 0.9, high - 0.2, high + 1.4, 0.08)

	// Tall porcelain spillway arch over the open central weir: suggests the leap without a marker.
	vault(white, 0, 4.2, 5.1, 0.84, high, high + 6.4, 1.85, high + 3.6, {
		rise: 1.85,
		flare: 0.2,
		bevel: 0.1,
	})

	// West mid-terrace bastion (y = 1.68) carrying Botijo right beside the midair flight line.
	block(jade, -3.6, -2.0, 3.4, 3.2, -12, mid - 0.35, 0.12)
	block(pale, -3.6, -2.0, 3.6, 3.3, mid - 0.4, mid, 0.07)
	block(celadon, -1.9, -2.0, 0.32, 3.3, mid - 0.35, mid + 0.04, 0.04)

	// East stair (the long way down): Flight 1 from high (3.60) to mid landing (1.68).
	for (let i = 0; i < 7; i++) {
		const top = high - (i + 1) * step
		block(white, 4.9, 3.95 - i * 0.5, 2.4, 0.54, -12, top, 0.04)
	}
	// East mid landing (y = 1.68) with an inner cover pier looking across at Botijo.
	block(jade, 4.9, -0.6, 2.6, 2.6, -12, mid - 0.35, 0.12)
	block(pale, 4.9, -0.6, 2.7, 2.65, mid - 0.4, mid, 0.07)
	block(blue, 3.78, -1.1, 0.44, 1.15, mid - 0.2, mid + 1.42, 0.07)

	// Flight 2 from mid landing (1.68) down to lower basin (0.0).
	for (let i = 0; i < 6; i++) {
		const top = mid - (i + 1) * step
		block(white, 4.9, -2.15 - i * 0.5, 2.4, 0.54, -12, top, 0.04)
	}
	// Outer east stair parapet following the descent so you cannot slip off the outside.
	block(jade, 6.28, 2.45, 0.44, 3.6, mid - 0.4, high + 0.2, 0.08)
	block(jade, 6.28, -0.6, 0.44, 2.7, -0.4, mid + 0.85, 0.08)
	block(jade, 6.28, -3.4, 0.44, 3.1, -0.4, mid + 0.15, 0.08)

	// Distant spillway sluice arches framing the north sky beyond the basin.
	world.backdrop()
	vault(blue, -4.6, -13.5, 6.0, 2.2, -16, 4.4, 2.0, 0.4, { rise: 2.2, bevel: 0.14 })
	vault(blue, 4.6, -13.5, 6.0, 2.2, -16, 4.4, 2.0, 0.4, { rise: 2.2, bevel: 0.14 })
	vault(white, -8.5, -9.5, 4.6, 2.2, -16, 12.2, 1.2, 6.8, {
		rise: 1.6,
		flare: 0.9,
		bevel: 0.12,
		lights: [
			[-0.6, 8.8, 0.24, 10.2, 0.28],
			[0.6, 8.8, 0.24, 10.2, 0.28],
		],
	})
	world.backdrop(false)

	return {
		encounter: {
			title: 'The Spillway',
			seed: 6412,
			shadows: true,
			aloft: 0.55,
			spawn: { x: 0, y: high, z: 8.2, yaw: 0, pitch: -0.15 },
			snappers: [{ preset: 'snapper', x: -2.8, y: high, z: 5.5 }],
			jars: [
				{
					preset: 'big',
					x: 0.5,
					y: 0.48,
					z: -5.8,
					put: true,
					fireAt: 0.9,
					loft: [0.88, 0.68, 0.84],
					opening: { range: 24, loft: 0.88 },
				},
				{
					preset: 'tall',
					x: -2.55,
					y: mid,
					z: -2.0,
					put: true,
					fireAt: 2.35,
					opening: { range: 22 },
				},
			],
			boxes: [],
			zones: [],
		},
		architecture: { floors: [0, 0.48, mid, high], ...geometry },
	}
}
