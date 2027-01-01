import { absence } from './absence.js'
import { bump, clamp, easeOver as ease } from './motion.js'

// Tinaja misses you. Come back after a real absence and she spots you, tries to keep the lid on it, boils
// over into three hops, and lands to find you looking. After that she was only ever getting comfortable.
// Walk off in the middle of a game of catch and she cranes after you, and sinks when you look back.
// Catch a lob of hers and up go her handles before she can stop them. Then she sits as if they hadn't, and
// one of them is late. The longer the rally, the higher she goes.
//
// Stepped after the solo catch. Each pose is a function of its age alone, which is what Studio scrubs.
const FAR = 30 // metres from her that count as gone: Altamesa and everything past it
const GONE = 20 // seconds out there before she misses you
const EXPECT = 19 // metres: she hears you on the stair, and the cup goes back in its place
const GREET = 14 // near enough to see her face, and far enough to see her finish
const LEAVING = 11.5 // metres at which a game of catch is being walked out on
const BACK = 10 // and at which you have thought better of it
const FORGOTTEN = 26 // too far off to look back at her
const FRESH = 20 // seconds after a catch that the game still counts as going on
const YIELD = 0.2 // seconds to drop everything for a ball, a bow or a Challenge

const { sin, PI } = Math

// The welcome, in seconds: spots you at 0, then
const HOLD = 0.3 // clamps down on it
const BURST = 0.75 // can't
const HOPS = [
	{ time: 0.32, height: 0.3, side: 1 },
	{ time: 0.42, height: 0.52, side: -1 },
	{ time: 0.28, height: 0.2, side: 1 },
]
const LANDINGS = HOPS.map((_, i) => HOPS.slice(0, i + 1).reduce((t, h) => t + h.time, BURST))
const LANDED = LANDINGS.at(-1) // on one edge of her foot, eyes on you
const UPRIGHT = LANDED + 0.4 // draws herself up
const SETTLE = UPRIGHT + 0.5 // works her foot into the rug, as if that was all it had been
const PEEK = SETTLE + 1 // one eye, to see whether you believed it
const END = PEEK + 1.1

// And the droop, from the moment you look back at her.
const SINK = 0.35
const SUNK = 1.25
const RISE = 3
const OVER = 4
const HUNG = 2.4 // radians: her handles hang down her sides, as low as the rug allows
const SIGHS = [1.3, 2.15] // and she heaves a sigh, and then a smaller one
const SIGH = 0.8

// And her pride, from the moment you have her in view again: a high lob leaves you looking at the sky.
const MOMENT = 3 // seconds after a catch that she is still bursting with it
const NOTICED = 0.42 // finds herself up there, and you looking
const SIT = 0.66 // comes down with dignity, and studies something else
const STRAY = 1.3 // looks at the handle that has not come down
const TUCK = 1.52 // and down it comes
const CALM = 2
const PRIDE = 2.4

const rest = {
	lean: 0,
	toward: 0,
	spin: 0,
	bow: 0,
	brow: 0,
	bend: 0,
	open: 1,
	wink: 0,
	cheek: 0,
	pupil: 0,
	x: 0,
	y: 0,
	droop: 0, // the handles
	squash: 0, // positive is flatter
	hop: 0, // metres off the rug
	shiver: 0, // of the handles, like a lid on the boil
	left: 0, // 1 throws that handle up
	right: 0,
}
function posing() {
	const pose = { ...rest }
	const mix = (target, k) => {
		if (k) for (const key in target) pose[key] += (target[key] - pose[key]) * k
	}
	return { pose, mix }
}

