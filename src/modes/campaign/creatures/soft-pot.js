import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { firing } from './rosca.js'
import { potSize } from '../courts/cracked-kiln.js'
import T from '../tune.js'
import { wrap } from './motion.js'

const { belly, top } = potSize
const centre = new THREE.Vector3(0, belly.y, 0)
const low = -1.02 // radians: where the belly meets its foot
const high = 1.08 // and its neck
const apart = 0.18 // room for two eyes, in metres

// In the left recess of the Aqueduct's high window, measured from the island's deck.
const sill = { x: -2.72, y: 10.9, z: -8.85, width: 0.24 }
const celadon = { deep: [0.19, 0.41, 0.39], lit: [0.73, 0.9, 0.79], thin: [1, 0.97, 0.88] }

// Keep the points on the unpressed clay, measured from the foot, not the paving.
function thumbprints(saved) {
	const marks = saved?.dents
	if (!Array.isArray(marks) || !marks.length || marks.length > 2) return []
	const dents = []
	for (const mark of marks) {
		if (!Array.isArray(mark) || mark.length !== 3 || !mark.every(Number.isFinite)) return []
		const p = new THREE.Vector3().fromArray(mark)
		if (Math.abs(p.distanceTo(centre) - belly.r) > 1e-6) return []
		if (p.y < belly.y + belly.r * Math.sin(low) || p.y > belly.y + belly.r * Math.sin(high))
			return []
		if (dents.length && dents[0].distanceTo(p) < apart) return []
		dents.push(p)
	}
	return dents
}

// A shallow bowl with a little clay squeezed up round its edge. Work on the actual
// lathe so the hollow catches the same light as the rest of the pot, even in profile.
function press(position, point) {
	const normal = point.clone().sub(centre).normalize()
	const p = new THREE.Vector3()
	for (let i = 0; i < position.count; i++) {
		p.fromBufferAttribute(position, i)
		const q = p.distanceToSquared(point) / T.ballRadius ** 2
		if (q >= 1) continue
		p.addScaledVector(normal, (0.18 * q - 0.065) * (1 - q) ** 2)
		position.setXYZ(i, p.x, p.y, p.z)
	}
}

