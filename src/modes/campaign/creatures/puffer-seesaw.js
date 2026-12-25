import * as THREE from 'three'
import { sandstone } from '../../../core/sandstone.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { pufferPose } from '../sim.js'
import T from '../tune.js'
import { bump, clamp, easeOver, wrap } from './motion.js'
import { pufferFigure } from './puffer-figure.js'
import { speak } from './resting-puffer.js'
import { yourBall } from './your-throw.js'

// A Puffer trying to throw himself in the air. When he sees you coming he looks from
// your hand to the other end of the lever and back. The whole apparatus sits on the
// north kerb of Altamesa's landing, out of the way of feet on the turn to High Bastion.
const pivot = { x: 73, y: 2.56, z: 43.57 }
const arm = 0.66
const tilt = 0.36
const flight = 1.15
const small = pufferPose(0)
const full = pufferPose(-0.001)
const { sin, cos, atan2, hypot, PI } = Math

// He waits where the next turn can be seen. The gallery runs west towards the
// wrong door: stay in sight on this side of the jamb until the walker is level with it.
const corner = new THREE.Vector3(45.05, 6.55, 46.75)
const road = [
	new THREE.Vector3(72.38, 2.84, 43.57),
	new THREE.Vector3(70, 3.46, 45.75),
	new THREE.Vector3(65.4, 5, 45.75),
	new THREE.Vector3(61, 6.55, 45.75),
	new THREE.Vector3(57.2, 6.55, 46),
	new THREE.Vector3(52.5, 6.55, 46),
	new THREE.Vector3(48.8, 6.55, 46),
	corner,
	new THREE.Vector3(46.25, 6.55, 49.6),
	new THREE.Vector3(49.45, 6.55, 52.75),
]

