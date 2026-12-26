import T from '../tune.js'
import { bump, clamp, easeOver as ease } from './motion.js'

// Barquero's hat, and what your ball does to it. Caught out, he stands bareheaded and quite still while it
// goes up and comes down, then sets it straight with great dignity. For a while after that he knows you: with
// the ball in your hand and your eye on him, his free hand goes to the brim, and the throw comes off him. He
// is so pleased with himself that the next one catches him out again. Under sail he won't stop for a hat, so
// it lands over his eyes and he poles on blind until he can toss it back.
//
// Hook: `const hat = barqueroHat()`, `hat.step(dt, sailing, eyed)` each frame, then `hat.pose`, which
// barquero.js wears. `hat.touch` is tried on each simulation step and answers your ball.

const { cos, sin, hypot, max, PI } = Math

const AIR = 1.05 // seconds from the knock until it lands
const RISE = 0.62 // metres
const STRAIGHT = 2.2
const WARY = 8 // seconds he remembers, once it is straight
const LENGTH = { pop: 3, blind: 2.75, hold: 2 }

// Metres above his planks, and from the middle of him.
const HEAD = { low: 0.6, high: 1.2, r: 0.33 }
const BRIM = 0.92
// The same for a ball at his hat when it is off his head and upside down, from the middle of its brim.
export const LOOSE = { low: -0.3, high: 0.18, r: HEAD.r }

const rest = {
	busy: 0, // 1 while he leaves off whatever he was doing
	lift: 0, // metres of air under the hat
	pitch: 0, // the hat's own lean, forward when negative
	roll: 0,
	look: 0, // how far his eyes climb after it
	wide: 0,
	smug: 0, // eyes nearly shut
	chin: 0,
	dip: 0, // knees
	hand: 0, // the free hand, from where it was to the brim
	you: 0, // how far his face has turned to you
}

function flight(t, from) {
	const u = clamp(t / AIR)
	const wobble = 0.42 * bump(0.12 + 0.88 * u) * ease(t, 0, 0.08)
	const round = 2 * PI * 3.2 * u
	return {
		lift: from * (1 - u) + 4 * RISE * u * (1 - u),
		pitch: wobble * cos(round),
		roll: wobble * sin(round),
	}
}

const acts = {
	pop(t, from) {
		const { lift, pitch, roll } = flight(t, from)
		const landed = ease(t, AIR - 0.04, 0.06)
		const crooked = 0.34 * landed * (1 - ease(t, 1.85, 0.3)) - 0.07 * bump((t - 2.05) / 0.25)
		return {
			...rest,
			busy: 1 - ease(t, 2.6, 0.4),
			lift: lift + 0.035 * bump((t - AIR) / 0.16),
			pitch,
			roll: roll + crooked,
			look: clamp(lift / RISE),
			wide: ease(t, 0.02, 0.08) * (1 - ease(t, AIR + 0.1, 0.25)),
			chin: 0.16 * ease(t, 2.05, 0.3) * (1 - ease(t, 2.65, 0.35)),
			dip: 0.05 * bump(t / 0.16) + 0.06 * bump((t - AIR) / 0.22),
			hand: ease(t, 1.5, 0.3) * (1 - ease(t, STRAIGHT + 0.1, 0.35)),
			you: ease(t, 0, 0.12) * (1 - ease(t, 2.6, 0.4)),
		}
	},
	blind(t, from) {
		const { lift, pitch, roll } = flight(t, from)
		const down = ease(t, AIR - 0.05, 0.07) * (1 - ease(t, 2.2, 0.16))
		const toss = bump((t - 2.08) / 0.42)
		return {
			...rest,
			lift: lift - 0.07 * down + 0.09 * bump((t - 2.2) / 0.24),
			pitch: pitch - 0.42 * down,
			roll,
			look: clamp(lift / RISE),
			wide: ease(t, 0.02, 0.08) * (1 - ease(t, AIR, 0.1)),
			chin: 0.5 * toss - 0.12 * bump((t - 1.98) / 0.16),
			dip: 0.05 * bump((t - AIR) / 0.2),
			you: 0.7 * ease(t, 0, 0.12) * (1 - ease(t, 2.4, 0.35)),
		}
	},
	hold(t) {
		const proud = ease(t, 0.3, 0.2) * (1 - ease(t, 1.65, 0.3))
		return {
			...rest,
			busy: 1 - ease(t, 1.65, 0.35),
			lift: -0.03 * (1 - ease(t, 0.3, 0.2)),
			roll: 0.1 * proud * sin((t - 0.3) * 9),
			smug: proud,
			chin: 0.2 * proud - 0.1 * bump(t / 0.22),
			dip: 0.1 * bump(t / 0.24) + 0.035 * proud * (0.5 - 0.5 * cos((t - 0.3) * 9)),
			hand: 1 - ease(t, 1.3, 0.35),
			you: 1 - ease(t, 1.65, 0.35),
		}
	},
}

