import T from '../tune.js'
import { blip, onBus } from '../../../core/audio.js'
import { BEATS, empty, pose, receiver, robbed, struck, swallower } from './jar-pipe-acting.js'
import { jarActs } from './jar-acting.js'
import { GULP, SPIT, jarVoice } from './jar-voice.js'
import { clamp, ease, wrap } from './motion.js'
import { still, throwOf, yourBall } from './your-throw.js'

// The jars at rest in the World feel your ball. Two of them, on Levels 7 and 8, are joined underneath: put it
// into either and the other brings it up. From beside the one on Level 7 you see the other framed in
// Level 8's south doorway, at the head of the stair. A ball that strikes any of the rest comes off her, and she minds.
//
// The ball is yours in the simulation throughout, even between the two, so a call brings it home from there as
// from anywhere else. A clean throw at one you have not beaten yet is a Challenge instead:
// `answers(start, ball)` hears of it first and says whether she takes it for one.
//
// `sends(start)` hears of every other throw: she has somewhere to send you, and gives the ball straight back.
//
// Hook: `const pipe = jarPipe(starts, answers, say, sends)`, then `pipe(dt, sim, challenged, borrowed)` each frame once the walk has
// posed its creatures. A `dt` of 0 holds everything, `challenged` is the start now being accepted, and while
// `borrowed` the figures belong to somebody else (rail-welcome.js). `pipe.reset()` on a restart.

const JOINED = [7, 8]
const RINGS = [...JOINED, 9, 10]
export const GAP = { x: -24.5, z: 41 } // the doorway, which is as near as either can see to the other
const RISE = 5.7 // metres: over the wall between them, so that it is seen from the lower level too
const SWALLOW = { over: 0.17, in: 0.12 } // seconds up to her lip, and down
const AGAIN = 25 // seconds for which they remember the last time
const TICK = '/sfx/kept/tap--tick-005.ogg'
const CLAY = '/sfx/kept/ball-hit--impact-glass-heavy-003.ogg'
const { abs, atan2, cos, exp, hypot, max, min, sin, sqrt } = Math

// The far one has to carry. It is the only way to know where to look.
const loud = (jar, p, gain) => gain * (1 + min(3, (hypot(jar.x - p.x, jar.z - p.z) / 9) ** 2))
const noises = {
	gulp: (jar, p) => jarVoice(GULP, jar, p, 0.9, 0.65),
	jolt: (jar, p) => jarVoice(TICK, jar, p, loud(jar, p, 0.8), 0.6),
	burp: (jar, p) => jarVoice(SPIT, jar, p, loud(jar, p, 1), 0.62),
	empty: (jar, p) => jarVoice(SPIT, jar, p, loud(jar, p, 0.4), 0.6),
	bump: (jar, p) => jarVoice(CLAY, jar, p, loud(jar, p, 0.5), 0.8),
	struck: (jar, p) => jarVoice(CLAY, jar, p, 0.5, 1),
	// Five bubbles, each a little nearer to the other jar.
	gurgle(from, p, to) {
		for (let i = 0; i < 5; i++) {
			const k = i / 4
			const dx = from.x + (to.x - from.x) * k - p.x
			const dz = from.z + (to.z - from.z) * k - p.z
			const d = max(1, hypot(dx, dz))
			const pan = clamp((0.9 * (dx * cos(p.yaw) - dz * sin(p.yaw))) / d, -0.9, 0.9)
			const spatial = { gain: 1 / (1 + (d / 11) ** 2), pan }
			const freq = [170, 235, 150, 260, 205][i]
			const delay = i * 0.1 + (i % 2) * 0.03
			onBus('world', () =>
				blip({ spatial, delay, freq, slideTo: freq * 1.9, dur: 0.09, gain: 0.2 }),
			)
		}
	},
}

// How fast each part of her follows, per second. What is not named follows at `rest`.
const FOLLOW = { yaw: 11, lean: 13, open: 34, bow: 14, droop: 24, rest: 45 }

