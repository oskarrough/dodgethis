import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import T from '../tune.js'
import { doorSnapper } from './door-snapper.js'
import { GULP, SPIT, jarVoice } from './jar-voice.js'
import { sundialBotijo, sundialSpot } from './sundial-botijo.js'
import { heronSpot, vainHeron } from './vain-heron.js'

// A creature you have beaten does not stay in its ring. Once you are looking elsewhere it moves into
// Potter's Yard, lays down a rug and takes up a habit. The first to arrive is the Yard's own jar,
// which eats your ball: hit it anywhere and it swallows, thinks about it, and lobs the ball back to
// your hand. Catch it and it is so pleased that the next lob goes higher, and by the third it
// pretends to spit before it does. Challenge it again and it hops back to its ring. When it believes
// itself alone it plays catch with its own cup, badly, and would rather you had not seen (`soloCatch`).
//
// Hook: `const homecoming = homecomings(scene, starts, cleared, signal, yard)` once the walk's `starts`
// exist, then `homecoming(dt, sim, view, challenged, inviting)` each frame after they are posed.
// `dt` is 0 while paused, `view` is the eye's THREE camera, `challenged` the start now being accepted
// and `inviting` the one still leaning towards the next win, which stays put until that is seen or
// you have left it far behind.
//
// A later arrival is one more entry here: the win that brings it (its level, whose figure it is),
// where it settles (world x and z, and the way it faces alone), and what it does there. One with
// `lodger` instead of `habit` is another of that level's cast: its ring keeps the figure you challenge,
// and the lodger brings its own. A lodger may settle outside the Yard: `on` is the level whose floor it
// stands on, or `home` has a height `y` of its own, and `bulk` the sphere that must be out of sight before it appears.
const ARRIVALS = [
	{ level: 1, home: { x: 2.4, z: 108.8 }, rest: -1.9, habit: gulp },
	{ level: 2, home: sundialSpot, lodger: sundialBotijo }, // the shadow has the way he faces
	{ level: 4, home: { x: -5.25, z: 104.6 }, rest: Math.PI / 2, lodger: doorSnapper },
	{
		level: 11,
		on: 5,
		home: heronSpot, // vain-heron.js has the way he faces
		bulk: { radius: 3, up: 1 },
		lodger: vainHeron,
	},
]

const UNSEEN = 7 // metres: never move nearer than this, seen or not
const LEFT_BEHIND = 14 // this far from its ring, an invitation nobody took up has been offered enough
const HOP_HOME = 1.1 // seconds between its ring and its rug

