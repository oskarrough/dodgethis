import T from './tune.js'

// Four Gabáns, in passing order. Across the near side, through the gap, across the far side and
// back through the gap. Take one out and the two either side of him have to lob over the wall.
const K = T.keepaway
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const face = (a, b) => (a.yaw = Math.atan2(b.x - a.x, b.z - a.z))

// They won't throw a pass straight into a waiting glove. Step in after they commit.
function marked(a, b, player) {
	const dx = b.x - a.x
	const dz = b.z - a.z
	const k = ((player.x - a.x) * dx + (player.z - a.z) * dz) / (dx * dx + dz * dz)
	const u = Math.max(0, Math.min(1, k))
	return distance(player, { x: a.x + dx * u, z: a.z + dz * u }) < K.mark
}

export function createKeepaway(sim, { emit, hidden, covered, clears, throwFrom, nextId, pursuit }) {
	const { jars, player, balls } = sim
	const next = (jar) =>
		jars.find((j) => j.alive && j.index > jar.index) ?? jars.find((j) => j.alive)
	const pose = (jar, mode, act) => {
		Object.assign(jar.coat, { was: jar.coat.mode, mode, since: sim.t })
		if (act) emit('gaban', { act, jar: jar.index, x: jar.x, y: jar.y, z: jar.z })
	}

	// A pass comes from his chest. A shot at you goes over his head, with the usual deep breath.
	function prepare(jar, count, passes, opening = false) {
		const to = next(jar)
		const last = to === jar
		const shoot =
			last ||
			(!opening &&
				!covered(jar) &&
				(marked(jar, to, player) || (passes >= K.passes && !hidden(jar))))
		if (shoot) {
			face(jar, player)
			pose(jar, last ? 'taunt' : 'heave', last ? 'taunt' : 'heave')
			jar.coat.seen = 0
			return
		}
		face(jar, to)
		face(to, jar)
		pose(jar, 'pass', 'inspect')
		// The opening pass is always across the near side. For the others he picks his arc now,
		// so the far pair of hands can go up before the ball leaves his.
		const low = flight(jar, to, count, K.low)
		if (opening || clears(low, low.time)) pose(to, 'receive', 'beg')
		else pose(to, 'signal', 'taunt')
		jar.coat.passes = passes
		jar.next = opening ? jar.next + T.windup : sim.t + (count === 2 ? K.quick : K.wait)
	}
	prepare(jars[0], jars.length, 0, true)

	function flight(jar, to, count, lift) {
		const time = count === 2 ? K.fast : K.flight
		const along = (at, offset) => ({
			x: at.x + Math.sin(at.yaw) * offset,
			z: at.z + Math.cos(at.yaw) * offset,
		})
		const from = along(jar, K.hand)
		const end = along(to, K.hand)
		return {
			time,
			...from,
			y: jar.y + K.chest,
			vx: (end.x - from.x) / time,
			vz: (end.z - from.z) / time,
			gravity: (8 * lift) / (time * time),
			vy: (to.y - jar.y + 4 * lift) / time,
		}
	}

	function pass(jar, count) {
		const to = next(jar)
		const { time, ...arc } = flight(jar, to, count, to.coat.mode === 'signal' ? K.high : K.low)
		const ball = {
			...arc,
			id: nextId(),
			owner: 'jar',
			from: jar.index,
			receiver: to.index,
			releasedAt: sim.t,
			arrives: sim.t + time,
			rest: 0,
			bounced: false,
		}
		pose(jar, 'guard', 'lob')
		balls.push(ball)
		emit('spit', { jar: jar.index, ball: ball.id, x: ball.x, z: ball.z, y: ball.y, next: jar.next })
	}

	// The last one brings it to you himself. Stop short of the glove, with the ball still overhead.
	function chase(jar, dt) {
		const coat = jar.coat
		if (distance(jar, player) > K.near || hidden(jar, -1)) {
			const at = pursuit(jar, player)
			if (at) {
				face(jar, at)
				const step = Math.min(distance(jar, at), K.run * dt)
				jar.x += Math.sin(jar.yaw) * step
				jar.z += Math.cos(jar.yaw) * step
				coat.stride = (coat.stride ?? 0) + step * K.stride
				return
			}
		}
		coat.stride = 0
		face(jar, player)
		if (!hidden(jar)) pose(jar, 'heave', 'heave')
		else if (sim.t - coat.since > K.call) pose(jar, 'taunt', 'taunt')
	}

	return {
		pace() {
			const ball = balls[0]
			if (ball?.bounced && player.held === null) return 1
			if (ball?.receiver == null) return 0
			return distance(ball, player) > K.mark ? 1 : K.slow
		},
		step(dt) {
			const live = jars.filter((j) => j.alive)
			const count = live.length
			for (const jar of live) {
				const { coat } = jar
				const age = sim.t - coat.since
				switch (coat.mode) {
					case 'taunt':
						return chase(jar, dt)
					case 'heave':
						face(jar, player)
						if (!hidden(jar)) coat.seen += dt
						if (age < K.aim) return
						if (covered(jar)) return prepare(jar, count, 0)
						if (coat.seen < K.warning) {
							if (count === 1 || !marked(jar, next(jar), player)) prepare(jar, count, 0)
							return
						}
						throwFrom(jar)
						pose(jar, 'guard')
						return
					case 'pass':
						if (sim.t >= jar.next) pass(jar, count)
						return
					case 'signal':
					case 'receive':
						break
					case 'startle':
						if (age >= K.flounce) pose(jar, 'beg', 'beg')
						break
					case 'beg':
						if (age > K.open) pose(jar, 'guard', 'guard')
						break
					default:
						face(jar, player)
				}
			}
			const ball = balls[0]
			if (player.held !== null) return
			if (ball?.receiver != null && !ball.bounced && !ball.gone) {
				if (sim.t < ball.arrives) return
				ball.gone = true
				prepare(jars[ball.receiver], count, jars[ball.from].coat.passes + 1)
				return
			}
			if (ball && !ball.gone && (!ball.bounced || ball.rest < K.loose)) return
			// Missed, or knocked one down. The nearest still standing scoops up the loose ball.
			for (const jar of live) if (jar.coat.mode !== 'guard') pose(jar, 'guard')
			const nearest = ball
				? live.reduce((a, b) => (distance(a, ball) <= distance(b, ball) ? a : b))
				: live[0]
			if (ball) ball.gone = true
			prepare(nearest, count, 0)
		},
		caught(ball) {
			// A drive saves your skin but opens no belly, until there's nobody left to pass to.
			const target = jars[ball.receiver] ?? jars.find((j) => j.alive && next(j) === j)
			if (target && !ball.bounced) {
				face(target, player)
				pose(target, 'startle', 'startle')
			}
			ball.receiver = undefined
		},
		struck(jar, ball) {
			const { mode } = jar.coat
			if (mode === 'beg' || mode === 'startle') return true
			ball.gone = true
			for (const j of jars) if (j.alive && j.coat.mode !== 'guard') pose(j, 'guard')
			prepare(jar, jars.filter((j) => j.alive).length, 0)
			return false
		},
	}
}
