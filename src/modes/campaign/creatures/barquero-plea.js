import { coracling, LENGTH as CORACLE } from './barquero-coracle.js'
import { crossing, LENGTH as CROSSING } from './barquero-crossing.js'
import { bump, easeOver as ease } from './motion.js'

// What Barquero has to say while his boat lies dry. He is up on the quay's post, where you can see him. He
// hails you, shows you his boat as if you were both off this minute, looks down into the empty dock and
// remembers. No, no. Then he counts the lanterns on her rigging for you, turns to whoever is still waiting
// to be beaten and throws a ball that isn't there. After that he looks at you: well, go on. Stay on and he
// forgets you are there: he ferries his empty hat across his pole (barquero-crossing.js), goes back to work for
// a bit, then gets in and punts it himself (barquero-coracle.js). Once each, until you leave and come back.
//
// Hook: `const plea = barqueroPlea()`, `plea.step(dt, near, watched)` each frame, then `plea.pose`, which barquero.js
// wears. `plea.cues()` hands over what he has just done, once each, for the ferry to sound and rattle.

const { PI, sin } = Math

const LENGTH = 8.4
const REST = 5 // seconds back at his pole before he tries you again
const NO = 2.5
const COUNT = 3.9
const TAP = 0.42 // seconds between lanterns
const THROW = 6.25
const JOY = 1.1
// Your ball in his hand: he shows it to you, taps the lanterns with it, points it at whoever is still
// unbeaten and lobs it back.
const TAPS = 0.85
const TARGET = 2.05
const LOB = 3.35
const CAUGHT = 4.1

const cues = [
	[0.12, 'hello'],
	[NO, 'no'],
	[COUNT + 0.35, 'count0'],
	[COUNT + 0.35 + TAP, 'count1'],
	[COUNT + 0.35 + 2 * TAP, 'count2'],
	[THROW, 'throw'],
]

const catchCues = [
	[TAPS + 0.2, 'count0'],
	[TAPS + 0.5, 'count1'],
	[TAPS + 0.8, 'count2'],
	[LOB, 'toss'],
]
const acts = {
	tell: { length: LENGTH, wait: REST, cues, pose: telling },
	glad: { length: JOY, wait: 0.6, cues: [], pose: gladly },
	caught: { length: CAUGHT, wait: REST, cues: catchCues, pose: catching },
	cross: { length: CROSSING, wait: 8, cues: [], pose: crossing },
	coracle: { length: CORACLE, wait: REST, cues: [], pose: coracling },
}
const WINDOW = 3 // seconds he is ready for one, if you look his way
// What he gets up to unobserved, in order, and the seconds he spends at his pole before each. The second
// leaves time for two knocks and a listen.
const pastimes = [
	{ kind: 'cross', lull: 1.1 },
	{ kind: 'coracle', lull: 5.2 },
]

const rest = {
	busy: 0, // 1 while he leaves his pole alone
	toward: 'boat', // whom his whole body faces: you, boat, lamps or goal
	hop: 0, // metres off the post
	turn: 0, // his face, from where his body points
	chin: 0, // up when positive
	tilt: 0, // the hat, left behind by the head
	sag: 0, // knees and spirits
	wide: 0,
	arm: 0, // how far the free hand has left his side
	hand: [-0.3, 0.6, -0.2],
	lean: 0, // his coat, towards the pole when positive
	hat: null, // where it is while it is off his head
	pole: null,
	craft: null, // the hat again, with him in it
}

const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const during = (t, from, to, soft = 0.22) => ease(t, from, soft) * (1 - ease(t, to - soft, soft))

function shakes(t) {
	const u = t / 1.3
	return u > 0 && u < 1 ? sin(u * PI * 6) * Math.min(1, 4 * (1 - u)) : 0
}

