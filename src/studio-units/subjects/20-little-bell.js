import * as THREE from 'three'
import { littleBell } from '../../modes/campaign/creatures/little-bell.js'

// The little bell of the Sluice (little-bell-figure.js), by the rules it has in the World, in the corner you first see it in.
// `from` is how long it has been there when the clip opens, `come` when you walk up, how close and
// from which side, and `leave` when you are off again.
const scenes = [
	{ id: 'hide', name: 'Hiding, and a peek', from: 1.5, end: 7.5, come: 0, near: 9 },
	{ id: 'flee', name: 'Spotted', from: 0.5, end: 2.6, come: 1.2, near: 4 },
	{ id: 'ring', name: 'Tagged', from: 0.5, end: 4, come: 1, near: 0.95 },
]
const FRAME = 1 / 60
const NOOK = { x: 22.6, z: -8.6 }
const SIDE = 2.3 // the open side of the corner

function studioBell() {
	return {
		id: 'little-bell',
		name: 'Little bell',
		group: 'world',
		actions: scenes.map(({ id, name, end }) => ({ id, name, end, markers: [] })),
		follow: new THREE.Vector3(0.9, 0.9, 0.9),
		build(holder) {
			// Its corner of the court, moved to the middle of the stage.
			const archipelago = {
				islands: [{ level: 6, offset: new THREE.Vector3(-NOOK.x, 0, -NOOK.z) }],
				architecture: { stonework: [] },
			}
			const seen = { center: new THREE.Vector3(), yaw: SIDE, pitch: 0.2 }
			let scene, frame, leaving, bell
			function begin(next) {
				leaving?.abort()
				leaving = new AbortController()
				bell = littleBell(holder, archipelago, leaving.signal)
				scene = next
				frame = 0
			}
			return {
				follow() {
					const { x, z } = bell.state()
					seen.center.set(x - NOOK.x, 0.33, z - NOOK.z)
					return seen
				},
				// What it does follows from what it did, so going back plays it again from the start.
				draw(t, action) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || at < frame) begin(next)
					for (; frame < at; frame++) {
						const away = frame * FRAME < next.come ? 14 : next.near
						const player = {
							x: Math.sin(SIDE) * away,
							y: 0,
							z: Math.cos(SIDE) * away,
						}
						bell(FRAME, player, null)
					}
				},
				dispose: () => leaving?.abort(),
			}
		},
	}
}

export const subjects = [studioBell()]