export function homecomings(scene, starts, cleared, signal, yard) {
	const owned = []
	const material = (role) => {
		const m = makeStyleMaterial(role, { flat: true })
		owned.push(m)
		return m
	}
	const part = (geometry, role, parent, x, y, z) => {
		owned.push(geometry)
		const mesh = new THREE.Mesh(geometry, material(role))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}

	// A striped rug and a cup, so that it reads as lived in from across the Yard.
	function furnish({ x, z }, y, rest) {
		const rug = new THREE.Group()
		rug.position.set(x, y, z)
		rug.rotation.y = rest
		part(new THREE.BoxGeometry(2.5, 0.02, 2.3), 'terracotta', rug, 0, 0.012, 0.1)
		for (const at of [-0.95, -0.7, 0.9, 1.15])
			part(new THREE.BoxGeometry(2.5, 0.022, 0.1), 'cream', rug, 0, 0.015, at)
		const cup = new THREE.Group()
		cup.position.set(1.02, 0.135, 0.8)
		part(new THREE.CylinderGeometry(0.13, 0.09, 0.22, 8), 'cream', cup, 0, 0, 0)
		part(new THREE.TorusGeometry(0.07, 0.022, 6, 12), 'cream', cup, 0.15, 0.005, 0)
		part(new THREE.CircleGeometry(0.1, 8).rotateX(-Math.PI / 2), 'ink', cup, 0, 0.112, 0)
		rug.add(cup)
		rug.userData.cup = cup
		rug.visible = false
		scene.add(rug)
		return rug
	}

	const groundOf = (level) => starts.find((s) => s.island.level === level).ground
	const guests = ARRIVALS.filter((a) => a.lodger !== doorSnapper || yard.kiln).map((arrival) => {
		const { level, on = 1, home, rest, bulk, habit, lodger } = arrival
		const start = starts.find((s) => s.island.level === level)
		if (lodger) {
			const bed = new THREE.Vector3(home.x, home.y ?? groundOf(on), home.z)
			return {
				start,
				home: bed,
				bulk,
				moved: false,
				lodger: lodger(scene, bed, rest, yard, signal),
			}
		}
		const ring = start.at.clone()
		const guest = {
			start,
			ring,
			home: new THREE.Vector3(home.x, ring.y, home.z),
			rest,
			rug: furnish(home, start.ground, rest),
			moved: false,
			travel: 0, // 0 in its ring, 1 on its rug
			tip: 0, // what its habit last added to the walk's own pose
			lift: 0,
		}
		guest.habit = habit(guest)
		return guest
	})

	function move(guest) {
		if (guest.lodger) {
			guest.moved = true
			guest.lodger.arrive()
			return
		}
		const { start, home, rest, rug } = guest
		const { x, z } = start.island.offset
		guest.moved = true
		guest.travel = 1
		start.at.copy(home)
		start.rest = rest
		// The challenge's footing and the Yard's sight lines go where the jar goes.
		Object.assign(start.bodies[0], { x: home.x - x, z: home.z - z })
		start.figure.root.position.copy(home)
		start.figure.root.rotation.y = rest
		rug.visible = true
	}
	for (const guest of guests) if (cleared.has(guest.start.island.name)) move(guest)

	const frustum = new THREE.Frustum()
	const matrix = new THREE.Matrix4()
	const sphere = new THREE.Sphere()
	function unseen(point, player, { radius, up } = { radius: 1.6, up: 0.8 }) {
		if (Math.hypot(point.x - player.x, point.z - player.z) < UNSEEN) return false
		sphere.radius = radius
		sphere.center.set(point.x, point.y + up, point.z)
		return !frustum.intersectsSphere(sphere)
	}

	signal.addEventListener(
		'abort',
		() => {
			for (const { rug } of guests) rug?.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
		{ once: true },
	)

	const update = (dt, sim, view, challenged, inviting) => {
		if (!dt) {
			// The walk poses it afresh even while the World is paused, so put back what its habit had added.
			for (const { start, moved, tip, lift } of guests) {
				if (!moved || (!tip && !lift)) continue
				start.figure.root.rotation.x += tip
				start.figure.root.position.y += lift
			}
			return
		}
		const step = Math.min(dt, 1 / 20)
		frustum.setFromProjectionMatrix(
			matrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse),
		)
		for (const guest of guests) {
			const { start, ring, home, bulk, lodger } = guest
			if (lodger) {
				if (guest.moved) lodger.step(step, sim)
				else if (cleared.has(start.island.name) && unseen(home, sim.player, bulk)) move(guest)
				continue
			}
			if (!guest.moved) {
				if (
					cleared.has(start.island.name) &&
					(inviting !== start ||
						Math.hypot(ring.x - sim.player.x, ring.z - sim.player.z) > LEFT_BEHIND) &&
					unseen(ring, sim.player) &&
					unseen(home, sim.player)
				)
					move(guest)
				continue
			}
			const answering = challenged === start
			guest.travel = THREE.MathUtils.clamp(
				guest.travel + ((answering ? -1 : 1) * step) / HOP_HOME,
				0,
				1,
			)
			const k = guest.travel
			const { root } = start.figure
			const { x: tipped } = root.rotation
			const { y: stood } = root.position
			root.position.x = THREE.MathUtils.lerp(ring.x, home.x, k)
			root.position.z = THREE.MathUtils.lerp(ring.z, home.z, k)
			root.position.y += Math.abs(Math.sin(k * Math.PI * 3)) * 0.55 * (k < 1 ? 1 : 0)
			guest.habit(step, sim, answering || k < 1, inviting === start)
			guest.tip = root.rotation.x - tipped
			guest.lift = root.position.y - stood
		}
	}
	update.state = () =>
		guests.map(({ moved, travel, habit, lodger }) => ({
			moved,
			travel,
			...(habit ?? lodger).state(),
		}))
	return update
}

