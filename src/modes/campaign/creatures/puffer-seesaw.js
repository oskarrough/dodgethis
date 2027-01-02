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
// Hit the target and up he goes, the higher the nearer the bullseye. Hit him in his seat and he swells, and a
// swollen Puffer floats. In the air he bounces away from your ball, a little smaller each time, and turns the way
// you caught him: a glance on either side rolls him over that way, a clip from below tips him backwards, and one
// square in the middle steadies him. However he comes down, he always finds his seat and sits up as
// if he meant it. There he hops once for every touch you managed, and then once more.
//
// Once Tinaja is beaten and you have stopped throwing, he owes you one. He leaves his seat empty, stands on the kerb
// beyond the target and shows you how it goes. Hop up on the seat and he climbs, comes down on the target
// and sends you over the wall into High Bastion's gallery. Step off before he lands and nothing happens.
//
// `seesaw.step` runs before each small step of the walk, and `seesaw.ball` after it.
const arm = 0.66
const tilt = 0.36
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

// Keeping him up. Heights in metres above where he was, times in seconds.
const PLAY = {
	rings: [
		{ within: 0.15, high: 3.8, turns: 2 },
		{ within: 0.3, high: 2.1, turns: 1 },
		{ within: Infinity, high: 0.55, turns: 0 },
	],
	sizes: 3, // how often he can swell before he has to let go
	burst: 1.5, // and how high that sends him
	touch: { high: 1.15, low: 1.25, side: 6.5 }, // off the middle of him, more for a hit below, and m/s sideways
	// Radians a second. A hit on his very edge gives `most`, more if he is small. `carry` is how much of his old
	// turn lives through a hit, square and glancing, and `drag` how fast the air takes it from him.
	spin: { most: 19, limit: 17, carry: [0.2, 0.5], drag: 0.45 },
	settle: 0.5, // from landing to the first hop
	beat: 0.32, // from one hop to the next
	pause: 0.5, // before the one that is meant for you
	quiet: 4, // without a throw, and he turns to other things
	after: 1.6, // but never sooner than this after his last hop
}
const thin = 0.69 * small.radius
const fat = 0.69 * full.radius
// `air` is how often he has swelled, and below nought how often he was touched with none left to lose.
const girth = (air) => (air < 0 ? thin * 0.87 ** -air : thin + ((fat - thin) * air) / PLAY.sizes)
const weight = (air) => (air < 0 ? 9 - 0.7 * air : 9 - (5.6 * air) / PLAY.sizes)

