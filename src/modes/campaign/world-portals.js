import * as THREE from 'three'
import { fontFamily, watchFont } from '../../core/fonts.js'
import { createPortal } from '../../core/portal.js'
import { FORWARD_LAYER } from '../../core/stylepass.js'
import { bayCrossing } from './courts/bay-crossing.js'
import { lamp } from './courts/night.js'
import T from './tune.js'

const PORTAL_RADIUS = T.portalRadius
const PORTAL_COOLDOWN = 0.45

function portalLabel(text) {
	const canvas = document.createElement('canvas')
	canvas.width = 768
	canvas.height = 144
	const ctx = canvas.getContext('2d')
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	function paintLabel() {
		ctx.clearRect(0, 0, canvas.width, canvas.height)
		ctx.font = `92px ${fontFamily('action')}`
		ctx.textAlign = 'center'
		ctx.textBaseline = 'middle'
		ctx.lineJoin = 'round'
		ctx.lineWidth = 10
		ctx.strokeStyle = '#16233a'
		ctx.fillStyle = '#fbf0d9'
		ctx.strokeText(text, 384, 72, 740)
		ctx.fillText(text, 384, 72, 740)
		map.needsUpdate = true
	}
	paintLabel()
	const stop = watchFont('action', paintLabel)
	// Give the lens the depth of the lettering, not the sky behind it or the whole canvas.
	const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, alphaTest: 1 / 255 }))
	label.layers.set(FORWARD_LAYER)
	label.scale.set(2.2, 0.41, 1)
	label.position.y = PORTAL_RADIUS + 0.34
	label.renderOrder = 52
	label.material.addEventListener('dispose', () => {
		stop()
		map.dispose()
	})
	return label
}

