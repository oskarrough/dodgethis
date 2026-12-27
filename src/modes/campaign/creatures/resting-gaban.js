import T from '../tune.js'
import { G, createCoat, politely } from './gaban.js'
import { ASKS } from './gaban-figure.js'
import { TURN, turnAt, turnTakes } from './gaban-juggle.js'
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
// Hook: `const gabans = restingGabans(starts, answers, say, eager, clear)`, then `gabans(dt, sim, challenged)` each frame once the
// walk has posed its creatures. A `dt` of 0 holds everything, and `challenged` is the start now being
// accepted. `gabans.reset()` on a restart.
//
// Just beaten for the first time he may sit out of your way instead and point where you go next:
// `gabans.sitAside(start, spot, onward)`, both in the World. Challenge him or throw him a ball and he gets
// up. Leave him behind and he is back at his place.

// `juggles(start)` says who has a turn to show (gaban-juggle.js). The first exchange is the plain one, and
// from the second on he performs. Challenge him or go out of earshot and he begins again with the plain one.

// While he is `eager` (Level 6's until it is won, Level 2's while it is the next to win) Gabán notices you as you come up to him: he starts, turns to you and hops with
// all six hands out for your ball, over and over. Walk past him and he turns after you and asks again.
// `eager(start)` says whether he is that keen, `clear(a, b)` whether he can see you, `start.calls` has him call for
// it again at once (comes-after.js), and `gabans.minds(start)` says whether he has you in his eye, for the walk to
// turn him by.

// Metres: he sees you come, sees you even if you look elsewhere, and loses you. Then the cosine of how far off
// your view he may be when he first starts, seconds between two askings, and how high he hops.
const SPOTS = { from: 15, near: 6, lost: 22, view: 0.8, pause: 0.9, hop: 0.3 }
// He calls as he notices you and the first time you walk past him. After that the hopping goes on in silence,
// but for a quieter call now and then.
const CALLS = { every: 20, quiet: 0.4 } // seconds, and how loud
const EARSHOT = 30 // metres: further off he only stands there
const LEFT_BEHIND = 14 // metres from where he sits, before he goes back to his place
const RISING = 0.35 // seconds to get up again
const SEATED = 5 // seconds since he sat down, as far as the drawing cares

const PERFORMING = ['juggle', 'tada', 'fumble', 'bow', 'shrug']

