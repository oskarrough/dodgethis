import * as THREE from 'three'
import { chairFigure } from '../../modes/campaign/creatures/chair.js'
import { chairSpots } from '../../modes/campaign/courts/chair-terrace.js'
import { makeStyleMaterial } from '../../core/stylepass.js'

// The chair of the Drowned Stair (chair-figure.js) by the rules it has in the World, with its table.
// `from` is how long it has been there when the clip opens, `come` when you walk up to it, `thrown`
// when your ball goes by, and `walk` when it starts to hear your feet.
const scenes = [
	{ id: 'sit', name: 'Watching the falls, then you', from: 0, end: 6, come: 2 },
	{ id: 'bolt', name: 'A ball goes by', from: 0, end: 2.5, thrown: 0.7 },
	{ id: 'creep', name: 'Stealing home', from: 1.5, end: 4.2, thrown: 0, walk: 2 },
]
const FRAME = 1 / 60
const PACE = 1.6 // m/s, the speed of your feet while it creeps

function studioChair() {
	return {
		id: 'chair',
		name: 'Chair',
		group: 'world',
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
			const seen = { center: new THREE.Vector3(), yaw: -0.45, pitch: 0.3 }
			let scene, frame, leaving, chair
			function begin(next) {
				leaving?.abort()
				leaving = new AbortController()
				chair = chairFigure(holder, spots, leaving.signal)
				scene = next
				frame = 0
			}
			function step() {
				const now = frame++ * FRAME
				const near = now >= scene.come
				// Out of its sight you walk up and down, and only the sound of it counts.
				const walked = Math.max(0, now - scene.walk || 0) * PACE
				const player = near
					? { x: -0.9, y: 0, z: 1.5, grounded: true }
					: { x: -5 - walked, y: 0, z: 3, grounded: true }
				const balls = Math.abs(now - scene.thrown) < FRAME ? [[0, -0.6, 0.5, 0.6, 0, 9, 0, 0]] : []
				chair(FRAME, player, balls)
			}
			return {
				follow() {
					seen.center.set(chair.solid.x, 0.3, chair.solid.z)
					return seen
				},
				// What it does follows from what it did, so going back plays it again from the start.
				draw(t, action) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || at < frame) begin(next)
					while (frame < at) step()
				},
				dispose() {
					leaving?.abort()
					for (const mesh of furniture) mesh.geometry.dispose()
					wood.dispose()
				},
			}
		},
	}
}

export const subjects = [studioChair()]