function welcomed(t) {
	const { pose, mix } = posing()
	pose.toward = PI / 2 // every lean of hers here is to one side or the other
	mix({ squash: -0.12, open: 2.9, pupil: 1, brow: 0.18, droop: -0.55 }, ease(t, 0, 0.14))
	// Down goes the lid, and it rattles.
	const boil = ease(t, HOLD, 0.16)
	mix({ squash: 0.17, open: 0.3, pupil: 0, brow: 0, bend: 0.25, bow: 0.08, droop: 0.1 }, boil)
	const heat = boil * (1 - ease(t, BURST, 0.08)) * clamp((t - HOLD) / (BURST - HOLD))
	pose.shiver = heat
	pose.lean = 0.05 * heat * sin(t * 48)
	if (t >= BURST) {
		mix({ squash: 0, open: 2.5, pupil: 1, brow: 0.16, bend: 0, bow: 0 }, ease(t, BURST, 0.1))
		let from = BURST
		for (const { time, height, side } of HOPS) {
			const u = (t - from) / time
			pose.hop += 4 * height * clamp(u) * (1 - clamp(u))
			pose.lean += side * (0.1 + 0.3 * height) * bump(u)
			pose.squash += 0.2 * bump((t - from - time) / 0.2) - 0.09 * bump(u)
			from += time
		}
		pose.droop -= 1.5 * pose.hop
	}
	// She comes down on the edge of her foot, and there you are, watching.
	const tipped = ease(t, LANDED - 0.06, 0.14) * (1 - ease(t, UPRIGHT, 0.28))
	pose.lean += 0.15 * tipped
	mix({ open: 3.1, brow: 0.2, droop: -0.3 }, ease(t, LANDED, 0.08))
	mix({ squash: -0.09, open: 0.55, pupil: 0, brow: -0.02, droop: 0 }, ease(t, UPRIGHT, 0.3))
	// A hen on a nest: left, right, down.
	const shuffle = t - SETTLE
	pose.spin = 0.32 * sin((shuffle / 0.9) * 2 * PI) * bump(shuffle / 0.9)
	pose.lean += 0.05 * sin((shuffle / 0.9) * 4 * PI) * bump(shuffle / 0.9)
	mix({ squash: 0.07, open: 0.14 }, ease(t, SETTLE + 0.45, 0.4))
	mix({ wink: 1, open: 1.9, pupil: 1 }, ease(t, PEEK, 0.09) * (1 - ease(t, PEEK + 0.5, 0.08)))
	mix(rest, ease(t, PEEK + 0.6, END - PEEK - 0.6))
	return pose
}

// `looked` is how long ago you looked back, or less than 0 if you have not yet.
function missing(t, looked) {
	const { pose, mix } = posing()
	mix({ squash: -0.08, open: 2.3, pupil: 1, brow: 0.12 }, ease(t, 0, 0.2))
	// Half a mind to follow. It gets her as far as the air above her own rug.
	pose.hop = 0.13 * bump((t - 0.35) / 0.26)
	pose.squash += 0.1 * bump((t - 0.58) / 0.16)
	mix({ lean: 0.15, squash: -0.1, droop: -0.2 }, ease(t, 0.62, 0.4))
	const sag = { lean: 0.03, squash: 0.2, bow: 0.24, brow: 0, bend: 0.42, open: 0.6, pupil: 0 }
	mix({ ...sag, y: -1, droop: HUNG }, ease(looked, SINK, SUNK - SINK))
	// Up a little and down again, so that her handles never go lower than they hung.
	for (const [i, at] of SIGHS.entries()) {
		const heave = bump((looked - at) / SIGH) ** 2 * (i ? 0.6 : 1)
		pose.squash -= 0.08 * heave
		pose.bow -= 0.04 * heave
		pose.droop -= 0.3 * heave
	}
	mix(rest, ease(looked, RISE, OVER - RISE))
	return pose
}

