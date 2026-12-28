import * as THREE from 'three'
import { forwardOf } from './sim.js'
import T from './tune.js'

const clamp = THREE.MathUtils.clamp
const up = new THREE.Vector3(0, 1, 0)

// The replay lens, in metres from the traveller's feet.
const chase = { back: 6, height: 4.6, ahead: 5, aim: 0.6, fov: 62 }
const chaseHalf = THREE.MathUtils.degToRad(chase.fov / 2)

// Only the nearest visible, solid surface on the current court is selectable.
// A raycaster alone would also hit hidden parents and the back of the sky.
function pick(canvas, camera, activeLevel, x, y) {
	const rect = canvas.getBoundingClientRect()
	const ray = new THREE.Raycaster()
	camera.updateMatrixWorld()
	ray.setFromCamera(
		{ x: (2 * (x - rect.left)) / rect.width - 1, y: 1 - (2 * (y - rect.top)) / rect.height },
		camera,
	)
	const depth = ray.ray.direction.dot(camera.getWorldDirection(new THREE.Vector3()))
	ray.near = camera.near / depth
	ray.far = camera.far / depth
	const meshes = []
	for (const group of [activeLevel.group, activeLevel.terrain?.group]) {
		group?.traverseVisible((obj) => {
			// Layer zero is the ink pass. No sky, glow twins, decals, trails or UI.
			if (
				!obj.isMesh ||
				!obj.layers.test(ray.layers) ||
				!obj.material.visible ||
				obj.material.opacity <= 0
			)
				return
			// Refit the broad phase for the heron's bending neck and articulated legs.
			if (!obj.frustumCulled) {
				if (obj.isInstancedMesh) obj.computeBoundingSphere()
				else obj.geometry.computeBoundingSphere()
			}
			meshes.push(obj)
		})
	}
	const hit = ray.intersectObjects(meshes, false)[0]
	if (!hit) return null
	const { object, point, face, barycoord, instanceId } = hit
	if (object.geometry.userData.transient) return null
	// A catch replaces the projectile mesh with a ball in the replay traveller's palm.
	const ball = object.userData.ballId
	if (ball != null)
		return {
			ball,
			held: activeLevel.view.traveller.held,
			point: object.getWorldPosition(new THREE.Vector3()),
		}
	for (let parent = object; parent; parent = parent.parent) {
		if (parent === activeLevel.view.hand.rig) return null
		if (parent === activeLevel.view.traveller.root) return { traveller: true }
	}
	const normal = face.normal
		.clone()
		.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(object.matrixWorld))
	if (normal.dot(ray.ray.direction) > 0) normal.negate()
	return { point, normal, object, face, barycoord, instanceId }
}

