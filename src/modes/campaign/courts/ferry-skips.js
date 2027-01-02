import * as THREE from 'three'
import { noise, onBus } from '../../../core/audio.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { ferryCarp } from '../creatures/ferry-carp.js'
import { playSound } from '../sound-uses.js'
import T from '../tune.js'
import { earshot } from './aqueduct-earshot.js'

const { skip } = T.ferry

// Rings drawn on the water at height `y`, the oldest of which gives way to a new one.
export function waterRings(root, own, y) {
	const shape = own(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2))
	const rings = Array.from({ length: 8 }, () => {
		const material = own(
			new THREE.MeshBasicMaterial({ color: '#fffaeb', transparent: true, depthWrite: false }),
		)
		const mesh = new THREE.Mesh(shape, material)
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = 3
		mesh.visible = false
		root.add(mesh)
		return { mesh, age: 0, size: 0, back: false }
	})
	let next = 0

	// `back` runs it the wrong way: a wide ring that closes on the mark.
	function ripple(x, z, size, back = false) {
		const ring = rings[next++ % rings.length]
		ring.age = 0
		ring.size = size
		ring.back = back
		ring.mesh.position.set(x, y + 0.014, z)
		ring.mesh.scale.setScalar(back ? size : 0.1)
		ring.mesh.material.opacity = back ? 0 : 0.8
		ring.mesh.visible = true
	}

	return {
		ripple,
		step(dt) {
			for (const ring of rings) {
				if (!ring.mesh.visible) continue
				ring.age += dt / skip.fadeTime
				ring.mesh.visible = ring.age < 1
				const age = Math.min(1, ring.back ? 1 - ring.age : ring.age)
				ring.mesh.scale.setScalar(0.1 + (ring.size - 0.1) * Math.sqrt(Math.max(0, age)))
				ring.mesh.material.opacity = 0.8 * (1 - age)
			}
		},
		clear() {
			for (const { mesh } of rings) mesh.visible = false
		},
		dispose() {
			for (const { mesh } of rings) mesh.removeFromParent()
		},
	}
}

// A flat throw skips off the ferry's current like a stone. A steep or tired one drops
// through into the cloud, as every ball did before. `across` is the distance off midstream, and
// `berth` brings a point into the water, clear of the banks. When the ball is done, the carp answers.
export function ferrySkips(root, own, { y, halfWidth, across, berth, deck }) {
	const { ripple, ...rings } = waterRings(root, own, y)
	let flight = null // the last ball to skip, the throw it belongs to, how high it rose and where it touched
	let you = null
	const clear = (x, z, room) =>
		Math.abs(x - deck.x) > deck.halfX + room || Math.abs(z - deck.z) > deck.halfZ + room
	const carp = ferryCarp(root, own, {
		y,
		berth,
		ring: ripple,
		say(id, x, z, strength) {
			if (!you) return
			const { gain, pan } = heard({ x, y, z }, you, strength)
			if (gain > 0.003) onBus('world', () => playSound(id, { gain, spatial: { pan, gain: 1 } }))
		},
	})

	function heard(at, p, strength) {
		const dx = at.x - p.x
		const dz = at.z - p.z
		const distance = Math.hypot(dx, at.y - (p.y + T.eye), dz)
		const yaw = p.yaw ?? 0
		const right = dx * Math.cos(yaw) - dz * Math.sin(yaw)
		return {
			pan: (0.8 * right) / Math.max(distance, 1),
			gain: earshot(distance, skip.earshot, strength),
		}
	}

	// The slap of the basin's water, cut short, and fainter with every skip.
	function tick(ball, p, strength) {
		const spatial = heard(ball, p, strength)
		if (spatial.gain < 0.003) return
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
				if (!again) carp.yield()
				const marks = (again && flight.marks) || []
				marks.push({ x: ball.x, z: ball.z })
				flight = { ball, releasedAt: ball.releasedAt, lift, marks, at: t }
				ball.bounced = true
				ball.turnedAt = t
				ball.y = y + T.ballRadius
				ball.vy = lift
				ball.vx *= skip.keep
				ball.vz *= skip.keep
				ripple(ball.x, ball.z, Math.min(skip.ring, bank))
				tick(ball, p, lift / skip.lift)
			}
			for (const ball of balls) if (!ball.gone && ball.owner === 'you') carp.mind(ball)
			if (!flight?.marks) return
			// It waits until the ball has sunk, or left the water some other way.
			const { ball, releasedAt, marks, at } = flight
			const over =
				ball.gone ||
				ball.releasedAt !== releasedAt ||
				!balls.includes(ball) ||
				ball.y < y - T.ballRadius ||
				t - at > 1.5
			if (!over) return
			flight.marks = null
			carp.answer(marks)
		},
		clear() {
			flight = null
			carp.clear()
			rings.clear()
		},
		draw(dt, p) {
			you = p
			carp.step(dt, p, clear)
			rings.step(dt)
		},
		dispose() {
			carp.dispose()
			rings.dispose()
		},
	}
}
