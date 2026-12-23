import * as THREE from 'three'
import { snapperHeight } from './snapper.js'
import { floorOf, F, snapperFetch } from './snapper-fetch.js'
import { yourBall } from './your-throw.js'
import T from '../tune.js'

// The Snapper of Level 4, once you have beaten him, at home in his ring. Throw your ball on his floor and
// he fetches it (snapper-fetch.js). He is only a figure there, so nothing about him can bite, knock or stop
// you, and the ball stays yours in the simulation all the while: a call brings it home from between his teeth
// as it would from anywhere else.
//
// Hook: `const fetching = fetchingSnapper(starts, cleared, cue)`, then `fetching(dt, sim, call, challenged)`
// each frame once the walk has posed its creatures, with `call` the seconds until a call is answered, or
// null. A `dt` of 0 holds him.

const LEVEL = 4
// His court and the arm of it that runs south, from the middle of the level.
export const rooms = [
	{ west: -14, east: 3, north: -5.5, south: 1 },
	{ west: -14, east: -7, north: -5.5, south: 5.5 },
]
const over = 3.4 // metres above his floor at which a ball is no longer his business
const wall = T.ballRadius + 0.04

export function fetchingSnapper(starts, cleared, cue) {
	const start = starts.find(({ island }) => island.level === LEVEL)
	const { island, figure, at, ground, rest } = start
	const floor = floorOf(
		rooms.map((r) => ({
			west: r.west + island.offset.x,
			east: r.east + island.offset.x,
			north: r.north + island.offset.z,
			south: r.south + island.offset.z,
		})),
	)
	const him = snapperFetch(4, { x: at.x, z: at.z, yaw: rest }, floor)
	const { me } = him
	const teeth = new THREE.Vector3()
	const was = new THREE.Vector3()
	let held = 0 // seconds the ball has been in his mouth
	let out = false
	let clock = 0

	const stand = (sim) => {
		figure.root.position.set(me.x, ground + me.hop, me.z)
		figure.root.rotation.set(0, me.yaw, 0)
		// As with the resting creatures, not from the inside.
		const p = sim.player
		figure.root.visible = Math.hypot(p.x - me.x, p.z - me.z) > 0.55
		figure.draw(him.pose(), clock)
	}

	function see(ball, dt) {
		const y = ball.y - ground
		return {
			x: ball.x,
			y,
			z: ball.z,
			vx: ball.vx,
			vz: ball.vz,
			on: y > -0.2 && y < over && floor.over(ball),
			thrown: ball.releasedAt,
			toss: ball.toss && !ball.bounced,
			flying: Math.hypot(ball.vx, ball.vz) > 4,
			// How near its last stride came to him.
			swept(p) {
				if (y > snapperHeight) return Infinity
				const sx = ball.vx * dt
				const sz = ball.vz * dt
				const l = sx * sx + sz * sz
				const u = l ? ((ball.x - p.x) * sx + (ball.z - p.z) * sz) / l : 0
				const k = Math.min(1, Math.max(0, u))
				return Math.hypot(ball.x - k * sx - p.x, ball.z - k * sz - p.z)
			},
			kick(vx, vz) {
				Object.assign(ball, { vx, vz, vy: 1.4, bounced: true, gravity: T.ballGravity })
			},
		}
	}

	function hold(ball, dt) {
		if (!held) was.set(ball.x, ball.y, ball.z)
		held += dt
		figure.bite(teeth)
		const k = Math.min(1, held / 0.09)
		teeth.lerpVectors(was, teeth, k)
		const { x, z } = floor.keep(teeth, wall)
		Object.assign(ball, {
			x,
			y: Math.max(ground + T.ballRadius + 0.01, teeth.y),
			z,
			vx: 0,
			vy: 0,
			vz: 0,
			toss: false,
			bounced: true,
			rest: 0,
			gravity: T.ballGravity,
		})
	}

	// The glove takes only a ball that is coming to it, so one that has been laid down for you never quite
	// stops: it leans your way, a finger's breadth a second.
	function offer(ball, p) {
		const d = Math.hypot(p.x - ball.x, p.z - ball.z) || 1
		Object.assign(ball, {
			vx: (0.02 * (p.x - ball.x)) / d,
			vy: 0,
			vz: (0.02 * (p.z - ball.z)) / d,
		})
	}

	const frame = (dt, sim, call, challenged) => {
		if (!cleared.has(island.name)) return
		if (challenged) him.recall()
		const p = sim.player
		const ball = yourBall(sim.balls)
		if (dt > 0) {
			clock += dt
			const near = floor.keep(p, 0)
			const you = {
				x: p.x,
				z: p.z,
				level: Math.abs(p.y - ground) < 2,
				far: Math.hypot(p.x - near.x, p.z - near.z) > F.far || Math.abs(p.y - ground) > 6,
				call,
			}
			if (him.mode === 'rest') me.yaw = figure.root.rotation.y
			const freed = him.step(dt, you, ball ? see(ball, dt) : null)
			if (freed && ball) Object.assign(ball, freed)
			for (const kind of him.cues.splice(0)) cue(kind, { x: me.x, y: ground, z: me.z })
		}
		if (him.mode === 'rest') {
			if (!out) return
			out = false
			held = 0
			figure.root.position.x = at.x
			figure.root.position.z = at.z
			start.bow(0)
			return
		}
		out = true
		stand(sim)
		if (ball && him.holding) hold(ball, dt)
		else {
			held = 0
			if (!ball || !him.keeps) return
			ball.rest = 0
			if (him.laid && Math.hypot(ball.vx, ball.vz) < 0.2) offer(ball, p)
		}
	}
	frame.reset = () => {
		him.reset()
		held = 0
	}
	frame.him = him
	return frame
}
