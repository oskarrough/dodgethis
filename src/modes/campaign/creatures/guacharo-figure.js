import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'

// The guácharo, after a child's pencil drawing marked "rare" and "fly": a round shaggy dark thing with a
// forked horn sweeping up from each side, slit eyes, a small mouth of zigzag teeth and a ragged fringe.
// The horns are its wings. This is only the figure; guacharo.js flies it. It faces +z.

export const R = 0.6 // metres from its middle to its hide
const sides = [-1, 1]

// The lengths of the fringe from one flank round the front to the other, as uneven as they were drawn.
const RAGS = [0.42, 0.62, 0.4, 0.78, 0.5, 0.88, 0.46, 0.72, 0.4, 0.66, 0.38]

// A horn from the shoulder at x = 0: a long blade curving up to a point, and a second point forking off
// its inner side.
function horn() {
	const s = new THREE.Shape()
	s.moveTo(-0.08, -0.1)
	s.quadraticCurveTo(0.62, 0.02, 0.8, 1)
	s.quadraticCurveTo(0.68, 0.66, 0.5, 0.52)
	s.quadraticCurveTo(0.33, 0.76, 0.26, 1.16)
	s.quadraticCurveTo(0.1, 0.7, 0.24, 0.32)
	s.quadraticCurveTo(0.12, 0.17, -0.08, 0.13)
	return new THREE.ExtrudeGeometry(s, {
		depth: 0.05,
		bevelThickness: 0.025,
		bevelSize: 0.02,
		bevelSegments: 1,
		curveSegments: 8,
	}).translate(0, 0, -0.025)
}

// A lock of hide lying on the ball of its body, tip down, round by `a` from the face and up by `b`.
function lock(a, b, length, width) {
	const g = new THREE.ConeGeometry(width, length, 4)
	g.scale(1, 1, 0.45)
	const out = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b))
	const down = new THREE.Vector3(0, -1, 0).addScaledVector(out, out.y + 0.42).normalize()
	const across = new THREE.Vector3().crossVectors(out, down).normalize()
	const face = new THREE.Vector3().crossVectors(across, down).normalize()
	g.applyMatrix4(new THREE.Matrix4().makeBasis(across.negate(), down, face))
	return g.translate(out.x * R, out.y * R, out.z * R)
}

function hide() {
	const pieces = [new THREE.SphereGeometry(R, 20, 14)]
	for (const [b, count] of [
		[1.15, 6],
		[0.72, 11],
		[0.25, 14],
		[-0.22, 14],
	])
		for (let i = 0; i < count; i++) {
			const a = ((i + (b * 7) / 3) / count) * Math.PI * 2
			const off = Math.atan2(Math.sin(a), Math.cos(a))
			// The face stays clear of it.
			if (Math.abs(off) < (b > 1 ? 0.3 : 0.95)) continue
			pieces.push(lock(a, b, 0.3 + 0.07 * Math.sin(i * 5 + b * 9), 0.1))
		}
	return mergeGeometries(pieces.map((g) => (g.index ? g.toNonIndexed() : g)))
}

// Three crooked hairs, between the eyes and at the sides of them.
const curl = (x, h) =>
	new THREE.TubeGeometry(
		new THREE.CatmullRomCurve3(
			[0, 1, 2, 3, 4].map((i) => {
				const y = 0.32 - i * h
				const at = x + (i % 2 ? 0.028 : -0.02)
				return new THREE.Vector3(at, y, Math.sqrt(R * R - at * at - y * y) + 0.012)
			}),
		),
		12,
		0.011,
		4,
	)

