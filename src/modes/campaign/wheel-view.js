import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../core/stylepass.js'
import { wallGlaze } from './courts/light.js'
import { wheelAngle, wheelWalls } from './wheel.js'

const rad = Math.PI / 180
// A shape drawn on the floor's plan turns to face up with its bearings kept: 0 is +z, 90 is +x.
const arcAt = (bearing) => bearing * rad - Math.PI / 2

// A curved stretch with rounded ends, exactly as wide as the posts that stand in for it.
function curvedWall({ from, to, bottom, height }, ring, thick, cuts = { curveSegments: 40 }) {
	const half = thick / 2
	const shape = new THREE.Shape()
	const a = arcAt(from),
		b = arcAt(to)
	shape.absarc(0, 0, ring + half, a, b, false)
	shape.absarc(Math.cos(b) * ring, Math.sin(b) * ring, half, b, b + Math.PI, false)
	shape.absarc(0, 0, ring - half, b, a, true)
	shape.absarc(Math.cos(a) * ring, Math.sin(a) * ring, half, a + Math.PI, a + 2 * Math.PI, false)
	return new THREE.ExtrudeGeometry(shape, {
		depth: height - bottom,
		bevelEnabled: false,
		...cuts,
	})
		.rotateX(-Math.PI / 2)
		.translate(0, bottom, 0)
}

// The turning floor and the pot on it. A pale path runs out through each window, so you can see
// how far it still has to travel before it points at somebody.
export function addWheel(parent, keep, wheel) {
	const { x, z, r, ring, thick, windows, coat, bend } = wheel
	const group = new THREE.Group()
	group.name = 'wheel'
	group.position.set(x, 0, z)
	parent.add(group)

	const flat = (role) => keep(makeStyleMaterial(role, { flat: true }))
	const clay = flat('terracotta'),
		pale = flat('sand'),
		groove = flat('driftwood')
	const paint = (geometry, material, y) => {
		const mesh = new THREE.Mesh(keep(geometry.rotateX(-Math.PI / 2).translate(0, y, 0)), material)
		group.add(mesh)
	}
	paint(new THREE.CircleGeometry(r, 96), clay, 0.02)
	for (const at of [1.2, 2.4, r - 0.12].filter((at) => at < r))
		paint(new THREE.RingGeometry(at - 0.03, at + 0.03, 96), groove, 0.028)
	for (const { at, wide } of windows)
		paint(
			new THREE.RingGeometry(0.9, r - 0.2, 24, 1, arcAt(at - wide / 8), (wide / 4) * rad),
			pale,
			0.034,
		)

	const wash = coat ? null : keep(wallGlaze(clay.uniforms.uLightDir))
	const body = coat ? keep(coat) : pale // its own paint, or bare clay
	for (const wall of wheelWalls(wheel)) {
		// A pot with an outline of its own (`bend`) needs rows to bend at.
		const rows = { curveSegments: 14, steps: Math.ceil((wall.height - wall.bottom) / 0.12) }
		const geometry = keep(
			bend ? bend(curvedWall(wall, ring, thick, rows), wall, ring) : curvedWall(wall, ring, thick),
		)
		group.add(new THREE.Mesh(geometry, body))
		if (!wash) continue
		const glaze = new THREE.Mesh(geometry, wash)
		glaze.layers.set(FORWARD_LAYER)
		glaze.renderOrder = -5
		group.add(glaze)
	}

	return (t) => {
		group.rotation.y = wheelAngle(wheel, t)
	}
}
