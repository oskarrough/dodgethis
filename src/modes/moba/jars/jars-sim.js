import { sweepObstacles } from '../obstacles.js'
import T from './jars-tune.js'

// The jar court's rules, free of three and the DOM: Kappa, the jars and the balls between them.
// `step(dt, input)` runs `dt` seconds of world time; the mode decides how much time the frame earns.
// Facts (throw, catch, knock, shatter, …) are kept with their world time so a replay can retell them.

export const forwardOf = (yaw, pitch) => ({
	x: -Math.sin(yaw) * Math.cos(pitch),
	y: Math.sin(pitch),
	z: -Math.cos(yaw) * Math.cos(pitch),
})

// The lip moves with the windup. Drawing and contact use the same local transform.
export function jarPose(windup, crouch) {
	const k = windup > 0 ? 1 - windup / T.windup : 0
	const coil = Math.sin(Math.min(1, k) * Math.PI * 0.9)
	return {
		tilt: -coil * 0.24,
		width: 1 + coil * 0.08 + crouch * 0.09,
		height: 1 - coil * 0.16 - crouch * 0.13,
	}
}

function rng(seed) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

// Freeplay speaks the same little layout language as the puzzles and the editor.
export function freeplay() {
	return {
		title: 'Freeplay',
		seed: 7919,
		spawn: { ...T.spawn },
		boxes: [],
		jars: T.jars.map(({ preset, x, z }, i) => ({ preset, x, z, fireAt: T.opening[i] + T.windup })),
	}
}

// A fresh court, no camera or effects. Include the exact hit even between samples.
export function previewEncounter(draft, obstacles, onFloor) {
	const previewWaves = !!draft.zones?.length
	const sim = createJarSim(draft, obstacles, onFloor, { previewWaves })
	const idle = { move: { x: 0, z: 0 }, yaw: sim.player.yaw, pitch: sim.player.pitch }
	const frames = []
	let horizon = 6
	for (const jar of draft.jars) horizon = Math.max(horizon, jar.fireAt + 3)
	for (const zone of draft.zones ?? []) {
		const last = zone.firstAt + (zone.waitForDefeat ? 0 : (zone.count - 1) * zone.interval)
		horizon = Math.max(horizon, last + 3)
	}
	const ticks = Math.ceil(Math.min(90, horizon) * 30) * 4
	for (let tick = 0; tick <= ticks; tick++) {
		const count = sim.jars.length
		if (tick) sim.step(1 / 120, idle)
		const hit =
			sim.firstHit === sim.t || (sim.over === 'lost' && sim.facts.some((f) => f.kind === 'knock'))
		if (tick % 4 === 0 || sim.over || hit || count !== sim.jars.length)
			frames.push({
				t: sim.t,
				jars: sim.jars.map(({ x, z, alive, preset, zone }) => ({
					x,
					z,
					alive,
					preset,
					zoneIndex: zone?.index,
				})),
				balls: sim.balls.map(({ x, y, z, id }) => ({ x, y, z, id })),
				hit,
			})
		if (sim.over) break
	}
	return frames
}

