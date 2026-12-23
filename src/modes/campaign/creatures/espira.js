import * as THREE from 'three'
import { blip, noise, playSample } from '../../../core/audio.js'
import { along, head, headPoint, length, tower } from '../courts/espira-coil.js'
import { crownPost } from '../courts/espira-tower.js'
import { espiraFigure } from './espira-figure.js'
import { yourBall } from './your-throw.js'

// Espira is older than the tower she sleeps round, and her back is its stair (courts/espira-tower.js).
// She breathes once every six or seven seconds. Step onto her or touch her with the ball and one eye
// opens a crack, finds you, and shuts again; at the tail, where you can't see her face, the tip lifts
// instead. By her head on the roof her crown hangs on a post. Knock it off with the ball and it lands
// on her: both eyes open, the smile widens and her breath glows. Knock it again and it flies home.
//
// She only ever draws. What you stand on is stone laid along the same line, and never moves.
//
// Hook: `const espira = espiraAsleep(scene, sun, signal)`, with the World's own scenery as `scene`
// so that her tower is never left bare during a Challenge, then `espira(dt, player, camera, balls)`
// each frame, with `camera` null and `dt` 0 while the walk is paused.

const D = {
	breath: 6.5, // seconds to a breath
	crack: 0.3, // how far an eye opens for a footstep, of 1
	look: 2.6, // seconds it stays open
	near: 7.5, // metres from her head at which she looks at you once
	wide: 0.62, // both eyes, when she is crowned
	proud: 5.5, // seconds of that
	reach: 0.95, // metres from the crown's middle that count as knocking it
	flight: 0.95, // seconds the crown is in the air
	arc: 1.5, // metres it rises on the way
	skin: 0.55, // metres off her skin at which the ball has touched her
	rest: 1.2, // seconds before the ball can wake her again
	heard: 26, // metres at which her breath has faded out
}
const CHIME = '/sfx/kept/warden.espejo.arrival--glass-light-003.ogg'
const { clamp, damp, smoothstep } = THREE.MathUtils

