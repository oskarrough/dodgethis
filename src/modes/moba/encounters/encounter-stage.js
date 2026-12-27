import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { tune } from '../tune.js'

// What every encounter's drawing stands on: one root in the scene, the materials and geometry it
// owns until it is disposed, and the flat rimmed rings on the floor. Tuning is read as it draws.
export function createEncounterStage(scene, id) {
	const look = () => tune.encounters[id].view
	const owned = []
	const root = new THREE.Group()
	scene.add(root)
	const own = (thing) => (owned.push(thing), thing)
	return {
		root,
		own,
		material: (role) => own(makeStyleMaterial(role, { flat: true, side: THREE.DoubleSide })),
		mesh(geometry, material, parent = root) {
			const mesh = new THREE.Mesh(own(geometry), material)
			parent.add(mesh)
			return mesh
		},
		flat(mesh) {
			mesh.rotation.x = -Math.PI / 2
			return mesh
		},
		// A ring as wide as the tuned rim, inward from `outer`. The caller owns it.
		band: (outer, start, length) =>
			new THREE.RingGeometry(outer - look().rim, outer, look().segments, 1, start, length),
		floorY: () => tune.map.printLayers.seams + look().lift,
		fight: (sim) => sim.dungeon?.encounters?.find((e) => e.id === id),
		dispose() {
			scene.remove(root)
			for (const thing of owned) thing.dispose()
		},
	}
}
