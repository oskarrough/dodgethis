import { bump, clamp, ease, easeOver, wrap } from './motion.js'

// A resting Puffer holds his breath at you. He believes that being big makes him fearsome, and he can't
// keep it up. Look away in time and he lets it out, much relieved. Outlast him and he goes off like an
// untied balloon, lands small and dizzy, hops home, and looks as if nothing had happened.
//
// Nothing here is a body: he has no collider, so he can neither stop you nor push you. It is you who
// push him, since anyone so full of air bobs away from whatever comes close.
//
// In `breath.step(dt, you, yard)`, `you` is { x, z, yaw, watching }: metres from his place, the way the walk has
// him facing, and `watching` a function from `keen` (he is already busy with you) to whether you look at him.
// `yard.clear(x, y, z, r)` says whether a ball of radius `r` fits there, and `yard.floor(x, z)` whether there is
// deck to land on, both from his place and his floor.

const { PI, abs, atan2, ceil, cos, exp, hypot, max, min, sin } = Math
const mix = (a, b, k) => a + (b - a) * k

// In seconds, or metres.
export const B = {
	glimpse: 0.2, // how long you must look at him first
	notice: 0.35,
	gulp: 0.45,
	patience: [3.5, 4.4], // from full to more than he can hold
	doubt: 0.12, // a look aside shorter than this is no look aside
	pff: 0.65,
	pant: 4, // then this long getting over it, before he forgets you
	snatch: 0.2,
	brink: 0.35,
	flight: [2.3, 2.9],
	bump: 0.35,
	dizzy: 0.95,
	hop: 0.24, // each hop, of about half a metre
	innocent: 0.9,
	again: 0.9, // and then ready for another
	recall: 0.38,
	reach: 1.9, // never further from his place than this
	room: 0.5, // air left between his skin and your eye
}

const REST = { puff: 0, center: 0.72, radius: 0.55 }
export const SPENT = 0.34 // his radius with all of his air gone, and then some
const QUIRKS = ['squeak', 'cheeks', 'cross']
const ALIBIS = ['whistle', 'ceiling', 'preen']

