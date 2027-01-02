import * as THREE from 'three'
import { playSound } from '../sound-uses.js'
import { bellFigure, CROWN, FOOT } from './little-bell-figure.js'
import { ease, wrap } from './motion.js'
import { still, throwOf } from './your-throw.js'
import T from '../tune.js'

// A little bell that strayed from Carillon's choir and now lives in the Sluice (level 6) on the
// archipelago walk. It believes it hides well. It doesn't: every few seconds it pads out to look
// round, and it cannot run a step without jingling. Spot it and it freezes, then skitters off to
// another nook, a little slower each time, until it runs out of nooks and hides in plain sight,
// eyes to the wall, waiting to be tagged. Reach it and it swings and rings properly, a ring of
// sound rolling out over the paving the way its old master's toll does, and once you wander off
// it runs to hide again.
//
// Send a ball close past it and it ducks, and the duck makes it jingle. Then it stands bolt upright and
// perfectly still, as if that had been some other bell. The small one, once freed, sees this and does
// the same a beat late, without a sound.
//
// Alone, it calls now and then, low and a little lost. Out on the lookout a smaller one, shut in a
// cage, answers faintly. Stand on the lookout's plate and the cage opens: the small one goes still,
// calls out, and both hurry to meet, too fast to stop cleanly, so they clink, lean together and
// settle. From then on the small one follows the big one about, and the big one looks back for it.
// Tag the big one and the small one tries to ring along. It takes three swings to learn the part:
// late, closer, together. After that it keeps time for the rest of the walk.
//
// Its body is in little-bell-figure.js. The captive is a second `littleBell`, given a `cage` and a
// `leader`; `release()` opens it.

const LEVEL = 6
const RADIUS = 0.34 // how close it keeps to stone
const CATCH = 1.05
const NOTICE = 7.5 // sees you this far off with a clear line
const HEARS = 2.6 // and knows you are there this close, line or not
const SPEEDS = [4.1, 3.4, 2.7] // per flight, slower as it tires; the player walks at 4.55
const STARTLE = 0.62
const STEP = 0.17 // m per footfall
const HOME = 0 // the nook behind the head wall, on the lookout's plate
const HOMEWARD = 3.0 // its pace there after a won fight, slow enough to be heard all the way
const SETTLE = 6 // seconds it trusts its nook after getting home, whoever is looking
// The reunion, in seconds and metres.
const CALLS = [9, 13] // between the lonely calls
const ANSWER = 0.9 // before the faint answer from the cage
const WAKE = 0.4 // the captive's still moment when the cage door sinks, before it calls out
const KNOW = 0.5 // the beat of recognition, both of them, before they run
const HURRY = [4.4, 3.8] // the big one's pace and the small one's
const TOUCH = 0.56 // centre to centre: they meet here, a touch too fast to stop
const CLINK = 0.28
const LEAN = 1.9
const BEHIND = 0.75 // how far the small one keeps behind, once together
const SMALL = 0.82 // of the big one's size
const BEAT = 0.55 // seconds to a swing when tagged
// The small one's part, by how many swings it has tried: how late the next one comes, and how it
// carries itself meanwhile, leaning forward or back and standing short or tall.
const PART = [
	{ late: 0.26, lean: 0.16, tall: 1 }, // bent close, studying the big one
	{ late: 0.13, lean: 0.22, tall: 0.94 }, // that was late: it ducks its head
	{ late: 0, lean: 0.04, tall: 1 }, // nearly: it straightens and turns to face out as well
	{ late: 0, lean: -0.14, tall: 1.05 }, // it has it, and stands as tall as it can
]
const CHIME = 0.42 // the small one's swing, done before its next is due
const SAVOUR = 1.2 // and how long it holds its bearing after one
// A ball close by, in metres from its bronze to the ball's skin, and seconds from the moment it passes.
const CLOSE = 0.9
const FAST = 8 // m/s: a slower ball frightens nobody
const LEAP = 2 // a ball this many times further on than it could fly in a frame was carried there, not thrown
const GIRTH = 0.3
const TOP = 0.62
const DUCKED = 0.1
const SNAP = 0.3 // it catches itself
const UPRIGHT = 0.42
const HOLD = 1.6 // it breathes out
const FLINCH = 1.9
const SPILL = [
	{ at: 0.05, level: 0.5, rate: 3.1 },
	{ at: 0.14, level: 0.36, rate: 2.6 },
	{ at: 0.22, level: 0.24, rate: 3.4 },
]
const COPY = 0.38 // how late the small one ducks: the big one is already upright again
// Just inside the lookout's door, where the big one waits if the small one is still outside.
const THRESHOLD = [23.6, -8.95]

