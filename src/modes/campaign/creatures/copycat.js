import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
import T from '../tune.js'
import { copycatFigure } from './copycat-figure.js'
import { bridge, copycatMind } from './copycat-mind.js'
import { raceBanners } from './copycat-race.js'
import { still, throwOf } from './your-throw.js'

// The Copycat on its bridge west of Level 3: copycat-mind.js decides, copycat-figure.js draws, and
// this puts the two in the World and lets your ball touch it.
//
// Hook: `const copycat = copycatOn(scene, signal, repertoire, { won, friend, onAcross, held })`, then `copycat(dt, sim, camera, challenged)`
// each frame, with `camera` null and `dt` 0 while paused. `repertoire()` is whom you have beaten
// (copycat-impressions.js), `won` whether the rosette is up, `friend` whether you have beaten it and
// it plays catch; `challenged` is the start now being accepted; `copycat.reset()` on a restart. It
// has no collider and no weight, so it can neither stop you nor press a plate.

const { hypot, max, min } = Math
const BODY = { r: 0.34, y: 0.42 }
const earshot = 22

const WOOD = '/sfx/kept/loose.hit--impact-wood-medium-001.ogg'
const LIGHT = [
	'/sfx/kept/loose.hit--impact-wood-light-001.ogg',
	'/sfx/kept/loose.hit--impact-wood-light-002.ogg',
]
const TICK = '/sfx/kept/tap--tick-004.ogg'
const SCRAPE = '/sfx/kept/warden.gnomon.arrival--slide-rock.ogg'
const sounds = {
	step: [LIGHT[0], 0.13, 1.9],
	spot: [TICK, 0.35, 1.5],
	thump: [WOOD, 0.45, 1.15],
	hop: [LIGHT[1], 0.25, 1.5],
	skid: [SCRAPE, 0.3, 2.6],
	tiptoe: [TICK, 0.2, 0.75],
	joy: [LIGHT[1], 0.4, 2],
	bop: [WOOD, 0.6, 1.6],
	throw: [LIGHT[0], 0.5, 1.3],
}

export function copycatOn(scene, signal, repertoire, { won, friend, onAcross, held }) {
	const figure = copycatFigure()
	const mind = copycatMind(repertoire, held, () => friend)
	scene.add(figure.root)
	const banners = raceBanners(scene, signal, !!won)
	const right = new THREE.Vector3()
	let touched = null // the last throw to have hit it, which won't do so twice
	let caught = null // your ball, between its paddles

	function play(kind, camera) {
		if (!camera) return
		const [url, loud, rate] = sounds[kind]
		const gain = mind.act ? 0.5 * loud : loud // an impression is only for you
		const dx = mind.x - camera.eye.x,
			dz = mind.z - camera.eye.z
		const d = hypot(dx, mind.y - camera.eye.y, dz)
		if (d > earshot) return
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const pan = (0.8 * (dx * right.x + dz * right.z)) / max(d, 1)
		playSample(url, { rate, rateJitter: 0.08, spatial: { gain: gain / (1 + (d / 5) ** 2), pan } })
	}

	function feel(dt, sim) {
		for (const ball of sim.balls) {
			if (ball.owner !== 'you' || ball.gone || still(touched, ball)) continue
			const speed = hypot(ball.vx, ball.vy, ball.vz)
			if (speed < 1.5) continue
			// The nearest it came to the middle of the body since the last frame.
			const x = ball.x - mind.x,
				y = ball.y - mind.y - BODY.y,
				z = ball.z - mind.z
			const back = min(max((x * ball.vx + y * ball.vy + z * ball.vz) / speed ** 2, 0), dt)
			const nx = x - ball.vx * back,
				ny = y - ball.vy * back,
				nz = z - ball.vz * back
			const d = hypot(nx, ny, nz)
			if (d > BODY.r + T.ballRadius) continue
			touched = throwOf(ball)
			if (mind.bop(ball.vx, ball.vz)) {
				caught = ball
				ball.bounced = true
				return
			}
			// It is soft. The ball drops off it, up and a little back the way it came.
			const out = (BODY.r + T.ballRadius) / max(d, 0.01)
			ball.x = mind.x + nx * out
			ball.y = max(mind.y + T.ballRadius, mind.y + BODY.y + ny * out)
			ball.z = mind.z + nz * out
			ball.vx *= -0.18
			ball.vz *= -0.18
			ball.vy = 3.2
			ball.gravity = T.ballGravity
			ball.bounced = true
			ball.turnedAt = sim.t
		}
	}

	// Over its head, and then back to you as you threw it, slow enough to catch.
	function hold(sim) {
		if (!sim.balls.includes(caught) || caught.owner !== 'you' || caught.gone) return (caught = null)
		const from = mind.y + 1.05
		Object.assign(caught, {
			x: mind.x,
			y: from,
			z: mind.z,
			vx: 0,
			vy: 0,
			vz: 0,
			gravity: 0,
			rest: 0,
		})
		if (mind.mode === 'catch') return
		const { x, y, z } = sim.hand()
		const time = min(1.7, max(0.8, hypot(x - mind.x, z - mind.z) / 8))
		Object.assign(caught, {
			vx: (x - mind.x) / time,
			vy: (y - from) / time + (T.ballGravity * time) / 2,
			vz: (z - mind.z) / time,
			gravity: T.ballGravity,
		})
		caught = null
	}

	// Whether the whole of its kerb is out of your sight: behind you, or behind stone. The cone is
	// wider than any screen, and turns with you, so looking up or down makes no odds.
	const eye = {}
	const spot = { y: bridge.kerbTop + 0.7, z: bridge.kerb }
	function unseen(sim) {
		const p = sim.player
		eye.x = p.x
		eye.y = p.y + T.eye
		eye.z = p.z
		for (let u = 0; u <= bridge.length; u += bridge.length / 8) {
			spot.x = bridge.x - u
			const dx = spot.x - p.x,
				dz = spot.z - p.z
			const ahead = -dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw)
			if (ahead > 0.25 * hypot(dx, dz) && sim.cameraReach(eye, spot) === 1) return false
		}
		return true
	}

	function draw() {
		figure.root.position.set(mind.x, mind.y, mind.z)
		figure.root.rotation.y = mind.yaw
		figure.draw(mind.pose)
	}

	function copycat(dt, sim, camera, challenged) {
		if (!(dt > 0)) return
		feel(min(dt, 1 / 30), sim)
		const before = mind.mode
		mind.step(dt, sim.player, () => unseen(sim), !!challenged)
		if (caught) hold(sim)
		const youWon = mind.mode === 'lost' && before !== 'lost'
		banners(dt, youWon && mind.dir)
		if (youWon) {
			playSample('/sfx/kept/ball-hit--impact-bell-heavy-004.ogg', { gain: 0.4, rate: 1.25 })
			if (!won || !friend) onAcross()
			won = true
			friend = true
		}
		for (const kind of mind.cues.splice(0)) play(kind, camera)
		draw()
	}
	copycat.reset = () => {
		mind.reset()
		banners(Infinity)
		touched = caught = null
		draw()
	}
	copycat.state = () => ({
		mode: mind.mode,
		act: mind.act,
		u: mind.u,
		dir: mind.dir,
		pose: mind.pose,
	})
	draw()
	signal.addEventListener('abort', () => figure.dispose(), { once: true })
	return copycat
}
