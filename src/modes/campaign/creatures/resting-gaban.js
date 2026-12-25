import T from '../tune.js'
import { G, createCoat, politely } from './gaban.js'
import { ASKS } from './gaban-figure.js'
import { wrap } from './motion.js'
import { touch } from './jar-pipe.js'
import { still, throwOf, yourBall } from './your-throw.js'

// Gabán at rest in the World plays catch. Throw your ball at him and he takes it out of the air, looks it
// over and lobs it back to you. Catch that, and up go his arms and out come all six hands for another. It
// goes on for as long as you like, nobody is hurt, and it is all you need to know to beat him.
//
// Until you have beaten him a clean throw is a Challenge: he catches it, and takes it with him to his post.
// `answers(start, ball)` hears of it and says whether he does. From too far off he lobs it back as ever.
//
// The ball is yours in the simulation throughout, so a call brings it home out of his hands.
//
// Hook: `const gabans = restingGabans(starts, answers, say, eager, clear, onward)`, then `gabans(dt, sim, challenged)` each frame once the
// walk has posed its creatures. A `dt` of 0 holds everything, and `challenged` is the start now being
// accepted. `gabans.reset()` on a restart.
//
// Just beaten for the first time he may sit out of your way instead and point where you go next:
// `gabans.sitAside(start, spot, onward)`, both in the World. Challenge him or throw him a ball and he gets
// up. Leave him behind and he is back at his place.

// `onward(start)` is where he sends you, or null. Then he points there with every arm on that side when you come
// near, and throws your ball there in a high slow arc instead of back to you. Call it and it comes home as ever.

// Until Level 6 is won, its Gabán notices you as you come up to him: he starts, turns to you and hops with
// all six hands out for your ball, over and over. Walk past him and he turns after you and asks again.
// `eager(start)` says whether he is that keen, `clear(a, b)` whether he can see you, and
// `gabans.minds(start)` whether he has you in his eye, for the walk to turn him by.

// Metres: he sees you come, sees you even if you look elsewhere, and loses you. Then the cosine of how far off
// your view he may be when he first starts, seconds between two askings, and how high he hops.
const SPOTS = { from: 15, near: 6, lost: 22, view: 0.8, pause: 0.9, hop: 0.3 }
// He calls as he notices you and the first time you walk past him. After that the hopping goes on in silence,
// but for a quieter call now and then.
const CALLS = { every: 20, quiet: 0.4 } // seconds, and how loud
const EARSHOT = 30 // metres: further off he only stands there
// Sending you on: metres at which he starts to point, and stops, seconds he holds your ball, seconds he goes on
// pointing after it, how long it flies and what pulls it down, and how far to the side of his belly he points.
const SENDS = { near: 7, far: 9, holds: 1.9, after: 6, flight: 2.8, gravity: 5, wide: 1.15 }
const LEFT_BEHIND = 14 // metres from where he sits, before he goes back to his place
const RISING = 0.35 // seconds to get up again
const SEATED = 5 // seconds since he sat down, as far as the drawing cares