function restingJar(start, id) {
	const { figure, at, ground, scale, bodies } = start
	const { root } = figure
	const resting = jarActs[id]({ t: 0, windup: 0 })
	const now = pose(0)
	const tilt = { x: 0, z: 0 }
	let playing = null // { act, age, at }
	let moved = false

	const jar = {
		start,
		// Out of your way after a win, she is not in her ring.
		get x() {
			return at.x
		},
		get z() {
			return at.z
		},
		ground,
		lip: ground + figure.mouth * scale,
		r: bodies[0].r,
		bearing: (p) => atan2(p.x - at.x, p.z - at.z),
		get playing() {
			return playing
		},
		play(act, at, age = 0) {
			if (!moved) Object.assign(now, pose(root.rotation.y))
			moved = true
			playing = { act, age, at }
		},
		quit() {
			playing = null
		},
		// As the walk built her.
		restore() {
			playing = null
			if (!moved) return
			moved = false
			tilt.x = tilt.z = 0
			figure.act(resting)
			root.scale.setScalar(scale)
		},
		step(dt, you) {
			if (!moved) return
			const home = root.rotation.y
			let want = pose(home)
			if (playing) {
				playing.age += dt
				Object.assign(playing.at, { home, you })
				want = playing.act(playing.age, playing.at)
				if (playing.age > (playing.act.time ?? Infinity)) playing = null
			}
			if (dt > 0) follow(want, dt)
			if (!playing && settled(home)) return jar.restore()
			draw(home)
		},
	}

	function follow(want, dt) {
		const near = (rate) => 1 - exp(-dt * rate)
		for (const key in now) {
			if (key === 'yaw' || key === 'over' || key === 'lean') continue
			now[key] += (want[key] - now[key]) * near(FOLLOW[key] ?? FOLLOW.rest)
		}
		now.yaw += wrap(want.yaw - now.yaw) * near(FOLLOW.yaw)
		// She tips one way or another, never round by way of the side.
		tilt.x += (want.lean * sin(want.over) - tilt.x) * near(FOLLOW.lean)
		tilt.z += (want.lean * cos(want.over) - tilt.z) * near(FOLLOW.lean)
	}

	function settled(home) {
		const quiet = pose(home)
		return (
			abs(wrap(now.yaw - home)) < 0.01 &&
			hypot(tilt.x, tilt.z) < 0.002 &&
			Object.keys(now).every(
				(k) => k === 'yaw' || k === 'over' || k === 'lean' || abs(now[k] - quiet[k]) < 0.004,
			)
		)
	}

	// Botijo feels all that she does, and lets you see about half of it.
	const guarded = (rattle) => ({
		bail: 0.35 * abs(rattle),
		loose: 0,
		stretch: 0,
		open: 1 + 0.6 * (now.open - 1),
		brow: 0.35 * now.brow,
		bend: 0.6 * now.bend,
		bow: 0.6 * now.bow,
	})

	function draw(home) {
		const { squash, swell, rattle, droop } = now
		const lean = hypot(tilt.x, tilt.z)
		const toward = atan2(tilt.x, tilt.z) - home
		const hands = [-1, 1].map((side) => ({
			lift: 0.09 * abs(rattle),
			droop: droop + 0.3 * side * rattle,
		}))
		const own = id === 'botijo' ? guarded(rattle) : { hands }
		// Her squash goes on the root below, with her swell.
		figure.act({ ...now, squash: 0, spin: wrap(now.yaw - home), lean, toward, ...own })
		const wide = scale * (1 + swell + 0.6 * squash)
		root.scale.set(wide, scale * (1 + 0.4 * swell - squash), wide)
		root.position.y += now.hop
	}
	return jar
}

// The nearest the ball came to her since the last frame, if it touched her.
export function touch(ball, jar, dt) {
	const speed = hypot(ball.vx, ball.vz)
	if (hypot(speed, ball.vy) < 0.8) return null
	const x = ball.x - jar.x
	const z = ball.z - jar.z
	const back = clamp((x * ball.vx + z * ball.vz) / max(speed, 0.01) ** 2, 0, dt)
	const nx = x - ball.vx * back
	const nz = z - ball.vz * back
	const y = ball.y - ball.vy * back
	if (y < jar.ground - 0.1 || y > jar.lip + T.ballRadius) return null
	const reach = jar.r + T.ballRadius
	return hypot(nx, nz) > reach ? null : { x: nx, y, z: nz, reach, speed }
}

