import * as THREE from 'three'
import { places } from '../courts/regions.js'
import { createSlowSun, pinShadow } from '../courts/slow-sun.js'
import T from '../tune.js'
import { botijoSlip, composed, slipClip } from './botijo-slip.js'
import { jarFigure } from './jar-figure.js'
import { GULP, SPIT, jarVoice } from './jar-voice.js'
import { bump, wrap } from './motion.js'
import { still, throwOf, yourBall } from './your-throw.js'

// Botijo has seen the pin in Altamesa's hollow, noticed that he is tall and thin himself, and drawn
// his own conclusion. Beaten at Level 2, he takes up a post on the north rim above the dial and tells
// the time. His spout points wherever the pin's shadow points: walk in the hollow and he turns with
// it, stand still and he stands still, strike the pin and he goes on to the next hour with great
// dignity. He takes no notice of you at all, or so he would tell you (botijo-slip.js), unless your ball
// goes in at his top. Then he holds it a moment and spits it out along the hour, whichever way that
// lies. When it is a little before or after due south, that way lies the pin.
//
// Tinaja keeps the ring at Level 2, so there is only ever one of him.
//
// Hook: one entry in `ARRIVALS` (homecoming.js). `yard` lends him `slowSun` and his `sundialStone`.

const { gnomon, altamesa } = places
// Close behind the parapet, or you would not see his spout over it from the floor of the hollow.
export const sundialSpot = { x: gnomon.x, y: altamesa.rim, z: 60.3 }

const spec = T.shooters.find((s) => s.id === 'botijo')
const { scale, mouth } = spec
const shoulder = 1.5 // metres: his neck, above this, is open to a ball
const throat = 0.42 // metres round his neck that count as in at the top
const HOLD = 1 // seconds he keeps the ball
const SPEED = 3.1 // m/s: a dribble, but an upright one
const TURN = { pull: 8, damp: 0.6 } // he is a heavy pot, and swings a shade past the hour

const { atan2, sin, cos, hypot, abs, min, max } = Math
const { smoothstep: ease, lerp } = THREE.MathUtils

// The spout leans out over his left shoulder, so he must stand a little askew for it to tell the hour.
const spout = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...T.spout.tilt))
const askew = atan2(spout.x, spout.z)

// What a traveller, or a ball that misses his mouth, bumps into. Parked far off until he arrives.
export const sundialStone = () => ({
	x: 1e6,
	z: 0,
	halfX: 0.48,
	halfZ: 0.48,
	bottom: 0,
	height: 0,
})

// The way his spout points, always round by the shorter way.
function turning(angle) {
	let hour = angle
	let speed = 0
	return {
		get hour() {
			return hour
		},
		face(angle) {
			hour = angle
			speed = 0
		},
		step(dt, angle) {
			for (let left = dt; left > 1e-6; left -= 1 / 120) {
				const step = min(left, 1 / 120)
				const { pull, damp } = TURN
				speed += (pull * pull * wrap(angle - hour) - 2 * damp * pull * speed) * step
				hour = wrap(hour + speed * step)
			}
		},
	}
}

// `fed` and `spat` are the seconds since each. Left alone he draws himself up now and then, or glances
// at the sun to see that it is keeping up. `slip` is what the sight of you has done to him.
function pose(figure, hour, t, fed, spat, slip = composed) {
	const { root } = figure
	const full = fed < HOLD
	const idle = full || spat < 2 ? 0 : 1 - slip.presence
	const wind = bump((fed - HOLD + 0.35) / 0.35)
	const squash =
		0.07 * bump(fed / 0.4) +
		(full ? 0.05 * wind - 0.02 * ease(fed, 0.35, 0.6) * (1 - ease(fed, HOLD - 0.35, HOLD)) : 0) -
		0.06 * bump(spat / 0.3) +
		0.02 * bump((spat - 0.3) / 0.35) -
		0.012 * idle * bump((t % 19) / 1.8) +
		slip.squash
	const tip =
		(full ? -0.05 * wind : 0) +
		0.07 * bump(spat / 0.45) -
		0.03 * idle * bump(((t + 8) % 19) / 2.4) +
		slip.tip
	figure.act({ lean: 0, toward: 0, stretch: 0, loose: 0, bail: slip.bail })
	root.rotation.set(tip, hour + slip.turn - askew, 0, 'YXZ')
	root.scale.set(scale * (1 + 0.6 * squash), scale * (1 - squash), scale * (1 + 0.6 * squash))
	root.position.y = abs(tip) * T.profiles.botijo[1][0] * scale // he rocks on the edge of his foot
}

