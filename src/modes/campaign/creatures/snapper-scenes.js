import * as THREE from 'three'
import T from '../tune.js'
import { fetchingSnapper, rooms } from './fetching-snapper.js'

// Studio's clips of the Snapper at fetch: what he does in the World, played through once with a player who
// stands still, on his own floor with the middle of the level at 0. Only the ball's flight is made up here.

const FRAME = 1 / 60
const ring = { x: -10.5, z: 0 }

// `throws` is how the ball sets off. `from` is the mode the clip opens on, `before` how much earlier, `end`
// how long it lasts, `calls` the mode you call it in and `seenFrom` the side it is seen from, in radians.
export const fetchScenes = [
	{
		id: 'fetch',
		name: 'Fetch',
		from: 'notice',
		before: 0.5,
		end: 4,
		seenFrom: 0.5,
		throws: { x: -3, y: 0.8, z: -1.5, vx: -7, vy: 2.5, vz: -0.6 },
	},
	{
		id: 'return',
		name: 'Bring it back',
		from: 'got',
		before: 0.2,
		end: 7,
		seenFrom: 0.9,
		throws: { x: -3, y: 0.8, z: -1.5, vx: -7, vy: 2.5, vz: -0.6 },
	},
	{
		id: 'drag',
		name: 'Called home with it',
		from: 'drag',
		before: 0.5,
		end: 3.2,
		seenFrom: 0.8,
		calls: 'carry',
		throws: { x: -3, y: 0.8, z: -1.5, vx: -7, vy: 2.5, vz: -0.6 },
	},
	{
		id: 'edge',
		name: 'Over the edge',
		from: 'edge',
		before: 0.4,
		end: 4,
		seenFrom: 1.2,
		throws: { x: -8, y: 1.4, z: -2, vx: -1, vy: 2, vz: -5 },
	},
]

const onFloor = ({ x, z }) =>
	rooms.some((r) => x > r.west && x < r.east && z > r.north && z < r.south)

function fly(ball) {
	ball.vy -= T.ballGravity * FRAME
	ball.x += ball.vx * FRAME
	ball.y += ball.vy * FRAME
	ball.z += ball.vz * FRAME
	if (ball.y > T.ballRadius || ball.y < -0.1 || !onFloor(ball)) return
	ball.y = T.ballRadius
	ball.vy = Math.abs(ball.vy) * T.bounce
	ball.vx *= 0.9
	ball.vz *= 0.9
	ball.bounced = true
}

export function playFetch({ from, before, end, calls, throws, seenFrom }, figure) {
	const start = {
		island: { level: 4, name: 'here', offset: { x: 0, y: 0, z: 0 } },
		figure,
		at: new THREE.Vector3(ring.x, 0, ring.z),
		ground: 0,
		rest: Math.PI / 2,
		bow() {},
	}
	figure.root.position.copy(start.at)
	figure.root.rotation.set(0, start.rest, 0)
	const fetching = fetchingSnapper([start], new Set(['here']), () => {})
	const { him } = fetching
	const player = { x: -1, y: 0, z: -2 }
	const sim = { player, balls: [] }
	const frames = []
	let call = null
	let opens = null
	for (let t = 0; t < 30; t += FRAME) {
		if (frames.length === 60) sim.balls.push({ owner: 'you', releasedAt: t, ...throws })
		const [ball] = sim.balls
		if (ball) fly(ball)
		if (him.mode === calls && him.age > 0.35) call ??= T.beckonBeat
		fetching(FRAME, sim, call)
		if (call !== null && (call -= FRAME) <= 0) {
			call = null
			sim.balls.length = 0
		}
		if (opens === null && him.mode === from) opens = frames.length
		frames.push({
			x: him.me.x,
			y: him.me.hop,
			z: him.me.z,
			yaw: him.mode === 'rest' ? start.rest : him.me.yaw,
			pose: him.pose(),
			clock: t,
			ball: sim.balls[0] && new THREE.Vector3(ball.x, ball.y, ball.z),
		})
		if (opens !== null && frames.length > opens + end / FRAME) break
	}
	const first = Math.max(0, (opens ?? 0) - Math.floor(before / FRAME))
	return {
		seenFrom,
		at: (t) => frames[Math.min(frames.length - 1, first + Math.floor(t / FRAME + 1e-6))],
	}
}
