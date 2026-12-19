import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { createGlove } from './jars-hand.js'
import { createScarf } from './traveller-scarf.js'
import T from './jars-tune.js'

const { smoothstep, lerp } = THREE.MathUtils
const up = new THREE.Vector3(0, 1, 0)
const size = 0.85
const oval = (w, h, d) => new THREE.IcosahedronGeometry(1, 1).scale(w, h, d)

// Salvia's cloth pattern and forward-tipped, eight-panel hood from
// heroes/salvia/salvia-view.js. Cut to traveller size, without the satchel.
function skirt() {
	const cloth = [
		[0, 0],
		[0.46, 0],
		[0.53, 0.16],
		[0.48, 0.62],
		[0.36, 0.96],
		[0, 1.04],
	]
	const shell = new THREE.LatheGeometry(
		cloth.map(([r, y]) => new THREE.Vector2(r, y)),
		10,
	).toNonIndexed()
	shell.computeVertexNormals()
	return shell.scale(0.65, 0.62, 0.63)
}
function hood() {
	const cone = new THREE.ConeGeometry(0.52, 0.86, 8).toNonIndexed()
	const points = cone.attributes.position
	for (let i = 0; i < points.count; i++)
		if (points.getY(i) > 0) points.setXYZ(i, 0, points.getY(i), -0.3)
	cone.computeVertexNormals()
	return cone.scale(0.86, 0.81, 0.86)
}

