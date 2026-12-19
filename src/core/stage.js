import * as THREE from 'three'
import { createRenderer } from './render.js'
import { FORWARD_LAYER } from './stylepass.js'
import { tune } from './tune.js'

// The 3D WebGL stage: renderer, ground pointer raycast, and collider overlay.
// Loaded on demand by core/browser.js so 2D routes (Home) never pull Three.js or build a WebGL context.
export function createStage() {
	const view = createRenderer()
	// The pointer's ground point, through the unshaken aim camera.
	const raycaster = new THREE.Raycaster()
	const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
	const hit = new THREE.Vector3()
	function pointerGround(ndc) {
		raycaster.setFromCamera(ndc, view.aimCamera)
		return raycaster.ray.intersectPlane(ground, hit)
	}
	const debugGeom = new THREE.BufferGeometry()
	const debugLines = new THREE.LineSegments(
		debugGeom,
		new THREE.LineBasicMaterial({ vertexColors: true }),
	)
	debugLines.layers.set(FORWARD_LAYER)
	debugLines.visible = tune.debug.showColliders
	view.scene.add(debugLines)
	function drawColliders(world) {
		if (!debugLines.visible || !world) return
		const { vertices, colors } = world.debugRender()
		// Reuse same-sized GPU buffers; replacing attributes leaks old buffers until geometry disposal.
		const pos = debugGeom.getAttribute('position')
		if (pos && pos.array.length === vertices.length) {
			pos.array.set(vertices)
			pos.needsUpdate = true
			const col = debugGeom.getAttribute('color')
			col.array.set(colors)
			col.needsUpdate = true
		} else {
			debugGeom.dispose()
			debugGeom.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
			debugGeom.setAttribute('color', new THREE.BufferAttribute(colors, 4))
		}
	}
	return {
		view,
		pointerGround,
		drawColliders,
		setShowColliders(show) {
			debugLines.visible = show
		},
		dispose() {
			debugGeom.dispose()
			debugLines.material.dispose()
			view.dispose()
		},
	}
}
