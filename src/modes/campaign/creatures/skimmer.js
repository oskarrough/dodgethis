import * as THREE from 'three'
import { onBus } from '../../../core/audio.js'
import { playSound } from '../sound-uses.js'
import T from '../tune.js'
import { bump, clamp, ease, easeOver, wrap } from './motion.js'
import { skimmerFigure } from './skimmer-figure.js'
import { still, throwOf, yourBall } from './your-throw.js'

// The skimmer lives on the east kerb of the span north of Altamesa's passage, where the wind comes up off
// the clouds. It takes hold of the kerb with its tail, opens its ears and flies itself like a kite, and it
// lives on what the wind leaves in them: it draws an ear down through its paws and licks it clean.
//
// A thrown ball leaves a wake, and it rides that. Hold a ball and look out over the drop, and it flattens
// itself and waits. Throw, and it is off behind the ball, peels away far out and comes round on its ears
// to the same stone. Call the ball home from under it and it tumbles. Then it drums a foot for another go.
// It never touches the ball, and has no body for anyone to bump into.
//
// Hook: `const skim = skimmer(scene, signal)`, `skim(dt, sim, taken)` each frame, `taken` while a creature
// answers a challenge or the ferry sails.

const home = { x: 74.93, y: 2.14, z: 53.4 }
const grip = [home.x, home.y, home.z - 0.62]
const FACING = 0 // into the wind, which blows from the south here
const SEES = 15 // metres off that it takes an interest in you
const CLOSE = 1.15 // and at which it would rather be in the air
const RIDE = 0.62 // seconds behind the ball, so some 13 m
const LAG = 0.11 // seconds behind it
const PACE = 9.5 // metres a second on the way home
const COMB = 2.6
const { sin, cos, hypot, atan2, PI } = Math
const { lerp } = THREE.MathUtils