export function createReplaySalvia() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const root = new THREE.Group()
	root.name = 'salvia'
	root.visible = false
	const figure = new THREE.Group(),
		coat = new THREE.Group(),
		head = new THREE.Group()
	// Scale from the soles. The scarf knot follows this transform, but the
	// trailing cloth still uses world metres for gravity and wall contacts.
	figure.scale.setScalar(size)
	root.add(figure)
	figure.add(coat)
	coat.add(head)
	const sage = own(makeStyleMaterial('leafDeep'))
	const linen = own(makeStyleMaterial('cream'))
	const leather = own(makeStyleMaterial('driftwood'))
	const shadow = own(makeStyleMaterial('hole', { flat: true }))
	const cream = own(makeStyleMaterial('yours', { flat: true }))
	function part(parent, geometry, material, x = 0, y = 0, z = 0) {
		const mesh = new THREE.Mesh(own(geometry), material)
		parent.add(mesh)
		mesh.position.set(x, y, z)
		return mesh
	}
	part(coat, skirt(), linen, 0, -0.36)
	part(coat, new THREE.CylinderGeometry(0.333, 0.312, 0.057, 10), leather, 0, -0.302)
	head.position.set(0, 0.24, 0)
	part(head, hood(), sage, 0, 0.347, 0.017)
	// The slit is set into the shade of the hood. Two warm strokes keep her
	// deadpan at a distance, even when the brim dips to cushion a landing.
	part(head, oval(0.249, 0.145, 0.104), shadow, 0, 0.119, -0.351)
	for (const s of [-1, 1])
		part(head, oval(0.029, 0.062, 0.024), cream, s * 0.09, 0.105, -0.444).rotation.z = s * 0.1
	const scarf = createScarf(root, coat, own, sage.uniforms.uLightDir)
	const legs = [-1, 1].map((s) => {
		const boot = part(figure, oval(0.119, 0.113, 0.165), leather)
		const leg = part(figure, oval(0.082, 0.155, 0.083), sage)
		return { s, boot, leg }
	})

	// Mirror the authored glove under a wrist pivot, not the held ball. Its
	// centre remains a real child of that pivot for the orbit camera to follow.
	const wrist = new THREE.Group()
	figure.add(wrist)
	const { palm, flex } = createGlove(own)
	palm.scale.set(-2.18, 2.18, 2.18)
	wrist.add(palm)
	const held = part(
		wrist,
		new THREE.IcosahedronGeometry(T.heldRadius, 2),
		own(makeStyleMaterial('ammo')),
		0,
		T.heldRadius / size + 0.065,
		-0.039,
	)
	held.scale.setScalar(1 / size)
	const fist = part(figure, oval(0.115, 0.123, 0.124), linen)
	part(fist, oval(0.055, 0.056, 0.08), linen, -0.083, 0.03, -0.043)
	const left = part(figure, new THREE.CylinderGeometry(0.14, 0.115, 1, 10), sage)
	const right = part(figure, new THREE.CylinderGeometry(0.11, 0.097, 1, 10), sage)
	const shoulder = new THREE.Vector3(),
		axis = new THREE.Vector3(),
		cuff = new THREE.Vector3()
	function sleeve(mesh, side, end) {
		shoulder.set(side * 0.182, 0.072, 0).applyMatrix4(coat.matrix)
		mesh.position.lerpVectors(shoulder, end, 0.5)
		mesh.scale.y = axis.subVectors(end, shoulder).length() + 0.065
		mesh.quaternion.setFromUnitVectors(up, axis.normalize())
	}
	const fallback = [0, 0, 0, 0, 0, 0, 0.17, 0.32, 0.18, 0, 0]
	function draw(frame, fallen = 0, walls = []) {
		const {
			t,
			p: [x, y, z, yaw, pitch],
			velocity: { vx, vy, vz },
			kappaAction: action,
		} = frame
		const age = (kind) => (action?.kind === kind ? action.age : Infinity)
		const reach = 1 - smoothstep(Math.min(age('catch'), age('grab')), 0.02, 0.19)
		const release = 1 - smoothstep(age('throw'), 0.07, 0.32)
		const dash = 1 - smoothstep(age('dash'), 0.12, 0.25)
		const lift = frame.grounded ? 0 : 1 - fallen
		const rise = lift * smoothstep(vy, 0, T.jump)
		const tuck = lift * (1 - smoothstep(Math.abs(vy), 0.7, 5.2))
		const land = smoothstep(frame.landAge, 0, 0.048) - smoothstep(frame.landAge, 0.048, 0.23)
		const run = frame.grounded
			? Math.min(1, Math.hypot(vx, vz) / T.speed) * (1 - fallen) * (1 - dash)
			: 0
		const step = t * 16.5
		const swing = run * Math.sin(step)
		const height =
			0.51 + 0.037 * run * Math.abs(Math.cos(step)) - 0.07 * land - 0.063 * dash + 0.028 * rise
		root.position.set(x, y, z)
		root.rotation.y = yaw
		// Tip around the waist so her face and scarf remain clear of the floor.
		const angle = (fallen * Math.PI) / 2
		figure.rotation.x = angle
		figure.position.set(0, 0.5 * (1 - Math.cos(angle)), 0.08 * Math.sin(angle)).multiplyScalar(size)
		coat.position.y = height
		coat.rotation.set(
			-0.15 * run - 0.31 * dash - 0.21 * release + 0.13 * reach,
			-0.38 * release + 0.18 * reach + 0.095 * swing,
			0.07 * swing,
		)
		coat.scale.set(1 + 0.094 * land, 1 - 0.117 * land, 1 + 0.054 * land)
		coat.updateMatrix()
		head.rotation.set(
			0.31 * pitch - 0.7 * coat.rotation.x - 0.13 * land,
			-0.58 * coat.rotation.y,
			-0.3 * coat.rotation.z,
		)
		const stride = Math.max(T.speed, Math.hypot(vx, vz))
		const dx = (vx * Math.cos(yaw) - vz * Math.sin(yaw)) / stride
		const dz = (vx * Math.sin(yaw) + vz * Math.cos(yaw)) / stride
		for (const { s, boot, leg } of legs) {
			const stridePhase = s * run * Math.cos(step)
			const trailing = rise * (s < 0 ? 0.25 : 0.14) + 0.17 * dash
			const footY = 0.107 + 0.086 * Math.max(0, s * swing) + tuck * (s < 0 ? 0.095 : 0.036)
			boot.position.set(
				s * 0.137 + 0.135 * dx * stridePhase,
				footY,
				-0.023 + 0.171 * dz * stridePhase + trailing,
			)
			boot.rotation.set(-0.53 * rise + 0.25 * swing * s, -s * 0.16, 0)
			leg.position.set((boot.position.x + s * 0.13) / 2, footY + 0.087, boot.position.z * 0.56)
			leg.rotation.x = -trailing * 2
		}
		held.visible = frame.held != null
		const grip = held.visible ? 1 : 0,
			extend = Math.max(reach, release)
		wrist.position.set(
			-0.56 - 0.071 * grip + 0.34 * extend,
			height - 0.045 + 0.171 * grip + extend * (0.206 + pitch * 0.26),
			-0.36 - 0.36 * extend - 0.04 * grip,
		)
		wrist.position.y = lerp(wrist.position.y, 0.46, fallen)
		wrist.rotation.set(
			0.29 + 0.23 * grip - 0.5 * release,
			-0.39 * extend,
			-0.48 - 0.32 * grip + 0.4 * release,
			'YXZ',
		)
		flex(frame.hand ?? fallback)
		cuff.set(0, -0.009, 0.158).applyQuaternion(wrist.quaternion).add(wrist.position)
		sleeve(left, -1, cuff)
		fist.position.set(
			0.386 + 0.16 * release + 0.07 * tuck,
			height - 0.164 + 0.059 * rise,
			-0.142 + 0.178 * swing + 0.16 * release,
		)
		sleeve(right, 1, fist.position)
		scarf(frame, walls)
	}
	return {
		root,
		held,
		draw,
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