export function softPot(scene, spot, signal, saved) {
	const dents = thumbprints(saved)
	let turn =
		dents.length && Number.isFinite(saved.turn) && Math.abs(saved.turn) <= Math.PI ? saved.turn : 0
	let awake = dents.length === 2 && saved.awake === true
	const root = new THREE.Group()
	root.name = spot.id
	root.position.set(spot.x, spot.y, spot.z)
	root.rotation.y = spot.yaw + turn
	// Only the clay moves. The shadow and the frame we measure hits in stay on the ground.
	const vessel = new THREE.Group()
	root.add(vessel)
	const owned = []
	const part = (geometry, role, flat = false, parent = vessel) => {
		const material = makeStyleMaterial(role, { flat })
		owned.push(geometry, material)
		const mesh = new THREE.Mesh(geometry, material)
		parent.add(mesh)
		return mesh
	}
	const at = (r, y) => new THREE.Vector2(r, y)
	const onBelly = (a) => at(belly.r * Math.cos(a), belly.y + belly.r * Math.sin(a))
	const foot = onBelly(low)

	// The shadow goes with the pot. Only where the wet foot pressed hardest does
	// a little ochre stay on the paving, fading to nothing at both edges.
	function footMark(print) {
		const geometry = new THREE.RingGeometry(print ? 0.88 : 0.25, print ? 1.06 : 1.63, 80, 2)
		const pos = geometry.attributes.position
		const colors = []
		for (let i = 0; i < pos.count; i++) {
			const band = Math.floor(i / (pos.count / 3)) - 1 // inner edge, middle, outer edge
			let alpha = band > 0 ? 0 : 0.68
			if (print) {
				const x = pos.getX(i),
					y = pos.getY(i)
				const a = Math.atan2(y, x)
				const pressure = 0.16 + 0.19 * y + 0.14 * Math.cos(3 * a) - 0.09 * Math.sin(13 * a)
				const waver = 0.024 * Math.sin(5 * a) + 0.012 * Math.cos(17 * a)
				const scale = 1 + waver + band * 0.09 * pressure
				pos.setXY(i, x * scale, y * scale)
				alpha = band === 0 ? Math.max(0, pressure) : 0
			}
			colors.push(1, 1, 1, alpha)
		}
		geometry
			.scale(foot.x, foot.x, 1)
			.rotateX(-Math.PI / 2)
			.translate(0, 0.003, 0)
		geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
		const material = new THREE.MeshBasicMaterial({
			color: print ? '#da8f4e' : '#302145',
			vertexColors: true,
			transparent: true,
			depthWrite: false,
		})
		owned.push(geometry, material)
		const mark = new THREE.Mesh(geometry, material)
		mark.layers.set(FORWARD_LAYER)
		mark.renderOrder = -3 // over the stone's glaze
		return mark
	}
	root.add(footMark(false))
	let print

	const profile = [at(0.01, 0), at(foot.x, 0), at(foot.x, foot.y)]
	for (let i = 1; i <= 48; i++) profile.push(onBelly(low + ((high - low) * i) / 48))
	profile.push(at(0.24, 1.12), at(0.25, 1.16), at(0.285, 1.18), at(0.285, top), at(0.22, top))
	// The seam goes round the back.
	const body = part(new THREE.LatheGeometry(profile, 128, Math.PI), 'sand')
	body.name = 'soft-pot-body'
	const rest = body.geometry.attributes.position.clone()
	for (const point of dents) press(rest, point)
	part(
		new THREE.CircleGeometry(0.225, 32).rotateX(-Math.PI / 2).translate(0, top - 0.01, 0),
		'hole',
		true,
	)
	scene.add(root)
	signal.addEventListener(
		'abort',
		() => {
			root.removeFromParent()
			print?.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
		{ once: true },
	)

	const eyes = []
	function wake() {
		for (const point of dents) {
			const socket = new THREE.Group()
			vessel.add(socket)
			socket.position.copy(point)
			const n = point.clone().sub(centre).normalize()
			socket.rotation.set(-Math.asin(n.y), Math.atan2(n.x, n.z), 0, 'YXZ')
			const white = part(new THREE.SphereGeometry(1, 24, 16), 'cream', true, socket)
			white.scale.set(0.077, 0.074, 0.03)
			white.position.z = -0.025
			const pupil = part(new THREE.SphereGeometry(1, 20, 12), 'ink', true, socket)
			pupil.scale.set(0.039, 0.043, 0.014)
			eyes.push({ socket, pupil, inverse: socket.quaternion.clone().invert() })
		}
	}
	if (awake) wake()

	// The permanent dents live only in rest. Even a second throw mid-recoil starts
	// from the player's marks, never from the momentary hollow around the blow.
	const { smoothstep } = THREE.MathUtils
	const vertex = new THREE.Vector3()
	let blow, imprint
	function give(k) {
		const position = body.geometry.attributes.position
		function bend(p) {
			const near = 1 - p.distanceToSquared(blow.point) / belly.r ** 2
			if (near <= 0) return
			const soft = smoothstep(p.y, foot.y, 0.36) * (1 - smoothstep(p.y, 0.94, 1.12))
			p.addScaledVector(blow.normal, -0.07 * k * near * near * soft)
		}
		vessel.scale.y = 1 - 0.04 * k
		if (k) {
			for (let i = 0; i < position.count; i++) {
				bend(vertex.fromBufferAttribute(rest, i))
				position.setXYZ(i, vertex.x, vertex.y, vertex.z)
			}
		} else position.copyArray(rest.array)
		position.needsUpdate = true
		body.geometry.computeVertexNormals()
		for (const [i, eye] of eyes.entries()) {
			eye.socket.position.copy(dents[i])
			if (k) bend(eye.socket.position)
		}
	}
	if (dents.length) give(0)

	let age = 1
	let fired = false
	function fire(aqueduct) {
		if (fired || !awake || age < 0.65) return false
		fired = true
		print = footMark(true)
		print.position.copy(root.position)
		scene.add(print)
		const scale = sill.width / (2 * belly.r)
		const { x, y, z } = root.position.copy(aqueduct).add(sill)
		root.scale.setScalar(scale)
		// The potter sets it down with the middle of those two prints facing into the room.
		const [a, b] = dents
		turn = -Math.atan2(a.x + b.x, a.z + b.z)
		Object.assign(spot, { x, y, z, yaw: Math.PI - 0.55, fired: true })
		root.rotation.y = spot.yaw + turn

		// Both the walker and the ball keep references to these shapes. Move them with
		// the pot, leaving neither a step nor a surface to bounce off back in the kiln.
		const box = spot.solid
		Object.assign(box, { x, z, bottom: y, height: y + top * scale })
		box.halfX *= scale
		box.halfZ *= scale
		for (const part of ['belly', 'neck']) {
			const size = potSize[part]
			Object.assign(spot[part], { x, y: y + size.y * scale, z, r: size.r * scale })
		}

		const glaze = firing(celadon, body.material.uniforms.uLightDir)
		Object.assign(glaze.defaultAttributeValues, { aLow: [0], aHigh: [top] })
		owned.push(glaze)
		const coat = new THREE.Mesh(body.geometry, glaze)
		coat.layers.set(FORWARD_LAYER)
		body.add(coat)
		return true
	}

	let thrown
	function tell(fact) {
		// The walk has one ball. A new throw arms it, not every rebound in the shaft.
		if (fact.kind === 'throw') thrown = fact.ball
		if (fact.kind !== 'pot' || fact.pot !== spot.id || fact.ball !== thrown) return false
		thrown = null
		const point = root.worldToLocal(new THREE.Vector3().copy(fact))
		const normal = new THREE.Vector3()
			.copy(fact.normal)
			.applyQuaternion(root.quaternion.clone().invert())
		blow = { point, normal, age: 0, force: Math.min(1, fact.speed / T.throwSpeed) }
		if (dents.length === 2) {
			age = 0
			imprint = !fired && fact.part === 'belly' ? point : null
			if (awake) return false
			awake = true
			wake()
			return true
		}
		// Only the belly's contact sphere is the surface of the clay.
		if (fact.part !== 'belly') return false
		const first = dents[0]
		if (first && first.distanceTo(point) < apart) {
			// Strike the same hollow twice and the pot turns on its foot. The same aim
			// will find fresh clay next time, without inventing a second contact.
			const side = first.x * point.z - first.z * point.x < 0 ? -1 : 1
			const angle = root.rotation.y - spot.yaw + side * (0.21 / Math.hypot(first.x, first.z))
			turn = wrap(angle)
		} else {
			dents.push(point)
			press(rest, point)
		}
		return true
	}

	const target = new THREE.Vector3()
	const look = new THREE.Vector3()
	let glance
	function draw(dt, eye, take) {
		if (!dt || (!dents.length && !blow)) return
		if (awake) age += dt
		const distance2 = root.position.distanceToSquared(eye)
		if (blow) {
			blow.age += dt
			const duration = fired ? 0.18 : 0.31
			const t = distance2 > 16 ** 2 ? 1 : Math.min(1, blow.age / duration)
			if (fired) {
				// Rigid porcelain tips about the far edge of its foot, then settles.
				const rock = 0.054 * blow.force * Math.sin(2 * Math.PI * t) * (1 - t) ** 2
				const { x, z } = blow.normal
				vessel.rotation.set(-z * rock, 0, x * rock)
				vessel.position.y = foot.x * Math.abs(rock) * Math.hypot(x, z)
			} else give(blow.force * smoothstep(t, 0, 0.18) * (1 - smoothstep(t, 0.18, 1)))
			if (t === 1) blow = null
		}
		if (distance2 > 16 ** 2) return
		if (!fired) {
			const left = spot.yaw + turn - root.rotation.y
			root.rotation.y += wrap(left) * (1 - Math.exp(-15 * dt))
		} else {
			// It turns once on the sill, then only its eyes give it away.
			if (!glance && eye.z < spot.z && eye.y > spot.y && distance2 < 2.4 ** 2) {
				const facing = Math.atan2(eye.x - spot.x, eye.z - spot.z)
				glance = { age: 0, by: Math.sin(facing - spot.yaw) < 0 ? -0.18 : 0.18 }
			}
			if (glance && glance.age < 0.42) {
				glance.age += dt
				root.rotation.y = spot.yaw + turn + glance.by * smoothstep(glance.age, 0, 0.42)
			}
		}
		if (!awake) return
		// First a startled peek, then a blink and a long look up at the thrower.
		const beat = age % 4.7
		const blink = smoothstep(beat, 0.24, 0.34) - smoothstep(beat, 0.43, 0.65)
		const open = smoothstep(age, 0.04, 0.19) * (1 - blink)
		// The two permanent hollows are its eyes. Remember the fresh one even
		// after the clay springs back, then narrow the eyes at the culprit.
		const inspect = imprint && !fired && take !== 'before'
		const notice = inspect ? smoothstep(age, 0.62, 0.84) : smoothstep(age, 0.5, 0.92)
		const squint = inspect ? smoothstep(age, 0.78, 0.96) - smoothstep(age, 1.22, 1.55) : 0
		vessel.worldToLocal(target.copy(eye))
		for (const { socket, pupil, inverse } of eyes) {
			socket.scale.y = 0.07 + 0.93 * open * (1 - 0.32 * squint)
			look.subVectors(target, socket.position).normalize().applyQuaternion(inverse)
			pupil.position.x = 0.034 * look.x * notice
			pupil.position.y = 0.032 * look.y * notice
			if (inspect && notice < 1) {
				look.subVectors(imprint, socket.position).applyQuaternion(inverse)
				const reach = (1 - notice) / Math.max(0.1, Math.hypot(look.x, look.y))
				pupil.position.x += 0.034 * look.x * reach
				pupil.position.y += 0.032 * look.y * reach
			} else pupil.position.y -= 0.018 * (1 - notice)
		}
	}
	const memory = () =>
		dents.length ? { dents: dents.map((p) => p.toArray()), turn, awake, fired } : undefined
	return { root, body, tell, draw, memory, fire }
}
