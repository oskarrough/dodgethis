import { Vector3 } from 'three'
import { onBus } from '../../../core/audio.js'
import { playSound } from '../sound-uses.js'
import { clamp, wrap } from './motion.js'
import { restingHeron } from './resting-heron.js'
import { heronPaths, LOW, NECK, TWIST } from './heron-paths.js'

// Between Level 7 and Level 6 the Heron leaves his causeway and waits on West Glass, where you come up. He looks
// at you, then stalks off down the stair to the Aqueduct, a few steps ahead, up the last stair, and stands aside
// at the top with the bears before you. Fall behind and he waits; turn back and he comes after you. Throw at
// him and he ducks, is pleased with himself, and goes on. He has no collider, so he can never be in your way.
//
// Lose sight of him and he comes to fetch you: he walks back into your picture, or where there is only a drop
// before you he stands beside you, leans his neck round into it, one eye on you and his bill the way on. Then he sets off again, no faster than you
// turn. The third time he stays where you see him until you turn or walk.
// With your nose to a wall he comes up behind you and calls, and your view turns to him if you and your mouse are still. Walk away from him and he lets you go.
//
// On the Aqueduct there is much else to look at. Look away from the last stair there and he keeps before you, on
// the side the stair is, glancing from you to it, wherever you wander. Turn to it and he leads you up.
//
// Hook: `const guide = heronGuide(walk, bird, ground, signal)`, then `yaw += guide(dt, sim, on, eased, inkBall,
// camera)` each frame. `on` is whether he leads at all, `eased` whether your view may be turned towards him.
// `ground` has `floor`, `lineClear(a, b)` and `clear(p, r)`, whether stone leaves room for him to stand at `p`,
// `gaban`, the place of the one who sits there, whom he does not tread on,
// and `watching()`, whether you are taken up with somebody else, whom he then leaves you to.

const { sin, cos, hypot, atan2, exp, min, max, abs } = Math

const road = [
	[-5.5, 52.7],
	[-5.3, 56.2],
	[-4.5, 58],
	[-3.4, 59.6],
	[-3.4, 69.8],
	[-2.2, 73],
	[4, 74],
	[9.6, 76.6],
	[11.4, 76.5],
	[19.8, 76.5],
	[21.3, 79.3],
]
const BEARS = { x: 26, z: 77.25 }
const legs = road.slice(1).map(([x, z], i) => {
	const [fromX, fromZ] = road[i]
	return { x: fromX, z: fromZ, dx: x - fromX, dz: z - fromZ, long: hypot(x - fromX, z - fromZ) }
})
const length = legs.reduce((sum, leg) => sum + leg.long, 0)

// The Aqueduct, where he ushers you to the foot of the last stair.
const YARD = { x0: -10.6, x1: 10.4, z0: 70.2, z1: 85.8, low: 0.5, high: 2.4 }
export const FOOT = { x: 9.6, y: 0.9, z: 76.6 }
// The arch's leg on that side, how near it a straight way may pass, and how far off he takes you round it.
const LEG = { x: 4.4, z: 76.5, wide: 1.6, past: 3 }
const USHER = {
	out: 0.75, // this far to the edge of your picture he comes back into it
	turned: 0.45, // radians off the stair at which you have turned to it
	aside: [0.3, 0.45, 0.6, 0.1, -0.2], // radians from the middle of your picture, towards the stair
	reach: [3.8, 3.1, 2.5, 2], // metres before you
	room: 2.1, // metres he keeps from Gabán
	past: 3.2, // and at which he takes you round him
	glance: 2.6, // seconds from one look at you to the next
}

const NEAR = 5.5 // metres from his road at which you are following him
const LEAD = 5 // metres he keeps ahead
const SLACK = 1.2 // and this much more before he sets off again
const BACK = 6 // metres you must turn back before he comes after you
const NOTICE = 0.6 // seconds he looks at you before he first goes
const LOST = 30 // metres off, he is simply where he should be when you next see him
const STRIDE = 1.5 // radians of his gait to a metre
// Your view goes with him on West Glass, while your own hand on it rests.
const TURN = { rest: 0.5, still: 1.8, speed: 1.1, enough: 0.2, until: 62 }

