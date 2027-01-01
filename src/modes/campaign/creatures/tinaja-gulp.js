import * as THREE from 'three'
import T from '../tune.js'
import { onBus } from '../../../core/audio.js'
import { playSound } from '../sound-uses.js'
import { SPIT, jarVoice } from './jar-voice.js'
import { bump } from './motion.js'
import { soloCatch } from './tinaja-solo-catch.js'
import { lob, warmWelcome } from './tinaja-welcome.js'
import { yourBall } from './your-throw.js'

// Tinaja's habit on her rug in Potter's Yard: hit her anywhere and she swallows your ball, thinks about
// it, and lobs it back to your hand. Catch it and she is so pleased that the next lob goes higher, and by
// the third she pretends to spit before she does. She would rather you didn't know how pleased. Between
// times she is glad to see you, and sorry to see you go (tinaja-welcome.js).

const GULP_RADIUS = 1.05 // metres round its axis that count as fed to it: generous on purpose
const CHEW = 0.9 // seconds before the ball comes back
const FAKE = 0.55 // and how much longer when it pretends first
const NEAR = 11 // metres: it watches you this close

const HIC = '/sfx/kept/tap--tick-005.ogg'
const GLEE = '/sfx/kept/ball-hit--impact-glass-heavy-003.ogg'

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

export function gulp(guest) {
	const { start } = guest
	const { root } = start.figure
	const solo = soloCatch(guest, (player) => sound(HIC, player, 0.5, 1.5))
	const welcome = warmWelcome(guest, {
		hopped: (player) => sound(GLEE, player, 0.35, 1.7),
		landed: (player) => sound(HIC, player, 0.6, 0.8),
	})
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
	// Her foot and her rim: with both in view, so is anything she does.
	const outline = [0.3, mouth].map(
		(y) => new THREE.Vector3(guest.home.x, start.ground + y, guest.home.z),
	)
	const flying = (ball) => Math.hypot(ball.vx, ball.vz) > 1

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

	const habit = (dt, sim, busy, inviting, inView) => {
		eat(dt, sim, busy)
		const engaged = busy || inviting || !!meal || !!thrown
		const p = sim.player
		const distance = Math.hypot(p.x - start.at.x, p.z - start.at.z)
		solo.step(dt, sim, engaged || welcome.busy(distance))
		const bowing = start.bowAge !== null && start.bowAge < 1
		welcome.step(dt, {
			player: p,
			distance,
			level: Math.abs(p.y - start.ground) < 3,
			taken: engaged || bowing || sim.balls.some((b) => flying(b) && solo.coming(b)),
			seen: () => outline.every((point) => inView(point)),
			ready: solo.ready,
			caught: glad,
			rally: streak,
			now: t,
		})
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
			if (!busy && p.held !== null) welcome.empty()
		}
		if (!meal) {
			const ball = yourBall(sim.balls)
			if (ball && !busy && t - spat > 0.5 && fed(ball, dt)) {
				meal = ball
				thrown = null
				chewed = 0
				swallowed = t
				const gain = 1 / (1 + (distance / 6) ** 2)
				const right = (start.at.x - p.x) * Math.cos(p.yaw) - (start.at.z - p.z) * Math.sin(p.yaw)
				const pan = THREE.MathUtils.clamp((1.15 * right) / Math.max(distance, 1), -0.9, 0.9)
				if (distance < 24)
					onBus('world', () => playSound('tinaja.gulp', { spatial: { gain, pan } }))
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
			if (p.held === thrown.id && sim.balls.includes(thrown)) {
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
		if ((near || welcome.busy()) && !busy)
			start.rest = Math.atan2(p.x - start.at.x, p.z - start.at.z)
		const ease = 1 - composing(busy, dt)
		const calm = (1 - solo.awake()) * (1 - welcome.presence())
		const eager = leaning(near && p.held !== null, dt) * (1 - welcome.presence())
		const doze = drowsing(!near, dt) * calm
		const full = chewing(!!meal, dt)
		breathed += dt * (near ? 3.2 : 1.6)
		const breath = Math.sin(breathed) * calm
		const swallow = bump((t - swallowed) / 0.45)
		const hic = bump((t - hiccup) / 0.3)
		const slump = bump((t - sulk) / 1.1)
		// A challenge can be what makes it spit, so that it always sees through.
		const retch = lob(t - spat)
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
	}
	habit.state = () => ({ full: !!meal, streak, solo: solo.state(), welcome: welcome.state() })
	return habit
}
