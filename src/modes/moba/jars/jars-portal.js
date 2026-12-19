import * as THREE from 'three'
import { fontFamily, watchFont } from '../../../core/fonts.js'
import { createPortal } from '../../../core/portal.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { createJarDestination } from './jars-portal-far.js'
import T from './jars-tune.js'

const radius = 1.3
const openTime = 0.85

function inscription(nextLevel, seconds) {
	const canvas = document.createElement('canvas')
	canvas.width = 1024
	canvas.height = 176
	const ctx = canvas.getContext('2d')
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	const destination = nextLevel === null ? 'Home' : `Level ${nextLevel}`
	const text = `${seconds.toFixed(1)} s  →  ${destination}`
	function print() {
		ctx.clearRect(0, 0, canvas.width, canvas.height)
		ctx.font = `112px ${fontFamily('action')}`
		ctx.textAlign = 'center'
		ctx.textBaseline = 'middle'
		ctx.lineJoin = 'round'
		ctx.lineWidth = 12
		ctx.strokeStyle = '#16233a'
		ctx.fillStyle = '#fbf0d9'
		ctx.strokeText(text, 512, 88, 990)
		ctx.fillText(text, 512, 88, 990)
		map.needsUpdate = true
	}
	print()
	const stop = watchFont('action', print)
	const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }))
	label.layers.set(FORWARD_LAYER)
	label.scale.set(2.56, 0.44, 1)
	label.position.y = radius + 0.3
	label.renderOrder = 52
	label.material.addEventListener('dispose', () => {
		stop()
		map.dispose()
	})
	return label
}

export function createJarPortal(app, { at, yaw, nextLevel, seconds }) {
	const far = createJarDestination(nextLevel, radius)
	const portal = createPortal(app.renderer, {
		scene: far.scene,
		layer: FORWARD_LAYER,
		radius,
		openTime,
	})
	const centre = new THREE.Vector3(at.x, at.y + radius, at.z)
	const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
	portal.place(centre, normal)
	portal.exit(far.exit, far.normal)
	const label = inscription(nextLevel, seconds)
	portal.object.add(label)
	app.scene.add(portal.object)
	portal.open()

	// Start on the approach line: even the first update can include a dash.
	const previous = centre.clone().addScaledVector(normal, 2.5)
	previous.y = at.y + T.eye
	const eye = new THREE.Vector3()
	const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, centre)
	let front = true
	let entered = false
	return {
		reset(player) {
			// A fall returns Kappa to her mark without walking through the gate.
			previous.set(player.x, player.y + T.eye, player.z)
		},
		update(dt, camera, player) {
			if (entered) return false
			eye.set(player.x, player.y + T.eye, player.z)
			portal.object.position.copy(centre)
			const distance = plane.distanceToPoint(eye)
			// Walking round the edge must still give a way forward from the other side.
			const approaching = distance > 0
			if (front !== approaching) {
				front = approaching
				portal.exit(far.exit, far.normal.clone().multiplyScalar(front ? 1 : -1))
			}
			// Finish the rip on contact, before testing the swept segment against the oval.
			const early = portal.phase === 'opening' && distance <= camera.near
			portal.update(early ? openTime : dt, camera)
			label.material.opacity = portal.openness
			entered = portal.crossed(previous, eye)
			previous.copy(eye)
			if (entered) return true
			// Keep the sheet beyond the camera's near clip for the last few centimetres.
			// The crossing plane itself never moves.
			if (portal.covers(camera, camera.near * 2))
				portal.object.position.addScaledVector(normal, front ? -camera.near : camera.near)
			return false
		},
		dispose() {
			label.removeFromParent() // Sprite geometry is shared by Three.
			label.material.dispose()
			portal.dispose()
			far.dispose()
		},
	}
}
