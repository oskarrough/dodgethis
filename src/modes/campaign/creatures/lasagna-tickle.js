import * as THREE from 'three'
import { along, length, scutes } from '../courts/lasagna-coil.js'
import { yourBall } from './your-throw.js'

// Halfway up her back Lasagna is ticklish. One soft gold spot lies in the middle of a stair and quivers
// as you come near. Walk over it and she chuckles once, and nothing else. Hop on it or off it, or hit it with
// the ball, and she laughs out loud: a hump runs up her back, and if you are by the spot you
// go bouncing after it, land on a stair further up and see it run on ahead of you to her head.
//
// The hump is drawn (`laugh` in lasagna-figure.js); her stones never move. While it has you, your place
// is written straight into the player, along the middle of her back, so there is no edge to fall from.
//
// Hook: `const tickle = lasagnaTickle()`, then `tickle.step(dt, player, balls, awake)` each frame.
// `awake` is false while she is out of her bed. `tickle.turn` is how far her back bent under you this
// frame, in radians, for the view to follow.

export const TICKLE = {
	at: 53, // metres along her: the stair nearest to this has the spot
	size: 0.6, // metres from its middle to its edge
	hop: 1.2, // metres from its middle that a landing counts
	ball: 0.85, // and the ball
	air: 0.2, // seconds off the ground that make a hop of a step
	near: 9, // metres at which it starts to quiver
	reach: [-9, 5], // metres below and above the spot where a laugh picks you up
	// Metres along her where it sets you down. Lower than 68 her next coil hangs so near that a hop
	// shoves you sideways, up to 3 m and off her.
	to: 69,
	pace: 5.5, // m/s it carries you, on average
	bounce: 3.6, // metres to a bounce, about
	high: 0.42, // metres to a bounce
	clear: 0.22, // metres over the line of her back, so that no stair is in the way
	hump: 0.6, // metres the hump lifts her stairs
	ahead: 3.4, // metres it keeps in front of you, where you can see it
	on: 15, // m/s at which the hump runs on without you
	rest: 1, // seconds after a laugh before she can laugh again
}
const { smoothstep, lerp } = THREE.MathUtils

const stair = scutes.reduce((a, b) => {
	const off = (c) => Math.abs((c.from + c.to) / 2 - TICKLE.at)
	return off(b) < off(a) ? b : a
})
const middle = (stair.from + stair.to) / 2
const place = along(middle)
export const ticklish = { s: middle, x: place.x, y: stair.top, z: place.z }

// Where on her back somebody stands or hops, in metres from her tail, or null.
function standing(p) {
	const [least, most] = TICKLE.reach
	let best = null,
		off = Infinity
	for (let s = middle + least; s <= middle + most; s += 0.2) {
		const q = along(s)
		const d = Math.hypot(p.x - q.x, p.z - q.z)
		if (d > q.wide || p.y < q.y - 0.4 || p.y > q.y + 1.8 || d >= off) continue
		off = d
		best = s
	}
	return best
}
const heading = (s) => {
	const a = along(s - 0.4),
		b = along(s + 0.4)
	return Math.atan2(a.x - b.x, a.z - b.z)
}

export function lasagnaTickle() {
	let ride = null // { t, s, from } while she carries you
	let aloft = 0,
		rest = 0,
		over = false,
		sprung = false // your last step was on the spot
	const tickle = {
		turn: 0,
		crest: { s: 0, high: 0 }, // the hump
		squash: 0, // 1 with the spot pressed flat
		eager: 0, // 1 with you beside it
		laughs: 0,
		event: null, // 'chuckle', 'laugh' or 'bounce', in the frame it happens
		riding: () => !!ride,
		step,
	}
	const { crest } = tickle

	function laugh(player) {
		tickle.laughs++
		tickle.event = 'laugh'
		tickle.squash = 1
		const s = player && standing(player)
		crest.s = s ?? middle
		crest.high = 0.01
		rest = Infinity
		if (s !== null && s !== undefined) {
			const far = TICKLE.to - s
			ride = {
				t: 0,
				s,
				far,
				time: far / TICKLE.pace,
				bounces: Math.round(far / TICKLE.bounce),
				from: { x: player.x, y: player.y, z: player.z },
			}
		}
	}

	function carry(dt, p) {
		const before = ride.s + ride.far * smoothstep(ride.t, 0, 1)
		const beat = Math.floor(ride.t * ride.bounces)
		ride.t = Math.min(1, ride.t + dt / ride.time)
		const s = ride.s + ride.far * smoothstep(ride.t, 0, 1)
		const q = along(s)
		const up = TICKLE.high * Math.abs(Math.sin(Math.PI * ride.bounces * ride.t))
		const k = smoothstep(ride.t, 0, 0.14)
		if (ride.t < 1 && Math.floor(ride.t * ride.bounces) > beat) tickle.event = 'bounce'
		p.x = lerp(ride.from.x, q.x, k)
		p.y = lerp(ride.from.y, q.y + TICKLE.clear, k) + up
		p.z = lerp(ride.from.z, q.z, k)
		p.vx = p.vy = p.vz = p.dash = 0
		p.grounded = false
		p.jumping = false
		const bend = heading(s) - heading(before)
		tickle.turn = Math.atan2(Math.sin(bend), Math.cos(bend))
		crest.s = s + TICKLE.ahead * k
		crest.high = TICKLE.hump * k
		if (ride.t < 1) return
		// Down on the stair itself, ready to walk on.
		p.y = scutes.find((c) => s < c.to).top
		p.grounded = true
		ride = null
		aloft = 0
	}

	function step(dt, player, balls, awake) {
		tickle.turn = 0
		tickle.event = null
		tickle.squash *= Math.exp(-5 * dt)
		if (ride) return carry(dt, player)
		if (crest.high) {
			crest.s += TICKLE.on * dt
			const left = 1 - smoothstep(crest.s, length - 12, length - 2)
			crest.high = Math.min(TICKLE.hump, crest.high + 3 * dt) * left
			if (crest.s >= length - 2) {
				crest.high = 0
				rest = TICKLE.rest
			}
		}
		rest = Math.max(0, rest - dt)
		if (!awake) {
			aloft = 0
			return
		}
		const from = (o) => Math.hypot(o.x - place.x, o.z - place.z)
		const ball = balls && yourBall(balls)
		const struck = ball && from(ball) < TICKLE.ball && Math.abs(ball.y - stair.top - 0.2) < 0.45
		let hopped = false
		if (player) {
			const far = Math.hypot(from(player), player.y - stair.top)
			tickle.eager = 1 - smoothstep(far, 2, TICKLE.near)
			const here = Math.abs(player.y - stair.top) < 0.3
			const landed = player.grounded && aloft > TICKLE.air
			// Her next coil hangs too low for a whole hop, so she has you as you leave the stair.
			const leapt = sprung && !player.grounded && player.vy > 0
			aloft = player.grounded ? 0 : aloft + dt
			sprung = player.grounded && here && from(player) < TICKLE.hop
			hopped = leapt || (landed && sprung)
			const under = player.grounded && here && from(player) < TICKLE.size
			if (under) tickle.squash = Math.max(tickle.squash, 0.6)
			if (under && !over && !hopped && !rest) tickle.event = 'chuckle'
			over = under
		}
		if (!rest && (hopped || struck)) laugh(player)
	}
	return tickle
}
