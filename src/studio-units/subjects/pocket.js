import * as THREE from 'three'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { createHand } from '../../modes/campaign/hand.js'
import { createSimulation } from '../../modes/campaign/sim.js'
import T from '../../modes/campaign/tune.js'

// Pocket Puffer in your glove, seen from your own eye, while you fire and walk by the rules of the fight
// on a bare floor. `spits` are when you click and `walks` from when until when you hold W, in real
// seconds; `vents` is a right-click, which empties him early. The world crawls while you stand still, as in play, and so does he.
const FRAME = 1 / 60
const spits = [0.4, 0.95, 1.5]
const scenes = [
	{ id: 'reload', name: 'Empty, walk, ready', end: 5.4, spits, walks: [[2.7, 5.4]] },
	{
		id: 'halfway',
		name: 'Stops halfway',
		end: 6,
		spits,
		walks: [
			[2.3, 2.95],
			[4.2, 6],
		],
	},
	{ id: 'vent', name: 'Lets go early', end: 4.6, spits: [0.4], vents: 1.3, walks: [[2.2, 4.6]] },
	{ id: 'eager', name: 'Fires at once', end: 4.6, spits: [...spits, 3.16], walks: [[2, 4.6]] },
]

const SIZE = 20 // the glove is a hand's breadth across, which is too small for Studio's lens
const TILE = 1.5
const FAR = 24 // of paving, further than any scene walks
const still = new THREE.Quaternion()

function pocketPuffer() {
	return {
		id: 'pocket-puffer',
		of: 'puffer',
		scene: 'In your glove',
		name: 'Pocket Puffer',
		group: 'world',
		actions: scenes.map(({ id, name, end, spits }) => ({
			id,
			name,
			end,
			markers: spits.map((t) => ({ t, kind: 'spit' })),
		})),
		// The room round the glove, and the lens that puts Studio's camera where your eye is.
		follow: new THREE.Vector3(0.24, 0.22, 0.04).multiplyScalar(SIZE),
		fov: 50,
		build(holder) {
			const owned = []
			const own = (thing) => (owned.push(thing), thing)
			const stage = new THREE.Group()
			stage.scale.setScalar(SIZE)
			stage.position.y = T.eye * SIZE
			holder.add(stage)
			const hand = createHand(
				stage,
				own,
				own(new THREE.SphereGeometry(T.heldRadius, 20, 14)),
				own(makeStyleMaterial('ink')),
			)
			// The joints of the paving go by beneath as you walk.
			const floor = new THREE.Group()
			floor.position.y = -T.eye
			stage.add(floor)
			const slab = new THREE.Mesh(
				own(new THREE.BoxGeometry(12, 0.02, 2 * FAR)),
				own(makeStyleMaterial('hole', { flat: true })),
			)
			slab.position.y = -0.01
			floor.add(slab)
			const line = own(makeStyleMaterial('scenery', { flat: true }))
			const joints = new THREE.Group()
			floor.add(joints)
			const joint = (width, depth, x, z) => {
				const mesh = new THREE.Mesh(own(new THREE.BoxGeometry(width, 0.01, depth)), line)
				mesh.position.set(x, 0, z)
				joints.add(mesh)
			}
			for (let i = -4; i <= 4; i++) joint(0.03, FAR, i * TILE, -FAR / 2 + 6)
			for (let z = 6; z > 6 - FAR; z -= TILE) joint(12, 0.03, 0, z)

			const eye = new THREE.Vector3()
			const seen = { center: new THREE.Vector3(-0.145, -0.1, -0.265), yaw: 0, pitch: 0 }
			const { x, y, z } = seen.center
			seen.yaw = Math.atan2(-x, -z)
			seen.pitch = Math.asin(-y / seen.center.length())
			seen.center.multiplyScalar(SIZE).add(stage.position)

			let scene, sim, frame, scale, burst, walked, told
			function begin(next) {
				scene = next
				sim = createSimulation(
					{ seed: 1, pocketPuffer: true, spawn: { x: 0, z: 0, pitch: 0 }, jars: [], boxes: [] },
					[],
					() => true,
					{ bounds: {} },
				)
				frame = walked = told = burst = 0
				scale = T.idle
				hand.reset()
				step(0)
			}
			// One frame of the clock in index.js, for somebody who only fires and walks ahead.
			function step(dt) {
				const now = frame * FRAME
				const bob = () => Math.sin(walked * 2.2) * 0.035
				if (scene.spits.some((t) => Math.round(t / FRAME) === frame)) {
					sim.click(bob())
					burst = T.burst
				}
				if (scene.vents && Math.round(scene.vents / FRAME) === frame) {
					hand.beckon()
					sim.reloadPuffer()
				}
				const walking = scene.walks.some(([from, to]) => now >= from && now < to)
				burst = Math.max(0, burst - dt)
				const target = walking || burst > 0 ? 1 : T.idle
				scale += (target - scale) * Math.min(1, (target > scale ? T.rise : T.fall) * dt)
				const from = sim.player.z
				sim.step(dt * scale, {
					move: { x: 0, z: walking ? -1 : 0 },
					yaw: 0,
					pitch: 0,
					dash: false,
					jump: false,
				})
				walked += Math.abs(sim.player.z - from)
				for (; told < sim.facts.length; told++)
					if (sim.facts[told].kind === 'throw') hand.start(sim.facts[told])
				hand.draw(eye, still, dt, bob(), false, false, { ...sim.frame(), velocity: { vy: 0 } })
				joints.position.z = walked
			}
			return {
				follow: () => seen,
				// The glove remembers, so going back plays it again from the start.
				draw(t, action) {
					const at = Math.round(t / FRAME)
					const next = scenes.find(({ id }) => id === action)
					if (next !== scene || at < frame) begin(next)
					while (frame < at) {
						frame++
						step(FRAME)
					}
				},
				dispose() {
					stage.removeFromParent()
					for (const thing of owned) thing.dispose()
				},
			}
		},
	}
}

export const after = 'puffer-breath'
export const subjects = [pocketPuffer()]