export function skimmer(scene, signal) {
	const figure = skimmerFigure()
	scene.add(figure.root)
	signal.addEventListener('abort', () => (figure.root.removeFromParent(), figure.dispose()), {
		once: true,
	})

	let mode = 'sit' // sit, kite, ride, back, comb
	let age = 0
	let t = 0
	let gustIn = 1.2 // seconds until it goes up on its tail again
	let aloft = 0 // how far it is up there, 0 to 1
	let coil = 0
	let rides = 0
	let drummed = 0 // drumbeats already heard
	let dumped = false // the wake went out from under it
	let ridden = null // the throw it is on, or has already had
	let turned = FACING
	let tilt = 0
	let bank = 0
	let lookYaw = 0
	let lookUp = 0
	let way = null
	let length = 1
	const at = new THREE.Vector3().copy(home)
	const from = new THREE.Vector3()
	const speed = new THREE.Vector3()
	const last = new THREE.Vector3().copy(home)
	const spot = new THREE.Vector3()
	const trail = [] // where the ball has been: { x, y, z, t }

	const go = (next) => {
		mode = next
		age = 0
	}

	function say(what, p, how = {}) {
		const dx = at.x - p.x
		const dz = at.z - p.z
		const d = hypot(dx, at.y - p.y - T.eye, dz)
		const right = dx * cos(p.yaw) - dz * sin(p.yaw)
		const spatial = {
			gain: 1 / (1 + (d / 10) ** 2),
			pan: clamp(right / Math.max(d, 1), -0.9, 0.9),
		}
		onBus('world', () => playSound(`skimmer.${what}`, { rateJitter: 0.05, ...how, spatial }))
	}

	// Going out over the clouds on this side, from somewhere near. Anything else makes no wake worth having.
	const worthIt = (ball, p) =>
		!ball.bounced &&
		!ball.toss &&
		ball.vx > 7 &&
		ball.x > home.x - 1.6 &&
		Math.abs(ball.z - home.z) < 9 &&
		hypot(p.x - home.x, p.z - home.z) < SEES

	// Out of the ride, round to the north on its ears, and in over the end of the span to land facing the wind.
	function turnBack() {
		const v = speed.clone().clampLength(6, 26)
		const p0 = at.clone()
		const over = p0.clone().addScaledVector(v, 0.13)
		over.y += 1.1
		const far = over.clone().add(new THREE.Vector3(v.x * 0.02, 0.7, -3.6))
		const abeam = new THREE.Vector3(
			lerp(home.x, far.x, 0.42),
			home.y + 2.5,
			Math.min(home.z - 7, far.z - 1),
		)
		const final = new THREE.Vector3(home.x + 0.9, home.y + 1.35, home.z - 3.8)
		const flare = new THREE.Vector3(home.x + 0.12, home.y + 0.62, home.z - 1.1)
		const stone = new THREE.Vector3().copy(home)
		way = new THREE.CatmullRomCurve3(
			[p0, over, far, abeam, final, flare, stone],
			false,
			'centripetal',
		)
		length = way.getLength()
		go('back')
	}

	function ride(dt, sim, ball) {
		coil *= Math.exp(-9 * dt)
		const riding = still(ridden, ball) && !ball.bounced
		if (riding) trail.push({ x: ball.x, y: ball.y, z: ball.z, t })
		else {
			dumped = age < RIDE - 0.1
			if (dumped) say('tumble', sim.player)
			return turnBack()
		}
		if (age > RIDE) return turnBack()
		const when = t - LAG
		let i = trail.length - 1
		while (i > 0 && trail[i].t > when) i--
		const a = trail[i]
		const b = trail[Math.min(i + 1, trail.length - 1)]
		const u = b.t > a.t ? clamp((when - a.t) / (b.t - a.t)) : 0
		// A little above the ball's own line, weaving across it.
		spot.set(
			lerp(a.x, b.x, u),
			lerp(a.y, b.y, u) - 0.1 + 0.25 * sin(age * 5),
			lerp(a.z, b.z, u) + 0.5 * sin(age * 7.5),
		)
		at.lerpVectors(from, spot, ease(age / 0.36))
	}

	function back() {
		// Quick at first and slower the nearer it comes, down to a stall over the stone.
		const time = length / PACE
		const u = clamp(age / time)
		way.getPointAt(1 - (1 - u) ** 1.7, at)
		if (u < 1) return
		coil = 0
		at.copy(home)
		way = null
		dumped = false
		rides++
		drummed = 0
		go('comb')
	}

	function perched(dt, sim, taken, ball) {
		const p = sim.player
		const d = hypot(p.x - home.x, p.z - home.z)
		const level = Math.abs(p.y - 1.8) < 2.5
		const near = d < SEES && level
		const crowded = level && d < CLOSE
		if (ball && !taken && level && !still(ridden, ball) && worthIt(ball, p)) {
			ridden = throwOf(ball)
			trail.length = 0
			aloft = 0
			from.copy(at)
			say('go', p)
			return go('ride')
		}
		// It can tell a throw is coming by the ball in your hand and where you look.
		const out = -sin(p.yaw) * cos(p.pitch)
		const ready = near && !taken && p.held !== null && out > 0.6 && d < 9 && !crowded
		if (mode === 'comb' && (age > COMB || (ready && age > 2.3))) {
			gustIn = 7
			go('sit')
		}
		if (mode === 'sit') {
			// It waits longer for a throw than for the wind, but not for ever.
			if (near) gustIn -= ready ? 0.6 * dt : dt
			if (crowded || gustIn <= 0) {
				say('rise', p)
				go('kite')
			}
		}
		if (mode === 'kite' && !crowded && (age > 6.5 || (ready && age > 4.5))) {
			gustIn = 9 + 4 * sin(t)
			go('sit')
		}
		const wants = mode === 'kite' ? 1 : 0
		aloft += (wants - aloft) * (1 - Math.exp(-(wants ? 2.6 : 3.4) * dt))
		if (Math.abs(wants - aloft) < 0.002) aloft = wants
		coil += ((ready && mode === 'sit' && aloft < 0.15 ? 1 : 0) - coil) * (1 - Math.exp(-7 * dt))
		// Up on the end of its tail, swinging as a kite does, a figure of eight on its side.
		at.set(
			home.x + aloft * (0.5 + 0.34 * sin(t * 1.15)),
			home.y + aloft * (1.4 + 0.13 * sin(t * 2.3)),
			home.z - aloft * (0.62 + 0.1 * sin(t * 0.9)),
		)
	}

	// Two quick beats of the foot, then two more, while you stand there with the ball and do nothing.
	function drumming(p) {
		if (mode !== 'sit' || !rides || p.held === null || aloft > 0.1 || coil > 0.3) return 0
		if (hypot(p.x - home.x, p.z - home.z) > 8) return 0
		const beat = age - 0.7
		const pairs = [0, 0.19, 0.8, 0.99]
		for (const [i, when] of pairs.entries())
			if (beat > when + 0.11 && drummed === i) {
				drummed++
				say('drum', p, { rate: i % 2 ? 1.08 : 1 })
			}
		return pairs.reduce((most, when) => Math.max(most, bump((beat - when) / 0.16)), 0)
	}

	function draw(dt, sim, ball) {
		const p = sim.player
		const free = mode === 'ride' || mode === 'back'
		if (dt > 0) {
			spot.copy(at).sub(last).divideScalar(dt)
			speed.lerp(spot, 1 - Math.exp(-14 * dt))
			last.copy(at)
		}
		const pace = speed.length()
		const landing = mode === 'back' ? easeOver(age, length / PACE - 0.75, 0.7) : 0
		const heading = free && pace > 2 ? atan2(speed.x, speed.z) : FACING
		const wasTurned = turned
		turned +=
			wrap(lerp(0, wrap(heading - turned), 1 - landing) + wrap(FACING - turned) * landing) *
			(1 - Math.exp(-(mode === 'ride' ? 16 : 6) * dt))
		const swing = dt > 0 ? wrap(turned - wasTurned) / dt : 0
		const lean = free ? clamp(-swing * 0.55, -1, 1) * (1 - landing) : 0.16 * aloft * cos(t * 1.15)
		bank += (lean - bank) * (1 - Math.exp(-6 * dt))
		const nose = free
			? lerp(clamp(atan2(speed.y, hypot(speed.x, speed.z)), -0.6, 0.7), 0.75, bump(landing))
			: 0.36 * aloft
		tilt += (nose - tilt) * (1 - Math.exp(-9 * dt))
		// It watches your ball if there is one about, and otherwise you.
		const seen = ball ?? { x: p.x, y: p.y + T.eye, z: p.z }
		const d = hypot(seen.x - at.x, seen.z - at.z)
		const minds = !free && d < SEES * 1.6 ? 1 : 0
		const idle = 0.35 * sin(t * 0.5) * ease(2 * sin(t * 0.23))
		const toYaw = minds
			? clamp(wrap(atan2(seen.x - at.x, seen.z - at.z) - turned), -1.35, 1.35)
			: idle
		const toUp = minds ? clamp(atan2(seen.y - at.y - 0.7, d), -0.5, 0.6) : 0
		const comb =
			mode === 'comb' ? easeOver(age, 0.35, 0.4) * (1 - easeOver(age, COMB - 0.5, 0.45)) : 0
		// Coiled, it looks where the throw will go, and at your hand every so often.
		const glance = coil * ease(3 * sin(t * 1.9) + 1)
		const k = 1 - Math.exp(-7 * dt)
		lookYaw += (lerp(toYaw, 1.1, glance) * (1 - comb) - lookYaw) * k
		lookUp += (toUp * (1 - comb) - lookUp) * k
		const flown = free ? 1 - landing : 0
		const air = free ? ease(age / 0.22 + (mode === 'back' ? 1 : 0)) * (1 - landing) : 0.72 * aloft
		const wings =
			mode === 'back'
				? Math.max(easeOver(age, 0, 0.45) * (1 - easeOver(landing, 0.55, 0.45)), 0)
				: 0
		const spill = dumped ? ease(age / 0.75) * 2 * PI : 0
		const hold = free ? 0 : aloft > 0.02 ? ease(aloft * 2.5) : 0
		const breeze = 0.35 + 0.2 * sin(t * 0.7) + 0.12 * sin(t * 1.9)
		figure.draw({
			at: [at.x, at.y, at.z],
			yaw: turned,
			pitch: tilt,
			roll: bank + spill,
			t,
			air,
			sail: Math.max(wings, 0.85 * aloft, mode === 'ride' ? 0.22 : 0),
			lay: Math.max(0.8 * coil, mode === 'ride' ? 0.35 : 0),
			wind: flown > 0.1 && pace > 1 ? [-speed.x, -speed.y, -speed.z] : [0.18, 0.05, -1],
			gust: clamp(Math.max(breeze, flown, aloft)),
			look: [lookYaw, lookUp],
			coil,
			comb,
			drum: drumming(p),
			shut: Math.max(0.65 * comb, bump((t % 4.3) / 0.16)),
			grip,
			hold,
		})
	}

	const step = (dt, sim, taken) => {
		const p = sim.player
		// Beyond the hollow nobody can make it out.
		const far = hypot(p.x - home.x, p.z - home.z) > 70
		figure.root.visible = !far
		if (far) return step.reset()
		t += dt
		age += dt
		const ball = yourBall(sim.balls)
		if (dt > 0) {
			if (mode === 'ride') ride(dt, sim, ball)
			else if (mode === 'back') back()
			else perched(dt, sim, taken, ball)
		}
		draw(dt, sim, ball)
	}
	step.reset = () => {
		go('sit')
		at.copy(home)
		last.copy(home)
		speed.set(0, 0, 0)
		way = ridden = null
		dumped = false
		turned = FACING
		aloft = coil = tilt = bank = rides = drummed = 0
		gustIn = 1.2
	}
	step.state = () => ({ mode, age, aloft, coil, rides, dumped, at: { ...at } })
	return step
}
