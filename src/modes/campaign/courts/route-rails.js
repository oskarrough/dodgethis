import T from '../tune.js'
import { courtSide } from './bell-gable.js'
import { rail } from './west-bridge.js'

// The rest of the first road, from Potter's Yard up to the Aqueduct and down again to the Snapper, wherever
// a hop from an ordinary walk used to clear the kerb. Only the World has these: the numbered fights keep
// their open rims. The Heron's tower, the ferryman's quay, the snake's bridge and the walk behind the kiln
// stay open, since nobody is sent along them.

// The same rail carried down a flight, one length to a step: `head` and `foot` are [y, z] of its two ends.
export function flightRail({ block }, x, head, foot, steps) {
	const tread = (foot[1] - head[1]) / steps
	const fall = (head[0] - foot[0]) / steps
	const long = Math.abs(tread) + 0.08
	for (let i = 0; i < steps; i++) {
		const z = head[1] + tread * (i + 0.5)
		const step = head[0] - fall * (i + 1)
		block('sand', x, z, 0.12, long, step + 1.2, step + 1.44, 0.03)
		block('oxide', x, z, 0.24, long, step + 2.06, step + 2.36, 0.05)
		const end = z + tread / 2 - Math.sign(tread) * 0.1
		if (i % 2) block('biscuit', x, end, 0.2, 0.2, step, step + 2.1, 0.04)
	}
}

// Where the race ends, the terrace before the bell gable: a runner overshoots onto it.
export function buildGableRails(world, apart) {
	if (apart) {
		// Open to the Puffers' court, whose own far edge behind the wall then needs a rail.
		const [middle, half] = courtSide
		rail(world, [-50.94, middle + half], [-50.94, 82.8])
		rail(world, [-50.94, 81.36], [-46.9, 81.36])
	} else rail(world, [-50.94, 78.7], [-50.94, 82.8])
	rail(world, [-55.1, 82.66], [-50.8, 82.66])
}

// The first thing anyone sees is the yard, the stairs, the bear at their head and the waterfall, so nothing
// is built there. The kerbs already stop you on foot. In the air you stop at the same line, and slide along it.
// Balls, eyes and creatures know nothing of it, and anyone who comes in over a kerb is let in.
//
// Each line is the inner face of a kerb: which way it lies, where, which side is out, how far it runs
// and the heights of the feet it holds.
const yard = [-4.2, -0.1]
const stairs = [-4.2, 5]
const court = [0.3, 5]
const kerbs = [
	{ across: 'x', at: -6.27, out: -1, from: 98, to: 114.2, high: yard },
	{ across: 'z', at: 113.72, out: 1, from: -6.7, to: 6.7, high: yard },
	{ across: 'x', at: 6.27, out: 1, from: 105, to: 114.2, high: yard },
	// Round the rim's east corner to where the walk behind the kiln begins.
	{ across: 'z', at: 86.1, out: 1, from: 10.55, to: 11.7, high: court },
	{ across: 'z', at: 86.32, out: 1, from: 11.7, to: 15.9, high: court },
	...[-1, 1].flatMap((out) => {
		const run = (a, b) => (out < 0 ? { from: -b, to: -a } : { from: a, to: b })
		return [
			// Behind the gate, either side of the lowest step, then up the stairs and out along the court's rim.
			{ across: 'z', at: 98.28, out: -1, ...run(1.45, 6.3), high: yard },
			{ across: 'x', at: out * 1.9, out, from: 97.5, to: 98.73, high: yard },
			{ across: 'x', at: out * 1.8, out, from: 85.31, to: 97.5, high: stairs },
			// The rim stops with its kerb: past its west end lies the way onto the ferryman's quay.
			{ across: 'z', at: 85.76, out: 1, ...run(1.35, 10.55), high: court },
		]
	}),
]
const PAST = 0.4 // metres over the line still held: more than the longest step of a dash

// Hook: `walk: holdOnFirstRoad(walk)` on the World's collider.
export const holdOnFirstRoad = (walk, yardX = 0) => {
	// The waterfront Yard meets a level bridge instead of the flight out of Home.
	const edges = !yardX
		? kerbs
		: kerbs.map((edge) => {
				if (edge.high === court) return edge
				const line = { ...edge, high: court }
				if (edge.high === stairs) line.from = 90.25
				if (line.across === 'x') line.at += yardX
				else {
					line.from += yardX
					line.to += yardX
				}
				return line
			})
	return (p, wasY, slide) => {
		if (!p.grounded && p.z > 85 && p.z < 115 && p.x > yardX - 12 && p.x < 16)
			for (const { across, at, out, from, to, high } of edges) {
				const along = across === 'x' ? p.z : p.x
				const over = (p[across] - at) * out + T.radius
				if (over <= 0 || over > PAST || along < from || along > to) continue
				if (p.y < high[0] || p.y > high[1]) continue
				p[across] = at - out * T.radius
				const v = across === 'x' ? 'vx' : 'vz'
				if (p[v] * out > 0) p[v] = 0
			}
		return walk(p, wasY, slide)
	}
}
