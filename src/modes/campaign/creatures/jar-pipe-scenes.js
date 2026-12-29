import * as THREE from 'three'
import T from '../tune.js'
import { GAP, jarPipe } from './jar-pipe.js'

// Studio's clips of the two joined jars: the World's own doings, played through once with the pair set side by
// side instead of eighteen metres apart, and you in front of them. Only the ball's flight is made up here.

const FRAME = 1 / 60
const APART = 2.2 // metres to either side of the doorway they look for each other in
const BACK = 1 // and behind it, so that you see their faces
const SCALE = T.shooters.find((s) => s.id === 'tinaja').scale
const YOU = 6

// `from` is the second of the whole journey on which the clip opens, and `calls` when you call the ball.
export const pipeScenes = [
	{ id: 'gulp', name: 'Swallowed', from: 0, end: 2.4 },
	{ id: 'burp', name: 'Up out of the other', from: 1.2, end: 4 },
	{ id: 'look', name: 'Neither will discuss it', from: 4, end: 5 },
	{ id: 'call', name: 'Called out of the middle', from: 0.6, end: 3.4, calls: 1.4 },
]

export function playPipe({ from, end, calls }, figures) {
	let acted = null
	const starts = figures.map((figure, i) => {
		const side = i ? 1 : -1
		const at = new THREE.Vector3(GAP.x + side * APART, 0, GAP.z - BACK)
		figure.root.scale.setScalar(SCALE)
		return {
			island: { level: i ? 8 : 7 },
			encounter: { jars: [{ preset: 'big' }] },
			figure: { root: figure.root, mouth: figure.mouth, act: (pose) => (acted[i] = pose) },
			at,
			ground: 0,
			scale: SCALE,
			bodies: [{ r: 0.918 }],
		}
	})
	acted = figures.map(() => null)
	const pipe = jarPipe(starts, undefined, () => {})
	const player = { x: GAP.x, y: 0, z: GAP.z + YOU, yaw: 0 }
	const ball = { owner: 'you', releasedAt: 0, x: GAP.x - 0.4, y: 1.2, z: GAP.z + 4 }
	const time = 0.16
	Object.assign(ball, {
		vx: (GAP.x - APART - ball.x) / time / 1.2,
		vy: 0.6,
		vz: (GAP.z - BACK - ball.z) / time / 1.2,
	})
	const sim = { player, balls: [ball], t: 0 }
	const frames = []
	for (let t = 0; t < from + end + 0.2; t += FRAME) {
		sim.t = t
		ball.vy -= T.ballGravity * FRAME
		ball.x += ball.vx * FRAME
		ball.y += ball.vy * FRAME
		ball.z += ball.vz * FRAME
		if (ball.y < T.ballRadius) {
			ball.y = T.ballRadius
			ball.vy *= -T.bounce
		}
		if (calls !== undefined && t >= calls) sim.balls.length = 0
		for (const { figure, at } of starts) {
			figure.root.position.copy(at)
			figure.root.rotation.set(0, 0, 0)
		}
		pipe(FRAME, sim, null, false)
		frames.push({
			jars: figures.map(({ root }, i) => ({
				x: root.position.x - GAP.x,
				y: root.position.y,
				scale: root.scale.clone(),
				pose: acted[i],
			})),
			ball: sim.balls[0] && new THREE.Vector3(ball.x - GAP.x, ball.y, ball.z - GAP.z),
		})
	}
	return (t) => frames[Math.min(frames.length - 1, Math.floor((from + t) / FRAME + 1e-6))]
}
