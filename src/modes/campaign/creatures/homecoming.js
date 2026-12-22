import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import T from '../tune.js'
import { doorSnapper } from './door-snapper.js'

// A creature you have beaten does not stay in its ring. Once you are looking elsewhere it moves into
// Potter's Yard, lays down a rug and takes up a habit. The first to arrive is the Yard's own jar,
// which eats your ball: hit it anywhere and it swallows, thinks about it, and lobs the ball back to
// your hand. Catch it and it is so pleased that the next lob goes higher, and by the third it
// pretends to spit before it does. Challenge it again and it hops back to its ring.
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
// and the lodger brings its own.
const ARRIVALS = [
	{ level: 1, home: { x: 2.4, z: 108.8 }, rest: -1.9, habit: gulp },
	{ level: 4, home: { x: -5.25, z: 104.6 }, rest: Math.PI / 2, lodger: doorSnapper },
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
		part(new THREE.CylinderGeometry(0.13, 0.09, 0.22, 8), 'cream', rug, 1.02, 0.135, 0.8)
		part(new THREE.TorusGeometry(0.07, 0.022, 6, 12), 'cream', rug, 1.17, 0.14, 0.8)
		part(new THREE.CircleGeometry(0.1, 8).rotateX(-Math.PI / 2), 'ink', rug, 1.02, 0.247, 0.8)
		rug.visible = false
		scene.add(rug)
		return rug
	}

	const ground = starts.find((s) => s.island.level === 1).ground
	const guests = ARRIVALS.filter((a) => !a.lodger || yard.kiln).map((arrival) => {
		const { level, home, rest, habit, lodger } = arrival
		const start = starts.find((s) => s.island.level === level)
		if (lodger) {
			const bed = new THREE.Vector3(home.x, ground, home.z)
			return { start, home: bed, moved: false, lodger: lodger(scene, bed, rest, yard, signal) }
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
	const sphere = new THREE.Sphere(new THREE.Vector3(), 1.6)
	function unseen(point, player) {
		if (Math.hypot(point.x - player.x, point.z - player.z) < UNSEEN) return false
		sphere.center.set(point.x, point.y + 0.8, point.z)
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
		if (!dt) return
		const step = Math.min(dt, 1 / 20)
		frustum.setFromProjectionMatrix(
			matrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse),
		)
		for (const guest of guests) {
			const { start, ring, home, lodger } = guest
			if (lodger) {
				if (guest.moved) lodger.step(step, sim)
				else if (cleared.has(start.island.name) && unseen(home, sim.player)) move(guest)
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
			root.position.x = THREE.MathUtils.lerp(ring.x, home.x, k)
			root.position.z = THREE.MathUtils.lerp(ring.z, home.z, k)
			root.position.y += Math.abs(Math.sin(k * Math.PI * 3)) * 0.55 * (k < 1 ? 1 : 0)
			guest.habit(step, sim, answering || k < 1)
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

const GULP = '/sfx/kept/loose.hit--impact-wood-medium-001.ogg'
const SPIT = '/sfx/kept/camp--popup-popup-002.ogg'
const HIC = '/sfx/kept/tap--tick-005.ogg'
const GLEE = '/sfx/kept/ball-hit--impact-glass-heavy-003.ogg'

const bump = (u) => (u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0)

function gulp({ start }) {
	const { root } = start.figure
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

	function sound(url, player, gain, rate) {
		const d = Math.hypot(start.at.x - player.x, start.at.z - player.z)
		if (d < 24)
			playSample(url, {
				rate,
				rateJitter: 0.04,
				spatial: { gain: gain / (1 + (d / 6) ** 2), pan: 0 },
			})
	}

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
	function spit(ball, player) {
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

	const habit = (dt, sim, busy) => {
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
			if (chewed >= wait || busy) spit(meal, p)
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
		if (busy) return

		// Alone it dozes, leaning back in the sun. Company wakes it, and a ball in your hand makes it
		// tip its mouth your way and fidget.
		if (near) start.rest = Math.atan2(p.x - start.at.x, p.z - start.at.z)
		const eager = near && p.held !== null
		const doze = near ? 0 : 1
		const breath = Math.sin(t * (near ? 3.2 : 1.6))
		const swallow = (t - swallowed) / 0.45
		const chew = meal ? Math.sin(t * 15) : 0
		const retch = bump((t - spat + 0.02) / 0.4) || bump((t - hiccup) / 0.3)
		const joy = (t - glad) / 0.9
		const slump = bump((t - sulk) / 1.1)
		const squash = 0.015 * breath + 0.22 * bump(swallow) - 0.2 * retch + 0.05 * chew + 0.12 * slump
		root.scale.set(scale * (1 + squash * 0.7), scale * (1 - squash), scale * (1 + squash * 0.7))
		root.rotation.x +=
			-0.14 * doze +
			(eager ? 0.2 + 0.03 * Math.sin(t * 9) : 0) -
			0.3 * bump(swallow) +
			0.35 * retch +
			0.18 * slump
		root.rotation.z = (meal ? 0.07 : 0.025 * doze) * Math.sin(t * (meal ? 9 : 0.9))
		if (joy > 0 && joy < 1) {
			const hops = Math.min(streak, 3)
			root.position.y += Math.abs(Math.sin(joy * Math.PI * 2)) * 0.18 * hops
			root.rotation.y += bump(joy) * 0.5 * Math.sin(joy * Math.PI * 6)
		}
	}
	habit.state = () => ({ full: !!meal, streak })
	return habit
}