// The ball as it leaves him, in metres from where he stands.
function spit(hour) {
	const { x, y, z } = T.spout
	const yaw = hour - askew
	const flat = SPEED * hypot(spout.x, spout.z)
	return {
		x: scale * (x * cos(yaw) + z * sin(yaw)),
		y: scale * y,
		z: scale * (z * cos(yaw) - x * sin(yaw)),
		vx: flat * sin(hour),
		vy: SPEED * spout.y,
		vz: flat * cos(hour),
	}
}
const inThroat = { x: 0, y: mouth - 0.3, z: 0 } // out of sight, and clear of his own stone

// Did the ball pass his neck or his mouth on its way from `a` to `b`?
function swallowed(a, b) {
	for (let i = 0; i <= 12; i++) {
		const u = i / 12
		const y = lerp(a.y, b.y, u)
		if (y < shoulder + 0.05 || y > mouth + 0.3) continue
		if (hypot(lerp(a.x, b.x, u), lerp(a.z, b.z, u)) < throat) return true
	}
	return false
}

export function sundialBotijo(scene, home, _, { slowSun, sundialStone: stone }, signal) {
	const figure = jarFigure('botijo')
	const body = new THREE.Group()
	body.position.copy(home)
	body.visible = false
	body.add(figure.root)
	scene.add(body)
	signal.addEventListener(
		'abort',
		() => {
			figure.dispose()
			body.removeFromParent()
		},
		{ once: true },
	)
	const dial = turning(slowSun.angle)
	const slip = botijoSlip()
	// All of him that shows over the parapet from the floor.
	const outline = [T.spout.y, T.spout.y + 0.3].map(
		(y) => new THREE.Vector3(home.x, home.y + scale * y, home.z),
	)
	let t = 0
	let fed = Infinity
	let spat = Infinity

	// There is only ever the one ball, and the simulation keeps it, so a call takes it out of him as
	// it would out of the air.
	let meal = null
	let thrown = null // the throw he has made himself, which he will not swallow again
	let seen = null // your ball as it was a frame ago
	const relative = ({ x, y, z }) => ({ x: x - home.x, y: y - home.y, z: z - home.z })
	const put = (ball, { x, y, z, ...motion }) =>
		Object.assign(ball, {
			x: home.x + x,
			y: home.y + y,
			z: home.z + z,
			vx: 0,
			vy: 0,
			vz: 0,
			rest: 0,
			toss: false,
			bounced: false,
			...motion,
		})

	function mind(dt, sim) {
		const ball = yourBall(sim.balls)
		if (!still(thrown, ball)) thrown = null
		if (meal && !still(meal, ball)) {
			// Called home, or gone with the simulation it belonged to. He gives no sign of having noticed.
			meal = null
			fed = Infinity
		}
		if (!ball) {
			seen = null
			return
		}
		const at = relative(ball)
		const from = still(seen, ball) ? seen.place : at
		if (!meal && !thrown && swallowed(from, at)) {
			meal = throwOf(ball)
			fed = 0
			jarVoice(GULP, home, sim.player, 1.2, 0.8)
		} else if (meal) fed += dt
		if (meal && fed >= HOLD) {
			put(ball, {
				...spit(dial.hour),
				gravity: T.ballGravity,
				toss: true, // yours to catch on its way down
				releasedAt: sim.t,
			})
			thrown = throwOf(ball)
			meal = null
			fed = Infinity
			spat = 0
			jarVoice(SPIT, home, sim.player, 1.2, 0.8)
		} else if (meal) put(ball, inThroat)
		seen = { ...throwOf(ball), place: relative(ball) }
	}

	return {
		arrive() {
			dial.face(slowSun.angle)
			pose(figure, dial.hour, t, fed, spat)
			body.visible = true
			Object.assign(stone, {
				x: home.x,
				z: home.z,
				bottom: home.y,
				height: home.y + shoulder,
			})
		},
		// Not called while the World is paused.
		step(dt, sim, { inView, challenged }) {
			t += dt
			spat += dt
			dial.step(dt, slowSun.angle)
			mind(dt, sim)
			const dx = sim.player.x - home.x
			const dz = sim.player.z - home.z
			const slipping = slip.step(dt, {
				distance: hypot(dx, dz),
				aside: wrap(atan2(dx, dz) - dial.hour),
				taken: challenged || !!yourBall(sim.balls),
				seen: () => outline.every(inView),
			})
			pose(figure, dial.hour, t, fed, spat, slipping)
		},
		state: () => ({ full: !!meal, hour: dial.hour, slip: slip.state() }),
	}
}

