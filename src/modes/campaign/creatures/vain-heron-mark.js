import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { poolDepth } from '../courts/still-water.js'
import { billEnd } from './vain-heron-ball.js'
import { bill } from './vain-heron-poses.js'

// The spot of ink on one side of the vain Heron's bill (vain-heron-spot.js). Add it to his figure before
// the figure is given its reflection, and the spot lies in the water with the rest of him.

const { sin, cos, atan2, hypot } = Math
const { smoothstep: ease, lerp } = THREE.MathUtils

const place = 0.95 // metres along his bill
const size = 0.128 // its radius: wider than the bill is there, to be seen from the edge of the pool
const flank = 0.058 // from the middle of it, there
const RUN = 0.5 // seconds in which clean water carries it to the end
const spread = 1.1 // seconds it lies on the water before it is gone
const gravity = 9.8

export function inkSpot(parent) {
	const geometry = new THREE.SphereGeometry(size, 18, 12)
	const material = makeStyleMaterial('ink', { flat: true })
	const mesh = new THREE.Mesh(geometry, material)
	mesh.rotation.order = 'YXZ'
	mesh.visible = false
	parent.add(mesh)
	let from = null // where it left his bill
	return {
		// `worn` is the side it is on, 1 or -1, and how many seconds ago it was `washed`, if it was.
		draw(pose, worn) {
			mesh.visible = !!worn
			if (!worn) return
			const { side, washed = null } = worn
			if (washed === null || washed < RUN) {
				from = null
				const k = washed === null ? 0 : ease(washed, 0, RUN)
				const { head, tip, turn } = pose
				const at = billEnd(pose, lerp(place, bill, k) - bill)
				const pitch = atan2(head.y - tip.y, hypot(tip.x - head.x, tip.z - head.z))
				const yaw = atan2(tip.x - head.x, tip.z - head.z) + turn
				const out = side * flank * (1 - k)
				mesh.position.set(at.x + out * cos(yaw), at.y, at.z - out * sin(yaw))
				mesh.rotation.set(pitch, yaw, 0)
				mesh.scale.set(lerp(0.5, 0.7, k), lerp(1, 0.85, k), 1)
				return
			}
			from ??= billEnd(pose)
			const falling = washed - RUN
			const y = from.y - 0.5 * gravity * falling * falling
			mesh.rotation.set(0, 0, 0)
			if (y > poolDepth) {
				mesh.position.set(from.x, y, from.z)
				mesh.scale.set(0.7, 1.1, 0.7)
				return
			}
			const lying = falling - Math.sqrt((2 * (from.y - poolDepth)) / gravity)
			mesh.visible = lying < spread
			mesh.position.set(from.x, poolDepth + 0.004, from.z)
			const wide = (1 + 1.4 * ease(lying, 0, 0.3)) * (1 - 0.95 * ease(lying, 0.3, spread))
			mesh.scale.set(wide, 0.06, wide)
		},
		dispose() {
			geometry.dispose()
			material.dispose()
		},
	}
}
