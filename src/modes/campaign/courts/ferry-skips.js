import * as THREE from 'three'
import { noise } from '../../../core/audio.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import T from '../tune.js'
import { earshot } from './aqueduct-earshot.js'

const { skip } = T.ferry

// A flat throw skips off the ferry's current like a stone. A steep or tired one drops
// through into the cloud, as every ball did before. `across` is the distance off midstream.
export function ferrySkips(root, own, { y, halfWidth, across }) {
	const shape = own(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2))
	const rings = Array.from({ length: 4 }, () => {
		const material = own(
			new THREE.MeshBasicMaterial({ color: '#fffaeb', transparent: true, depthWrite: false }),
		)
		const mesh = new THREE.Mesh(shape, material)
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = 3
		mesh.visible = false
		root.add(mesh)
		return { mesh, age: 0, size: 0 }
	})
	let next = 0
	let flight = null // the last ball to skip, the throw it belongs to and how high it rose

	function ripple(x, z, size) {
		const ring = rings[next++ % rings.length]
		ring.age = 0
		ring.size = size
		ring.mesh.position.set(x, y + 0.014, z)
		ring.mesh.scale.setScalar(0.1)
		ring.mesh.visible = true
	}

	// The slap of the basin's water, cut short, and fainter with every skip.
	function tick(ball, p, strength) {
		const dx = ball.x - p.x
		const dz = ball.z - p.z
		const distance = Math.hypot(dx, ball.y - (p.y + T.eye), dz)
		const gain = earshot(distance, skip.earshot, strength)
		if (gain < 0.003) return
		const yaw = p.yaw ?? 0
		const right = dx * Math.cos(yaw) - dz * Math.sin(yaw)
		const spatial = { pan: (0.8 * right) / Math.max(distance, 1), gain }
		noise({ spatial, from: 1500, to: 420, dur: 0.1, gain: skip.tick, q: 2.2, attack: 0.004 })
	}

	return {
		// Follows each simulation step, so the crossing of the surface falls inside `dt`.
		touch(balls, dt, p, t) {
			for (const ball of balls) {
				if (ball.owner !== 'you' || ball.gone || ball.vy >= 0) continue
				const low = ball.y - T.ballRadius
				if (low > y || low - ball.vy * dt < y - 0.01) continue
				const bank = halfWidth - Math.abs(across(ball.x, ball.z))
				if (!(bank > T.ballRadius)) continue
				const speed = Math.hypot(ball.vx, ball.vz)
				if (speed < skip.slowest || -ball.vy > speed * skip.steepest) continue
				// The first skip of a throw is the highest, and each one after it lower.
				const again = flight?.ball === ball && flight.releasedAt === ball.releasedAt
				const lift = again ? flight.lift * skip.fade : skip.lift
				flight = { ball, releasedAt: ball.releasedAt, lift }
				ball.bounced = true
				ball.turnedAt = t
				ball.y = y + T.ballRadius
				ball.vy = lift
				ball.vx *= skip.keep
				ball.vz *= skip.keep
				ripple(ball.x, ball.z, Math.min(skip.ring, bank))
				tick(ball, p, lift / skip.lift)
			}
		},
		draw(dt) {
			for (const ring of rings) {
				if (!ring.mesh.visible) continue
				ring.age += dt / skip.fadeTime
				ring.mesh.visible = ring.age < 1
				ring.mesh.scale.setScalar(0.1 + (ring.size - 0.1) * Math.sqrt(Math.min(1, ring.age)))
				ring.mesh.material.opacity = 0.8 * Math.max(0, 1 - ring.age)
			}
		},
		dispose() {
			for (const { mesh } of rings) mesh.removeFromParent()
		},
	}
}
