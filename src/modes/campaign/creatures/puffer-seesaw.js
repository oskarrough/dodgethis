import * as THREE from 'three'
import { sandstone } from '../../../core/sandstone.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { pufferPose } from '../sim.js'
import T from '../tune.js'
import { bump, clamp, ease, easeOver, wrap } from './motion.js'
import { pufferFigure } from './puffer-figure.js'
import { speak } from './resting-puffer.js'
import { yourBall } from './your-throw.js'

// A Puffer trying to throw himself in the air. When he sees you coming he looks from
// your hand to the other end of the lever and back. The whole apparatus sits on the
// north kerb of Altamesa's landing, out of the way of feet on the turn to High Bastion.
//
// Once Tinaja is beaten, launch him and he owes you one. He leaves his seat empty, stands on the kerb
// beyond the target and shows you how it goes. Hop up on the seat and he climbs, comes down on the target
// and sends you over the wall into High Bastion's gallery. Step off before he lands and nothing happens.
//
// Hook: `stonework.push(seesaw.solid)`, `seesaw.step(player, dt)` before each small step of the walk,
// `seesaw.ball(sim)` after it, and `seesaw.draw(dt, player)` each frame.
const pivot = { x: 73, y: 2.56, z: 43.57 }
const arm = 0.66
const tilt = 0.36
const flight = 1.15
const small = pufferPose(0)
const full = pufferPose(-0.001)
const { sin, cos, atan2, hypot, PI } = Math

