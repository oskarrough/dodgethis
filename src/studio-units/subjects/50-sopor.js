import * as THREE from 'three'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { sopor } from '../../modes/campaign/creatures/sopor.js'
import T from '../../modes/campaign/tune.js'

// Sopor (sopor-figure.js) beside his pool on West Glass, by the rules he has in the World. You stand across
// the water. `throws` are the moments your ball leaves your hand, and `from` is when the clip opens.
const scenes = [
	{ id: 'sleep', name: 'Asleep, and waving at you', from: 0, end: 6, throws: [] },
	{ id: 'catch', name: 'A game of catch', from: 0, end: 2.6, throws: [0.4] },
	{ id: 'stir', name: 'He stirs, and it plays asleep', from: 1.9, end: 3.4, throws: [0.4] },
	{ id: 'again', name: 'Another throw as he stirs', from: 2.4, end: 2.4, throws: [0.4, 2.5] },
	{ id: 'tug', name: 'The plates pulled over his eye', from: 4.1, end: 3, throws: [0.4, 4.3] },
]
const FRAME = 1 / 100 // the World's own step
const FLIGHT = 0.5 // seconds your ball takes to the water
const YOU = { x: 0.1, y: 1.3, z: 3.4 }
const ARM = { x: 0.68, y: T.ballRadius, z: 1.356 } // where the reflection's hand lies

function studioSopor() {
	return {
		id: 'sopor',
		name: 'Sopor',
		group: 'world',
		takes: [
			{ id: 'before', name: 'Before' },
			{ id: 'now', name: 'Now' },
		],
		actions: scenes.map(({ id, name, end, from, throws }) => ({
			id,
			name,
			end,
			markers: throws
				.map((t) => ({ t: t + FLIGHT - from, kind: 'hit' }))
				.filter(({ t }) => t > 0 && t < end),
		})),
		follow: new THREE.Vector3(2.4, 1.1, 2.6),
		build(holder) {
			const ground = new THREE.Group()
			holder.add(ground)
			const ball = new THREE.Mesh(
				new THREE.SphereGeometry(T.ballRadius, 20, 14),
				makeStyleMaterial('ammo'),
			)
			holder.add(ball)
			let scene, version, frame, leaving, dream, sim, place
			const there = new THREE.Matrix4() // where he lies on West Glass
			const back = new THREE.Matrix4()
			const inWorld = ({ x, y, z }) => new THREE.Vector3(x, y, z).applyMatrix4(there)
			function begin(next, take) {
				version = take
				leaving?.abort()
				place?.removeFromParent()
				leaving = new AbortController()
				const walk = new THREE.Group()
				dream = sopor(walk, leaving.signal, take)
				place = dream.berth.figure.root
				place.updateMatrix()
				there.copy(place.matrix)
				back.copy(there).invert()
				sim = { player: inWorld({ ...YOU, y: 0 }), balls: [], t: 0, hand: () => inWorld(YOU) }
				// Stand him in the middle of the stage, looking at you.
				ground.matrixAutoUpdate = false
				ground.matrix.copy(back)
				ground.matrixWorldNeedsUpdate = true
				ground.add(place)
				scene = next
				frame = 0
			}
			function step() {
				const was = sim.t
				sim.t = ++frame * FRAME
				if (scene.throws.some((t) => t > was && t <= sim.t)) {
					const from = inWorld(YOU)
					const v = inWorld(ARM).sub(from).divideScalar(FLIGHT)
					sim.balls = [
						{
							...from,
							vx: v.x,
							vy: v.y + 0.5 * T.ballGravity * FLIGHT,
							vz: v.z,
							owner: 'you',
							releasedAt: sim.t,
						},
					]
				}
				const [b] = sim.balls
				if (b) {
					b.x += b.vx * FRAME
					b.y += b.vy * FRAME
					b.z += b.vz * FRAME
					if (b.vx || b.vz) b.vy -= T.ballGravity * FRAME
					// Back in your hand.
					if (b.turnedAt && b.vx && sim.t - b.turnedAt > 0.55) sim.balls = []
				}
				dream.step(sim, FRAME)
				ball.visible = sim.balls.length > 0
				if (ball.visible) ball.position.copy(sim.balls[0]).applyMatrix4(back)
			}
			const seen = { center: new THREE.Vector3(0, 0.3, 0.7), yaw: 0.12, pitch: 0.42 }
			return {
				follow: () => seen,
				// What he does follows from what he did, so going back plays it again from the start.
				draw(t, action, take) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || version !== take || at < frame) begin(next, take)
					while (frame < at) step()
				},
				dispose() {
					leaving?.abort()
					ball.geometry.dispose()
					ball.material.dispose()
				},
			}
		},
	}
}

export const subjects = [studioSopor()]
