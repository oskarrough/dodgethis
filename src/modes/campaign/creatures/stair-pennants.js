import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'

// A string of little flags across the head of the stairs down to the Snapper. The rail hides the steps from
// the bridge and from the lodge's porch, so something has to flutter where the road turns. Drawing only: it
// hangs over your head, and balls fly through it.
const FLAGS = 9
const SAG = 0.3
const LONG = 0.42

export function stairPennants(scene, { from, to, y, z, count = FLAGS }, owned) {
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
	const dyes = ['gabanBand', 'cream', 'ammo'].map((role) => own(makeStyleMaterial(role)))
	const flags = Array.from({ length: count }, (_, i) => {
		const flag = new THREE.Mesh(cloth, dyes[i % dyes.length])
		const u = (i + 0.5) / count
		flag.position.set(from + (to - from) * u, height(u), z)
		root.add(flag)
		return flag
	})
	scene.add(root)
	return {
		root,
		// They stream down the stairs, the way the road goes.
		flutter(t) {
			flags.forEach((flag, i) => {
				flag.rotation.x = 0.45 + 0.3 * Math.sin(t * 3.1 - i * 0.7) + 0.12 * Math.sin(t * 7.3 + i)
				// Turned by halves, or they are edge on from the porch.
				flag.rotation.y = (i % 2 ? 0.7 : -0.7) + 0.2 * Math.sin(t * 2.3 - i * 0.5)
			})
		},
	}
}
