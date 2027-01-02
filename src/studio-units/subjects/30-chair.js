import * as THREE from 'three'
import { chairFigure } from '../../modes/campaign/creatures/chair.js'
import { chairSpots } from '../../modes/campaign/courts/chair-terrace.js'
import { makeStyleMaterial } from '../../core/stylepass.js'
import T from '../../modes/campaign/tune.js'

// The chair of the Drowned Stair (chair-figure.js) by the rules it has in the World, with its table.
// `from` is how long it has been there when the clip opens, `come` when you walk up to it, `thrown`
// when your ball goes by, and `walk` when it starts to hear your feet.
// `rolls` is when your gentle ball comes bouncing in. Before, the chair let it lie.
const scenes = [
	{ id: 'sit', name: 'Watching the falls, then you', from: 0, end: 6, come: 2 },
	{ id: 'bolt', name: 'A ball goes by', from: 0, end: 2.5, thrown: 0.7 },
	{ id: 'creep', name: 'Stealing home', from: 1.5, end: 4.2, thrown: 0, walk: 2 },
	{ id: 'trap', name: 'A gentle ball', from: 0, end: 7.5, rolls: 0.2 },
]
const YOU = { x: -1.5, y: 0, z: 2.6, grounded: true } // where you stand when the ball is for you
const FRAME = 1 / 60
const PACE = 1.6 // m/s, the speed of your feet while it creeps

function studioChair() {
	return {
		id: 'chair',
		name: 'Chair',
		group: 'world',
		takes: [
			{ id: 'before', name: 'Before' },
			{ id: 'now', name: 'Now' },
		],
		actions: scenes.map(({ id, name, end, thrown, from }) => ({
			id,
			name,
			end,
			markers: thrown > from ? [{ t: thrown - from, kind: 'hit' }] : [],
		})),
		follow: new THREE.Vector3(0.8, 0.75, 0.8),
		build(holder) {
			const { home, hide, table } = chairSpots
			const local = (spot) => ({ x: spot.x - home.x, y: 0, z: spot.z - home.z })
			const spots = { home: local(home), hide: local(hide) }
			const wood = makeStyleMaterial('driftwood')
			const block = (w, h, x, y, z) => {
				const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), wood)
				mesh.position.set(x, y, z)
				holder.add(mesh)
				return mesh
			}
			const low = table.low - home.y
			const top = table.top - home.y
			const { x, z } = spots.hide
			const furniture = [block(table.half * 2, top - low, x, (low + top) / 2, z)]
			for (const sx of [-1, 1])
				for (const sz of [-1, 1]) {
					const out = table.half - 0.07
					furniture.push(block(0.08, low, x + sx * out, low / 2, z + sz * out))
				}
			const ballShape = new THREE.Mesh(
				new THREE.SphereGeometry(T.ballRadius, 20, 14),
				makeStyleMaterial('yours'),
			)
			holder.add(ballShape)
			const seen = { center: new THREE.Vector3(), yaw: -0.45, pitch: 0.3 }
			let scene, frame, leaving, chair, ball, version
			function begin(next) {
				leaving?.abort()
				leaving = new AbortController()
				chair = chairFigure(holder, spots, leaving.signal)
				scene = next
				frame = 0
				ball = null
				ballShape.visible = false
			}
			// The World's own rules for a loose ball on plain paving, in its own small steps.
			function roll() {
				const dt = FRAME / 2
				for (let i = 0; i < 2; i++) {
					ball.vy -= T.ballGravity * dt
					ball.x += ball.vx * dt
					ball.y += ball.vy * dt
					ball.z += ball.vz * dt
					if (ball.y < T.ballRadius) {
						ball.y = T.ballRadius
						ball.vy = Math.abs(ball.vy) * T.bounce
						ball.vx *= 0.75
						ball.vz *= 0.75
					}
				}
				ballShape.position.copy(ball)
			}
			function step() {
				const now = frame++ * FRAME
				const near = now >= scene.come
				// Out of its sight you walk up and down, and only the sound of it counts.
				const walked = Math.max(0, now - scene.walk || 0) * PACE
				if (!ball && now >= scene.rolls) {
					ball = { id: 0, releasedAt: 0, bounced: true, x: -1.45, y: 0.5, z: 2.1 }
					Object.assign(ball, { vx: 0.9, vy: 1, vz: -1.5 })
					ballShape.visible = true
				}
				if (ball) roll()
				const player = scene.rolls
					? YOU
					: near
						? { x: -0.9, y: 0, z: 1.5, grounded: true }
						: { x: -5 - walked, y: 0, z: 3, grounded: true }
				const balls = Math.abs(now - scene.thrown) < FRAME ? [[0, -0.6, 0.5, 0.6, 0, 9, 0, 0]] : []
				chair(FRAME, player, balls, null, version === 'before' ? null : ball)
			}
			return {
				follow() {
					seen.center.set(chair.solid.x, 0.3, chair.solid.z)
					return seen
				},
				// What it does follows from what it did, so going back plays it again from the start.
				draw(t, action, take) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || take !== version || at < frame) {
						version = take
						begin(next)
					}
					while (frame < at) step()
				},
				dispose() {
					leaving?.abort()
					for (const mesh of furniture) mesh.geometry.dispose()
					wood.dispose()
					ballShape.geometry.dispose()
					ballShape.material.dispose()
				},
			}
		},
	}
}

export const subjects = [studioChair()]