function rng(seed) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = Math.imul(a ^ (a >>> 15), a | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

// The way he goes: loops that shrink as the air runs out, on a wandering line that ends on the deck. It is
// laid out as you see it, `a` across, `h` up from his floor and `b` away from you, so that every loop
// shows as a loop. `size` draws the whole of it in.
function lay(random, size, you, rise) {
	const between = (lo, hi) => lo + (hi - lo) * random()
	const side = random() < 0.5 ? -1 : 1
	const turns = random() < 0.4 ? 3 : 2
	// With you at arm's length he keeps low and goes off behind himself, where you can still see him.
	const near = clamp((2.8 - hypot(you.x, you.z)) / 1.5)
	const lands = between(0.7, 1) * B.reach * size
	const bearing = side * between(0.35 + 0.2 * near, 0.8) * PI // 0 is towards you
	const f = {
		side,
		turns,
		time: mix(...B.flight, random()),
		loop: between(0.55, 0.85) * size * (1 - 0.4 * near),
		sway: between(0.35, 0.85) * size * (random() < 0.5 ? -1 : 1),
		weave: between(1, 2),
		up: between(0.2, 0.75) - 1.15 * near,
		away: (between(0, 0.7) + 0.7 * near) * size,
		surge: between(0.03, 0.075), // he goes in spurts
		spin: side * (turns + (random() < 0.35 ? 1 : 0)),
		a: lands * sin(bearing),
		b: -lands * cos(bearing),
		yaw: atan2(you.x, you.z),
	}
	f.at = (u) => {
		const w = clamp(u + f.surge * sin(4 * PI * u))
		const loop = f.loop * (1 - 0.5 * w) * easeOver(w, 0, 0.16) * (1 - easeOver(w, 0.72, 0.28))
		const turn = side * 2 * PI * turns * w
		const down = easeOver(w, 0.5, 0.5)
		const a = f.a * down + f.sway * sin(PI * f.weave * w) * (1 - down) + loop * sin(turn)
		const b = f.b * down + f.away * sin(PI * w)
		return {
			x: a * cos(f.yaw) - b * sin(f.yaw),
			z: -a * sin(f.yaw) - b * cos(f.yaw),
			y:
				mix(mix(centreOf(1, rise), 1.9 + f.up, easeOver(w, 0, 0.4)), SPENT, down * down) +
				loop * (1 - cos(turn)) * 0.6,
			radius: mix(0.94, SPENT, w ** 0.8),
		}
	}
	return f
}

export function pufferBreath(seed = 1) {
	const random = rng(seed)
	let mode, t, clock, strain, air, patience, looked, unlooked, cool, tries, panted
	let quirk, alibi, flight, from, called
	const at = { x: 0, z: 0 } // where he is, from his place
	const shoved = { x: 0, z: 0 } // and how far you have made him bob aside
	const cues = []
	let yaw = null // the way he faces, or null to leave it to the walk
	let pose // where he is and how big, by the rules: your ball meets this one
	let drawn // and what you see of him, who never changes his shape between two frames
	let shown // the mode he was last drawn in
	let beat // seconds of paddling, faster or slower as he goes
	let carried // what is left of the last mode's shape
	let rise = RISE.high

	const go = (next) => {
		mode = next
		t = 0
	}
	const other = (list, last) => {
		const rest = list.filter((x) => x !== last)
		return rest[Math.floor(random() * rest.length)]
	}
	const cue = (kind, k = 0) => cues.push({ kind, k })

	function reset() {
		go('rest')
		beat = clock = strain = air = looked = unlooked = cool = tries = panted = 0
		patience = B.patience[0]
		quirk = alibi = flight = from = yaw = null
		shown = drawn = null
		carried = {}
		called = false
		at.x = at.z = shoved.x = shoved.z = 0
		cues.length = 0
		pose = {
			...REST,
			x: 0,
			y: 0,
			z: 0,
			yaw,
			pitch: 0,
			roll: 0,
			wide: 1,
			tall: 1,
			face: {},
			beat: 0,
		}
	}

	// Turn towards an angle, quickly but not at once.
	const face = (to, dt, pace = 9) => {
		yaw = wrap(yaw + wrap(to - yaw) * (1 - exp(-pace * dt)))
	}

	function take(you, yard) {
		for (let i = 0; i < 36; i++) {
			const f = lay(random, 1 - i * 0.02, you, rise)
			const end = f.at(1)
			if (!yard.floor(end.x, end.z)) continue
			let fits = true
			for (let k = 1; k <= 40 && fits; k++) {
				const p = f.at(k / 40)
				// Not past the top of what you can see, not into the stone, and not in your face.
				const off = hypot(p.x - you.x, p.z - you.z)
				fits =
					hypot(p.x, p.z) <= B.reach + 0.05 &&
					p.y <= max(2.35, 1.05 + 0.72 * off) &&
					p.y >= p.radius - 0.01 &&
					off > min(1.2, 0.8 * hypot(you.x, you.z)) &&
					yard.clear(p.x, p.y, p.z, p.radius + 0.06)
			}
			for (let k = 0; k < 5 && fits; k++)
				fits = yard.clear((end.x * k) / 5, 0.62, (end.z * k) / 5, 0.5)
			if (fits) return f
		}
		// Hemmed in, he goes round and round on the spot.
		const f = lay(random, 0, you, rise)
		return f
	}

	function breathe(dt, you, yard) {
		const watched = you.watching(mode !== 'rest')
		looked = watched ? looked + dt : 0
		unlooked = watched ? 0 : unlooked + dt
		const away = unlooked > B.doubt
		const toYou = atan2(you.x, you.z)
		cool = max(0, cool - dt)
		if (mode === 'rest') {
			strain = 0
			if (!called && cool === 0 && looked > B.glimpse) {
				yaw ??= you.yaw
				cue('notice')
				go('notice')
			}
		} else if (mode === 'notice') {
			face(toYou, dt, 14)
			if (t > B.notice) {
				tries++
				quirk = other(QUIRKS, quirk)
				patience = mix(...B.patience, random())
				cue('gulp')
				go('gulp')
			}
		} else if (mode === 'gulp' || mode === 'snatch') {
			face(toYou, dt)
			const time = B[mode]
			air = max(air, ease(t / time) * 0.86)
			if (t > time) go('hold')
		} else if (mode === 'hold') {
			face(toYou, dt)
			const was = strain
			strain = min(1, strain + dt / patience)
			air = 0.86 + 0.14 * strain
			// A squeak of air gets out, more and more often, and he sucks it back.
			for (const leak of LEAKS) if (was < leak && strain >= leak) cue('squeak', strain)
			if (away) {
				cue('pff', strain)
				go('pff')
			} else if (strain >= 1) go('brink')
		} else if (mode === 'pff') {
			air = mix(0.86 + 0.14 * strain, 0, ease(t / B.pff))
			if (t > B.pff) {
				panted = 0
				go('pant')
			} else if (t > 0.25 && !away) snatch()
		} else if (mode === 'pant') {
			face(toYou, dt, 4)
			air = 0
			panted += dt
			strain = max(0, strain - 0.22 * dt)
			if (looked > 0.05) snatch()
			else if (panted > B.pant) home(0)
		} else if (mode === 'brink') {
			air = 1
			if (t > (from ?? B.brink)) {
				from = null
				flight = take(you, yard)
				cue('off', flight.time)
				go('fly')
			}
		} else if (mode === 'fly') {
			const u = clamp(t / flight.time)
			const p = flight.at(u)
			at.x = p.x
			at.z = p.z
			air = 1 - u
			if (floorOf(t - dt) !== floorOf(t)) cue('flap', u)
			if (u === 1) {
				cue('bump')
				go('bump')
			}
		} else if (mode === 'bump') {
			if (t > B.bump) {
				yaw = wrap(flight.yaw)
				cue('dizzy')
				go('dizzy')
			}
		} else if (mode === 'dizzy') {
			if (t > B.dizzy) {
				from = { x: at.x, z: at.z, hops: max(1, ceil(hypot(at.x, at.z) / 0.5)) }
				go('hop')
			}
		} else if (mode === 'hop') {
			const n = t / B.hop
			const u = clamp(n / from.hops)
			const near = u > 1 - 1 / from.hops
			face(near ? toYou : atan2(-from.x, -from.z), dt, 11)
			if (Math.floor(n) !== Math.floor((t - dt) / B.hop) && n < from.hops) cue('hop')
			at.x = from.x * (1 - u)
			at.z = from.z * (1 - u)
			if (u === 1) {
				from = null
				alibi = other(ALIBIS, alibi)
				cue(alibi)
				go('innocent')
			}
		} else if (mode === 'innocent') {
			face(toYou, dt)
			if (t > B.innocent) home(B.again)
		} else if (mode === 'recall') {
			const k = 1 - ease(t / B.recall)
			at.x = from.x * k
			at.z = from.z * k
			air = from.air * k
			face(toYou, dt, 14)
			if (t > B.recall) {
				from = null
				home(B.again)
			}
		}
	}
	const floorOf = (s) => Math.floor(s / 0.085)

	function snatch() {
		cue('snatch')
		go('snatch')
	}
	function home(wait) {
		strain = air = 0
		at.x = at.z = 0
		cool = wait
		looked = 0
		yaw = null
		go('rest')
	}

	// You are too close for all that air. He bobs off you, and drifts back when you have gone.
	function shove(dt, you, yard) {
		const { radius } = pose
		const dx = at.x - you.x,
			dz = at.z - you.z
		const d = hypot(dx, dz)
		const over = mode === 'rest' ? 0 : radius + B.room - d
		let x = 0,
			z = 0
		if (over > 0) {
			const nx = d > 0.05 ? dx / d : -sin(yaw ?? 0)
			const nz = d > 0.05 ? dz / d : -cos(yaw ?? 0)
			// As far as the stone allows, or else round it.
			for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
				const c = cos(turn) * over,
					s = sin(turn) * over
				x = nx * c + nz * s
				z = nz * c - nx * s
				if (yard.clear(at.x + x, pose.center, at.z + z, radius)) break
				x = z = 0
			}
		}
		const k = 1 - exp(-10 * dt)
		shoved.x += (x - shoved.x) * k
		shoved.z += (z - shoved.z) * k
	}

	function draw(dt = 0) {
		const p = figureOf(mode, t, { clock, strain, air, quirk, alibi, flight, from, tries, rise })
		p.x = at.x + shoved.x
		p.z = at.z + shoved.z
		p.yaw = yaw === null ? null : yaw + (p.turn ?? 0)
		if (mode === 'fly' || mode === 'bump') p.yaw = flight.yaw + (p.turn ?? 0)
		pose = p
		drawn = settle(p, dt)
	}

	// A new mode begins from the shape the last one left, and lets go of the difference in a few frames.
	function settle(p, dt) {
		beat += dt * (PACE[mode] ?? 1)
		const next = { ...p, beat, face: { brace: 0, big: 0, ...p.face } }
		if (mode === 'bump') {
			// The floor takes a moment to flatten him. The rules have him flat as he touches it.
			const late = t - SQUASH
			const flat = late < 0 ? ease(t / SQUASH) : exp(-late * 11) * cos(late * 26)
			next.tall = 0.88 - 0.42 * flat
			next.wide = 1.04 + 0.3 * flat
			next.center += SPENT * (next.tall - p.tall)
		}
		const was = drawn
		if (was && shown !== mode) {
			for (const key of SHAPE) carried[key] = was[key] - next[key]
			for (const key of TURNS) carried[key] = wrap((was[key] ?? 0) - (next[key] ?? 0))
			if (was.yaw === null || next.yaw === null) carried.yaw = 0
			for (const key of FACE) carried[key] = was.face[key] - next.face[key]
			carried.cheeks = was.face.cheeks.map((full, i) => full - next.face.cheeks[i])
		}
		shown = mode
		if (!carried.cheeks) return next
		const k = exp(-22 * dt)
		for (const key of [...SHAPE, ...TURNS, ...FACE]) carried[key] *= k
		carried.cheeks = carried.cheeks.map((left) => left * k)
		for (const key of SHAPE) next[key] += carried[key]
		for (const key of TURNS) if (next[key] !== null) next[key] += carried[key]
		for (const key of FACE) next.face[key] += carried[key]
		next.face.cheeks = next.face.cheeks.map((full, i) => full + carried.cheeks[i])
		return next
	}

	reset()
	draw()
	return {
		cues,
		reset() {
			reset()
			draw()
		},
		step(dt, you, yard) {
			t += dt
			clock += dt
			breathe(dt, you, yard)
			shove(dt, you, yard)
			draw(dt)
		},
		// Accept a Challenge and he is back in his place before the nod.
		recall(you) {
			if (called) return
			called = true
			if (mode === 'rest') return
			from = {
				x: at.x,
				z: at.z,
				air: max(0, air),
				y: pose.center - centreOf(air, rise),
				radius: pose.radius,
				roll: wrap(pose.roll),
			}
			yaw = pose.yaw ?? you.yaw
			go('recall')
		},
		// Whether he swells close to the floor. He changes his ways only between one breath and the next.
		keepLow(low) {
			if (mode === 'rest') rise = low ? RISE.low : RISE.high
		},
		dismiss() {
			if (called) cool = max(cool, B.again)
			called = false
		},
		// Your ball has bounced off him.
		bop(you) {
			cue('boing', air)
			if (called) return // he has a fight to go to
			if (mode === 'gulp' || mode === 'snatch' || mode === 'hold') {
				from = 0.1
				strain = 1
				go('brink')
			} else if (mode === 'rest' || mode === 'pff' || mode === 'pant') {
				cool = 0
				looked = B.glimpse
				yaw ??= you.yaw
				go('notice')
			}
		},
		// Away from his place, on the wing or on foot.
		get out() {
			return ['fly', 'bump', 'dizzy', 'hop'].includes(mode)
		},
		get mode() {
			return mode
		},
		get pose() {
			return pose
		},
		get drawn() {
			return drawn
		},
		get tries() {
			return tries
		},
		get flight() {
			return flight
		},
	}
}

