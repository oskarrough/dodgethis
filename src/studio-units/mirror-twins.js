import * as THREE from 'three'
import { makeStyleMaterial } from '../core/stylepass.js'
import { mirrorPair } from '../modes/campaign/courts/mirror-pair.js'
import { mirrorTwins, POST_TOP } from '../modes/campaign/creatures/mirror-twins.js'

// The Mirror Twins (mirror-twins-figure.js) by the rules they have in the World, their posts brought together over
// the drop. The left one is on your side. `turned` is how far each is brought round from looking over its own
// terrace: a quarter turn inwards and both face you. In the last the far one begins with its back to you, as it must. `thrown` is when a ball comes at the near one, `hops` when
// the far one leaves the post or lands on it, and `away` how far off you stand.
const QUARTER = Math.PI / 2
const scenes = [
	{
		id: 'watch',
		name: 'It watches you',
		from: 1,
		end: 8,
		turned: [QUARTER, -QUARTER],
		walks: true,
	},
	{ id: 'duck', name: 'A ball comes', from: 1, end: 3.6, turned: [QUARTER, -QUARTER], thrown: 1.6 },
	{
		id: 'jig',
		name: 'Unwatched, it dances',
		from: 2.3,
		end: 4.4,
		turned: [0.35, -0.35],
		stares: true,
		hops: [0.92, 1.18, 1.73],
	},
	{
		id: 'stare',
		name: 'And winks',
		from: 11.3,
		end: 4.6,
		turned: [QUARTER, QUARTER],
		stares: true,
		away: 1.5,
	},
]
const FRAME = 1 / 60
const APART = 0.62 // from the middle to each of them
const SPEED = 12
const { westPost, eastPost } = mirrorPair

export function studioTwins() {
	return {
		id: 'mirror-twins',
		name: 'Mirror twins',
		group: 'world',
		actions: scenes.map(({ id, name, end, from, thrown, hops = [] }) => ({
			id,
			name,
			end,
			markers: thrown
				? [{ t: thrown - from, kind: 'dash' }]
				: hops.map((t) => ({ t, kind: 'knock' })),
		})),
		follow: new THREE.Vector3(1.7, 1.3, 0.7),
		build(holder) {
			const owned = []
			const own = (thing) => (owned.push(thing), thing)
			const stone = own(makeStyleMaterial('sand'))
			const stem = own(new THREE.BoxGeometry(0.27, POST_TOP, 0.27))
			for (const side of [-1, 1]) {
				const post = new THREE.Mesh(stem, stone)
				post.position.set(side * APART, POST_TOP / 2, 0)
				holder.add(post)
			}
			const stands = [-1, 1].map((side) => {
				const stand = new THREE.Group()
				stand.position.x = side * APART
				holder.add(stand)
				return stand
			})
			const ground = new THREE.Group()
			let scene, frame, leaving, twins
			function begin(next) {
				leaving?.abort()
				leaving = new AbortController()
				twins = mirrorTwins(ground, leaving.signal)
				;[...ground.children].forEach((twin, i) => {
					twin.position.set(0, POST_TOP, 0)
					stands[i].add(twin)
					stands[i].rotation.y = next.turned[i]
				})
				scene = next
				frame = 0
			}
			const eye = new THREE.Vector3()
			const camera = { eye, quaternion: new THREE.Quaternion() }
			const look = new THREE.Matrix4()
			const across = new THREE.Vector3(eastPost.x, POST_TOP + 0.35, eastPost.z)
			function step() {
				const now = ++frame * FRAME
				const walk = scene.walks ? Math.sin(now * 0.8) : 0
				const player = {
					x: westPost.x - (scene.away ?? 2.6) + (scene.walks ? 0.9 * Math.cos(now * 0.53) : 0),
					y: 0,
					z: westPost.z + 2.1 * walk,
				}
				eye.set(player.x, 1.6, player.z)
				camera.quaternion.setFromRotationMatrix(
					look.lookAt(
						eye,
						scene.stares ? across : new THREE.Vector3(westPost.x, 1, westPost.z),
						THREE.Object3D.DEFAULT_UP,
					),
				)
				const ball = {
					x: westPost.x,
					y: POST_TOP + 0.4,
					z: westPost.z + SPEED * (now - scene.thrown),
					vx: 0,
					vy: 0,
					vz: SPEED,
					gravity: 0,
				}
				twins(FRAME, player, camera, Math.abs(now - scene.thrown) < 1 ? [ball] : [])
			}
			const seen = { center: new THREE.Vector3(0, 0.72, 0), yaw: 0, pitch: 0.12 }
			return {
				follow: () => seen,
				draw(t, action) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || at < frame) begin(next)
					while (frame < at) step()
				},
				dispose() {
					leaving?.abort()
					for (const thing of owned) thing.dispose()
				},
			}
		},
	}
}