function telling(t) {
	const hello = during(t, 0, 1)
	const come = during(t, 1, 1.9)
	const sad = during(t, 1.8, NO + 0.1, 0.3)
	const no = during(t, NO - 0.1, NO + 1.35)
	const swing = shakes(t - NO)
	const count = during(t, COUNT, COUNT + 1.65)
	const tap = [0, 1, 2].reduce((sum, i) => sum + bump((t - COUNT - 0.2 - i * TAP) / 0.34), 0)
	const wind = during(t, THROW - 0.7, THROW + 0.02, 0.1)
	const fling = ease(t, THROW - 0.08, 0.12) * (1 - ease(t, THROW + 0.65, 0.3))
	const urge = during(t, THROW + 0.9, LENGTH, 0.3)
	const nod = bump((t - THROW - 1.15) / 0.32) + bump((t - THROW - 1.5) / 0.32)

	let hand = rest.hand
	hand = mix(hand, [-0.42 + 0.16 * sin(t * 17), 1.18, -0.1], hello)
	hand = mix(hand, [-0.16, 0.74 + 0.08 * sin(t * 14), -0.52], come)
	hand = mix(hand, [-0.26 + 0.2 * swing, 0.74, -0.42], no)
	hand = mix(hand, [-0.1, 0.86 + 0.13 * tap, -0.5 - 0.07 * tap], count)
	hand = mix(hand, [-0.4, 0.98, 0.36], wind)
	hand = mix(hand, [-0.04, 0.8, -0.62], fling)
	hand = mix(hand, [-0.2, 0.68, -0.5], urge)
	return {
		busy: during(t, 0, LENGTH, 0.3),
		toward:
			t < 0.95 || (t > 2.35 && t < COUNT - 0.1)
				? 'you'
				: t < 2.35
					? 'boat'
					: t < COUNT + 1.6
						? 'lamps'
						: t < THROW + 0.85
							? 'goal'
							: 'you',
		hop: 0.17 * (bump((t - 0.1) / 0.3) + bump((t - 0.45) / 0.3) + 0.6 * bump((t - 1.3) / 0.28)),
		turn: 0.72 * swing,
		chin: 0.14 * hello - 0.62 * sad + 0.24 * count - 0.12 * wind + 0.1 * fling - 0.3 * nod,
		tilt: -0.22 * swing,
		sag: 0.1 * sad + 0.05 * no + 0.07 * wind,
		wide: hello + come + fling,
		arm: Math.max(hello, come, no, count, wind, fling, urge),
		hand,
	}
}

// A lantern has opened: two hops with his hand in the air.
function gladly(t) {
	const up = during(t, 0, JOY, 0.14)
	return {
		busy: up,
		toward: 'you',
		hop: 0.28 * (bump(t / 0.42) + bump((t - 0.46) / 0.42)),
		chin: 0.3 * up,
		tilt: 0.14 * sin(t * 15) * up,
		wide: up,
		arm: up,
		hand: [-0.3 + 0.1 * sin(t * 22), 1.24, -0.12],
	}
}

function catching(t) {
	const show = during(t, 0.18, TAPS + 0.05)
	const tap = [0, 1, 2].reduce((sum, i) => sum + bump((t - TAPS - 0.06 - i * 0.3) / 0.28), 0)
	const count = during(t, TAPS, TARGET + 0.05)
	const thrust = bump((t - TARGET - 0.2) / 0.36) + bump((t - TARGET - 0.6) / 0.36)
	const point = during(t, TARGET, LOB - 0.25)
	const wind = during(t, LOB - 0.32, LOB + 0.02, 0.12)
	const fling = ease(t, LOB - 0.1, 0.12) * (1 - ease(t, CAUGHT - 0.35, 0.35))
	const jolt = bump(t / 0.3)

	let hand = [-0.24, 0.62, -0.42] // where the ball smacks into his palm
	hand = mix(hand, [-0.42, 1.2, -0.16], show)
	hand = mix(hand, [-0.16, 0.9 + 0.12 * tap, -0.56 - 0.1 * tap], count)
	hand = mix(hand, [-0.16, 0.8, -0.44 - 0.24 * thrust], point)
	hand = mix(hand, [-0.3, 0.42, -0.3], wind)
	hand = mix(hand, [-0.26, 1.14, -0.52], fling)
	return {
		busy: 1 - ease(t, CAUGHT - 0.3, 0.3),
		toward: t < TAPS - 0.05 ? 'you' : t < TARGET - 0.05 ? 'lamps' : t < LOB - 0.4 ? 'goal' : 'you',
		hop: 0.14 * bump((t - 0.25) / 0.3),
		turn: 0,
		chin: 0.22 * show - 0.25 * jolt + 0.2 * count + 0.12 * fling,
		tilt: 0.2 * jolt,
		sag: 0.09 * jolt + 0.08 * wind,
		wide: Math.max(jolt, show, fling),
		arm: 1 - ease(t, CAUGHT - 0.35, 0.35),
		hand,
	}
}