const GULP_RADIUS = 1.05 // metres round its axis that count as fed to it: generous on purpose
const CHEW = 0.9 // seconds before the ball comes back
const FAKE = 0.55 // and how much longer when it pretends first
const NEAR = 11 // metres: it watches you this close

const HIC = '/sfx/kept/tap--tick-005.ogg'
const GLEE = '/sfx/kept/ball-hit--impact-glass-heavy-003.ogg'

const bump = (u) => (u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0)

// Seconds for the jar to pass from one mood to another, either way.
const LEAN = 0.2 // towards the ball in your hand
const COMPOSE = 0.2 // out of its habit when challenged, and back into it
const NOD_OFF = 0.7
const CHEWING = 0.1

// Goes from 0 to 1 and back at a steady pace, and answers with soft ends. It can turn round halfway.
function easing(seconds, u = 0) {
	return (on, dt) => {
		u = THREE.MathUtils.clamp(u + (on ? dt : -dt) / seconds, 0, 1)
		return THREE.MathUtils.smoothstep(u, 0, 1)
	}
}

function gulp(guest) {
	const { start } = guest
	const { root } = start.figure
	const solo = soloCatch(guest, (player) => sound(HIC, player, 0.5, 1.5))
	const scale = start.scale
	const mouth = start.figure.mouth * scale
	let t = 0
	let meal = null // the ball inside it
	let thrown = null // the ball on its way back to you
	let chewed = 0
	let streak = 0
	let swallowed = -9 // when each of these last happened
	let spat = -9
	let hiccup = -9
	let glad = -9
	let sulk = -9
	let breathed = 0
	const leaning = easing(LEAN)
	const drowsing = easing(NOD_OFF, 1)
	const chewing = easing(CHEWING)
	const composing = easing(COMPOSE)

	const sound = (url, player, gain, rate) => jarVoice(url, start.at, player, gain, rate)

	// Did the ball's last stride pass through the jar?
	function fed(ball, dt) {
		return [0, 0.25, 0.5, 0.75].some((back) => {
			const u = back * dt
			const y = ball.y - ball.vy * u - start.ground
			return (
				y > 0 &&
				y < mouth + 0.5 &&
				Math.hypot(ball.x - ball.vx * u - start.at.x, ball.z - ball.vz * u - start.at.z) <
					GULP_RADIUS
			)
		})
	}

	// Lob it from the mouth to just in front of your eyes, where a click will take it.
	function spit(ball, { player, t: releasedAt }) {
		const dx = player.x - start.at.x
		const dz = player.z - start.at.z
		const distance = Math.hypot(dx, dz) || 1
		const from = {
			x: start.at.x + (dx / distance) * 0.5,
			y: start.ground + mouth + 0.25,
			z: start.at.z + (dz / distance) * 0.5,
		}
		// Too far off to reach you, and it only drops it on its own doorstep.
		const reach = distance < NEAR + 3 ? Math.max(0, distance - 0.9) : 2
		const time = 0.95 + 0.25 * Math.min(streak, 2) + distance * 0.03
		const to = {
			x: start.at.x + (dx / distance) * reach,
			y: player.y + T.eye - 0.15,
			z: start.at.z + (dz / distance) * reach,
		}
		Object.assign(ball, from, {
			vx: (to.x - from.x) / time,
			vy: (to.y - from.y + 0.5 * T.ballGravity * time * time) / time,
			vz: (to.z - from.z) / time,
			releasedAt,
			gravity: T.ballGravity,
			toss: true, // your own ball is only catchable on the way down from a toss
			bounced: false,
			rest: 0,
		})
		thrown = ball
		meal = null
		spat = t
		sound(SPIT, player, 0.9, 0.9 + 0.12 * Math.min(streak, 2))
	}

	const habit = (dt, sim, busy, inviting) => {
		eat(dt, sim, busy)
		solo.step(dt, sim, busy || inviting || !!meal || !!thrown)
	}
	function eat(dt, sim, busy) {
		t += dt
		const p = sim.player
		const distance = Math.hypot(p.x - start.at.x, p.z - start.at.z)
		const near = distance < NEAR && Math.abs(p.y - start.ground) < 2

		if (meal && !sim.balls.includes(meal)) {
			// You called it home out of its belly.
			meal = null
			streak = 0
			sulk = t
		}
		if (!meal) {
			const ball = sim.balls.find((b) => b.owner === 'you' && !b.gone)
			if (ball && !busy && t - spat > 0.5 && fed(ball, dt)) {
				meal = ball
				thrown = null
				chewed = 0
				swallowed = t
				sound(GULP, p, 0.9, 0.65)
			}
		}
		if (meal) {
			chewed += dt
			const wait = CHEW + (streak >= 2 ? FAKE : 0)
			if (streak >= 2 && chewed - dt < CHEW && chewed >= CHEW) {
				hiccup = t
				sound(HIC, p, 0.8, 0.7)
			}
			if (chewed >= wait || busy) spit(meal, sim)
			else
				Object.assign(meal, {
					x: start.at.x,
					y: start.ground + mouth * 0.45,
					z: start.at.z,
					vx: 0,
					vy: 0,
					vz: 0,
					toss: false,
					bounced: false,
					rest: 0,
				})
		}
		if (thrown) {
			if (p.held === thrown.id) {
				streak++
				glad = t
				thrown = null
				sound(GLEE, p, 0.35, 1.5 + 0.2 * Math.min(streak, 3))
			} else if (thrown.gone || thrown.bounced || !sim.balls.includes(thrown)) {
				streak = 0
				sulk = t
				thrown = null
			}
		}

		// Alone it dozes, leaning back in the sun. Company wakes it, and a ball in your hand makes it
		// tip its mouth your way and fidget. Challenged, it drops all that and stands up straight.
		if (near && !busy) start.rest = Math.atan2(p.x - start.at.x, p.z - start.at.z)
		const ease = 1 - composing(busy, dt)
		const eager = leaning(near && p.held !== null, dt)
		const doze = drowsing(!near, dt) * (1 - solo.awake())
		const full = chewing(!!meal, dt)
		breathed += dt * (near ? 3.2 : 1.6)
		const breath = Math.sin(breathed) * (1 - solo.awake())
		const swallow = bump((t - swallowed) / 0.45)
		const hic = bump((t - hiccup) / 0.3)
		const joy = (t - glad) / 0.9
		const slump = bump((t - sulk) / 1.1)
		// A challenge can be what makes it spit, so that it always sees through.
		const retch = bump((t - spat + 0.02) / 0.4)
		const squash =
			ease *
				(0.015 * breath +
					0.22 * swallow -
					0.2 * hic +
					0.05 * full * Math.sin(t * 15) +
					0.12 * slump) -
			0.2 * retch
		root.scale.set(scale * (1 + squash * 0.7), scale * (1 - squash), scale * (1 + squash * 0.7))
		root.rotation.x +=
			ease *
				(eager * (0.2 + 0.03 * Math.sin(t * 9)) -
					0.14 * doze -
					0.3 * swallow +
					0.35 * hic +
					0.18 * slump) +
			0.35 * retch
		root.rotation.z =
			ease * (0.07 * full * Math.sin(t * 9) + 0.025 * doze * (1 - full) * Math.sin(t * 0.9))
		if (joy > 0 && joy < 1) {
			const hops = Math.min(streak, 3)
			root.position.y += ease * Math.abs(Math.sin(joy * Math.PI * 2)) * 0.18 * hops
			root.rotation.y += ease * bump(joy) * 0.5 * Math.sin(joy * Math.PI * 6)
		}
	}
	habit.state = () => ({ full: !!meal, streak, solo: solo.state() })
	return habit
}

