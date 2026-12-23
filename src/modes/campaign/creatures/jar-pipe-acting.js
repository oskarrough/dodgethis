import { bump, clamp, easeOver as ease } from './motion.js'

// What two resting jars make of being joined underneath. Each act is given the seconds since it began and
// where everything lies, as bearings in the World: `home`, the way she faces alone, `you`, and `gap`, the
// doorway between the two of them. It answers with the pose she is making for (jar-pipe.js eases her there),
// so an act may be cut short anywhere.
const { exp, sin } = Math

export const BEATS = {
	through: 0.55, // seconds from the gulp until it drops out of the bottom of her
	jolt: 1.05, // until the other one feels it arrive
	burp: 1.85,
	fake: 1.15, // how much longer when it seems to have passed off
	braced: 1.55, // after the burp: she knows by now what goes up
	spared: 2.75, // and by now that it has missed her
	stare: 0.4, // from the bump on her head until she can look anybody in the eye
	turn: 1.3, // seconds of looking at each other, before they both look at you
	apart: 2, // before each finds something else to look at
	done: 3.9,
}
const B = BEATS

export const pose = (yaw) => ({
	yaw, // the bearing of her face
	lean: 0, // radians over the edge of her foot, towards `over`
	over: yaw,
	bow: 0, // the next eight are the face Tinaja has (jar-figure.js)
	brow: 0,
	bend: 0,
	open: 1,
	wink: 0,
	pupil: 0,
	x: 0,
	y: 0,
	droop: 0, // radians her handles sag, or fly up when it is negative
	squash: 0, // how much lower and wider she is
	swell: 0, // and how much bigger all over
	hop: 0, // metres
	rattle: 0, // the last blow, ringing down
})

const agog = { open: 2.7, pupil: 1, brow: 0.16 }
const ring = (age, speed = 44, fade = 8) => (age > 0 ? exp(-age * fade) * sin(age * speed) : 0)

// They look at each other round the doorpost. They look at you. Then neither has seen anything.
function silence(p, age, { you, gap, side }) {
	if (age < 0) return
	if (age < B.turn)
		Object.assign(p, agog, {
			yaw: gap,
			over: gap,
			lean: 0.17,
			bow: 0,
			bend: 0,
			x: 0,
			y: 0,
			wink: 0,
		})
	else if (age < B.apart)
		Object.assign(p, agog, { yaw: you, over: you, lean: -0.05, open: 2.3, bend: 0.2, x: 0, y: 0.3 })
	else {
		const away = you + side * 1.35
		const hum = age - B.apart - 0.4
		Object.assign(p, {
			yaw: away,
			over: away,
			lean: -0.05,
			brow: 0.1,
			bend: 0,
			open: 0.6,
			pupil: 0,
		})
		if (hum > 0) Object.assign(p, { over: away + Math.PI / 2, lean: 0.05 * sin(hum * 6) })
	}
}

// She swallows it, is pleased for a moment, and then it isn't there.
export function swallower(age, at) {
	const { home, you, gap, knowing, look } = at
	const p = pose(home)
	const gone = age - B.through
	p.squash = 0.26 * bump(age / 0.3) - 0.2 * bump((age - 0.2) / 0.26)
	if (knowing) {
		// She has given up being surprised, and only wants to see it happen to somebody else.
		if (age > 0.1) Object.assign(p, { yaw: you, open: 0.6, bend: -0.25 })
		if (gone > 0) Object.assign(p, agog, { yaw: gap, over: gap, lean: 0.14, open: 2, bend: 0 })
	} else {
		if (age > 0.1) Object.assign(p, agog, { yaw: you, open: 2.2 })
		if (gone > 0) Object.assign(p, agog, { bend: 0.3, swell: -0.09 * (1 - ease(gone, 0.5, 0.5)) })
		// Down at her own belly, then as far round underneath as a jar can see.
		if (gone > 0.22) Object.assign(p, { over: you, lean: 0.2, bow: 0.24, y: -1, open: 2.9 })
		if (gone > 0.78) Object.assign(p, { over: you + 0.9, lean: 0.27, x: 1 })
		if (gone > 1.25) Object.assign(p, agog, { yaw: gap, over: gap, lean: 0.1, bow: 0, x: 0, y: 0 })
	}
	p.squash += 0.24 * bump((gone - 0.1) / 0.3) - 0.16 * bump(gone / 0.18)
	p.hop = 0.16 * bump(gone / 0.22)
	p.rattle = ring(gone - 0.2)
	p.droop = 0.5 * bump((gone - 0.05) / 0.5)
	if (look !== null) silence(p, age - look, at)
	return p
}

