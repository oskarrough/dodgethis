import * as THREE from 'three'
import { burrow, DOOR } from '../../modes/campaign/courts/stick-burrows.js'
import { stickOwl } from '../../modes/campaign/creatures/stick-owl.js'
import { makeStyleMaterial } from '../../core/stylepass.js'
import T from '../../modes/campaign/tune.js'

// The stick owl (stick-owl-figure.js) before his own front door, by the rules he has in the World. You stand where the camera does.
// `from` is how long he has been about when the clip opens, and `thrown` when your ball leaves your hand.
const scenes = [
	{ id: 'try', name: 'Trying the door', from: 0, end: 10.3 },
	{ id: 'ask', name: 'Dizzy, and none the wiser', from: 2.25, end: 3.1 },
	{ id: 'show', name: 'He fits', from: 7.95, end: 1.1 },
	{ id: 'snap', name: 'The stick broken', from: 3.7, end: 8.6, thrown: 4.1 },
]
const FRAME = 1 / 60
const SITS = DOOR + 1.35
const ROUND = 0.5 // how far round to his side you stand
const AWAY = 3.2
const FLIGHT = 0.3 // seconds your ball takes to him

function studioOwl() {
	return {
		id: 'stick-owl',
		name: 'Stick owl',
		group: 'world',
		actions: scenes.map(({ id, name, end, from, thrown }) => ({
			id,
			name,
			end,
			markers: thrown ? [{ t: thrown + FLIGHT - from, kind: 'hit' }] : [],
		})),
		follow: new THREE.Vector3(1.9, 1.15, 1.5),
		build(holder) {
			const ground = new THREE.Group()
			const turned = new THREE.Group()
			turned.rotation.y = -burrow.face
			turned.add(ground)
			ground.position.set(-burrow.x, -burrow.y, -burrow.z)
			holder.add(turned)
			const ball = new THREE.Mesh(
				new THREE.SphereGeometry(T.ballRadius, 20, 14),
				makeStyleMaterial('ammo'),
			)
			holder.add(ball)
			const inWorld = ({ x, y, z }) => {
				const [s, c] = [Math.sin(burrow.face), Math.cos(burrow.face)]
				return { x: burrow.x + x * c + z * s, y: burrow.y + y, z: burrow.z - x * s + z * c }
			}
			const you = { x: AWAY * Math.sin(ROUND), y: 0, z: SITS + AWAY * Math.cos(ROUND) }
			const player = { ...inWorld(you), yaw: burrow.face + ROUND, held: null }
			const hand = { ...you, y: 1.3 }
			const aim = { x: 0, y: 0.5, z: SITS }
			let scene, frame, leaving, owl, sim
			function begin(next) {
				leaving?.abort()
				ground.clear()
				leaving = new AbortController()
				owl = stickOwl(ground, leaving.signal, null, {
					now: true,
					clear: () => true,
					keep() {},
				})
				sim = { player, balls: [], t: 0 }
				scene = next
				// He first looks out half a second after you come.
				for (frame = 0; !owl.state().at;) owl(FRAME, sim, false)
			}
			function step() {
				frame++
				const now = frame * FRAME
				const k = (now - scene.thrown) / FLIGHT
				ball.visible = k >= 0 && k <= 1
				sim.balls.length = 0
				if (ball.visible) {
					ball.position.copy(hand).lerp(aim, k)
					const v = new THREE.Vector3().copy(aim).sub(hand).divideScalar(FLIGHT)
					const way = v.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, burrow.face)
					sim.balls.push({
						...inWorld(ball.position),
						vx: way.x,
						vy: way.y,
						vz: way.z,
						owner: 'you',
						releasedAt: 1,
					})
				}
				sim.t = now
				owl(FRAME, sim, false)
				if (ball.visible) owl.ball(sim, FRAME)
			}
			const seen = { center: new THREE.Vector3(0, 0.5, SITS), yaw: ROUND, pitch: 0.2 }
			return {
				follow: () => seen,
				// What he does follows from what he did, so going back plays it again from the start.
				draw(t, action) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || at < frame) begin(next)
					ball.visible = false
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

export const subjects = [studioOwl()]
