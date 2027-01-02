import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { glowMaterial } from '../../../core/marks.js'
import { hex } from '../../../core/style.js'
import { affronted } from './blow.js'
import { heronFigure } from './heron-figure.js'
import { weighed } from './heron-weight.js'
import { heronPose, rift } from './heron.js'
import { facing } from './weight.js'
import { longShadow } from './heron-shadow.js'
import { sulking } from './heron-sulk-pose.js'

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

export function createFlock(root, own, shots, light) {
	const seam = riftSeam(own)
	seam.place(rift.x, rift.z - 0.18)
	root.add(seam.root)
	const flock = []
	return {
		draw({ herons, t }) {
			while (flock.length < (herons?.length ?? 0)) {
				const figure = heronFigure(flock.length)
				root.add(figure.root)
				// His strike (`shadows`), as the shadow of his neck running ahead of him across the paving.
				const path = new THREE.Mesh(
					own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5)),
					own(glowMaterial(hex('ink'), 0.34)),
				)
				path.layers.set(FORWARD_LAYER)
				path.position.set(0, 0.02, 0.3)
				figure.root.add(path)
				flock.push({ figure, path, highlight: shots?.highlight(figure.root, 'heron') })
			}
			let open = 0
			for (const bird of herons ?? []) {
				if (t < bird.openAt || t >= bird.enterAt + 0.8) continue
				open =
					THREE.MathUtils.smoothstep(t - bird.openAt, 0, 1.05) *
					(1 - THREE.MathUtils.smoothstep(t - bird.enterAt, 0.12, 0.8))
			}
			seam.open(open)
			flock.forEach(({ figure, path, highlight }, i) => {
				const bird = herons?.[i]
				figure.root.visible = !!bird && t >= bird.enterAt
				if (flock[i].cast) flock[i].cast.root.visible = figure.root.visible
				if (!figure.root.visible) return
				figure.root.position.copy(bird)
				const pose = heronPose(bird, t)
				figure.root.rotation.y = facing(bird, pose.coil)
				// The warning lies where the bill will fall, whichever way she is still turning.
				path.rotation.y = bird.yaw - figure.root.rotation.y
				path.visible = !!bird.shadow && bird.downAt === null && pose.coil > 0 && pose.stuckAge === 0
				if (path.visible) path.scale.set(0.5, 1, (bird.reach + 3.5) * Math.min(1, pose.coil * 2.5))
				const worn = weighed(affronted(sulking(pose, bird, t), bird, t), bird, t)
				figure.draw(worn, t, bird.hurt)
				if (bird.casts) {
					flock[i].cast ??= longShadow(root, light, i)
					flock[i].cast.draw(figure.root, worn, t)
				}
				highlight?.(pose)
			})
		},
		dispose() {
			for (const { figure, cast } of flock) {
				figure.dispose()
				cast?.dispose()
			}
			seam.root.removeFromParent()
		},
	}
}