// It arrives without a word of warning. `burp` is when it leaves her, `hit` when it comes down on her.
export function receiver(age, at) {
	const { home, you, knowing, fake, burp, hit, look } = at
	const p = pose(home)
	const felt = age - B.jolt
	const out = age - burp
	if (knowing && age > 0.25)
		Object.assign(p, { yaw: you, open: 0.25, bend: 0.4, brow: 0.05, squash: 0.08, droop: -0.4 })
	if (felt > 0) {
		Object.assign(p, agog, { yaw: you, over: you, x: Math.sign(sin(felt * 13)) })
		p.hop = 0.4 * bump(felt / 0.3)
		p.squash = 0.18 * bump((felt - 0.2) / 0.2)
		p.rattle = ring(felt)
		// Up she comes. When it only seems to pass, she is let down, relieved, and then it is all there at once.
		const passed = fake ? ease(felt, 0.62, 0.2) * (1 - ease(age, burp - 0.24, 0.2)) : 0
		const full = ease(felt, 0.16, 0.6) * (1 - passed)
		p.swell = 0.34 * full
		p.squash += 0.06 * full * sin(age * 38)
		p.open = 2.2 + 1.1 * full
		p.droop = -0.9 * full
		if (full > 0.5) p.x = 0
		if (passed > 0.5) Object.assign(p, { open: 0.45, pupil: 0, brow: 0.1, bend: 0.12, lean: -0.05 })
	}
	if (out > 0) {
		Object.assign(p, agog, { over: you, open: 3.4, brow: 0.22, bend: 0, x: 0, swell: 0 })
		p.squash = 0.22 * bump((out - 0.24) / 0.3) - 0.36 * bump(out / 0.3)
		p.hop = 0.45 * bump(out / 0.4)
		p.lean = -0.2 * bump(out / 0.5) - 0.13 * ease(out, 0.3, 0.3)
		p.y = ease(out, 0.1, 0.2)
		p.droop = -0.8 * (1 - ease(out, 0.2, 0.5))
		p.rattle = ring(out)
		const braced = { open: 0.22, pupil: 0, bend: 0.45, brow: 0.08, lean: 0.03, y: 0, squash: 0.1 }
		if (out > B.braced) Object.assign(p, braced, { droop: -0.5, bow: 0.16 })
		// Nothing? One eye, to see.
		if (hit === null && out > B.spared - 0.35)
			Object.assign(p, { open: 2.4, pupil: 1, wink: 1, y: 1 })
	}
	if (hit !== null) {
		const age1 = age - hit
		p.squash = 0.4 * bump(age1 / 0.26) - 0.14 * bump((age1 - 0.22) / 0.24)
		p.rattle = 1.3 * ring(age1)
		p.droop = 0.8 * bump(age1 / 0.5)
		p.bow = 0.2 * bump(age1 / 0.4)
		if (age1 > 0.16) Object.assign(p, agog, { open: 3.2, y: 0 })
	}
	if (look !== null) silence(p, age - look, at)
	return p
}

// You called it out of her.
export function robbed(age, { you, home }) {
	const p = pose(you)
	Object.assign(p, agog, { open: 3 })
	p.squash = 0.2 * bump((age - 0.2) / 0.25) - 0.26 * bump(age / 0.24)
	p.hop = 0.14 * bump(age / 0.26)
	p.rattle = ring(age)
	if (age > 0.6) Object.assign(p, { open: 0.7, pupil: 0, brow: 0, bend: -0.3 })
	return age > 1.5 ? pose(home) : p
}
robbed.time = 1.6

// The other had filled herself for nothing. Up it goes all the same, and she looks for it.
export function empty(age, { you, home }) {
	const p = pose(you)
	Object.assign(p, agog, { open: 2.8 })
	p.squash = 0.14 * bump((age - 0.2) / 0.3) - 0.2 * bump(age / 0.26)
	p.rattle = 0.6 * ring(age)
	if (age > 0.25) Object.assign(p, { y: 1, over: you, lean: -0.1 })
	if (age > 1.1) Object.assign(p, { open: 0.6, pupil: 0, y: 0, lean: 0, brow: 0.08, bend: 0.1 })
	return age > 1.8 ? pose(home) : p
}
empty.time = 1.9

// A jar with nothing under her but the floor. She rocks, and minds, and lets it go. `push` is the way it drove.
export function struck(age, { you, home, push }) {
	const p = pose(age < 0.16 ? home : you)
	p.over = push
	p.lean = 0.2 * exp(-age * 5) * sin(clamp(age * 13, 0, 40))
	p.squash = 0.12 * bump(age / 0.2)
	p.rattle = ring(age)
	p.droop = 0.4 * bump(age / 0.4)
	if (age > 0.08) Object.assign(p, agog, { open: 2.2 })
	if (age > 0.55) Object.assign(p, { open: 1.5, brow: 0, bend: -0.32 })
	return age > 1.4 ? pose(home) : p
}
struck.time = 1.5
