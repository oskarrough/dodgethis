import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'

// The figure owns every geometry passed to `part`, and one material for each role and flatness.
export function figureParts() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat = false) =>
		(materials[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const part = (geometry, role, parent, x = 0, y = 0, z = 0, flat = false) => {
		const mesh = new THREE.Mesh(own(geometry), material(role, flat))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	const dispose = () => {
		for (const thing of owned) thing.dispose()
	}
	return { own, material, part, dispose }
}
