import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import T from './jars-tune.js'

// A jar you can read from the floor: a faceted clay belly in three staves, a sand lip, a dark mouth,
// and two small eyes under an ink brow on the side that faces you (+z). Tinaja is fat and low;
// Botijo is thin and tall, with the spout he spits from and a ring handle. `crack(k)` splits the
// staves outward and lays them down, from whole (0) to lying in pieces (1).
const PROFILES = {
	tinaja: [
		[0.01, 0],
		[0.72, 0],
		[1.08, 0.35],
		[1.2, 0.82],
		[1.1, 1.28],
		[0.78, 1.6],
		[0.58, 1.74],
		[0.66, 1.84],
		[0.6, 1.94],
	],
	botijo: [
		[0.01, 0],
		[0.46, 0],
		[0.74, 0.42],
		[0.82, 1.0],
		[0.66, 1.6],
		[0.36, 2.0],
		[0.28, 2.28],
		[0.36, 2.38],
		[0.3, 2.46],
	],
}
const STAVES = 3
const SIDES = 10

export function jarFigure(id) {
	const root = new THREE.Group()
	const owned = []
	const material = (role, flat = false) => {
		const m = makeStyleMaterial(role, { flat })
		owned.push(m)
		return m
	}
	const clay = material('terracotta')
	const sand = material('sand')
	const ink = material('ink', true)
	const eye = material('cream', true)
	const hole = material('hole', true)
	const add = (geometry, mat, parent = root) => {
		owned.push(geometry)
		const mesh = new THREE.Mesh(geometry, mat)
		parent.add(mesh)
		return mesh
	}
	const profile = PROFILES[id].map(([r, y]) => new THREE.Vector2(r, y))
	const top = profile.at(-1).y
	const belly = Math.max(...profile.map((p) => p.x))
	const staves = []
	for (let i = 0; i < STAVES; i++) {
		const stave = new THREE.Group()
		const span = (Math.PI * 2) / STAVES
		const start = i * span - span / 2 // the first stave is centred on the face, so no seam crosses it
		add(new THREE.LatheGeometry(profile, SIDES / STAVES + 1, start, span - 0.03), clay, stave)
		stave.userData.angle = start + span / 2
		root.add(stave)
		staves.push(stave)
	}
	// The lip, the mouth and the face ride on the stave that faces you, so they fall with it.
	const front = staves[0]
	const lipR = profile.at(-2).x
	// The pale lip is a target seen from below, not just a hole seen from above.
	add(new THREE.CylinderGeometry(lipR, lipR * 0.95, 0.19, SIDES), eye).position.y = top - 0.075
	add(new THREE.CircleGeometry(lipR * 0.78, SIDES).rotateX(-Math.PI / 2), hole).position.y =
		top + 0.03
	const faceY = id === 'botijo' ? 1.45 : 1.12
	const faceR = id === 'botijo' ? 0.74 : 1.17
	const face = new THREE.Group()
	face.position.set(0, faceY, faceR)
	face.rotation.x = -0.12
	front.add(face)
	add(new THREE.BoxGeometry(belly * 0.85, 0.11, 0.06), ink, face).position.set(0, 0.12, 0)
	for (const side of [-1, 1])
		add(new THREE.BoxGeometry(0.16, 0.09, 0.05), eye, face).position.set(
			side * belly * 0.24,
			-0.02,
			0.01,
		)
	if (id === 'botijo') {
		// The spout leans out toward you; the ring handle stands over the mouth.
		const spout = add(new THREE.CylinderGeometry(0.09, 0.17, 0.8, 6), sand, front)
		spout.position.set(0.3, 1.85, 0.45)
		spout.rotation.set(0.9, 0, -0.35)
		const lip = new THREE.Group()
		lip.position.set(T.spout.x, T.spout.y, T.spout.z)
		lip.rotation.copy(spout.rotation)
		front.add(lip)
		add(new THREE.CylinderGeometry(T.spout.radius, 0.14, 0.16, 8), eye, lip)
		add(new THREE.CircleGeometry(0.15, 8).rotateX(-Math.PI / 2), hole, lip).position.y = 0.082
		const handle = add(new THREE.TorusGeometry(0.32, 0.07, 5, 10, Math.PI), clay)
		handle.position.y = top + 0.05
	} else {
		// A band of ink round Tinaja's shoulder, the potter's one flourish.
		add(new THREE.CylinderGeometry(1.13, 1.17, 0.07, SIDES), ink).position.y = 1.32
	}
	// A forked ink fracture follows the two front facets below the eyes.
	const fracture = new THREE.Group()
	front.add(fracture)
	function seam(points) {
		let from
		for (const [x, y] of points) {
			const i = profile.findIndex((p) => p.y >= y)
			const a = profile[i - 1],
				b = profile[i]
			const radius = THREE.MathUtils.lerp(a.x, b.x, (y - a.y) / (b.y - a.y))
			const to = new THREE.Vector3(x, y, radius - Math.abs(x) * 0.25 + 0.012)
			if (from) {
				const line = add(
					new THREE.CylinderGeometry(0.027, 0.042, from.distanceTo(to) + 0.04, 5),
					ink,
					fracture,
				)
				line.position.lerpVectors(from, to, 0.5)
				line.quaternion.setFromUnitVectors(
					new THREE.Vector3(0, 1, 0),
					to.clone().sub(from).normalize(),
				)
			}
			from = to
		}
	}
	seam([
		[-0.22, faceY - 0.14],
		[0.06, 0.76],
		[-0.12, 0.61],
		[0.13, 0.39],
		[-0.04, 0.12],
	])
	seam([
		[-0.12, 0.61],
		[-0.34, 0.58],
		[-0.43, 0.41],
	])
	const loose = root.children.filter((c) => !staves.includes(c))
	return {
		root,
		fracture,
		mouth: top,
		crack(k) {
			for (const stave of staves) {
				const a = stave.userData.angle
				stave.position.set(Math.sin(a) * k * 0.9, -k * 0.15, Math.cos(a) * k * 0.9)
				stave.rotation.set(Math.cos(a) * k * 1.35, 0, -Math.sin(a) * k * 1.35)
			}
			for (const part of loose) part.visible = k === 0
		},
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