export function espiraAsleep(scene, sun, signal) {
	const figure = espiraFigure(sun)
	scene.add(figure.root)
	signal.addEventListener('abort', () => figure.dispose(), { once: true })

	const post = {
		at: new THREE.Vector3(crownPost.x, crownPost.top, crownPost.z),
		tip: 0,
		yaw: 0,
		roll: 0,
	}
	const brow = { at: figure.crownRest, tip: head.nod, yaw: figure.headYaw, roll: head.crown.roll }
	const crown = { position: post.at.clone(), tip: 0, yaw: 0, roll: 0 }
	let from = post,
		to = post,
		flown = 1

	const face = new THREE.Vector3(...headPoint([0, 0.6, 1.5]))
	const right = new THREE.Vector3()
	const lids = [0, 0]
	const gaze = { x: 0, y: 0 }
	let t = 0
	let lookUntil = -1,
		proudUntil = -1,
		stirred = -10,
		flickAt = -10,
		tongueAt = -10
	let smile = 0,
		warmth = 0
	let on = false,
		close = false
	let exhaled = 0
	let eyeSide = 0

	// Where along her a point touches her skin, or -1.
	function touching(p, slack) {
		if (Math.hypot(p.x - face.x, p.y - face.y, p.z - face.z) < 3.1) return length
		const out = Math.hypot(p.x - tower.x, p.z - tower.z)
		if (out > 12 || p.y < tower.court - 0.5) return -1
		for (let s = 0; s <= length; s += 0.6) {
			const q = along(s)
			if (p.y > q.y + slack + 0.4 || p.y < q.y - q.deep - slack) continue
			if (Math.hypot(p.x - q.x, p.z - q.z) < q.wide + slack) return s
		}
		return -1
	}

	function stir(s, player) {
		stirred = t
		lookUntil = t + D.look
		// The eye on your side, or whichever you'd see first from the roof.
		const side = player ? (player.x - face.x) * -head.dz + (player.z - face.z) * head.dx : 1
		eyeSide = side > 0 ? 0 : 1
		if (s < 30) flickAt = t
	}

	const spatial = (at, camera, gain) => {
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const dx = at.x - camera.eye.x,
			dy = at.y - camera.eye.y,
			dz = at.z - camera.eye.z
		const d = Math.hypot(dx, dy, dz)
		return {
			gain: d > D.heard ? 0 : (gain * (1 - d / D.heard)) / (1 + (d / 6) ** 2),
			pan: (0.8 * (dx * right.x + dz * right.z)) / Math.max(1, d),
		}
	}

	function step(dt, player, camera, balls) {
		const ball = balls && yourBall(balls)
		if (ball && flown >= 1) {
			const c = crown.position
			if (Math.hypot(ball.x - c.x, ball.y - c.y - 0.4, ball.z - c.z) < D.reach) {
				from = to
				to = to === post ? brow : post
				flown = 0
				if (camera) playSample(CHIME, { rate: 1.1, spatial: spatial(c, camera, 0.7) })
			}
		}
		if (ball && t - stirred > D.rest) {
			const s = touching(ball, D.skin)
			if (s >= 0) stir(s, player)
		}
		if (player) {
			const s = player.grounded ? touching(player, 0.1) : -1
			if (player.grounded) {
				if (s >= 0 && !on) stir(s, player)
				on = s >= 0
			}
			const d = Math.hypot(player.x - face.x, player.y + 0.6 - face.y, player.z - face.z)
			if (d < D.near && !close && player.y > tower.roof - 1) {
				close = true
				stir(length, player)
				tongueAt = t + 0.8
			} else if (d > D.near + 5) close = false
			// In her own frame: across, and up.
			const dx = player.x - face.x,
				dz = player.z - face.z
			gaze.x = damp(gaze.x, clamp((dx * head.dx + dz * head.dz) / 3, -1, 1), 5, dt)
			gaze.y = damp(gaze.y, clamp((player.y + 0.9 - face.y) / 2, -1, 1), 5, dt)
		}

		if (flown < 1) {
			flown = Math.min(1, flown + dt / D.flight)
			if (flown === 1 && to === brow) {
				proudUntil = t + D.proud
				tongueAt = t + 2.4
				if (camera) {
					const at = spatial(face, camera, 0.24)
					blip({ freq: 98, slideTo: 131, dur: 0.9, gain: 1, type: 'triangle', spatial: at })
				}
			}
		}
		const proud = t < proudUntil
		for (const i of [0, 1]) {
			const open = proud ? D.wide : t < lookUntil && i === eyeSide ? D.crack : 0
			lids[i] = damp(lids[i], open, open > lids[i] ? 5 : 2.6, dt)
			if (!open && lids[i] < 0.02) lids[i] = 0
		}
		smile = damp(smile, proud ? 1 : 0, 3, dt)
		warmth = damp(warmth, proud ? 1 : 0, 2, dt)

		const breaths = Math.floor(t / D.breath - 0.25)
		if (breaths > exhaled) {
			exhaled = breaths
			if (camera) {
				const at = spatial(face, camera, 0.5)
				if (at.gain > 0.002)
					noise({ from: 420, to: 130, dur: 2.6, attack: 0.9, gain: 1, q: 0.6, spatial: at })
			}
		}
	}

	function draw() {
		const k = smoothstep(flown, 0, 1)
		crown.position.lerpVectors(from.at, to.at, k)
		crown.position.y += D.arc * 4 * flown * (1 - flown)
		crown.tip = from.tip + (to.tip - from.tip + 2 * Math.PI) * k
		crown.yaw = from.yaw + (to.yaw - from.yaw) * k
		crown.roll = from.roll + (to.roll - from.roll) * k
		const flick = (t - flickAt) / 1.3
		const tongue = (t - tongueAt) / 0.9
		figure.draw({
			t,
			breath: (t / D.breath) * 2 * Math.PI,
			lids,
			gaze,
			smile,
			warmth,
			tongue: tongue > 0 && tongue < 1 ? Math.sin(Math.PI * tongue) : 0,
			flick: flick > 0 && flick < 1 ? 0.45 * Math.sin(Math.PI * flick) ** 2 : 0,
			crown,
		})
	}

	draw()
	const update = (dt, player, camera, balls) => {
		if (!dt) return
		const d = Math.min(dt, 1 / 20)
		t += d
		step(d, player, camera, balls)
		draw()
	}
	update.state = () => ({ lids: [...lids], crowned: to === brow && flown === 1, smile, on })
	return update
}
