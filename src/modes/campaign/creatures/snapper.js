import T from '../tune.js'
import { clamp } from './motion.js'
import { settle, stood } from './weight.js'

export const snapperSize = 0.89,
	snapperCenter = 0.96 * snapperSize,
	snapperRadius = 0.69,
	snapperHeight = 1.85,
	toothRadius = 0.4
const usual = 0.43, // seconds he draws back
	rush = 0.35,
	slide = 0.55
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const ahead = (p, yaw, d) => ({ x: p.x + Math.sin(yaw) * d, z: p.z + Math.cos(yaw) * d })

// He stretches up to bite at 1.08 m, however low he carries his chin at rest.
const biteHeight = (chomp) => snapperCenter + (1.08 - snapperCenter) * chomp

// The figure, thrown balls and bite all use the same height and jaw extension.
export function snapperPose(s, t) {
	if (s.dizzyAt != null) return dizzyPose(s, t)
	const age = s.attackAt === null ? -1 : (s.downAt ?? t) - s.attackAt
	const windup = s.windup ?? usual
	// Out on the glaze his heels stay dug in for as long as he slides.
	const skid = Math.min(Math.max(0, age - windup - rush), s.sliding ? 0.3 : Infinity)
	const launch = clamp((age - windup) / 0.14)
	const coil = clamp(age / windup) * (1 - launch)
	const chomp = launch * (1 - clamp(skid / 0.06))
	const stride = skid ? Math.round(s.stride / Math.PI) * Math.PI : s.stride
	const hop = Math.abs(Math.sin(stride)) * (1 - coil) * (1 - chomp)
	const center = biteHeight(chomp) + 0.24 * (hop - coil)
	const deathAge = s.downAt === null ? null : t - s.downAt
	const agape = s.gapes ? clamp(age / 0.25) * (1 - launch) : 0
	const lane = s.lane && age >= 0 && { length: s.lane, dark: clamp(age / 0.25) }
	return { stride, center, coil, chomp, skid, hurt: s.hurt, deathAge, agape, lost: s.lost, lane }
}

// He has bitten the wall. His jaws stay shut on it a moment, then he drops back a tooth the poorer
// and sits there until `wakesAt`.
function dizzyPose(s, t) {
	const dizzy = (s.downAt ?? t) - s.dizzyAt
	const chomp = 1 - clamp((dizzy - 0.32) / 0.12)
	const stride = Math.round(s.stride / Math.PI) * Math.PI
	const deathAge = s.downAt === null ? null : t - s.downAt
	const rouse = clamp((dizzy - (s.wakesAt - s.dizzyAt) + 0.4) / 0.4)
	return {
		stride,
		center: biteHeight(chomp),
		coil: 0,
		chomp,
		skid: 0,
		hurt: s.hurt,
		deathAge,
		dizzy,
		rouse,
		spied: s.spiedAt == null ? -1 : (s.downAt ?? t) - s.spiedAt,
		lost: s.lost,
	}
}

export function teeth(s, pose) {
	return { ...ahead(s, s.yaw, 0.35 + 0.4 * pose.chomp), y: (s.y ?? 0) + pose.center }
}

// Distance along the locked bearing. After the teeth shut, only momentum remains.
function travel(age) {
	const brake = clamp((age - rush) / slide)
	return 3.65 * clamp(age / rush) + 1.15 * brake * (2 - brake)
}