export function guacharoFigure() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat = false) =>
		(materials[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const part = (geometry, role, parent, x = 0, y = 0, z = 0, flat = false) => {
		const mesh = new THREE.Mesh(own(geometry), material(role, flat))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}

	const root = new THREE.Group()
	root.name = 'guacharo'
	const body = new THREE.Group()
	root.add(body)
	const dark = new THREE.Group() // all of it but the eyes, which open first
	body.add(dark)
	part(hide(), 'enamelDusk', dark)
	for (const g of [curl(0, 0.07), curl(-0.43, 0.06), curl(0.43, 0.06)]) part(g, 'ink', dark)

	const disc = (r, depth) => new THREE.CylinderGeometry(r, r, depth, 24).rotateX(Math.PI / 2)
	const eyes = sides.map((side) => {
		const eye = new THREE.Group()
		eye.position.set(side * 0.225, 0.17, 0.53)
		eye.rotation.set(-0.16, side * 0.28, 0)
		body.add(eye)
		part(disc(0.178, 0.05), 'ink', eye, 0, 0, 0, true)
		part(disc(0.155, 0.02), 'eye', eye, 0, 0, 0.025, true)
		const slit = part(disc(0.1, 0.012), 'ink', eye, 0, 0, 0.038, true)
		return { side, eye, slit }
	})

	// Its mouth is a dark pod with the teeth hung in a zigzag, lit from behind when your ball is in there.
	const mouth = new THREE.Group()
	mouth.position.set(0, -0.17, 0.555)
	mouth.rotation.x = 0.22
	dark.add(mouth)
	const pod = new THREE.Shape()
		.moveTo(-0.25, 0.07)
		.quadraticCurveTo(0, 0.1, 0.25, 0.07)
		.quadraticCurveTo(0.17, -0.12, 0, -0.13)
		.quadraticCurveTo(-0.17, -0.12, -0.25, 0.07)
	const slab = (shape, depth) =>
		new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
	part(slab(pod, 0.05), 'ink', mouth, 0, 0, 0, true).scale.set(1.12, 1.16, 1)
	const inside = own(makeStyleMaterial('hole', { flat: true }))
	const throat = new THREE.Mesh(own(slab(pod, 0.012)), inside)
	throat.position.z = 0.05
	mouth.add(throat)
	const saw = new THREE.Shape().moveTo(-0.23, 0.068)
	const TEETH = 5
	for (let i = 0; i < TEETH; i++) {
		const x = -0.2 + (0.4 * (i + 0.5)) / TEETH
		saw.lineTo(x, -0.03 - 0.035 * (i % 2)).lineTo(x + 0.2 / TEETH, 0.045)
	}
	saw.lineTo(0.23, 0.068).quadraticCurveTo(0, 0.095, -0.23, 0.068)
	const teeth = part(slab(saw, 0.02), 'cream', mouth, 0, 0, 0.062, true)

	const cheeks = sides.map((side) => {
		const cheek = part(
			new THREE.SphereGeometry(0.2, 12, 9),
			'enamelDusk',
			dark,
			side * 0.31,
			-0.17,
			0.37,
		)
		return { side, cheek }
	})
	// Where the hide is thin the Ball shows through it.
	const shine = part(
		mergeGeometries(
			[-0.95, -0.72, 0.72, 0.95, -0.28, 0.28, 0].map((a, i) => {
				const b = i < 4 ? -0.24 - 0.1 * (i % 2) : -0.78
				const g = new THREE.OctahedronGeometry(0.05)
				g.scale(0.55, 2, 0.5).rotateX(-b).rotateY(a)
				const r = i < 4 ? R + 0.035 : R
				return g.translate(
					Math.sin(a) * Math.cos(b) * r,
					Math.sin(b) * r,
					Math.cos(a) * Math.cos(b) * r,
				)
			}),
		),
		'ammo',
		dark,
		0,
		0,
		0,
		true,
	)

	const wings = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * R * 0.9, 0.02, -0.02)
		shoulder.scale.x = side
		dark.add(shoulder)
		part(horn(), 'sand', shoulder)
		return { side, shoulder }
	})

	const rags = RAGS.map((length, i) => {
		const a = -1.5 + (3 * i) / (RAGS.length - 1)
		const hinge = new THREE.Group()
		const r = R * 0.8
		hinge.position.set(Math.sin(a) * r, -0.3 - 0.07 * Math.cos(a), Math.cos(a) * r)
		hinge.rotation.y = a
		dark.add(hinge)
		const rag = new THREE.ConeGeometry(0.15, length, 4)
		rag.rotateX(Math.PI).scale(1, 1, 0.4)
		rag.translate(0, 0.1 - length / 2, 0)
		part(rag, i % 2 ? 'enamelDusk' : 'enamelViolet', hinge)
		return { hinge, a, i }
	})

	return {
		root,
		// Where a ball sits in its mouth, in the scene.
		bite: (out) => body.localToWorld(out.set(0, -0.12, 0.15)),
		// `open` is the eyes, `gaze` where the slits look, `gape` the mouth, `full` your ball in its cheeks,
		// `beat` the wings from 0 (as drawn, swept up) to 1 (pressed down), `shrug` its shoulders,
		// `drift` how the fringe trails, forward and across. `body` false leaves only the eyes.
		draw({
			t = 0,
			open = 1,
			gaze = [0, 0],
			gape = 0,
			full = 0,
			beat = 0,
			shrug = 0,
			drift = [0, 0],
			body: whole = true,
		} = {}) {
			dark.visible = whole
			for (const { eye, slit } of eyes) {
				eye.visible = open > 0.02
				eye.scale.set(1, Math.max(0.04, open), 1)
				slit.scale.set(0.27 + 0.2 * gape, 1.18, 1)
				slit.position.x = gaze[0] * 0.075
				slit.position.y = gaze[1] * 0.035
			}
			mouth.scale.set(1 + 0.12 * gape + 0.15 * full, 1 + 1.1 * gape, 1)
			teeth.scale.y = 1 / (1 + 0.6 * gape)
			inside.uniforms.uStyleId.value = styleId(full > 0.5 ? 'ammo' : 'hole')
			for (const { side, cheek } of cheeks) {
				cheek.scale.setScalar(0.7 + 0.5 * full)
				cheek.position.x = side * (0.31 + 0.06 * full)
			}
			shine.visible = full > 0.5
			shine.scale.setScalar(1 + 0.02 * Math.sin(t * 9))
			for (const { side, shoulder } of wings) {
				shoulder.rotation.z = side * (0.35 * shrug - 1.05 * beat)
				shoulder.position.y = 0.02 + 0.16 * shrug
			}
			for (const { hinge, i } of rags) {
				hinge.rotation.x = drift[0] + 0.1 * Math.sin(t * 5 + i * 1.7) - 0.12
				hinge.rotation.z = drift[1] + 0.07 * Math.sin(t * 4 + i * 2.3)
			}
			body.scale.set(1 + 0.08 * full, 1 + 0.03 * full - 0.06 * shrug, 1 + 0.08 * full)
		},
		dispose: () => {
			for (const thing of owned) thing.dispose()
		},
	}
}
