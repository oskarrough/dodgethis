import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
const knockUrl = '/sfx/kept/loose.hit--impact-wood-medium-001.ogg'
import T from '../tune.js'
import { KIND } from './workshop-light.js'
import { workbench } from './workshop-parts.js'
import { chair, sill, toWorld } from './workshop.js'

const red = '#b83230'
const steel = '#a9a4ae'
const rubber = '#4a4150'

// Five feet on casters, and the post.
function feet() {
	const { rod, turned, put, finish } = workbench()
	for (let i = 0; i < 5; i++) {
		const a = (i * Math.PI * 2) / 5
		const [x, z] = [Math.cos(a), Math.sin(a)]
		rod([x * 0.03, 0.12, z * 0.03], [x * 0.3, 0.075, z * 0.3], 0.021, red, KIND.lacquer, 6, 0.016)
		put(new THREE.SphereGeometry(0.032, 8, 6), rubber, KIND.plain, [x * 0.3, 0.034, z * 0.3])
	}
	turned(
		[
			[0.036, 0.08],
			[0.036, 0.2],
			[0.02, 0.2],
			[0.02, 0.38],
		],
		red,
		[0, 0, 0],
		10,
		KIND.lacquer,
	)
	return finish()
}

// Seat and back. The back stands at +z, so the chair looks towards -z.
function seat() {
	const { put, bent, finish } = workbench()
	const pad = (w, h, r) => {
		const s = new THREE.Shape()
		s.moveTo(-w + r, -h)
			.lineTo(w - r, -h)
			.quadraticCurveTo(w, -h, w, -h + r)
		s.lineTo(w, h - r)
			.quadraticCurveTo(w, h, w - r, h)
			.lineTo(-w + r, h)
		s.quadraticCurveTo(-w, h, -w, h - r)
			.lineTo(-w, -h + r)
			.quadraticCurveTo(-w, -h, -w + r, -h)
		return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 5 })
	}
	put(pad(0.22, 0.2, 0.09), red, KIND.lacquer, [0, 0.42, 0], [Math.PI / 2, 0, 0])
	bent(
		[
			[0, 0.37, 0],
			[0, 0.37, 0.2],
			[0, 0.44, 0.27],
			[0, 0.72, 0.25],
		],
		0.014,
		steel,
	)
	put(pad(0.2, 0.11, 0.07), red, KIND.lacquer, [0, 0.72, 0.21], [-0.1, 0, 0])
	return finish()
}

// The red work chair rolls when a ball hits it, spins, and coasts to rest. It keeps to the open
// floor before the bench, so it never stands in the way of the door.
export function rollingChair(root, light, { seat: seatSolid, back: backSolid }) {
	const base = light.add(root, feet(), true)
	const saddle = light.add(root, seat(), true)
	const at = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, spin: 0, turn: 0 }

	function place() {
		const seatAt = toWorld({ x: at.x, z: at.z })
		seatSolid.x = seatAt.x
		seatSolid.z = seatAt.z
		const backAt = toWorld({
			x: at.x + Math.sin(at.yaw) * chair.reach,
			z: at.z + Math.cos(at.yaw) * chair.reach,
		})
		backSolid.x = backAt.x
		backSolid.z = backAt.z
		base.position.set(at.x, 0, at.z)
		base.rotation.y = at.turn
		saddle.position.set(at.x, 0, at.z)
		saddle.rotation.y = at.yaw
		base.settle()
		saddle.settle()
		light.moveChair(at.x, at.z)
	}
	function home() {
		Object.assign(at, { x: chair.x, z: chair.z, vx: 0, vz: 0, yaw: chair.yaw, spin: 0, turn: 0.3 })
		place()
	}
	home()

	// Near the edge of its floor it slows to nothing instead of crossing.
	const within = (v, x, [low, high]) => Math.max((low - x) * 4, Math.min((high - x) * 4, v))

	return {
		pieces: [base, saddle],
		at,
		home,
		// `after` is how the ball flies now that it has bounced, in the room. `side`: off the side of
		// the chair, not the top of the seat.
		hit(touch, hard, after, side, spatial) {
			const dx = touch.x - at.x
			const dz = touch.z - at.z
			if (Math.hypot(dx, dz) > chair.radius + 0.08 || touch.y > chair.high + 0.08) return false
			const k = Math.min(1, hard / 12)
			// Take the bounce back off (sim.js `bounceShot`) to find the way it was thrown.
			const aim = { ...after }
			if (side) {
				const bx = touch.x - at.x - Math.sin(at.yaw) * chair.reach
				const bz = touch.z - at.z - Math.cos(at.yaw) * chair.reach
				const back = Math.abs(Math.hypot(bx, bz) - 0.12) < Math.abs(Math.hypot(dx, dz) - 0.3)
				const [nx, nz] = back ? [bx, bz] : [dx, dz]
				const n = Math.hypot(nx, nz) || 1
				aim.x -= (1.6 * hard * nx) / n
				aim.z -= (1.6 * hard * nz) / n
			}
			const pace = Math.hypot(aim.x, aim.z) || 1
			aim.x /= pace
			aim.z /= pace
			at.vx += aim.x * (1.3 + 1.7 * k)
			at.vz += aim.z * (1.3 + 1.7 * k)
			// Struck off centre it spins hard, and dead centre still a little.
			const off = (dz * aim.x - dx * aim.z) / chair.radius
			at.spin += (off + (off < 0 ? -0.35 : 0.35)) * (7 + 6 * k)
			at.spin = Math.max(-16, Math.min(16, at.spin))
			playSample(knockUrl, { gain: 0.35 + 0.25 * k, rate: 0.8, rateJitter: 0.08, spatial })
			return true
		},
		step(dt, visitor, who) {
			if (Math.hypot(who.x - at.x, who.z - at.z) > 35) return home()
			const h = Math.min(dt, 1 / 30)
			if (!h) return
			const dx = at.x - who.x
			const dz = at.z - who.z
			const d = Math.hypot(dx, dz) || 1
			const clear = chair.radius + T.radius
			// Somebody is standing on it, or passing over: keep still under them.
			if (d < clear && visitor.y > sill.y + 0.15) {
				at.vx = at.vz = at.spin = 0
				return
			}
			// Walk into it and it gives way.
			const into = (who.vx * dx + who.vz * dz) / d
			const going = (at.vx * dx + at.vz * dz) / d
			if (d < clear + 0.06 && into > 0.3 && going < 1.2) {
				at.vx += (dx / d) * (1.2 - going)
				at.vz += (dz / d) * (1.2 - going)
				at.spin += 0.6 * h
			}
			const slow = Math.exp(-1.5 * h)
			at.vx = within(at.vx * slow, at.x, chair.floor.x)
			at.vz = within(at.vz * slow, at.z, chair.floor.z)
			at.spin *= Math.exp(-0.9 * h)
			if (Math.hypot(at.vx, at.vz) < 0.02) at.vx = at.vz = 0
			if (Math.abs(at.spin) < 0.05) at.spin = 0
			if (!at.vx && !at.vz && !at.spin) return
			const nx = at.x + at.vx * h
			const nz = at.z + at.vz * h
			const next = Math.hypot(nx - who.x, nz - who.z)
			if (next < clear + 0.02 && next < d) at.vx = at.vz = 0
			else Object.assign(at, { x: nx, z: nz })
			at.yaw += at.spin * h
			at.turn += at.spin * 0.12 * h
			place()
		},
	}
}
