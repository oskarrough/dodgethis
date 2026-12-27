import * as THREE from 'three'
import { STEP } from '../../../../core/app.js'
import { tune } from '../../tune.js'
import { createEncounterStage } from '../encounter-stage.js'

// Gnomon's shadow as an ink hand on the floor, lengthening from its foot while it is warned, and
// round its foot a dial of twelve marks that fill toward the next turning back, blue as it nears.
// Azogue's shorter shadow shows in the hand itself.
const HOURS = 12
export function view(scene) {
	const g = () => tune.encounters.gnomon
	const v = () => g().view
	const stage = createEncounterStage(scene, 'gnomon')
	const { root } = stage
	const pivot = new THREE.Group()
	root.add(pivot)
	const hand = stage.flat(stage.mesh(new THREE.PlaneGeometry(1, 1), stage.material('ink'), pivot))
	const dial = new THREE.Group()
	root.add(dial)
	const stone = stage.material('scenery')
	const ink = stage.material('ink'),
		blue = stage.material('teamA')
	const span = (Math.PI * 2) / HOURS
	const marks = Array.from({ length: HOURS }, (_, i) => {
		const geometry = new THREE.RingGeometry(
			v().dial - v().rim * 2,
			v().dial,
			Math.max(2, Math.round(v().segments / HOURS)),
			1,
			Math.PI / 2 - (i + 1) * span + span * 0.1,
			span * 0.8,
		)
		return stage.flat(stage.mesh(geometry, ink, dial))
	})
	return {
		update(sim) {
			const fight = stage.fight(sim)
			root.visible = !!fight && !fight.dormant
			if (!root.visible) return
			const { state, unit } = fight
			const cleared = fight.killed || unit.dead
			const s = state.shadow
			pivot.visible = !!s && !cleared
			if (s) {
				const warning = s.lands - s.warned || 1
				const grown = s.landed ? 1 : Math.min(1, (sim.tick - s.warned) / warning)
				const long = Math.max(0.01, s.length * grown)
				pivot.position.set(s.x, stage.floorY(), s.z)
				pivot.rotation.y = Math.atan2(s.dir.x, s.dir.z)
				hand.scale.set(s.width, long, 1)
				hand.position.set(0, 0, long / 2)
			}
			dial.position.set(unit.body.position.x, stage.floorY(), unit.body.position.z)
			const left = state.nextRewind == null ? null : (state.nextRewind - sim.tick) * STEP
			const filled = left == null ? 0 : Math.round(HOURS * (1 - left / g().rewind.every))
			const near = left != null && left <= g().rewind.warning
			marks.forEach((m, i) => {
				m.visible = cleared ? i % 3 !== 0 : i < filled
				m.material = cleared ? stone : near ? blue : ink
			})
		},
		dispose() {
			stage.dispose()
		},
	}
}