// A quarter-metre grid fits the narrow turn in the seventh court. Plan in
// court coordinates so entering a portal needn't rasterize the entire mesa.
export function pursuit(spawn, obstacles, radius, { sweepObstacles, createPathPlanner, bounds }) {
	const x = Math.round(spawn.x),
		z = Math.round(spawn.z)
	const local = (p) => ({ x: p.x - x, z: p.z - z })
	const near = (p) => Math.abs(p.x) < 15 && Math.abs(p.z) < 15
	const settings = { radius, clearance: 0, grid: 0.25, approach: true }
	const walls = obstacles
		.map((o) => ({ ...o, ...local(o) }))
		.filter((o) => Math.abs(o.x) < 17 + (o.r ?? o.halfX) && Math.abs(o.z) < 17 + (o.r ?? o.halfZ))
	let localPath, mesaPath
	return (from, to) => {
		if (sweepObstacles(from, to, radius, obstacles) === null) return to
		const a = local(from),
			b = local(to)
		if (near(a) && near(b)) {
			localPath ??= createPathPlanner(settings, walls, { halfX: 16, halfZ: 16 })
			const p = localPath(a, b)[0]
			if (p) return { x: p.x + x, z: p.z + z }
		}
		// An editor draft can span the whole map.
		mesaPath ??= createPathPlanner(settings, obstacles, bounds)
		return mesaPath(from, to)[0]
	}
}

