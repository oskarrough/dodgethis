import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
import T from '../tune.js'
import { copycatFigure } from './copycat-figure.js'
import { bridge, copycatMind } from './copycat-mind.js'
import { raceBanners } from './copycat-race.js'
import { raceSprint, raceWatch } from './copycat-watch.js'
import { still, throwOf } from './your-throw.js'

// The Copycat on its bridge west of Level 3: copycat-mind.js decides, copycat-figure.js draws,
// copycat-watch.js runs the analogue stopwatch and race-only A/D rhythm sprint, and this puts
// everything in the World and lets your ball touch it.
//
// Hook: `const copycat = copycatOn(scene, signal, repertoire, { won, friend, best, onAcross, onBest, held })`,
// then `copycat(dt, sim, camera, challenged, ui)` each frame, with `camera` null and `dt` 0 while paused.
// `copycat.stride(move, p, yaw, dt)` applies the optional bridge-only sprint; `copycat.stroke(code)` takes
// fresh non-repeat KeyA/KeyD strokes; `copycat.hide()` hides the stopwatch when leaving the walk;
// `copycat.reset()` resets on restart.

const { abs, hypot, max, min } = Math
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
	tick: [TICK, 0.28, 2.1],
}

export function copycatOn(
	scene,
	signal,
	repertoire,
	{ won, friend, best = null, onAcross, onBest, held },
) {
	const figure = copycatFigure()
	const mind = copycatMind(repertoire, held, () => friend)
	const watch = raceWatch(signal)
	const sprint = raceSprint()
	scene.add(figure.root)
	const banners = raceBanners(scene, signal, !!won)
	const right = new THREE.Vector3()
	let touched = null // the last throw to have hit it, which won't do so twice
	let caught = null // your ball, between its paddles
	let bestTime = Number.isFinite(best) && best > 0 ? best : null
	let newBest = false
	let lastTimerPhase = 'idle'
	let strideParity = 0

	function play(kind, camera) {
		if (!camera) return
		const [url, loud, rate] = sounds[kind]
		if (kind === 'tick') {
			playSample(url, { gain: loud, rate, rateJitter: 0.03 })
			return
		}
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

	function onBridgeDeck(p) {
		const pu = bridge.x - p.x
		return (
			abs(p.z - bridge.z) < 1.8 && abs(p.y - bridge.y) < 2 && pu > -0.6 && pu < bridge.length + 0.6
		)
	}

	function copycat(dt, sim, camera, challenged, ui = {}) {
		const visible = ui.visible !== false && !challenged
		if (!(dt > 0)) {
			watch.update({
				visible,
				...mind.timer,
				best: bestTime,
				newBest,
				keyboard: !!ui.keyboard,
				sprint: sprint.state,
			})
			return
		}
		feel(min(dt, 1 / 30), sim)
		const before = mind.mode
		mind.step(dt, sim.player, () => unseen(sim), !!challenged)
		if (caught) hold(sim)
		const youWon = mind.mode === 'lost' && before !== 'lost'
		banners(dt, youWon && mind.dir)
		if (youWon) {
			playSample('/sfx/kept/ball-hit--impact-bell-heavy-004.ogg', { gain: 0.4, rate: 1.25 })
			if (!won || !friend) onAcross?.()
			won = true
			friend = true
		}

		const t = mind.timer
		if (t.phase === 'done' && lastTimerPhase !== 'done') {
			newBest = false
			if (t.won && Number.isFinite(t.time) && (bestTime === null || t.time < bestTime)) {
				bestTime = t.time
				newBest = true
				onBest?.(bestTime)
			}
		} else if (t.phase === 'armed' || t.phase === 'running') {
			newBest = false
		}
		lastTimerPhase = t.phase

		if (sprint.takeCue() && camera) {
			strideParity = 1 - strideParity
			playSample(LIGHT[strideParity], { gain: 0.16, rate: strideParity ? 1.55 : 1.38 })
		}
		for (const kind of mind.cues.splice(0)) play(kind, camera)
		watch.update({
			visible,
			...t,
			best: bestTime,
			newBest,
			keyboard: !!ui.keyboard,
			sprint: sprint.state,
		})
		draw()
	}

	copycat.stroke = (code) => {
		if (mind.racing) sprint.stroke(code)
	}
	copycat.stride = (move, p, yaw, dt) =>
		sprint.stride(move, mind.racing && onBridgeDeck(p), mind.dir, yaw, dt)
	copycat.hide = () => {
		sprint.reset()
		watch.hide()
	}
	copycat.reset = () => {
		mind.reset()
		sprint.reset()
		banners(Infinity)
		watch.hide()
		touched = caught = null
		newBest = false
		lastTimerPhase = 'idle'
		draw()
	}
	copycat.state = () => ({
		mode: mind.mode,
		act: mind.act,
		u: mind.u,
		dir: mind.dir,
		pose: mind.pose,
		timer: mind.timer,
		best: bestTime,
		cadence: sprint.state.cadence,
	})
	draw()
	signal.addEventListener('abort', () => figure.dispose(), { once: true })
	return copycat
}
