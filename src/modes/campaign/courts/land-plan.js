import T from '../tune.js'
import { addBridge, addTerrace, bridgeSteps, makeSegment } from './arch-route.js'
import { silverGap } from './still-silver.js'

// Translate a whole district, including its outbuildings. Each court keeps its
// own frame: the World moves, not a single stone or creature in the fight.
const puffers = { x: -16.05, z: 0 }
const east = { x: 21, z: 0 }
const baths = { x: -44, z: 27 }
const orchard = { x: -44, z: -26.05 }
const sluice = { x: -136, z: -52.5 }
export const sluiceFoot = moved({ x: 5, y: 0.9, z: 76.5 }, sluice)
const theatre = { x: -120.6, z: -8.75 }
const tinaja = { x: -87, z: -59.5 }
export const moves = {
	3: puffers,
	cascades: puffers,
	race: { x: 15.5, z: 0 },
	6: sluice,
	9: east,
	altamesa: east,
	chases: east,
	theatre,
	'gaban-den': sluice,
	'red-table': east,
	5: baths,
	glazier: baths,
	7: orchard,
	8: orchard,
	'orchard-loft': orchard,
	10: tinaja,
}

export function moved(point, delta) {
	if (!delta) return point
	return { ...point, x: point.x + delta.x, z: point.z + delta.z }
}

// An island has local stone for drawing, world stone for walking. Move only
// this builder's solids, before the World indexes them for collision.
export function placeIsland(collision, delta, build) {
	if (!delta) return build()
	const { stonework, base } = collision.geometry
	const first = stonework.length
	const ground = base.length
	const island = build()
	island.offset = moved(island.offset, delta)
	if (island.deck) island.deck = moved(island.deck, delta)
	for (const box of [...stonework.slice(first), ...base.slice(ground)]) {
		box.x += delta.x
		box.z += delta.z
	}
	island.shift = delta
	return island
}

export const courtOverhang = 0.45

// Each bend is a solid square of paving with the kerb cut on its open sides.
function roads(collision, name, region, clay, kerb, lay, { width = 3.2, halfBend = 1.9 } = {}) {
	const island = makeSegment(name, (local) => {
		function bend([cx, y, cz], sides) {
			const gaps = {}
			for (const edge of sides.split(' '))
				gaps[edge] = [[edge === 'north' || edge === 'south' ? cx : cz, width / 2 + 0.03]]
			const size = halfBend * 2
			addTerrace(local, collision, { cx, cz, y, w: size, d: size, clay, kerb, gaps })
		}
		function run(a, b, fromCourt, westOpening) {
			// Named bends meet at their centres; the bridge goes only as far as the paving.
			const axis = a[0] === b[0] ? 2 : 0
			const sign = Math.sign(b[axis] - a[axis])
			const from = a.slice(0, 3),
				to = b.slice(0, 3)
			if (!a[3]) from[axis] += halfBend * sign
			if (!b[3]) to[axis] -= halfBend * sign
			// Climbing back up, the next riser must clear both the walker and the projecting plinth.
			if (fromCourt) {
				const need = bridgeSteps(from[1] - to[1]) * (T.radius + courtOverhang)
				const length = Math.abs(to[axis] - from[axis])
				if (length < need - 1e-6)
					console.warn(
						`${fromCourt}: ${length.toFixed(2)} m is too short to climb; allow ${need.toFixed(2)} m`,
					)
			}
			addBridge(local, collision, { from, to, clay, kerb, width, westOpening })
		}
		lay(run, bend, halfBend)
	})
	island.region = region
	return island
}