function along(u) {
	let left = clamp(u, 0, length)
	for (const leg of legs) {
		if (left <= leg.long || leg === legs.at(-1)) {
			const k = min(1, left / leg.long)
			return { x: leg.x + leg.dx * k, z: leg.z + leg.dz * k, heading: atan2(leg.dx, leg.dz) }
		}
		left -= leg.long
	}
}

function nearest({ x, z }) {
	let best = { off: Infinity, u: 0 }
	let before = 0
	for (const { x: ax, z: az, dx, dz, long } of legs) {
		const k = clamp(((x - ax) * dx + (z - az) * dz) / long ** 2)
		const off = hypot(x - ax - dx * k, z - az - dz * k)
		if (off < best.off) best = { off, u: before + k * long }
		before += long
	}
	return best
}

const footAt = nearest(FOOT).u

// Fetching you.
const FETCH = {
	lost: 2, // seconds out of your picture, or half that while you stand still
	tries: 2,
	calls: 3, // seconds between his calls meanwhile
	again: 0.8, // seconds between looks for a place, while he has found none
	pace: 3.4, // m/s while you cannot see him
	seen: 2.2, // and while you can
	turning: 1.4, // leading off again, near the edge of your picture
	eye: 1.1, // seconds he holds your eye
	lean: 2.6, // and with his neck round the corner
	lift: 0.35, // radians his bill goes up, to show over his neck
}
const STROLL = 2.2 // m/s: walking faster than this you are going somewhere, and he does not come after you

