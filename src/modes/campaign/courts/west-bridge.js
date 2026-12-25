import { ledge } from '../creatures/copycat-mind.js'

// The west bridge is the first way out of the Aqueduct for a child who has just beaten Gabán, who points
// down it at the Puffer. Its kerbs alone can be stepped over and a hop clears 1.8 m, so an open rail
// stands on them and along the court's west edge. The bars run unbroken, so a shoulder slides along them,
// and the eye looks out between the middle one and the beam.
const deck = 0.9
const north = 74.77
const south = 78.23
const bank = -10.75 // the middle of the court's west wall
const far = -19.25

export function rail({ block }, [x0, z0], [x1, z1]) {
	const alongX = z0 === z1
	const x = (x0 + x1) / 2
	const z = (z0 + z1) / 2
	const long = alongX ? x1 - x0 : z1 - z0
	const bar = (clay, thick, low, high, bevel) =>
		block(clay, x, z, alongX ? long : thick, alongX ? thick : long, deck + low, deck + high, bevel)
	bar('biscuit', 0.28, -0.1, 0.64, 0.05)
	bar('sand', 0.12, 1.2, 1.32, 0.03)
	bar('oxide', 0.24, 2.06, 2.26, 0.05)
	const bays = Math.max(1, Math.round(long / 2))
	for (let i = 0; i <= bays; i++) {
		const t = 0.1 + ((long - 0.2) * i) / bays
		block(
			'biscuit',
			alongX ? x0 + t : x,
			alongX ? z : z0 + t,
			0.2,
			0.2,
			deck + 0.5,
			deck + 2.1,
			0.04,
		)
	}
}

export function buildWestRails(world) {
	rail(world, [far, north], [bank, north])
	rail(world, [far, south], [bank, south])
	// North to the court's corner, and south past the orange tree to the open mouth of the ferryman's quay.
	rail(world, [bank, 69.85], [bank, north])
	rail(world, [bank, south], [bank, 83.95])
}

// Past Level 3 the road runs flat again, and the Copycat races you along it. It walks the south kerb, so
// here the rail stands outside the kerbs on a ledge of its own, and higher by as much as a kerb lifts a hop.
// The course between the kerbs is as it was.
const race = { from: -50.8, to: -34.75, north: 74.38, south: 78.62 }

export function buildRaceRails({ block }) {
	const long = race.to - race.from
	const x = (race.from + race.to) / 2
	for (const z of [race.north, race.south]) {
		const inward = z < 76.5 ? 0.1 : -0.1
		block('biscuit', x, z + inward, long, 0.4, deck - 0.4, deck - 0.04, 0.05)
		// Two thin bars and few posts: from the start you see the gable's lit doorway between them.
		// Neither gap lets a walker through (T.height).
		block('sand', x, z, long, 0.07, deck + 1.24, deck + 1.32, 0.02)
		block('oxide', x, z, long, 0.12, deck + 2.24, deck + 2.38, 0.03)
		for (let i = 0; i <= 4; i++)
			block(
				'biscuit',
				race.from + 0.1 + ((long - 0.2) * i) / 4,
				z,
				0.14,
				0.14,
				deck - 0.1,
				deck + 2.26,
				0.03,
			)
	}
}

// The Copycat's own way over, a knee-high wall along the north side of the road (creatures/copycat-mind.js),
// with two gaps and a low arch. It leaves you 2.4 m, and the straight way through is clear.
export function buildCopycatLedge({ block }) {
	const { ends, gaps, arch, wide, opening, y, z } = ledge
	const at = (u) => race.to - u
	const edges = [ends[0], ...gaps.flat(), ends[1]]
	for (let i = 0; i < edges.length; i += 2) {
		const [a, b] = [edges[i], edges[i + 1]]
		block('oxide', at((a + b) / 2), z, b - a - 0.06, wide - 0.06, deck - 0.05, y - 0.12, 0.02)
		block('celadon', at((a + b) / 2), z, b - a, wide, y - 0.12, y, 0.03)
	}
	const middle = at((arch[0] + arch[1]) / 2)
	const long = arch[1] - arch[0]
	for (const s of [-1, 1])
		block('porcelain', middle, z + s * (wide / 2 - 0.04), long, 0.08, y, y + opening, 0.02)
	block('porcelain', middle, z, long, wide, y + opening, y + opening + 0.42, 0.05)
	block('oxide', middle, z, long + 0.14, wide + 0.12, y + opening + 0.42, y + opening + 0.54, 0.04)
}

// Over the side all the same, and you stand where you left the course, facing the way you were heading.
export function backOnRaceBridge(last, at) {
	const ran = { x0: race.from + 0.2, x1: race.to + 0.4, z0: race.north - 0.4, z1: race.south + 0.4 }
	const beside = { x0: race.from - 6, x1: race.to + 6, z0: 66, z1: 87 }
	// From the Copycat's wall as well, or from the rail, which a hop off that wall can reach.
	if (last.y < deck - 0.6 || last.y > deck + 2.6 || !inside(ran, last) || !inside(beside, at))
		return null
	const x = Math.max(race.from + 1, Math.min(race.to - 1, last.x))
	return { x, y: deck, z: 76.5, yaw: (Math.sin(last.yaw) >= 0 ? 1 : -1) * (Math.PI / 2), pitch: 0 }
}

// A fall from the bridge or from either end of it ends on the bridge again, before the Puffer's door if
// you were heading west and before the Aqueduct if you were heading home. Until the Puffer is first
// beaten that goes for the ferryman's quay as well, where a child who missed the bridge ends up.
const stood = { x0: -20, x1: -6.4, z0: 69.5, z1: 81.5 }
const over = { x0: -20.5, x1: -10.9, z0: 64, z1: 84 }
const quay = { x0: -17, x1: -6.4, z0: 81.5, z1: 89 }
const inside = (box, { x, z }) => x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1

export function backOnWestBridge(last, at, beaten) {
	// The quay's empty dock lies two metres down.
	const strayed = !beaten && inside(quay, last) && at.x < -10.9 && Math.abs(last.y) < 2
	const slipped = inside(stood, last) && inside(over, at) && Math.abs(last.y - deck) < 1
	if (!strayed && !slipped) return null
	const west = Math.sin(last.yaw) >= 0
	return { x: -14, y: deck, z: 76.5, yaw: west ? 1.37 : -Math.PI / 2, pitch: 0 }
}
