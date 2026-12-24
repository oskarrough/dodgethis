import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { room } from './workshop.js'

// Round puffs from the chimney on the roof, as long as the fire is awake. Each swells, drifts off
// over the woods and shrinks to nothing.
const count = 9
const life = 6
const top = [1.9, room.ceiling + 1.45, -1.1]

export function chimneySmoke(root) {
	const shape = new THREE.IcosahedronGeometry(0.42, 2)
	const paper = makeStyleMaterial('cream')
	const puffs = Array.from({ length: count }, (_, i) => {
		const mesh = new THREE.Mesh(shape, paper)
		mesh.visible = false
		root.add(mesh)
		return {
			mesh,
			t: life,
			side: Math.sin(i * 12.9),
			size: 0.8 + 0.4 * Math.abs(Math.sin(i * 7.3)),
		}
	})
	let next = 0
	let wait = 0
	return {
		draw(dt, heat) {
			wait -= dt
			if (heat > 0.12 && wait <= 0) {
				puffs[next].t = 0
				next = (next + 1) % count
				wait = 0.75 + 0.3 * Math.abs(Math.sin(next * 5.1)) + 0.6 * (1 - heat)
			}
			for (const puff of puffs) {
				const { mesh, side, size } = puff
				puff.t += dt
				const k = puff.t / life
				mesh.visible = k < 1
				if (!mesh.visible) continue
				// Straight up out of the pot, then the wind has it.
				mesh.position.set(
					top[0] + side * 0.7 * k - 2.6 * k * k,
					top[1] + 6.5 * k - 1.6 * k * k,
					top[2] - 1.2 * k * k,
				)
				const s = size * (0.45 + 1.1 * Math.min(1, k * 2.2)) * (1 - k ** 3)
				mesh.scale.set(s, s * 0.82, s)
			}
		},
		dispose() {
			shape.dispose()
			paper.dispose()
		},
	}
}