// How fast he paddles, where it isn't by the clock.
const PACE = { fly: 1.4, dizzy: 0.3, hop: 0.8 }
const SQUASH = 0.06 // seconds from touching the floor to lying flat on it
// What of his shape is carried over from one mode to the next.
const SHAPE = ['center', 'radius', 'y', 'wide', 'tall']
const TURNS = ['pitch', 'roll', 'yaw']
const FACE = ['brace', 'big']

// The moments, by strain, when a squeak gets out.
const LEAKS = [0.34, 0.56, 0.72, 0.84, 0.94]
const leaking = (strain, patience = 4) =>
	max(...LEAKS.map((at) => bump(((strain - at) * patience) / 0.2)))

// How far the middle of him goes up as he fills. Kept low, his belly is a hand's breadth or so off the floor.
const RISE = { high: 1.18, low: 0.48 }
const centreOf = (air, rise) => 0.72 + rise * air
const radiusOf = (air) => 0.55 + 0.39 * air

// What you see of him at a moment. `face` goes to the figure: `press` lips held tight, `open` and `hole` a
// mouth and its size in metres, `purse` the lips pushed out, `smug` a smile, `wide` the eyes flung open and
// `big` grown out of his head, `shut` closed, `daze` crossed by a knock, `lookX` and `lookY` where the
// pupils are, `cross` how far they meet, `cheeks` left and right, `brace` the fins held out stiff.
function figureOf(mode, t, { clock, strain, air, quirk, alibi, flight, from, tries, rise }) {
	const face = { cheeks: [0, 0], lookX: 0, lookY: 0 }
	const p = {
		puff: air,
		center: centreOf(air, rise),
		radius: radiusOf(air),
		y: 0,
		pitch: 0,
		roll: 0,
		turn: 0,
		wide: 1,
		tall: 1,
		beat: clock,
		face,
	}
	if (mode === 'notice') {
		const k = t / B.notice
		// A start, and then he draws himself up.
		p.y = 0.16 * bump(k / 0.6)
		p.tall = 1 + 0.1 * bump(k / 0.6) - 0.1 * easeOver(k, 0.6, 0.4)
		p.wide = 1 / Math.sqrt(p.tall)
		face.wide = 0.8 * (1 - easeOver(k, 0.65, 0.3))
		face.press = easeOver(k, 0.6, 0.3)
	} else if (mode === 'gulp' || mode === 'snatch') {
		const k = t / B[mode]
		const big = mode === 'gulp' ? 1 : 0.5
		// Mouth open, head back, and in it goes. It overshoots, and wobbles like a full bag.
		face.open = 1 - easeOver(k, 0.7, 0.25)
		face.hole = 0.05 + 0.11 * big * bump(k / 0.95)
		face.purse = 0.8 * bump(k)
		face.wide = 0.5 * bump(k / 0.8)
		p.pitch = -0.3 * big * bump(k)
		p.tall = 1 + 0.14 * bump(k)
		p.wide = 1 - 0.06 * bump(k)
	} else if (mode === 'hold') {
		const proud = 1 - easeOver(strain, 0.12, 0.25)
		const hard = easeOver(strain, 0.25, 0.4)
		const awful = easeOver(strain, 0.62, 0.36)
		const leak = leaking(strain)
		const wobble = 0.09 * exp(-t * 5) * sin(t * 24)
		// The shaking comes on in fits, closer and closer together, until there is no gap between them.
		const fit = max(awful, clamp(sin(strain * strain * 30) * 1.6) * hard)
		const shake = 0.35 * hard + 0.65 * fit
		p.wide = 1 + wobble + 0.014 * shake * sin(clock * 71)
		p.tall = 1 - wobble + 0.02 * shake * sin(clock * 64 + 1)
		p.roll = 0.05 * shake * sin(clock * 53) + 0.05 * proud * sin(clock * 1.7)
		p.turn = 0.035 * shake * sin(clock * 47 + 2)
		p.pitch = -0.1 * proud + 0.1 * hard * (1 - awful) - 0.14 * awful
		p.y = 0.03 * sin(clock * 2.4) * (1 - hard) + 0.1 * awful + 0.012 * shake * sin(clock * 83)
		// The leak: he dips, and heaves himself full again.
		p.radius *= 1 - 0.07 * leak
		p.y -= 0.09 * leak
		face.press = 0.35 + 0.65 * hard
		face.smug = 0.75 * proud
		face.shake = shake
		face.open = leak
		face.hole = 0.02
		face.purse = 0.55 * leak
		face.wide = 0.95 * awful
		face.big = 0.45 * awful + 0.12 * hard
		face.brace = hard
		const puffed = 0.55 * hard + 0.45 * awful
		// Every go has a trick of its own.
		const swap = quirk === 'cheeks' ? 0.5 + 0.5 * sin(strain * 34) : 0.5
		const uneven = quirk === 'cheeks' ? hard * (1 - 0.6 * awful) : 0
		face.cheeks = [puffed * mix(1, 2 * swap, uneven), puffed * mix(1, 2 - 2 * swap, uneven)]
		face.cross = quirk === 'cross' ? easeOver(strain, 0.42, 0.25) : 0
		// He looks at the thing he is worried about, which is you, and now and then for a way out.
		const dart = quirk === 'squeak' ? bump(((strain * 5) % 1) / 0.35) * hard : 0
		face.lookX = 0.3 * dart * (Math.floor(strain * 5) % 2 ? 1 : -1)
	} else if (mode === 'pff') {
		const k = clamp(t / B.pff)
		face.open = 1 - easeOver(k, 0.75, 0.25)
		face.hole = 0.045 - 0.02 * k
		face.purse = 1 - ease(k)
		face.shut = easeOver(k, 0, 0.15)
		p.tall = 1 - 0.16 * bump(k) + 0.012 * sin(clock * 90) * (1 - k)
		p.wide = 1 + 0.08 * bump(k)
		p.pitch = 0.16 * bump(k)
		p.y = -0.05 * bump(k)
		face.cheeks = [0.6 * strain * (1 - k), 0.6 * strain * (1 - k)]
	} else if (mode === 'pant') {
		// Small breaths, one eye on you.
		const puffing = exp(-t * 0.6)
		const breath = sin(t * 9)
		p.radius *= 1 + 0.05 * breath * puffing
		p.tall = 1 - 0.05 * puffing + 0.03 * breath * puffing
		p.y = -0.04 * puffing
		face.open = puffing * clamp(0.6 - breath)
		face.hole = 0.028
		face.shut = 0.5 * puffing
	} else if (mode === 'brink') {
		// Not a tremble. Only his eyes.
		const k = clamp(t / 0.3)
		p.radius *= 1.03
		p.y = 0.1
		p.pitch = -0.14
		face.press = 1
		face.wide = 1
		face.big = 0.45 + 0.3 * k
		face.brace = 1
		face.cheeks = [1, 1]
		face.lookY = 0
		p.tall = 1 - 0.05 * easeOver(k, 0.6, 0.4)
	} else if (mode === 'fly') {
		const u = clamp(t / flight.time)
		const now = flight.at(u)
		const next = flight.at(min(1, u + 0.02))
		const across =
			((next.x - now.x) * cos(flight.yaw) - (next.z - now.z) * sin(flight.yaw)) /
			(0.02 * flight.time)
		p.radius = now.radius
		p.center = now.y
		p.y = 0.1 * (1 - easeOver(u, 0, 0.1))
		p.pitch = -0.14 * (1 - easeOver(u, 0, 0.12))
		p.puff = 1 - u
		// The air comes out at the front, so his face trails behind him, still turned to you.
		p.turn = ((-0.95 * across) / (6 + abs(across))) * easeOver(u, 0, 0.12)
		p.roll = -2 * PI * flight.spin * easeOver(u, 0.02, 0.93)
		p.wide = 1 + 0.07 * sin(t * 61) * (1 - u)
		p.tall = 1 - 0.07 * sin(t * 61) * (1 - u) - 0.12 * u
		p.beat = clock * PACE.fly
		face.wide = 1
		face.big = 0.5 * (1 - u)
		face.open = 1
		face.hole = mix(0.1, 0.05, u) + 0.016 * sin(t * 73)
		face.purse = 0.9
		face.cheeks = [0.5 * (1 - u), 0.5 * (1 - u)]
	} else if (mode === 'bump') {
		const flat = exp(-t * 11) * cos(t * 26)
		p.radius = SPENT
		p.puff = 0
		p.tall = 0.88 - 0.42 * flat
		p.wide = 1.04 + 0.3 * flat
		p.center = SPENT * p.tall + 0.18 * bump((t - 0.09) / 0.2)
		face.shut = 1 - easeOver(t, 0.2, 0.1)
		face.daze = 1
		face.brace = 1 - easeOver(t, 0.15, 0.2)
	} else if (mode === 'dizzy') {
		const k = clamp(t / B.dizzy)
		const over = 1 - easeOver(k, 0.72, 0.18)
		p.radius = SPENT
		p.puff = 0
		p.tall = 0.88 + 0.12 * k
		p.center = SPENT * p.tall
		p.roll = 0.32 * over * sin(t * 7)
		p.pitch = 0.16 * over * cos(t * 7)
		p.beat = clock * PACE.dizzy
		face.daze = over
		face.lookX = 0.24 * over * cos(t * 13)
		face.lookY = 0.2 * over * sin(t * 13)
		face.open = over
		face.hole = 0.022
		// A shake of the head, and he remembers that you are there.
		p.turn = 0.5 * bump((k - 0.7) / 0.24) * sin(t * 42)
		face.wide = 0.7 * easeOver(k, 0.93, 0.07)
	} else if (mode === 'hop') {
		const n = t / B.hop
		const u = clamp(n / from.hops)
		const up = bump(n % 1)
		const grown = mix(SPENT, REST.radius, ease(u))
		p.radius = grown
		p.puff = 0
		p.center = mix(SPENT, REST.center, ease(u)) + 0.24 * up
		p.tall = 0.88 + 0.2 * up
		p.wide = 1.06 - 0.1 * up
		p.roll = 0.14 * (Math.floor(n) % 2 ? 1 : -1) * up
		p.beat = clock * PACE.hop
		face.press = 0.7
		// One sidelong look on the way, to see whether you saw.
		face.lookX = 0.26
	} else if (mode === 'innocent') {
		const k = clamp(t / B.innocent)
		const busy = easeOver(k, 0, 0.12) * (1 - easeOver(k, 0.74, 0.1))
		const side = tries % 2 ? 1 : -1
		if (alibi === 'whistle') {
			face.open = busy
			face.hole = 0.02 + 0.006 * sin(t * 24)
			face.purse = 0.75 * busy
			face.lookX = 0.32 * side * busy
			face.lookY = 0.1 * busy
			p.roll = 0.07 * busy * sin(t * 12)
		} else if (alibi === 'ceiling') {
			face.lookY = 0.3 * busy
			p.pitch = -0.36 * busy
			p.turn = 0.35 * side * busy
		} else {
			// A great shake, as though he always fluffed himself up at about this time.
			face.shut = busy
			p.turn = 0.4 * busy * sin(t * 34)
			p.wide = 1 + 0.06 * busy
			face.smug = busy
		}
		// Then straight at you. Well?
		face.press = max(face.press ?? 0, 0.8 * easeOver(k, 0.84, 0.1))
	} else if (mode === 'recall') {
		const k = 1 - ease(t / B.recall)
		p.radius = mix(REST.radius, from.radius, k)
		p.center = centreOf(air, rise) + from.y * k + 0.3 * bump(t / B.recall)
		p.roll = from.roll * k
		face.wide = 0.8 * k
		face.press = 1 - k
	}
	return p
}
