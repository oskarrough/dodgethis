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