function restingGaban(start, answers, say, eager, clear, onward) {
	const { figure, at, scale, ground, bodies } = start
	const coat = createCoat()
	let t = 0
	let known = null // the throw he has had, or has made himself
	let held = null // the ball in his hands
	let taken = false // for a Challenge, so he keeps it
	let lobbed = null // the ball on its way back to you

	let aside = null // where he rests otherwise, and which way he points
	let spotted = false // he has seen you, and wants your ball
	let ahead = false // you have him before you
	let passed = false // you have walked past him since he noticed you
	let calledAt = -Infinity
	let way = null // where he sends you
	let sends = false // he is pointing there
	let sentAt = -Infinity // when he threw your ball there
	let voice = null // how loud he is asking this time, null when it is no asking of his own

	function ask(mode, sim, fresh) {
		const due = t - calledAt > CALLS.every
		const loud = fresh ? 1 : due ? CALLS.quiet : 0
		if (loud) calledAt = t
		go(mode, sim, loud)
		voice = loud
	}

	function spot(sim, challenged) {
		const { player } = sim
		const dx = at.x - player.x
		const dz = at.z - player.z
		const far = Math.hypot(dx, dz)
		if (!eager(start) || far > SPOTS.lost) return (spotted = passed = false)
		const facing = -dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)
		const before = ahead
		ahead = facing > (ahead ? 0 : SPOTS.view * far)
		if (challenged || held || player.held === null) return
		const eye = { x: player.x, y: player.y + T.eye, z: player.z }
		const sees = () => clear(eye, { x: at.x, y: ground + bodies[0].top, z: at.z })
		if (!spotted) {
			if (far > SPOTS.from || (!ahead && far > SPOTS.near) || !sees()) return
			spotted = true
			ask('startle', sim, true)
		} else if (before && !ahead && sees()) {
			ask('startle', sim, !passed)
			passed = true
		} else if (coat.mode === 'guard' && t - coat.since > SPOTS.pause && sees()) ask('beg', sim)
	}

	function rise() {
		if (!aside) return
		const { home, rest } = aside
		aside = null
		start.aside = false
		at.copy(home)
		start.rest = rest
		figure.root.position.copy(home)
		figure.root.rotation.y = rest
	}
	function sitAside(spot, onward, player) {
		rise()
		const facing = Math.atan2(player.x - spot.x, player.z - spot.z)
		aside = { home: at.clone(), rest: start.rest, onward, up: 0 }
		Object.assign(at, { x: spot.x, z: spot.z })
		start.rest = facing
		start.aside = true
		start.bowAge = 1 // no bow: he is in no state to
		figure.root.position.copy(at)
		figure.root.rotation.y = facing
	}

	const go = (mode, sim, loud = 1) => {
		Object.assign(coat, { was: coat.mode, mode, since: t })
		voice = null
		if (sim && loud)
			say({ kind: 'gaban', act: mode, x: at.x, y: ground, z: at.z, loud }, sim.player)
	}
	function lob(sim) {
		const from = { x: at.x, y: ground, z: at.z, scale }
		Object.assign(held, politely(from, sim.player), {
			gravity: T.ballGravity,
			releasedAt: sim.t,
			toss: true,
			bounced: false,
			rest: 0,
		})
		known = throwOf(held)
		lobbed = held
		held = null
		go('guard')
		say({ kind: 'gaban', act: 'lob', x: at.x, y: ground, z: at.z }, sim.player)
	}

	// High and slow, to the foot of the stair, for you to run after.
	function send(sim) {
		const dx = way.x - at.x
		const dz = way.z - at.z
		const d = Math.hypot(dx, dz)
		const from = {
			x: at.x + (dx / d) * 1.35 * scale,
			y: ground + 2.4 * scale,
			z: at.z + (dz / d) * 1.35 * scale,
		}
		const { flight, gravity } = SENDS
		Object.assign(held, from, {
			vx: (way.x - from.x) / flight,
			vy: (way.y + T.ballRadius - from.y) / flight + 0.5 * gravity * flight,
			vz: (way.z - from.z) / flight,
			gravity,
			releasedAt: sim.t,
			toss: true,
			bounced: false,
			rest: 0,
		})
		known = throwOf(held)
		held = lobbed = null
		sentAt = t
		go('guard')
		say({ kind: 'gaban', act: 'lob', x: at.x, y: ground, z: at.z }, sim.player)
	}

	// Turned so that the arms on one side point the way, and of the two sides the one that shows you his face.
	function point(dt, { player }, challenged) {
		const far = Math.hypot(player.x - at.x, player.z - at.z)
		sends =
			!!way &&
			!challenged &&
			!aside &&
			(!!held || t - sentAt < SENDS.after || far < (sends ? SENDS.far : SENDS.near))
		coat.sent = Math.max(0, Math.min(1, (coat.sent ?? 0) + (sends ? dt : -dt) / 0.35))
		if (!sends) return (start.towards = null)
		const there = Math.atan2(way.x - at.x, way.z - at.z)
		const you = Math.atan2(player.x - at.x, player.z - at.z)
		const off = (side) => Math.abs(wrap(there - side * SENDS.wide - you))
		if (!coat.sends || coat.sent < 0.1) coat.sends = off(1) < off(-1) ? 1 : -1
		coat.holding = !!held
		start.towards = there - coat.sends * SENDS.wide
	}

	function mind(dt, sim, challenged) {
		const ball = yourBall(sim.balls)
		if (held && (held !== ball || !still(known, ball))) {
			held = null
			go('guard')
		}
		if (held) {
			// Out of sight inside him: the one in his hands is drawn with them.
			const y = ground + scale
			const { x, z } = figure.root.position // he may be on his way to his post
			Object.assign(held, { x, y, z, vx: 0, vy: 0, vz: 0, rest: 0 })
			if (taken && challenged === start) return
			taken = false
			if (challenged || !way) {
				if (challenged || t - coat.since > G.look) lob(sim)
			} else if (t - coat.since > SENDS.holds) send(sim)
			return
		}
		if (lobbed && sim.player.held === lobbed.id) {
			lobbed = null
			coat.soft = true
			go('startle', sim)
		}
		if (coat.mode === 'startle' && t - coat.since > G.soft) {
			const loud = voice
			go('beg', sim, loud ?? 1)
			voice = loud
		}
		if (coat.mode === 'beg' && (challenged || t - coat.since > G.beg))
			go('guard', sim, voice === null || challenged ? 1 : 0)
		if (!ball || challenged || still(known, ball)) return
		const body = { x: at.x, z: at.z, ground, lip: ground + bodies[0].top, r: bodies[0].r }
		if (!touch(ball, body, dt)) return
		known = throwOf(ball)
		taken = answers(start, ball)
		held = ball
		lobbed = null
		go('inspect', sim)
	}

	return {
		step(dt, sim, challenged) {
			const { player } = sim
			t += dt
			if (!held && Math.hypot(player.x - at.x, player.z - at.z) > EARSHOT) return
			way = onward(start)
			mind(dt, sim, challenged)
			point(dt, sim, challenged)
			spot(sim, challenged)
			if (aside) {
				const dx = at.x - player.x
				const dz = at.z - player.z
				const behind = dx * Math.sin(player.yaw) + dz * Math.cos(player.yaw) > 0
				const busy = challenged || held || coat.mode !== 'guard'
				if (!busy && behind && Math.hypot(dx, dz) > LEFT_BEHIND) rise()
				else {
					// He gets up for a Challenge or a game of catch, and sits down again after the game.
					aside.up = Math.max(0, Math.min(RISING, aside.up + (busy ? dt : -dt)))
					// He keeps his eyes on you, so the way on may come to be at his other hand.
					const { y: turn } = figure.root.rotation
					const { onward, up } = aside
					const side =
						(onward.x - at.x) * Math.cos(turn) - (onward.z - at.z) * Math.sin(turn) < 0 ? -1 : 1
					if (up === 0) figure.draw({ t, coat: { ...coat, side, downAt: -9 }, beaten: SEATED })
					else figure.draw({ t, coat, beaten: up < RISING ? RISING - up : -1 })
					return
				}
			}
			const age = t - coat.since
			if (!spotted || challenged || coat.mode !== 'beg') return figure.draw({ t, coat })
			// He scoops every hand in towards his belly, and all of him leaves the floor.
			figure.root.position.y += scale * SPOTS.hop * Math.abs(Math.sin((age * Math.PI) / 0.8))
			figure.draw({ t, coat, kept: ASKS.after + age })
		},
		start,
		minds: () => spotted,
		sitAside,
		rise,
		reset() {
			rise()
			known = held = lobbed = null
			spotted = ahead = passed = false
			calledAt = -Infinity
			voice = start.towards = null
			sends = false
			sentAt = -Infinity
			Object.assign(coat, createCoat(), { sent: 0, sends: 0 })
			figure.draw({ t, coat })
		},
	}
}

export function restingGabans(starts, answers, say, eager, clear, onward = () => null) {
	const all = starts
		.filter(({ encounter }) => encounter.jars[0]?.preset === 'gaban')
		.map((start) => restingGaban(start, answers, say, eager, clear, onward))
	const frame = (dt, sim, challenged) => {
		if (dt > 0) for (const one of all) one.step(Math.min(dt, 1 / 20), sim, challenged)
	}
	// Says whether it was one of them.
	frame.sitAside = (start, ...where) => {
		const him = all.find((one) => one.start === start)
		him?.sitAside(...where)
		return !!him
	}
	frame.minds = (start) => all.some((one) => one.start === start && one.minds())
	frame.rise = () => all.forEach((one) => one.rise())
	frame.reset = () => all.forEach((one) => one.reset())
	return frame
}
