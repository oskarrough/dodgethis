import * as THREE from 'three'
import { STEP } from '../../../../core/app.js'
import { tune } from '../../tune.js'
import { createEncounterStage } from '../encounter-stage.js'

// An ink tether between the twins while Kinship holds, and a red ring round the fallen twin that
// closes as the wheel spins it back.
export function view(scene) {
	const v = () => tune.encounters['tinaja-botijo'].view
	const stage = createEncounterStage(scene, 'tinaja-botijo')
	const { root } = stage
	const ink = stage.material('ink')
	const clay = stage.material('teamB')
	const tetherGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
	const tether = stage.mesh(tetherGeometry, ink)
	let arc = null
	let shown = -1
	const ring = stage.flat(new THREE.Mesh(new THREE.BufferGeometry(), clay))
	root.add(ring)
	return {
		update(sim, blend) {
			const fight = stage.fight(sim)
			if (!fight) return
			const [a, b] = fight.units.map((u) => u.body?.position)
			tether.visible = fight.state.kin && !!a && !!b
			if (tether.visible) {
				const length = Math.hypot(b.x - a.x, b.z - a.z)
				tether.position.set((a.x + b.x) / 2, stage.floorY(), (a.z + b.z) / 2)
				tether.scale.set(v().tether, 1, length)
				tether.rotation.y = Math.atan2(b.x - a.x, b.z - a.z)
			}
			const fallen = fight.units.find((u) => u.id === fight.state.revives)
			ring.visible = !!fallen
			if (!fallen) return
			const total = tune.encounters['tinaja-botijo'].revive / STEP
			const share = Math.max(0, Math.min(1, (fight.state.reviveTick - sim.tick - blend) / total))
			const quantised = Math.round(share * 50) / 50
			if (quantised !== shown) {
				shown = quantised
				arc?.dispose()
				arc = stage.band(v().ring, Math.PI / 2, Math.max(0.001, quantised) * Math.PI * 2)
				ring.geometry = arc
			}
			ring.position.set(fallen.spawn.x, stage.floorY(), fallen.spawn.z)
		},
		dispose() {
			arc?.dispose()
			stage.dispose()
		},
	}
}