// Studio's clip: you walk for a while, stop, strike the pin, and then feed him. The dial stands beside
// him at `at` instead of below him in the hollow, so that both fit the picture.
export const studioSundial = (() => {
	const at = { x: 2.5, z: 0.8 }
	const half = 0.23
	const top = 2.35
	const walk = { from: 0.6, to: 3.6 }
	const strike = 4.8
	const feed = 6.8
	const out = feed + HOLD
	const everywhere = { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity }
	const g = T.ballGravity
	const lob = (a, b, time, u) => ({
		x: lerp(a.x, b.x, u / time),
		y: lerp(a.y, b.y, u / time) + 0.5 * g * u * (time - u),
		z: lerp(a.z, b.z, u / time),
	})
	const struck = { x: at.x, y: 1.4, z: at.z + half + T.ballRadius }

	function ball(t, hour) {
		if (t >= strike - 0.3 && t < strike)
			return lob({ x: at.x + 0.6, y: 1, z: 6 }, struck, 0.3, t - strike + 0.3)
		if (t >= strike && t < strike + 0.6)
			return lob(struck, { x: at.x - 0.3, y: T.ballRadius, z: at.z + 2.2 }, 0.6, t - strike)
		if (t >= feed - 0.9 && t < feed)
			return lob({ x: -0.8, y: 1, z: 3.4 }, { x: 0, y: mouth, z: 0 }, 0.9, t - feed + 0.9)
		if (t < out) return null
		const { x, y, z, vx, vy, vz } = spit(hour)
		const u = t - out
		const low = T.ballRadius
		const land = (vy + Math.sqrt(vy * vy + 2 * g * (y - low))) / g
		const flown = min(u, land)
		const hop = max(0, u - land)
		const up = (g * land - vy) * T.bounce
		return {
			x: x + vx * (flown + 0.75 * hop),
			y: hop ? max(low, low + up * hop - 0.5 * g * hop * hop) : y + vy * u - 0.5 * g * u * u,
			z: z + vz * (flown + 0.75 * hop),
		}
	}

	return {
		at,
		half,
		top,
		end: out + 1.6,
		markers: [
			{ t: strike, kind: 'pin' },
			{ t: feed, kind: 'catch' },
			{ t: out, kind: 'spit' },
		],
		// The real sun and the real turning, run from the start each time so that any moment can be sought.
		// Poses him, and answers which way the shadow lies and where the ball is.
		draw(figure, t) {
			const sun = createSlowSun(pinShadow(at.x, at.z, half, top), everywhere)
			const dial = turning(sun.angle)
			let hour = dial.hour
			const step = 1 / 120
			for (let i = 1; i * step <= t; i++) {
				const now = i * step
				if (now > walk.from && now <= walk.to) sun.walk(0, 0, { x: 0, z: T.speed * step })
				if (now >= strike && now - step < strike) sun.push()
				sun.step(step)
				dial.step(step, sun.angle)
				if (now <= out) ({ hour } = dial)
			}
			pose(figure, dial.hour, t, t < feed ? Infinity : t - feed, t < out ? Infinity : t - out)
			return { shadow: sun.angle, ball: ball(t, hour) }
		},
	}
})()

// Studio's other clip: you come back, and stand where the camera does. The shadow keeps still, so that
// you can see how far he strays from it.
export const studioSlip = {
	end: slipClip.end,
	markers: slipClip.markers,
	draw(figure, t) {
		const { angle } = createSlowSun(pinShadow(0, 0, 1, 1), {})
		pose(figure, angle, 0, Infinity, Infinity, slipClip.at(t, 0.25 - angle))
		return { shadow: angle, ball: null }
	},
}
