import { tune } from '../../tune.js'
import { createEncounterStage } from '../encounter-stage.js'

// A red ring where the toll will land while it is warned, and round Carillon the bell's rim, ink
// while the bronze is shut and blue while it lies cracked.
export function view(scene) {
	const g = () => tune.encounters.carillon
	const v = () => g().view
	const stage = createEncounterStage(scene, 'carillon')
	const { root } = stage
	const ring = (r, mat) => stage.flat(stage.mesh(stage.band(r), mat))
	const toll = ring(g().toll.radius, stage.material('teamB'))
	const shut = ring(v().bell, stage.material('ink'))
	const cracked = ring(v().bell, stage.material('teamA'))
	return {
		update(sim) {
			const fight = stage.fight(sim)
			root.visible = !!fight && !fight.killed && !fight.unit.dead
			if (!root.visible) return
			const { state, unit } = fight
			toll.visible = !!state.toll
			if (state.toll) toll.position.set(state.toll.x, stage.floorY(), state.toll.z)
			const open = sim.tick < state.openUntil
			shut.visible = !open
			cracked.visible = open
			for (const m of [shut, cracked])
				m.position.set(unit.body.position.x, stage.floorY(), unit.body.position.z)
		},
		dispose() {
			stage.dispose()
		},
	}
}
