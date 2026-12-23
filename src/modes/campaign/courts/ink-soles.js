import * as THREE from 'three'
import { PALETTE } from '../../../core/style.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'

// Draw in centimetres, with the toe towards the top of the page.
function cut(shapes) {
	return new THREE.ShapeGeometry(shapes, 6).scale(0.01, 0.01, 1).rotateX(-Math.PI / 2)
}

function drop(x, y, w, h) {
	const shape = new THREE.Shape()
	shape.absellipse(x, y, w, h, 0, Math.PI * 2)
	return shape
}

// Salvia's round right boot. The leather misses the stone under the arch,
// and a chip out of the outer edge leaves a little sliver of bare paving.
function boot() {
	const toe = new THREE.Shape()
	toe.moveTo(-8, 3)
	toe.bezierCurveTo(-11, 12, -3, 16, 4, 13)
	toe.quadraticCurveTo(9, 11, 9, 6)
	toe.lineTo(5, 5)
	toe.lineTo(9, 4.5)
	toe.lineTo(7, -2)
	toe.lineTo(-3, -1)
	toe.quadraticCurveTo(-4, 2, -8, 3)
	const heel = new THREE.Shape()
	heel.moveTo(-5, -4)
	heel.lineTo(7, -5)
	heel.bezierCurveTo(9, -17, -9, -16, -5, -4)
	return cut([toe, heel, drop(9, -4, 0.7, 1.1)])
}

function spill() {
	const pool = new THREE.Shape()
	pool.moveTo(-24, -4)
	pool.bezierCurveTo(-26, 19, 5, 9, 17, 18)
	pool.bezierCurveTo(35, 29, 49, 12, 31, 7)
	pool.bezierCurveTo(19, 3, 31, -7, 20, -12)
	pool.bezierCurveTo(9, -17, 24, -26, 8, -27)
	pool.bezierCurveTo(-5, -28, 1, -12, -13, -16)
	pool.quadraticCurveTo(-35, -24, -24, -4)
	return cut([pool, drop(31, -6, 3, 2), drop(36, -9, 1, 1), drop(6, -33, 2, 2.5)])
}

export function addInkSoles(group, own, forms, x, y, z) {
	const root = new THREE.Group()
	root.name = 'ink-soles'
	group.add(root)
	const ink = new THREE.Color(PALETTE.ink).multiplyScalar(0.45)
	function mark(geometry, color, order) {
		const material = own(
			new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
		)
		const mesh = new THREE.Mesh(geometry, material)
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = order
		mesh.position.set(x, y + 0.002, z)
		root.add(mesh)
		return mesh
	}
	mark(own(spill()), ink, 0)
	const glint = own(cut([drop(9, -24, 4, 0.8), drop(15, -23, 1, 0.8), drop(31, -7, 1.4, 0.5)]))
	mark(glint, PALETTE.cream, 1).material.opacity = 0.7

	const sole = own(boot())
	const prints = Array.from({ length: 14 }, () => {
		const mesh = mark(sole, ink, 2)
		mesh.visible = false
		return { mesh, strength: 0, born: 0 }
	})
	const paving = forms.filter((f) => f.clay === 'slate' && f.top === y)
	const steps = 8
	let next = 0
	function stamp(p, side, t, strength) {
		// Her toes turn out even when she backs away.
		const u = p.x + side * 0.12 * Math.cos(p.yaw)
		const v = p.z - side * 0.12 * Math.sin(p.yaw)
		// Keep the entire boot on one flat face, clear of the rounded lip.
		const supported = paving.some((f) => {
			const inset = f.bevel + 0.16
			return Math.abs(u - f.x) < f.w / 2 - inset && Math.abs(v - f.z) < f.d / 2 - inset
		})
		if (!supported) return false
		const print = prints[next]
		next = (next + 1) % prints.length
		print.born = t
		print.strength = strength
		const { mesh } = print
		mesh.position.set(u, y + 0.002, v)
		mesh.rotation.y = p.yaw - side * 0.16
		mesh.scale.x = side
		mesh.material.opacity = strength
		mesh.visible = true
		return true
	}

	let remaining = 0,
		dryAt = 0,
		foot = -1,
		airborne = false
	let lastX, lastZ
	function draw(t, p) {
		for (const { mesh, born, strength } of prints) {
			if (!mesh.visible) continue
			mesh.material.opacity = strength * (1 - THREE.MathUtils.smoothstep(t - born, 3, 5))
			mesh.visible = mesh.material.opacity > 0
		}
		if (!p) return
		if (p.grounded && p.y === y && Math.hypot(p.x - x, p.z - z) < 0.45) {
			remaining = steps
			dryAt = t + 5
			lastX = x
			lastZ = z
			airborne = false
			return
		}
		if (!remaining || t > dryAt) return
		if (!p.grounded) {
			airborne = true
			return
		}
		if (!airborne && Math.hypot(p.x - lastX, p.z - lastZ) < 0.56) return
		if (p.y === y) {
			if (airborne) stamp(p, -foot, t, remaining / steps)
			if (stamp(p, foot, t, remaining / steps)) foot = -foot
		}
		lastX = p.x
		lastZ = p.z
		airborne = false
		remaining--
	}
	return { root, draw }
}
