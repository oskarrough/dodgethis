import { rail } from './west-bridge.js'

// The rest of the first road, from Potter's Yard up to the Aqueduct and down again to the Snapper, wherever
// a hop from an ordinary walk used to clear the kerb. Only the World has these: the numbered fights keep
// their open rims. The Heron's tower, the ferryman's quay, the snake's bridge and the walk behind the kiln
// stay open, since nobody is sent along them.

// The same rail carried down a flight, one length to a step: `head` and `foot` are [y, z] of its two ends.
// Down a steep one a hop carries further out than it drops, so that wants a third bar.
export function flightRail({ block }, x, head, foot, steps, steep = false) {
	const tread = (foot[1] - head[1]) / steps
	const fall = (head[0] - foot[0]) / steps
	const long = Math.abs(tread) + 0.08
	const tall = steep ? 3.2 : 2.1
	const posts = steep ? 5 : 2
	const post = steep ? 0.14 : 0.2
	for (let i = 0; i < steps; i++) {
		const z = head[1] + tread * (i + 0.5)
		const step = head[0] - fall * (i + 1)
		const bar = (clay, thick, low, high) =>
			block(clay, x, z, thick, long, step + low, step + high, 0.03)
		if (steep) {
			bar('sand', 0.08, 1.18, 1.5)
			bar('sand', 0.08, 2.13, 2.45)
			bar('oxide', 0.14, 3.08, 3.4)
		} else {
			bar('sand', 0.12, 1.2, 1.44)
			bar('oxide', 0.24, 2.06, 2.36)
		}
		if (i % posts === posts - 1)
			block(
				'biscuit',
				x,
				z + tread / 2 - Math.sign(tread) * 0.1,
				post,
				post,
				step,
				step + tall,
				0.03,
			)
	}
}

const yard = -3.6
const deck = 0.9

export function buildYardRails(world) {
	// West past the arch and its low sill, south, and east as far as the kiln.
	rail(world, [-6.6, 98], [-6.6, 114], yard)
	rail(world, [-6.5, 113.95], [6.5, 113.95], yard)
	rail(world, [6.48, 106.6], [6.48, 114], yard)
	// Up the stairs on both sides, and along the court's rim either way from their head.
	for (const s of [-1, 1]) flightRail(world, s * 1.93, [deck, 86.5], [yard, 97.5], 20, true)
	rail(world, [-11.2, 86], [-1.83, 86])
	rail(world, [1.83, 86], [11.2, 86])
	// Behind the gate, either side of the lowest step.
	rail(world, [-6.5, 98], [-1.83, 98], yard)
	rail(world, [1.83, 98], [6.5, 98], yard)
}

// Where the race ends, the terrace before the bell gable: a runner overshoots onto it.
export function buildGableRails(world) {
	rail(world, [-50.94, 78.7], [-50.94, 82.8])
	rail(world, [-55.1, 82.66], [-50.8, 82.66])
}
