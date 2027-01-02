import * as THREE from 'three'
import { playSound } from '../sound-uses.js'
import { chairBody, SEAT } from './chair-figure.js'
import { clamp, easeOver, wrap } from './motion.js'
import { still, throwOf } from './your-throw.js'
import T from '../tune.js'

// A small rush-seated chair that lives at the far end of the Drowned Stair (courts/chair-terrace.js),
// sitting just in from the kerb with its face to the falls. It is old, a little out of true, and
// nobody has sat on it in years. Its face is the rail under the seat's front edge: two dark knots
// under the lip of the seat. Come close and it turns that face to you, without getting up. Its body
// is in chair-figure.js.
//
// Throw a ball past it and it bolts, all four legs going, under the table by the north wall, and
// stands there on the plate shaking. It comes out again only while it hears feet: every metre you
// walk brings it a little nearer home, and when you stop it stops too, caught with two legs in the
// air. It cannot hear you jump. Go right away and it creeps home by itself in the end.
//
// A ball that has nearly stopped is another matter. Let one roll to a standstill near it and it
// tiptoes round behind the ball, sets a front foot on it, looks you over, and knocks it back to you.

const C = {
	r: 0.24, // half its footprint, for the collider
	height: 0.58,
	scare: 1.7, // metres: a loose ball passing this close sends it under the table
	scareSpeed: 3, // m/s: a ball lying still is no fright
	bolt: 5.2, // m/s, flat out
	hold: 1, // metres of your footsteps it stays quite still under the table
	creep: 0.7, // metres it creeps for every metre you walk after that
	alone: 25, // metres: with nobody this near it comes home at its own pace
	homing: 0.8, // m/s, when alone
	stride: 0.11, // metres for each half step of a pair of legs
	swing: 0.42, // radians a leg swings fore and aft
	wary: 2.6, // metres: this close it turns to face you
	curious: 3, // metres: a gentle ball this near is worth getting up for
	gentle: 1.2, // m/s along the paving. A thrown ball sheds its last few m/s in a hand's breadth
	dares: 1.3, // m/s, tiptoeing out to the ball
	backs: 1, // m/s, and home again
	patience: 4, // seconds it gives itself to reach the ball
	nudge: 3.4, // m/s at most, with a little hop, which is about a metre and a half
}
// Where the ball lies when it stands over it: ahead of its middle, and out in front of one foot. A
// foot can swing right up over the ball from here without touching it.
const BALL = { ahead: 0.6, aside: 0.17 }
// Seconds after it has taken its stand.
const TRAP = { up: 0.24, on: 0.4, off: 1.42, drawn: 1.66, kick: 1.78, down: 2.3, end: 2.7 }
const REST = -Math.PI / 2 // facing west, at the falls

// Through each [seconds, value] in turn, stopping softly at every one.
function keyed(t, keys) {
	let value = keys[0][1]
	for (let i = 1; i < keys.length; i++)
		value +=
			(keys[i][1] - keys[i - 1][1]) * easeOver(t, keys[i - 1][0], keys[i][0] - keys[i - 1][0])
	return value
}
// The front leg's swing: up over the ball, down onto it, off and back, then through it.
const paw = (t) =>
	keyed(t, [
		[0, 0],
		[TRAP.up, 1.85],
		[TRAP.on, 1.6],
		[TRAP.off, 1.6],
		[TRAP.off + 0.1, 1.78],
		[TRAP.drawn, -0.4],
		[TRAP.kick + 0.07, 1.1],
		[TRAP.down, 0],
	])
// How far it leans over its other three feet, in metres: onto the ball, back, and into the kick.
const weight = (t) =>
	keyed(t, [
		[0, 0],
		[TRAP.up, -0.02],
		[TRAP.on, 0.1],
		[TRAP.off, 0.1],
		[TRAP.drawn, -0.05],
		[TRAP.kick, 0.07],
		[TRAP.down, 0],
	])

