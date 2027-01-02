import * as THREE from 'three'
import { instanceStyle, makeStyleMaterial } from '../../../core/stylepass.js'

// A string of little flags across the head of the stairs down to the Snapper. The rail hides the steps from
// the bridge and from the lodge's porch, so something has to flutter where the road turns. Drawing only: it
// hangs over your head, and balls fly through it.
const FLAGS = 9
const SAG = 0.3
const LONG = 0.42
const DYES = ['gabanBand', 'cream', 'ammo'].map((role) => instanceStyle(role, { flat: false }))
const scratch = new THREE.Object3D()

export function stairPennants(scene, { from, to, y, z, count = FLAGS, start = from }, owned) {
	const own = (o) => (owned.push(o), o)
	const root = new THREE.Group()
	const wide = (to - from) / count
	const height = (u) => y - SAG * 4 * u * (1 - u)
	const line = new THREE.CatmullRomCurve3(
		Array.from(
			{ length: 9 },
			(_, i) => new THREE.Vector3(from + ((to - from) * i) / 8, height(i / 8), z),
		),
	)
	root.add(
		new THREE.Mesh(own(new THREE.TubeGeometry(line, 24, 0.018, 5)), own(makeStyleMaterial('ink'))),
	)
	const shape = new THREE.Shape()
	shape.moveTo(-wide * 0.42, 0)
	shape.lineTo(wide * 0.42, 0)
	shape.lineTo(0, -LONG)
	const cloth = own(new THREE.ExtrudeGeometry(shape, { depth: 0.015, bevelEnabled: false }))
	const mesh = own(new THREE.InstancedMesh(cloth, own(makeStyleMaterial('gabanBand')), count))
	mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
	const anchors = Array.from({ length: count }, (_, i) => {
		const u = (i + 0.5) / count
		mesh.setColorAt(i, DYES[i % DYES.length])
		return { x: from + (to - from) * u, y: height(u) }
	})
	anchors.sort((a, b) => Math.abs(a.x - start) - Math.abs(b.x - start))
	if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
	mesh.boundingSphere = new THREE.Sphere(
		new THREE.Vector3((from + to) / 2, y - (SAG + LONG) / 2, z),
		Math.hypot((to - from) / 2, (SAG + LONG) / 2) + 0.5,
	)
	root.add(mesh)
	scene.add(root)
	function flutter(t) {
		for (let i = 0; i < mesh.count; i++) {
			const a = anchors[i]
			scratch.position.set(a.x, a.y, z)
			scratch.rotation.set(
				0.45 + 0.3 * Math.sin(t * 3.1 - i * 0.7) + 0.12 * Math.sin(t * 7.3 + i),
				// Turned by halves, or they are edge on from the porch.
				(i % 2 ? 0.7 : -0.7) + 0.2 * Math.sin(t * 2.3 - i * 0.5),
				0,
			)
			scratch.updateMatrix()
			mesh.setMatrixAt(i, scratch.matrix)
		}
		mesh.instanceMatrix.needsUpdate = true
	}
	flutter(0)
	return {
		root,
		hang(roles) {
			mesh.count = roles.length
			roles.forEach((role, i) => mesh.setColorAt(i, instanceStyle(role, { flat: false })))
			mesh.instanceColor.needsUpdate = true
		},
		// They stream down the stairs, the way the road goes.
		flutter,
	}
}
