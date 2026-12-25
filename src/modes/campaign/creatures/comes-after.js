import T from '../tune.js'
import { channelPaths } from './channel-paths.js'
import { wrap } from './motion.js'
import { seen } from './view-follow.js'
import { still, throwOf, yourBall } from './your-throw.js'

// Level 2's Gabán and Level 3's Puffer, each while his is the next fight for you to win, do not let you go by
// without a word. Miss one with a throw and he calls for the ball again. Walk off past him and he comes after you
// a few steps, once, to a place at the side of your way where you can see him, and asks there. Walk on from that
// and he leaves you alone, and is back at his place once you are not looking.
//
// The asking itself is theirs (resting-gaban.js, resting-puffer.js). This moves `start.at`, where the walk poses him
// and his fight sets off from, and sets `start.calls` for him to call out loud.
//
// Hook: `const after = comesAfter(starts, wants, ground)`, then `after(dt, sim, busy, challenged)` each frame before the creatures
// are posed. `wants(start)` says whether his fight is the next, `busy` that a Challenge is on its way and `challenged` whose it is. `after.home()`
// puts them back, before a fight and on a restart.

const { hypot, atan2, min, max, abs } = Math

const MET = 15 // metres: this near, and seen, he counts as met
const PASSING = { off: 0.6, course: 0.7, speed: 1.5 } // radians he is off your view and off your course, and m/s
const AGAIN = 0.25 // seconds between two looks for a place to run to
const PACE = 8 // m/s, which is quicker than you walk
const BERTH = 1.7 // metres he keeps from you on the way
const HELD_UP = 0.8 // seconds he waits for you to be out of his way, before he stops where he is
const LEFT = 14 // metres from you, and out of your sight, before he is back at his place
const MISS = 5 // metres from him at which a throw was meant for him

