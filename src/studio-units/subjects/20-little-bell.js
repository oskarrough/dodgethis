import * as THREE from 'three'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { littleBell } from '../../modes/campaign/creatures/little-bell.js'
import T from '../../modes/campaign/tune.js'

// The little bell of the Sluice (little-bell-figure.js), by the rules it has in the World, in the corner you first see it in.
// `from` is how long it has been there when the clip opens, `come` when you walk up, how close and
// from which side. `miss` is when your ball goes past it, and `pair` has the small one beside it.
const scenes = [
	{ id: 'hide', name: 'Hiding, and a peek', from: 1.5, end: 7.5, come: 0, near: 9 },
	{ id: 'flee', name: 'Spotted', from: 0.5, end: 2.6, come: 1.2, near: 4 },
	{ id: 'ring', name: 'Tagged', from: 0.5, end: 4, come: 1, near: 0.95 },
	{ id: 'miss', name: 'A near miss', from: 0.5, end: 3, come: 0, near: 9, miss: 1 },
	{
		id: 'pair',
		name: 'A near miss, both of them',
		from: 0.5,
		end: 3.2,
		come: 0,
		near: 9,
		miss: 1,
		pair: true,
	},
]
const FRAME = 1 / 60
const NOOK = { x: 22.6, z: -8.6 }
const SIDE = 2.3 // the open side of the corner
const FLIGHT = 0.35 // seconds your ball takes to reach it, and flies on for
const WIDE = 0.75 // metres from its middle to the ball's

function studioBell() {
	return {
		id: 'little-bell',
		name: 'Little bell',
		group: 'world',
		takes: [
			{ id: 'before', name: 'Before' },
			{ id: 'now', name: 'Now' },
		],
		actions: scenes.map(({ id, name, end }) => ({ id, name, end, markers: [] })),
		follow: new THREE.Vector3(0.9, 0.9, 0.9),
		build(holder) {
			// Its corner of the court, moved to the middle of the stage.
			const archipelago = {
				islands: [{ level: 6, offset: new THREE.Vector3(-NOOK.x, 0, -NOOK.z) }],
				architecture: { stonework: [] },
			}
			const seen = { center: new THREE.Vector3(), yaw: SIDE, pitch: 0.2 }
			const shown = new THREE.Mesh(
				new THREE.SphereGeometry(T.ballRadius, 20, 14),
				makeStyleMaterial('ammo'),
			)
			holder.add(shown)
			let scene, version, frame, leaving, bell, small, ball
			function begin(next, take) {
				leaving?.abort()
				leaving = new AbortController()
				bell = littleBell(holder, archipelago, leaving.signal)
				small = next.pair
					? littleBell(holder, archipelago, leaving.signal, {
							cage: { x: NOOK.x, z: NOOK.z, half: 0.5 },
							leader: bell,
							freed: true,
						})
					: null
				ball = { releasedAt: 0, gone: false, vx: 0, vy: 0, vz: 0 }
				scene = next
				version = take
				frame = 0
			}
			// From where you stand, past its open side and on.
			function fly(since) {
				const along = -since * T.throwSpeed
				const [s, c] = [Math.sin(SIDE), Math.cos(SIDE)]
				Object.assign(ball, {
					x: s * along + c * WIDE,
					y: 0.5,
					z: c * along - s * WIDE,
					vx: -s * T.throwSpeed,
					vz: -c * T.throwSpeed,
				})
			}
			return {
				follow() {
					const { x, z } = bell.state()
					seen.center.set(x - NOOK.x, 0.33, z - NOOK.z)
					return seen
				},
				// What it does follows from what it did, so going back plays it again from the start.
				draw(t, action, take) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || version !== take || at < frame) begin(next, take)
					for (; frame < at; frame++) {
						const away = frame * FRAME < next.come ? 14 : next.near
						const player = {
							x: Math.sin(SIDE) * away,
							y: 0,
							z: Math.cos(SIDE) * away,
						}
						const since = frame * FRAME - next.from - next.miss
						const flying = Math.abs(since) < FLIGHT
						if (flying) fly(since)
						shown.visible = flying
						bell(FRAME, player, null, flying && take !== 'before' ? [ball] : [])
						small?.(FRAME, player, null)
					}
					if (!next.miss) shown.visible = false
					if (shown.visible) shown.position.copy(ball)
				},
				dispose() {
					leaving?.abort()
					shown.geometry.dispose()
					shown.material.dispose()
				},
			}
		},
	}
}

export const subjects = [studioBell()]