// Recorded eyes and chase follow time. Orbit and flight use their own clock.
export function createCamera(canvas, signal, pickScene, floorY = 0) {
	let mode = 'pov'
	let focus = null // null follows the traveller; pan plants a fixed point
	let yaw = 0
	let pitch = -0.22
	let distance = 0
	let targetDistance = 0
	let fov = 74
	const anchor = new THREE.Vector3()
	const eye = new THREE.Vector3()
	const target = new THREE.Vector3()
	const quat = new THREE.Quaternion()
	const lookMatrix = new THREE.Matrix4()
	const rightVec = new THREE.Vector3()
	const upVec = new THREE.Vector3()
	const fwdVec = new THREE.Vector3()
	const move = new THREE.Vector3()
	const destination = new THREE.Vector3()
	const origin = new THREE.Vector3()
	const instanceMatrix = new THREE.Matrix4()
	let enabled = false
	let lastSlice = null
	let shot = null // the bearing and height that keep a fatal throw in the chase view
	let drag = null
	const touches = new Map()
	let pinchDistance = 0
	const pinchCenter = { x: 0, y: 0 }
	const heldKeys = new Set()

	function track(slice) {
		if (!focus) {
			const [x, y, z] = slice.p
			return anchor.set(x, y + T.eye * 0.85, z)
		}
		// Outside the subject's lifetime return to the picked spot, not a history-dependent last pose.
		anchor.copy(focus.point)
		if (focus.ball != null) {
			if (slice.held === focus.ball) return focus.held.getWorldPosition(anchor)
			const ball = slice.balls.find(([id]) => id === focus.ball)
			if (ball) anchor.fromArray(ball, 1)
		} else if (focus.object) {
			const { object, face, barycoord, instanceId } = focus
			for (let node = object; node; node = node.parent) if (!node.visible) return anchor
			// Follow the same spot even as the mesh bends or stretches.
			THREE.Triangle.getInterpolatedAttribute(
				object.geometry.attributes.position,
				face.a,
				face.b,
				face.c,
				barycoord,
				anchor,
			)
			if (instanceId != null) {
				object.getMatrixAt(instanceId, instanceMatrix)
				anchor.applyMatrix4(instanceMatrix)
			}
			object.localToWorld(anchor)
		}
		return anchor
	}

	function orient(direction) {
		yaw = Math.atan2(-direction.x, -direction.z)
		pitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z))
	}

	function orbit(subject = focus) {
		if (!lastSlice) return
		focus = subject
		track(lastSlice)
		distance = eye.distanceTo(anchor)
		if (distance < 1 && !focus) {
			// Pull out of the eyes in the direction the player was facing.
			orient(fwdVec.subVectors(target, eye))
			yaw += 0.34
			pitch = clamp(pitch - 0.24, -1.25, 0.65)
			distance = 0
			targetDistance = T.time.orbitDistance
		} else {
			orient(fwdVec.subVectors(anchor, eye))
			targetDistance = clamp(distance, 0.5, 32)
		}
		origin.copy(anchor)
		mode = 'orbit'
	}

	function fly() {
		if (mode === 'fly') return
		// Start from the actual lens, including any wall-shortened orbit.
		orient(fwdVec.subVectors(target, eye))
		mode = 'fly'
		distance = targetDistance = 0
	}

	function reset(next, framing = null) {
		mode = next
		shot = framing
		focus = null
		lastSlice = null
		distance = 0
		freeze()
	}

	// Pause keeps the lens where it is, but drops any unfinished pan, zoom or key press.
	function freeze() {
		enabled = false
		targetDistance = distance
		move.setScalar(0)
		touches.clear()
		drag = null
		heldKeys.clear()
	}

	function toggleMode() {
		if (mode === 'pov') orbit(null)
		else reset('pov')
	}

	function axes() {
		fwdVec.copy(forwardOf(yaw, pitch))
		rightVec.set(Math.cos(yaw), 0, -Math.sin(yaw))
		upVec.crossVectors(rightVec, fwdVec).normalize()
	}

	function panBy(dx, dy) {
		if (!dx && !dy) return
		if (mode === 'pov') fly()
		if (mode === 'chase') orbit(null)
		if (mode === 'orbit') focus = { point: anchor.clone(), normal: focus?.normal }
		const scale = Math.max(1.4, mode === 'orbit' ? distance : 0) * 0.0022
		axes()
		move.addScaledVector(rightVec, -dx * scale).addScaledVector(upVec, dy * scale)
	}

	function zoomBy(delta) {
		if (mode === 'fly') {
			targetDistance += Math.sign(delta) * 0.45
			return
		}
		if (mode === 'pov') {
			if (delta <= 0) return
			orbit(null)
			yaw -= 0.34
			targetDistance = 1.35
			return
		}
		if (mode === 'chase') orbit(null)
		const step = Math.max(0.45, targetDistance * 0.16)
		targetDistance = clamp(targetDistance + Math.sign(delta) * step, focus ? 0.42 : 0, 32)
		if (targetDistance < 0.24) reset('pov')
	}

	canvas.addEventListener(
		'dblclick',
		(e) => {
			if (
				!enabled ||
				e.button !== 0 ||
				e.defaultPrevented ||
				document.elementFromPoint(e.clientX, e.clientY) !== canvas
			)
				return
			const scene = pickScene(e.clientX, e.clientY)
			if (!scene) return
			const subject = pick(canvas, scene.camera, scene.activeLevel, e.clientX, e.clientY)
			if (subject) orbit(subject.traveller ? null : subject)
		},
		{ signal },
	)

	canvas.addEventListener(
		'pointerdown',
		(e) => {
			if (!enabled) return
			if (e.pointerType === 'touch') {
				touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
				canvas.setPointerCapture?.(e.pointerId)
				if (touches.size === 2) {
					const [a, b] = [...touches.values()]
					pinchDistance = Math.hypot(b.x - a.x, b.y - a.y)
					pinchCenter.x = (a.x + b.x) / 2
					pinchCenter.y = (a.y + b.y) / 2
					drag = null
					return
				}
			}
			if (e.button !== 0 && e.button !== 1 && e.button !== 2) return
			if (e.button === 1) e.preventDefault()
			drag = {
				id: e.pointerId,
				button: e.button,
				startX: e.clientX,
				startY: e.clientY,
				lastX: e.clientX,
				lastY: e.clientY,
				moved: false,
			}
			canvas.setPointerCapture?.(e.pointerId)
		},
		{ signal },
	)

	canvas.addEventListener(
		'pointermove',
		(e) => {
			if (!enabled) return
			if (touches.has(e.pointerId)) {
				touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
				if (touches.size === 2) {
					const [a, b] = [...touches.values()]
					const nextDist = Math.hypot(b.x - a.x, b.y - a.y)
					const cx = (a.x + b.x) / 2,
						cy = (a.y + b.y) / 2
					if (pinchDistance > 8 && nextDist > 8) {
						const ratio = pinchDistance / nextDist
						if (mode === 'pov' && ratio > 1) zoomBy(1)
						if (mode === 'chase') orbit(null)
						if (mode === 'orbit') targetDistance = clamp(targetDistance * ratio, 0.42, 32)
						if (mode === 'fly') targetDistance += Math.log(ratio) * 3
					}
					panBy(cx - pinchCenter.x, cy - pinchCenter.y)
					pinchDistance = nextDist
					pinchCenter.x = cx
					pinchCenter.y = cy
					return
				}
			}
			if (!drag || drag.id !== e.pointerId) return
			const totalMove = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY)
			if (!drag.moved && totalMove < 5) return
			drag.moved = true
			const dx = e.clientX - drag.lastX
			const dy = e.clientY - drag.lastY
			drag.lastX = e.clientX
			drag.lastY = e.clientY
			if (drag.button === 1) return panBy(dx, dy)
			if (drag.button === 2) fly()
			else if (mode !== 'orbit') orbit()
			const sense = mode === 'orbit' ? 0.0046 : 0.0034
			yaw -= dx * sense
			pitch = clamp(pitch - dy * sense, -1.46, 1.46)
		},
		{ signal },
	)

	function endPointer(e) {
		touches.delete(e.pointerId)
		if (drag?.id === e.pointerId) drag = null
	}
	canvas.addEventListener('pointerup', endPointer, { signal })
	canvas.addEventListener('pointercancel', endPointer, { signal })
	canvas.addEventListener('lostpointercapture', endPointer, { signal })
	canvas.addEventListener(
		'contextmenu',
		(e) => {
			if (enabled) e.preventDefault()
		},
		{ signal },
	)

	canvas.addEventListener(
		'wheel',
		(e) => {
			if (!enabled) return
			e.preventDefault()
			zoomBy(e.deltaY)
		},
		{ passive: false, signal },
	)

	window.addEventListener(
		'keydown',
		(e) => {
			if (!enabled || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.isComposing)
				return
			if (
				e.target?.closest?.(
					'input, textarea, select, [contenteditable], button, summary, a[href], [role="button"]',
				)
			)
				return
			if (e.code === 'KeyG' && !e.repeat) return orbit(null)
			if (/^(Key[WASD]|ShiftLeft|ShiftRight)$/.test(e.code)) {
				e.preventDefault()
				heldKeys.add(e.code)
			}
		},
		{ signal },
	)
	window.addEventListener(
		'keyup',
		(e) => {
			heldKeys.delete(e.code)
		},
		{ capture: true, signal },
	)
	window.addEventListener(
		'blur',
		() => {
			heldKeys.clear()
			touches.clear()
			drag = null
		},
		{ signal },
	)
	signal.addEventListener(
		'abort',
		() => {
			canvas.style.cursor = ''
		},
		{ once: true },
	)

	function stepFreeFly(realDt) {
		if (!enabled || !heldKeys.size) return
		let forwardMove = 0,
			rightMove = 0
		if (heldKeys.has('KeyW')) forwardMove += 1
		if (heldKeys.has('KeyS')) forwardMove -= 1
		if (heldKeys.has('KeyD')) rightMove += 1
		if (heldKeys.has('KeyA')) rightMove -= 1
		const rise = heldKeys.has('Space') ? 1 : 0
		const len = Math.hypot(forwardMove, rightMove, rise)
		if (!len) return
		fly()
		axes()
		const fast = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight')
		const step = (T.time.flySpeed * realDt * (fast ? 3 : 1)) / len
		move.addScaledVector(fwdVec, forwardMove * step)
		move.addScaledVector(rightVec, rightMove * step)
		move.y += rise * step
	}

	// Stop just short of contact so the next motion can pull away from the wall.
	function reach(sim, from, to) {
		let k = sim.cameraReach(from, to)
		const low = floorY + 0.19
		if (to.y < low && from.y > to.y) k = Math.min(k, (from.y - low) / (from.y - to.y))
		return k < 1 ? Math.max(0, k - 0.001 / Math.max(0.001, from.distanceTo(to))) : 1
	}

	// Place the chase lens. A framed shot holds one bearing from its first moment on. Before that,
	// the view turns to it with recorded time, so scrubbing meets the same picture from either side.
	function placeChase(slice, sim, framing, eye, target) {
		const [px, py, pz] = slice.p
		let { height, aim } = chase
		let bearing = slice.chaseYaw
		const turned = framing?.ease
			? THREE.MathUtils.smoothstep(slice.t, framing.from - framing.ease, framing.from)
			: 0
		if (turned) {
			bearing = framing.before + framing.turn * turned
			height = THREE.MathUtils.lerp(height, framing.height, turned)
			aim = THREE.MathUtils.lerp(aim, framing.aim, turned)
		}
		const f = forwardOf(bearing, 0)
		const from = framing?.side ? forwardOf(bearing + framing.side, 0) : f
		const ahead = framing?.ahead ?? chase.ahead
		eye.set(px - from.x * chase.back, py + height, pz - from.z * chase.back)
		const shoulder = { x: px, y: py + T.eye, z: pz }
		eye.lerp(shoulder, 1 - sim.cameraReach(shoulder, eye))
		target.set(px + f.x * ahead, py + aim, pz + f.z * ahead)
	}

	// Look from where the shot landed back to where it was released. `samples` pair each recorded
	// slice with the ball's place, or the mouth it is about to leave. The last is the impact.
	// Null keeps the ordinary chase, when that shows the shot at least as well.
	function frameShot(samples, sim, { from, ease, before }) {
		const release = samples[0].ball
		const [hx, , hz] = samples.at(-1).slice.p
		if (Math.hypot(release.x - hx, release.z - hz) < 0.5) return null
		const bearing = Math.atan2(hx - release.x, hz - release.z)
		const f = forwardOf(bearing, 0)
		// Come down from the usual height only as far as a high balcony demands.
		const half = chaseHalf * 0.86
		let height = chase.height
		let low, high
		for (; ; height -= 0.5) {
			low = Math.atan2(-height, chase.back)
			high = Math.atan2(T.height - height, chase.back)
			for (const { slice, ball } of samples) {
				const [x, y, z] = slice.p
				const depth = chase.back + (ball.x - x) * f.x + (ball.z - z) * f.z
				if (depth < 1) continue
				const angle = Math.atan2(ball.y - y - height, depth)
				low = Math.min(low, angle)
				high = Math.max(high, angle)
			}
			if (high - low <= half * 2 || height <= 2) break
		}
		const span = chase.back + chase.ahead
		// If they cannot both fit, keep the traveller's feet in the picture.
		const usual = Math.atan2(chase.aim - chase.height, span)
		const tilt = Math.min(Math.max(usual, high - half), low + half)
		const framing = {
			from,
			ease,
			before,
			turn: Math.atan2(Math.sin(bearing - before), Math.cos(bearing - before)),
			height,
			aim: height + Math.tan(tilt) * span,
		}

		const lens = new THREE.PerspectiveCamera(
			chase.fov,
			canvas.clientWidth / Math.max(1, canvas.clientHeight),
		)
		const look = new THREE.Vector3()
		const point = new THREE.Vector3()
		const inFrame = ({ x, y, z }) => {
			point.set(x, y, z).project(lens)
			return Math.abs(point.x) < 0.94 && Math.abs(point.y) < 0.94 && point.z < 1
		}
		const clear = (candidate) =>
			samples.filter(({ slice, ball }) => {
				placeChase(slice, sim, candidate, lens.position, look)
				lens.lookAt(look)
				lens.updateMatrixWorld()
				const [x, y, z] = slice.p
				return (
					inFrame({ x, y: y + T.height / 2, z }) &&
					inFrame(ball) &&
					sim.cameraReach(lens.position, ball) === 1
				)
			}).length
		return clear(framing) > clear(null) ? framing : null
	}

	// The least step aside that keeps the traveller in the picture with the lens well back from them.
	// Null when there is room behind for most of the round.
	const SIDES = [0, 40, -40, 60, -60, 80, -80, 95, -95].map(THREE.MathUtils.degToRad)
	function frameSide(slices, sim) {
		const lens = new THREE.PerspectiveCamera(
			chase.fov,
			canvas.clientWidth / Math.max(1, canvas.clientHeight),
		)
		const look = new THREE.Vector3()
		const point = new THREE.Vector3()
		let best = null
		let most = -1
		for (const side of SIDES) {
			const framing = side ? { side, ahead: 3.5 } : null
			let good = 0
			for (const slice of slices) {
				placeChase(slice, sim, framing, lens.position, look)
				lens.lookAt(look)
				lens.updateMatrixWorld()
				const [x, y, z] = slice.p
				const room = Math.hypot(lens.position.x - x, lens.position.z - z) / chase.back
				point.set(x, y + T.height / 2, z).project(lens)
				if (Math.abs(point.x) < 0.85 && Math.abs(point.y) < 0.7 && point.z < 1)
					good += Math.min(1, room / 0.7)
			}
			good /= slices.length
			if (good > most + 0.1) {
				most = good
				best = framing
			}
			if (most > 0.85) break
		}
		return best
	}

	function evaluate(slice, { sim, realDt, inspecting = false }) {
		enabled = inspecting
		lastSlice = slice
		stepFreeFly(realDt)
		const [px, py, pz, recYaw, recPitch] = slice.p
		const recF = forwardOf(recYaw, recPitch)
		const recEye = new THREE.Vector3(px, py + T.eye + (slice.bob ?? 0), pz)
		const recFwd = new THREE.Vector3(recF.x, recF.y, recF.z)
		let recFov = 74
		let recRoll = 0
		let lensUp = up
		if (slice.knock) {
			const knock = slice.knock
			const time = Math.max(0, knock.age - T.impact)
			const down = THREE.MathUtils.smoothstep(time, 0, T.drop) ** 1.5
			const jolt = Math.sin(Math.PI * clamp((time - T.drop) / 0.14, 0, 1))
			const settle = THREE.MathUtils.smoothstep(time, T.drop, T.drop + 0.22)
			recEye.lerpVectors(knock.start, knock.floor, down)
			recEye.y += 0.046 * jolt
			const pan = THREE.MathUtils.smoothstep(time, 0, knock.duration)
			const lift = THREE.MathUtils.smoothstep(time, T.drop, T.rebound + 0.12)
			const tilt = THREE.MathUtils.lerp(Math.min(0.31, knock.tilt), knock.tilt, lift)
			const kPitch = THREE.MathUtils.lerp(knock.pitch, tilt, pan) - 0.034 * jolt
			const kf = forwardOf(knock.yaw + knock.turn * pan, kPitch)
			recFwd.set(kf.x, kf.y, kf.z)
			recRoll = knock.side * (down * 0.47 - settle * 0.14)
			recFov = 74 - down * 13
			if (knock.sat) {
				// The king settles: you go flat at once, and rock with him while he makes himself comfortable.
				const flat = THREE.MathUtils.smoothstep(time, 0, T.sat.drop)
				recEye.lerpVectors(knock.start, knock.floor, flat)
				recEye.y += 0.03 * flat * Math.abs(Math.sin(time * 9))
				// Then he bends down for a look at you, and you look back.
				const peek = THREE.MathUtils.smoothstep(time, 0.9, 1.25)
				const up = forwardOf(knock.yaw, THREE.MathUtils.lerp(kPitch, 0.42, peek))
				recFwd.set(up.x, up.y, up.z)
				recRoll = 0.09 * flat * Math.sin(time * 9)
				recFov = 74 + 14 * flat
			}
		}
		if (slice.tumble) {
			// Over the edge: tip towards wherever you were going, hang an instant, then drop. Only the
			// lens falls this far; the recorded round ended at the kerb.
			const { age, x, y, z, vx, vy, vz } = slice.tumble
			const speed = Math.hypot(vx, vz)
			const heading = speed > 0.3 ? { x: vx / speed, z: vz / speed } : forwardOf(recYaw, 0)
			const along = Math.max(1.6, speed * 0.6) * age
			const ahead = forwardOf(recYaw, 0)
			const forward = heading.x * ahead.x + heading.z * ahead.z
			const right = heading.z * ahead.x - heading.x * ahead.z
			const tip = THREE.MathUtils.smoothstep(age, 0, 0.55)
			const fallen = Math.max(0, age - 0.12)
			recEye.set(
				x + heading.x * along,
				y + T.eye + Math.min(0, vy) * age - 0.4 * T.gravity * fallen * fallen,
				z + heading.z * along,
			)
			// Forwards, the clouds come up to meet you; backwards, the kerb goes away above.
			const kf = forwardOf(
				recYaw,
				clamp(recPitch - (forward > 0 ? 1 : 0.6) * forward * tip, -1.3, 1.1),
			)
			recFwd.set(kf.x, kf.y, kf.z)
			recRoll = -(0.16 + 0.34 * Math.abs(right)) * (right < 0 ? -1 : 1) * tip
			recFov = 74 + 10 * tip
		}
		if (slice.king && !slice.knock) {
			// On his back you sit: low enough to see his face when he turns to complain. Lean with him,
			// and the faster he goes the wider it gets.
			const { mode, since, bank, speed } = slice.king
			const k = THREE.MathUtils.smoothstep(slice.t - since, 0, mode === 'climb' ? 1 : 0.5)
			const seated = { climb: k, ride: 1, land: 1, off: 1 - k }[mode] ?? 0
			recEye.y -= 0.8 * seated
			if (mode === 'ride') {
				recRoll += bank * 0.5
				recFov += 14 * THREE.MathUtils.smoothstep(speed, 9, 20)
			}
		}
		if (slice.swoop) {
			// Off the World: the lens falls and flies while the player waits on the ground above.
			const { eye: at, yaw, pitch, roll, fov: wide } = slice.swoop
			const f = forwardOf(yaw, pitch)
			recEye.copy(at)
			recFwd.set(f.x, f.y, f.z)
			// Bank the horizon with the wings. recRoll alone would only turn the glove.
			lensUp = up.clone().applyAxisAngle(recFwd, -roll)
			recFov = wide
		}
		if (slice.impulse) {
			recFov += slice.impulse.fovKick
			recEye.x += slice.impulse.shakeX
			recEye.y += slice.impulse.shakeY
			recEye.z += slice.impulse.shakeZ
		}
		const recLookMatrix = lookMatrix.lookAt(recEye, target.copy(recEye).add(recFwd), lensUp)
		const recordedQuat = new THREE.Quaternion().setFromRotationMatrix(recLookMatrix)
		canvas.style.cursor = enabled ? (drag?.moved ? 'grabbing' : 'grab') : ''

		const lockedPov = mode === 'pov'
		if (lockedPov) {
			eye.copy(recEye)
			target.copy(recEye).add(recFwd)
			quat.copy(recordedQuat)
			fov = recFov
		} else if (mode === 'chase') {
			fov = chase.fov
			placeChase(slice, sim, shot, eye, target)
			if (slice.impulse) {
				eye.x += slice.impulse.shakeX
				eye.y += slice.impulse.shakeY
				eye.z += slice.impulse.shakeZ
			}
		} else {
			axes()
			const next = THREE.MathUtils.damp(distance, targetDistance, 18, realDt)
			// In free flight, dolly along the gaze without snapping back to an orbit.
			if (mode === 'fly') move.addScaledVector(fwdVec, distance - next)
			distance = next
			if (move.lengthSq()) {
				destination.addVectors(eye, move)
				move.multiplyScalar(reach(sim, eye, destination))
				if (mode === 'orbit' && focus) {
					// Panning moves both ends. Don't let the pivot tunnel past a wall either.
					destination.addVectors(origin, move)
					focus.point.addScaledVector(move, reach(sim, origin, destination))
				} else eye.add(move)
				move.setScalar(0)
			}
			if (mode === 'orbit') {
				track(slice)
				fov = distance > 0.4 ? 66 : 74
				destination.copy(anchor).addScaledVector(fwdVec, -distance)
				origin.copy(anchor)
				// A masonry hit or a bouncing ball can start inside the lens clearance.
				if (focus && sim.cameraReach(origin, origin) === 0) {
					if (focus.normal) origin.addScaledVector(focus.normal, 0.26)
					else origin.addScaledVector(fwdVec, -0.22)
				}
				origin.y = Math.max(floorY + 0.191, origin.y)
				eye.lerpVectors(origin, destination, reach(sim, origin, destination))
				target.copy(anchor)
			} else target.copy(eye).add(fwdVec)
			if (eye.distanceToSquared(target) < 1e-8) target.copy(eye).add(fwdVec)
		}
		if (!lockedPov) quat.setFromRotationMatrix(lookMatrix.lookAt(eye, target, up))
		const state = {
			mode,
			lockedPov,
			showHand: lockedPov,
			eye,
			target,
			fov,
			up: lockedPov ? lensUp : up,
			roll: lockedPov ? recRoll : 0,
			quaternion: quat,
			recordedEye: recEye,
			recordedQuat,
			recordedRoll: recRoll,
		}
		if (mode === 'orbit' || mode === 'fly')
			state.hideBody =
				Math.hypot(eye.x - px, eye.z - pz) < 0.47 && Math.abs(eye.y - py - 0.55) < 0.8
		// With a wall at your back the lens after a loss is pressed up behind your own pointed hood,
		// which then fills the view. So near, leave the body out.
		else if (!lockedPov)
			state.hideBody = Math.hypot(eye.x - px, eye.z - pz) < 1.1 && Math.abs(eye.y - py - 0.55) < 1.7
		return state
	}

	return {
		get mode() {
			return mode
		},
		get detached() {
			return mode !== 'pov'
		},
		get dragging() {
			return !!drag?.moved || touches.size >= 2
		},
		cancelDrag() {
			if (!drag && !touches.size) return false
			const ids = new Set(touches.keys())
			if (drag) ids.add(drag.id)
			for (const id of ids) {
				if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
			}
			touches.clear()
			drag = null
			return true
		},
		resetToPov: () => reset('pov'),
		freeze,
		// Lift off from wherever the lens is, using the same controls as the replay camera.
		startFly() {
			enabled = true
			fly()
		},
		// Only explicit Fly takes Space from the game, before the window can queue a jump.
		rise(e) {
			e.preventDefault()
			e.stopPropagation()
			if (enabled && !e.repeat) heldKeys.add('Space')
		},
		startChase: (framing) => reset('chase', framing),
		frameShot,
		frameSide,
		toggleMode,
		evaluate,
	}
}