// Tinaja alone. She pops the cup off the rug with a stamp, tosses it from her mouth and catches it
// there. Now and then one goes wide: she scrambles under it, all but goes over, freezes, and looks to
// either side in case somebody saw. She looks straight past you, because you are too far off to count.
// Come near and the cup is back in its place before you can swear to anything.
//
// All of it is drawn: `start.at`, where you feed and challenge her, never leaves the middle of the rug.
const ALONE = 18 // metres from her before she thinks nobody is near
const COMPANY = 15 // and this close, or a ball coming her way, and she was never doing anything
const CUP_GRAVITY = 9
const HURRY = 30 // the same, once somebody might be looking
const RIM = 1.98 // the middle of a cup held in her mouth, before her own scale

const EASY = {
	leanX: 0, // radians over the edge of her foot, towards world x and z
	leanZ: 0,
	squash: 0, // positive is flatter
	spin: 0,
	bow: 0,
	brow: 0,
	bend: 0,
	open: 1,
	pupil: 0,
	x: 0,
	y: 0,
	droop: 0,
}
// How stiffly each part of her follows, and how little it overshoots. The clay is slow, the eyes quick.
const SPRINGS = {
	leanX: [15, 0.5],
	leanZ: [15, 0.5],
	squash: [19, 0.35],
	spin: [13, 0.6],
	bow: [16, 0.7],
	brow: [20, 0.6],
	bend: [18, 0.8],
	open: [26, 0.75],
	pupil: [30, 1],
	x: [26, 0.9],
	y: [26, 0.9],
	droop: [18, 0.4],
}
const FORWARD = new THREE.Vector3(0, 0, 1)
const between = (a, b) => a + (b - a) * Math.random()
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function soloCatch({ start, home, rug }, clink) {
	const { figure, ground, scale } = start
	const { root } = figure
	const pot = root.children[0] // what `act` tips and turns inside whatever poses the root
	const foot = T.profiles.tinaja[1][0] * scale
	const { cup } = rug.userData
	const level = rug.quaternion.clone() // how the cup stands on the rug
	const unturn = level.clone().invert()
	const place = cup.position.clone().applyQuaternion(level).add(rug.position)

	const goal = { ...EASY }
	const now = { ...EASY }
	const speed = Object.fromEntries(Object.keys(EASY).map((key) => [key, 0]))
	const want = (pose) => Object.assign(goal, pose)
	const body = { x: 0, y: 0, z: 0 } // metres she has strayed from her spot
	let hop = null
	let rattle = { age: 9, size: 0 }
	let script = null
	let clock = 0
	let wait = between(2, 4)
	let practised = false
	let resting = true
	let awake = 0
	let bearing = 0 // from her to you, in world radians

	// The cup: 'home', 'air', 'mouth' or 'away', which is on its way home.
	let mode = 'home'
	let flight = null
	let age = 0 // seconds in that mode
	let hurried = false
	const at = place.clone()
	const turn = level.clone()
	const slip = new THREE.Vector3() // what a catch was out by, soon made good
	const point = new THREE.Vector3()
	const held = new THREE.Quaternion()
	const tumble = new THREE.Quaternion()
	const askew = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.5, -0.2))
	const become = (next) => {
		mode = next
		age = 0
	}

	function jolt(size, flatten) {
		rattle = { age: 0, size }
		speed.squash += flatten
	}
	function hopTo(x, z, time, height) {
		if (hop) jolt(0.08, 1.2)
		hop = { from: { ...body }, x, z, time, height, age: 0 }
		speed.squash -= 1.4
	}

	// Where a cup in her mouth would be, were she standing there and leaning so.
	function mouthAt(x, z, leanX = 0, leanZ = 0) {
		const lean = Math.hypot(leanX, leanZ)
		const out = foot - foot * Math.cos(lean) + RIM * scale * Math.sin(lean)
		return new THREE.Vector3(
			home.x + x + (lean && (leanX / lean) * out),
			ground + foot * Math.sin(lean) + RIM * scale * Math.cos(lean),
			home.z + z + (lean && (leanZ / lean) * out),
		)
	}
	// Send the cup up `height` metres past her rim and down to `to`. Answers how long that takes.
	function toss(to, height) {
		const top = ground + RIM * scale + height
		const vy = Math.sqrt(2 * CUP_GRAVITY * Math.max(0.05, top - at.y))
		const time = vy / CUP_GRAVITY + Math.sqrt((2 * (top - to.y)) / CUP_GRAVITY)
		const angle = between(0, 2 * Math.PI)
		flight = {
			from: at.clone(),
			to,
			vy,
			time,
			turn: turn.clone(),
			axis: new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)),
			turns: height > 1.2 && Math.random() < 0.5 ? 2 : 1, // whole ones, so it lands upright
		}
		become('air')
		return time
	}
	// Back to its place from wherever it is, over her shoulder if need be.
	function putAway(hurry) {
		if (mode === 'home' || mode === 'away') return
		const gravity = hurry ? HURRY : 14
		const rising = mode === 'air' ? flight.vy - CUP_GRAVITY * age : hurry ? 4.5 : 3.2
		if (mode === 'mouth') speed.squash -= 2
		const time = (rising + Math.sqrt(rising ** 2 + 2 * gravity * (at.y - place.y))) / gravity
		flight = { from: at.clone(), vy: rising, gravity, time, turn: turn.clone() }
		hurried = hurry
		become('away')
	}

	// Everything below is choreography: each `yield` is how many seconds pass before the next line.
	const cheat = () => THREE.MathUtils.clamp(wrap(bearing - root.rotation.y), -0.6, 0.6)
	const skyward = { bow: -0.12, brow: 0.1, bend: 0, open: 2.3, pupil: 1, x: 0, y: 1, droop: -0.1 }
	const pleased = { bow: 0.04, brow: 0.05, open: 1.25, pupil: 0, y: 0, squash: 0, droop: 0.1 }

	function* fetch() {
		// Is anyone about? Only her eyes ask.
		want({ open: 2, pupil: 1, brow: 0.08, x: -1, spin: -0.18 })
		yield between(0.55, 0.8)
		want({ x: 1, spin: 0.18 })
		yield between(0.55, 0.8)
		want({ x: 0, y: -0.5, spin: cheat(), squash: 0.16 })
		yield 0.34
		want({ squash: 0 })
		hopTo(0, 0, 0.3, 0.26)
		yield 0.3
		jolt(0.2, 2)
		want(skyward)
		yield toss(mouthAt(0, 0), 0.5)
		want(pleased)
		yield between(0.5, 0.9)
	}

	function* practise() {
		const small = Math.random() < 0.25
		const height = small ? between(0.35, 0.55) : between(0.9, 1.9)
		const angle = between(0, 2 * Math.PI)
		const stray = small ? 0 : between(0.04, 0.2)
		const x = Math.sin(angle) * stray
		const z = Math.cos(angle) * stray
		want({ squash: 0.1 + 0.05 * height, bow: 0.07, open: 1.5, spin: cheat() })
		yield 0.2 + 0.09 * height
		want({ ...skyward, squash: -0.03 })
		speed.squash -= 2 + height
		const time = toss(mouthAt(x, z), height)
		// A shuffle to be under it, in no hurry at all.
		yield time * 0.4
		if (stray > 0.09) hopTo(x, z, 0.22, 0.07)
		yield time * 0.6 - 0.12
		want({ squash: -0.07, open: 1.6 })
		yield 0.12
		want(pleased)
		yield Math.random() < 0.3 ? between(0.9, 1.5) : between(0.25, 0.6)
	}

	function* scramble() {
		// Across your view, whichever way that is.
		const way = Math.random() < 0.5 ? -1 : 1
		const x = Math.cos(bearing) * way
		const z = -Math.sin(bearing) * way
		const lean = (k) => ({ leanX: x * k, leanZ: z * k })
		const reach = between(0.7, 0.82)
		const steps = [
			[-0.12, 0.15, 0.08, -0.08], // the wrong way first
			[0.28, 0.17, 0.11, 0.14],
			[0.62, 0.17, 0.12, 0.17],
			[1, 0.26, 0.2, 0.32],
		]
		want({ squash: 0.2, bow: 0.1, open: 1.3, spin: cheat() })
		yield between(0.4, 0.5)
		want({ ...skyward, squash: -0.03 })
		speed.squash -= 5
		const time = toss(mouthAt(x * reach, z * reach, x * 0.32, z * 0.32), between(1.9, 2.4))
		const running = steps.reduce((sum, [, seconds]) => sum + seconds, 0)
		yield time - running - 0.16
		want({ open: 3.1, brow: 0.2, bend: 0.3, droop: -0.6, squash: 0.12 })
		yield 0.16
		want({ squash: 0 })
		for (const [far, seconds, height, tip] of steps) {
			hopTo(x * reach * far, z * reach * far, seconds, height)
			want(lean(tip))
			yield seconds
		}
		// Got it. Now she only has to stay up.
		want({ ...lean(0.25), open: 0.4, pupil: 0, y: 0, bow: 0, bend: 0.35, droop: 0.3 })
		yield 0.28
		want({ ...lean(0.36), open: 3, pupil: 1, brow: 0.2, droop: -0.8 })
		yield 0.34
		want(lean(-0.07))
		yield 0.2
		jolt(0.26, 2.4)
		want(lean(0))
		yield 0.22
		// Not a sound, not a breath.
		want({ open: 2.9, brow: 0.18, bend: 0, x: 0, droop: -0.35, squash: -0.04 })
		yield between(0.55, 0.85)
		const side = Math.random() < 0.5 ? -1 : 1
		for (const look of [side, -side]) {
			want({ x: look })
			yield 0.15
			want({ spin: wrap(bearing - root.rotation.y) + look * 0.8 })
			yield between(0.8, 1.2)
		}
		// Nobody. Then it never happened.
		want({ ...pleased, open: 0.7, brow: -0.02, x: 0, spin: cheat() })
		yield between(0.45, 0.7)
		hopTo(body.x / 2, body.z / 2, 0.28, 0.08)
		yield 0.42
		hopTo(0, 0, 0.28, 0.08)
		yield between(0.7, 1.5)
	}

	function* play() {
		yield* fetch()
		let more = true
		while (more) {
			const good = practised ? Math.floor(between(1, 5)) : 2
			practised = true
			for (let i = 0; i < good; i++) yield* practise()
			yield* scramble()
			more = Math.random() < 0.65
		}
		want(EASY)
		putAway(false)
		yield 0.8
	}

	function innocent() {
		script = null
		wait = between(2.5, 5)
		want(EASY)
		if (hop || body.x || body.z) hopTo(0, 0, 0.26, 0.08)
		putAway(true)
	}

	// Your ball lying close by, or on a line that passes near her in the next two seconds.
	const coming = (ball) => {
		if (ball.owner !== 'you' || ball.gone) return false
		const dx = home.x - ball.x
		const dz = home.z - ball.z
		const v = ball.vx ** 2 + ball.vz ** 2
		const u = v > 1 ? THREE.MathUtils.clamp((dx * ball.vx + dz * ball.vz) / v, 0, 2) : 0
		return Math.hypot(dx - ball.vx * u, dz - ball.vz * u) < 5
	}

	function moveBody(dt) {
		for (let left = dt; left > 1e-6; left -= 1 / 120) {
			const step = Math.min(left, 1 / 120)
			for (const key in goal) {
				const [pull, damp] = SPRINGS[key]
				speed[key] += (pull * pull * (goal[key] - now[key]) - 2 * damp * pull * speed[key]) * step
				now[key] += speed[key] * step
			}
		}
		if (hop) {
			hop.age += dt
			const u = Math.min(1, hop.age / hop.time)
			body.x = THREE.MathUtils.lerp(hop.from.x, hop.x, u)
			body.z = THREE.MathUtils.lerp(hop.from.z, hop.z, u)
			body.y = hop.from.y * (1 - u) + 4 * hop.height * u * (1 - u)
			if (u === 1) {
				hop = null
				jolt(0.1, 1.6)
			}
		}
		rattle.age += dt
		root.position.x += body.x
		root.position.y += body.y
		root.position.z += body.z

		const hands = [0, 1].map((i) => {
			const late = Math.max(0, rattle.age - 0.012 * i)
			const ring = rattle.size * Math.exp(-7 * late)
			return {
				lift: ring * Math.abs(Math.sin(30 * late)),
				droop:
					now.droop + 1.1 * ring * Math.sin(47 * late) - body.y + 0.025 * (i ? -1 : 1) * speed.spin,
			}
		})
		figure.act({
			...now,
			lean: Math.hypot(now.leanX, now.leanZ),
			toward: Math.atan2(now.leanX, now.leanZ) - root.rotation.y,
			open: Math.max(0.12, now.open),
			pupil: THREE.MathUtils.clamp(now.pupil, 0, 1),
			wink: 0,
			hands,
		})
		pot.scale.set(1 + 0.7 * now.squash, 1 - now.squash, 1 + 0.7 * now.squash)
	}

	function moveCup(dt) {
		age += dt
		root.updateMatrix()
		pot.updateMatrix()
		point.set(0, RIM, 0).applyMatrix4(pot.matrix).applyMatrix4(root.matrix)
		held.copy(root.quaternion).multiply(pot.quaternion).multiply(askew)
		if (mode === 'air') {
			const { from, to, vy, time, axis, turns } = flight
			const u = Math.min(1, age / time)
			at.lerpVectors(from, to, u)
			at.y = from.y + vy * u * time - (CUP_GRAVITY / 2) * (u * time) ** 2
			turn.copy(flight.turn).premultiply(tumble.setFromAxisAngle(axis, 2 * Math.PI * turns * u))
			if (u === 1) {
				slip.subVectors(at, point)
				become('mouth')
				jolt(0.16, 2.6)
			}
		} else if (mode === 'away') {
			const { from, vy, gravity, time } = flight
			const u = Math.min(1, age / time)
			at.lerpVectors(from, place, THREE.MathUtils.smoothstep(u, 0, 1))
			at.y = from.y + vy * u * time - (gravity / 2) * (u * time) ** 2
			turn.slerpQuaternions(flight.turn, level, THREE.MathUtils.smoothstep(u, 0, 0.9))
			if (u === 1) become('home')
		}
		if (mode === 'mouth') {
			at.copy(point).addScaledVector(slip, Math.exp(-18 * age))
			turn.slerp(held, 1 - Math.exp(-12 * dt))
		} else if (mode === 'home') {
			// It rocks on its foot a moment before it stands still.
			const rock = age < 0.6 ? 0.3 * Math.exp(-8 * age) * Math.sin(28 * age) * (1 - age / 0.6) : 0
			at.copy(place)
			at.y += 0.09 * Math.abs(Math.sin(rock))
			turn.copy(level).multiply(tumble.setFromAxisAngle(FORWARD, rock))
		}
		cup.position.copy(at).sub(rug.position).applyQuaternion(unturn)
		cup.quaternion.copy(unturn).multiply(turn)
	}

	function step(dt, sim, engaged) {
		const p = sim.player
		const distance = Math.hypot(p.x - home.x, p.y - ground, p.z - home.z)
		const disturbed = engaged || distance < COMPANY || sim.balls.some(coming)
		bearing = Math.atan2(p.x - home.x, p.z - home.z)
		if (script) {
			if (disturbed) innocent()
			else {
				clock -= dt
				while (script && clock <= 0) {
					const cue = script.next()
					if (cue.done) {
						script = null
						wait = between(4, 9)
					} else clock += cue.value
				}
			}
		} else if (!disturbed && distance > ALONE && mode === 'home' && (wait -= dt) <= 0) {
			script = play()
			clock = 0
			resting = false
		}
		awake += ((script ? 1 : 0) - awake) * (1 - Math.exp(-6 * dt))
		if (!script && awake < 0.001) awake = 0
		if (resting) return

		moveBody(dt)
		const before = mode
		moveCup(dt)
		if (before === 'away' && mode === 'home' && hurried) clink(p)
		const quiet = Object.keys(goal).every(
			(key) => Math.abs(now[key] - goal[key]) < 0.002 && Math.abs(speed[key]) < 0.02,
		)
		if (script || hop || !quiet || mode !== 'home' || age < 0.6 || rattle.age < 1) return
		resting = true
		Object.assign(now, EASY)
		for (const key in speed) speed[key] = 0
		const still = { lift: 0, droop: 0 }
		figure.act({ ...EASY, lean: 0, toward: 0, wink: 0, hands: [still, still] })
		pot.scale.setScalar(1)
	}
	return { step, awake: () => awake, state: () => ({ playing: !!script, cup: mode }) }
}