export function createWorldPortals(app, scene, view, pairs, palette, earned, signal) {
	const mouths = []
	const eye = new THREE.Vector3()
	const farForward = new THREE.Vector3()
	const tmpFoot = new THREE.Vector3()
	const tmpOrigin = new THREE.Vector3()
	const tmpVel = new THREE.Vector3()
	const tmpDash = new THREE.Vector3()
	let cooldown = 0

	function drawFar(target, farCamera) {
		const prevVisible = mouths.map((m) => m.portal.object.visible)
		for (const m of mouths) m.portal.object.visible = false
		view.skyAt(farCamera.position)
		try {
			app.renderStyled(target, farCamera, { palette })
		} finally {
			for (let i = 0; i < mouths.length; i++) mouths[i].portal.object.visible = prevVisible[i]
		}
	}

	function addMouth(near, far, powered, awake, inlay) {
		const centre = new THREE.Vector3(near.at.x, near.at.y + PORTAL_RADIUS, near.at.z)
		const normal = new THREE.Vector3(Math.sin(near.yaw), 0, Math.cos(near.yaw))
		const exitCentre = new THREE.Vector3(far.at.x, far.at.y + PORTAL_RADIUS, far.at.z)
		const exitOut = new THREE.Vector3(Math.sin(far.yaw), 0, Math.cos(far.yaw))
		const portal = createPortal(app.renderer, {
			draw: drawFar,
			samples: 0,
			layer: FORWARD_LAYER,
			radius: PORTAL_RADIUS,
			shine: lamp,
			openTime: powered ? 0.25 : 0.6,
			...(powered && { closeTime: 0.12 }),
		})
		portal.place(centre, normal)
		// Walking into the front (-normal) emerges along the partner's outward normal (+exitOut).
		portal.exit(exitCentre, exitOut.clone().negate())
		const label = near.label && portalLabel(near.label)
		if (label) portal.object.add(label)
		scene.add(portal.object)
		portal.asleep = !!awake
		if ((powered ?? awake)?.() ?? true) portal.open()
		mouths.push({
			portal,
			powered,
			awake,
			inlay,
			label,
			centre,
			normal,
			exitCentre,
			exitOut,
			plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, centre),
			previous: centre.clone().addScaledVector(normal, 3),
			front: true,
		})
	}

	for (const pair of pairs) {
		const awake = pair.earned && (() => pair.earned.every(({ flag }) => earned[flag]))
		const inlay = pair.name === 'bay-crossing' && bayCrossing(scene, pair, signal)
		addMouth(pair.a, pair.b, null, awake, inlay)
		addMouth(pair.b, pair.a, null, awake, inlay)
	}
	const fixed = mouths.length

	function faceExit(m, front) {
		m.portal.exit(m.exitCentre, m.exitOut.clone().multiplyScalar(front ? -1 : 1))
	}

	// A throw can come from the side opposite the eye. Use the same aperture and rigid
	// transform as the traveller, without turning the far camera around for the next step.
	function ballPassage(a, b, limit) {
		let mouth, front
		for (const m of mouths) {
			if (!m.portal.isOpen || (m.powered && !m.powered())) continue
			const from = m.plane.distanceToPoint(a)
			const to = m.plane.distanceToPoint(b)
			if (from > 0 === to > 0) continue
			const t = from / (from - to)
			if (t >= limit) continue // stone wins a tie
			// The lens alone may have nudged the picture past its near clip plane.
			m.portal.object.position.copy(m.centre)
			if (!m.portal.crossed(a, b)) continue
			limit = t
			mouth = m
			front = from > 0
		}
		if (!mouth) return null
		const m = mouth
		if (front !== m.front) faceExit(m, front)
		const point = new THREE.Vector3().copy(a).lerp(b, limit)
		const exit = m.portal.toFar(point)
		const end = m.portal.toFar(new THREE.Vector3().copy(b))
		// Where local +X goes determines the whole rotation about the vertical.
		const axis = m.portal.toFar(m.centre.clone().setX(m.centre.x + 1)).sub(m.exitCentre)
		if (front !== m.front) faceExit(m, m.front)
		// Even a step ending exactly on the plane leaves on the outward side.
		end.addScaledVector(m.exitOut, 1e-6)
		return { time: limit, exit, end, axis }
	}

	function syncAll(player, bob = 0) {
		eye.set(player.x, player.y + T.eye + bob, player.z)
		for (const m of mouths) {
			m.previous.copy(eye)
			const approaching = m.plane.distanceToPoint(eye) > 0
			m.front = approaching
			faceExit(m, approaching)
		}
	}

	function crossingPose(m, camera, player) {
		camera.updateMatrixWorld()
		const farCamera = m.portal.view(camera)
		farCamera.getWorldDirection(farForward)
		const foot = m.portal.toFar(tmpFoot.set(player.x, player.y, player.z))
		const origin = m.portal.toFar(tmpOrigin.set(0, 0, 0))
		const vel = m.portal.toFar(tmpVel.set(player.vx, 0, player.vz)).sub(origin)
		const dash = m.portal.toFar(tmpDash.set(player.dashX, 0, player.dashZ)).sub(origin)
		return {
			foot,
			yaw: Math.atan2(-farForward.x, -farForward.z),
			pitch: THREE.MathUtils.clamp(
				Math.asin(THREE.MathUtils.clamp(farForward.y, -1, 1)),
				-1.35,
				Math.PI / 2 - 0.001,
			),
			vx: vel.x,
			vz: vel.z,
			dashX: dash.x,
			dashZ: dash.z,
		}
	}

	return {
		ballPassage,
		setDevices(pairs) {
			// Editing the plan must not tear down the routes between islands.
			for (const m of mouths.splice(fixed)) m.portal.dispose()
			for (const pair of pairs) {
				addMouth(pair.a, pair.b, pair.powered)
				addMouth(pair.b, pair.a, pair.powered)
			}
		},
		reset(player, bob = 0) {
			cooldown = PORTAL_COOLDOWN
			syncAll(player, bob)
		},
		update(dt, camera, player, bob = 0) {
			cooldown = Math.max(0, cooldown - dt)
			eye.set(player.x, player.y + T.eye + bob, player.z)
			let crossed = null
			for (const m of mouths) {
				m.portal.object.position.copy(m.centre)
				m.portal.object.updateMatrixWorld(true)
				if (m.powered) {
					if (m.powered()) m.portal.open()
					else m.portal.collapse()
				} else if (m.awake?.()) m.portal.open()
				const dist = m.centre.distanceTo(eye)
				const planeDist = m.plane.distanceToPoint(eye)
				if (
					m.portal.isOpen &&
					cooldown <= 0 &&
					dist < PORTAL_RADIUS * 2.5 &&
					m.portal.crossed(m.previous, eye)
				) {
					crossed = crossingPose(m, camera, player)
					cooldown = PORTAL_COOLDOWN
					break
				}
				m.previous.copy(eye)
				const approaching = planeDist > 0
				if (m.front !== approaching) {
					m.front = approaching
					faceExit(m, approaching)
				}
				m.portal.update(dt, camera, { far: dist < 70 })
				if (m.inlay) {
					m.inlay.visible = m.portal.openness > 0
					m.inlay.opacity = m.portal.openness
				}
				if (m.label) {
					m.label.visible = m.portal.openness > 0
					m.label.material.opacity =
						m.portal.openness * THREE.MathUtils.clamp(1 - (dist - 16) / 26, 0, 1)
				}
				if (m.portal.covers(camera, camera.near * 2)) {
					m.portal.object.position.addScaledVector(m.normal, m.front ? -camera.near : camera.near)
				}
			}
			view.skyAt(camera.position)
			return crossed
		},
		syncAll,
		dispose() {
			for (const m of mouths) {
				m.label?.removeFromParent()
				m.label?.material.dispose()
				m.portal.dispose()
			}
		},
	}
}
