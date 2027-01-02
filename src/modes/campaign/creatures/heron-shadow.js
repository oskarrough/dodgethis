import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { heronFigure } from './heron-figure.js'

// The whole Heron laid down along the paving by a low sun: the same figure in the same pose, pressed flat
// down the light. One `min` blend keeps a wing over a leg from printing twice.
const UP = 0.032 // metres above the paving, clear of its print

export function longShadow(parent, [x, y, z], index) {
	const ink = new THREE.MeshBasicMaterial({
		color: '#8a5552',
		side: THREE.DoubleSide,
		transparent: true,
		depthWrite: false,
		blending: THREE.CustomBlending,
		blendEquation: THREE.MinEquation,
		polygonOffset: true,
		polygonOffsetFactor: -2,
		polygonOffsetUnits: -4,
	})
	const figure = heronFigure(index)
	figure.root.traverse((part) => {
		if (!part.isMesh) return
		part.material = ink
		part.frustumCulled = false
		part.layers.set(FORWARD_LAYER)
		if (part.isInstancedMesh) part.instanceColor = null
	})
	const root = new THREE.Group()
	root.matrixAutoUpdate = false
	root.matrix.set(1, -x / y, 0, 0, 0, 0, 0, UP, 0, -z / y, 1, 0, 0, 0, 0, 1)
	root.add(figure.root)
	parent.add(root)
	return {
		root,
		draw(bird, pose, t) {
			figure.root.position.copy(bird.position)
			figure.root.rotation.copy(bird.rotation)
			figure.draw(pose, t)
		},
		dispose() {
			figure.dispose()
			ink.dispose()
			root.removeFromParent()
		},
	}
}
