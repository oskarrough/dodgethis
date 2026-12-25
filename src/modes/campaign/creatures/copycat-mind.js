import { standing } from './copycat-figure.js'
import { hopefulPose, impressions, slyPose, slyTime } from './copycat-impressions.js'
import * as P from './copycat-poses.js'
import { bump, clamp, ease, wrap } from './motion.js'
import T from '../tune.js'

// What the Copycat does on the low wall along the flat bridge west of Level 3. It does what you do along
// the bridge, `late` seconds after you, and looks at you instead of at its feet. So it walks into the
// first gap, and whoever wants it across must jump early on its behalf. Under the low arch it can only
// slide: run it up, and stop dead a moment before it gets there. Go on without it and it makes a fuss,
// once, and then climbs along the outside of the bridge to wait at whichever end you come from next.
// Once you have had it across, it catches your ball and throws it back.
//
// Nothing here touches the player or the World. It steps by `dt`, so a pause holds it still.

const { sin, cos, abs, atan2, hypot, min, max, sign, exp, floor, PI } = Math

export const bridge = {
	x: -34.75, // its east end, at Level 3's west door
	length: 16.05,
	z: 76.5,
	y: 0.9,
}
const L = bridge.length

// The wall along the north side of the road, and the same from either end. Metres from the bridge's east end.
export const ledge = {
	z: 75.3,
	y: bridge.y + 0.6,
	wide: 0.8,
	ends: [1.1, L - 1.1],
	gaps: [
		[4.3, 5.4],
		[L - 5.4, L - 4.3],
	],
	arch: [L / 2 - 0.35, L / 2 + 0.35],
	opening: 0.56, // of the arch, above the ledge
	line: 1.65, // the finish, this far in from the far end
}

export const C = {
	late: 0.3, // seconds behind you, in everything
	start: 3, // metres in from your end, where it waits
	reach: [0.3, 8.8], // metres ahead of you at which it copies you
	mouth: 0.4, // metres on to the bridge, clear of the doorway, at which it starts to
	leash: 2.8, // and metres back off it that you may go for a run-up
	hop: 0.6, // seconds in the air
	hopHeight: 0.5,
	splat: 0.42,
	slides: 3.6, // m/s it must be doing when you stop
	runUp: 0.7, // metres it must have come to be going that fast
	friction: 3.9, // m/s² on its belly
	homeward: 3, // m/s
	half: 0.28, // of its own width
	still: 0.7, // m/s
	watched: 0.8, // radians off the middle of your view
	attend: 1.5, // seconds you must stand there looking at it before it performs
	encore: 2.6, // and from the end of one impression to the next
	breather: 6, // and once it has been through them all
	passed: 2.2, // metres past it at which it finds you have gone on without it
	lose: 26, // metres: past this you are gone, and it will fuss again
	aside: 1, // metres: nearer than this on its own wall, and it hangs outside the rail until you go
	fuss: 2.1, // seconds
	keep: 0.7, // seconds it holds your ball
	step: 0.36, // metres and seconds to a tiptoe step
	stepTime: 0.23,
}

const mixPose = (from, to, k) => {
	const out = {}
	for (const key in to) {
		const a = from[key],
			b = to[key]
		out[key] = Array.isArray(b)
			? b.map((n, i) =>
					Array.isArray(n) ? n.map((m, j) => a[i][j] + (m - a[i][j]) * k) : a[i] + (n - a[i]) * k,
				)
			: a + (b - a) * k
	}
	return out
}

