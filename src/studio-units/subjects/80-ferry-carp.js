import * as THREE from 'three'
import { aqueductFlow } from '../../modes/campaign/courts/aqueduct-water.js'
import { waterRings } from '../../modes/campaign/courts/ferry-skips.js'
import { clayPalette } from '../../modes/campaign/courts/light.js'
import { ferryCarp } from '../../modes/campaign/creatures/ferry-carp.js'

// The ferry carp (ferry-carp-figure.js) in a stretch of the current, by the rules it has in the World. You stand at the
// near end. `marks` is how many times your ball skipped, and `from` is how long ago it sank when the clip opens.
const scenes = [
	{ id: 'land', name: 'Lands, and slaps its tail', marks: 3, from: 2.55, end: 3.2 },
	{ id: 'answer', name: 'Leaps home along your marks', marks: 3, from: 0.5, end: 5.2 },
	{ id: 'back', name: 'Only a dark back', marks: 2, from: 0.5, end: 3 },
]
const FRAME = 1 / 100 // the World's own step
const WATER = 0.55
const YOU = { x: 0, y: WATER, z: 12 }
const clamp = THREE.MathUtils.clamp

function studioCarp() {
	return {
		id: 'ferry-carp',
		name: 'Ferry carp',
		group: 'world',
		actions: scenes.map(({ id, name, end }) => ({ id, name, end, markers: [] })),
		follow: new THREE.Vector3(2.3, 1.5, 2.3),
		build(holder) {
			const owned = []
			const own = (thing) => (owned.push(thing), thing)
			const time = { value: 0 }
			const light = {
				plate: { value: own(new THREE.DataTexture(new Uint8Array(4), 1, 1)) },
				frame: { value: new THREE.Vector4(1e6, 1e6, 1, 1) }, // a shadow plate that lies nowhere near
				sun: { value: new THREE.Vector3(...clayPalette.light.dir) },
			}
			aqueductFlow(holder, light, time, own).surface({
				cx: 0,
				width: 4,
				y: WATER,
				zStart: -16,
				zEnd: 14,
				kind: 3,
			})
			const rings = waterRings(holder, own, WATER)
			const carp = ferryCarp(holder, own, {
				y: WATER,
				berth: (x, z) => ({ x: clamp(x, -1.05, 1.05), z }),
				ring: rings.ripple,
				say() {},
			})
			const seen = { center: new THREE.Vector3(), yaw: 0.1, pitch: 0.3 }
			let scene, frame
			function begin(next) {
				scene = next
				frame = 0
				carp.clear()
				rings.clear()
				carp.answer(
					[
						[0.25, 1],
						[-0.1, -2.6],
						[0.1, -6],
					]
						.slice(0, next.marks)
						.map(([x, z]) => ({ x, z })),
				)
			}
			return {
				follow() {
					seen.center.set(carp.at.x * 0.5 + 0.3, WATER + 0.2, carp.at.z)
					return seen
				},
				// What it does follows from what it did, so going back plays it again from the start.
				draw(t, action) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || at < frame) begin(next)
					for (; frame < at; frame++) {
						carp.step(FRAME, YOU, () => true)
						rings.step(FRAME)
					}
					time.value = frame * FRAME
				},
				dispose() {
					carp.dispose()
					rings.dispose()
					for (const thing of owned) thing.dispose()
				},
			}
		},
	}
}

export const subjects = [studioCarp()]