// `clear(a, b, y, own)` tells whether a chair, whose solid is `own`, could walk straight from one
// to the other on the floor at `y`.
export function chairFigure(scene, spots, signal, clear = () => true) {
	const { home, hide, rest = REST } = spots
	const { root, body, legs, dispose } = chairBody()
	scene.add(root)

	// The way home from under the table, along which it creeps.
	const path = { x: home.x - hide.x, z: home.z - hide.z }
	const length = Math.hypot(path.x, path.z)
	path.x /= length
	path.z /= length
	const homeward = Math.atan2(path.x, path.z)

	const at = { x: home.x, z: home.z }
	const solid = {
		x: at.x,
		z: at.z,
		halfX: C.r,
		halfZ: C.r,
		bottom: home.y,
		height: home.y + C.height,
	}
	// home, bolting, hidden (and creeping out), or out after a ball: meeting, trapping, returning
	let mode = 'home'
	let age = 0 // seconds it has been after the ball, or standing over it
	let known = null // the throw it has already made up its mind about
	let stand = null // how it will stand over the ball: its yaw, and which front foot it lifts
	let kicked = false
	const limb = { paw: 0, weight: 0, lean: 0, tilt: 0 }
	let yaw = rest
	let heard = 0 // metres of footsteps since it got under the table
	let out = 0 // metres it has crept along the way home
	let travelled = 0 // for the gait: a stride for every so far
	let gait = 0 // 0 with its feet together, 1 in full stride
	let t = 0
	let last = null // where the player stood last frame
	const ear = { gain: 0, pan: 0 }
	const eye = new THREE.Vector3()
	const right = new THREE.Vector3()

	function listen(camera) {
		if (!camera) return (ear.gain = 0)
		eye.copy(camera.eye)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const dx = at.x - eye.x,
			dz = at.z - eye.z
		const d = Math.hypot(dx, dz, home.y + 0.3 - eye.y)
		ear.gain = d > 24 ? 0 : 1 / (1 + (d / 4) ** 2)
		ear.pan = (0.8 * (dx * right.x + dz * right.z)) / Math.max(d, 1)
	}
	function sound(what, gain, rate, rateJitter = 0.08) {
		if (!ear.gain) return
		playSound(`chair.${what}`, {
			rate,
			rateJitter,
			spatial: { gain: gain * ear.gain, pan: ear.pan },
		})
	}

	function move(x, z) {
		const stepped = Math.hypot(x - at.x, z - at.z)
		const before = Math.floor(travelled / C.stride)
		travelled += stepped
		at.x = solid.x = x
		at.z = solid.z = z
		if (Math.floor(travelled / C.stride) === before) return
		if (mode === 'bolting') sound(before & 1 ? 'right' : 'left', 0.32, 1.5 + 0.2 * (before & 1))
		else sound('tiptoe', 0.18, 0.75)
	}

	function frightened(balls) {
		for (const b of balls) {
			const speed = Math.hypot(b[5], b[6], b[7])
			if (speed < C.scareSpeed) continue
			// Its own nudge is no surprise to it.
			if (kicked && b[0] === known.ball.id && b[10] === known.at) continue
			const rise = b[2] - home.y
			if (rise < -0.3 || rise > 1.9) continue
			if (Math.hypot(b[1] - at.x, b[3] - at.z) < C.scare) return true
		}
		return false
	}

	// Where its middle goes so that the ball lies before the foot it means to lift.
	function over(ball, { yaw, side }) {
		const s = Math.sin(yaw),
			c = Math.cos(yaw)
		const aside = side * BALL.aside
		return {
			x: ball.x - s * BALL.ahead - c * aside,
			z: ball.z - c * BALL.ahead + s * aside,
		}
	}
	// It would rather have the ball between you, and settles for an angle where there is no room.
	function plan(ball, player) {
		const you = Math.atan2(player.x - ball.x, player.z - ball.z)
		for (const off of [0, 0.5, -0.5, 1, -1])
			for (const side of [1, -1]) {
				const way = { yaw: you + off, side }
				const to = over(ball, way)
				const dx = to.x - at.x,
					dz = to.z - at.z
				const u = clamp(((ball.x - at.x) * dx + (ball.z - at.z) * dz) / (dx * dx + dz * dz || 1))
				// Not across the ball, nor into your shins, and never where it couldn't bolt from.
				if (Math.hypot(at.x + dx * u - ball.x, at.z + dz * u - ball.z) < 0.45) continue
				if (Math.hypot(to.x - player.x, to.z - player.z) < 0.95) continue
				if (clear(at, to, home.y, solid) && clear(to, hide, home.y, solid)) return way
			}
		return null
	}
	const gentle = (ball) =>
		ball.bounced &&
		Math.hypot(ball.vx, ball.vz) < C.gentle &&
		Math.abs(ball.vy) < 1 &&
		Math.abs(ball.y - home.y - T.ballRadius) < 0.15 &&
		Math.hypot(ball.x - at.x, ball.z - at.z) < C.curious

	// One tiptoe towards a place, unless you are in the way. True once it is there.
	function tiptoe(to, pace, dt, player) {
		const dx = to.x - at.x,
			dz = to.z - at.z
		const d = Math.hypot(dx, dz)
		if (d < 1e-3) return true
		const turn = wrap(Math.atan2(dx, dz) - yaw)
		if (d > 0.05) yaw += turn * Math.min(1, dt * 8)
		const go = Math.min(d, pace * dt * clamp(1.4 - Math.abs(turn)))
		const x = at.x + (dx / d) * go,
			z = at.z + (dz / d) * go
		const gap = Math.hypot(x - player.x, z - player.z)
		if (gap < 0.85 && gap < Math.hypot(at.x - player.x, at.z - player.z)) return false
		move(x, z)
		return d - go < 1e-3
	}

	function tend(dt, player, ball) {
		if (mode === 'home') {
			if (!ball || still(known, ball) || !gentle(ball)) return
			known = throwOf(ball)
			kicked = false
			stand = plan(ball, player)
			if (!stand) return
			mode = 'meeting'
			age = 0
		}
		age += dt
		if (mode === 'returning') {
			if (tiptoe(home, C.backs, dt, player)) mode = 'home'
			return
		}
		// You called it back, or something else has it. So much for that.
		if (!still(known, ball) || (mode === 'meeting' && age > C.patience)) {
			mode = 'returning'
			return
		}
		// A ball spent on the paving goes home by itself, but not while somebody is seeing to it.
		if (!kicked) Object.assign(ball, { rest: 0, settledAt: null })
		if (mode === 'meeting') {
			if (age < 0.3) {
				yaw += wrap(Math.atan2(ball.x - at.x, ball.z - at.z) - yaw) * Math.min(1, dt * 12)
				return
			}
			if (!tiptoe(over(ball, stand), C.dares, dt, player)) return
			const turn = wrap(stand.yaw - yaw)
			const go = turn * Math.min(1, dt * 9)
			yaw += go
			travelled += Math.abs(go) * 0.16
			if (Math.abs(turn) > 0.03) return
			mode = 'trapping'
			age = 0
			return
		}
		const passed = (at) => age >= at && age - dt < at
		if (passed(TRAP.on)) sound('trap', 0.5, 0.8, 0.04)
		if (passed(TRAP.on + 0.3)) sound('ponder', 0.3, 1.15)
		if (!kicked) Object.assign(ball, { vx: 0, vz: 0 })
		if (!kicked && age >= TRAP.kick) {
			kicked = true
			const you = Math.atan2(player.x - ball.x, player.z - ball.z)
			const way = yaw + clamp(wrap(you - yaw), -1.1, 1.1)
			const pace = clamp(2 * Math.hypot(player.x - ball.x, player.z - ball.z), 1.6, C.nudge)
			Object.assign(ball, {
				vx: Math.sin(way) * pace,
				vy: 1.4,
				vz: Math.cos(way) * pace,
				gravity: T.ballGravity,
			})
			sound('nudge', 0.5, 1, 0.04)
		}
		if (age >= TRAP.end) mode = 'returning'
	}

	function step(dt, player, balls, ball) {
		t += dt
		// Footsteps: what a grounded walker covers, never a jump or a ride through a portal.
		let steps = 0
		if (last && player.grounded) {
			const d = Math.hypot(player.x - last.x, player.z - last.z)
			if (d < 1) steps = d
		}
		last = { x: player.x, z: player.z }
		const alone = Math.hypot(player.x - home.x, player.z - home.z) > C.alone

		const exposed = mode === 'hidden' ? out > 0.3 : mode !== 'bolting'
		if (exposed && frightened(balls)) {
			mode = 'bolting'
			sound('scrape', 0.4, 2.3)
		}

		if (mode !== 'bolting' && mode !== 'hidden') tend(dt, player, ball)
		if (mode === 'bolting') {
			const dx = hide.x - at.x,
				dz = hide.z - at.z
			const d = Math.hypot(dx, dz)
			yaw += wrap(Math.atan2(dx, dz) - yaw) * Math.min(1, dt * 18)
			const go = Math.min(d, C.bolt * dt)
			if (d > 1e-4) move(at.x + (dx / d) * go, at.z + (dz / d) * go)
			if (d - go < 1e-3) {
				mode = 'hidden'
				heard = out = 0
				sound('bump', 0.45, 1.3, 0.04) // its back knocks the table
			}
		} else if (mode === 'hidden') {
			heard += alone ? (C.homing * dt) / C.creep : steps
			const want = Math.min(length, Math.max(0, heard - C.hold) * C.creep)
			// Turn round under the table to face the way out, then inch along it.
			yaw += wrap(homeward - yaw) * Math.min(1, dt * 6)
			if (want > out) {
				out = want
				move(hide.x + path.x * out, hide.z + path.z * out)
			}
			if (out >= length) mode = 'home'
		} else if (mode === 'home') {
			// At home: the falls, unless you are close, and then you.
			const dx = player.x - at.x,
				dz = player.z - at.z
			const near = Math.hypot(dx, dz) < C.wary && Math.abs(player.y - home.y) < 1
			const want = near ? Math.atan2(dx, dz) : rest
			yaw += wrap(want - yaw) * Math.min(1, dt * (near ? 2.5 : 1.2))
		}
	}

	function pose(dt = 0) {
		const stands = mode === 'home' || mode === 'trapping'
		gait += ((stands ? 0 : 1) - gait) * (1 - Math.exp(-dt * (stands ? 9 : 30)))
		// The legs swing in diagonal pairs, so a chair stopped mid-stride shows it.
		const phase = (travelled / C.stride) * Math.PI
		const swing = Math.sin(phase) * C.swing * gait
		legs[0].rotation.x = legs[2].rotation.x = swing
		legs[1].rotation.x = legs[3].rotation.x = -swing
		if (mode === 'trapping') {
			// Foot on the ball, it draws its back away from you, and then tries you from either side.
			const size = easeOver(age, TRAP.on, 0.25) * (1 - easeOver(age, TRAP.off, 0.2))
			limb.paw = paw(age)
			limb.weight = weight(age)
			limb.lean = -0.13 * size + 1.3 * limb.weight * (1 - size)
			limb.tilt = -stand.side * 0.17 * size * Math.cos(Math.max(0, age - TRAP.on - 0.45) * 4.5)
		} else for (const key in limb) limb[key] *= Math.exp(-dt * 14)
		// The feet stay where they are as the seat goes forward over them.
		for (const leg of legs) leg.rotation.x += Math.asin(limb.weight / SEAT)
		if (stand) legs[stand.side > 0 ? 1 : 0].rotation.x -= limb.paw + Math.asin(limb.weight / SEAT)
		const cowering = mode === 'hidden' && out < 0.05
		const tremble = cowering ? 0.006 : 0
		root.position.set(
			at.x + Math.sin(t * 83) * tremble + Math.sin(yaw) * limb.weight,
			home.y - SEAT + Math.sqrt(SEAT ** 2 - limb.weight ** 2),
			at.z + Math.cos(t * 71) * tremble + Math.cos(yaw) * limb.weight,
		)
		root.rotation.y = yaw
		body.position.y = SEAT + Math.abs(Math.sin(phase)) * 0.012 - (cowering ? 0.015 : 0)
		const lean = mode === 'bolting' ? 0.14 : mode === 'hidden' ? 0.06 : 0
		// It rests on its short leg, and rocks a little when it is content.
		const rock = mode === 'home' ? Math.sin(t * 0.9) * 0.018 + Math.sin(t * 2.1) * 0.006 : 0
		body.rotation.set(lean + limb.lean, 0, -0.03 + rock + limb.tilt)
	}

	function reset() {
		mode = 'home'
		yaw = rest
		heard = out = gait = 0
		last = known = stand = null
		kicked = false
		Object.assign(limb, { paw: 0, weight: 0, lean: 0, tilt: 0 })
		at.x = solid.x = home.x
		at.z = solid.z = home.z
		pose()
	}

	signal.addEventListener(
		'abort',
		() => {
			root.removeFromParent()
			dispose()
		},
		{ once: true },
	)

	reset()
	// `balls` are the frame's, to be wary of. `ball` is yours if it is loose, to trap and knock back.
	const update = (dt, player, balls = [], camera = null, ball = null) => {
		if (!dt) return
		listen(camera)
		step(Math.min(dt, 1 / 20), player, balls, ball)
		pose(Math.min(dt, 1 / 20))
	}
	update.solid = solid
	// For the plates: feet like anyone's.
	update.weight = () => ({ x: at.x, y: home.y, z: at.z, r: C.r })
	update.reset = reset
	update.state = () => ({ mode, heard, out })
	return update
}