// Off the side it came from. Down on her lid, off whichever side is nearest.
export function rebound(ball, body, hit, t) {
	const d = max(hypot(hit.x, hit.z), 0.01)
	const speed = max(hit.speed, 0.01)
	const steep = hit.speed < 1
	Object.assign(ball, {
		x: body.x + (steep ? hit.x / d : -ball.vx / speed) * hit.reach,
		y: max(hit.y, body.ground + T.ballRadius),
		z: body.z + (steep ? hit.z / d : -ball.vz / speed) * hit.reach,
		vx: steep ? hit.x / d : ball.vx * -0.2,
		vy: 2.5,
		vz: steep ? hit.z / d : ball.vz * -0.2,
		gravity: T.ballGravity,
		bounced: true,
		turnedAt: t,
	})
}

export function jarPipe(
	starts,
	answers = () => false,
	say = (kind, ...where) => noises[kind](...where),
	sends = () => false,
) {
	const jars = RINGS.map((level) => starts.find(({ island }) => island.level === level))
		.filter(Boolean)
		.map((start) => {
			const { preset } = start.encounter.jars[0]
			return restingJar(start, T.shooters.find((s) => s.preset === preset).id)
		})
	const pair = jars.filter(({ start }) => JOINED.includes(start.island.level))
	let turn = null // one ball's journey: { from, to, ball, age, at, held, ... }
	let touched = null // the throw that has had its answer
	let last = { fake: false, beside: false, count: 0, since: Infinity }

	function hold(ball) {
		const { from, to, entry, age } = turn
		const { over, in: down } = SWALLOW
		let spot
		if (age < over) {
			const k = age / over
			const lift = 0.5 * sin(Math.PI * k * 0.5)
			spot = {
				x: entry.x + (from.x - entry.x) * k,
				y: entry.y + (from.lip - entry.y) * k + lift,
				z: entry.z + (from.z - entry.z) * k,
			}
		} else {
			const jar = age < BEATS.jolt ? from : to
			const depth = age < BEATS.jolt ? ease((age - over) / down) : 1
			const deep = jar.ground + 0.45 * (jar.lip - jar.ground)
			spot = { x: jar.x, y: jar.lip + 0.5 + (deep - jar.lip - 0.5) * depth, z: jar.z }
		}
		Object.assign(ball, spot, { vx: 0, vy: 0, vz: 0, toss: false, bounced: false, rest: 0 })
	}

	function swallow(ball, from, hit, sim) {
		const to = pair.find((jar) => jar !== from)
		const count = last.since < AGAIN ? last.count + 1 : 0
		// The first is the plain one. After that never the same twice running.
		let fake = false
		let beside = false
		if (last.since < Infinity)
			do {
				fake = Math.random() < 0.4
				beside = Math.random() < 0.4
			} while (fake === last.fake && beside === last.beside)
		last = { fake, beside, count, since: 0 }
		const burp = BEATS.burp + (fake ? BEATS.fake : 0)
		// By the fourth they both know perfectly well.
		const at = { burp, fake, hit: null, look: null, knowing: count > 2 && count % 4 !== 0 }
		const entry = { x: from.x + hit.x, y: hit.y, z: from.z + hit.z }
		turn = { from, to, ball, age: 0, held: true, beside, entry, at }
		from.play(swallower, { ...at, gap: from.bearing(GAP), side: 1 })
		to.play(receiver, { ...at, gap: to.bearing(GAP), side: -1 })
		hold(ball)
		say('gulp', from, sim.player)
	}

	// Up, and out of sight over the lintel if you stand too close.
	function burp({ to, ball, beside }, sim) {
		const vy = sqrt(2 * T.ballGravity * RISE)
		const you = to.bearing(sim.player) + (Math.random() - 0.5) * 0.8
		const drift = beside ? 0.7 : 0
		Object.assign(ball, {
			x: to.x,
			y: to.lip + 0.25,
			z: to.z,
			vx: drift * sin(you),
			vy,
			vz: drift * cos(you),
			gravity: T.ballGravity,
			toss: false,
			bounced: true,
			rest: 0,
			turnedAt: sim.t,
		})
		turn.held = false
	}

	// What goes up. It comes off her head and rolls your way.
	function bump({ to, ball, at }, sim) {
		if (ball.vy >= 0 || ball.y > to.lip + T.ballRadius) return
		if (hypot(ball.x - to.x, ball.z - to.z) > 0.3) return
		if (ball.y < to.lip - 0.6) return
		const you = to.bearing(sim.player)
		Object.assign(ball, {
			y: to.lip + T.ballRadius,
			vx: 1.9 * sin(you),
			vy: 3,
			vz: 1.9 * cos(you),
			turnedAt: sim.t,
		})
		at.hit = turn.age
		at.look = turn.age + BEATS.stare
		say('bump', to, sim.player)
	}

	function journey(dt, sim) {
		const { from, to, ball, at } = turn
		const was = turn.age
		turn.age += dt
		const reached = (t) => was < t && turn.age >= t
		const mine = !ball.gone && sim.balls.includes(ball) && still(touched, ball)
		if (turn.held && !mine) {
			// Called home out of the middle of it.
			from.play(robbed, {})
			if (turn.age > BEATS.jolt) {
				to.play(empty, {})
				say('empty', to, sim.player)
			} else to.quit()
			turn = null
			return
		}
		if (reached(BEATS.through)) say('gurgle', from, sim.player, to)
		if (reached(BEATS.jolt)) say('jolt', to, sim.player)
		if (reached(at.burp)) {
			burp(turn, sim)
			say('burp', to, sim.player)
		} else if (turn.held) hold(ball)
		else if (mine && at.hit === null && turn.age < at.burp + BEATS.spared) {
			ball.rest = 0 // in the air she sent it up into, it is not yet a spent ball
			bump(turn, sim)
		}
		if (at.look === null && turn.age > at.burp + BEATS.spared) at.look = turn.age
		for (const jar of [from, to])
			if (jar.playing) Object.assign(jar.playing.at, { hit: at.hit, look: at.look })
		if (at.look !== null && turn.age > at.look + BEATS.done) {
			from.quit()
			to.quit()
			turn = null
		}
	}

	function feel(dt, sim) {
		const ball = yourBall(sim.balls)
		if (!ball || still(touched, ball)) return
		for (const jar of jars) {
			const hit = touch(ball, jar, dt)
			if (!hit) continue
			touched = throwOf(ball)
			if (!answers(jar.start, ball) && !sends(jar.start) && pair.includes(jar))
				return swallow(ball, jar, hit, sim)
			const push = atan2(ball.vx, ball.vz)
			rebound(ball, jar, hit, sim.t)
			jar.play(struck, { push })
			say('struck', jar, sim.player)
			return
		}
	}

	// Whatever is under way is over, and the ball is out on the floor beside whoever had it.
	// The one who takes your throw for a Challenge feels it out until she sets off.
	function drop(sim, challenged) {
		if (turn?.held && sim?.balls.includes(turn.ball) && !turn.ball.gone) {
			const { from, ball } = turn
			const you = from.bearing(sim.player)
			Object.assign(ball, {
				x: from.x + sin(you) * (from.r + 0.2),
				y: from.lip,
				z: from.z + cos(you) * (from.r + 0.2),
				vx: sin(you),
				vy: 1.5,
				vz: cos(you),
				gravity: T.ballGravity,
				bounced: true,
				turnedAt: sim.t,
			})
		}
		turn = null
		for (const jar of jars)
			if (jar.start !== challenged || jar.start.astray || jar.playing?.act !== struck) jar.quit()
	}

	const frame = (dt, sim, challenged, borrowed) => {
		if (borrowed) {
			drop(sim)
			for (const jar of jars) jar.restore()
			return
		}
		const step = min(dt, 1 / 20)
		if (step > 0) {
			last.since += step
			if (challenged) drop(sim, challenged)
			else {
				feel(step, sim)
				if (turn) journey(step, sim)
			}
		}
		for (const jar of jars) jar.step(step, jar.bearing(sim.player))
	}
	frame.reset = () => {
		drop(null)
		touched = null
		last = { fake: false, beside: false, count: 0, since: Infinity }
		for (const jar of jars) jar.restore()
	}
	frame.state = () => turn && { ...turn, from: turn.from.start.island.level }
	frame.jars = jars
	// Your ball has her attention.
	frame.minds = (start) => jars.some((jar) => jar.start === start && !!jar.playing)
	return frame
}