function restingGaban(start, answers, say, eager, clear, juggles) {
	// Level 6's has another floor under him while he sits in the channel (channel-gaban.js).
	const { figure, at, scale, bodies } = start
	const coat = createCoat()
	let t = 0
	let known = null // the throw he has had, or has made himself
	let held = null // the ball in his hands
	let taken = false // for a Challenge, so he keeps it
	let lobbed = null // the ball on its way back to you

	let exchanges = 0 // balls of yours he has had in this game
	let saves = 0 // of his turns that you have rescued, one after another
	let fell = null // when the ball he sent you came down with nobody under it
	let stood = null // where you were when he took the ball

	let aside = null // where he rests otherwise, and which way he points
	let spotted = false // he has seen you, and wants your ball
	let ahead = false // you have him before you
	let passed = false // you have walked past him since he noticed you
	let calledAt = -Infinity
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
		if (challenged || held) return
		if (start.calls) {
			start.calls = false
			spotted = true
			return ask('startle', sim, true)
		}
		if (player.held === null) return
		const eye = { x: player.x, y: player.y + T.eye, z: player.z }
		const sees = () => clear(eye, { x: at.x, y: start.ground + bodies[0].top, z: at.z })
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

	const cue = (act, sim, loud = 1) =>
		say({ kind: 'gaban', act, x: at.x, y: start.ground, z: at.z, loud }, sim.player)
	const go = (mode, sim, loud = 1) => {
		Object.assign(coat, { was: coat.mode, mode, since: t })
		voice = null
		if (sim && loud) cue(mode, sim, loud)
	}
	const performing = () => PERFORMING.includes(coat.mode)
	function perform(sim) {
		const { x, y, z } = sim.player
		stood = { x, y, z }
		const beat = Math.max(TURN.least, TURN.beat * TURN.quicker ** saves)
		coat.turn = { beat, blind: saves > 0, flip: saves % 2 === 1, step: -1 }
		go('juggle')
		cue('inspect', sim, 0.6)
	}
	function finish(sim) {
		const { x, y, z } = figure.ballAt()
		const { blind } = coat.turn
		fell = null
		lob(sim, blind ? stood : sim.player, { x, y, z })
		go(blind ? 'tada' : 'fumble')
		if (!blind) cue('hit', sim, 0.6)
	}
	function flop(sim) {
		lobbed = null
		saves = 0
		go('shrug')
		cue('no', sim, 0.6)
	}
	// The ball is out of his hands, and so is the rest of it.
	function watch(sim) {
		const age = t - coat.since
		if (coat.mode === 'bow' || coat.mode === 'shrug') {
			if (age > TURN[coat.mode]) go('beg', sim)
			return
		}
		if (!lobbed) return go('guard')
		if (sim.player.held === lobbed.id && fell === null) {
			lobbed = null
			saves++
			go('bow')
			return cue('startle', sim)
		}
		if (lobbed.gone || age > TURN.lost) return flop(sim)
		if (lobbed.bounced) fell ??= t
		if (fell !== null && (coat.mode === 'fumble' || t - fell > TURN.proud)) flop(sim)
	}
	function forget() {
		start.performs = false
		exchanges = saves = 0
		if (!performing()) return
		lobbed = null
		go('guard')
		figure.draw({ t, coat })
	}
	function lob(sim, to = sim.player, hand) {
		const from = { x: at.x, y: start.ground, z: at.z, scale }
		Object.assign(held, politely(from, to, hand), {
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
		say({ kind: 'gaban', act: 'lob', x: at.x, y: start.ground, z: at.z }, sim.player)
	}

	function mind(dt, sim, challenged) {
		const ball = yourBall(sim.balls)
		const accepting = challenged === start && start.encounter.keepaway
		if (held && (held !== ball || !still(known, ball))) {
			held = null
			if (coat.mode === 'juggle' && !challenged) flop(sim)
			else go('guard')
		}
		if (challenged) {
			exchanges = saves = 0
			if (!held && performing()) go('guard')
		}
		if (held) {
			// Out of sight inside him: the one in his hands is drawn with them.
			const y = start.ground + scale
			const { x, z } = figure.root.position // he may be on his way to his post
			Object.assign(held, { x, y, z, vx: 0, vy: 0, vz: 0, rest: 0 })
			// Making off with it, he holds it up for you to see (channel-gaban.js).
			if ((start.flaunt || accepting) && coat.mode === 'inspect' && t - coat.since > 0.3)
				go('taunt', sim)
			if (accepting || (taken && (challenged === start || start.keeps))) return
			taken = false
			if (coat.mode === 'juggle' && !challenged) {
				const { turn } = coat
				const age = t - coat.since
				const { step } = turnAt(age, turn)
				if (step > turn.step) {
					turn.step = step
					cue(step === 5 && !turn.blind ? 'taunt' : 'guard', sim)
				}
				if (age > turnTakes(turn)) finish(sim)
				return
			}
			if (challenged || t - coat.since > G.look) lob(sim)
			return
		}
		if (performing()) watch(sim)
		else if (lobbed && sim.player.held === lobbed.id) {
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
		if (!ball || (challenged && !accepting) || still(known, ball)) return
		const { wide, high } = start.reach ?? { wide: 0, high: 0 }
		const { ground } = start
		const lip = ground + bodies[0].top + high
		const body = { x: at.x, z: at.z, ground, lip, r: bodies[0].r + wide }
		if (!touch(ball, body, dt)) return
		known = throwOf(ball)
		taken = !accepting && answers(start, ball)
		held = ball
		lobbed = null
		if (exchanges > 0 && !taken && !challenged && juggles(start)) perform(sim)
		else go('inspect', sim)
		exchanges++
	}

	return {
		step(dt, sim, challenged) {
			const { player } = sim
			t += dt
			if (!held && Math.hypot(player.x - at.x, player.z - at.z) > EARSHOT) return forget()
			mind(dt, sim, challenged)
			start.holds = !!held
			start.performs = performing()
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
			if (coat.mode === 'taunt') {
				const { wave = null, hops = false } = start.flaunt ?? {}
				if (wave !== null || hops)
					figure.root.position.y += scale * SPOTS.hop * Math.abs(Math.sin((age * Math.PI) / 0.42))
				return figure.draw({ t, coat: { ...coat, wave } })
			}
			if (!spotted || challenged || coat.mode !== 'beg') return figure.draw({ t, coat })
			// He scoops every hand in towards his belly, and all of him leaves the floor.
			figure.root.position.y += scale * SPOTS.hop * Math.abs(Math.sin((age * Math.PI) / 0.8))
			figure.draw({ t, coat, kept: ASKS.after + age })
		},
		start,
		// In the middle of a game he does not turn his back on you.
		minds: () => spotted || performing() || (juggles(start) && (!!lobbed || coat.mode !== 'guard')),
		sitAside,
		rise,
		reset() {
			rise()
			known = held = lobbed = null
			start.holds = start.performs = false
			spotted = ahead = passed = false
			exchanges = saves = 0
			calledAt = -Infinity
			voice = null
			Object.assign(coat, createCoat())
			figure.draw({ t, coat })
		},
	}
}

export function restingGabans(starts, answers, say, eager, clear, juggles) {
	const all = starts
		.filter(({ encounter }) => encounter.jars[0]?.preset === 'gaban')
		.map((start) => restingGaban(start, answers, say, eager, clear, juggles))
	const frame = (dt, sim, challenged) => {
		if (dt > 0) for (const one of all) one.step(Math.min(dt, 1 / 20), sim, challenged)
	}
	// With Enter you hand him the ball. It makes the short flight from your palm to his chest
	// in view, and he catches and carries it just as he does a throw of your own.
	frame.offer = (start, sim) => {
		const { at, ground } = start
		if (sim.click() !== 'throw') return
		const ball = yourBall(sim.balls)
		if (!ball) return
		const time = 0.44
		ball.vx = (at.x - ball.x) / time
		ball.vz = (at.z - ball.z) / time
		ball.vy = (ground + 1.4 - ball.y) / time + 0.5 * time * ball.gravity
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