export function districtRoads(collision, { south, east }, { head, foot }, westDoor) {
	const door = (x, y, z) => [x, y, z, true]
	const end = ({ x, y, z }) => door(x, y, z)
	const west = [-86, 0.9, -6]
	return [
		roads(collision, 'water-bank', 'water', 'porcelain', 'lagoon', (run, bend, halfBend) => {
			const turn = [south.x, head.y, head.z]
			if (south.z >= head.z - halfBend || south.x >= head.x - halfBend)
				throw new Error('Baths south road: no room for the turn to the Water stair')
			bend(turn, 'north east')
			run(end(south), turn, 'Baths south road')
			run(turn, end(head))
		}),
		// Two narrow flights fit between the gate and the tower beside the Baths' east door.
		roads(
			collision,
			'baths-stair',
			'water',
			'porcelain',
			'lagoon',
			(run, bend, halfBend) => {
				const x = east.x + 4.4
				if (foot.x - x <= 2 * halfBend)
					throw new Error('Baths east stair: no room for two flights beside the tower')
				const z = Math.min(foot.z, east.z - halfBend) - 8
				const near = [foot.x, 0, z]
				const far = [x, 0, z]
				const top = [x, east.y, east.z]
				bend(near, 'south west')
				bend(far, 'east south')
				bend(top, 'north west')
				run(end(foot), near)
				run(near, far)
				run(far, top)
				run(top, end(east))
			},
			{ width: 2.2, halfBend: 1.4 },
		),
		roads(collision, 'glass-road', 'mirrors', 'slate', 'indigo', (run, bend) => {
			// West Glass to the Loggia. North from the Loggia, cross open cloud to the Orchard.

			run(door(-39, -1.8, 54.8), door(-20.9, -1.8, 54.8))
			run(door(-17.1, -1.8, 52.8), door(-8.4, 0, 52.8))
			const fork = [-52.5, -1.8, 26.75]
			bend(fork, 'north east south west')
			// From the Orchard take the south turn to the stage. Its north door
			// leads back onto the road to the Belfry, clear of the two towers.
			const steps = [fork[0], -0.45, 45.75 + theatre.z]
			const stalls = [81.5 + theatre.x, 0.9, fork[2]]
			bend(steps, 'north south east')
			bend(stalls, 'east west south')
			run(door(-52.5, -1.8, 51), steps)
			run(steps, fork)
			run(steps, door(75.8 + theatre.x, 1.8, steps[2]))
			run(stalls, door(stalls[0], 1.8, 41.45 + theatre.z))
			run(fork, door(-56.55, -1.8, 26.75))
			// A single crossing to the castle, with the old stair to the Wheel on the north side.
			const wheel = [-29.5, 0.9, 26.75]
			const head = [-29.5, 0.9, 39.2]
			bend(wheel, 'west north south')
			bend(head, 'north east')
			run(fork, stalls)
			run(stalls, wheel)
			run(wheel, head)
			const home = [-19.6, 0.9, 39.2]
			bend(home, 'west south east')
			run(head, home)
			run(home, door(-13.5, 0.9, 39.2))
			const belfry = [-52.5, 0.9, 13.15]
			bend(belfry, 'west south')
			run(fork, belfry)
			run(belfry, door(-57.5, 0.9, 13.15))
		}),
		roads(collision, 'tinaja-stair', 'heltborg', 'porcelain', 'jade', (run, bend) => {
			const turn = [-86, westDoor.y, westDoor.z]
			bend(turn, 'east south')
			run(end(westDoor), turn)
			run(turn, west)
		}),
		roads(collision, 'mirror-circuit', 'mirrors', 'slate', 'indigo', (run, bend) => {
			// The western road skirts the Orchard loft and meets the stair from Tinaja.
			run(door(-68.5, -1.8, 24.45), door(-68.5, 0.9, 15.2))
			const orchard = [-86, -1.8, 28.75]
			const north = [-73.5, 0.9, -6]
			const split = [-86, 0.9, 6.45]
			// Both ways out of the Belfry reach the Sluice. The upper one shares
			// Tinaja's junction; the other branches off before the Orchard stair.
			const { x, z } = sluice
			const lower = [-86, 0.9, 70 + z]
			const upper = [23 + x, 3.6, west[2]]
			const porch = [23 + x, 3.6, 57 + z]
			const far = [sluiceFoot.x, sluiceFoot.y, porch[2]]
			const channel = [far[0], far[1], sluiceFoot.z]
			bend(upper, 'east south')
			bend(porch, 'west north east south')
			bend(far, 'east south')
			bend(channel, 'north east')
			bend(lower, 'north south west')
			run(west, upper)
			run(upper, porch)
			run(porch, door(25.2 + x, 3.6, porch[2]))
			run(porch, door(porch[0], 3.6, 65.05 + z))
			run(porch, far)
			run(far, channel)
			run(door(20 + x, 3.6, channel[2]), channel, 'Sluice west stair')
			run(door(34 + x, 3.6, lower[2]), lower, 'Sluice east stair')
			bend(north, 'west south')
			bend(west, 'north east south west')
			bend(split, 'north south east')
			bend(orchard, 'north east')
			run(door(-73.5, 0.9, 0.7), north)
			run(north, west)
			run(west, split)
			run(split, lower, null, silverGap)
			run(lower, orchard)
			run(split, door(-78.5, 0.9, 6.45))
			run(orchard, door(-73, -1.8, 28.75))
		}),
	]
}
