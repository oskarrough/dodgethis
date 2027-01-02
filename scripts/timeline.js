import { prepareMesa } from '../src/campaign-terrain.js'
import { catalogue } from '../src/modes/campaign/catalogue.js'
import { buildArchitecture, levelEncounter, simulationLayout } from '../src/modes/campaign/level.js'
import { createSimulation } from '../src/modes/campaign/sim.js'
import { heronPose } from '../src/modes/campaign/creatures/heron.js'
import { snapperPose } from '../src/modes/campaign/creatures/snapper.js'

const level = Number(process.argv[2])
if (!catalogue.has(level) || process.argv.length !== 3) {
	console.error('Usage: bun run timeline <level>')
	process.exit(1)
}

const mesa = prepareMesa({ dispose() {} })
const architecture = buildArchitecture(level)
const encounter = levelEncounter(level, architecture)
const { obstacles, onFloor } = architecture
	? { obstacles: architecture.stonework, onFloor: architecture.onFloor }
	: mesa.ground()
const sim = createSimulation(
	simulationLayout(encounter, architecture),
	obstacles,
	onFloor,
	mesa.navigation,
)
const idle = { move: { x: 0, z: 0 }, yaw: sim.player.yaw, pitch: sim.player.pitch }
console.log(`Level ${level}: ${encounter.title} (idle, game seconds)`)
const print = (who, action) => console.log(`${sim.t.toFixed(3)}  ${who} ${action}`)
const actions = { windup: 'winds up', spit: 'throws', leap: 'leaps' }
let next = 0
function printFacts() {
	for (; next < sim.facts.length; next++) {
		const { kind, jar, creature, act } = sim.facts[next]
		if (kind === 'gaban' && act === 'lob') continue // The same release emits spit.
		const action = kind === 'gaban' || kind === 'king' ? act : actions[kind]
		if (action) print(jar == null ? (creature ?? kind) : `${sim.jars[jar].id} #${jar + 1}`, action)
	}
}

// The warning is a fact, but the first moving frame of a charge or strike isn't.
// Read the contact poses rather than copying the creatures' windup durations.
const launched = new Map()
function attacks(actors, name, pose, channel, action) {
	for (const [i, actor] of (actors ?? []).entries()) {
		if (actor.attackAt === null || actor.downAt !== null) continue
		const who = `${name} #${i + 1}`
		if (actor.attackAt === sim.t) print(who, 'winds up')
		if (launched.get(actor) !== actor.attackAt && pose(actor, sim.t)[channel] > 0) {
			print(who, action)
			launched.set(actor, actor.attackAt)
		}
	}
}

printFacts() // Some pots are already winding up at spawn.
for (let tick = 0; tick < 10 * 120 && !sim.over; tick++) {
	sim.step(1 / 120, idle)
	printFacts()
	attacks(sim.herons, 'heron', heronPose, 'lunge', 'strikes')
	attacks(sim.snappers, 'snapper', snapperPose, 'chomp', 'charges')
}
print('player', sim.over ?? 'still standing')
