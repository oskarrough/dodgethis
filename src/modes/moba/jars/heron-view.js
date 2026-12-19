import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { glowMaterial } from '../effects.js'
import { heronFigure } from './heron-figure.js'
import { flockSize, heronPose, rift } from './heron.js'

// A narrow amber slit, distinct from the round, traversable campaign gate.
export function createFlock(root, own, shots) {
	const seam = new THREE.Group()
	seam.position.set(rift.x, 1.65, rift.z - 0.18)
	root.add(seam)
	function layer(geometry, color, opacity) {
		const mesh = new THREE.Mesh(own(geometry), own(glowMaterial(color, opacity)))
		mesh.material.side = THREE.DoubleSide
		mesh.layers.set(FORWARD_LAYER)
		seam.add(mesh)
		return mesh
	}
	layer(new THREE.CircleGeometry(1, 40), '#321832', 0.88)
	layer(new THREE.RingGeometry(0.94, 1.03, 40), '#ffad37', 1).renderOrder = 2
	layer(new THREE.RingGeometry(0.99, 1.01, 40), '#fff4bd', 1).renderOrder = 3
	const flock = Array.from({ length: flockSize }, (_, i) => {
		const figure = heronFigure(i)
		root.add(figure.root)
		const highlight = shots?.highlight(figure.root, 'heron')
		return { figure, highlight }
	})
	return {
		draw({ herons, t }) {
			let open = 0
			for (const bird of herons ?? []) {
				if (t < bird.openAt || t >= bird.enterAt + 0.8) continue
				open =
					THREE.MathUtils.smoothstep(t - bird.openAt, 0, 1.05) *
					(1 - THREE.MathUtils.smoothstep(t - bird.enterAt, 0.12, 0.8))
			}
			seam.visible = open > 0
			seam.scale.set(0.92 * open, 1.65 * Math.sqrt(open), 1)
			flock.forEach(({ figure, highlight }, i) => {
				const bird = herons?.[i]
				figure.root.visible = !!bird && t >= bird.enterAt
				if (!figure.root.visible) return
				figure.root.position.copy(bird)
				figure.root.rotation.y = bird.yaw
				const pose = heronPose(bird, t)
				figure.draw(pose, t)
				highlight?.(pose)
			})
		},
		dispose() {
			for (const { figure } of flock) figure.dispose()
			seam.removeFromParent()
		},
	}
}
