import { prepareMesa } from '../src/campaign-terrain.js'
import { catalogue } from '../src/modes/campaign/catalogue.js'
import { buildArchitecture, levelEncounter, simulationLayout } from '../src/modes/campaign/level.js'
import { createSimulation, walkers } from '../src/modes/campaign/sim.js'
import { heronPose } from '../src/modes/campaign/creatures/heron.js'
import { snapperPose } from '../src/modes/campaign/creatures/snapper.js'
import T from '../src/modes/campaign/tune.js'

// Simple players, moving in their own frame: x to the right, z backwards. None of them dodges or plans.
const moves = {
	idle: { x: 0, z: 0 },
	left: { x: -1, z: 0 },
	right: { x: 1, z: 0 },
	forward: { x: 0, z: -1 },
	back: { x: 0, z: 1 },
	click: { x: 0, z: 0 }, // stands at the spawn, faces whoever is in front and keeps clicking
}
const blows = ['throws', 'strikes', 'charges', 'leaps', 'drop'] // `drop` is the king's
const level = Number(process.argv[2])
const [, , , move = 'idle', ...extra] = process.argv
if (!catalogue.has(level) || extra.length || !(move === 'probe' || Object.hasOwn(moves, move))) {
	console.error(`Usage: bun run timeline <level> [${Object.keys(moves).join('|')}|probe]`)
	process.exit(1)
}

const mesa = prepareMesa({ dispose() {} })
const { title } = levelEncounter(level, buildArchitecture(level))
if (move === 'probe') {
	console.log(`Level ${level}: ${title} (probe, game seconds)`)
	const row = (...cells) => console.log(cells.map((c, i) => c.padEnd([9, 30][i] ?? 0)).join(''))
	row('player', 'first attack', 'end')
	for (const name of Object.keys(moves)) {
		const { first, end, t } = play(name)
		const note = name === 'click' && end === 'won' ? ', without taking a step' : ''
		row(name, first ?? 'none', `${t.toFixed(3)}  ${end}${note}`)
	}
} else {
	console.log(`Level ${level}: ${title} (${move}, game seconds)`)
	const { end, t } = play(move, (line) => console.log(line))
	console.log(`${t.toFixed(3)}  player ${end}`)
}

function play(name, log) {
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
	const input = { move: moves[name], yaw: sim.player.yaw, pitch: sim.player.pitch }
	const look = name === 'click' && lookout(sim)
	let first
	const print = (who, action) => {
		const line = `${sim.t.toFixed(3)}  ${who} ${action}`
		if (who !== 'player' && blows.includes(action)) first ??= line
		log?.(line)
	}
	const actions = {
		windup: 'winds up',
		spit: 'throws',
		leap: 'leaps',
		crack: 'cracks',
		shatter: 'breaks',
	}
	const own = { catch: 'catches', throw: 'throws' }
	let next = 0
	function printFacts() {
		for (; next < sim.facts.length; next++) {
			const { kind, jar, creature, act } = sim.facts[next]
			if (own[kind]) print('player', own[kind])
			if (kind === 'gaban' && act === 'lob') continue // The same release emits spit.
			const action = kind === 'gaban' || kind === 'king' ? act : actions[kind]
			if (action)
				print(jar == null ? (creature ?? kind) : `${sim.jars[jar].id} #${jar + 1}`, action)
		}
	}

	// The warning is a fact, but the first moving frame of a charge or strike isn't.
	// Read the contact poses rather than copying the creatures' windup durations.
	const launched = new Map()
	function attacks(actors, kind, pose, channel, action) {
		for (const [i, actor] of (actors ?? []).entries()) {
			const who = `${kind} #${i + 1}`
			if (actor.downAt === sim.t) print(who, 'falls')
			if (actor.attackAt === null || actor.downAt !== null) continue
			if (actor.attackAt === sim.t) print(who, 'winds up')
			if (launched.get(actor) !== actor.attackAt && pose(actor, sim.t)[channel] > 0) {
				print(who, action)
				launched.set(actor, actor.attackAt)
			}
		}
	}

	printFacts() // Some pots are already winding up at spawn.
	// Beating a level takes longer than opening it.
	const seconds = name === 'click' ? 60 : 10
	for (let tick = 0; tick < seconds * 120 && !sim.over; tick++) {
		if (look) Object.assign(input, look())
		sim.step(1 / 120, input)
		// Time crawls for someone standing still, so this is about one click a real second.
		if (look && tick % 6 === 0) sim.click()
		printFacts()
		attacks(sim.herons, 'heron', heronPose, 'lunge', 'strikes')
		attacks(sim.snappers, 'snapper', snapperPose, 'chomp', 'charges')
	}
	const fell = sim.over === 'lost' && !sim.facts.some((f) => f.kind === 'knock')
	return { first, end: fell ? 'fell' : (sim.over ?? 'still standing'), t: sim.t }
}

// The eye goes to a ball on its way, or else to the nearest enemy in plain sight, and never further
// round than 60 degrees from the opening view.
function lookout(sim) {
	const { player } = sim
	const { yaw, pitch } = player
	let view = { yaw, pitch }
	return () => {
		const eye = { x: player.x, y: player.y + T.eye, z: player.z }
		const nearest = (things) => {
			let best = null
			for (const at of things) {
				const far = Math.hypot(at.x - eye.x, at.z - eye.z)
				const ahead = -Math.sin(yaw) * (at.x - eye.x) - Math.cos(yaw) * (at.z - eye.z)
				if (ahead < far / 2 || far >= (best?.far ?? Infinity) || sim.cameraReach(eye, at) < 1)
					continue
				best = { at, far }
			}
			return best
		}
		const chest = (foe, height) => ({ x: foe.x, y: (foe.y ?? 0) + height, z: foe.z })
		const balls = sim.balls.filter((b) => b.owner === 'jar' && !b.gone && !b.bounced)
		const foes = [
			...sim.jars.filter((j) => j.alive).map((j) => chest(j, 1.2)),
			...Object.values(walkers).flatMap(({ list, height }) =>
				(sim[list] ?? []).filter((f) => f.downAt === null).map((f) => chest(f, height / 2)),
			),
		]
		const seen = (player.held === null && nearest(balls)) || nearest(foes)
		if (seen) {
			const { at, far } = seen
			view = {
				yaw: Math.atan2(eye.x - at.x, eye.z - at.z),
				pitch: Math.atan2(at.y - eye.y, far),
			}
		}
		return view
	}
}