// `repertoire()` is whom it can do, the latest win first (copycat-impressions.js).
// While `minded()` it leaves anyone who is not on its bridge to somebody else.
// `friend()` says whether you have had it across.
export function copycatMind(repertoire = () => [], minded = () => false, friend = () => false) {
	// u runs from Level 3's door to the west landing. `dir` is +1 when it has that way to go.
	let u, z, y, v, yaw, dir
	let mode, age, pose, stride, steps, clock
	let last, wasGrounded, stillFor, watchedFor, past, tried, fussed, back, from, over, glad, ran, met
	let act, known, done, held, patience, wobble, bopped
	const cues = []
	const cue = (kind) => cues.push(kind)

	function enter(next) {
		mode = next
		age = 0
	}
	const along = (n) => (dir > 0 ? n : L - n)
	const heading = () => (-dir * PI) / 2

	function place(way) {
		dir = way
		u = along(C.start)
		z = ledge.z
		y = ledge.y
		v = 0
		yaw = heading()
		tried = met = false
		ran = u
	}
	function reset() {
		place(1)
		stride = steps = clock = 0
		pose = standing
		last = held = act = bopped = null
		wasGrounded = true
		stillFor = watchedFor = done = from = over = back = ran = 0
		glad = Infinity
		known = ''
		past = []
		fussed = false
		patience = C.attend
		wobble = 1
		cues.length = 0
		enter('drive')
	}

	function eyed(p) {
		const dx = bridge.x - u - p.x,
			dy = y + 0.45 - p.y - T.eye,
			dz = z - p.z
		const pitch = p.pitch ?? 0
		const ahead = cos(pitch) * (-sin(p.yaw) * dx - cos(p.yaw) * dz) + sin(pitch) * dy
		return ahead > cos(C.watched) * hypot(dx, dy, dz)
	}
	function nextAct() {
		const acts = repertoire()
		if (acts.join() !== known) {
			known = acts.join()
			done = 0
		}
		return acts.length ? acts[done % acts.length] : null
	}

	// `unseen()` says whether the whole ledge is out of your sight. While `busy` you are accepting a Challenge.
	function step(dt, p, unseen = () => false, busy = false) {
		if (!(dt > 0)) return
		const footfalls = floor(stride)
		dt = min(dt, 1 / 30) // as the walk itself does
		age += dt
		clock += dt
		const pu = bridge.x - p.x
		const jumpCut = !last || hypot(p.x - last.x, p.z - last.z) > 2
		if (!last && pu > L / 2) place(-1) // on a return visit you may wake on the west landing
		if (jumpCut) {
			past = []
			from = 0
		}
		const pv = jumpCut ? 0 : clamp((last.x - p.x) / dt, -T.speed, T.speed)
		const speed = jumpCut ? 0 : hypot(pv, (p.z - last.z) / dt)
		last = { x: p.x, z: p.z }
		stillFor = p.grounded && speed < C.still ? stillFor + dt : 0
		const jumped = wasGrounded && !p.grounded && p.vy > 4
		wasGrounded = p.grounded
		const threw = !!held && p.held === null
		if (!held && p.held && friend() && age < 9) glad = 0
		glad += dt
		held = p.held
		watchedFor = !busy && !threw && stillFor > 0 && eyed(p) ? watchedFor + dt : 0

		// What you were doing a beat ago.
		past.push({ at: clock, pv, jumped })
		let then = null
		let leapt = false
		while (past.length && past[0].at <= clock - C.late) {
			then = past.shift()
			leapt ||= then.jumped
		}
		if (then) from = then.pv
		const asked = from ?? 0

		const level = abs(p.y - bridge.y) < 2.2 && abs(p.z - bridge.z) < 2.3
		const near = met ? (minded() ? 0.3 : C.leash) : -C.mouth
		const lead = (u - pu) * dir
		const linked =
			!busy && level && pu > -near && pu < L + near && lead > C.reach[0] && lead < C.reach[1]
		if (linked) met = true
		const dx = p.x - (bridge.x - u),
			dz = p.z - z
		const d = hypot(dx, dz)
		const bearing = atan2(dx, dz)
		const look = clamp(wrap(bearing - yaw), -2.4, 2.4)

		let target = standing
		let blend = 20
		let turn = 12
		let want = yaw
		const lip = ledge.gaps.some(([a, b]) => u > a + 0.1 && u < b - 0.05)
		const leftBehind = level && tried && (pu - u) * dir > C.passed
		if (d > C.lose) fussed = false

		switch (mode) {
			case 'drive': {
				y = ledge.y
				if (linked) tried ||= abs(asked) > 1
				// Over the last gap it needs nobody.
				const home = along(u) > L - ledge.gaps[0][0]
				const go = home ? dir * C.homeward : linked && abs(asked) > 0.5 ? asked : 0
				// You have stopped. It hears of it late, and it was going rather fast.
				if (abs(v) < 0.3) ran = u
				if (
					linked &&
					!home &&
					v * dir > C.slides &&
					abs(u - ran) > C.runUp &&
					stillFor > 0 &&
					abs(asked) < 3.6 &&
					v * asked > 0
				) {
					v = sign(v) * T.speed
					from = asked
					back = u
					enter('slide')
					cue('skid')
					break
				}
				v += clamp(go - v, -30 * dt, 30 * dt)
				if (leapt && linked) {
					enter('hop')
					cue('hop')
					break
				}
				walk()
				if (mode !== 'drive') break
				if (along(u) > L - ledge.line) {
					win()
					break
				}
				if (hypot(dx, dz) < C.aside && p.y > ledge.y - 0.3) {
					enter('aside')
					break
				}
				// Your end is the other one now, or it has been left in the middle.
				const way = pu < L / 2 ? 1 : -1
				const gone = pu < -C.leash || pu > L + C.leash
				if (
					!linked &&
					gone &&
					!home &&
					(way !== dir || abs(along(u) - C.start) > 1) &&
					!leftBehind
				) {
					over = way
					if (d > C.lose || unseen()) place(way)
					else if (age > 1.5) enter('duck')
				}
				if (leftBehind && !home) {
					over = -dir
					if (!fussed) {
						fussed = true
						cue('fuss')
						enter('fuss')
						break
					}
					if (age > 1) enter('duck')
				}
				if (abs(v) > 0.4) {
					want = (-sign(v) * PI) / 2
					turn = 18
					target = P.runPose(stride, abs(v), look)
				} else if (friend() && held && d < 11) {
					// Your ball, and both its paddles held out for it.
					want = bearing
					target = hopefulPose(age, look)
				} else if (stillFor > 0.4 && linked) {
					// Standing exactly as you are, with a glance now and then to see how it is going.
					want = p.yaw + PI
					turn = 7
					const peep = age % 2.4 > 1.2 && age % 2.4 < 1.75
					target = P.mimicPose(age, look, p.pitch ?? 0, peep)
				} else {
					want = heading()
					turn = 7
					target = P.markPose(age, look)
				}
				if (glad < 0.5) target = P.adorePose(glad, look)
				if (
					abs(v) < 0.1 &&
					stillFor > 0 &&
					min(age, watchedFor) > patience &&
					nextAct() &&
					d < 11
				) {
					act = nextAct()
					enter('act')
				}
				break
			}
			case 'hop': {
				const k = clamp(age / C.hop)
				y = ledge.y + C.hopHeight * 4 * k * (1 - k)
				u = clamp(u + v * dt, ledge.ends[0] + 0.3, ledge.ends[1] - 0.3)
				target = P.hopPose(k, look)
				blend = 30
				if (blocked()) knock()
				else if (k === 1) {
					y = ledge.y
					if (lip) drop()
					else if (along(u) > L - ledge.line) win()
					else {
						v = 0
						enter('splat')
						cue('thump')
					}
				}
				break
			}
			case 'splat':
				target = P.splatPose(age)
				blend = 45
				if (age > C.splat) {
					steps = 0
					enter(over && abs(over - u) < 3 && stillFor > 0 ? 'tiptoe' : 'drive')
					if (mode === 'drive') over = 0
				}
				break
			// Back to where it should have stopped, and nobody need ever know.
			case 'tiptoe': {
				const far = abs(over - u)
				want = (-sign(over - u) * PI) / 2
				turn = 9
				const before = floor(steps)
				steps += dt / C.stepTime
				u += sign(over - u) * min(far, (C.step / C.stepTime) * 1.5 * bump(steps % 1) * dt)
				if (floor(steps) !== before) cue('tiptoe')
				target = P.tiptoePose(steps, clamp(look, -1.2, 1.2))
				blend = 26
				if (far < 0.05 || abs(asked) > 1 || leapt) {
					over = 0
					enter('drive')
				}
				break
			}
			case 'slide': {
				const slowed = max(0, abs(v) - C.friction * dt)
				v = sign(v) * slowed
				u += v * dt
				u = clamp(u, ledge.ends[0] + 0.3, ledge.ends[1] - 0.3)
				target = age < 0.12 ? P.brakePose(age, look) : P.splatPose(age)
				blend = 45
				if (lip) drop()
				else if (along(u) > L - ledge.line) win()
				else if (slowed === 0) {
					const [a, b] = ledge.arch
					if (u > a - C.half && u < b + C.half) enter('stuck')
					else {
						const through = (back - L / 2) * (u - L / 2) < 0
						if (through) cue('joy')
						enter(through ? 'through' : 'splat')
						if (!through) over = back
					}
				}
				break
			}
			// Not far enough. It wriggles out again, feet first.
			case 'stuck': {
				const way = sign(back - L / 2)
				const out = L / 2 + way * (0.35 + C.half + 0.1)
				target = { ...P.splatPose(1), roll: 0.25 * sin(age * 19) }
				if (age > 0.4) u += way * 0.9 * dt
				if ((u - out) * way > 0) {
					over = 0
					enter('splat')
				}
				break
			}
			case 'through':
				want = age > 0.3 ? bearing : yaw
				target = age < 0.35 ? P.splatPose(1) : P.wonPose(age, look)
				if (age > 1.6 || (age > 0.5 && abs(asked) > 1)) enter('drive')
				break
			case 'fall': {
				// Off the end, on to its face in the road before your feet, a look round, and up again.
				const k = clamp(age / 0.45)
				const up = clamp((age - 1.45) / 0.4)
				if (up === 0) {
					u += v * (1 - k) * dt
					z = ledge.z + 0.85 * ease(k)
					y = bridge.y + (ledge.y - bridge.y) * (1 - k * k) + 0.25 * bump(k)
					target = k < 1 ? P.hopPose(k, look) : P.splatPose(age - 0.45)
					if (age > 0.95) target = P.spotPose(age, look)
				} else {
					u += (back - u) * (1 - exp(-12 * dt))
					z = ledge.z + 0.85 * (1 - ease(up))
					y = bridge.y + (ledge.y - bridge.y) * ease(up * 1.5) + 0.25 * bump(up)
					target = P.hopPose(up * 0.3, look)
				}
				blend = 34
				if (k === 1 && age - dt < 0.45) cue('thump')
				if (up === 1) {
					y = ledge.y
					z = ledge.z
					u = back
					v = 0
					enter('drive')
				}
				break
			}
			// You have gone on without it. It says so, sits down, and thinks better of it.
			case 'fuss': {
				want = bearing
				const beat = (age * 1000) % 420
				target =
					age < C.fuss
						? { ...P.wonPose(age % 2.3, look), open: 1.35 }
						: P.lostPose(1.4 + age - C.fuss, look)
				if (age < C.fuss && beat < dt * 1000) cue('stamp')
				blend = 26
				if (lead > C.reach[0]) enter('drive')
				else if (age > C.fuss + 1.6) enter('duck')
				break
			}
			// Over the rail, along the outside of the bridge where you can't see, and up at the other end.
			case 'duck': {
				outside(ease(age / 0.4))
				target = P.hopPose(clamp(age / 0.4) * 0.5, look)
				if (age > 1.4) {
					place(over || dir)
					over = 0
					outside(1)
					enter('up')
				}
				break
			}
			case 'aside':
				outside(ease(age / 0.18))
				want = bearing
				target = { ...P.spotPose(age, look), arms: [2.7, 2.7] }
				if (age > 0.6 && hypot(dx, p.z - ledge.z) > C.aside + 0.5) enter('up')
				break
			case 'up':
				outside(1 - ease(age / 0.45))
				want = heading()
				target = P.hopPose(clamp(age / 0.45) * 0.3, look)
				if (age > 0.45) enter('drive')
				break
			case 'won':
				want = age < 0.95 ? heading() + 6.6 * age : bearing
				turn = 16
				target = P.wonPose(age, look)
				blend = 26
				if (age > P.wonTime || (age > 2.4 && friend() && held)) {
					dir = -dir
					tried = false
					over = along(C.start)
					steps = 0
					enter('tiptoe')
				}
				break
			// Yours, for as long as it takes to look at it.
			case 'catch':
				want = bearing
				target = P.wonPose(min(age, 0.24), look)
				blend = 30
				if (age > C.keep) {
					cue('throw')
					enter('threw')
				}
				break
			case 'threw':
				want = bearing
				target = { ...P.hopPose(clamp(age / 0.35), look), arms: [0.9, 0.9] }
				blend = 34
				if (age > 0.35) enter('drive')
				break
			case 'bopped': {
				yaw += bopped * 26 * (1 - ease((age - 0.35) / 0.5)) * dt
				want = age > 1.35 ? bearing : yaw
				target = P.boppedPose(age, look)
				blend = 30
				if (age > 0.8 && age - dt <= 0.8) cue('thump')
				if (age > P.boppedTime) enter('drive')
				break
			}
			case 'bump': {
				const k = clamp(age / 0.3)
				u += v * dt
				v *= exp(-7 * dt)
				y += (ledge.y - y) * k
				target = P.boppedPose(0.9 + age * 0.8, look)
				blend = 30
				if (age > 0.75) {
					y = ledge.y
					v = 0
					enter('drive')
				}
				break
			}
			case 'act': {
				want = bearing
				turn = 9
				const { cues: noises, time } = impressions[act]
				const t = age - slyTime
				blend = 30
				if (t < 0) target = slyPose(age, look)
				else if (t < time) {
					target = impressions[act].pose(t, wobble)
					target.look += look
					for (const [at, kind] of noises) if (t >= at && t - dt < at) cue(kind)
				} else {
					target = hopefulPose(t - time, look)
					blend = 14
				}
				if (abs(asked) > 1 || leapt || threw || busy) {
					patience = C.attend
					enter('drive')
				} else if (t > time + C.encore) {
					done++
					wobble = -wobble
					patience = done % known.split(',').length ? C.attend : C.breather
					enter('drive')
				}
				break
			}
		}
		if (floor(stride) !== footfalls) cue('step')
		yaw = wrap(yaw + wrap(want - yaw) * (1 - exp(-turn * dt)))
		pose = mixPose(pose, target, 1 - exp(-blend * dt))

		function outside(k) {
			z = ledge.z - 1.45 * k
			y = ledge.y - 1.35 * k * k + 0.5 * bump(k)
		}
		function win() {
			v = 0
			enter('won')
			cue('joy')
		}
		function walk() {
			const was = u
			u += v * dt
			// Backwards it is careful, forwards never.
			const homeward = v * dir < 0
			if (homeward)
				for (const [a, b] of ledge.gaps)
					if (dir > 0 ? was >= b && u < b + 0.1 : was <= a && u > a - 0.1)
						u = dir > 0 ? b + 0.1 : a - 0.1
			u = clamp(u, ledge.ends[0] + 0.3, ledge.ends[1] - 0.3)
			stride += abs(u - was) / 0.36
			if (blocked()) knock()
			else if (ledge.gaps.some(([a, b]) => u > a + 0.1 && u < b - 0.05)) drop()
		}
		function blocked() {
			return u > ledge.arch[0] - C.half && u < ledge.arch[1] + C.half
		}
		function knock() {
			const way = sign(v) || dir
			u = L / 2 - way * (0.35 + C.half + 0.01)
			v = -way * 2.6
			enter('bump')
			cue('bop')
		}
		function drop() {
			const gap = ledge.gaps.find(([a, b]) => u > a - 0.2 && u < b + 0.2)
			back = v > 0 ? gap[0] - 0.3 : gap[1] + 0.3
			enter('fall')
			cue('spot')
		}
	}

	// Your ball, from the way it was going. True if it has caught it.
	function bop(vx) {
		if (!['drive', 'tiptoe', 'act', 'threw', 'splat', 'fuss'].includes(mode)) return false
		v = 0
		over = 0
		if (friend()) {
			enter('catch')
			cue('hop')
			return true
		}
		bopped = vx * cos(yaw) > 0 ? 1 : -1
		enter('bopped')
		cue('bop')
		return false
	}

	reset()
	return {
		step,
		bop,
		reset,
		cues,
		get x() {
			return bridge.x - u
		},
		get y() {
			return y
		},
		get z() {
			return z
		},
		get yaw() {
			return yaw
		},
		get mode() {
			return mode
		},
		get pose() {
			return pose
		},
		get act() {
			return mode === 'act' ? act : null
		},
		get dir() {
			return dir
		},
		get u() {
			return u
		},
	}
}