export function pufferSeesaw(walk, signal, unbeaten) {
	const perch = new THREE.Group()
	perch.position.copy(pivot)
	walk.add(perch)
	const beam = new THREE.Group()
	perch.add(beam)
	const fish = pufferFigure(0, null, 'pufferHoney')
	perch.add(fish.root)
	const clay = makeStyleMaterial('terracotta')
	const teal = makeStyleMaterial('seaTeal')
	const cream = makeStyleMaterial('cream')
	function fit(parent, shape, coat, x, y, z) {
		const mesh = new THREE.Mesh(shape, coat)
		mesh.position.set(x, y, z)
		parent.add(mesh)
	}
	fit(perch, new THREE.CylinderGeometry(0.13, 0.28, 0.4, 8), clay, 0, -0.2, 0)
	fit(perch, new THREE.CylinderGeometry(0.1, 0.1, 0.52, 16).rotateX(PI / 2), cream, 0, 0, 0)
	fit(beam, sandstone(1.7, 0.12, 0.32), teal, 0, 0, 0)
	fit(beam, new THREE.CylinderGeometry(0.36, 0.29, 0.1, 18), cream, -arm, 0.08, 0)
	const target = new THREE.Group()
	target.position.set(arm, 0.14, 0.22)
	beam.add(target)
	fit(target, new THREE.CylinderGeometry(0.36, 0.34, 0.16, 32).rotateX(PI / 2), clay, 0, 0, 0)
	fit(target, new THREE.RingGeometry(0.13, 0.28, 32), cream, 0, 0, 0.081)
	signal.addEventListener('abort', () => {
		fish.dispose()
		perch.traverse((part) => part.geometry?.dispose())
		for (const coat of [clay, teal, cream]) coat.dispose()
	})

	let age = 0
	let since = 10
	let turns = 0
	let again = false
	let yaw = 0
	let radius = 0
	const bull = new THREE.Vector3()
	const belly = new THREE.Vector3()
	const place = road[0].clone()
	let trip = null
	let peeking = false
	let surprised = -1

	function reset() {
		trip = null
		peeking = false
		surprised = -1
		turns = 0
		since = 10
		again = false
	}

	function guide(dt, player) {
		const dx = player.x - place.x
		const dz = player.z - place.z
		const d = hypot(dx, dz)
		// He takes the same way back, high over your head. A throw at the
		// empty seat calls him back too, even if you've stopped on the landing.
		if (!trip.home && (again || d > 13)) {
			trip.home = true
			trip.next--
		}
		const goal = road[trip.next]
		const left = place.distanceTo(goal)
		const step = (trip.home ? 10 : 6.5) * dt
		const waiting = left <= step
		if (!waiting) place.lerp(goal, step / left)
		else {
			place.copy(goal)
			const seen = dx * sin(player.yaw) + dz * cos(player.yaw) > 0.62 * d
			if (trip.home) {
				if (trip.next === 0) {
					trip = null
					return
				}
				trip.next--
			} else if (trip.next === road.length - 1) {
				// Tinaja is in view through the second gap, beside his shoulder.
				if (player.z > 49 && d < 5 && (seen || d < 2)) {
					trip.home = true
					trip.next--
				}
			} else if (goal === corner) {
				// He mustn't slip behind the wall before you start turning left.
				if (player.x < 47.3 && (cos(player.yaw) < -0.25 || player.x < 45.7)) trip.next++
			} else if (d < 1.8 || (seen && d < 3.6)) trip.next++
		}

		const hop = Math.abs(sin(age * 5))
		const look = waiting ? atan2(dx, dz) : atan2(goal.x - place.x, goal.z - place.z)
		yaw += wrap(look - yaw) * Math.min(1, dt * 10)
		const scale = trip.home ? 0.58 : 0.78
		fish.draw(age, 0, small, false, 0, {
			wide: waiting ? 0.9 : 0.45,
			smug: 1,
			brace: hop,
			open: waiting ? 0.3 * hop : 0,
			hole: 0.1,
		})
		fish.root.position.copy(place).sub(pivot)
		fish.root.position.y += trip.home ? 0.81 : 0.38 * hop
		fish.root.scale.setScalar(scale)
		fish.root.rotation.set(0, yaw, 0.22 * sin(age * 5), 'YXZ')
	}

	// He peeks over the left of the stair, then keeps just ahead on the descent.
	// As you turn north he ducks under the lintel and races you to his seat.
	function peek(player) {
		const down = easeOver(player.x, 65, 8)
		// When you look his way on the shelf, he darts towards the door.
		const turn =
			easeOver(player.x, 71, 2) *
			easeOver(72 - player.z, 0, 2) *
			easeOver(cos(player.yaw), 0.3, 0.65)
		const descent = easeOver(70 - player.z, 0, 5) * easeOver(player.x, 67, 4)
		const north = descent + 0.58 * turn * (1 - descent)
		const seat = easeOver(65 - player.z, 0, 4)
		const bob = sin(age * 4)
		const wave = bump((age % 2.4) / 1.35)
		const puff = bump((age - surprised) / 0.65)
		const x = 70.4 + 5.85 * down
		// Stay above the treads until the walker can turn without dropping off the side.
		const z = 69.35 - 1.7 * easeOver(player.x, 70.5, 2.7) - 0.35 * wave
		place.set(
			x + (73.6 - x) * north,
			Math.min(player.y + 1.3, 8.5 - 2.65 * down - 2.72 * north) + 0.34 * bob,
			z + (61.8 - z) * north,
		)
		place.lerp(road[0], seat)
		yaw = atan2(player.x - place.x, player.z - place.z)
		fish.draw(age, 0, small, false, 0, {
			wide: 0.8,
			smug: 1,
			brace: Math.max(wave, puff),
			open: Math.max(0.6 * wave, puff),
			hole: 0.1,
		})
		fish.root.position.copy(place).sub(pivot)
		const scale = 1 - 0.18 * down - 0.13 * seat + 0.34 * puff
		fish.root.scale.setScalar(scale)
		fish.root.rotation.set(0, yaw, 0.25 * sin(age * 3), 'YXZ')
		radius = small.radius * scale
		belly.copy(place)
	}

	function draw(dt, player) {
		age += dt
		since += dt
		if (trip && !unbeaten()) reset()
		if (!trip && again && since >= flight + 0.14) {
			again = false
			turns = 2
			since = 0
		}
		const dx = player.x - pivot.x + arm
		const dz = player.z - pivot.z
		const distance = hypot(dx, dz)
		const near = distance < 14
		const tryAt = age % 3.2
		const eager = near && since > flight + 0.6
		const glance = eager ? bump((tryAt - 0.35) / 1.1) : 0
		const hop = since > flight + 0.5 ? bump((tryAt - 1.5) / 0.46) : 0
		const arc = bump(since / flight)
		const land = bump((since - flight) / 0.2)
		const smile = bump((since - flight) / 1.2)
		const kick = easeOver(since, 0, 0.09) * (1 - easeOver(since, 0.76, 0.39))
		const angle = tilt - 0.7 * kick - 0.2 * hop + 0.07 * land
		beam.rotation.z = angle
		target.getWorldPosition(bull)
		if (turns && since > flight + 0.65 && unbeaten()) {
			place.copy(road[0])
			trip = { next: 1, home: false }
			turns = 0
		}
		if (trip) return guide(dt, player)
		peeking = !turns && player.x > 54 && player.z > 61 && player.z < 84 && unbeaten()
		if (peeking) return peek(player)

		// He can manage a little hop by himself. With help he turns a somersault,
		// then two, taking in enough air to be quite round before coming down.
		const scale = 0.69 * (1 + (full.radius / small.radius - 1) * arc)
		radius = scale * small.radius
		const squash = 1 - 0.37 * land + 0.12 * hop
		const lift = 0.24 * hop + arc * clamp(distance * 0.56 - 1.25, 0.12, 1.5)
		const spin = 2 * PI * turns * easeOver(since, 0.08, flight - 0.16)
		const look = (near ? atan2(dx, dz) : 0) + glance * 0.92
		yaw += wrap(look - yaw) * Math.min(1, dt * 13)
		fish.draw(age, 0, small, false, 0, {
			wide: near ? 0.5 + 0.4 * arc : 0,
			lookX: 0.25 * glance,
			lookY: 0.18 * hop,
			shut: land,
			brace: Math.max(arc, smile),
			press: 1 - arc,
			open: arc,
			hole: 0.11,
			smug: smile,
		})
		fish.root.position.set(-arm * cos(angle), 0.13 - arm * sin(angle) + radius * squash + lift, 0)
		fish.root.scale.set(scale / squash, scale * squash, scale)
		fish.root.rotation.set(-0.4 * hop, yaw, spin - 0.32 * glance + 0.14 * sin(age * 5), 'YXZ')
		fish.root.getWorldPosition(belly)
	}

	function ball(sim) {
		const b = yourBall(sim.balls)
		if (!b || b.bounced || (!peeking && Math.abs(b.z - pivot.z) > 1)) return
		const touches = (p, r) => hypot(b.x - p.x, b.y - p.y, b.z - p.z) < r + T.ballRadius
		const struck = !trip && touches(belly, radius + 0.08)
		if (!struck && !touches(bull, 0.4) && !touches(pivot, 0.27)) return
		// Out over the hollow he puffs up. On his seat an early catch can buy him
		// another go before he has even landed.
		if (peeking && struck) surprised = age
		else if (trip || since < flight) again = true
		else {
			again = false
			turns = since < 6 ? 2 : 1
			since = 0
		}
		const { x, z, yaw } = sim.player
		const hit = peeking && struck ? belly : pivot
		const dx = hit.x - x
		const dz = hit.z - z
		const d = hypot(dx, dz)
		speak(
			{ kind: 'bump' },
			{ gain: 1 / (1 + (d / 9) ** 2), pan: (dx * cos(yaw) - dz * sin(yaw)) / Math.max(1, d) },
		)
		// Send the same ball back. Even if you have turned away, the ordinary
		// spent-ball rule puts it back in the glove just as he lands.
		const hand = sim.hand()
		const time = 0.75
		b.vx = clamp((hand.x - b.x) / time, -19, 19)
		b.vz = clamp((hand.z - b.z) / time, -19, 19)
		b.vy = clamp((hand.y - b.y) / time + (T.ballGravity * time) / 2, -8, 8)
		b.gravity = T.ballGravity
		b.bounced = true
		b.turnedAt = sim.t
		b.rest = T.linger - flight
	}
	return { draw, ball, reset }
}
