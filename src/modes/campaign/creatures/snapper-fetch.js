import { bump, clamp, ease, easeOver, wrap } from './motion.js'
import { snapperCenter } from './snapper.js'

// A Snapper who can't help playing fetch. He is a guard, and guards do not chase balls. He has got as far
// as scowling at you about it when his feet leave without him. He runs too fast, goes past it, comes back
// for it, brings it to you as though he had killed it himself, lays it down, and stares at it until you
// throw it again. Call it while it is in his mouth and he comes too. Flick your aim aside with the ball still
// in your glove and he is off after a throw you never made.
//
// This is only what he decides and how he moves. fetching-snapper.js puts him in the World, and holds the
// ball in his teeth while `holding`. Places are metres on his floor and times are seconds.

const grip = 0.13 // how far open his jaws are with a ball between them
const { abs, atan2, cos, exp, floor, hypot, max, min, sin, PI } = Math

export const F = {
	notice: 0.24, // his head whips round
	guard: 0.62, // he scowls at you, and his feet begin to go
	keen: 0.14, // both of those together, once he has given up pretending
	bolt: 9.4, // m/s
	heave: 24, // m/s² up to it
	overrun: 0.46, // seconds of skidding past
	scrabble: 0.36,
	creep: 4.4, // m/s for the last step to it
	reach: 1.02, // from his middle to a ball he can get his teeth round
	stretch: 1.3, // and when you, or a corner, keep him from coming nearer
	snap: 0.24,
	got: 0.5,
	trot: 5, // m/s
	short: 2.95, // how far from you he stops
	apart: 1.2, // nearer than this he gives way to you
	offer: 0.5, // looking up at you before he puts it down
	lay: 0.42,
	stare: 5, // seconds he keeps it from rolling home by itself
	ready: 7, // and goes on hoping after it has gone back to your hand
	flick: 0.3, // radians your aim gets ahead of itself in a flick he takes for a throw
	lag: 0.12, // seconds behind your aim that he follows it
	square: 0.75, // radians off him your aim may have been before it, with him well in view
	flinch: 0.09, // his head goes first
	dart: 0.36, // and he is up and running until here
	lunge: 7, // m/s
	doubt: 1, // skidding, then a long look at your glove
	poise: 0.8, // nothing happened
	teeter: 0.5,
	peer: 1.15,
	ask: 1,
	tug: 17, // m/s, the most a call can drag him
	letGo: 3.1, // metres short of you, and he slides a little further
	sit: 1.7,
	amble: 3, // m/s home
	recall: 0.5,
	chase: 5, // seconds before he settles for staring at a ball he can't get at
	far: 6, // metres beyond his floor at which you have walked away
	forget: 16, // seconds at home before he is a guard again
}

const quirks = ['plain', 'early', 'nose', 'spin', 'plain']
const gaits = ['proud', 'prance', 'shake', 'proud']
const offers = ['plain', 'tease', 'nudge', 'plain']

const HOLDING = new Set(['got', 'carry', 'offer', 'lay', 'drag', 'park'])
const CHASING = new Set(['notice', 'guard', 'bolt', 'overrun', 'scrabble', 'creep', 'snap', 'miss'])
const EAGER = new Set([
	'wait',
	'ready',
	'look',
	'home',
	'rest',
	'edge',
	'teeter',
	'peer',
	'ask',
	'dart',
	'doubt',
	'poise',
])

// His floor: overlapping rectangles { west, east, north, south }, and how near their sides he may stand.
export function floorOf(rooms, margin = 0.72) {
	const inset = (r, m) => ({
		west: r.west + m,
		east: r.east - m,
		north: r.north + m,
		south: r.south - m,
	})
	const into = (r, p) => ({ x: clamp(p.x, r.west, r.east), z: clamp(p.z, r.north, r.south) })
	const gap = (a, b) => hypot(a.x - b.x, a.z - b.z)
	const walks = rooms.map((r) => inset(r, margin))
	const within = (list, p) => list.some((r) => gap(into(r, p), p) < 1e-6)
	const nearest = (list, p) =>
		list.map((r) => into(r, p)).reduce((a, b) => (gap(b, p) < gap(a, p) ? b : a))
	return {
		over: (p, m = 0) =>
			within(
				rooms.map((r) => inset(r, m)),
				p,
			),
		keep: (p, m = margin) =>
			nearest(
				rooms.map((r) => inset(r, m)),
				p,
			),
		// Where to head for next, to end at `b`: straight there, or by the corners between rooms.
		way(a, b) {
			const stands = (r, p) => within([r], p)
			function route(from, left) {
				if (walks.some((r) => stands(r, from) && stands(r, b)))
					return { far: gap(from, b), next: b }
				let best = { far: Infinity, next: b }
				if (!left) return best
				for (const p of walks) {
					if (!stands(p, from)) continue
					for (const q of walks) {
						const both = {
							west: max(p.west, q.west),
							east: min(p.east, q.east),
							north: max(p.north, q.north),
							south: min(p.south, q.south),
						}
						if (p === q || both.west > both.east || both.north > both.south) continue
						for (const via of [into(both, from), into(both, b)]) {
							const step = gap(from, via)
							if (step < 1e-4) continue
							const far = step + route(via, left - 1).far
							if (far < best.far) best = { far, next: via }
						}
					}
				}
				return best
			}
			return route(a, 2).next
		},
	}
}

