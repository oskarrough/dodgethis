import * as THREE from 'three'
import { PALETTE } from '../../../core/style.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { createStoneMarks } from '../stone-marks.js'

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

export function addInkSoles(group, own, forms, x, y, z, bells) {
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
	const onPaving = (u, v, lip) =>
		paving.some((f) => {
			const inset = f.bevel + lip
			return Math.abs(u - f.x) < f.w / 2 - inset && Math.abs(v - f.z) < f.d / 2 - inset
		})
	const steps = 8
	let next = 0
	function stamp(p, side, t, strength) {
		// Her toes turn out even when she backs away.
		const u = p.x + side * 0.12 * Math.cos(p.yaw)
		const v = p.z - side * 0.12 * Math.sin(p.yaw)
		// Keep the entire boot on one flat face, clear of the rounded lip.
		if (!onPaving(u, v, 0.16)) return false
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

	const paved = (fact) => Math.abs(fact.y - y) < 0.01 && onPaving(fact.x, fact.z, 0)
	const inkBall = dipBall(root, own, ink, x, y, z, bells, paved)
	let remaining = 0,
		dryAt = 0,
		foot = -1,
		airborne = false
	let lastX,
		lastZ,
		inPool = false
	function draw(t, p) {
		bells.draw(t)
		for (const { mesh, born, strength } of prints) {
			if (!mesh.visible) continue
			mesh.material.opacity = strength * (1 - THREE.MathUtils.smoothstep(t - born, 3, 5))
			mesh.visible = mesh.material.opacity > 0
		}
		if (!p) return
		const down = p.grounded && p.y === y
		const pool = down && Math.hypot(p.x - x, p.z - z) < 0.45
		if (pool && !inPool) bells.shake(p, 0.33)
		inPool = pool
		const blot = pool ? 1 : down && t < inkBall.wetUntil && inkBall.tread(p, t)
		if (blot) {
			// A paler splat wets her soles for fewer steps.
			remaining = Math.max(t > dryAt ? 0 : remaining, Math.round(steps * blot))
			dryAt = t + 5
			lastX = pool ? x : p.x
			lastZ = pool ? z : p.z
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
	return { root, draw, settle: bells.settle, inkBall }
}

function dipBall(root, own, ink, x, y, z, bells, paved) {
	// One ragged dip over the crown. The ball changes size and identity on recall,
	// but the same stain goes back into her hand with it.
	const cap = own(new THREE.SphereGeometry(1, 36, 8, 0, Math.PI * 2, 0, 1))
	const points = cap.attributes.position
	const v = new THREE.Vector3()
	for (let i = 0; i < points.count; i++) {
		v.fromBufferAttribute(points, i)
		const a = Math.atan2(v.z, v.x)
		v.y += (1 - v.y) * (0.27 * Math.sin(5 * a) + 0.16 * Math.cos(9 * a))
		v.normalize()
		points.setXYZ(i, v.x, v.y, v.z)
	}
	const stain = new THREE.Mesh(cap, own(new THREE.MeshBasicMaterial({ color: ink })))
	stain.layers.set(FORWARD_LAYER)
	const stone = createStoneMarks(root, own)
	const stamps = []
	let coats = 0,
		shot = null
	return {
		// Whether the ball would leave a mark on anybody it brushed past.
		wet: () => coats > 0,
		soak: () => (coats = 5),
		wetUntil: 0,
		tell(fact, onStone, t) {
			if (fact.kind === 'throw') shot = coats ? fact.ball : null
			if (fact.kind === 'bounce' && Math.hypot(fact.x - x, fact.y - y, fact.z - z) < 0.52) {
				bells.shake(fact, 0.68)
				coats = 5
				shot = null
			}
			// Only the aimed blow prints. No trail of stray dots from the ricochets.
			if (fact.ball !== shot || (fact.kind !== 'wall' && fact.kind !== 'bounce')) return
			shot = null
			const wet = fact.kind === 'bounce' && paved(fact)
			if (!wet && (!onStone || fact.door)) return
			if (wet) this.wetUntil = t + 5
			stamps.push({ fact, age: 0, ink: 0.2 + 0.16 * coats--, wet, dryAt: t + 5 })
			if (stamps.length > 24) stamps.shift()
			stone.draw(stamps)
		},
		// The first boot on a splat of hers lifts some of its ink and leaves the rest dry.
		tread(p, t) {
			for (let i = stamps.length - 1; i >= 0 && stamps[i].dryAt > t; i--) {
				const splat = stamps[i]
				if (!splat.wet || Math.hypot(p.x - splat.fact.x, p.z - splat.fact.z) >= 0.3) continue
				const { ink } = splat
				splat.wet = false
				splat.ink *= 0.6
				stone.draw(stamps)
				return ink
			}
			return 0
		},
		dress(ball) {
			if (!coats) return stain.removeFromParent()
			if (stain.parent !== ball) ball.add(stain)
			stain.scale.setScalar(ball.geometry.parameters.radius * 1.008)
			stain.rotation.set(0.08 * coats - 0.23, 0, -0.4)
		},
	}
}