export function comesAfter(starts, wants, ground) {
	const { lineClear, fights } = ground
	const all = starts
		.filter(({ island }) => island.level === 2 || island.level === 3)
		.map((start) => ({
			start,
			home: start.at.clone(),
			met: false,
			wait: 0,
			path: null,
			trail: [], // the way he came
			came: false,
			stuck: 0,
			thrown: null,
			close: Infinity, // metres: the nearest it has been to him
			told: false,
		}))
	let paths = null
	let last = null
	const speed = { x: 0, z: 0 }

	function measure() {
		if (paths || !all.some(({ start }) => wants(start))) return
		const { home, start } = all[0]
		paths = channelPaths({ x: home.x, y: start.ground, z: home.z }, ground)
		paths.measure()
	}

	function stop(one) {
		if (!one.path) return
		one.path = one.start.running = null
		one.start.gait?.(0, false)
	}
	function goHome(one) {
		stop(one)
		one.start.returning = null
		one.start.at.copy(one.home)
		one.start.figure.root.position.copy(one.home)
	}

	function run(one, dt, player) {
		const { start } = one
		const { at } = start
		const [x, z] = one.path[0]
		const d = hypot(x - at.x, z - at.z)
		const step = min(PACE * dt, d)
		const nx = at.x + ((x - at.x) / (d || 1)) * step
		const nz = at.z + ((z - at.z) / (d || 1)) * step
		const near = hypot(nx - player.x, nz - player.z)
		if (near < BERTH && near < hypot(at.x - player.x, at.z - player.z)) {
			// You are in his way. He never treads on you.
			start.gait?.(0, false)
			if ((one.stuck += dt) > HELD_UP) arrive(one)
			return
		}
		at.x = nx
		at.z = nz
		start.figure.root.position.copy(at)
		start.running.stride += step
		if (d > 0.05) start.running.heading = atan2(x - nx || x - at.x, z - nz || z - at.z)
		start.gait?.(2.4 * start.running.stride, true, 0.5)
		if (d - step < 0.05) one.trail.push(one.path.shift())
		if (!one.path.length) arrive(one)
	}
	function arrive(one) {
		stop(one)
		one.start.calls = true
	}

	// A throw that has gone by him, or come down short, without touching him.
	function missed(one, ball) {
		const { at } = one.start
		if (!ball || ball.toss) return false
		if (!still(one.thrown, ball))
			Object.assign(one, { thrown: throwOf(ball), close: Infinity, told: false })
		if (one.told) return false
		const d = hypot(ball.x - at.x, ball.z - at.z)
		one.close = min(one.close, d)
		if (one.close > MISS || !(ball.bounced || d > one.close + 0.8)) return false
		return (one.told = true)
	}

	// The Puffer fights from his own place. Challenged away from it, he hops back the way he came.
	function goBack(one, dt) {
		const { start, home, trail } = one
		const { at } = start
		start.returning ??= { stride: 0 }
		const [x, z] = trail.at(-1) ?? [home.x, home.z]
		const d = hypot(x - at.x, z - at.z)
		const step = min(PACE * dt, d)
		if (d > step) {
			at.x += ((x - at.x) / d) * step
			at.z += ((z - at.z) / d) * step
		} else {
			at.x = x
			at.z = z
			trail.pop()
		}
		start.returning.stride += step
		if (at.distanceTo(home) < 0.02) {
			at.copy(home)
			start.returning = null
		}
		start.figure.root.position.copy(at)
	}

	const frame = (dt, sim, busy, challenged) => {
		if (!dt) return
		const { player } = sim
		if (last) {
			const k = 1 - Math.exp(-6 * dt)
			speed.x += ((player.x - last.x) / dt - speed.x) * k
			speed.z += ((player.z - last.z) / dt - speed.z) * k
		}
		last = { x: player.x, z: player.z }
		for (const one of all) {
			const { start, home } = one
			const { at } = start
			const away = at.distanceTo(home) > 0.02
			if (busy) {
				stop(one)
				if (challenged === start && !start.post && !start.aside && away) goBack(one, dt)
				else start.returning = null
				continue
			}
			if (!wants(start)) {
				if (away && !start.aside) goHome(one)
				continue
			}
			const far = hypot(player.x - at.x, player.z - at.z)
			if (abs(player.y - start.ground) > 4 && !one.path) continue
			if (far < MET + 3 && missed(one, yourBall(sim.balls))) start.calls = true
			if (one.path) {
				run(one, dt, player)
				continue
			}
			const visible = seen(player, at, start.ground, lineClear)
			if (one.came) {
				if (away && !visible && far > LEFT && !seen(player, home, start.ground, lineClear))
					goHome(one)
				continue
			}
			if (far < MET && visible) one.met = true
			if (!one.met) continue
			// He sets off as you draw level with him. Once you are by he could not get ahead of you in a few steps.
			const bearing = atan2(player.x - at.x, player.z - at.z)
			const going = atan2(-speed.x, -speed.z)
			const passing =
				hypot(speed.x, speed.z) > PASSING.speed &&
				abs(wrap(bearing - player.yaw)) > PASSING.off &&
				abs(wrap(bearing - going)) > PASSING.course
			one.wait = max(0, one.wait - dt)
			if (!passing || one.wait) continue
			one.wait = AGAIN
			measure()
			const way = paths.beside(
				{ x: at.x, y: start.ground, z: at.z },
				{ x: player.x, y: player.y, z: player.z, yaw: player.yaw, eye: T.eye },
				speed,
				PACE,
				(p) => abs(p.y - start.ground) < 0.2 && fights(start, p),
			)
			if (!way) continue // a few steps on there may be a place
			one.came = true
			one.stuck = 0
			one.path = way
			one.trail = [[home.x, home.z]]
			start.running = { heading: start.figure.root.rotation.y, stride: 0 }
		}
	}
	frame.home = () => {
		for (const one of all) {
			if (one.start.aside || !(one.path || one.start.at.distanceTo(one.home) > 0.02)) continue
			goHome(one)
		}
	}
	frame.reset = () => {
		frame.home()
		for (const one of all) Object.assign(one, { met: false, came: false, wait: 0 })
	}
	measure()
	return frame
}