export function barqueroPlea() {
	let act = null // { kind, t }
	let wait = 0
	let told = []
	let alone = false // his piece is said, and nothing has disturbed him since
	let idle = 0 // seconds since he last did anything
	let done = 0 // pastimes finished on this visit
	let gone = false
	const pastime = () => pastimes.some(({ kind }) => kind === act?.kind)
	const plea = {
		pose: rest,
		step,
		glad,
		refuse,
		caught,
		letGo,
		get holding() {
			return act?.kind === 'caught' && act.t < LOB
		},
		calm,
		startle,
		cues: () => told.splice(0),
	}

	function step(dt, near, watched) {
		if (!act) {
			wait -= dt
			idle += dt
			// Walk off and he is ready to tell you afresh.
			if (!near) {
				wait = Math.min(wait, 0.25)
				alone = false
				done = 0
			} else if (alone && watched && idle >= pastimes[done]?.lull) {
				act = { kind: pastimes[done].kind, t: 0 }
				gone = false
			} else if (wait <= 0) act = { kind: 'tell', t: 0 }
		} else if (pastime()) {
			// Walk off and he carries on. Come back and he has you to greet.
			if (near && gone) act = { kind: 'tell', t: 0 }
			gone = !near
		}
		if (act) {
			const was = act.t
			act.t += dt
			const { cues, length, wait: pause } = acts[act.kind]
			for (const [at, cue] of cues) if (was <= at && act.t > at) told.push(cue)
			if (act.t >= length) {
				wait = pause
				idle = 0
				if (pastime()) done++
				else alone = act.kind === 'tell'
				// Look away and miss one, and there is time for it after the next greeting too.
				if (alone && pastimes[done]) wait = Math.max(wait, pastimes[done].lull + WINDOW)
				act = null
			}
		}
		plea.pose = act ? { ...rest, ...acts[act.kind].pose(act.t) } : rest
		if (!act && near) plea.pose = { ...rest, toward: 'you' }
	}

	function glad() {
		if (!plea.holding) act = { kind: 'glad', t: 0 }
		told.push('glad')
	}

	function caught() {
		act = { kind: 'caught', t: 0 }
	}

	// The ball has left him early: thrown back, or called home out of his hand.
	function letGo() {
		if (plea.holding) act.t = LOB
	}

	// You try the rope or the boat itself: no.
	function refuse() {
		// Keep leaning and he still gets to the end of it.
		if (act?.kind === 'glad' || act?.kind === 'caught') return
		if (act?.kind === 'tell' && act.t >= NO - 0.15) return
		act = { kind: 'tell', t: NO - 0.12 }
	}

	// His hat has been hit, wherever it was, so it had better be on his head.
	function startle() {
		if (!pastime()) return
		act = null
		alone = false
		wait = REST
	}

	function calm() {
		act = null
		wait = 0
		idle = done = 0
		alone = gone = false
		told = []
		plea.pose = rest
	}

	return plea
}