// `rally` is how many she has seen you catch in a row.
function proud(t, rally) {
	const { pose, mix } = posing()
	const much = clamp((rally - 1) / 2)
	const up = ease(t, 0, 0.13)
	mix({ squash: -0.03 - 0.15 * much, open: 3, pupil: 1, brow: 0.2, cheek: 0.3 }, up)
	pose.left = pose.right = (0.4 + 0.6 * much) * up
	pose.hop = 0.42 * much * bump(t / 0.36)
	// Nothing moves but her eyes.
	mix({ cheek: 0, open: 3.3, pupil: 0.6 }, ease(t, NOTICED, 0.08))
	const sat = ease(t, SIT, 0.3)
	mix(
		{
			squash: 0.1,
			open: 0.7,
			pupil: 0,
			brow: -0.02,
			spin: -0.34,
			x: -1,
			left: 0,
			right: 0.7 + 0.5 * much,
		},
		sat,
	)
	mix({ open: 2.1, pupil: 1, x: 1 }, ease(t, STRAY, 0.08))
	mix({ right: 0, squash: 0.13 }, ease(t, TUCK, 0.12))
	mix({ open: 0.5, pupil: 0, x: -1, squash: 0.08 }, ease(t, TUCK + 0.1, 0.12))
	mix(rest, ease(t, CALM, PRIDE - CALM))
	return pose
}

// The same heave whether or not there's a ball left to spit.
export const lob = (t) => bump((t + 0.02) / 0.4)
const EMPTY = 2.2
function empty(t) {
	const { pose, mix } = posing()
	mix({ lean: -0.25, squash: 0.2, open: 0.25, droop: 1 }, ease(t, 0, 0.22))
	mix(
		{ open: 3, pupil: 1, y: 1, left: 1, right: 1, lean: 0, squash: 0, droop: 0 },
		ease(t, 0.22, 0.16),
	)
	const heave = lob(t - 0.26)
	pose.lean += 0.35 * heave
	pose.squash -= 0.2 * heave
	// Follow the absent ball up, check under one handle, then spot it in the glove.
	mix({ lean: -0.24, open: 3.4 }, ease(t, 0.51, 0.2))
	mix({ spin: 0.75, lean: 0.32, x: 1, y: -1, left: 0 }, ease(t, 0.87, 0.25))
	mix(
		{ spin: -0.32, lean: 0.08, x: -1, y: -0.8, pupil: 0.65, right: 0, droop: 1.8 },
		ease(t, 1.32, 0.18),
	)
	mix(rest, ease(t, 1.8, EMPTY - 1.8))
	return pose
}

// The handles are loose, and hear of everything a moment later.
const RAISED = { lift: 0.3, droop: 0.5 }
function wear(figure, poseAt, age, weight) {
	const pose = poseAt(age)
	const hands = [0.05, 0.085].map((late, i) => {
		const was = poseAt(Math.max(0, age - late))
		const droop =
			was.droop +
			0.3 * (i ? 1 : -1) * (pose.spin - was.spin) +
			0.13 * pose.shiver * sin(age * 62 + i * 2)
		const raised = i ? was.right : was.left
		return {
			lift: weight * (0.03 * pose.shiver * Math.abs(sin(age * 31 + i)) + RAISED.lift * raised),
			droop: weight * (droop + RAISED.droop * raised),
		}
	})
	const worn = { hands }
	for (const key in rest) worn[key] = rest[key] + (pose[key] - rest[key]) * weight
	worn.toward = pose.toward
	figure.act(worn)
	const { squash } = worn
	figure.root.children[0].scale.set(1 + 0.7 * squash, 1 - squash, 1 + 0.7 * squash)
	return worn.hop
}

