import * as THREE from 'three'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { head, tower } from '../../modes/campaign/courts/lasagna-coil.js'
import { crownPost } from '../../modes/campaign/courts/lasagna-tower.js'
import { clayPalette } from '../../modes/campaign/courts/light.js'
import { night } from '../../modes/campaign/courts/night.js'
import { lasagnaFigure } from '../../modes/campaign/creatures/lasagna-figure.js'
import { ticklish } from '../../modes/campaign/creatures/lasagna-tickle.js'
import { lasagnaAsleep } from '../../modes/campaign/creatures/lasagna.js'
import T from '../../modes/campaign/tune.js'

// Lasagna (lasagna-figure.js) round her tower, by the rules she has in the World, seen whole and then from beside her head.
// `hits` are when your ball strikes the crown or her ticklish stair, and `comes` when you walk up to her
// head. By `dark` she is out, swimming round the World.
const FRAME = 1 / 60
const FLIGHT = 0.4 // seconds your ball takes to what it strikes
// Where you stand on the roof, on the side you see her from here, and the far edge you come from.
const standing = { x: tower.x + 2 * head.dz, z: tower.z - 2 * head.dx }
const far = { x: tower.x - 4 * head.dx, z: tower.z - 4 * head.dz }
const whole = [
	// Her breath runs down her in the shader, where scripts/check-motion.js can't see it.
	{ id: 'sleep', name: 'Asleep', end: 6.5, poses: true },
	{ id: 'laugh', name: 'Tickled', end: 6.5, hits: [0.8], at: ticklish, poses: true },
]
const close = [
	{ id: 'peek', name: 'One eye open', end: 6, you: true, comes: 0.8, poses: true },
	{ id: 'crown', name: 'Crowned', end: 9, you: true, hits: [0.8] },
	{ id: 'uncrown', name: 'And bareheaded again', end: 10, you: true, hits: [0.8, 4.5] },
	{ id: 'swim', name: 'Swims by night', end: 12, dark: true },
]

function lasagna(scenes, more) {
	return {
		name: 'Lasagna',
		group: 'world',
		...more,
		actions: scenes.map(({ id, name, end, poses, hits = [] }) => ({
			id,
			name,
			end,
			poses,
			markers: hits.map((t) => ({ t, kind: 'knock' })),
		})),
		build(holder) {
			const owned = []
			const ground = new THREE.Group()
			ground.position.set(-tower.x, -tower.court, -tower.z)
			holder.add(ground)
			const add = (geometry, role, x, y, z) => {
				const material = makeStyleMaterial(role, { flat: role === 'ammo' })
				owned.push(geometry, material)
				const mesh = new THREE.Mesh(geometry, material)
				mesh.position.set(x, y, z)
				ground.add(mesh)
				return mesh
			}
			const tall = tower.roof - tower.court
			const drum = new THREE.CylinderGeometry(tower.drum, tower.drum, tall, 48)
			add(drum, 'scenery', tower.x, tower.court + tall / 2, tower.z)
			const court = new THREE.CylinderGeometry(tower.half, tower.half, 0.3, 64)
			add(court, 'sand', tower.x, tower.court - 0.15, tower.z)
			const post = new THREE.CylinderGeometry(0.07, 0.1, crownPost.top - crownPost.foot, 12)
			add(post, 'scenery', crownPost.x, (crownPost.top + crownPost.foot) / 2, crownPost.z)
			const ball = add(new THREE.SphereGeometry(T.ballRadius, 20, 14), 'ammo', 0, 0, 0)

			const ring = add(
				new THREE.RingGeometry(0.3, 0.45, 32).rotateX(-Math.PI / 2),
				'cream',
				0,
				tower.roof + 0.03,
				0,
			)
			const sun = new THREE.Vector3(...clayPalette.light.dir)
			const figure = lasagnaFigure(sun)
			// Her whole length is seen from in front of her head, with the middle of the tower in the middle.
			const ahead = Math.atan2(head.dx, head.dz)
			const seen = { center: new THREE.Vector3(0, 7.5, 0), yaw: ahead + 0.6, pitch: 0.2 }
			let scene, frame, her, you
			// By night only while she is asked, for the hour is the whole World's.
			function inHerHour(act) {
				const hour = night.value
				night.value = scene.dark ? 1 : 0
				act()
				night.value = hour
			}
			function begin(next) {
				scene = next
				frame = 0
				her = lasagnaAsleep(ground, sun, new AbortController().signal, [], [], figure)
				you = scene.you ? { ...standing, y: tower.roof, vy: 0, grounded: true } : null
				if (scene.dark) inHerHour(her.visit)
			}
			function step() {
				frame++
				const now = frame * FRAME
				const hits = scene.hits ?? []
				const i = hits.findIndex((at) => now > at - FLIGHT && now <= at + FRAME)
				ball.visible = i >= 0
				if (ball.visible) {
					const at = scene.at ?? (i ? figure.crownRest.at : { ...crownPost, y: crownPost.top })
					const left = Math.max(0, (hits[i] - now) / FLIGHT)
					ball.position.set(at.x + 5 * left, at.y + 0.2 + 2 * left, at.z + 3 * left)
				}
				if (scene.comes) {
					const k = THREE.MathUtils.smoothstep(now, scene.comes, scene.comes + 1.5)
					you.x = THREE.MathUtils.lerp(far.x, standing.x, k)
					you.z = THREE.MathUtils.lerp(far.z, standing.z, k)
				}
				const { x, y, z } = ball.position
				const balls = ball.visible ? [{ owner: 'you', gone: false, x, y, z }] : []
				inHerHour(() => her(FRAME, you, null, balls))
			}
			return {
				follow: () => seen,
				// What she does follows from what was done to her, so going back plays it again from the start.
				draw(t, action) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round(t / FRAME)
					if (next !== scene || at < frame) {
						begin(next)
						ball.visible = false
					}
					while (frame < at) step()
					ring.visible = !!you
					if (you) ring.position.set(you.x, ring.position.y, you.z)
					if (scenes === whole) return
					seen.center.copy(her.state().face).add(ground.position)
					seen.pitch = 0.12
					seen.yaw = figure.crownRest.yaw + 0.9
				},
				dispose() {
					figure.dispose()
					for (const thing of owned) thing.dispose()
				},
			}
		},
	}
}

const studioLasagna = () =>
	lasagna(whole, {
		id: 'lasagna',
		scene: 'Round her tower',
		follow: new THREE.Vector3(19, 18, 19),
	})
const studioLasagnaHead = () =>
	lasagna(close, {
		id: 'lasagna-head',
		of: 'lasagna',
		scene: 'Her head',
		follow: new THREE.Vector3(9, 7, 9),
	})

export const after = 'alfil'
export const subjects = [studioLasagna(), studioLasagnaHead()]