export function createSnappers(
	starts,
	player,
	obstacles,
	jars,
	// `struck` answers for a bite on stone or for pulling up at a `rim`.
	// `maul` finds the first pot his teeth meet, on a level where a bite breaks one.
	// `calm` says he may not bite just now, and `goal` where he should be going meanwhile.
	// `gapes`, in a first meeting: he holds his mouth wide open so long before he bites.
	// `shadow`: his shadow runs ahead of every charge, as far as the stone he would meet.
	// `floors` does to him what it does to you: sand clogs his run, and on glaze he can't stop.
	{ emit, touches, miss, supported, navigation, struck, maul, calm, goal, gapes, shadow, floors },
) {
	const snappers = []
	const footing = (p) => floors?.at({ x: p.x, y: 0, z: p.z }) ?? null
	const pace = (p) => (footing(p) === 'sand' ? T.floors.sand.speed : 1)

	// Metres he covers this step, once he is off. Jaws shut on glaze, he slides until something stops him.
	function charge(s, age, dt) {
		const floor = footing(s)
		const { glaze, sand, heels } = T.floors
		if (age - dt >= rush && floor === 'glaze' && s.sliding === undefined) {
			// He slides on with the speed he came with: glaze never quickens one the sand has slowed.
			const slowed = footing(ahead(s, s.yaw, -0.05)) === 'sand' ? sand.dash : 1
			const since = age - dt - rush // under 1/60 s on the first step after it, however a frame was cut
			const speed = since < 1 / 60 ? 3.65 / rush : (2.3 * (1 - clamp(since / slide))) / slide
			s.sliding = Math.min(glaze.skid, speed * slowed)
		}
		if (s.sliding === undefined)
			return (travel(age) - travel(age - dt)) * (floor === 'sand' ? sand.dash : 1)
		const far = s.sliding * dt
		s.sliding = Math.max(0, s.sliding - (floor === 'glaze' ? glaze.friction : heels) * dt)
		return far
	}

	// How far his shadow runs: to the stone, or to where the sand or the end of his slide stops him.
	function reach(s) {
		const stone = 18 * (sweepObstacles(s, ahead(s, s.yaw, 18), toothRadius, obstacles) ?? 1)
		if (!floors) return stone
		const ghost = { x: s.x, z: s.z, yaw: s.yaw }
		const dt = 1 / 60
		let far = 0
		for (let age = dt; far < stone && (age < rush + slide || ghost.sliding); age += dt) {
			far += charge(ghost, age, dt)
			Object.assign(ghost, ahead(s, s.yaw, far))
		}
		// His jaws reach on ahead of him, and his body may catch on a corner they would pass.
		const corner = 18 * (sweepObstacles(s, ahead(s, s.yaw, 18), snapperRadius, obstacles) ?? 1)
		return Math.min(stone, Math.min(far, corner) + 0.75)
	}

	function add({ x, y = 0, z }) {
		const s = {
			x,
			y,
			z,
			yaw: Math.atan2(player.x - x, player.z - z),
			stride: snappers.length * Math.PI,
			readyAt: 0,
			attackAt: null,
			hurt: false,
			downAt: null,
			...(gapes && { gapes: true, windup: gapes.losses ? gapes.again : gapes.windup }),
		}
		snappers.push(s)
		return s
	}
	starts.forEach(add)
	// Use the mesa's existing corner planner only when the direct run is blocked.
	const { sweepObstacles } = navigation
	const route = pursuit(player, obstacles, snapperRadius, navigation)
	// They hunt from both sides of you, and one who misses you bites the friend behind.
	const others = (s) => snappers.filter((b) => b !== s && b.downAt === null)
	const body = (b) => ({ x: b.x, z: b.z, r: snapperRadius })
	const inTheWay = (s) => sweepObstacles(s, player, toothRadius, others(s).map(body)) !== null

	// With a friend nearer to you than he is, he makes for your other side, or as near it as there is room.
	function flank(s) {
		const friend = others(s).sort((a, b) => gap(a, player) - gap(b, player))[0]
		if (!friend || gap(friend, player) > Math.min(5, gap(s, player))) return player
		const away = Math.atan2(player.x - friend.x, player.z - friend.z)
		const side = Math.sin(Math.atan2(s.x - player.x, s.z - player.z) - away) < 0 ? -1 : 1
		for (const turn of [0, 0.6 * side, -0.6 * side, 1.2 * side, -1.2 * side]) {
			const at = ahead(player, away + turn, 2.1)
			if (
				supported({ ...at, y: s.y ?? 0 }) &&
				sweepObstacles(player, at, snapperRadius, obstacles) === null
			)
				return at
		}
		return player
	}

	function chase(s, dt) {
		const target = goal?.(s) ?? flank(s)
		const to = route(s, target)
		if (!to) return
		const step = Math.min(4.9 * pace(s) * dt, gap(s, to))
		const heading = Math.atan2(to.x - s.x, to.z - s.z)
		// Skirt a live pot or a partner on the turn; never shove the player into cover.
		for (const angle of [heading, heading + Math.PI / 2, heading - Math.PI / 2]) {
			const next = ahead(s, angle, step)
			if (
				!supported({ ...next, y: s.y ?? 0 }) ||
				sweepObstacles(s, next, snapperRadius - 1e-5, obstacles) !== null
			)
				continue
			const closer = (o, r) => gap(next, o) < Math.min(r + snapperRadius, gap(s, o))
			if (
				// Going round to the front he gives you a wide berth, never through you.
				(target !== player && closer(player, 0.25)) ||
				jars.some((j) => j.alive && Math.abs(j.y - (s.y ?? 0)) < snapperHeight && closer(j, j.r)) ||
				snappers.some((b) => b !== s && b.downAt === null && closer(b, snapperRadius))
			)
				continue
			s.x = next.x
			s.z = next.z
			s.yaw = heading
			const foot = Math.floor(s.stride / Math.PI)
			s.stride += (step * Math.PI) / 1.15
			if (Math.floor(s.stride / Math.PI) !== foot) emit('tick', { x: s.x, z: s.z })
			return
		}
	}

	function step(t, dt) {
		const before = stood(snappers)
		const bitten = hunt(t, dt)
		settle(snappers, before, dt, { pace: 4.9 })
		return bitten
	}

	function hunt(t, dt) {
		for (const s of snappers) {
			if (s.downAt !== null) continue
			if (s.dizzyAt != null) {
				if (t < s.wakesAt) continue
				s.dizzyAt = null
				s.readyAt = t + 0.25
			}
			// Struck by a pot's ball, he lets go a bite he was still drawing back for and stares at her.
			if (t < s.glare?.until && (s.attackAt === null || t - s.attackAt < (s.windup ?? usual))) {
				s.attackAt = null
				s.yaw = Math.atan2(s.glare.x - s.x, s.glare.z - s.z)
				continue
			}
			if (s.attackAt === null) {
				const distance = gap(s, player)
				const sy = s.y ?? 0
				const sameLevel = !sy || (player.y >= sy - 0.8 && player.y <= sy + 2.4)
				if (
					distance > 3.55 ||
					!sameLevel ||
					sweepObstacles(s, player, toothRadius, obstacles) !== null
				) {
					chase(s, dt)
					continue
				}
				if (calm?.(s)) {
					// Out of your sight he comes round to the front. In it, he waits where he is.
					if (goal(s) !== player && goal(s) !== s) chase(s, dt)
					else s.yaw = Math.atan2(player.x - s.x, player.z - s.z)
					continue
				}
				s.yaw = Math.atan2(player.x - s.x, player.z - s.z)
				const waits =
					t < s.readyAt || snappers.some((b) => b.attackAt !== null && t - b.attackAt < 1.02)
				if (waits || inTheWay(s)) {
					if (distance > 2.65 || flank(s) !== player) chase(s, dt)
					continue
				}
				s.attackAt = t
				if (shadow) s.lane = reach(s)
				emit('ratchet', { x: s.x, z: s.z })
				continue
			}
			const age = t - s.attackAt - (s.windup ?? usual)
			// Told to be calm while he is still drawing back, he lets the bite go.
			if (age <= 0 && calm?.(s)) {
				s.attackAt = null
				s.readyAt = t + 0.4
				continue
			}
			if (age <= 0) continue
			const planted = s.sliding === undefined
			const distance = charge(s, age, dt)
			if (planted && s.sliding) emit('footing', { floor: 'glaze', x: s.x, z: s.z, foe: true })
			const next = ahead(s, s.yaw, distance)
			const from = teeth(s, snapperPose(s, t - dt))
			const pose = snapperPose(s, t)
			const to = teeth({ ...next, y: s.y ?? 0, yaw: s.yaw }, pose)
			const rim = !supported({ ...next, y: s.y ?? 0 })
			const wall = Math.min(
				rim ? 0 : Infinity,
				sweepObstacles(s, next, snapperRadius, obstacles) ?? Infinity,
				sweepObstacles(from, to, toothRadius, obstacles) ?? Infinity,
			)
			// Whoever is behind you when you step aside. Struck, he is out, and the biter is a tooth short.
			let friend = null
			let caught = Infinity
			for (const b of others(s)) {
				const at = sweepObstacles(from, to, toothRadius, [body(b)])
				if (at !== null && at < caught) [friend, caught] = [b, at]
			}
			const bite = age - dt < rush ? touches(from, to, toothRadius) : null
			const pot = age - dt < rush ? maul?.(from, to, toothRadius) : null
			if (pot && pot.time < Math.min(wall, caught) && pot.time < (bite ?? Infinity)) {
				Object.assign(s, ahead(s, s.yaw, distance * pot.time))
				s.attackAt = null
				s.sliding = undefined
				s.stride = pose.stride
				emit('clack', { x: s.x, z: s.z })
				const mouth = teeth(s, pose)
				struck(s, mouth)
				pot.shatter(mouth)
				continue
			}
			if (bite !== null && bite < Math.min(wall, caught)) {
				Object.assign(s, ahead(s, s.yaw, distance * bite))
				return { ...teeth(s, pose), shooter: { x: s.x, y: (s.y ?? 0) + pose.center, z: s.z } }
			}
			Object.assign(s, ahead(s, s.yaw, distance * Math.min(1, wall, caught)))
			if (Math.min(wall, caught) <= 1) {
				s.attackAt = null
				s.sliding = undefined
				s.stride = pose.stride
				if (age - dt < rush) emit('clack', { x: s.x, z: s.z })
				struck(s, teeth(s, pose), rim && wall <= caught, caught < wall ? friend : null)
				continue
			}
			if (age >= rush && age - dt < rush) {
				emit('clack', { x: s.x, z: s.z })
				miss?.()
			}
			if (age >= rush + slide && !s.sliding) {
				s.attackAt = null
				s.sliding = undefined
				s.stride = pose.stride
			}
		}
	}
	return { snappers, add, step }
}