export function createJarSim(encounter, stonework, onFloor, { previewWaves = false } = {}) {
	const obstacles = [...stonework, ...encounter.boxes]
	const tower = encounter.walk ? encounter : null
	const random = rng(encounter.seed)
	const player = {
		x: encounter.spawn.x,
		y: 0,
		z: encounter.spawn.z,
		vx: 0,
		vy: 0,
		vz: 0,
		yaw: 0,
		pitch: encounter.spawn.pitch ?? 0.05,
		grounded: true,
		dash: 0,
		dashCooldown: 0,
		dashX: 0,
		dashZ: 0,
		held: null,
	}
	function makeJar({ preset, x, y = 0, z, fireAt }, index) {
		const j = T.jars.find((spec) => spec.preset === preset)
		return {
			...j,
			index,
			x,
			z,
			shots: 0,
			y,
			base: y,
			home: x,
			r: T.jarRadius * j.scale,
			stride: j.step.stride,
			alive: true,
			cracked: false,
			next: fireAt - T.windup,
			windup: 0,
			yaw: Math.atan2(player.x - x, player.z - z),
		}
	}
	const jars = encounter.jars.map(makeJar)
	const zones = (encounter.zones ?? []).map((zone, i) => ({
		...zone,
		index: i,
		next: zone.firstAt,
		remaining: zone.count,
		random: rng(encounter.seed + 7919 * (i + 1)),
	}))
	const balls = []
	const facts = []
	let nextId = 1
	const sim = { t: 0, player, jars, balls, facts, over: null }
	const fact = (kind, data = {}) => facts.push({ kind, t: sim.t, ...data })

	sim.hand = () => {
		const f = forwardOf(player.yaw, player.pitch)
		return {
			x: player.x + f.x * 0.6,
			y: player.y + T.eye - 0.25 + f.y * 0.6,
			z: player.z + f.z * 0.6,
		}
	}

	// Range belongs to the glove, but aim belongs to the reticle, even at arm's length.
	function aim(ball, bob, hand) {
		const eye = { x: player.x, y: player.y + T.eye + bob, z: player.z }
		const f = forwardOf(player.yaw, player.pitch)
		const dx = ball.x - eye.x,
			dy = ball.y - eye.y,
			dz = ball.z - eye.z
		const distance = Math.hypot(dx, dy, dz)
		if (distance <= T.ballRadius) return 0
		const dot = (dx * f.x + dy * f.y + dz * f.z) / distance
		const edge = Math.asin(T.ballRadius / distance)
		if (dot <= 0 || dot < Math.cos(Math.max(T.catchAngle, edge + 0.04))) return 0
		// Seeing over a low wall doesn't mean the glove can reach through it.
		return screened(eye, ball) || screened(hand, ball) ? 0 : dot
	}

	function screened(from, to, except) {
		if (obstacles.some((o) => crossing(from, to, o, 0) !== null)) return true
		for (const jar of jars) {
			if (!jar.alive || jar === except) continue
			const r = jar.scale * (jar.id === 'botijo' ? 0.75 : 1.1)
			const body = { x: jar.x, z: jar.z, r, height: jar.y + jar.mouth }
			if (crossing(from, to, body, 0, jar.y) !== null) return true
		}
		return false
	}

	// The guilty jar may already be shards. Try its face and then its lip above cover;
	// never reveal another jar standing between it and the fallen eye.
	sim.shooter = (index, eye) => {
		const jar = jars[index]
		if (!jar?.alive) return null
		for (const h of [0.6, 0.96]) {
			const at = { x: jar.x, y: jar.y + jar.mouth * h, z: jar.z }
			if (!screened(eye, at, jar)) return at
		}
		return null
	}

	// Clip to the solid's height before sweeping its footprint. Sight has no radius;
	// a throw has to clear the whole ball on the way from Kappa to her fingertips.
	function crossing(a, b, o, radius, bottom = o.bottom ?? 0) {
		const low = bottom - radius,
			high = o.height + radius
		if (Math.min(a.y, b.y) > high || Math.max(a.y, b.y) < low) return null
		const dy = b.y - a.y
		const start = dy ? Math.max(0, ((dy > 0 ? low : high) - a.y) / dy) : 0
		const end = dy ? Math.min(1, ((dy > 0 ? high : low) - a.y) / dy) : 1
		const at = (t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
		const hit = sweepObstacles(at(start), at(end), radius, [o])
		return hit === null ? null : start + (end - start) * hit
	}

	// Pull the replay eye in when a corridor wall would hide Kappa.
	sim.cameraReach = (from, to) => {
		let reach = 1
		for (const o of obstacles) reach = Math.min(reach, crossing(from, to, o, 0.18) ?? 1)
		return reach
	}

	function approaching(ball, hand) {
		return (
			(ball.x - hand.x) * ball.vx + (ball.y - hand.y) * ball.vy + (ball.z - hand.z) * ball.vz < 0
		)
	}

	const distanceTo = (ball, hand) => Math.hypot(ball.x - hand.x, ball.y - hand.y, ball.z - hand.z)
	sim.catchable = (bob = 0, early = false) => {
		if (player.held !== null || sim.over) return null
		const hand = sim.hand()
		let best = null,
			bestAim = 0
		for (const ball of balls) {
			if (ball.gone) continue
			// A return off stone needs a fresh press. No grace carries a grab across a bounce.
			if (
				ball.owner !== 'jar' &&
				!(ball.owner === 'you' && ball.bounced && approaching(ball, hand))
			)
				continue
			if (early ? ball.bounced || !approaching(ball, hand) : distanceTo(ball, hand) > T.reach)
				continue
			const dot = aim(ball, bob, hand)
			if (dot > bestAim) {
				bestAim = dot
				best = ball
			}
		}
		return best
	}

	let closing = null
	function catchBall(ball) {
		ball.owner = 'held'
		ball.gravity = T.ballGravity
		player.held = ball.id
		fact('catch', { ball: ball.id, x: ball.x, y: ball.y, z: ball.z, closing: !!closing })
		closing = null
		return 'catch'
	}

	// A miss can finish on the one incoming ball under the reticle at button-down.
	sim.click = (bob = 0, now = 0) => {
		closing = null
		if (sim.over) return null
		if (player.held !== null) return throwHeld(bob)
		const ball = sim.catchable(bob)
		if (ball) return catchBall(ball)
		const incoming = sim.catchable(bob, true)
		if (incoming) closing = { ball: incoming, until: now + T.grace }
		fact('grab', { x: player.x, z: player.z })
		return 'grab'
	}

	sim.cancelGrab = () => {
		closing = null
	}
	sim.finishGrab = (now, bob) => {
		if (!closing) return
		const { ball, until } = closing
		const hand = sim.hand()
		if (
			sim.over ||
			now > until ||
			ball.gone ||
			ball.bounced ||
			!approaching(ball, hand) ||
			!aim(ball, bob, hand)
		) {
			closing = null
		} else if (distanceTo(ball, hand) <= T.reach) catchBall(ball)
	}

	function throwHeld(bob) {
		const ball = balls.find((b) => b.id === player.held)
		player.held = null
		const origin = { x: player.x, y: player.y + T.eye - 0.25, z: player.z }
		const hand = sim.hand()
		let wall = null,
			edge = 1
		for (const o of obstacles) {
			const hit = crossing(origin, hand, o, T.ballRadius)
			if (hit !== null && hit < edge) {
				wall = o
				edge = hit
			}
		}
		if (wall) {
			// A hair of penetration lets the ordinary bounce resolve the contact immediately.
			for (const key of ['x', 'y', 'z'])
				hand[key] = origin[key] + (hand[key] - origin[key]) * (edge + 1e-5)
		}
		const f = forwardOf(player.yaw, player.pitch)
		// A planted jar gets full assist. During a hop we help with the arc but keep
		// the player's bearing: the lead is theirs to judge.
		let target = null
		let bestAngle = T.assist
		let bestLip = Infinity
		for (const jar of jars) {
			if (!jar.alive) continue
			const arrival = sim.t + Math.hypot(jar.x - hand.x, jar.z - hand.z) / T.throwSpeed
			const moving = jar.hop && arrival >= jar.hop.at
			const aim = moving ? hopAt(jar, arrival) : jar
			// Read the reticle from eye height, not the lower release point. Correct
			// the arc to a lip only when the player actually lined up that opening.
			const futureWindup =
				arrival >= jar.next ? jar.next + T.windup - arrival : jar.windup - (arrival - sim.t)
			const future = lips(jar, aim, futureWindup, crouchAt(jar, arrival))
			const visible = lips(jar, jar, jar.windup, crouchAt(jar))
			for (const [i, lip] of future.entries()) {
				// Accept either the opening in the sight now or a deliberate lead.
				for (const spot of [visible[i], lip]) {
					const dx = spot.x - player.x,
						dz = spot.z - player.z
					const depth = -(dx * Math.sin(player.yaw) + dz * Math.cos(player.yaw))
					if (depth <= 0) continue
					const across = dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)
					const above = player.y + T.eye + bob + depth * Math.tan(player.pitch) - spot.y
					const error = Math.hypot(across / (spot.r + 0.08), above / 0.26)
					if (error <= 1 && error < bestLip) {
						bestLip = error
						target = { ...lip, moving }
					}
				}
			}
			if (bestLip < Infinity) continue
			const cy = aim.y + jar.mouth * 0.45
			const dx = aim.x - hand.x,
				dy = cy - hand.y,
				dz = jar.z - hand.z
			const d = Math.hypot(dx, dy, dz)
			const angle = Math.acos(Math.min(1, (dx * f.x + dy * f.y + dz * f.z) / d))
			const slack = Math.atan2(T.jarRadius, d) // a near jar is a wide target
			if (angle < bestAngle + slack * 0.6) {
				bestAngle = angle - slack * 0.6
				target = { x: aim.x, y: cy, z: jar.z, moving }
			}
		}
		let v = { x: f.x * T.throwSpeed, y: f.y * T.throwSpeed, z: f.z * T.throwSpeed }
		if (target) {
			const dx = target.x - hand.x,
				dz = target.z - hand.z
			const across = Math.hypot(dx, dz)
			const time = Math.max(0.001, across / T.throwSpeed)
			v = {
				x: target.moving ? -Math.sin(player.yaw) * T.throwSpeed : dx / time,
				y: (target.y - hand.y + 0.5 * T.throwGravity * time * time) / time,
				z: target.moving ? -Math.cos(player.yaw) * T.throwSpeed : dz / time,
			}
		}
		Object.assign(ball, {
			owner: 'you',
			gravity: T.throwGravity,
			x: hand.x,
			y: hand.y,
			z: hand.z,
			vx: v.x,
			vy: v.y,
			vz: v.z,
		})
		ball.bounced = false
		ball.rest = 0
		if (wall && hand.y >= wall.height + T.ballRadius - 1e-5 && f.y < 0) {
			ball.y = wall.height + T.ballRadius
			ball.vy = Math.abs(ball.vy) * T.bounce
			ball.bounced = true
		} else if (wall) deflect(ball, wall)
		fact('throw', { ball: ball.id, x: ball.x, y: ball.y, z: ball.z, assisted: !!target })
		return 'throw'
	}

	// Only commit to a lead after a steady run. Coasting and pushing into a wall don't count.
	const track = { x: player.x, z: player.z, vx: 0, vz: 0, turned: -Infinity, steady: 0 }
	function watch(dt, dx, dz, mx, mz) {
		const cap = Math.max(dt, Math.hypot(dx, dz) / T.speed)
		const vx = dx / cap,
			vz = dz / cap
		if (mx === 0 && mz === 0) {
			track.x = player.x
			track.z = player.z
			track.turned = -Infinity
		}
		if (vx * track.vx + vz * track.vz < 0.9 * Math.hypot(vx, vz) * Math.hypot(track.vx, track.vz))
			track.steady = 0
		track.steady = vx * mx + vz * mz > 0.5 ? track.steady + dt : 0
		track.vx = vx
		track.vz = vz
		const x = player.x - track.x,
			z = player.z - track.z
		if (track.vx * x + track.vz * z < -0.5) track.turned = sim.t
		const k = 1 - Math.exp(-dt / T.weave)
		track.x += x * k
		track.z += z * k
	}

	function throwFrom(jar) {
		const x = jar.x + Math.sin(jar.yaw) * 0.6,
			z = jar.z + Math.cos(jar.yaw) * 0.6
		const mouthY = jar.y + jar.mouth
		// Tinaja shoots straight. Botijo leads a run. The little one watches for a cutback.
		const close = Math.hypot(player.x - x, player.z - z) <= T.melee
		const running = track.steady >= 0.16
		const cover =
			!close &&
			jar.scale < 1 &&
			running &&
			sim.t - track.turned < T.weave &&
			Math.hypot(track.x - x, track.z - z) > 1
		const target = cover ? track : player
		const dx = target.x - x,
			dz = target.z - z
		const lead =
			(close ? track.steady > 0 : jar.id === 'botijo' && running) &&
			Math.hypot(track.vx, track.vz) < T.ballSpeed
		const vx = lead ? track.vx : 0,
			vz = lead ? track.vz : 0
		// |offset + velocity * t| = speed * t, measured from the mouth, not the jar's centre.
		const a = T.ballSpeed ** 2 - vx ** 2 - vz ** 2
		const b = dx * vx + dz * vz
		const c = dx * dx + dz * dz
		const time = Math.max(0.001, (b + Math.sqrt(b * b + a * c)) / a)
		const ty = player.y + T.eye - 0.35
		const gravity = T.ballGravity * jar.loft[jar.shots++ % jar.loft.length]
		const ball = {
			gravity,
			id: nextId++,
			owner: 'jar',
			from: jar.index,
			x,
			y: mouthY,
			z,
			vx: dx / time + vx,
			vy: (ty - mouthY + 0.5 * gravity * time * time) / time,
			vz: dz / time + vz,
			bounced: false,
			rest: 0,
			gone: false,
		}
		balls.push(ball)
		fact('spit', { jar: jar.index, ball: ball.id, x: ball.x, y: ball.y, z: ball.z })
	}

	function stepPlayer(dt, input) {
		const p = player
		const beforeX = p.x,
			beforeY = p.y,
			beforeZ = p.z
		p.yaw = input.yaw
		p.pitch = input.pitch
		const s = Math.sin(p.yaw),
			c = Math.cos(p.yaw)
		// Local move: x strafes right, z backs off; world forward is -z at yaw 0.
		const mx = input.move.x * c + input.move.z * s
		const mz = -input.move.x * s + input.move.z * c
		if (input.dash && p.dashCooldown <= 0) {
			const l = Math.hypot(mx, mz)
			p.dashX = l > 0.01 ? mx / l : -s
			p.dashZ = l > 0.01 ? mz / l : -c
			p.dash = T.dash.time
			p.dashCooldown = T.dash.cooldown
			fact('dash', { x: p.x, y: p.y, z: p.z })
		}
		p.dashCooldown -= dt
		if (p.dash > 0) {
			p.dash -= dt
			p.vx = p.dashX * T.dash.speed
			p.vz = p.dashZ * T.dash.speed
		} else {
			const k = Math.min(1, T.accel * dt)
			p.vx += (mx * T.speed - p.vx) * k
			p.vz += (mz * T.speed - p.vz) * k
		}
		if (input.jump && p.grounded) {
			p.vy = T.jump
			p.grounded = false
			fact('jump', { x: p.x, z: p.z })
		}
		if (!p.grounded) p.vy -= T.gravity * dt
		p.x += p.vx * dt
		p.y += p.vy * dt
		p.z += p.vz * dt
		if (tower) {
			for (const jar of jars)
				if (jar.alive && p.y + T.height > jar.y && p.y < jar.y + jar.mouth) slide(p, jar)
			if (tower.walk(p, beforeY, slide)) fact('land', { x: p.x, y: p.y, z: p.z })
			watch(dt, p.x - beforeX, p.z - beforeZ, mx, mz)
			if (p.y <= 0 && !onFloor(p) && !sim.over) end('lost')
			return
		}
		for (const o of obstacles) if (p.y < o.height) slide(p, o)
		for (const jar of jars) if (jar.alive) slide(p, jar)
		watch(dt, p.x - beforeX, p.z - beforeZ, mx, mz)
		if (!onFloor(p)) {
			p.grounded = false
			if (p.y <= 0 && !sim.over) end('lost')
		} else if (p.y <= 0) {
			if (!p.grounded) fact('land', { x: p.x, z: p.z })
			p.y = 0
			p.vy = 0
			p.grounded = true
		}
	}

	// Lose only the velocity into the face. The rest carries Kappa around it.
	function slide(p, o) {
		const n = push(p, o, T.radius)
		if (!n) return
		const into = Math.min(0, p.vx * n.x + p.vz * n.z)
		p.vx -= into * n.x
		p.vz -= into * n.z
	}

	// A disc against a box touches the nearest point, not an inflated square corner.
	function push(at, o, radius) {
		const cx = o.r ? o.x : Math.max(o.x - o.halfX, Math.min(at.x, o.x + o.halfX))
		const cz = o.r ? o.z : Math.max(o.z - o.halfZ, Math.min(at.z, o.z + o.halfZ))
		const dx = at.x - cx,
			dz = at.z - cz
		const min = (o.r ?? 0) + radius
		if (dx * dx + dz * dz >= min * min) return null
		const d = Math.hypot(dx, dz)
		if (d || o.r) {
			const n = { x: d ? dx / d : 1, z: d ? dz / d : 0 }
			at.x = cx + n.x * min
			at.z = cz + n.z * min
			return n
		}
		// Centre already inside the box: escape by the nearest face.
		const ox = o.halfX + radius - Math.abs(at.x - o.x)
		const oz = o.halfZ + radius - Math.abs(at.z - o.z)
		if (ox <= 0 || oz <= 0) return null
		if (ox < oz) {
			const s = Math.sign(at.x - o.x) || 1
			at.x += s * ox
			return { x: s, z: 0 }
		}
		const s = Math.sign(at.z - o.z) || 1
		at.z += s * oz
		return { x: 0, z: s }
	}

	// Never cut a hop short for a throw. If it won't fit, plant until the spit.
	function planHop(jar, at) {
		jar.hop = null
		if (tower || at + jar.step.time > jar.next) return
		const end = { x: jar.home + jar.stride, z: jar.z }
		// Trim the hop before takeoff so the visible arc and the throw assist agree.
		const edge = sweepObstacles(jar, end, jar.r - 1e-5, obstacles) ?? 1
		const to = jar.x + (end.x - jar.x) * (edge === 1 ? 1 : Math.max(0, edge - 0.001))
		jar.hop = { at, from: jar.x, to: onFloor({ x: to, z: jar.z }) ? to : jar.x }
	}

	function hopAt(jar, t) {
		const { at, from, to } = jar.hop
		const k = Math.min(1, (t - at) / jar.step.time)
		return {
			x: from + (to - from) * k * k * (3 - 2 * k),
			y: jar.step.lift * 4 * k * (1 - k),
		}
	}

	function stepHop(jar) {
		const hop = jar.hop
		if (!hop || sim.t < hop.at) return
		const { x, y } = hopAt(jar, sim.t)
		// If Kappa steps into the path, land here instead of carrying her along.
		if (
			Math.hypot(player.x - x, player.z - jar.z) < T.radius + jar.r ||
			jars.some(
				(other) =>
					other !== jar &&
					other.alive &&
					Math.hypot(other.x - x, other.z - jar.z) < other.r + jar.r,
			)
		) {
			hop.from = hop.to = jar.x
		} else jar.x = x
		jar.y = y
		if (sim.t >= hop.at + jar.step.time) {
			jar.stride *= -1
			planHop(jar, sim.t + jar.step.rest)
		}
	}

	function release(jar) {
		jar.windup = 0
		throwFrom(jar)
		planHop(jar, sim.t + jar.step.rest)
	}

	function startWindup(jar, live) {
		// Spend only the part still ahead of us. The next interval starts at release.
		jar.windup = jar.next + T.windup - sim.t
		const pause = T.every[0] + random() * (T.every[1] - T.every[0])
		jar.next = sim.t + jar.windup + pause * T.spite ** Math.min(2, jars.length - live)
		if (jar.windup > 0) fact('windup', { jar: jar.index })
		else release(jar)
	}

	// Some jars drew breath before the opening frame. At zero the ball is already
	// at the mouth, in the first frame of play, the editor and the replay alike.
	for (const jar of jars) {
		if (jar.next < 0) startWindup(jar, jars.length)
		else planHop(jar, jar.step.first)
	}

	// Pending jars have no body, target or replay index. Give each zone its own
	// random stream so a blocked arrival cannot change the other jars' cadence.
	function arrive() {
		for (const zone of zones) {
			if (sim.t + 1e-9 < zone.next) continue
			const jar = makeJar({ ...zone, fireAt: sim.t + 0.2 + T.windup }, jars.length)
			const angle = zone.random() * Math.PI * 2
			let clear = false
			// An even spiral from the rim in, including the centre as a fallback.
			for (let i = 32; i >= 0; i--) {
				const radius = (zone.r - jar.r) * Math.sqrt(i / 32)
				jar.x = zone.x + Math.cos(angle + i * 2.4) * radius
				jar.z = zone.z + Math.sin(angle + i * 2.4) * radius
				if (Math.hypot(jar.x - player.x, jar.z - player.z) < jar.r + T.radius + 0.35) continue
				if (jars.some((j) => j.alive && Math.hypot(jar.x - j.x, jar.z - j.z) < jar.r + j.r))
					continue
				if (sweepObstacles(jar, jar, jar.r, obstacles) !== null) continue
				if (
					!onFloor(jar) ||
					[-1, 1].some((dx) =>
						[-1, 1].some((dz) => !onFloor({ x: jar.x + dx * jar.r, z: jar.z + dz * jar.r })),
					)
				)
					continue
				clear = true
				break
			}
			if (!clear) {
				zone.next = sim.t + 0.1
				continue
			}
			jar.home = jar.x
			jar.yaw = Math.atan2(player.x - jar.x, player.z - jar.z)
			jar.zone = zone
			jars.push(jar)
			zone.remaining--
			zone.next = zone.remaining && !zone.waitForDefeat ? sim.t + zone.interval : Infinity
			fact('arrive', { jar: jar.index, x: jar.x, z: jar.z })
		}
	}
	arrive()

	function stepJars(dt) {
		const live = jars.filter((j) => j.alive).length
		for (const jar of jars) {
			if (!jar.alive) continue
			stepHop(jar)
			jar.yaw = Math.atan2(player.x - jar.x, player.z - jar.z)
			if (jar.windup > 0) {
				jar.windup -= dt
				if (jar.windup <= 1e-9) release(jar)
			} else if (sim.t + 1e-9 >= jar.next) {
				// The sentries wait for an opening; a dash behind the reveal during
				// their windup still sends the committed shot into the clay.
				if (tower) {
					const mouth = { x: jar.x, y: jar.y + jar.mouth, z: jar.z }
					const eye = { x: player.x, y: player.y + T.eye, z: player.z }
					if (
						distanceTo(mouth, eye) > 17 ||
						obstacles.some((o) => crossing(mouth, eye, o, 0) !== null)
					) {
						jar.next = sim.t + 0.1
						continue
					}
				}
				startWindup(jar, live)
			}
		}
	}

	function fly(ball, dt) {
		const g = ball.bounced ? T.ballGravity : ball.gravity
		ball.vy -= g * dt
		ball.x += ball.vx * dt
		ball.y += ball.vy * dt
		ball.z += ball.vz * dt
	}

	function touchesPlayer(ball) {
		const cy = Math.max(player.y + 0.1, Math.min(player.y + T.height, ball.y))
		return Math.hypot(ball.x - player.x, ball.y - cy, ball.z - player.z) < T.radius + T.ballRadius
	}

	function stone(ball, o) {
		return (
			ball.y - T.ballRadius < o.height &&
			ball.y + T.ballRadius > (o.bottom ?? 0) &&
			push(ball, o, T.ballRadius)
		)
	}

	function deflect(ball, o) {
		const n = stone(ball, o)
		if (!n) return
		const into = Math.min(0, ball.vx * n.x + ball.vz * n.z)
		ball.vx -= 1.6 * into * n.x
		ball.vz -= 1.6 * into * n.z
		ball.bounced = true
	}

	// Only the incoming shot nearest the reticle. Trace a copy with the same gravity and
	// contacts as a real shot, never showing a continuation through Kappa or cover.
	sim.arc = () => {
		const f = forwardOf(player.yaw, player.pitch)
		let incoming = null,
			bestAim = 0.55
		for (const ball of balls) {
			if (ball.owner !== 'jar' || ball.bounced) continue
			const dx = ball.x - player.x,
				dy = ball.y - (player.y + T.eye),
				dz = ball.z - player.z
			if (dx * ball.vx + dz * ball.vz >= 0) continue
			const aim = (dx * f.x + dy * f.y + dz * f.z) / Math.hypot(dx, dy, dz)
			if (aim > bestAim) {
				bestAim = aim
				incoming = ball
			}
		}
		const dots = []
		if (!incoming) return dots
		const next = { ...incoming }
		for (let i = 1; i <= T.arcDots * 9; i++) {
			fly(next, 1 / 120)
			if (
				next.y <= T.ballRadius ||
				touchesPlayer(next) ||
				(tower ? tower.flight(next, 1 / 120, crossing) : obstacles.some((o) => stone(next, o)))
			)
				break
			if (i % 9 === 0) dots.push({ x: next.x, y: next.y, z: next.z })
		}
		return dots
	}

	// Sweep the two balls against each other over the straight step just taken by fly().
	// The first root is the instant their centres get within one diameter.
	function contactTime(a, b, dt) {
		const vx = a.vx - b.vx,
			vy = a.vy - b.vy,
			vz = a.vz - b.vz
		const x = a.x - b.x - vx * dt,
			y = a.y - b.y - vy * dt,
			z = a.z - b.z - vz * dt
		const gap = x * x + y * y + z * z - (2 * T.ballRadius) ** 2
		if (gap <= 0) return 0
		const closing = -(x * vx + y * vy + z * vz)
		if (closing <= 0) return Infinity
		const speed2 = vx * vx + vy * vy + vz * vz
		const disc = closing * closing - speed2 * gap
		return disc < 0 ? Infinity : (closing - Math.sqrt(disc)) / speed2
	}

	function intercept(dt) {
		const hits = []
		for (const shot of balls) {
			if (shot.owner !== 'you' || shot.bounced) continue
			for (const incoming of balls) {
				if (incoming.owner !== 'jar' || incoming.bounced) continue
				const t = contactTime(shot, incoming, dt)
				if (t <= dt) hits.push({ shot, incoming, t })
			}
		}
		// A shot can only break the first orb it meets. Resolve before either can hit a body.
		for (const { shot, incoming, t } of hits.sort((a, b) => a.t - b.t)) {
			if (shot.gone || incoming.gone) continue
			const at = (b) => ({
				x: b.x - b.vx * (dt - t),
				y: b.y - b.vy * (dt - t),
				z: b.z - b.vz * (dt - t),
			})
			const a = at(shot),
				b = at(incoming)
			if (Math.min(a.y, b.y) <= T.ballRadius || obstacles.some((o) => stone(a, o) || stone(b, o)))
				continue
			shot.gone = incoming.gone = true
			fact('pop', {
				ball: shot.id,
				incoming: incoming.id,
				x: (a.x + b.x) / 2,
				y: (a.y + b.y) / 2,
				z: (a.z + b.z) / 2,
			})
		}
	}

	// Only after a knockout: send the same ball back across a clear patch of paving.
	// Leave room for the second hop, even if a jar or the cliff is right behind it.
	function rebound(ball) {
		const bearing = Math.atan2(ball.x - player.x, ball.z - player.z)
		let angle = bearing,
			room = 0
		for (const turn of [0.32, -0.32, 0.84, -0.84, 1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI]) {
			const a = bearing + turn
			let d = 0.25
			for (; d < 2.8; d += 0.2) {
				const p = { x: player.x + Math.sin(a) * d, z: player.z + Math.cos(a) * d }
				if (
					!onFloor(p) ||
					obstacles.some(
						(o) =>
							(!tower || (player.y < o.height && player.y + T.eye > o.bottom)) &&
							push(p, o, T.ballRadius),
					) ||
					jars.some((j) => j.alive && Math.hypot(j.x - p.x, j.z - p.z) < j.r + T.ballRadius)
				)
					break
			}
			if (d > room) {
				angle = a
				room = d
			}
			if (room >= 2.8) break
		}
		const distance = Math.min(1.7, room * 0.6)
		const x = player.x + Math.sin(angle) * distance,
			z = player.z + Math.cos(angle) * distance
		const ground = Math.max(0, tower?.floor(player.x, player.y + 0.01, player.z) ?? 0)
		fact('knock', { ball: ball.id, jar: ball.from, x: ball.x, y: ball.y, z: ball.z, angle, ground })
		ball.vx = (x - ball.x) / T.rebound
		ball.vz = (z - ball.z) / T.rebound
		ball.vy = (ground + T.ballRadius - ball.y) / T.rebound + 0.5 * T.ballGravity * T.rebound
		ball.bounced = true
		end('lost')
	}

	const crouchAt = (jar, t = sim.t) =>
		jar.hop ? Math.max(0, 1 - Math.abs(jar.hop.at - t) / 0.12) : 0

	function lips(jar, at, windup, crouch) {
		const { tilt, width, height } = jarPose(windup, crouch)
		const opening = (x, y, z, r) => {
			const forward = y * height * Math.sin(tilt) + z * width * Math.cos(tilt)
			return {
				x: at.x + forward * Math.sin(jar.yaw) + x * width * Math.cos(jar.yaw),
				y: at.y + y * height * Math.cos(tilt) - z * width * Math.sin(tilt),
				z: jar.z + forward * Math.cos(jar.yaw) - x * width * Math.sin(jar.yaw),
				r: r * width,
			}
		}
		const tall = jar.id === 'botijo'
		const rim = opening(0, jar.mouth, 0, (tall ? 0.36 : 0.66) * jar.scale)
		if (!tall) return [rim]
		const s = T.spout
		return [rim, opening(s.x, s.y, s.z, s.radius)]
	}

	// Judge the returning orb where it lands, never by the assist or intended target.
	// Above the shoulder the belly collider narrows so it can't steal a rising rim shot.
	function strike(ball, jar) {
		const d = Math.hypot(ball.x - jar.x, ball.z - jar.z)
		if (d > jar.r + T.ballRadius || ball.y + T.ballRadius < jar.y) return false
		const [rim, spout] = lips(jar, jar, jar.windup, crouchAt(jar))
		const precision =
			(Math.abs(ball.y - rim.y) <= T.ballRadius + 0.13 * jar.scale &&
				Math.hypot(ball.x - rim.x, ball.z - rim.z) <= rim.r + T.ballRadius) ||
			(!!spout && distanceTo(ball, spout) <= spout.r + T.ballRadius)
		if (!precision) {
			if (ball.y > rim.y + T.ballRadius) return false
			if (
				ball.y > jar.y + (rim.y - jar.y) * 0.72 &&
				Math.hypot(ball.x - rim.x, ball.z - rim.z) > rim.r + T.ballRadius
			)
				return false
		}
		const contact = { x: ball.x, y: ball.y, z: ball.z }
		ball.vx *= -0.25
		ball.vz *= -0.25
		ball.vy = 3
		ball.bounced = true
		if (!precision && !jar.cracked) {
			jar.cracked = true
			fact('crack', { jar: jar.index, ball: ball.id, ...contact })
			return true
		}
		jar.alive = false
		jar.windup = 0
		if (jar.zone?.waitForDefeat && jar.zone.remaining) jar.zone.next = sim.t + jar.zone.interval
		fact('shatter', {
			jar: jar.index,
			x: jar.x,
			y: jar.y,
			z: jar.z,
			ball: ball.id,
			precision,
			contact,
		})
		if (jars.every((j) => !j.alive) && zones.every((z) => !z.remaining)) end('won')
		return true
	}

	function stepBalls(dt) {
		for (const ball of balls) if (ball.owner !== 'held') fly(ball, dt)
		if (!sim.over && balls.length > 1) intercept(dt)
		for (const ball of balls) {
			if (ball.gone || ball.owner === 'held') continue
			const contact = tower?.flight(ball, dt, crossing)
			if (ball.y < T.ballRadius || contact === 'floor') {
				if (!onFloor(ball)) {
					ball.gone = true
					continue
				}
				if (contact !== 'floor') ball.y = T.ballRadius
				if (Math.abs(ball.vy) > 1.2)
					fact('bounce', {
						ball: ball.id,
						x: ball.x,
						y: ball.y - T.ballRadius,
						z: ball.z,
						hard: !ball.bounced,
					})
				ball.vy = Math.abs(ball.vy) * T.bounce
				ball.vx *= 0.75
				ball.vz *= 0.75
				ball.bounced = true
			}
			if (ball.bounced) {
				ball.rest += dt
				if (ball.rest > T.linger) ball.gone = true
			}
			if (!tower) for (const o of obstacles) deflect(ball, o)
			if (sim.over) continue
			if (ball.owner === 'you' && !ball.bounced) {
				for (const jar of jars) if (jar.alive && strike(ball, jar)) break
			}
			if (ball.owner === 'jar' && !ball.bounced && touchesPlayer(ball)) {
				if (previewWaves) {
					// Retain the contact for one sample, then retire the shot. Later waves
					// still have a target, but the timeline only marks the first hit.
					sim.firstHit ??= sim.t
					ball.bounced = true
					ball.rest = T.linger
				} else rebound(ball)
			}
		}
		// Forget spent balls, but keep the held one and anything still in the air.
		for (let i = balls.length - 1; i >= 0; i--) if (balls[i].gone) balls.splice(i, 1)
	}

	function end(result) {
		sim.over = result
		sim.endedAt = sim.t
		fact(result)
	}

	sim.step = (dt, input) => {
		sim.t += dt
		stepPlayer(dt, input)
		if (!sim.over) {
			stepJars(dt)
			arrive()
		}
		stepBalls(dt)
	}

	// Kappa is moving if anything about her is: feet, a jump or a dash.
	sim.moving = (input) =>
		Math.hypot(input.move.x, input.move.z) > 0.01 || !player.grounded || player.dash > 0

	// A plain copy of what the view draws, for the replay.
	sim.frame = () => ({
		t: sim.t,
		p: [player.x, player.y, player.z, player.yaw, player.pitch],
		held: player.held,
		zones: zones.map((zone) => zone.next),
		balls: balls.map((b) => [b.id, b.x, b.y, b.z, b.owner === 'you' ? 1 : 0, b.vx, b.vy, b.vz]),
		jars: jars.map((j) => [j.alive ? 1 : 0, j.windup, j.yaw, j.x, j.y, crouchAt(j), j.cracked]),
	})

	return sim
}
