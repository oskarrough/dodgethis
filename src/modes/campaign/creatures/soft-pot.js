import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { potSize } from '../courts/cracked-kiln.js'

// The unfired pot in the bricked-up kiln: plain, faceless and separate from the stonework. Its front
// is local +z, turned to the doorway by `spot.yaw`. The belly is a true sphere of `potSize.belly`, the
// one a ball meets in the simulation, so a `pot` fact's contact point lies on this surface.
export function softPot(scene, spot, signal) {
	const root = new THREE.Group()
	root.name = spot.id
	root.position.set(spot.x, spot.y, spot.z)
	root.rotation.y = spot.yaw
	const owned = []
	const part = (geometry, role, flat = false) => {
		const material = makeStyleMaterial(role, { flat })
		owned.push(geometry, material)
		const mesh = new THREE.Mesh(geometry, material)
		root.add(mesh)
		return mesh
	}
	const { belly, top } = potSize
	const at = (r, y) => new THREE.Vector2(r, y)
	const onBelly = (a) => at(belly.r * Math.cos(a), belly.y + belly.r * Math.sin(a))
	const low = -1.02 // radians: where the belly meets its foot
	const high = 1.08 // and its neck
	const foot = onBelly(low)
	const profile = [at(0.01, 0), at(foot.x, 0), at(foot.x, foot.y)]
	for (let i = 1; i <= 24; i++) profile.push(onBelly(low + ((high - low) * i) / 24))
	profile.push(at(0.24, 1.12), at(0.25, 1.16), at(0.285, 1.18), at(0.285, top), at(0.22, top))
	// The seam goes round the back.
	const body = part(new THREE.LatheGeometry(profile, 48, Math.PI), 'sand')
	body.name = 'soft-pot-body'
	part(
		new THREE.CircleGeometry(0.225, 32).rotateX(-Math.PI / 2).translate(0, top - 0.01, 0),
		'hole',
		true,
	)
	scene.add(root)
	signal.addEventListener(
		'abort',
		() => {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
		{ once: true },
	)
	return { root, body }
}
