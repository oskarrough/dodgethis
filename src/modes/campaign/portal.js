import * as THREE from 'three'
import { fontFamily, watchFont } from '../../core/fonts.js'
import { createPortal } from '../../core/portal.js'
import { FORWARD_LAYER } from '../../core/stylepass.js'
import { portalExit } from './level.js'
import T from './tune.js'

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
	// Give the lens the depth of the lettering, not the sky behind it or the whole canvas.
	const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, alphaTest: 1 / 255 }))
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

// Home is a 2D splash screen rather than a 3D court; frame its impact art inside the tower's exit tear.
function createHomeDestination(r) {
	const scene = new THREE.Scene()
	scene.background = new THREE.Color('#12222c')
	const map = new THREE.TextureLoader().load('/splash/impact.webp')
	map.colorSpace = THREE.SRGBColorSpace
	const geometry = new THREE.PlaneGeometry(6.4, 3.6)
	const material = new THREE.MeshBasicMaterial({ map })
	// Centre the Ball and jar, leaving Home's menu space outside the tear.
	const card = new THREE.Mesh(geometry, material)
	card.position.set(-0.8, r, -0.6)
	scene.add(card)
	return {
		scene,
		exit: new THREE.Vector3(0, r, 0),
		normal: new THREE.Vector3(0, 0, 1),
		dispose() {
			geometry.dispose()
			material.dispose()
			map.dispose()
			scene.clear()
		},
	}
}

export function createLevelPortal(app, { at, yaw, nextLevel, seconds, near, far = null, glow }) {
	const home = far ? null : createHomeDestination(radius)
	const destination = far ? portalExit(far, radius) : home
	const farPalette = far ? { ...far.palette, glow } : null

	function drawCourt(target, farCamera) {
		const shareTerrain = !!near.terrain && near.terrain === far.terrain
		const prevNearVisible = near.group.visible
		const prevNearTerrainVisible = near.terrain?.group.visible
		const prevFarVisible = far.group.visible
		const prevFarTerrainVisible = far.terrain?.group.visible
		near.group.visible = false
		if (!shareTerrain && near.terrain) near.terrain.group.visible = false
		far.group.visible = true
		if (far.terrain) far.terrain.group.visible = true
		far.view.skyAt(farCamera.position)
		try {
			app.renderStyled(target, farCamera, { palette: farPalette })
		} finally {
			near.group.visible = prevNearVisible
			if (!shareTerrain && near.terrain) near.terrain.group.visible = prevNearTerrainVisible
			far.group.visible = prevFarVisible
			if (far.terrain) far.terrain.group.visible = prevFarTerrainVisible
		}
	}

	const portal = createPortal(app.renderer, {
		...(far ? { draw: drawCourt, samples: 0 } : { scene: home.scene }),
		layer: FORWARD_LAYER,
		radius,
		openTime,
	})
	const centre = new THREE.Vector3(at.x, at.y + radius, at.z)
	const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
	const exitNormal = destination.normal.clone()
	portal.place(centre, normal)
	portal.exit(destination.exit, exitNormal)
	const label = inscription(nextLevel, seconds)
	portal.object.add(label)
	app.scene.add(portal.object)
	portal.open()

	// Start on the approach line: even the first update can include a dash.
	const previous = centre.clone().addScaledVector(normal, 2.5)
	previous.y = at.y + T.eye
	const eye = new THREE.Vector3()
	const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, centre)
	const farForward = new THREE.Vector3()
	const tmpFoot = new THREE.Vector3()
	const tmpOrigin = new THREE.Vector3()
	const tmpVel = new THREE.Vector3()
	const tmpDash = new THREE.Vector3()
	let front = true
	let entered = false

	function crossingPose(camera, player) {
		if (!far) return { home: true }
		camera.updateMatrixWorld()
		const farCamera = portal.view(camera)
		farCamera.getWorldDirection(farForward)
		const foot = portal.toFar(tmpFoot.set(player.x, player.y, player.z))
		const origin = portal.toFar(tmpOrigin.set(0, 0, 0))
		const vel = portal.toFar(tmpVel.set(player.vx, 0, player.vz)).sub(origin)
		const dash = portal.toFar(tmpDash.set(player.dashX, 0, player.dashZ)).sub(origin)
		return {
			foot,
			yaw: Math.atan2(-farForward.x, -farForward.z),
			pitch: Math.asin(THREE.MathUtils.clamp(farForward.y, -1, 1)),
			vx: vel.x,
			vy: player.vy,
			vz: vel.z,
			grounded: player.grounded,
			jumping: player.jumping,
			dash: player.dash,
			dashCooldown: player.dashCooldown,
			dashX: dash.x,
			dashZ: dash.z,
		}
	}

	return {
		reset(player) {
			// A fall returns the player to the starting mark without walking through the gate.
			previous.set(player.x, player.y + T.eye, player.z)
		},
		update(dt, camera, player, bob = 0) {
			if (entered) return null
			eye.set(player.x, player.y + T.eye + bob, player.z)
			portal.object.position.copy(centre)
			portal.object.updateMatrixWorld(true)
			const distance = plane.distanceToPoint(eye)
			// Finish the rip on contact, before testing the swept segment against the oval.
			if (portal.phase === 'opening' && (front ? distance : -distance) <= camera.near)
				portal.update(openTime, camera, { far: false })
			// Test crossing before flipping sides so the exit transform matches the approached side.
			if (portal.crossed(previous, eye)) {
				entered = true
				previous.copy(eye)
				return crossingPose(camera, player)
			}
			previous.copy(eye)
			// Walking round the edge must still give a way forward from the other side.
			const approaching = distance > 0
			if (front !== approaching) {
				front = approaching
				exitNormal.copy(destination.normal).multiplyScalar(front ? 1 : -1)
				portal.exit(destination.exit, exitNormal)
			}
			portal.update(dt, camera)
			label.material.opacity = portal.openness
			// Keep the sheet beyond the camera's near clip for the last few centimetres.
			// The crossing plane itself never moves.
			if (portal.covers(camera, camera.near * 2))
				portal.object.position.addScaledVector(normal, front ? -camera.near : camera.near)
			return null
		},
		dispose() {
			label.removeFromParent() // Sprite geometry is shared by Three.
			label.material.dispose()
			portal.dispose()
			home?.dispose()
		},
	}
}