// The Sluice in its own court coordinates: two halves split by the lock cheeks, one throat between.
// Each nook faces into its corner, with `out` the way it pads when it peeks.
const NOOKS = [
	{ x: 33.9, z: -9.0, face: 0.8, out: [-1, -0.6] }, // behind the low head wall, on the lookout's plate
	{ x: 33.9, z: -23.2, face: 2.4, out: [-0.7, 1] }, // behind the tail
	{ x: 22.6, z: -17.4, face: -0.8, out: [1, -0.4] }, // under the west lock cheek
	{ x: 22.6, z: -8.6, face: -0.8, out: [1, -0.5] }, // the south-west corner
]
const WAYPOINTS = [
	[27.5, -14.3],
	[27.5, -17.7],
	[33.6, -13.0],
	[31.9, -19.2],
	[26.5, -21.5],
]

// How close a walk from a to b comes to (px, pz).
const passes = ([ax, az], [bx, bz], px, pz) => {
	const dx = bx - ax,
		dz = bz - az
	const k = THREE.MathUtils.clamp(
		((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1),
		0,
		1,
	)
	return Math.hypot(ax + dx * k - px, az + dz * k - pz)
}
const turn = (from, to, k) => from + wrap(to - from) * k

export function littleBell(
	scene,
	archipelago,
	signal,
	{ cage = null, leader = null, freed = false } = {},
) {
	const captive = !!cage
	const radius = captive ? RADIUS * SMALL : RADIUS
	const island = archipelago.islands.find((i) => i.level === LEVEL)
	const { offset } = island
	const floorY = offset.y

	// The stone it hides behind and walks round, from the shared collider, in court coordinates.
	const stone = archipelago.architecture.stonework
		.filter(
			(o) =>
				o.height > floorY + 0.3 &&
				o.bottom < floorY + 0.6 &&
				Math.abs(o.x - offset.x - 28.5) < 8.5 + o.halfX &&
				Math.abs(o.z - offset.z + 16) < 9.5 + o.halfZ,
		)
		.map((o) => ({
			x: o.x - offset.x,
			z: o.z - offset.z,
			halfX: o.halfX,
			halfZ: o.halfZ,
			top: o.height,
		}))

	// Does the segment a→b miss every box grown by `pad`? A 2D slab test. Stone that ends below `over`
	// is not in the way.
	function clear(ax, az, bx, bz, pad = 0, over = -Infinity) {
		const dx = bx - ax,
			dz = bz - az
		for (const o of stone) {
			if (o.top < over) continue
			let t0 = 0,
				t1 = 1
			for (const [p, d, c, h] of [
				[ax, dx, o.x, o.halfX + pad],
				[az, dz, o.z, o.halfZ + pad],
			]) {
				if (Math.abs(d) < 1e-9) {
					if (Math.abs(p - c) > h) {
						t0 = 2
						break
					}
					continue
				}
				let u = (c - h - p) / d,
					v = (c + h - p) / d
				if (u > v) [u, v] = [v, u]
				t0 = Math.max(t0, u)
				t1 = Math.min(t1, v)
				if (t0 > t1) break
			}
			if (t0 <= t1) return false
		}
		return true
	}

	// The shortest walk from where it stands to every nook, round the stone through the waypoints.
	const marks = [...NOOKS.map((n) => [n.x, n.z]), ...WAYPOINTS]
	function routes(x, z) {
		const nodes = [[x, z], ...marks]
		const { dist, prev } = shortest(nodes)
		return NOOKS.map((_, to) => {
			const path = []
			for (let i = to + 1; i >= 0; i = prev[i]) path.unshift(nodes[i])
			return { path: path[0] === nodes[0] ? path : null, length: dist[to + 1] }
		})
	}
	// The shortest walk to any open point, as a path of {x, z}.
	function routeTo(x, z, tx, tz) {
		const nodes = [[x, z], ...marks, [tx, tz]]
		const { prev } = clear(x, z, tx, tz, RADIUS)
			? { prev: nodes.map((_, i) => (i === nodes.length - 1 ? 0 : -1)) }
			: shortest(nodes)
		const way = []
		for (let i = nodes.length - 1; i >= 0; i = prev[i]) way.unshift(nodes[i])
		return (way[0] === nodes[0] ? way : [nodes[0], nodes.at(-1)]).map(([x, z]) => ({ x, z }))
	}
	function shortest(nodes) {
		const dist = nodes.map(() => Infinity)
		const prev = nodes.map(() => -1)
		const done = new Set()
		dist[0] = 0
		while (done.size < nodes.length) {
			let i = -1
			for (let j = 0; j < nodes.length; j++) if (!done.has(j) && (i < 0 || dist[j] < dist[i])) i = j
			if (!Number.isFinite(dist[i])) break
			done.add(i)
			for (let j = 0; j < nodes.length; j++) {
				if (done.has(j)) continue
				const [ax, az] = nodes[i],
					[bx, bz] = nodes[j]
				if (!clear(ax, az, bx, bz, RADIUS)) continue
				const d = dist[i] + Math.hypot(bx - ax, bz - az)
				if (d < dist[j]) {
					dist[j] = d
					prev[j] = i
				}
			}
		}
		return { dist, prev }
	}

	const figure = bellFigure()
	const { root, body, clapper, eyes, feet, shadow } = figure
	root.scale.setScalar(captive ? SMALL : 1)
	scene.add(root)
	const ring = figure.part(new THREE.RingGeometry(0.9, 1, 64), 'yours', scene, 0, 0.03, 0, true)
	ring.rotation.x = -Math.PI / 2
	ring.visible = false

	// What it is doing: hiding, peeking, startled, running, found, ringing, pleased or flinched.
	const first = NOOKS[3] // the corner you see first through the west door, of course
	const bell = captive
		? { x: cage.x, z: cage.z, yaw: Math.PI, nook: -1 } // looking out towards the door
		: { x: first.x, z: first.z, yaw: first.face, nook: 3 }
	let mode = captive ? 'caged' : 'hiding'
	let age = 0
	let t = 0
	let flights = 0
	let path = []
	let speed = SPEEDS[0]
	let stride = 0
	let nextPeek = 4
	let nextJingle = 0
	let rings = 0
	let ringAt = 0
	let lean = 0
	let shy = 0 // no tagging it again until it has had a head start
	let homeward = false // a won fight sends it scurrying to its favourite nook
	let settling = false // on its way there
	let calm = 0 // and once there it sits tight until this time, seen or not
	let partner = null // the other bell, once they have found each other
	let calls = 0 // the lonely calls so far, which the captive listens for
	let nextCall = 5
	let callAt = -10
	let heardCalls = 0
	let answerAt = Infinity
	let outside = captive // the small one, until it is through the lookout's door
	let reroute = 0
	let gap = Infinity // to the partner
	let toward = 0
	let glance = 0
	let learned = 0 // swings the small one has tried, up to knowing its part
	let joined = 0 // the big one's swings it has answered or let pass, this tag
	let joinAt = -10
	let listening = false // the big one is ringing
	let tall = 1
	const passing = new WeakMap() // where each ball was a frame ago
	let flinches = 0
	let copied = 0 // those of the big one's that the small one has seen
	let copyAt = Infinity
	let resume = null // what the flinch broke into
	let spilt = 0
	let tilt = 0 // and the way it tips, from the ball
	let planted = 0 // its lip keeps its place on the floor while it ducks
	let drawn = { hop: 0, swing: 0, squash: 1, tongue: 0 }
	let from = drawn
	const heard = { gain: 0, pan: 0 }
	const eye = new THREE.Vector3()
	const right = new THREE.Vector3()

	function set(next) {
		mode = next
		age = 0
	}
	function runTo(nook, pace) {
		const route = routes(bell.x, bell.z)[nook]
		path = (route.path ?? [[bell.x, bell.z]]).map(([x, z]) => ({ x, z }))
		bell.nook = nook
		speed = pace
		set('running')
	}
	// The nook furthest from you that it can reach without running past you, or -1 if cornered.
	function flee(px, pz) {
		const ways = routes(bell.x, bell.z)
		let best = -1,
			score = -Infinity
		for (let i = 0; i < NOOKS.length; i++) {
			if (Math.hypot(NOOKS[i].x - bell.x, NOOKS[i].z - bell.z) < 1) continue
			const n = NOOKS[i]
			const away = Math.hypot(n.x - px, n.z - pz)
			const route = ways[i]
			if (!route.path || route.path.length < 2) continue
			// Never past you: cornered, it would rather hide in plain sight.
			const [[ax, az], [bx, bz]] = route.path
			const toward = (bx - ax) * (px - ax) + (bz - az) * (pz - az) > 0
			const blocked = route.path.some(
				(b, k) => k && (k > 1 || toward) && passes(route.path[k - 1], b, px, pz) < 1.5,
			)
			if (blocked) continue
			const s = away - 0.35 * route.length
			if (s > score) {
				score = s
				best = i
			}
		}
		return best
	}

	function jingle(level, rate) {
		if (!heard.gain) return
		playSound('little-bell.voice', {
			rate: rate * (captive ? 1.3 : 1),
			rateJitter: 0.25,
			spatial: { gain: level * heard.gain, pan: heard.pan },
		})
	}

	// The side, 1 or -1, on which a ball has just gone close past it without touching, or 0.
	function missedBy(balls, dt) {
		let side = 0
		const cx = bell.x + offset.x,
			cy = floorY + TOP / 2,
			cz = bell.z + offset.z
		for (const ball of balls) {
			const was = passing.get(ball)
			const { x, y, z } = ball
			const known = still(was?.flight, ball)
			const now = { flight: known ? was.flight : throwOf(ball), x, y, z, done: known && was.done }
			passing.set(ball, now)
			if (!known || now.done || ball.gone) continue
			const dx = x - was.x,
				dy = y - was.y,
				dz = z - was.z
			const length = dx * dx + dy * dy + dz * dz
			const speed = Math.hypot(ball.vx, ball.vy, ball.vz)
			if (!length || length > (LEAP * Math.max(speed, T.throwSpeed) * dt) ** 2) continue
			const k = ((cx - was.x) * dx + (cy - was.y) * dy + (cz - was.z) * dz) / length
			if (k >= 1) continue // still on its way
			const u = Math.max(0, k)
			const ox = was.x + dx * u - cx,
				oz = was.z + dz * u - cz,
				high = was.y + dy * u
			const over = high - THREE.MathUtils.clamp(high, floorY, floorY + TOP)
			const gap = Math.hypot(ox, oz, over) - GIRTH - T.ballRadius
			if (gap > CLOSE) continue
			// Once a throw, and one that struck it on the way in is no miss on the way out. Its corners
			// send most misses back through it off the wall, so after a bounce even a touch is a miss.
			now.done = true
			if ((gap < 0 && !ball.bounced) || speed < FAST) continue
			if (!clear(bell.x + ox, bell.z + oz, bell.x, bell.z, 0, high)) continue
			side = ox * Math.cos(bell.yaw) - oz * Math.sin(bell.yaw) < 0 ? -1 : 1
		}
		return side
	}
	function flinch(side) {
		if (mode !== 'flinched') resume = { mode, age }
		flinches++
		from = drawn
		tilt = side * 0.16
		spilt = 0
		set('flinched')
	}
	// Ducked, then upright, then whatever it was doing before.
	function flinching() {
		while (!captive && age > SPILL[spilt]?.at) {
			const { level, rate } = SPILL[spilt++]
			jingle(level, rate)
		}
		if (age > FLINCH) ({ mode, age } = resume)
	}

	// Walk along `path`; true once there.
	function patter(dt) {
		let left = speed * dt
		while (left > 0 && path.length > 1) {
			const [, to] = path
			const dx = to.x - bell.x,
				dz = to.z - bell.z
			const d = Math.hypot(dx, dz)
			if (d <= left) {
				bell.x = to.x
				bell.z = to.z
				path.shift()
				left -= d
			} else {
				bell.x += (dx / d) * left
				bell.z += (dz / d) * left
				bell.yaw = turn(bell.yaw, Math.atan2(dx, dz), 1 - Math.exp(-18 * dt))
				left = 0
			}
		}
		stride += (speed * dt) / STEP
		nextJingle -= dt
		if (nextJingle <= 0) {
			nextJingle = 0.1 + Math.random() * 0.05
			jingle(0.16, 3.1)
		}
		return path.length <= 1
	}

	function step(dt, player, missed) {
		t += dt
		age += dt
		const near = player && Math.abs(player.y - floorY) < 1.2
		const px = near ? player.x - offset.x : Infinity
		const pz = near ? player.z - offset.z : Infinity
		const far = Math.hypot(px - bell.x, pz - bell.z)
		const facing = Math.atan2(px - bell.x, pz - bell.z)
		const seen = near && (far < HEARS || (far < NOTICE && clear(px, pz, bell.x, bell.z)))
		const restless = !captive && /^(hiding|peeking|running|flinched)$/.test(mode)
		if (near && far < CATCH && t > shy && (restless || mode === 'startled' || mode === 'found')) {
			set('ringing')
			settling = false
			rings = 0
			ringAt = 0
		}

		if (
			missed &&
			!captive &&
			/^(hiding|peeking|startled|running|found|pleased|flinched)$/.test(mode)
		)
			flinch(missed)

		if (partner) {
			const o = partner.state()
			const [tx, tz] = o.outside && !captive ? THRESHOLD : [o.x, o.z]
			gap = Math.hypot(o.x - bell.x, o.z - bell.z)
			toward = Math.atan2(tx - bell.x, tz - bell.z)
			if (reunion(dt, o, tx, tz)) return
		}
		if (captive) return caged(dt, near, far, facing)
		// Alone, a low call now and then, wherever it hides.
		if (!partner && heard.gain && t > nextCall && /hiding|peeking|found/.test(mode)) {
			calls++
			callAt = t
			nextCall = t + CALLS[0] + Math.random() * (CALLS[1] - CALLS[0])
			jingle(0.24, 0.95)
		}

		if (homeward) {
			homeward = false
			settling = true
			flights = 0
			runTo(HOME, HOMEWARD)
		}
		if (mode === 'flinched') return flinching()
		const wary = t > calm

		if (mode === 'hiding') {
			const n = NOOKS[bell.nook]
			bell.yaw = turn(bell.yaw, n.face, 1 - Math.exp(-6 * dt))
			if (seen && wary && age > 0.3) set(flights >= SPEEDS.length ? 'found' : 'startled')
			else if (age > nextPeek && near && far < 22) {
				path = [
					{ x: bell.x, z: bell.z },
					{ x: n.x + n.out[0] * 0.9, z: n.z + n.out[1] * 0.9 },
				]
				speed = 1.4
				set('peeking')
			}
		} else if (mode === 'peeking') {
			// Out a few steps, a look left and right, and back in, jingling both ways.
			const n = NOOKS[bell.nook]
			if (path.length > 1) patter(dt)
			else if (age < 2.4) {
				const look = Math.atan2(n.out[0], n.out[1]) + Math.sin(age * 3.2) * 0.9
				bell.yaw = turn(bell.yaw, look, 1 - Math.exp(-12 * dt))
				if (seen && wary) set(flights >= SPEEDS.length ? 'found' : 'startled')
			} else if (age >= 2.4) {
				path = [
					{ x: bell.x, z: bell.z },
					{ x: n.x, z: n.z },
				]
				if (patter(dt)) {
					set('hiding')
					nextPeek = 5 + Math.random() * 4
				}
			}
		} else if (mode === 'startled') {
			// Caught in the open: it snaps round to look at you, hops, and holds very still.
			bell.yaw = turn(bell.yaw, facing, 1 - Math.exp(-30 * dt))
			if (age > STARTLE) {
				const nook = flee(px, pz)
				if (nook < 0) set('found')
				else runTo(nook, SPEEDS[Math.min(flights, SPEEDS.length - 1)])
				flights++
			}
		} else if (mode === 'running') {
			// Together, it slows and looks back whenever the small one falls behind.
			const pace = speed
			if (partner && gap > 1.7) speed *= 0.5
			const there = patter(dt)
			speed = pace
			if (there) {
				set('hiding')
				nextPeek = 4 + Math.random() * 3
				if (settling) calm = t + SETTLE
				settling = false
			}
		} else if (mode === 'found') {
			// Out of nooks, it hides in plain sight: back to you, eyes to the wall, feet and clapper
			// in full view, bouncing while it waits to be tagged and peeking over its shoulder.
			const peek = Math.sin(age * 1.9) > 0.85
			bell.yaw = turn(bell.yaw, facing + (peek ? 2.2 : Math.PI), 1 - Math.exp(-(peek ? 9 : 5) * dt))
			if (!near || far > 12) set('hiding')
		} else if (mode === 'ringing') {
			// Three full swings from the crown, each a true note of the old bronze and a ring on the paving.
			bell.yaw = turn(bell.yaw, facing, 1 - Math.exp(-8 * dt))
			const swing = Math.floor(age / BEAT)
			if (swing > rings && rings < 3) {
				rings++
				ringAt = t
				jingle(0.55 - rings * 0.1, 1.25 + rings * 0.15)
			}
			if (age > 2.1) set('pleased')
		} else if (mode === 'pleased') {
			// It rocks on its feet and watches you go. Once you have, it runs to hide for another round.
			bell.yaw = turn(bell.yaw, facing, 1 - Math.exp(-4 * dt))
			if (!near || far > 5.5) {
				flights = 0
				shy = t + 1.5
				const nook = flee(px, pz)
				if (nook >= 0) runTo(nook, 2.2)
			}
		}
	}

	// The captive in its cage: it looks out towards the door, droops, and answers the big one's calls.
	function caged(dt, near, far, facing) {
		if (mode !== 'caged') return
		const called = leader.state().calls
		if (called > heardCalls) {
			heardCalls = called
			answerAt = t + ANSWER + Math.random() * 0.3
		}
		if (t > answerAt) {
			answerAt = Infinity
			callAt = t
			jingle(0.2, 0.95)
		}
		const watching = near && far < 6
		bell.yaw = turn(bell.yaw, watching ? facing : Math.PI, 1 - Math.exp(-(watching ? 5 : 2) * dt))
	}

	// Recognition, the run to meet, the clink, the lean, and after it the small one at the big
	// one's heels. True while that owns this step.
	function reunion(dt, other, tx, tz) {
		if (mode === 'waking') {
			// The cage door sinks; a held breath, then a call out to the court.
			if (age > WAKE) {
				jingle(0.45, 1.05)
				callAt = t
				leader.meet(update)
				set('knowing')
			}
		} else if (mode === 'knowing') {
			bell.yaw = turn(bell.yaw, toward, 1 - Math.exp(-14 * dt))
			if (age > KNOW) {
				path = captive ? exitPath() : routeTo(bell.x, bell.z, tx, tz)
				reroute = 0.25
				speed = HURRY[captive ? 1 : 0]
				set('hurrying')
			}
		} else if (mode === 'hurrying') {
			if (gap < TOUCH && !other.outside === !outside) {
				// Too fast to stop: they knock together, and the big one rings with it.
				if (!captive) jingle(0.4, 2.3)
				set('clink')
				return true
			}
			reroute -= dt
			if (!(captive && outside) && reroute <= 0) {
				reroute = 0.25
				path = routeTo(bell.x, bell.z, tx, tz)
			}
			if (path.length > 1) {
				if (patter(dt)) outside = false
			} else bell.yaw = turn(bell.yaw, toward, 1 - Math.exp(-10 * dt))
		} else if (mode === 'clink') {
			// A step back from the knock, still facing.
			const back = 0.35 * (1 - age / CLINK)
			bell.x -= Math.sin(toward) * back * dt
			bell.z -= Math.cos(toward) * back * dt
			bell.yaw = turn(bell.yaw, toward, 1 - Math.exp(-20 * dt))
			if (age > CLINK) set('leaning')
		} else if (mode === 'leaning') {
			bell.yaw = turn(bell.yaw, toward, 1 - Math.exp(-8 * dt))
			if (age > LEAN) {
				if (captive) set('together')
				else {
					flights = 0
					shy = t + 1.5
					set('pleased')
				}
			}
		} else if (captive && mode === 'flinched') {
			// Tag the big one and the game is up for both.
			if (other.mode === 'ringing') ({ mode, age } = resume)
			else {
				copy(other)
				flinching()
			}
		} else if (mode === 'together' && captive) {
			if (copy(other)) return true
			// Never more than a few steps behind; a little quicker the further it has fallen.
			reroute -= dt
			if (gap > BEHIND + 0.25 && reroute <= 0) {
				reroute = 0.25
				path = routeTo(bell.x, bell.z, tx, tz)
				speed = gap > 3 ? 4.6 : 3.4
			}
			if (gap <= BEHIND) path = []
			if (path.length > 1) patter(dt)
			else
				bell.yaw = turn(
					bell.yaw,
					other.mode === 'hiding' || (other.mode === 'ringing' && learned < 2) ? toward : other.yaw,
					1 - Math.exp(-4 * dt),
				)
			ringAlong(other)
		} else return false
		return true
	}
	// The small one sees the big one duck, and thinks that is what one does.
	function copy(other) {
		if (other.flinches > copied) {
			copied = other.flinches
			copyAt = t + COPY
		}
		if (other.mode !== 'flinched') copyAt = Infinity
		if (t < copyAt) return false
		copyAt = Infinity
		flinch(other.tilt)
		return true
	}
	// The small one's try at each of the big one's swings. Those that pass while it is still running
	// to catch up teach it nothing.
	function ringAlong(other) {
		listening = other.mode === 'ringing'
		if (!listening) {
			joined = 0
			return
		}
		const swing = Math.min(3, Math.floor((other.age - PART[learned].late) / BEAT))
		if (swing <= joined) return
		joined = swing
		if (path.length > 1) return
		joinAt = t
		learned = Math.min(learned + 1, PART.length - 1)
		jingle(0.18, 1.25 + swing * 0.15)
	}
	// Out of the cage, past whoever stands on the plate, through the lookout's door and just inside.
	function exitPath() {
		return [
			[bell.x, bell.z],
			[cage.x - cage.half - 0.45, cage.z],
			[22.95, -5.9],
			[23.15, -7.05],
			[23.4, -7.9],
			[23.6, -8.9],
		].map(([x, z]) => ({ x, z }))
	}

	function pose(dt) {
		const running =
			mode === 'running' ||
			((mode === 'peeking' || mode === 'hurrying' || mode === 'together') && path.length > 1)
		const calling = t - callAt < 0.9 // a call lifts its face
		const since = t - joinAt
		const bearing =
			mode === 'together' && !running && (listening || since < SAVOUR) ? PART[learned] : null
		const flinched = mode === 'flinched'
		const leanTo = flinched
			? age < SNAP
				? 0.22
				: 0
			: mode === 'clink'
				? -0.32
				: mode === 'leaning'
					? 0.24 * ease(age / 0.4)
					: mode === 'hurrying' && running
						? 0.3
						: running
							? 0.2
							: calling
								? -0.16
								: mode === 'caged'
									? 0.12 // head down
									: (bearing?.lean ?? 0)
		lean = THREE.MathUtils.damp(lean, leanTo, flinched || mode === 'clink' ? 30 : 12, dt)
		tall = THREE.MathUtils.damp(tall, bearing?.tall ?? 1, 12, dt)
		const looking = partner && !captive && mode === 'running' && gap > 1.7
		const back = wrap(toward - bell.yaw)
		glance = THREE.MathUtils.damp(glance, looking ? back * 0.8 : 0, 6, dt)
		const footfall = running ? Math.abs(Math.sin(stride * Math.PI * 0.5)) : 0
		let hop = 0.035 * footfall
		let swing = Math.sin(stride * Math.PI * 0.5) * (running ? 0.12 : 0)
		let squash = 1 + Math.sin(t * 2.1) * 0.015
		let shiver = 0
		if (mode === 'startled') {
			const k = age / STARTLE
			hop = 0.14 * Math.sin(Math.min(1, k * 3) * Math.PI)
			squash = k < 0.15 ? 1 - k * 0.8 : 1 + 0.04 * ease((k - 0.15) * 4)
			shiver = Math.sin(age * 90) * 0.02 * (k > 0.3 ? 1 : 0)
		} else if (mode === 'found') {
			hop = Math.max(0, Math.sin(age * 9)) * 0.05
			swing = Math.sin(age * 4.5) * 0.1
			squash = 1 - Math.max(0, Math.sin(age * 9)) * 0.04
		} else if (mode === 'ringing') {
			swing = Math.sin((age / BEAT) * Math.PI * 2) * 0.55 * Math.max(0, 1 - age / 2.1)
			hop = Math.abs(swing) * 0.06
		} else if (mode === 'pleased') {
			swing = Math.sin(t * 3) * 0.08
			hop = Math.max(0, Math.sin(t * 6)) * 0.02
		} else if (mode === 'hiding') {
			// Smug, it thinks: a slow tilt now and then towards the open.
			swing = Math.max(0, Math.sin(t * 0.9)) ** 6 * 0.18
		} else if (mode === 'caged') {
			// A slow, low sway; a hop to the bars when it answers.
			swing = Math.sin(t * 0.8) * 0.05
			hop = calling ? 0.06 * Math.sin(Math.min(1, (t - callAt) * 2.2) * Math.PI) : 0
		} else if (mode === 'waking') {
			shiver = Math.sin(age * 80) * 0.012
			squash = 1 - 0.05 * ease(age / WAKE)
		} else if (mode === 'knowing') {
			const k = age / KNOW
			hop = 0.12 * Math.sin(Math.min(1, k * 2.5) * Math.PI)
			squash = k < 0.2 ? 0.94 : 1 + 0.05 * Math.sin(Math.min(1, k * 2.5) * Math.PI)
		} else if (mode === 'clink') {
			swing = Math.sin((age / CLINK) * Math.PI * 3) * 0.3 * (1 - age / CLINK)
			squash = 1 - 0.07 * (1 - age / CLINK)
		} else if (mode === 'leaning') {
			// Pressed together, swaying as one.
			swing = Math.sin(t * 2.2) * 0.04
			squash = 1 + Math.sin(t * 2.2 + 1) * 0.015
		} else if (bearing) {
			if (since < CHIME) swing = Math.sin((since / BEAT) * Math.PI * 2) * 0.5 * (1 - since / CHIME)
			hop = Math.abs(swing) * 0.06
		}
		squash *= tall
		let tongue = -swing * 1.6 + (running ? Math.sin(t * 31) * 0.3 : 0)
		if (flinched) {
			const down = ease(age / DUCKED)
			const up = ease((age - SNAP) / (UPRIGHT - SNAP))
			const out = ease((age - HOLD) / (FLINCH - HOLD))
			hop = from.hop * (1 - down)
			swing = from.swing * (1 - down) + tilt * down * (1 - up)
			squash = from.squash + (0.7 - from.squash) * down + 0.36 * up - 0.06 * out
			// The clapper gives it away, until it is held.
			tongue = from.tongue * (1 - down) + Math.sin(age * 42) * 0.5 * down * (1 - up)
		}
		planted = THREE.MathUtils.damp(planted, flinched ? 1 : 0, 30, dt)
		if (calling && !flinched && mode !== 'caged')
			swing += Math.sin((t - callAt) * 9) * 0.1 * (0.9 - (t - callAt))
		root.position.set(bell.x + offset.x + shiver, floorY + hop, bell.z + offset.z)
		root.rotation.y = bell.yaw + glance
		body.rotation.set(lean, 0, swing)
		body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash))
		body.position.y = CROWN * (1 + (squash - 1) * planted)
		body.position.x = -Math.sin(swing) * body.position.y * planted
		clapper.rotation.z = tongue
		drawn = { hop, swing, squash, tongue }
		// Shut tight in the duck, then wide open, and not a blink.
		const blink = flinched
			? age < SNAP
				? 0.15
				: 1.35
			: mode === 'startled'
				? 1.5
				: t % 3.7 < 0.12
					? 0.15
					: 1
		for (const e of eyes) e.scale.y = blink
		feet.forEach((f, i) => {
			const lift = running ? Math.max(0, Math.sin(stride * Math.PI + i * Math.PI)) : 0
			f.position.y = FOOT.y + lift * 0.06 - hop
			f.position.z = FOOT.z + (running ? Math.cos(stride * Math.PI + i * Math.PI) * 0.06 : 0)
		})
		shadow.position.y = 0.022 - hop
		const r = (t - ringAt) / 0.9
		ring.visible = mode === 'ringing' || (mode === 'pleased' && r < 1)
		if (ring.visible) {
			const k = ease(r)
			ring.scale.setScalar(0.4 + k * 2.2)
			ring.visible = r < 1
			ring.position.set(bell.x + offset.x, floorY + 0.03, bell.z + offset.z)
		}
	}

	function listen(camera) {
		if (!camera) {
			heard.gain = 0
			return
		}
		eye.copy(camera.eye)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const dx = bell.x + offset.x - eye.x,
			dz = bell.z + offset.z - eye.z
		const d = Math.hypot(dx, dz, floorY + 0.4 - eye.y)
		heard.gain = d > 28 ? 0 : 1 / (1 + (d / 5) ** 2)
		heard.pan = (0.8 * (dx * right.x + dz * right.z)) / Math.max(d, 1)
	}

	signal.addEventListener(
		'abort',
		() => {
			scene.remove(root)
			scene.remove(ring)
			figure.dispose()
		},
		{ once: true },
	)

	pose(0)
	const update = (dt, player, camera, balls = []) => {
		if (!dt) return
		listen(camera)
		// A slow frame slows the bell, not the ball.
		step(Math.min(dt, 1 / 20), player, captive ? 0 : missedBy(balls, dt))
		pose(Math.min(dt, 1 / 20))
	}
	// After the Sluice's fight is won: it scurries, jingling, from wherever it was to the nook on the
	// lookout's plate, and sits tight there a while before the game goes on.
	update.goHome = () => {
		homeward = true
	}
	// The captive's cage door has sunk. True the first time.
	update.release = () => {
		if (mode !== 'caged') return false
		partner = leader
		set('waking')
		return true
	}
	// The small one has called out: a beat of recognition, then away to meet it.
	update.meet = (other) => {
		partner = other
		homeward = false
		set('knowing')
	}
	// From the cage door sinking until it is through the lookout's: the walk keeps both gates down.
	update.crossing = () => captive && outside && mode !== 'caged'
	update.befriend = (other) => {
		partner = other
	}
	// For the plates: it weighs what any bronze its size weighs. The lookout's plate lies in its nook.
	update.weight = () => ({ x: bell.x + offset.x, y: floorY, z: bell.z + offset.z, r: radius })
	update.state = () => ({
		mode,
		age,
		calls,
		outside,
		yaw: bell.yaw,
		flights,
		flinches,
		tilt: Math.sign(tilt),
		nook: bell.nook,
		x: bell.x,
		z: bell.z,
	})
	if (captive && freed) {
		// Already together, from an earlier walk: at the big one's side in its first corner.
		Object.assign(bell, { x: first.x + 0.55, z: first.z - 0.5, yaw: first.face })
		mode = 'together'
		outside = false
		partner = leader
		leader.befriend(update)
		pose(0)
	}
	return update
}
