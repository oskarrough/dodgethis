import * as THREE from 'three'
import { glows } from '../../../core/stylepass.js'
import { dark } from './night.js'
import { KIND } from './workshop-light.js'
import { dice, workbench } from './workshop-parts.js'
import { potter } from './workshop-pots.js'
import { drops, toRoom } from './workshop.js'

// Pots set out to dry wherever the way from Level 8 turns, as far as the potter's door. The one up
// on the kerb has a coal from the kiln in it, which you only notice after dark.
const { outdoors, coal } = KIND

export function layTrail(root, light) {
	const bench = workbench()
	// Everything out here stands in the open, so it is painted by the sun and not by the window.
	const outside = {
		...bench,
		turned: (profile, tint, at, sides) => bench.turned(profile, tint, at, sides, outdoors),
	}
	const { jar, nest } = potter(outside, dice(88))
	const ember = new THREE.SphereGeometry(0.075, 12, 8)
	const warmth = new THREE.Color('#ff9a3c')
	const halo = new THREE.MeshBasicMaterial({ color: 0, depthWrite: false })
	const coals = []
	for (const { lamp, jar: tall, bowls } of drops) {
		const at = toRoom(lamp)
		jar([at.x, at.y, at.z], lamp.r, lamp.h, '#c98f6c')
		bench.put(ember.clone(), '#4a2a2c', coal, [at.x, at.y + lamp.h - 0.045, at.z])
		coals.push([at.x, at.y + lamp.h - 0.045, at.z])
		const a = toRoom(tall)
		jar([a.x, a.y, a.z], tall.r, tall.h, '#b8694a')
		const b = toRoom(bowls)
		nest([b.x, b.y, b.z], bowls.r, 3, '#e6d3bd')
	}
	const pots = light.add(root, bench.finish())
	// The bloom wants a mesh to follow. This one is the coals again, and goes out by day.
	const lit = coals.map((at) => {
		const mesh = new THREE.Mesh(ember, halo)
		mesh.position.set(...at)
		mesh.scale.setScalar(0.9)
		glows(mesh, '#ff9a3c', { material: halo })
		root.add(mesh)
		return mesh
	})
	return {
		draw(t) {
			halo.color.copy(warmth).multiplyScalar(dark.value * (0.9 + 0.1 * Math.sin(t * 5.1)))
			for (const mesh of lit) mesh.visible = dark.value > 0.02
		},
		show(on) {
			pots.visible = on
			for (const mesh of lit) mesh.visible = on && dark.value > 0.02
		},
		dispose() {
			for (const mesh of lit) mesh.clear()
			ember.dispose()
			halo.dispose()
		},
	}
}