const rest = {
	rise: 0,
	coil: 0,
	chomp: 0,
	x: 0,
	z: 0,
	bend: 0,
	late: 0,
	askew: 0,
	wince: 0,
	daze: 0,
	turn: 0,
	dip: 0,
	heels: 0,
	pull: 0,
	scowl: 0,
	jaw: 0,
}
// How soon each part of him follows, per second. The jaws and eyes are quick, the body has weight.
const quick = { chomp: 60, wince: 40, daze: 34, pull: 30, heels: 26, turn: 17, jaw: 45 }

export function snapperFetch(seed, home, floorplan) {
	let s = seed >>> 0
	const chance = () => {
		s = (s + 0x6d2b79f5) | 0
		let r = Math.imul(s ^ (s >>> 15), 1 | s)
		r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
		return ((r ^ (r >>> 14)) >>> 0) / 4294967296
	}
	const between = (a, b) => a + (b - a) * chance()
	// Something other than last time, whatever that was.
	const last = {}
	const other = (name, list) => {
		const choices = list.filter((x) => x !== last[name])
		return (last[name] = choices[floor(chance() * choices.length)])
	}

	const me = { x: home.x, z: home.z, yaw: home.yaw, stride: 0, hop: 0 }
	const vel = { x: 0, z: 0 }
	const now = { ...rest }
	const cues = []
	let mode = 'rest'
	let age = 0
	let plan = null // how he will go about this throw
	let since = 0 // seconds since he set off after it
	let idleFor = Infinity // seconds since he last played
	let watching = { x: home.x, z: home.z, y: 0 } // the last place he saw the ball
	let gone = null // where it left his floor
	let from = null // where a recall found him
	let freed = null // the shove he gives it as he lets it go
	let bitten = false
	let fetched = 0
	let laid = false // he has put it down for you
	let dealt = null // when you let go of the last throw he took up
	let aim = null // where he believes you are aiming, a moment behind you
	let feint = 0 // the way you made as if to throw, 1 or -1

	const go = (next) => {
		mode = next
		age = 0
		bitten = false
	}
	const gap = (p) => hypot(p.x - me.x, p.z - me.z)
	const bearing = (p) => atan2(p.x - me.x, p.z - me.z)
	const face = (yaw, dt, rate) => (me.yaw += wrap(yaw - me.yaw) * (1 - exp(-rate * dt)))
	const speed = () => hypot(vel.x, vel.z)

	function tread(metres) {
		const foot = floor(me.stride / PI)
		me.stride += (metres * PI) / 1.15
		if (floor(me.stride / PI) !== foot) cues.push('tick')
	}

	// One stride of his momentum, kept on his floor and off your toes.
	function slide(dt, you, steps = true) {
		const before = { x: me.x, z: me.z }
		let next = floorplan.keep({ x: me.x + vel.x * dt, z: me.z + vel.z * dt })
		const dx = next.x - you.x
		const dz = next.z - you.z
		const d = hypot(dx, dz)
		if (you.level && d < F.apart) {
			// He goes round, or gets out from under your feet.
			const out = min(F.apart - d, 6 * dt) / (d || 1)
			const side = sign(vel.x * dz - vel.z * dx)
			const round = 0.7 * speed() * dt
			next = floorplan.keep({
				x: next.x + (d ? dx : 1) * out + ((side * dz) / (d || 1)) * round,
				z: next.z + dz * out - ((side * dx) / (d || 1)) * round,
			})
		}
		me.x = next.x
		me.z = next.z
		const moved = hypot(me.x - before.x, me.z - before.z)
		if (steps) tread(moved)
		return moved
	}

	function run(goal, top, heave, dt, you, { brake = false, yaw = null } = {}) {
		const via = floorplan.way(me, goal)
		const d = gap(goal)
		const l = gap(via) || 1
		const pace = brake ? min(top, 0.6 + 5 * d) : top
		const want = d < 0.02 ? 0 : min(pace, d / max(dt, 1e-3))
		const wx = ((via.x - me.x) / l) * want - vel.x
		const wz = ((via.z - me.z) / l) * want - vel.z
		const change = hypot(wx, wz)
		const k = change ? min(1, (heave * dt) / change) : 0
		vel.x += wx * k
		vel.z += wz * k
		slide(dt, you)
		if (l > 0.05) face(yaw ?? atan2(via.x - me.x, via.z - me.z), dt, 13)
		return d
	}
	const brake = (dt, you, rate) => {
		vel.x *= exp(-rate * dt)
		vel.z *= exp(-rate * dt)
		slide(dt, you, false)
	}

	// The spot from which he can take the ball: on this side of it, unless you are standing there.
	function beside(ball, you) {
		const away = you.level && hypot(ball.x - you.x, ball.z - you.z) < F.apart + 0.6
		const p = away ? you : ball
		const dx = away ? ball.x - you.x : me.x - p.x
		const dz = away ? ball.z - you.z : me.z - p.z
		const l = hypot(dx, dz) || 1
		return floorplan.keep({ x: ball.x + (dx / l) * 0.82, z: ball.z + (dz / l) * 0.82 })
	}

	// Short of you, on the line between you, as near as his floor lets him.
	function doorstep(you) {
		const d = gap(you) || 1
		const k = min(1, F.short / d)
		return floorplan.keep({ x: you.x + (me.x - you.x) * k, z: you.z + (me.z - you.z) * k })
	}

	function noticed(ball) {
		const pretend = idleFor > F.forget
		plan = {
			pretend,
			quirk: fetched || !pretend ? other('quirk', quirks) : 'plain',
			gait: other('gait', gaits),
			offer: other('offer', offers),
			over: between(0.85, 1.5),
			side: chance() < 0.5 ? -1 : 1,
			// Now and then he has it out of the air. Never twice running, or he would do nothing else.
			snaps: fetched > 0 && !last.snapped && chance() < 0.35,
			nosed: false,
		}
		last.snapped = false
		dealt = ball.thrown
		laid = false
		since = 0
		gone = null
		watching = { x: ball.x, y: ball.y, z: ball.z }
		go('notice')
	}

	// Your aim, flicked off him to one side with the ball still in your glove. He goes round you that way, into
	// the part of the court you are now looking at.
	function flicked(dt, you) {
		if (!you.armed) return void (aim = null)
		aim ??= you.aim
		const ahead = wrap(you.aim - aim)
		const was = abs(wrap(aim - bearing(you) - PI))
		aim += ahead * (1 - exp(-dt / F.lag))
		if (mode !== 'ready' || age < 0.3 || abs(ahead) < F.flick || was > F.square) return
		feint = sign(ahead)
		go('dart')
	}

	function grab() {
		cues.push('clack')
		go('got')
	}

	function lost() {
		go('look')
	}

	// `ball` is yours and loose, or null. `ball.on` says whether it is over his floor, `ball.thrown` when you
	// let go of it, and `ball.kick(vx, vz)` knocks it on. `you.call` is the seconds until a call
	// has the ball back in your hand, or null, `you.armed` whether it is there and `you.aim` which way you look.
	function live(dt, you, ball) {
		age += dt
		since += dt
		idleFor = mode === 'rest' ? idleFor + dt : 0
		freed = null
		if (ball) watching = { x: ball.x, y: ball.y, z: ball.z }

		if (HOLDING.has(mode)) {
			if (!ball) {
				if (mode === 'drag') {
					go('plop')
				} else {
					// Snatched away before he was ready for it.
					go('sit')
				}
			} else if (you.call !== null && mode !== 'drag') go('drag')
		}
		flicked(dt, you)
		const eager = EAGER.has(mode) || (mode === 'sit' && age > 0.7)
		if (eager && ball && ball.thrown !== dealt && ball.on) noticed(ball)
		if (CHASING.has(mode)) {
			if (!ball) return lost()
			if (!ball.on) {
				gone = { x: ball.x, y: ball.y, z: ball.z }
				return go('edge')
			}
			// Out of the air, if it comes that close.
			const near = ball.swept(me)
			if (plan.snaps && ball.flying && near < 0.8 && mode !== 'miss') {
				last.snapped = true
				vel.x = ball.vx * 0.12
				vel.z = ball.vz * 0.12
				return grab()
			}
			if (since > F.chase) return go('wait')
		}
		acts[mode](dt, you, ball)
	}

	const acts = {
		rest() {
			vel.x = vel.z = 0
		},
		notice(dt, you, ball) {
			brake(dt, you, 12)
			// One you have tossed up to catch yourself is yours. He only watches.
			if (ball.toss) return void (age = min(age, F.keen))
			if (age > (plan.pretend ? F.notice : F.keen)) go(plan.pretend ? 'guard' : 'bolt')
		},
		guard(dt, you, ball) {
			// The feet know where they are going. They set off on the spot, then in earnest.
			face(bearing(ball), dt, 7 * easeOver(age, 0.18, 0.3))
			tread(dt * 9 * easeOver(age, 0.08, 0.35))
			const pace = 1.6 * easeOver(age, 0.25, 0.35)
			vel.x = sin(me.yaw) * pace
			vel.z = cos(me.yaw) * pace
			slide(dt, you, false)
			if (age > F.guard) go('bolt')
		},
		bolt(dt, you, ball) {
			const goal = floorplan.keep(ball)
			const d = run(goal, F.bolt, F.heave, dt, you)
			if (speed() > 5 && d < 0.9) go('overrun')
			else if (gap(ball) < F.reach + 0.3 && speed() < 5) go('creep')
		},
		overrun(dt, you) {
			brake(dt, you, 5.2 / plan.over)
			if (age > F.overrun) go('scrabble')
		},
		scrabble(dt, you, ball) {
			brake(dt, you, 9)
			tread(dt * 11)
			const spin = plan.quirk === 'spin' ? 2 * PI * plan.side : 0
			const time = F.scrabble + (spin ? 0.25 : 0)
			if (spin) me.yaw += (spin / time) * dt
			else face(bearing(ball), dt, 12)
			if (age > time) go('creep')
		},
		creep(dt, you, ball) {
			const goal = beside(ball, you)
			const d = run(goal, F.creep, F.heave, dt, you, { brake: true, yaw: bearing(ball) })
			const reach = d < 0.12 ? F.stretch : F.reach
			if (gap(ball) < reach && ball.y < 1.5 && abs(wrap(bearing(ball) - me.yaw)) < 0.5) go('snap')
			else if (gap(ball) > 3) go('bolt')
		},
		snap(dt, you, ball) {
			brake(dt, you, 14)
			face(bearing(ball), dt, 16)
			if (age < F.snap * 0.45 || bitten) return
			bitten = true
			if (plan.quirk === 'early' && !plan.nosed) {
				// Teeth on nothing.
				plan.nosed = true
				cues.push('clack')
				go('miss')
			} else if (plan.quirk === 'nose' && !plan.nosed) {
				// Too eager. It shoots off the end of his nose.
				plan.nosed = true
				const to = floorplan.keep({
					x: ball.x + sin(me.yaw) * 2.4 + cos(me.yaw) * plan.side,
					z: ball.z + cos(me.yaw) * 2.4 - sin(me.yaw) * plan.side,
				})
				const d = hypot(to.x - ball.x, to.z - ball.z) || 1
				ball.kick(((to.x - ball.x) / d) * min(3.4, 2 * d), ((to.z - ball.z) / d) * min(3.4, 2 * d))
				go('miss')
			} else if (gap(ball) < F.stretch + 0.35) grab()
			else go('creep')
		},
		miss(dt, you, ball) {
			brake(dt, you, 9)
			face(bearing(ball), dt, 6)
			if (age > 0.42) go('creep')
		},
		got(dt, you) {
			brake(dt, you, 6)
			if (age > 0.15) face(bearing(you), dt, 8)
			if (age > F.got + (plan.gait === 'shake' ? 0.35 : 0)) {
				go(you.far ? 'park' : 'carry')
			}
		},
		carry(dt, you) {
			if (you.far || age > 9) return go('park')
			const goal = doorstep(you)
			const aim = bearing(goal)
			const sideways = plan.gait === 'prance' ? 0.55 * sin(age * 2.6) * plan.side : 0
			const d = run(goal, F.trot, 16, dt, you, { brake: true, yaw: aim + sideways })
			if (d < 0.14 || gap(you) < F.short) go('offer')
		},
		offer(dt, you) {
			if (you.far) return go('park')
			brake(dt, you, 10)
			face(bearing(you), dt, 9)
			if (gap(doorstep(you)) > 1.6) return go('carry')
			if (age > F.offer + (plan.offer === 'tease' ? 0.75 : 0)) go('lay')
		},
		lay(dt, you) {
			brake(dt, you, 12)
			face(bearing(you), dt, 9)
			if (age > F.lay) release(you, 'wait')
		},
		// Nobody to give it to.
		park(dt, you) {
			brake(dt, you, 10)
			if (age > F.lay) release(you, 'home')
		},
		wait(dt, you, ball) {
			if (!ball) return go('ready')
			const l = gap(ball) || 1
			// Back a little, to leave it to you.
			const back = 1.5 * (1 - easeOver(age, 0.1, 0.45)) * (l < 1.7 ? 1 : 0)
			vel.x = ((me.x - ball.x) / l) * back
			vel.z = ((me.z - ball.z) / l) * back
			slide(dt, you)
			face(bearing(ball), dt, 10)
			if (you.far || age > F.stare + 4) go('home')
		},
		ready(dt, you) {
			brake(dt, you, 10)
			face(bearing(you), dt, 7)
			if (you.far || age > F.ready || (gap(you) > 11 && age > 2)) go('home')
		},
		dart(dt, you) {
			if (age < F.flinch) return brake(dt, you, 12)
			const round = bearing(you) + PI + feint * 0.75
			const l = max(gap(you), F.apart)
			const goal = floorplan.keep({ x: you.x + sin(round) * l, z: you.z + cos(round) * l })
			run(goal, F.lunge, F.heave, dt, you)
			if (age > F.dart) go('doubt')
		},
		doubt(dt, you) {
			brake(dt, you, 9)
			if (age > F.doubt) go('poise')
		},
		// He was going that way in any case.
		poise(dt, you) {
			brake(dt, you, 12)
			face(bearing(you), dt, 7)
			tread(dt * 2.4 * (1 - easeOver(age, 0.3, 0.3)))
			if (age > F.poise) go('ready')
		},
		// It was there a moment ago.
		look(dt, you) {
			brake(dt, you, 7)
			if (age > 0.62) face(bearing(you), dt, 9)
			if (age > 1.25) go('ready')
		},
		edge(dt, you, ball) {
			if (ball) {
				gone = { x: ball.x, y: ball.y, z: ball.z }
				if (ball.on) return go('bolt')
			}
			const near = floorplan.keep(gone)
			const d = run(near, F.bolt, F.heave, dt, you, { brake: true })
			if (d > 0.3 && age < 3) return
			go('teeter')
		},
		teeter(dt, you) {
			brake(dt, you, 9)
			face(bearing(gone), dt, 14)
			if (age > F.teeter) go('peer')
		},
		peer(dt) {
			vel.x = vel.z = 0
			face(bearing(gone), dt, 8)
			if (age > F.peer) go('ask')
		},
		ask(dt, you, ball) {
			face(bearing(you), dt, 9)
			if (age > F.ask) go(ball || !you.far ? 'ready' : 'home')
		},
		drag(dt, you) {
			if (you.call === null) return go('carry')
			// Whatever is left of the call, he is out of the way of your hand by the end of it.
			const l = gap(you) || 1
			const k = min(1, F.letGo / l)
			const goal = floorplan.keep({ x: you.x + (me.x - you.x) * k, z: you.z + (me.z - you.z) * k })
			const via = floorplan.way(me, goal)
			const first = gap(via)
			const left = first + (via === goal ? 0 : hypot(goal.x - via.x, goal.z - via.z))
			const want = min(F.tug, left / max(you.call, dt)) * easeOver(age, 0, 0.12)
			vel.x = first > 0.01 ? ((via.x - me.x) / first) * want : 0
			vel.z = first > 0.01 ? ((via.z - me.z) / first) * want : 0
			slide(dt, you, false)
			face(first > 0.1 ? bearing(via) : bearing(you), dt, 18)
		},
		// The ball is out. The rest of him takes a moment to hear about it.
		plop(dt, you) {
			const l = gap(you)
			brake(dt, you, l < F.letGo - 0.3 ? 40 : 14)
			face(bearing(you), dt, 10)
			if (age > 0.34) go('sit')
		},
		sit(dt, you) {
			brake(dt, you, 12)
			face(bearing(you), dt, 5)
			if (age > F.sit) go(you.far ? 'home' : 'ready')
		},
		home(dt, you) {
			const d = run(home, F.amble, 14, dt, you, { brake: true })
			if (d > 0.04) return
			me.x = home.x
			me.z = home.z
			go('rest')
		},
		recall() {
			const k = ease(age / F.recall)
			me.x = from.x + (home.x - from.x) * k
			me.z = from.z + (home.z - from.z) * k
			tread(0.2)
			if (age < F.recall) return
			me.x = home.x
			me.z = home.z
			go('rest')
		},
	}

	function release(you, next) {
		const l = gap(you) || 1
		const roll = next === 'wait' ? (plan.offer === 'nudge' ? 1.1 : 0.5) : 0
		freed = { vx: ((you.x - me.x) / l) * roll, vz: ((you.z - me.z) / l) * roll }
		laid = next === 'wait'
		if (laid) fetched++
		go(next)
	}

	// What he would look like if his body did as it was told at once. `settle` gives it weight.
	function want(you) {
		const p = { ...rest }
		const toYou = wrap(bearing(you) - me.yaw)
		const toBall = wrap(bearing(watching) - me.yaw)
		const look = (angle, most = 1.15) => clamp(angle, -most, most)
		// Down at the ball, or up at you.
		const down = (at, height) => clamp(atan2(height - at, max(0.6, gap(watching))), -0.4, 0.75)
		if (HOLDING.has(mode)) p.jaw = grip
		if (mode === 'notice') {
			p.bend = -0.75
			p.daze = 1
			p.turn = look(toBall, 1.4)
			p.late = 0.5 * sin(age * 30) * exp(-age * 6)
		} else if (mode === 'guard') {
			// All of him that is above the knee is still on duty.
			const slip = easeOver(age, 0.28, 0.32)
			p.turn = look(toYou, 1.45)
			p.scowl = 1
			p.coil = 0.34 * (1 - slip)
			p.rise = 0.05
			p.z = -1
			p.bend = 0.62 * slip
			p.askew = 0.14 * sin(age * 34) * easeOver(age, 0.1, 0.2)
			p.jaw = 0.24
			p.daze = slip > 0.6 ? 0.8 : 0
		} else if (mode === 'bolt') {
			// They have left. The head catches up.
			const behind = 1 - easeOver(age, 0.05, 0.3)
			p.z = behind > 0.05 ? -1 : 1
			p.bend = 0.75 * behind + 0.3 * (1 - behind)
			p.daze = behind
			p.jaw = 0.34
			p.late = 0.6
			p.turn = look(toBall, 0.7)
		} else if (mode === 'overrun') {
			p.heels = 1
			p.daze = 1
			p.turn = look(toBall, 1.5)
			p.z = -1
			p.bend = 0.45
			p.late = 0.8 * sin(age * 26)
			p.jaw = 0.5
		} else if (mode === 'scrabble') {
			p.bend = 0.35
			p.z = 1
			p.askew = 0.34 * sin(age * 30)
			p.turn = plan.quirk === 'spin' ? 0 : look(toBall, 1.2)
			p.scowl = 0.7
			p.jaw = 0.2
		} else if (mode === 'creep') {
			p.bend = 0.42
			p.z = 1
			p.dip = 0.25
			p.jaw = 0.42
			p.scowl = 0.6
			p.turn = look(toBall, 0.8)
		} else if (mode === 'snap') {
			const u = age / F.snap
			p.bend = 0.62
			p.z = 1
			p.dip = 0.2
			p.pull = 0.5
			p.jaw = u < 0.45 ? 0.85 : 0.02
			p.scowl = 1
		} else if (mode === 'miss') {
			p.dip = 0.12
			p.daze = 1
			p.turn = look(toBall, 1.2)
			p.bend = -0.3
			p.jaw = 0.02
		} else if (mode === 'got') {
			const shake = plan.gait === 'shake' ? bump((age - 0.12) / 0.7) : 0
			p.bend = -0.4 * easeOver(age, 0.08, 0.2)
			p.turn = 0.75 * shake * sin(age * 32)
			p.askew = 0.5 * shake * sin(age * 32 + 1)
			p.dip = 0.12 * easeOver(age, 0.1, 0.2)
			p.wince = shake > 0.2 ? 0.8 : 0
			p.daze = age < 0.13 ? 1 : 0
		} else if (mode === 'carry') {
			// Tall, high in the knee, eyes half shut, and showing you what he has got.
			p.bend = -0.45
			p.dip = 0.14 - 0.09 * sin(2 * me.stride)
			p.rise = 0.05
			p.wince = 0.5
			p.askew = 0.2 * sin(me.stride)
			p.late = 0.4
			if (plan.gait === 'prance') p.turn = look(toYou, 0.6)
		} else if (mode === 'offer') {
			const tease = plan.offer === 'tease' ? bump((age - 0.42) / 0.75) : 0
			p.bend = -0.35 + 0.2 * tease
			p.dip = 0.16
			p.daze = 0.5 * (1 - tease)
			p.turn = 0.9 * tease * plan.side
			p.scowl = 0.6 * tease
		} else if (mode === 'lay' || mode === 'park') {
			const k = easeOver(age, 0, 0.3)
			p.bend = 0.85 * k
			p.z = 1
			p.dip = 0.45 * k
			p.jaw = grip + 0.4 * easeOver(age, 0.34, 0.08)
		} else if (mode === 'wait' || mode === 'ready') {
			const at = mode === 'wait' ? watching : null
			p.z = 1
			p.bend = 0.66
			p.jaw = 0.1
			p.daze = 0.4
			p.dip = at ? 0.7 * down(0.14, 1) : -0.3
			p.turn = at ? look(toBall, 0.8) : look(toYou, 0.8)
			// It is all he can do to keep still. The tail end of him can't.
			const itch = max(0, sin(age * 2.3 - 0.6)) ** 2
			p.askew = 0.17 * itch * sin(age * 25)
			p.late = 0.5 * itch * sin(age * 25 + 1)
			if (at && age > 3.2) {
				// One look at you, in case you had not seen it.
				const ask = bump((age - 3.2) / 0.9)
				p.turn = look(toYou, 0.8) * (ask > 0 ? 1 : 0) + p.turn * (ask > 0 ? 0 : 1)
				p.dip -= 0.55 * ask
				p.daze = max(p.daze, ask)
			}
			if (!at) {
				p.daze = age < 0.35 ? 1 : 0.35
				p.rise = 0.05 * abs(sin(age * 9)) * itch
			}
			// Hoping gets heavier.
			if (mode === 'ready') p.bend += 0.2 * easeOver(age, F.ready - 2, 1.5)
		} else if (mode === 'dart') {
			const off = age > F.flinch
			p.turn = off ? 0 : -1.2 * feint
			p.z = off ? 1 : 0
			p.bend = off ? 0.6 : -0.5
			p.daze = off ? 0.4 : 1
			p.jaw = off ? 0.4 : 0.1
			p.late = 0.6
		} else if (mode === 'doubt') {
			// All brakes, then stock still, side on to you, with only the head coming round.
			const skid = 1 - easeOver(age, 0.26, 0.12)
			p.heels = skid
			p.z = -1
			p.bend = 0.5 * skid
			p.late = 0.8 * skid * sin(age * 26)
			p.jaw = 0.45 * skid + 0.02
			p.daze = 1
			p.dip = 0.3 * skid
			p.turn = age < 0.42 ? 0 : look(toYou, 1.5)
		} else if (mode === 'poise') {
			// Mouth shut, eyes half shut, and something of interest elsewhere.
			p.z = 1
			p.bend = 0.35
			p.rise = 0.05
			p.dip = 0.2
			p.wince = 0.5
			p.scowl = 0.6
			p.jaw = 0.02
			p.turn = look(toYou + 0.7 * feint * bump(age / F.poise), 1.2)
		} else if (mode === 'look') {
			p.daze = 1
			p.heels = 0.8 * (1 - easeOver(age, 0.3, 0.2))
			p.bend = -0.3
			p.dip = age < 0.62 ? 0.3 : -0.1
			p.turn = age < 0.62 ? look(toBall, 1.2) : look(toYou, 1)
		} else if (mode === 'edge') {
			p.z = 1
			p.bend = 0.3
			p.jaw = 0.34
			p.late = 0.6
		} else if (mode === 'teeter') {
			// Toes over, everything else trying to stay.
			const sway = exp(-age * 2.4)
			p.heels = 0.9 * sway
			p.z = 1
			p.bend = 0.55 * sin(age * 17) * sway
			p.askew = 0.55 * sin(age * 21 + 0.7) * sway
			p.late = sin(age * 24) * sway
			p.daze = 1
			p.jaw = 0.5 * sway
		} else if (mode === 'peer') {
			p.z = 1
			p.bend = 0.6
			p.dip = 0.36
			p.turn = 0.2 * sin(age * 4)
			p.daze = 0.4
			p.jaw = 0.12
		} else if (mode === 'ask') {
			p.bend = 0.16
			p.askew = 0.4 * easeOver(age, 0.15, 0.25)
			p.late = 0.45
			p.daze = 0.75
			p.turn = look(toYou, 1)
			p.jaw = 0.02
		} else if (mode === 'drag') {
			p.heels = 1
			p.pull = 1
			p.z = -1
			p.bend = 0.5
			p.dip = 0.62
			p.wince = age < 0.2 ? 0 : 0.6
			p.scowl = 1
			p.askew = 0.25 * sin(age * 33)
			p.late = 0.7
			p.jaw = 0.2
		} else if (mode === 'plop') {
			p.heels = 1
			p.bend = 0.6
			p.dip = 0.3
			p.daze = 1
			p.jaw = 0.5
			p.late = 0.9 * sin(age * 28)
		} else if (mode === 'sit') {
			// Down on his seat with his feet in front of him, and nothing between his teeth.
			const up = easeOver(age, F.sit - 0.3, 0.3)
			p.heels = 1 - up
			p.bend = 0.95 - 0.3 * up
			p.rise = -0.24 * (1 - up)
			p.daze = 1
			p.turn = look(toYou, 0.8)
			p.dip = 0.22
			p.jaw = age < 0.75 ? 0.3 : 0.02
			p.wince = bump((age - 0.62) / 0.16) + bump((age - 0.9) / 0.16)
			p.late = 0.5 * sin(age * 20) * exp(-age * 3)
		} else if (mode === 'home') {
			p.scowl = 0.5
			p.jaw = 0.08
		} else if (mode === 'recall') {
			p.scowl = 0.8
			p.z = 1
			p.bend = 0.25
		}
		return p
	}

	function settle(dt, you) {
		const p = want(you)
		for (const key in rest) {
			const rate = quick[key] ?? 20
			now[key] += (p[key] - now[key]) * (1 - exp(-rate * dt))
		}
		if (mode === 'recall') me.hop = 0.9 * bump(age / F.recall)
		else if (mode === 'got') me.hop = 0.28 * bump((age - 0.05) / 0.3)
		else if (mode === 'notice') me.hop = 0.14 * bump(age / 0.2)
		else me.hop *= exp(-20 * dt)
	}

	return {
		me,
		cues,
		// Let `dt` go by. The sums he moves by want small, even steps.
		step(dt, you, ball) {
			for (let left = dt; left > 1e-6; left -= 1 / 60) {
				const beat = min(left, 1 / 60)
				live(beat, you, ball)
				settle(beat, you)
				if (freed) break
			}
			return freed
		},
		// For snapperFigure's `draw`.
		pose() {
			const { rise, coil, chomp, jaw, ...whip } = now
			const hop = abs(sin(me.stride)) * (1 - coil) * (1 - now.heels)
			return {
				stride: me.stride,
				center: snapperCenter + 0.24 * hop - 0.24 * coil + rise,
				coil,
				chomp,
				skid: 0,
				deathAge: null,
				whip: { ...whip, gape: jaw },
			}
		},
		// A Challenge: home at once, whatever he was doing.
		recall() {
			if (mode === 'rest' || mode === 'recall') return
			from = { x: me.x, z: me.z }
			vel.x = vel.z = 0
			laid = false
			go('recall')
		},
		reset() {
			Object.assign(me, { x: home.x, z: home.z, yaw: home.yaw, stride: 0, hop: 0 })
			Object.assign(now, rest)
			vel.x = vel.z = 0
			cues.length = 0
			plan = gone = freed = dealt = aim = null
			laid = false
			idleFor = Infinity
			go('rest')
		},
		get mode() {
			return mode
		},
		get age() {
			return age
		},
		get plan() {
			return plan
		},
		get laid() {
			return laid && mode === 'wait'
		},
		get holding() {
			return HOLDING.has(mode)
		},
		// The ball stays out for him while he is after it, and for a while when he has laid it down.
		get keeps() {
			return HOLDING.has(mode) || CHASING.has(mode) || (laid && mode === 'wait' && age < F.stare)
		},
	}
}

function sign(x) {
	return x < 0 ? -1 : 1
}
