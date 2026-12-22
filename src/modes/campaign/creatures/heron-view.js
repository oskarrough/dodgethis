import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { glowMaterial } from '../../../core/marks.js'
import { affronted } from './blow.js'
import { heronFigure } from './heron-figure.js'
import { heronPose, rift } from './heron.js'

// A narrow amber slit, distinct from the round, traversable campaign gate.
// It stands on ground at 0, 3.3 metres high when fully open.
export function riftSeam(own) {
	const seam = new THREE.Group()
	seam.visible = false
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
	return {
		root: seam,
		place(x, z) {
			seam.position.set(x, 1.65, z)
		},
		open(k) {
			seam.visible = k > 0
			seam.scale.set(0.92 * k, 1.65 * Math.sqrt(k), 1)
		},
	}
}

export function createFlock(root, own, shots) {
	const seam = riftSeam(own)
	seam.place(rift.x, rift.z - 0.18)
	root.add(seam.root)
	const flock = []
	return {
		draw({ herons, t }) {
			while (flock.length < (herons?.length ?? 0)) {
				const figure = heronFigure(flock.length)
				root.add(figure.root)
				flock.push({ figure, highlight: shots?.highlight(figure.root, 'heron') })
			}
			let open = 0
			for (const bird of herons ?? []) {
				if (t < bird.openAt || t >= bird.enterAt + 0.8) continue
				open =
					THREE.MathUtils.smoothstep(t - bird.openAt, 0, 1.05) *
					(1 - THREE.MathUtils.smoothstep(t - bird.enterAt, 0.12, 0.8))
			}
			seam.open(open)
			flock.forEach(({ figure, highlight }, i) => {
				const bird = herons?.[i]
				figure.root.visible = !!bird && t >= bird.enterAt
				if (!figure.root.visible) return
				figure.root.position.copy(bird)
				figure.root.rotation.y = bird.yaw
				const pose = heronPose(bird, t)
				figure.draw(affronted(pose, bird, t), t, bird.hurt)
				highlight?.(pose)
			})
		},
		dispose() {
			for (const { figure } of flock) figure.dispose()
			seam.root.removeFromParent()
		},
	}
}