// Returning the favour. Lengths in metres, times in seconds.
const FAVOUR = {
	kerb: { x: 1.62, y: -0.4 }, // where he stands, from the pivot
	hop: 0.6, // over the lever, there or back
	mime: 5.4, // a round of showing you
	rounds: 3, // and how many before he only waits
	near: 11,
	slam: 1.5, // from your feet on his seat until he lands on the target
	high: 3.1, // how far up he goes for it
	watch: 2.6, // how long he looks after you
	// Hands off, you come down in the middle of High Bastion's long gallery, with walls all round. You
	// steer as in any jump: pull back and the stair catches you.
	up: 19.4,
	carry: { x: -9.6, z: 1 },
}
const AWAY = 1e4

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
	const spot = new THREE.Vector3()
	const belly = new THREE.Vector3()
	const place = road[0].clone()
	let trip = null
	let peeking = false
	let surprised = -1

	// The seat bears you only while he offers it.
	const solid = { x: AWAY, z: pivot.z, halfX: 0.42, halfZ: 0.42, bottom: 2.2, height: 2.45 }
	const at = new THREE.Vector3() // where he is, from the pivot
	const from = new THREE.Vector3()
	let offered = null // seconds since he began to offer, or null
	let mime = 0
	let rounds = 0
	let wind = null // seconds since you got on
	let paid = false // you were still there when he landed
	let hopping = false // called back to his seat from the kerb by a throw
	let flying = false // and it is you

	function reset() {
		offered = wind = null
		mime = rounds = 0
		paid = hopping = flying = false
		solid.x = AWAY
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

	const over = (p, margin = 0) =>
		Math.abs(p.x - pivot.x + arm) < solid.halfX + margin &&
		Math.abs(p.z - pivot.z) < solid.halfZ + margin
	const bears = (p) => solid.x !== AWAY && over(p, 0.05) && Math.abs(p.y - solid.height) < 0.3

	function cry(kind, player, k = 0) {
		const dx = pivot.x - player.x
		const dz = pivot.z - player.z
		const d = hypot(dx, dz)
		speak(
			{ kind, k },
			{
				gain: 1 / (1 + (d / 9) ** 2),
				pan: (dx * cos(player.yaw) - dz * sin(player.yaw)) / Math.max(1, d),
			},
		)
	}

	function step(p, dt) {
		if (flying) {
			if (p.grounded) flying = false
			else if (p.dash <= 0) {
				// Feed the walk's own steering, so that it settles on your wish and the throw together.
				const k = Math.min(0.9, T.accel * dt)
				p.vx += (FAVOUR.carry.x * k) / (1 - k)
				p.vz += (FAVOUR.carry.z * k) / (1 - k)
			}
		}
		const open = offered > FAVOUR.hop && (wind === null || wind < FAVOUR.slam)
		if (!open) solid.x = AWAY
		// It never comes up through somebody's feet.
		else if (solid.x === AWAY && (!over(p, T.radius) || p.y >= solid.height))
			solid.x = pivot.x - arm
		// There is only cloud behind his seat, so a hop on to it, or a key still held, stops in the dish.
		// You can walk off it any other way, and a dash goes where you send it. Once you have been on it, a jump
		// is yours too.
		if (
			solid.x !== AWAY &&
			over(p) &&
			p.y >= solid.height - 0.01 &&
			p.dash <= 0 &&
			(p.grounded || wind === null)
		) {
			p.vz = Math.max(p.vz, -8 * (p.z - pivot.z))
			const aside = p.x - solid.x
			if (!p.grounded && p.vx * aside > 0) p.vx = -8 * aside
		}
		if (wind === null) {
			if (!p.grounded || !bears(p)) return
			wind = 0
			paid = false
			from.copy(at)
			return cry('ask', p)
		}
		const before = wind
		wind += dt
		if (before < 0.5 && wind >= 0.5) cry('boing', p, 0.2)
		if (before < FAVOUR.slam && wind >= FAVOUR.slam) {
			// A little hop of impatience over the seat still counts as being on it.
			paid = over(p) && p.y > solid.height - 0.1 && p.y < solid.height + 0.5
			solid.x = AWAY
			cry('bump', p)
			if (paid) {
				cry('boing', p, 1)
				flying = true
				p.grounded = p.jumping = false
				p.vx = FAVOUR.carry.x
				p.vy = FAVOUR.up
				p.vz = FAVOUR.carry.z
			}
		}
		if (!paid && before < FAVOUR.slam + 0.5 && wind >= FAVOUR.slam + 0.5) cry('pff', p, 0.6)
		if (wind < FAVOUR.slam + FAVOUR.watch) return
		wind = null
		mime = rounds = 0
	}

	// He sits on the upper edge of the target, wherever the lever has it.
	const saddle = (angle, r, out) =>
		out.set(arm * cos(angle) - 0.5 * sin(angle), arm * sin(angle) + 0.5 * cos(angle) + r, 0)

	function favour(dt, player) {
		offered += dt
		const { hop, slam, watch } = FAVOUR
		const dx = player.x - pivot.x
		const dz = player.z - pivot.z
		const near = hypot(dx, dz) < FAVOUR.near && player.y < 5
		const toYou = atan2(dx - at.x, dz - at.z)
		const toSeat = -PI / 2
		const home = spot.set(FAVOUR.kerb.x, FAVOUR.kerb.y, 0)
		let angle = tilt
		let puff = 0
		let squash = 1
		let spin = 0
		let look = toYou
		let face
		if (wind !== null) {
			const t = wind
			const down = t - slam
			const back = easeOver(down, watch - hop, hop)
			const fly = clamp((t - 0.5) / (slam - 0.5))
			angle = tilt - 2 * tilt * easeOver(down, 0, 0.07) * (1 - back)
			puff = fly < 1 ? bump(fly * 0.62) : 0.93 * (1 - easeOver(down, 0.1, 0.5))
			// Down on his haunches, and up. The knees-bend is as much for show as the somersaults.
			const crouch = bump(t / 0.5)
			const land = bump(down / 0.35)
			squash = 1 - 0.34 * crouch - 0.4 * land + 0.1 * bump(fly)
			radius = 0.69 * (small.radius + (full.radius - small.radius) * puff)
			home.y += radius * squash
			saddle(angle, radius * squash, at)
			if (down < 0) at.lerpVectors(from, at, ease(fly))
			at.y += FAVOUR.high * bump(fly ** 0.8)
			at.lerp(home, back)
			at.y += 0.5 * bump(back)
			spin = -4 * PI * easeOver(fly, 0.12, 0.72)
			const sulk = !paid && down > 0.25 ? 1 - back : 0
			if (sulk) look = toSeat
			face = {
				wide: 0.9 - 0.5 * sulk,
				open: sulk ? 0.5 * bump((down - 0.5) / 0.5) : Math.max(crouch, bump(fly), bump(down / 1.6)),
				hole: 0.12,
				shut: Math.max(land, 0.55 * sulk),
				smug: paid && down > 0 ? 1 : 0,
				brace: Math.max(puff, paid ? bump(down / watch) : 0),
			}
		} else {
			// Out to the kerb first. Then: you, the empty seat, and what he would do about it.
			const out = ease(offered / hop)
			if (offered > hop && (mime > 0.9 || (near && rounds < FAVOUR.rounds))) mime += dt
			if (!near && mime <= 0.9) rounds = 0
			if (mime >= FAVOUR.mime) {
				mime = 0
				rounds++
			}
			const there = clamp((mime - 2) / hop)
			const again = clamp((mime - 3.3) / hop)
			const glance = bump((mime - 0.95) / 1.05)
			const dip = bump((mime - 2 - hop) / 0.55)
			const plead = near
				? Math.abs(sin(age * 6)) * (1 - Math.max(glance, ease(there) - ease(again)))
				: 0
			angle = tilt - 1.5 * tilt * dip
			squash = 1 - 0.3 * bump((mime - 2 - hop) / 0.3) + 0.07 * plead
			radius = 0.69 * small.radius
			home.y += radius * squash
			saddle(angle, radius * squash, at)
			at.lerpVectors(home, at, ease(there) * (1 - ease(again)))
			at.y += 0.75 * (bump(there) + bump(again)) + 0.16 * plead
			if (out < 1) at.lerpVectors(from, at, out).setY(at.y + 0.9 * bump(out))
			look = toYou + wrap(toSeat - toYou) * ease(glance * 1.6)
			face = {
				wide: near ? 0.8 : 0,
				open: Math.max(0.55 * plead, 0.8 * dip),
				hole: 0.1,
				brace: Math.max(plead, dip),
				smug: dip,
			}
		}
		beam.rotation.z = angle
		target.getWorldPosition(bull)
		yaw += wrap(look - yaw) * Math.min(1, dt * 12)
		const scale = radius / small.radius
		fish.draw(age, 0, small, false, 0, face)
		fish.root.position.copy(at)
		fish.root.scale.set(scale / squash, scale * squash, scale)
		fish.root.rotation.set(0, yaw, spin + 0.1 * sin(age * 5), 'YXZ')
		fish.root.getWorldPosition(belly)
	}

	function draw(dt, player) {
		age += dt
		since += dt
		if (offered !== null) return favour(dt, player)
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
		if (hopping) fish.root.position.lerpVectors(from, fish.root.position, easeOver(since, 0, 0.55))
		fish.root.rotation.set(-0.4 * hop, yaw, spin - 0.32 * glance + 0.14 * sin(age * 5), 'YXZ')
		fish.root.getWorldPosition(belly)
		if (since > flight) hopping = false
		// Down again, and it is your turn.
		if (turns && !again && since > flight + 1.1 && !unbeaten()) {
			offered = mime = rounds = turns = 0
			from.copy(fish.root.position)
			at.copy(from)
		}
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
		// With you on the other end, or him on his way down to it, a ball only comes back.
		else if (wind !== null) again = false
		else if (trip || since < flight) again = true
		else {
			again = false
			turns = since < 6 ? 2 : 1
			since = 0
			if (offered !== null) {
				hopping = true
				from.copy(at)
				offered = null
			}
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
	return { draw, ball, step, reset, solid, bears }
}
