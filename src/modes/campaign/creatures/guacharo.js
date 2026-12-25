import * as THREE from 'three'
import { onBus } from '../../../core/audio.js'
import T from '../tune.js'
import { night } from '../courts/night.js'
import { playSound } from '../sound-uses.js'
import { guacharoFigure } from './guacharo-figure.js'
import { bump } from './motion.js'
import { still, throwOf, yourBall } from './your-throw.js'

// The guácharo, who flies only at night. Two eyes open far off in the dark sky and come nearer, clicking,
// until it hangs over you and looks at your ball. Throw the ball anywhere near and it snaps it out of the
// air, carries it round overhead with its cheeks alight, very pleased, and spits it back down to you. Catch
// it and the next go is closer. Miss and it shrugs and flaps off, though the first time you meet it lets one
// miss pass. It means no harm at all: it has no collider, and it hurts nobody.
//
// It comes to the first night a player brings, soon and where they are looking. Every night after that it
// most likely does not come, and nothing tells you either way.
//
// Hook: `const flyer = nightFlyer(scene, signal, { met, meet, clear, spare })`, `spare(ball)` true for a
// throw meant for somebody else, then `flyer(dt, sim, taken, perch)` each
// frame after the walk has stepped, `taken` while a creature answers a challenge or the ferry sails. The
// ball stays yours in the simulation all the while, so a call brings it home out of its cheeks.

const DARK = 0.8 // of night.value, before it stirs
const DAWN = 0.45 // and below this it goes home
const FIRST = 7 // seconds of dark before the first night's visit
const AGAIN = 5 // and before it comes back, when something else sent it off
const CHANCE = 0.25 // of a visit on any later night, somewhere in its first minutes
const LATER = [20, 170]
const FAR = 24 // metres off when its eyes open
const SNAP = 2.8 // metres from its middle to a ball it can reach
const STAY = [55, 40] // seconds it waits for a throw, on the first visit and later
const CARRY = 4.2
const SIGHT = Math.cos((32 * Math.PI) / 180)
const MOON = Math.atan2(-0.78, 0.29) // where night.js hangs the moon

const { clamp, smoothstep, lerp } = THREE.MathUtils
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

