// bun run profile:dodgeball [preset] [seed] — performance of Dodgeball's physics and bots.
// No browser/GPU: measures real Rapier + AI fixed steps, not displayed FPS.
import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createRound } from '../src/modes/dodgeball/round.js'
import { buildCourt } from '../src/modes/dodgeball/court.js'
import { tune } from '../src/core/tune.js'
import { PRESETS, scenario } from '../src/modes/dodgeball/scenario.js'

if (process.argv.includes('--help')) {
	console.log(
		'bun run profile:dodgeball [preset] [seed]\nMeasures headless dodgeball physics and AI tick time (default: 20v20, seed 42). Does not measure rendering or FPS.',
	)
	process.exit(0)
}
await RAPIER.init({})
const name = process.argv[2] ?? '20v20'
if (!PRESETS[name]) throw new Error(`Unknown preset: ${name}`)
const setup = scenario({ ...PRESETS[name], seed: Number(process.argv[3] ?? 42) })
const scene = new THREE.Scene()
const world = new RAPIER.World({ x: 0, y: tune.physics.gravity, z: 0 })
world.timestep = 1 / 60
buildCourt(scene, world, RAPIER)
const eventQueue = new RAPIER.EventQueue(true)
const times = []
const windows = []
// Repeated fresh rounds prevent an almost empty late match from passing as 20v20.
for (let run = 0; run < 3; run++) {
	const round = createRound(
		{ scene, world, RAPIER, eventQueue, combat: { push() {} } },
		{
			enemies: setup.teamB,
			allies: setup.teamA - 1,
			arrowCount: setup.arrows,
			seed: setup.seed + run,
		},
	)
	const startAlive = round.units.filter((unit) => unit.alive).length
	for (let i = 0; i < 10 * 60; i++) {
		const start = performance.now()
		round.step(world.timestep, { x: 0, z: 0 })
		round.lateUpdate()
		times.push(performance.now() - start)
	}
	windows.push({
		seed: setup.seed + run,
		startAlive,
		endAlive: round.units.filter((unit) => unit.alive).length,
	})
	round.dispose()
}
times.sort((a, b) => a - b)
console.log(
	JSON.stringify(
		{
			preset: name,
			windows,
			ticks: times.length,
			budgetMs: 1000 / 144,
			simulationMs: {
				mean: times.reduce((total, time) => total + time) / times.length,
				p95: times[Math.ceil(times.length * 0.95) - 1],
				max: times.at(-1),
			},
			note: 'Simulation only. Use game.benchmark() on a 144 Hz display to measure the complete frame.',
		},
		null,
		2,
	),
)
eventQueue.free()
world.free()