export function warmWelcome({ start }, { hopped, landed }) {
	const { figure } = start
	const missed = absence({ far: FAR, gone: GONE, near: GREET })
	let mood = null
	let age = 0
	let looked = -1
	let weight = 0
	let stopping = false
	let game = null // the last catch she has already been left over
	let cheered = null // and the last she has been proud of
	let long = 0 // the rally she is proud of

	function begin(next) {
		mood = next
		age = 0
		looked = -1
		weight = 1
		stopping = false
	}

	// `taken` is anything else she has to do, `seen` whether you have a clear view of all of her, `ready`
	// clears the last of the solo catch away, `caught` is when you last caught a lob of hers, and `rally`
	// how many you have caught in a row.
	function step(dt, { player, distance, level, taken, seen, ready, caught, rally, now }) {
		game ??= caught
		cheered ??= caught
		missed.step(dt, distance)
		if (taken && distance < GREET) missed.greeted()
		if (!mood && !taken) {
			if (missed.due && distance < GREET && level && seen() && ready()) {
				missed.greeted()
				begin('welcome')
			} else if (caught > game && now - caught < FRESH && distance > LEAVING && ready()) {
				game = caught
				begin('missing')
			} else if (caught > cheered && now - caught < MOMENT && level && seen() && ready()) {
				cheered = caught
				long = rally
				begin('proud')
			}
		}
		if (!mood) return
		const before = age
		age += dt
		if (mood === 'missing') {
			if (looked >= 0) looked += dt
			else if (age > 0.9 && seen()) looked = 0
			if (distance < BACK || (looked < 0 && distance > FORGOTTEN)) stopping = true
		} else if (mood === 'welcome' && !stopping) {
			if (before < BURST && age >= BURST) hopped(player)
			for (const at of LANDINGS) if (before < at && age >= at) landed(player)
		}
		if (taken || (mood === 'empty' && player.held === null)) stopping = true
		if (stopping) weight = Math.max(0, weight - dt / YIELD)
		const poseAt = {
			welcome: welcomed,
			empty,
			missing: (t) => missing(t, looked - (age - t)),
			proud: (t) => proud(t, long),
		}[mood]
		const over = {
			welcome: age >= END,
			missing: looked >= OVER,
			proud: age >= PRIDE,
			empty: age >= EMPTY,
		}[mood]
		if (weight === 0 || over) {
			mood = null
			weight = 0
			wear(figure, () => rest, 0, 0)
			return
		}
		figure.root.position.y += wear(figure, poseAt, age, ease(weight, 0, 1)) * start.scale
	}

	// How much of her is taken up with you: the rest of her habit makes room for it.
	function presence() {
		if (!mood) return 0
		const over = {
			empty: ease(age, 1.8, EMPTY - 1.8),
			welcome: ease(age, PEEK + 0.6, 0.5),
			missing: ease(looked, RISE, OVER - RISE),
			proud: ease(age, CALM, PRIDE - CALM),
		}[mood]
		return ease(age, 0, 0.15) * ease(weight, 0, 1) * (1 - over)
	}
	// Nothing else amuses her while this is going on, or about to.
	const busy = (distance) => mood !== null || (missed.due && distance < EXPECT)
	return {
		step,
		presence,
		busy,
		empty: () => begin('empty'),
		state: () => ({ mood, due: missed.due, age, looked }),
	}
}

// Studio's clips. In the second you look back a second and a half after you walked off.
const LOOK = 1.5
export const studioWelcome = {
	empty: {
		end: EMPTY,
		draw(figure, t, take) {
			if (take !== 'slump') return wear(figure, empty, t, 1)
			const slump = bump(t / 1.1)
			return wear(figure, () => ({ ...rest, squash: 0.12 * slump, lean: 0.18 * slump }), t, 1)
		},
	},
	welcome: {
		end: END + 0.3,
		markers: [{ t: BURST, kind: 'arrive' }, ...LANDINGS.map((t) => ({ t, kind: 'land' }))],
		draw: (figure, t) => wear(figure, welcomed, Math.min(t, END), 1),
	},
	missing: {
		end: LOOK + OVER + 0.3,
		markers: [{ t: LOOK, kind: 'look' }],
		draw: (figure, t) => wear(figure, (at) => missing(at, at - LOOK), t, 1),
	},
	proud: {
		end: PRIDE + 0.3,
		markers: [
			{ t: SIT, kind: 'land' },
			{ t: TUCK, kind: 'land' },
		],
		draw: (figure, t) => wear(figure, (at) => proud(at, 3), Math.min(t, PRIDE), 1),
	},
}
