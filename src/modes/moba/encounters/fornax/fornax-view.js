import * as THREE from 'three'
import { tune } from '../../tune.js'
import { createEncounterStage } from '../encounter-stage.js'

// The shade as a blue pool with an ink rim, walking the hall while Fornax is pulled, and round
// each hero's feet a red ring that closes as their Heat builds toward baked.
export function view(scene) {
	const g = () => tune.encounters.fornax
	const v = () => g().view
	const stage = createEncounterStage(scene, 'fornax')
	const ink = stage.material('ink')
	const cool = stage.material('teamA')
	const clay = stage.material('teamB')
	const flat = (geometry, mat, lift = 0) => {
		const m = stage.flat(stage.mesh(geometry, mat))
		m.position.y = stage.floorY() + lift
		return m
	}
	const r = () => g().shade.radius
	const pool = flat(new THREE.CircleGeometry(r() - v().rim, v().segments), cool)
	const rim = flat(stage.band(r()), ink, v().lift)
	const rings = new Map()
	// A ring's geometry is its own to replace and dispose, so the stage never holds it.
	function ringFor(id, share) {
		let ring = rings.get(id)
		if (ring?.shown === share) return ring.mesh
		const geometry = stage.band(v().ring, Math.PI / 2, share * Math.PI * 2)
		if (ring) {
			ring.mesh.geometry.dispose()
			ring.mesh.geometry = geometry
		} else {
			const mesh = stage.flat(new THREE.Mesh(geometry, clay))
			mesh.position.y = stage.floorY() + v().lift
			stage.root.add(mesh)
			rings.set(id, (ring = { mesh }))
		}
		ring.shown = share
		return ring.mesh
	}
	return {
		update(sim) {
			const fight = stage.fight(sim)
			const on = !!fight && !fight.killed && fight.state.phase === 'engaged'
			pool.visible = rim.visible = on
			for (const ring of rings.values()) ring.mesh.visible = false
			if (!on) return
			const { x, z } = fight.state.shade
			pool.position.x = rim.position.x = x
			pool.position.z = rim.position.z = z
			for (const h of sim.heroes) {
				const stacks = fight.heat[h.id] ?? 0
				if (h.dead || !stacks) continue
				const mesh = ringFor(h.id, Math.min(1, stacks / g().heat.bake))
				mesh.visible = true
				mesh.position.x = h.body.position.x
				mesh.position.z = h.body.position.z
			}
		},
		dispose() {
			for (const ring of rings.values()) ring.mesh.geometry.dispose()
			stage.dispose()
		},
	}
}