export function heronGuide(scene, bird, ground, signal) {
	const { floor, lineClear } = ground
	const paths = heronPaths(ground)
	const heron = restingHeron(bird, () => root.position.y, signal)
	const { root } = heron.figure
	root.rotation.order = 'YXZ'
	root.visible = false
	scene.add(root)
	signal.addEventListener('abort', () => heron.figure.dispose(), { once: true })

	let u = null // metres along his road, or null while he is on his causeway
	let going = 0 // 1 onward, -1 back, 0 waiting
	let pace = 0
	let stride = bird.stride
	let raised = 1 // how far his head is up again after a duck
	let noticed = 0
	let age = 0
	let lastYaw = null
	let rested = 0
	let turned = false // you have taken the view yourself since he set off
	let mode = 'road' // or 'fetch', 'eye', 'lead', 'wait' and 'home', all of them off his road
	let path = [] // still to walk, off his road
	let spot = null // where he means to catch your eye; `heading` if he has to lean there
	let held = 0 // seconds he has held your eye
	let lost = 0
	let tries = 0
	let facing = 0 // you, when he last set out to fetch you
	let furthest = 0 // along his road you have come since he last fetched you
	let lean = 0
	let turn = 0 // of his head, while he leans
	let lift = 0 // of his bill
	let last = null
	let speed = 0 // yours
	let still = 0 // seconds you have stood with your hand off the mouse
	let brought = 0 // 1 while your view comes round to him from a wall, 2 once it has
	let yoursStill = false // whether you are by his road and free to be fetched
	let walking = false // while he ushers you
	let cramped = 0 // seconds he has found no room before you
	let shown = null // where you stood when your view last came round to the stair
	let showing = false
	let planned = 0 // seconds until he thinks again how to walk round a stone
	let called = 0 // seconds since he last called you from where you cannot see him

	// How fast he runs out of patience with your not seeing him: a lost child stands still.
	const missing = (dt) => (speed < 0.4 ? 2 * dt : speed < STROLL ? dt : 0)

	function call(player) {
		const dx = root.position.x - player.x
		const dz = root.position.z - player.z
		const d = hypot(dx, dz)
		const pan = (dx * cos(player.yaw) - dz * sin(player.yaw)) / max(1, d)
		onBus('world', () =>
			playSound('heron.squawk', { spatial: { pan, gain: 1 / (1 + (d / 12) ** 2) }, gain: 0.4 }),
		)
	}

	function put(at, dt) {
		const y = floor(at.x, root.position.y + 0.6, at.z)
		root.position.x = at.x
		root.position.z = at.z
		if (Number.isFinite(y)) root.position.y += (y - root.position.y) * (1 - exp(-12 * dt))
	}

	// On the Aqueduct, stand still with your hand off the mouse and your view comes round to the last stair: once,
	// until you have walked on, for there is much to look at.
	function easeToStair(dt, player, eased) {
		const off = offStair(player)
		const fresh = !shown || hypot(player.x - shown.x, player.z - shown.z) > 4
		if (still > TURN.still && fresh && yoursStill && abs(off) > USHER.turned) {
			showing = true
			shown = { x: player.x, z: player.z }
		}
		if (!still || !eased || abs(off) < TURN.enough) showing = false
		if (!showing) return 0
		const by = clamp(off * 1.6, -TURN.speed, TURN.speed) * dt
		lastYaw += by
		return by
	}

	// How far to turn your view this frame.
	function ease(dt, player, eased) {
		const mine = lastYaw !== null && abs(wrap(player.yaw - lastYaw)) > 1e-4
		lastYaw = player.yaw
		if (mine) {
			rested = 0
			turned = true
		} else rested += dt
		// With your nose to the glass he has no way into your picture. Stand there, your hand off the mouse, and
		// your view comes round to him, once, for you may be there for the mirror.
		still = speed < 0.4 && rested > 0 ? still + dt : 0
		if (mode !== 'wait' && mode !== 'lead') brought = brought && 2
		if (mode === 'wait' && !brought && still > TURN.still && yoursStill) brought = 1
		if (inYard(player)) return easeToStair(dt, player, eased)
		showing = false
		if (!eased || !noticed || rested < TURN.rest || (turned && brought !== 1)) return 0
		if (player.x < -12 || player.z > TURN.until || player.z < 50.5) return 0
		const off = wrap(atan2(player.x - root.position.x, player.z - root.position.z) - player.yaw)
		if (abs(off) < TURN.enough) {
			if (brought) brought = 2
			return 0
		}
		const by = clamp(off * 1.6, -TURN.speed, TURN.speed) * dt
		lastYaw += by
		return by
	}

	// Where he is in your picture: 0 in the middle, 1 at its edge, more outside it or behind stone.
	const point = new Vector3()
	function edge(camera) {
		if (!camera) return 0
		let best = Infinity
		const { x, y, z } = root.position
		const sideways = lean * NECK
		for (const [up, on] of [
			[1.5, 0],
			[2.4 + (LOW - 2.4) * lean, sideways],
		]) {
			point.set(x + sin(root.rotation.y) * on, y + up, z + cos(root.rotation.y) * on)
			if (!lineClear(camera.position, point)) continue
			point.project(camera)
			if (point.z < 1) best = min(best, max(abs(point.x), abs(point.y) - 0.4))
		}
		return best
	}

	// One step along the path. True once he is at its end.
	function follow(pace, dt) {
		let left = pace * dt
		const at = { x: root.position.x, z: root.position.z }
		while (path.length && left > 0) {
			const [to] = path
			const d = hypot(to.x - at.x, to.z - at.z)
			const k = d > left ? left / d : 1
			at.x += (to.x - at.x) * k
			at.z += (to.z - at.z) * k
			left -= d
			if (k === 1) path.shift()
		}
		stride += STRIDE * hypot(at.x - root.position.x, at.z - root.position.z)
		put(at, dt)
		return !path.length
	}

	// How far his head has to turn for his bill to go the way his place asks, always round the same side.
	function aimed() {
		const { heading, bill } = spot
		const side = Math.sign(wrap(bill - heading)) || 1
		let by = wrap(bill - root.rotation.y)
		if (by * side < -1) by += side * 2 * Math.PI
		return clamp(by, -TWIST, TWIST)
	}

	const inYard = ({ x, y, z }) =>
		x > YARD.x0 && x < YARD.x1 && z > YARD.z0 && z < YARD.z1 && y > YARD.low && y < YARD.high

	// The way to the last stair: its foot, or past what stands between you and it, Gabán or the arch's leg.
	function wayOut({ x, z }) {
		const { gaban } = ground
		const d = hypot(FOOT.x - x, FOOT.z - z)
		const dx = (FOOT.x - x) / d
		const dz = (FOOT.z - z) / d
		const blocks = (p, wide) => {
			const on = (p.x - x) * dx + (p.z - z) * dz
			return on > 0 && on < d && abs((p.x - x) * dz - (p.z - z) * dx) < wide
		}
		const round = { x: LEG.x, z: LEG.z + (z < LEG.z ? -LEG.past : LEG.past) }
		if (blocks(LEG, LEG.wide) && hypot(round.x - x, round.z - z) > 1) return round
		if (blocks(gaban, 1.7)) return { x: gaban.x - 0.4, z: gaban.z - USHER.past }
		return FOOT
	}

	// How far to your left it is, in radians.
	function offStair(player) {
		const to = wayOut(player)
		return wrap(atan2(player.x - to.x, player.z - to.z) - player.yaw)
	}

	// Once you have turned to it he goes before you, straight there.
	function leading(player) {
		const to = wayOut(player)
		const d = hypot(to.x - player.x, to.z - player.z)
		for (const reach of [LEAD, 4, 3]) {
			const k = min(1, reach / d)
			const p = { x: player.x + (to.x - player.x) * k, z: player.z + (to.z - player.z) * k }
			if (!paths.stands(p)) continue
			if (hypot(p.x - ground.gaban.x, p.z - ground.gaban.z) > USHER.room) return p
		}
		return null
	}

	// Where he stands to be before you, on the side the stair is.
	function before(player) {
		const off = offStair(player)
		const eye = { x: player.x, y: player.y + 1.05, z: player.z }
		for (const reach of USHER.reach) {
			for (const aside of USHER.aside) {
				const way = player.yaw + (abs(off) < aside ? off : Math.sign(off) * aside)
				const p = { x: player.x - sin(way) * reach, z: player.z - cos(way) * reach }
				if (!paths.stands(p)) continue
				if (hypot(p.x - ground.gaban.x, p.z - ground.gaban.z) < USHER.room) continue
				if (lineClear(eye, { ...p, y: player.y + 1.5 })) return p
			}
		}
		return null
	}

	// Keeping before you on the Aqueduct. Answers which way he faces.
	function usher(dt, player, where, camera) {
		held += dt
		const { x, z } = root.position
		const toYou = atan2(player.x - x, player.z - z)
		const turned = where < USHER.out && abs(offStair(player)) < USHER.turned
		const to = (turned && leading(player)) || before(player)
		// Up against a kerb there is no room before you, so he leans in from beside you.
		cramped = to ? 0 : cramped + dt
		if (cramped > 0.6) {
			cramped = 0
			walking = false
			fetch(player, camera)
			return toYou
		}
		const gap = to ? hypot(to.x - x, to.z - z) : 0
		if (gap > (walking ? 0.25 : 0.9)) walking = true
		else if (walking) {
			walking = false
			held = 0
		}
		if (turned && hypot(player.x - FOOT.x, player.z - FOOT.z) < LEAD + 0.5) {
			set('lead', along(footAt), player)
			return toYou
		}
		if (walking) {
			const low = root.position.y + 0.7
			if (lineClear({ x, y: low, z }, { ...to, y: low })) path = [to]
			else if (!path.length || (planned -= dt) < 0) {
				path = paths.route(root.position, to, player)
				planned = 0.5
			}
			follow(min(7, 2.2 + 2 * gap), dt)
			const d = hypot(root.position.x - x, root.position.z - z)
			if (d > 1e-4) return atan2(root.position.x - x, root.position.z - z)
		}
		// You, and then the stair, and then you again.
		return held % USHER.glance < 1 ? toYou : atan2(FOOT.x - x, FOOT.z - z)
	}

	function set(next, to, player) {
		mode = next
		held = lost = 0
		path = to ? paths.route(root.position, to, player) : []
	}

	const onward = (player) => (inYard(player) ? FOOT : along(nearest(player).u + LEAD))

	function fetch(player, camera) {
		spot = paths.spot(root.position, player, camera, onward(player))
		if (spot) {
			tries++
			facing = player.yaw
			set('fetch', spot, player)
		} else {
			// By his road, as near you as it comes.
			const by = nearest(player).u
			set('wait', along(by), player)
		}
	}

	// Everything he does off his road. Answers which way he faces.
	function offRoad(dt, player, camera, yours, near) {
		const where = edge(camera)
		const seen = where < 1
		if (mode === 'usher') {
			if (near && inYard(player)) return usher(dt, player, where, camera)
			set('home', along(nearest(root.position).u), player)
		}
		const toYou = atan2(player.x - root.position.x, player.z - root.position.z)
		const away = hypot(player.x - root.position.x, player.z - root.position.z)
		const ahead = () =>
			path[0] ? atan2(path[0].x - root.position.x, path[0].z - root.position.z) : toYou
		if (!near && mode !== 'home') set('home', along(nearest(root.position).u), player)
		const { heading } = spot || {}
		const leaning = heading !== undefined && mode === 'eye'
		// Out goes his neck once he and his bill are the right way round, and in again before he turns to go.
		const ready = leaning && abs(wrap(heading - root.rotation.y)) < 0.3 && abs(aimed() - turn) < 0.3
		lean += ((ready ? 1 : 0) - lean) * (1 - exp(-(leaning ? 5 : 8) * dt))
		if (!leaning && lean > 0.12) return root.rotation.y

		if (mode === 'home') {
			if (follow(FETCH.seen, dt)) {
				u = nearest(root.position).u
				mode = 'road'
			}
			return ahead()
		}
		if (mode === 'fetch') {
			const there = follow(seen ? FETCH.seen : FETCH.pace, dt)
			held = where < 0.7 && away < 4.5 && away > 1.6 ? held + dt : 0
			if (there || held > 0.4) {
				if (!there) spot = null
				set('eye')
				call(player)
			}
			return ahead()
		}
		if (mode === 'eye') {
			if (seen) {
				held += dt
				lost = 0
			} else lost += missing(dt)
			// The third time he stays there until you turn or walk.
			const stays = tries > FETCH.tries && abs(wrap(player.yaw - facing)) < 0.35 && speed < 0.5
			if (!stays && held > (leaning ? FETCH.lean : FETCH.eye))
				set('lead', along(min(length, yours + LEAD)), player)
			else if (lost > FETCH.lost) fetch(player, camera)
			return leaning ? heading : toYou
		}
		if (mode === 'wait') {
			const there = follow(FETCH.seen, dt)
			held = where < 0.85 ? held + dt : 0
			// There was no place in your picture for him. Look again now and then, for you may have moved.
			lost = seen ? 0 : lost + missing(dt)
			if (lost > FETCH.again) {
				lost = 0
				const found = paths.spot(root.position, player, camera, onward(player))
				if (found) {
					spot = found
					tries++
					facing = player.yaw
					set('fetch', spot, player)
					return ahead()
				}
			}
			// With your nose to a wall there is no such place, so let him be heard.
			called = seen ? 0 : called + dt
			if (called > FETCH.calls) {
				called = 0
				call(player)
			}
			if (held > NOTICE) set('lead', along(min(length, yours + LEAD)), player)
			return there ? toYou : ahead()
		}
		// Leading off again. He stops wherever you lose him, once he has left you room to turn.
		lost = seen ? 0 : lost + missing(dt)
		if (lost > FETCH.lost) {
			fetch(player, camera)
			return toYou
		}
		if (!seen && away > (speed < STROLL ? 2.6 : 3)) return toYou
		const quick = where > 0.45 ? FETCH.turning : FETCH.seen
		if (follow(away < 2.4 ? max(quick, min(5, speed + 0.6)) : quick, dt)) {
			u = nearest(root.position).u
			mode = 'road'
			lost = 0
		}
		return ahead()
	}

	return (dt, sim, on, eased, inkBall, camera) => {
		const { player } = sim
		if (!on) {
			u = null
			root.visible = false
			return 0
		}
		const { off, u: yours } = nearest(player)
		const near = off < NEAR && abs(player.y - root.position.y) < 4
		const away = hypot(player.x - root.position.x, player.z - root.position.z)
		if (u === null || away > LOST) {
			const beside = off < NEAR
			u = min(length, yours + (beside ? LEAD : 0))
			const at = along(u)
			root.position.set(at.x, floor(at.x, 3, at.z), at.z)
			root.rotation.y = atan2(player.x - at.x, player.z - at.z)
			going = pace = noticed = lost = lean = tries = furthest = brought = 0
			mode = 'road'
			last = null
			lastYaw = shown = null
			turned = showing = false
			heron.reset()
			heron.walk(stride)
		}
		root.visible =
			hypot(player.x - root.position.x, player.z - root.position.z) > (mode === 'road' ? 1.3 : 0.6)
		if (!dt) return 0
		age += dt
		paths.measure()
		if (last)
			speed += (hypot(player.x - last.x, player.z - last.z) / dt - speed) * (1 - exp(-6 * dt))
		last = { x: player.x, z: player.z }
		if (yours > furthest + 3) {
			furthest = yours
			tries = brought = 0
		}

		const yard = inYard(player) && !ground.watching()
		heron.step(dt, sim, inkBall, false, lineClear)
		if (near) {
			if (!noticed) call(player)
			noticed += dt
		} else if (off > 2 * NEAR && !yard) {
			noticed = 0
			turned = false
		}
		// Off to Level 7 again, or out on the stones to the north: that is your affair.
		const yoursToo =
			(yard || (near && yours < footAt)) &&
			player.x > -8.2 &&
			player.z > 51 &&
			abs(player.y - root.position.y) < 1.5 &&
			!ground.watching()
		yoursStill = yoursToo
		if (yard && yoursToo && mode !== 'usher' && !heron.busy && noticed > NOTICE) {
			// Fetching you from beside a kerb he stays at it, until there is room before you again.
			if (edge(camera) > USHER.out && before(player)) {
				lean = turn = 0
				walking = true
				set('usher')
			}
		}
		if (mode !== 'road') {
			if (heron.busy) raised = 0
			const want = heron.busy
				? atan2(player.x - root.position.x, player.z - root.position.z)
				: offRoad(dt, player, camera, yours, yoursToo)
			root.rotation.y += wrap(want - root.rotation.y) * (1 - exp(-6 * dt))
			if (!heron.busy) {
				raised = min(1, raised + dt / 0.35)
				const leaning = mode === 'eye' && spot?.heading !== undefined
				// Already on the last steps to his place, and until his neck is in again.
				const coming = mode === 'fetch' && spot?.heading !== undefined && path.length < 5
				if (leaning || coming) turn += (aimed() - turn) * (1 - exp(-10 * dt))
				else if (lean < 0.12) turn *= exp(-7 * dt)
				if (abs(turn) < 0.01 && !leaning && !coming) turn = 0
				lift += ((leaning ? FETCH.lift : 0) - lift) * (1 - exp(-7 * dt))
				heron.walk(stride, raised, lean, turn, lift)
			}
			return ease(dt, player, eased)
		}
		const seen = edge(camera) < 1
		if (seen || !noticed || yours > length - 4) lost = 0
		else if (yoursToo) lost += missing(dt)
		if (lost > FETCH.lost && !heron.busy) {
			going = pace = 0
			fetch(player, camera)
		}
		const goal = min(length, yours + (near ? LEAD : 0))
		const ahead = goal - u
		if (heron.busy) {
			going = pace = raised = 0
		} else {
			if (near && noticed > NOTICE && (ahead > SLACK || (ahead > 0.1 && goal === length))) going = 1
			else if (ahead < -(near ? BACK : 1)) going = -1
			else if (going * ahead < 0.1) going = 0
			// Nor does he leave your picture, unless you have gone by him.
			if (going > 0 && !seen && u > yours + 1 && speed < STROLL) going = 0
			// He does not hurry, unless you are about to tread on his heels.
			const wish = going && min(6.5, 2.2 + 1.2 * abs(ahead))
			pace += (wish - pace) * (1 - exp(-7 * dt))
			const step = going * min(pace * dt, abs(ahead))
			u += step
			stride += STRIDE * abs(step)
			raised = min(1, raised + dt / 0.35)
			heron.walk(stride, raised)
		}
		const at = along(u)
		put(at, dt)
		const toYou = atan2(player.x - at.x, player.z - at.z)
		const arrived = u > length - 0.2 && age % 3.6 < 1.9
		const want = heron.busy
			? toYou
			: going
				? at.heading + (going < 0 ? Math.PI : 0)
				: arrived
					? atan2(BEARS.x - at.x, BEARS.z - at.z)
					: toYou
		root.rotation.y += wrap(want - root.rotation.y) * (1 - exp(-6 * dt))
		return ease(dt, player, eased)
	}
}
