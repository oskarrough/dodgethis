import * as THREE from 'three'
import { makeStyleMaterial } from '../stylepass.js'
import { createGlove } from './glove.js'
import { createScarf } from './scarf.js'

const { lerp } = THREE.MathUtils
const up = new THREE.Vector3(0, 1, 0)
const oval = (w, h, d) => new THREE.IcosahedronGeometry(1, 1).scale(w, h, d)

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
	// A print runs up the cloth by height, not by how many rings it was turned from.
	const { position, uv } = shell.attributes
	for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) / 1.04)
	return shell.scale(0.65, 0.62, 0.63)
}
function hood() {
	const cone = new THREE.ConeGeometry(0.52, 0.86, 8).toNonIndexed()
	// Measure each side from the back seam. The two edges meet at the tip.
	const { position, uv } = cone.attributes
	for (let i = 0; i < position.count; i += 3) {
		const side = uv.getX(i) >= 0.5 ? 1 : 0
		for (let j = i; j < i + 3; j++) {
			if (position.getY(j) > 0) {
				position.setXYZ(j, 0, position.getY(j), -0.3)
				uv.setX(j, 0)
			} else if (cone.attributes.normal.getY(j) < 0) uv.setXY(j, 0, 0)
			else uv.setX(j, uv.getX(j) - side)
		}
	}
	cone.computeVertexNormals()
	return cone.scale(0.86, 0.81, 0.86)
}

// The traveller stands at the origin facing -Z. Each caller owns the materials
// and supplies a pose, in the figure's units, rather than a game clock or unit.
// An `outfit` changes only what she wears: materials for hood, tunic and sleeves, how
// far the hem is taken up, how the scarf hangs, and a pair of boots.
export function createTraveller(own, { size = 1, patch, outfit } = {}) {
	const root = new THREE.Group()
	root.name = 'traveller'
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
	const hem = outfit?.hem ?? 0
	const body = part(coat, skirt(), outfit?.tunic ?? linen, 0, -0.36 + hem)
	body.scale.y = 1 - hem / 0.645
	if (!outfit) part(coat, new THREE.CylinderGeometry(0.333, 0.312, 0.057, 10), leather, 0, -0.302)
	head.position.set(0, 0.24, 0)
	part(head, hood(), outfit?.hood ?? sage, 0, 0.347, 0.017)
	// The slit is set into the shade of the hood. Two warm strokes keep her
	// deadpan at a distance, even when the brim dips to cushion a landing.
	part(head, oval(0.249, 0.145, 0.104), shadow, 0, 0.119, -0.351)
	for (const s of [-1, 1])
		part(head, oval(0.029, 0.062, 0.024), cream, s * 0.09, 0.105, -0.444).rotation.z = s * 0.1
	const scarf = createScarf(root, coat, own, sage.uniforms.uLightDir, outfit?.scarf)
	const legs = [-1, 1].map((s) => {
		const boot = outfit?.boot() ?? part(figure, oval(0.119, 0.113, 0.165), leather)
		figure.add(boot)
		const leg = part(figure, oval(0.082, 0.155, 0.083), sage)
		return { s, boot, leg }
	})

	// Mirror only the glove. Anything held in the hand attaches to the wrist.
	const wrist = new THREE.Group()
	figure.add(wrist)
	const { palm, flex } = createGlove(own, patch)
	palm.scale.set(-2.18, 2.18, 2.18)
	wrist.add(palm)
	const fist = part(figure, oval(0.115, 0.123, 0.124), linen)
	part(fist, oval(0.055, 0.056, 0.08), linen, -0.083, 0.03, -0.043)
	const left = part(figure, new THREE.CylinderGeometry(0.14, 0.115, 1, 10), outfit?.sleeve ?? sage)
	const right = part(figure, new THREE.CylinderGeometry(0.11, 0.097, 1, 10), outfit?.sleeve ?? sage)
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
	let relaxed = false
	function pose(
		t,
		{
			run = 0,
			dx = 0,
			dz = 0,
			rise = 0,
			tuck = 0,
			land = 0,
			dash = 0,
			fallen = 0,
			pitch = 0,
			grip = 0,
			reach = 0,
			release = 0,
			hand = fallback,
			lean = 0,
			roll = 0,
			breath = 0, // -1 to 1, out to in; it never moves the glove or what it holds
			lift = 0,
			fistLift = 0,
			pull = 0,
			tilt = 0,
			trail = {},
		} = {},
	) {
		const step = t * 16.5
		const swing = run * Math.sin(step)
		const height =
			0.51 + 0.037 * run * Math.abs(Math.cos(step)) - 0.07 * land - 0.063 * dash + 0.028 * rise
		// Tip around the waist so her face and scarf remain clear of the floor.
		const angle = (fallen * Math.PI) / 2
		figure.rotation.x = angle
		figure.position.set(0, 0.5 * (1 - Math.cos(angle)), 0.08 * Math.sin(angle)).multiplyScalar(size)
		coat.position.y = height
		// Lean from the waist on a cast. Her boots stay planted and the glove
		// follows its own arc rather than dipping through the floor.
		const bow = -0.15 * run - 0.31 * dash - 0.21 * release + 0.13 * reach
		const sway = 0.07 * swing
		coat.rotation.set(bow + lean, -0.38 * release + 0.18 * reach + 0.095 * swing, sway + roll)
		coat.scale.set(
			1 + 0.094 * land + 0.012 * breath,
			1 - 0.117 * land + 0.012 * breath,
			1 + 0.054 * land + 0.018 * breath,
		)
		coat.updateMatrix()
		head.rotation.set(
			0.31 * pitch - 0.7 * bow - 0.13 * land + 0.02 * breath,
			-0.58 * coat.rotation.y,
			-0.3 * sway,
		)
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
		const extend = Math.max(reach, release)
		wrist.position.set(
			-0.56 - 0.071 * grip + 0.34 * extend,
			height - 0.045 + 0.171 * grip + extend * (0.206 + pitch * 0.26) + lift,
			-0.36 - 0.36 * extend - 0.04 * grip + pull,
		)
		wrist.position.y = lerp(wrist.position.y, 0.46, fallen)
		wrist.rotation.set(
			0.29 + 0.23 * grip - 0.5 * release,
			-0.39 * extend,
			-0.48 - 0.32 * grip + 0.4 * release + tilt,
			'YXZ',
		)
		if (hand !== fallback || !relaxed) flex(hand)
		relaxed = hand === fallback
		cuff.set(0, -0.009, 0.158).applyQuaternion(wrist.quaternion).add(wrist.position)
		sleeve(left, -1, cuff)
		fist.position.set(
			0.386 + 0.16 * release + 0.07 * tuck,
			height - 0.164 + 0.059 * rise + fistLift + 0.012 * breath,
			-0.142 + 0.178 * swing + 0.16 * release,
		)
		sleeve(right, 1, fist.position)
		scarf(t, trail)
	}
	return { root, body, wrist, pose }
}
