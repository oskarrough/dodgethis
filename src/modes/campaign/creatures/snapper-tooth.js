import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp } from './motion.js'

const { sin, cos, PI } = Math

// A knocked-out tooth, crown up and two roots down, drawn in place of a ball of radius `r`. It is a good
// deal bigger than what it weighs in the rules, so that you know it for a tooth from across the level.
export function toothGeometry(r) {
	const s = new THREE.Shape()
	s.moveTo(-0.62, 0.95)
	s.quadraticCurveTo(-0.3, 1.12, 0, 0.9)
	s.quadraticCurveTo(0.3, 1.12, 0.62, 0.95)
	s.quadraticCurveTo(1.02, 0.62, 0.8, 0.05)
	s.quadraticCurveTo(0.74, -0.62, 0.52, -1.12)
	s.quadraticCurveTo(0.3, -1.3, 0.24, -0.92)
	s.quadraticCurveTo(0.16, -0.32, 0, -0.3)
	s.quadraticCurveTo(-0.16, -0.32, -0.24, -0.92)
	s.quadraticCurveTo(-0.3, -1.3, -0.52, -1.12)
	s.quadraticCurveTo(-0.74, -0.62, -0.8, 0.05)
	s.quadraticCurveTo(-1.02, 0.62, -0.62, 0.95)
	const solid = new THREE.ExtrudeGeometry(s, {
		depth: 0.5,
		curveSegments: 6,
		bevelThickness: 0.2,
		bevelSize: 0.14,
		bevelOffset: -0.06,
		bevelSegments: 3,
	}).translate(0, 0.05, -0.25)
	solid.deleteAttribute('uv')
	solid.deleteAttribute('normal')
	const geo = mergeVertices(solid, 1e-3)
	solid.dispose()
	geo.computeVertexNormals()
	return geo.scale(1.45 * r, 1.45 * r, 1.45 * r)
}

// In the hand it stands up out of your fist, for a white tooth inside a white glove is no tooth at all.
export const heldToothGeometry = (r) =>
	toothGeometry(1.3 * r)
		.rotateY(0.3)
		.rotateZ(-0.2)
		.translate(0, 2 * r, -0.3 * r)

// It flies end over end, and lies on its side once it has come to rest.
export function tumble(mesh, id, { vx, vy, vz }, t, r) {
	if (vx === 0 && vy === 0 && vz === 0) {
		mesh.rotation.set(-PI / 2, 0, id * 1.9)
		mesh.position.y -= 0.45 * r
	} else mesh.rotation.set(t * 15, Math.atan2(vx, vz), 0, 'YXZ')
}

// It breaks on whomever it hits. Drawn from the blow alone, so that a replay runs both ways.
const LIFE = 0.5
const PIECES = 9
export function createSplinters(root, geometry, material) {
	const bursts = Array.from({ length: 2 }, () => {
		const group = new THREE.Group()
		for (let i = 0; i < PIECES; i++) group.add(new THREE.Mesh(geometry, material))
		group.visible = false
		root.add(group)
		return group
	})
	return (effects) => {
		let used = 0
		for (const { fact, age } of effects) {
			if (!fact.tooth || age > LIFE || used === bursts.length) continue
			const group = bursts[used++]
			group.position.set(fact.x, fact.y, fact.z)
			group.children.forEach((piece, i) => {
				const a = i * 2.4
				const out = (1.6 + (i % 3)) * age
				piece.position.set(
					sin(a) * out - 1.5 * fact.push.x * age,
					(1.2 + (i % 4)) * age - 5 * age * age,
					cos(a) * out - 1.5 * fact.push.z * age,
				)
				piece.rotation.set(a + 13 * age, 2 * a, a - 9 * age)
				piece.scale.setScalar(0.75 * clamp((LIFE - age) / 0.25))
			})
		}
		for (const [i, group] of bursts.entries()) group.visible = i < used
	}
}