export function nightFlyer(scene, signal, { met, meet, clear, spare = () => false }) {
	const figure = guacharoFigure()
	const { root } = figure
	root.visible = false
	scene.add(root)
	signal.addEventListener('abort', () => (root.removeFromParent(), figure.dispose()), {
		once: true,
	})

	let mode = 'gone' // gone, eyes, hover, carry, spat, leave
	let age = 0 // seconds in this mode
	let t = 0
	let wait = null // seconds until it comes tonight, or null before the dark falls
	let parted = false // a Challenge, the ferry or a fall broke off its visit
	let sought = 0 // when it last looked for a better place
	let patience = 0
	let mercy = 0 // misses it will overlook
	let streak = 0
	let seen = 0
	let hidden = 0 // seconds you have not been able to see it
	let meal = null
	let spit = null // your ball on its way back, and when it was let go
	let clicks = 0
	let gulped = -9
	let glad = -9
	let shrugged = -9
	let puzzled = -9
	let beat = 0
	let gape = 0
	let full = 0
	let turned = 0
	const at = new THREE.Vector3()
	const speed = new THREE.Vector3()
	const spot = new THREE.Vector3()
	const mouth = new THREE.Vector3()
	const was = new THREE.Vector3()
	const last = new THREE.Vector3(NaN)
	const eye = new THREE.Vector3()
	const probe = new THREE.Vector3()
	const pull = new THREE.Vector3()

	const go = (next) => {
		mode = next
		age = 0
	}

	function say(what, p, how = {}) {
		const dx = at.x - p.x
		const dz = at.z - p.z
		const d = at.distanceTo(eye)
		const right = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)
		const spatial = {
			gain: 1 / (1 + (d / 14) ** 2),
			pan: clamp((1.15 * right) / Math.max(d, 1), -0.9, 0.9),
		}
		onBus('world', () => playSound(`guacharo.${what}`, { rateJitter: 0.05, ...how, spatial }))
	}

	// Room for the whole of it, horns and all, with nothing between it and your eye.
	const open = (x, y, z) =>
		clear(eye, probe.set(x, y, z)) &&
		clear(eye, probe.set(x, y + 1, z)) &&
		clear(eye, probe.set(x + 1, y, z)) &&
		clear(eye, probe.set(x - 1, y, z)) &&
		clear(eye, probe.set(x, y, z + 1)) &&
		clear(eye, probe.set(x, y, z - 1))

	// A place in the open near where you look, `away` metres off and `up` over your eyes; higher where
	// walls are in the way. False under a roof.
	function find(yaw, away, up) {
		for (const lift of [0, 1.5, 3.5, 6])
			for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.2, -1.2, 1.9, -1.9, 2.7]) {
				const x = eye.x - Math.sin(yaw + off) * away
				const z = eye.z - Math.cos(yaw + off) * away
				if (!open(x, eye.y + up + lift, z)) continue
				spot.set(x, eye.y + up + lift, z)
				return true
			}
		return false
	}
	// Closer for every ball you have caught.
	const near = (yaw) =>
		find(yaw, Math.max(4.2, 6.4 - 0.8 * streak), Math.max(1.3, 2.1 - 0.3 * streak))

	function arrive(p) {
		// Out of the moon if you can see that way, else out of the sky ahead.
		const moon = MOON + Math.PI
		const yaw = Math.abs(turnTo(p.yaw, moon)) < 0.9 ? moon : p.yaw
		if (!find(yaw, FAR, 9) && !find(yaw, 12, 8)) return false
		at.copy(spot)
		if (!near(p.yaw)) return false
		speed.set(0, 0, 0)
		patience = STAY[met ? 1 : 0]
		mercy = met ? 0 : 1
		streak = seen = hidden = clicks = 0
		parted = false
		turned = Math.atan2(eye.x - at.x, eye.z - at.z)
		go('eyes')
		return true
	}

	// Tossed from its mouth to just before your eyes, or simply let go when you are nowhere near.
	function letGo(sim, kindly) {
		const ball = meal
		const p = sim.player
		meal = null
		if (!ball || !sim.balls.includes(ball)) return
		const dx = p.x - ball.x
		const dz = p.z - ball.z
		const distance = Math.hypot(dx, dz)
		const throwIt = kindly && distance < 16
		const time = 1.05 + 0.1 * Math.min(streak, 2) + distance * 0.03
		const share = distance > 1 ? (distance - 0.9) / distance : 0
		Object.assign(ball, {
			vx: throwIt ? (dx * share) / time : 0,
			vy: throwIt ? (p.y + T.eye - 0.15 - ball.y + 0.5 * T.ballGravity * time * time) / time : 0,
			vz: throwIt ? (dz * share) / time : 0,
			releasedAt: sim.t,
			gravity: T.ballGravity,
			toss: true, // your own ball is only catchable on the way down from a toss
			bounced: false,
			rest: 0,
		})
		spit = throwOf(ball)
		say('spit', p)
	}

	// Did the ball's last stride, or the next, bring it within reach?
	function reaches(ball, dt) {
		const v = Math.hypot(ball.vx, ball.vy, ball.vz)
		if (v < 3 || still(spit, ball)) return false
		return [-1, 0, 1].some(
			(k) =>
				Math.hypot(
					ball.x + ball.vx * dt * k - at.x,
					ball.y + ball.vy * dt * k - at.y,
					ball.z + ball.vz * dt * k - at.z,
				) < SNAP,
		)
	}

	function carry(ball, dt) {
		figure.bite(mouth)
		// It lunges at the ball, so the two meet halfway.
		const k = smoothstep(age, 0, 0.14)
		was.addScaledVector(speed, dt)
		mouth.lerpVectors(was, mouth, k)
		Object.assign(ball, {
			x: mouth.x,
			y: mouth.y,
			z: mouth.z,
			vx: 0,
			vy: 0,
			vz: 0,
			toss: false,
			bounced: true,
			rest: 0,
			gravity: T.ballGravity,
		})
	}

	function think(dt, sim) {
		const p = sim.player
		const ball = yourBall(sim.balls)
		if (mode === 'eyes') {
			if (age > 2.2) go('hover')
			return
		}
		if (mode === 'hover') {
			if (ball && !meal && reaches(ball, dt) && !spare(ball)) {
				meal = ball
				spit = null
				was.set(ball.x, ball.y, ball.z)
				speed.addScaledVector(probe.copy(was).sub(at), 3)
				gulped = t
				say('gulp', p)
				return go('carry')
			}
			patience -= dt
			if (patience < 0) go('leave')
			return
		}
		if (mode === 'carry') {
			if (!sim.balls.includes(meal)) {
				// Called home out of its cheeks. It looks for it, and hopes for another.
				meal = null
				puzzled = t
				patience = Math.max(patience, 15)
				return go('hover')
			}
			const there = at.distanceTo(spot) < 1.2 && hidden === 0
			if ((age > CARRY && there) || age > CARRY + 3) {
				letGo(sim, true)
				go('spat')
			}
			return
		}
		if (mode === 'spat') {
			const back = spit?.ball
			if (back && p.held === back.id && sim.balls.includes(back)) {
				streak++
				glad = t
				spit = null
				patience = Math.max(patience, 25)
				say('glad', p, { rate: 1 + 0.12 * Math.min(streak, 4) })
				near(p.yaw)
				go('hover')
			} else if (p.held !== null) {
				// You called it home on its way down.
				spit = null
				go('hover')
			} else if (!back || back.gone || back.bounced || !sim.balls.includes(back)) {
				spit = null
				streak = 0
				shrugged = t
				say('shrug', p)
				if (mercy-- > 0) {
					patience = Math.max(patience, 25)
					go('hover')
				} else go('leave')
			}
		}
	}

	function steer(dt, sim, perch) {
		const p = sim.player
		let pace = 9
		let grip = 3
		if (mode === 'eyes') return speed.set(0, 0, 0)
		if (mode === 'leave') {
			if (age < 0.9) pace = 0.5
			else {
				const out = Math.atan2(at.x - eye.x, at.z - eye.z)
				spot.set(at.x + Math.sin(out) * 9, at.y + 6, at.z + Math.cos(out) * 9)
				pace = 11
				grip = 1.5
			}
		} else if (perch) {
			// While the star leads, wait by its door instead of getting ahead
			// of the player on the stairs. A game of catch still takes precedence.
			spot.copy(perch)
		} else if (mode === 'carry' && age < CARRY - 1.2) {
			// Round and round above you, showing it off.
			const a = p.yaw + Math.PI + 0.6 * Math.sin((age / CARRY) * Math.PI * 2)
			spot.set(
				eye.x + Math.sin(a) * 5.6,
				eye.y + 2.5 + 0.5 * Math.sin(age * 5),
				eye.z + Math.cos(a) * 5.6,
			)
			if (!open(spot.x, spot.y, spot.z)) spot.copy(at)
			grip = 5
		} else {
			// Where you can see it, and not for long where you can't.
			const away = Math.hypot(spot.x - eye.x, spot.z - eye.z)
			const lost = hidden > 1.6 || away > 9.5 || away < 2.6
			if ((lost && t - sought > 0.5) || (mode === 'carry' && age - dt < CARRY - 1.2)) {
				sought = t
				hidden = Math.min(hidden, 0.6)
				if (!near(p.yaw) && mode === 'hover' && (patience -= 1) < 0) go('leave')
			}
		}
		pull.copy(spot).sub(at)
		const left = pull.length()
		if (left > 1e-3) pull.multiplyScalar(Math.min(pace, left * 2.4) / left)
		speed.lerp(pull, 1 - Math.exp(-grip * dt))
		at.addScaledVector(speed, dt)
	}

	function click(dt, p) {
		clicks -= dt
		if (clicks > 0 || mode === 'carry' || mode === 'spat') return
		const count = 2 + Math.floor(Math.random() * 3)
		for (let i = 0; i < count; i++) say('click', p, { delay: i * 0.075, rate: 1.5 - 0.1 * i })
		clicks = mode === 'eyes' ? 1 : 1.8 + 2.5 * Math.random()
	}

	function draw(dt, sim, perch) {
		const p = sim.player
		const ball = yourBall(sim.balls)
		const ease = 1 - Math.exp(-8 * dt)
		const joy = clamp((t - glad) / 1.1, 0, 1)
		const glance = perch && !ball && at.distanceTo(perch) < 1 && t % 3.2 < 1.1
		const toward = glance ? perch.door : eye
		const face =
			mode === 'leave' && age > 0.9
				? Math.atan2(speed.x, speed.z)
				: Math.atan2(toward.x - at.x, toward.z - at.z)
		turned += turnTo(turned, face) * (1 - Math.exp(-5 * dt))
		const side = speed.x * Math.cos(turned) - speed.z * Math.sin(turned)
		const ahead = speed.x * Math.sin(turned) + speed.z * Math.cos(turned)
		const hop = Math.sin(beat)
		root.position.copy(at)
		root.position.y += 0.1 * hop
		// Drawn larger far off, or its eyes would be lost among the stars.
		root.scale.setScalar(1 + clamp((at.distanceTo(eye) - 8) / 12, 0, 1.2))
		root.rotation.order = 'YXZ'
		root.rotation.set(
			// It leans down to see you.
			clamp(Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z)), -0.2, 0.75) +
				0.03 * ahead,
			turned,
			-0.05 * side +
				(full > 0.5 ? 0.13 * Math.sin(t * 7) : 0) +
				(joy < 1 ? smoothstep(joy, 0, 1) * Math.PI * 2 : 0),
		)
		const shrug = bump((t - shrugged) / 0.9)
		const lost = t - puzzled < 1.6
		const rate = mode === 'eyes' ? 0 : lerp(7.5, 13, clamp(speed.length() / 8, 0, 1)) + 3 * full
		beat += rate * dt
		// The slits follow your ball, wherever it is, and you when it is in your hand.
		const look = probe.copy(ball && ball !== meal ? ball : toward)
		root.updateMatrixWorld()
		root.worldToLocal(look)
		const reach = Math.max(1, look.length())
		const wanted = mode === 'hover' && p.held !== null ? 0.35 + 0.15 * Math.sin(t * 3) : 0
		const snap = bump((t - gulped) / 0.3)
		gape += ((mode === 'hover' && ball ? 1 : wanted) - gape) * ease
		full += ((meal ? 1 : 0) - full) * ease * 1.5
		const blink = t % 3.7 < 0.13 ? 0.05 : 1
		const waking =
			mode === 'eyes' ? smoothstep(age, 0.3, 0.6) * (Math.abs(age - 1.1) < 0.08 ? 0.05 : 1) : blink
		figure.draw({
			t,
			open: waking * (1 - 0.55 * shrug) * (meal ? 0.75 : 1),
			gaze: lost
				? [Math.sin((t - puzzled) * 9), -0.6]
				: [clamp((1.8 * look.x) / reach, -1, 1), clamp((1.8 * look.y) / reach, -1, 1)],
			gape: Math.max(clamp(gape, 0, 1) * (1 - full), snap),
			full: clamp(full, 0, 1),
			beat: mode === 'eyes' ? 0 : (0.45 - 0.45 * Math.cos(beat)) * (1 - shrug),
			shrug,
			drift: [clamp(0.09 * ahead, -0.5, 0.8), clamp(-0.06 * side, -0.5, 0.5)],
			// At first there is nothing up there but the eyes.
			body: mode !== 'eyes' || age > 1.7,
		})
		root.visible = mode !== 'gone'
	}

	// You have met it once you have had it before your eyes for a moment.
	function watch(dt, p) {
		probe.copy(at).sub(eye)
		const distance = probe.length() || 1
		const toward =
			(-probe.x * Math.sin(p.yaw) - probe.z * Math.cos(p.yaw)) * Math.cos(p.pitch) +
			probe.y * Math.sin(p.pitch)
		const inView = toward / distance > SIGHT && clear(eye, at)
		hidden = inView ? 0 : hidden + dt
		if (met || !inView || distance > 14 || mode === 'eyes') return
		seen += dt
		if (seen < 1.5) return
		met = true
		meet()
	}

	const later = () => (parted ? AGAIN : met ? Infinity : FIRST)

	const flyer = (dt, sim, taken, perch) => {
		if (!(dt > 0)) return
		t += dt
		age += dt
		const p = sim.player
		eye.set(p.x, p.y + T.eye, p.z)
		// A portal is the only thing that carries you so far in one frame.
		const jumped = last.distanceTo(eye) > 6
		last.copy(eye)
		if (night.value < DAWN) wait = null
		if (mode === 'gone') {
			if (night.value < DARK || taken) return
			wait ??= !met ? FIRST : Math.random() < CHANCE ? lerp(...LATER, Math.random()) : Infinity
			// Under a roof it waits for you to come out.
			if ((wait -= dt) > 0) return
			if (!arrive(p)) wait = 1
			if (mode === 'gone') return
		}
		if (jumped) {
			// It will find you again on the other side.
			flyer.away(sim)
			wait = 5
			return
		}
		if (mode !== 'leave' && (taken || night.value < DAWN)) {
			parted = taken
			letGo(sim, true)
			spit = null
			go('leave')
		}
		think(dt, sim)
		const waiting = mode === 'hover' && perch
		steer(dt, sim, waiting)
		watch(dt, p)
		click(dt, p)
		if (mode === 'leave' && (age > 7 || at.distanceTo(eye) > 45)) {
			go('gone')
			root.visible = false
			wait = later()
			return
		}
		draw(dt, sim, waiting)
		if (meal) carry(meal, dt)
	}
	// A Challenge begins: gone at once, and your ball is let go.
	flyer.away = (sim) => {
		letGo(sim, false)
		spit = null
		if (mode !== 'gone') {
			if (mode !== 'leave') parted = true
			wait = later()
		}
		go('gone')
		root.visible = false
	}
	flyer.visited = () => {
		if (!met) meet()
		met = true
		wait = Infinity
	}
	// Here to play, and not on its way home.
	flyer.out = () => mode !== 'gone' && mode !== 'leave'
	flyer.reset = () => {
		meal = spit = null
		parted = false
		wait = met ? Infinity : null
		go('gone')
		root.visible = false
	}
	flyer.state = () => ({ mode, age, met, streak, meal: !!meal, wait, hidden, at: { ...at } })
	return flyer
}
