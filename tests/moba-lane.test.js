import { expect, test } from 'bun:test'
import { bootMoba } from './moba-harness.js'
import { buildMap } from '../src/modes/moba/map.js'
import { tune } from '../src/modes/moba/tune.js'
import { overthrow, walkable, segmentClear, sweepObstacles } from '../src/modes/moba/obstacles.js'
import { createPathPlanner } from '../src/modes/moba/path.js'
import { stepShot } from '../src/modes/moba/skillshot.js'

const options = { radius: tune.hero.radius, ...tune.orders }

function shot(x, z, dx, dz, slot = 'slot1') {
	return {
		id: 1,
		owner: 'local',
		team: 'A',
		slot,
		x,
		z,
		dx,
		dz,
		speed: 100,
		radius: 0.3,
		range: 100,
		travelled: 0,
		passed: [],
	}
}

test('non-homing shots stop at each hedge before a target beyond it', () => {
	for (const b of overthrow.boxes.filter((b) => b.kind === 'hedge'))
		for (const slot of ['slot1', 'primary']) {
			const s = shot(b.x, b.z - b.halfZ - 2, 0, 1, slot)
			const r = stepShot(s, 0.1, [{ id: 'enemy', x: b.x, z: b.z + 3, radius: 0.45 }], 0.8)
			expect(r).toMatchObject({ hit: null, blocked: true, expired: true, nearMisses: [] })
			expect(s.z).toBeCloseTo(b.z - b.halfZ - s.radius)
		}
	const edge = shot(50, 0, 1, 0)
	expect(stepShot(edge, 0.1, [], 0.8).blocked).toBe(true)
	expect(edge.x).toBeCloseTo(overthrow.bounds.halfX - edge.radius)
	const s = shot(18, 3, 0, 1)
	expect(stepShot(s, 0.1, [{ id: 'near', x: 18, z: 4, radius: 0.45 }], 0.8).hit.id).toBe('near')
})

test('rounded box corners and pillars use swept discs, including tangencies and a zero-length shot', () => {
	const box = [{ x: 0, z: 0, halfX: 1, halfZ: 1 }]
	expect(sweepObstacles({ x: 1.4, z: 1.4 }, { x: 1.4, z: 1.4 }, 0.5, box)).toBeNull()
	expect(sweepObstacles({ x: 1.3, z: 1.3 }, { x: 1.3, z: 1.3 }, 0.5, box)).toBe(0)
	const p = overthrow.pillars[0]
	expect(sweepObstacles({ x: p.x - 4, z: p.z }, { x: p.x + 4, z: p.z }, 0.3)).toBeCloseTo(
		(4 - p.r - 0.3) / 8,
	)
})

test('every grid edge and shortcut stays outside every box, including routes into the base throat', () => {
	const journeys = overthrow.boxes
		.filter((b) => b.kind === 'hedge')
		.flatMap((b) => [
			[
				{ x: b.x, z: b.z - 3 },
				{ x: b.x, z: b.z + 3 },
			],
			[
				{ x: b.x - b.halfX - 2, z: b.z },
				{ x: b.x + b.halfX + 2, z: b.z },
			],
		])
	journeys.push(
		[
			{ x: -48, z: 0 },
			{ x: 48, z: 0 },
		],
		[
			{ x: 26, z: 11 },
			{ x: 48, z: 0 },
		],
	)
	const planPath = createPathPlanner(options)
	for (const [start, goal] of journeys) {
		const path = planPath(start, goal)
		expect(path.length).toBeGreaterThan(0)
		let from = start
		for (const to of path) {
			expect(segmentClear(from, to, options.radius + options.clearance)).toBe(true)
			for (let i = 0; i <= 100; i++) {
				const u = i / 100
				expect(
					walkable(
						from.x + (to.x - from.x) * u,
						from.z + (to.z - from.z) * u,
						options.radius,
						options.clearance,
					),
				).toBe(true)
			}
			from = to
		}
		expect(from.x).toBeCloseTo(goal.x)
		expect(from.z).toBeCloseTo(goal.z)
	}
	// An illegal start cannot be rescued by returning a straight line through solid cover.
	expect(planPath({ x: 18, z: 7 }, { x: 18, z: 10 })).toEqual([])
})

test('intent movement, ordered paths and Vault all respect the same hedge colliders; basics walk around cover', () => {
	const harness = bootMoba({
		map: buildMap,
		heroes: [
			{ id: 'local', team: 'A' },
			{ id: 'remote', team: 'B' },
		],
		rng: () => 0.5,
	})
	const { sim, scene, facts, step } = harness
	const h = sim.heroes[0]
	const enemy = sim.heroes[1]
	const feed = (frame) => harness.feed(h.id, frame)
	try {
		expect(h.spawn).toEqual({ x: -48, z: 0 })
		expect(enemy.spawn).toEqual({ x: 48, z: 0 })
		for (const d of sim.dummies) {
			d.sparring = false
			d.body.place(-10, 1.05, 12)
		}
		h.body.place(18, 1.05, 4)
		enemy.body.place(18, 1.05, 9)
		feed({ move: { x: 0, z: 1 } })
		step(60)
		expect(h.body.position.z).toBeLessThan(6 - tune.hero.radius)
		feed({ pressed: [{ action: 'slot2', at: { x: 18, z: 12 } }] })
		step(15)
		expect(h.body.position.z).toBeLessThan(6 - tune.hero.radius)
		feed({ order: { x: 18, z: 9 } }) // enemy in range, but the hedge denies the basic windup
		step(1)
		expect(h.attack).toBeNull()
		const attackPath = h.order.path
		step(3)
		expect(h.order.path).toBe(attackPath) // A stationary target does not trigger per-tick planning.
		expect(facts.some((f) => f.type === 'cast' && f.slot === 'primary')).toBe(false)
		feed({ order: { x: 18, z: 10.5 } })
		for (let i = 0; i < 600 && h.order; i++) {
			step(1)
			expect(walkable(h.body.position.x, h.body.position.z, tune.hero.radius - 0.02)).toBe(true)
		}
		expect(Math.hypot(h.body.position.x - 18, h.body.position.z - 10.5)).toBeLessThan(
			tune.orders.arrival,
		)
		// The style pass needs opaque role materials; forward-layer scenery (falls, mist) may blend.
		const meshes = scene
			.getObjectByName('moba-map')
			.children.filter((mesh) => mesh.layers.isEnabled(0))
		expect(meshes.every((mesh) => !mesh.material.transparent)).toBe(true)
	} finally {
		harness.dispose()
		expect(scene.children).toHaveLength(0)
	}
})