export function barqueroHat() {
	let act = null // { kind, t, from }
	let wary = 0
	let guard = 0
	let ducked = Infinity
	const hat = { pose: rest, step, touch, knock, calm }

	const aloft = () => act && act.kind !== 'hold' && act.t < AIR

	function step(dt, sailing, eyed) {
		ducked += dt
		if (act && (act.t += dt) >= LENGTH[act.kind]) act = null
		if (!aloft()) wary = max(0, wary - dt)
		const ready = wary > 0 && eyed && !sailing && act?.kind !== 'blind'
		guard = clamp(guard + (ready ? dt / 0.16 : -dt / 0.3))
		const pose = act ? acts[act.kind](act.t, act.from) : rest
		const up = act?.kind === 'pop' && act.t < 1.5 ? 0 : guard * guard * (3 - 2 * guard)
		hat.pose = {
			...pose,
			busy: max(pose.busy, up),
			hand: max(pose.hand, up),
			you: max(pose.you, up),
			dip: pose.dip + 0.05 * up + 0.3 * bump(ducked / 0.34),
			// His head goes down without it.
			lift: pose.lift - (act ? 0 : 0.02 * up) + 0.22 * bump(ducked / 0.34),
		}
	}

	function knock(sailing) {
		if (aloft()) act = { ...act, t: 0, from: Math.min(hat.pose.lift, RISE) }
		else if (sailing) act = { kind: 'blind', t: 0, from: 0 }
		else if (wary > 0) {
			act = { kind: 'hold', t: 0 }
			wary = guard = 0
			return
		} else act = { kind: 'pop', t: 0, from: 0 }
		wary = STRAIGHT - AIR + WARY
	}

	// `at` is the middle of him on his planks, `shift` how far the boat has come since you let go and
	// `drift` its speed. Follows each simulation step. True when the ball came off him.
	function touch(ball, dt, at, shift, drift, sailing, { low, high, r } = HEAD) {
		const up = aloft() ? hat.pose.lift : 0
		for (let i = 8; i >= 0; i--) {
			const back = (i / 8) * dt
			const x = ball.x - ball.vx * back + shift.x
			const y = ball.y - ball.vy * back
			const z = ball.z - ball.vz * back + shift.z
			if (hypot(x - at.x, z - at.z) > r + T.ballRadius) continue
			const h = y - at.y
			if (up > 0.12 && Math.abs(h - BRIM - up) > 0.24) {
				// Bareheaded, he bobs under it without taking his eyes off the hat.
				if (h > low && h < BRIM + 0.1 && ducked > 0.34) ducked = 0
				continue
			}
			if (up <= 0.12 && (h < low || h > high)) continue
			knock(sailing)
			Object.assign(ball, { x, y, z })
			ball.vx = drift.x - 0.22 * ball.vx
			ball.vz = drift.z - 0.22 * ball.vz
			ball.vy = 3
			ball.gravity = T.ballGravity
			ball.bounced = true
			return true
		}
		return false
	}

	function calm() {
		act = null
		wary = guard = 0
		ducked = Infinity
		hat.pose = rest
	}

	return hat
}