// He waits where the next turn can be seen. The gallery runs west towards the
// wrong door: stay in sight on this side of the jamb until the walker is level with it.
export function pufferSeesaw(walk, signal, unbeaten, east = 0) {
	const pivot = { x: 73 + east, y: 2.56, z: 43.57 }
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

	for (const point of road) point.x += east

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
	let since = 10 // seconds since the lever was struck
	let again = false // called back to his seat by a throw
	let yaw = 0
	let radius = thin
	let air = 0
	let flight = null // the way he is going through the air
	let touches = 0
	let rest = 10 // seconds since he landed
	let dare = null // seconds into his hops, while he counts them out
	let idle = 10 // seconds since he had done with you
	let quiet = 0 // seconds since your last throw
	let played = false
	let swelled = -10
	let bopped = -10
	let flustered = 0 // how untidily he landed, and to which side
	const turned = new THREE.Quaternion() // how far over he is, on top of facing you
	const spin = new THREE.Vector3() // and how he is turning, as an axis in the world
	const axis = new THREE.Vector3()
	const twist = new THREE.Quaternion()
	const stood = { x: 0, z: 0 } // where you threw from
	const bull = new THREE.Vector3()
	const spot = new THREE.Vector3()
	const belly = new THREE.Vector3()
	const place = road[0].clone()
	let trip = null
	let peeking = false
	let surprised = -1

	// The seat bears you only while he offers it.
	const solid = {
		x: AWAY,
		z: pivot.z,
		halfX: 0.42,
		halfZ: 0.42,
		bottom: 2.2,
		height: 2.45,
		temporary: true,
	}
	const at = new THREE.Vector3() // where he is, from the pivot
	const from = new THREE.Vector3()
	let offered = null // seconds since he began to offer, or null
	let mime = 0
	let rounds = 0
	let wind = null // seconds since you got on
	let paid = false // you were still there when he landed
	let flying = false // and it is you

	function reset() {
		offered = wind = null
		mime = rounds = 0
		paid = flying = false
		solid.x = AWAY
		trip = null
		peeking = false
		surprised = -1
		since = rest = idle = 10
		again = played = false
		flight = dare = null
		air = touches = quiet = 0
		turned.identity()
		spin.set(0, 0, 0)
		radius = thin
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
					// Called back, he is ready for another go.
					played = again
					again = false
					quiet = idle = 0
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
				if (player.x < 47.3 + east && (cos(player.yaw) < -0.25 || player.x < 45.7 + east))
					trip.next++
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
		const down = easeOver(player.x - east, 65, 8)
		// When you look his way on the shelf, he darts towards the door.
		const turn =
			easeOver(player.x - east, 71, 2) *
			easeOver(72 - player.z, 0, 2) *
			easeOver(cos(player.yaw), 0.3, 0.65)
		const descent = easeOver(70 - player.z, 0, 5) * easeOver(player.x - east, 67, 4)
		const north = descent + 0.58 * turn * (1 - descent)
		const seat = easeOver(65 - player.z, 0, 4)
		const bob = sin(age * 4)
		const wave = bump((age % 2.4) / 1.35)
		const puff = bump((age - surprised) / 0.65)
		const x = 70.4 + 5.85 * down
		// Stay above the treads until the walker can turn without dropping off the side.
		const z = 69.35 - 1.7 * easeOver(player.x - east, 70.5, 2.7) - 0.35 * wave
		place.set(
			x + (73.6 - x) * north + east,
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
		beam.rotation.z = angle - (wind === null ? 0.5 * kick() : 0)
		target.getWorldPosition(bull)
		yaw += wrap(look - yaw) * Math.min(1, dt * 12)
		const scale = radius / small.radius
		fish.draw(age, 0, small, false, 0, face)
		fish.root.position.copy(at)
		fish.root.scale.set(scale / squash, scale * squash, scale)
		fish.root.rotation.set(0, yaw, spin + 0.1 * sin(age * 5), 'YXZ')
		fish.root.getWorldPosition(belly)
	}

	// The end he sits on is thrown up, and sinks again.
	const kick = () => easeOver(since, 0, 0.09) * (1 - easeOver(since, 0.76, 0.39))
	const seatX = -arm * cos(tilt)
	const seatY = (r) => 0.13 - arm * sin(tilt) + r

	// Off he goes from `at`, `high` metres up and sideways at `vx`. The way back to his seat is settled here too.
	function send(high, vx) {
		const g = weight(air)
		const vy = Math.sqrt(2 * g * high)
		const drop = Math.max(0, at.y + high - seatY(girth(air)))
		flight = { t: 0, time: (vy + Math.sqrt(2 * g * drop)) / g, x: at.x, y: at.y, vx, vy, g }
		dare = null
	}

	// Whole backward somersaults, so that he comes down the right way up if you leave him alone.
	function somersault(turns) {
		const { drag } = PLAY.spin
		spin.set((2 * PI * turns * drag) / (1 - Math.exp(-drag * flight.time)), 0, 0)
	}

	function fly(dt, player) {
		const f = flight
		f.t = Math.min(f.time, f.t + dt)
		const { t } = f
		const u = t / f.time
		// He drifts off the way you sent him, thinks better of it and paddles home.
		at.x = seatX + (f.x - seatX) * (1 - ease(u)) + f.vx * t * (1 - u) ** 2
		at.y = f.y + f.vy * t - (f.g * t * t) / 2
		if (t < f.time) return
		flight = null
		rest = dare = 0
		at.set(seatX, seatY(radius), 0)
		flustered = clamp(1 - Math.abs(turned.w)) > 0.06 ? Math.sign(spin.z) || 1 : 0
		cry('bump', player)
	}

	// Free in the air. Back on his seat he rights himself by the shorter way, a touch too far, and sits still
	// before the first hop.
	function tumble(dt) {
		for (let left = dt; left > 1e-6; left -= 1 / 120) {
			const h = Math.min(left, 1 / 120)
			if (flight) spin.multiplyScalar(Math.exp(-PLAY.spin.drag * h))
			else {
				if (turned.w < 0) turned.set(-turned.x, -turned.y, -turned.z, -turned.w)
				const half = hypot(turned.x, turned.y, turned.z)
				axis.set(turned.x, turned.y, turned.z)
				if (half > 1e-6) axis.multiplyScalar((2 * atan2(half, turned.w)) / half)
				spin.addScaledVector(axis, -260 * h).multiplyScalar(Math.exp(-21 * h))
			}
			const rate = spin.length()
			if (rate < 1e-5) continue
			turned.premultiply(twist.setFromAxisAngle(axis.copy(spin).divideScalar(rate), rate * h))
		}
		turned.normalize()
	}

	// Once for every touch, a moment's thought, and once more.
	function count(dt, player) {
		const beat = Math.max(0.2, PLAY.beat - 0.012 * touches)
		const last = PLAY.settle + touches * beat + (touches ? PLAY.pause : 0)
		const before = dare
		dare += dt
		const starts = (when) => before < when && dare >= when
		if (starts(last)) {
			air = Math.max(0, air) // he has his breath back
			cry('boing', player, 0.3)
		} else if (dare < last) {
			const n = Math.floor((dare - PLAY.settle) / beat)
			if (n >= 0 && n < touches && starts(PLAY.settle + n * beat)) cry('hop', player)
		}
		if (dare > last + 0.5) {
			dare = null
			idle = 0
			return 0
		}
		if (dare >= last) return 1.8 * bump((dare - last) / 0.42)
		const into = dare - PLAY.settle
		return into > 0 && into < touches * beat ? bump((into % beat) / (0.85 * beat)) : 0
	}

	function draw(dt, player) {
		age += dt
		since += dt
		rest += dt
		quiet += dt
		if (offered !== null) return favour(dt, player)
		if (trip && !unbeaten()) reset()
		const dx = player.x - pivot.x + arm
		const dz = player.z - pivot.z
		const near = hypot(dx, dz) < 14
		if (flight) fly(dt, player)
		tumble(dt)
		const counted = !flight && dare !== null ? count(dt, player) : 0
		const busy = flight || dare !== null
		if (!busy) idle += dt
		// He goes back to wanting it to work by itself only when nobody could take that for counting.
		const waiting = !busy && (!played || idle > 3)
		const tryAt = age % 3.2
		const glance = near && waiting ? bump((tryAt - 0.35) / 1.1) : 0
		const hop = counted || (waiting ? bump((tryAt - 1.5) / 0.46) : 0)
		const land = flight ? 0 : bump(rest / 0.2)
		const smile = flight ? 0 : bump(rest / 1.2)
		const angle = tilt - 0.7 * kick() - 0.2 * Math.min(1, hop) + 0.07 * land
		beam.rotation.z = angle
		target.getWorldPosition(bull)
		if (played && !busy) {
			// Done with throwing, or off up the stair already.
			const gone = unbeaten() && hypot(player.x - stood.x, player.z - stood.z) > 3.5
			const done = quiet > PLAY.quiet && idle > PLAY.after
			if (air > 0 && (gone || (quiet > PLAY.quiet - 0.7 && idle > PLAY.after - 0.7))) {
				air = 0
				cry('pff', player, 0.4)
			}
			if (done || (gone && idle > 0.3)) {
				played = false
				if (unbeaten()) {
					place.copy(road[0])
					trip = { next: 1, home: false }
				} else {
					offered = mime = rounds = 0
					from.copy(fish.root.position)
					at.copy(from)
					return
				}
			}
		}
		if (trip) return guide(dt, player)
		peeking = !played && player.x > 54 + east && player.z > 61 && player.z < 84 && unbeaten()
		if (peeking) return peek(player)

		radius += (girth(air) - radius) * (1 - Math.exp(-14 * dt))
		const scale = radius / small.radius
		const gulp = bump((age - swelled) / 0.4)
		// He gives like a beach ball where you catch him, and wobbles.
		const hit = age - bopped
		const give = hit < 0.6 ? 0.26 * sin(26 * hit) * Math.exp(-8 * hit) : 0
		// On his side there is nothing to squash him flat.
		const upright = Math.abs(1 - 2 * (turned.x ** 2 + turned.z ** 2))
		const squash = 1 - 0.37 * land * upright + 0.12 * Math.min(1, hop) - 0.16 * gulp - give
		// A look aside, in case anybody saw that.
		const aside = flight ? 0 : flustered * bump((rest - 0.12) / 0.5)
		const up = flight ? 1 : 0
		if (!flight)
			at.set(-arm * cos(angle), 0.13 - arm * sin(angle) + radius * squash + 0.24 * hop, 0)
		const look = (near ? atan2(dx, dz) : 0) + glance * 0.92
		yaw += wrap(look - yaw) * Math.min(1, dt * 13)
		const swollen = Math.max(0, air) / PLAY.sizes
		fish.draw(age, 0, small, false, 0, {
			wide: near ? Math.max(0.5 + 0.4 * up, gulp) : 0,
			lookX: 0.25 * glance + 0.3 * aside,
			lookY: 0.18 * Math.min(1, hop),
			shut: land,
			brace: Math.max(up, smile, 0.7 * swollen),
			press: 1 - up,
			shake: 0.6 * swollen,
			open: up,
			hole: 0.11,
			smug: smile,
		})
		fish.root.position.copy(at)
		fish.root.scale.set(scale / squash, scale * squash, scale)
		const sway = (dare === null ? 0.14 : 0.03) * sin(age * 5)
		fish.root.rotation.set(-0.4 * Math.min(1, hop), yaw, sway - 0.32 * glance, 'YXZ')
		fish.root.quaternion.premultiply(turned)
		fish.root.getWorldPosition(belly)
	}

	// Your ball has met him. `x` and `y` say where, from the middle of him, in shares of his reach.
	function touch(b, player) {
		const speed = Math.max(0.01, hypot(b.vx, b.vy, b.vz))
		const [vx, vy, vz] = [b.vx / speed, b.vy / speed, b.vz / speed]
		const [ox, oy, oz] = [b.x - belly.x, b.y - belly.y, b.z - belly.z]
		const along = ox * vx + oy * vy + oz * vz
		const reach = radius + T.ballRadius
		const x = clamp((ox - along * vx) / reach, -1, 1)
		const z = (oz - along * vz) / reach
		const y = clamp((oy - along * vy) / reach, -1, 1)
		if (flight) {
			touches++
			air = Math.max(-3, air - 1)
			const { high, low, side } = PLAY.touch
			const aside = side * clamp(vx - x, -1, 1)
			send(Math.max(0.15, high - low * y), aside)
			// Seen from behind the ball: right of him rolls him over to the left, below him tips him towards you.
			const ahead = Math.max(0.01, hypot(vx, vz))
			const [fx, fz] = [vx / ahead, vz / ahead]
			const right = z * fx - x * fz
			const off = Math.min(1, hypot(right, y))
			const { most, limit, carry } = PLAY.spin
			const turn = (most * easeOver(off, 0.04, 0.3) * thin) / Math.max(0.75 * thin, girth(air))
			spin.multiplyScalar(carry[0] + (carry[1] - carry[0]) * off)
			spin.x += turn * (y * fz - right * fx)
			spin.y += turn * 0.12 * right
			spin.z -= turn * (y * fx + right * fz)
			spin.clampLength(0, limit)
			bopped = age
			return cry('squeak', player, Math.min(1, touches / 8))
		}
		dare = null
		idle = 0
		swelled = age
		if (++air <= PLAY.sizes) return cry('gulp', player)
		// More than he can hold.
		air = touches = 0
		send(PLAY.burst, 0)
		somersault(2)
		cry('off', player)
	}

	function strike(b, player) {
		// Where the ball meets the face of the target, however it came.
		const face = bull.z + 0.08 + T.ballRadius
		const t = Math.abs(b.vz) > 1 ? (face - b.z) / b.vz : 0
		const off = hypot(b.x + b.vx * t - bull.x, b.y + b.vy * t - bull.y)
		const { high, turns } = PLAY.rings.find(({ within }) => off < within)
		since = 0
		cry('bump', player)
		if (flight || offered !== null) return // it claps the empty dish
		touches = 0
		// Thin, he goes up like a cork.
		send(high * (1 - (0.3 * Math.max(0, air)) / PLAY.sizes), 0)
		somersault(turns)
		cry('boing', player, Math.max(0, air) / PLAY.sizes)
	}

	function ball(sim) {
		const b = yourBall(sim.balls)
		if (!b || b.bounced) return
		const { player } = sim
		const here = hypot(player.x - pivot.x, player.z - pivot.z) < 14
		if (here) quiet = 0
		// While you play, a miss goes well out over the cloud and is back in the glove, not a long fall later.
		if (here && played && !trip && b.z < pivot.z - 20) {
			b.gone = true
			return
		}
		if (!peeking && Math.abs(b.z - pivot.z) > 1) return
		const touching = (p, r) => hypot(b.x - p.x, b.y - p.y, b.z - p.z) < r + T.ballRadius
		const struck = !trip && touching(belly, radius + 0.08)
		if (!struck && !touching(bull, 0.4) && !touching(pivot, 0.27)) return
		// Out over the hollow he puffs up. With you on the other end, or him on his way down to it, a ball
		// only comes back.
		if (peeking || trip || wind !== null) {
			if (peeking && struck) surprised = age
			if (trip) again = true
			cry('bump', player)
		} else {
			if (struck || offered === null) played = true
			stood.x = player.x
			stood.z = player.z
			if (struck && offered !== null) {
				// From the kerb he comes back to play.
				offered = null
				touches = air = 0
				send(0.9, 0)
				somersault(1)
				cry('squeak', player, 0)
			} else if (struck) touch(b, player)
			else strike(b, player)
		}
		// Send the same ball back. Even if you have turned away, the ordinary
		// spent-ball rule puts it in the glove just as it arrives.
		const hand = sim.hand()
		const time = clamp(hypot(hand.x - b.x, hand.z - b.z) / 11, 0.45, 0.75)
		b.vx = clamp((hand.x - b.x) / time, -19, 19)
		b.vz = clamp((hand.z - b.z) / time, -19, 19)
		b.vy = clamp((hand.y - b.y) / time + (T.ballGravity * time) / 2, -8, 8)
		b.gravity = T.ballGravity
		b.bounced = true
		b.turnedAt = sim.t
		b.rest = T.linger - time
	}
	return { draw, ball, step, reset, solid }
}
