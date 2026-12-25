import { clamp } from './motion.js'

export const snapperRadius = 0.69,
	snapperHeight = 1.85,
	toothRadius = 0.4
const usual = 0.43, // seconds he draws back
	rush = 0.35,
	slide = 0.55
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const ahead = (p, yaw, d) => ({ x: p.x + Math.sin(yaw) * d, z: p.z + Math.cos(yaw) * d })

// The figure, thrown balls and bite all use the same height and jaw extension.
export function snapperPose(s, t) {
	if (s.stuck) return dizzyPose(s, t)
	const age = s.attackAt === null ? -1 : (s.downAt ?? t) - s.attackAt
	const windup = s.windup ?? usual
	const skid = s.windup && !s.gapes ? 0 : Math.max(0, age - windup - rush)
	const launch = clamp((age - windup) / 0.14)
	const coil = clamp(age / windup) * (1 - launch)
	const chomp = launch * (1 - clamp(skid / 0.06))
	const stride = skid ? Math.round(s.stride / Math.PI) * Math.PI : s.stride
	const hop = Math.abs(Math.sin(stride)) * (1 - coil) * (1 - chomp)
	const center = 0.96 + 0.24 * hop - 0.24 * coil + 0.12 * chomp
	const deathAge = s.downAt === null ? null : t - s.downAt
	const agape = s.gapes ? clamp(age / 0.25) * (1 - launch) : 0
	const lane = s.lane && { length: s.lane, dark: clamp(age / 0.25) }
	return { stride, center, coil, chomp, skid, hurt: s.hurt, deathAge, lane, agape }
}

// He has bitten the wall. His jaws stay shut on it a moment, then he drops back without his front teeth
// and sits. `leavesAt` is when he tumbles away, once you have seen him.
function dizzyPose(s, t) {
	const dizzy = t - s.downAt
	const chomp = 1 - clamp((dizzy - 0.32) / 0.12)
	const stride = Math.round(s.stride / Math.PI) * Math.PI
	const deathAge = s.leavesAt == null ? null : Math.max(0, t - s.leavesAt)
	return {
		stride,
		center: 0.96 + 0.12 * chomp,
		coil: 0,
		chomp,
		skid: 0,
		hurt: false,
		deathAge,
		dizzy,
	}
}

export function teeth(s, pose) {
	return { ...ahead(s, s.yaw, 0.35 + 0.4 * pose.chomp), y: pose.center }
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
	const settings = { radius, clearance: 0, grid: 0.25 }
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
	// `struck`, when given, answers for a bite on stone, and he lives. Without it a wall is his end.
	// `calm` says he may not bite just now, and `goal` where he should be going meanwhile.
	// `lesson`, in a first meeting: he charges on until he meets stone, and stays there, beaten, until
	// `watched` says you have him before you (`bitesStone` in tune.js).
	// `gapes`, in another: he holds his mouth wide open so long before he bites.
	{
		emit,
		touches,
		miss,
		defeat,
		supported,
		navigation,
		struck,
		calm,
		goal,
		lesson,
		gapes,
		watched,
	},
) {
	const snappers = []
	function add({ x, z }) {
		const s = {
			x,
			z,
			yaw: Math.atan2(player.x - x, player.z - z),
			stride: snappers.length * Math.PI,
			readyAt: 0,
			attackAt: null,
			hurt: false,
			downAt: null,
			...(gapes && { gapes: true, windup: gapes.losses ? gapes.again : gapes.windup }),
			...(lesson && { windup: lesson.losses ? lesson.again : lesson.windup, seen: 0 }),
		}
		snappers.push(s)
		return s
	}
	starts.forEach(add)
	// Use the mesa's existing corner planner only when the direct run is blocked.
	const { sweepObstacles } = navigation
	const route = pursuit(player, obstacles, snapperRadius, navigation)
	function chase(s, dt) {
		const target = goal?.(s) ?? player
		const to = route(s, target)
		if (!to) return
		const step = Math.min(4.9 * dt, gap(s, to))
		const heading = Math.atan2(to.x - s.x, to.z - s.z)
		// Skirt a live pot or a partner on the turn; never shove the player into cover.
		for (const angle of [heading, heading + Math.PI / 2, heading - Math.PI / 2]) {
			const next = ahead(s, angle, step)
			if (!supported(next) || sweepObstacles(s, next, snapperRadius - 1e-5, obstacles) !== null)
				continue
			const closer = (o, r) => gap(next, o) < Math.min(r + snapperRadius, gap(s, o))
			if (
				// Going round to the front he gives you a wide berth, never through you.
				(target !== player && closer(player, 0.25)) ||
				jars.some((j) => j.alive && j.y < snapperHeight && closer(j, j.r)) ||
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

	// How far he will go before he meets stone, for the shadow that runs ahead of him.
	function trace(s) {
		const far = 18
		s.lane = far * (sweepObstacles(s, ahead(s, s.yaw, far), toothRadius, obstacles) ?? 1)
	}

	function step(t, dt) {
		for (const s of snappers) {
			if (s.stuck && s.leavesAt === null) {
				if (watched(s)) s.seen += dt
				if (s.seen >= lesson.seen || t - s.downAt >= lesson.wait) {
					s.leavesAt = defeat(s) ? Infinity : t
				}
			}
			if (s.downAt !== null) continue
			if (s.attackAt === null) {
				const distance = gap(s, player)
				if (distance > 3.55 || sweepObstacles(s, player, toothRadius, obstacles) !== null) {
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
				if (t < s.readyAt || snappers.some((b) => b.attackAt !== null && t - b.attackAt < 1.02)) {
					if (distance > 2.65) chase(s, dt)
					continue
				}
				s.attackAt = t
				if (lesson?.losses || lesson?.asked) trace(s)
				emit('ratchet', { x: s.x, z: s.z })
				continue
			}
			const age = t - s.attackAt - (s.windup ?? usual)
			// Told to be calm while he is still drawing back, he lets the bite go. In the `lesson` he goes
			// through with it: the step that takes him out of your view is the very one that beats him.
			if (age <= 0 && !lesson && calm?.(s)) {
				s.attackAt = null
				s.readyAt = t + 0.4
				continue
			}
			if (age <= 0) continue
			const distance = lesson
				? (3.65 * (age - Math.max(0, age - dt))) / rush
				: travel(age) - travel(age - dt)
			const next = ahead(s, s.yaw, distance)
			const from = teeth(s, snapperPose(s, t - dt))
			const pose = snapperPose(s, t)
			const to = teeth({ ...next, yaw: s.yaw }, pose)
			const wall = Math.min(
				supported(next) ? Infinity : 0,
				sweepObstacles(s, next, snapperRadius, obstacles) ?? Infinity,
				sweepObstacles(from, to, toothRadius, obstacles) ?? Infinity,
			)
			const bite = lesson || age - dt < rush ? touches(from, to, toothRadius) : null
			if (bite !== null && bite < wall) {
				Object.assign(s, ahead(s, s.yaw, distance * bite))
				return { ...teeth(s, pose), shooter: { x: s.x, y: pose.center, z: s.z } }
			}
			Object.assign(s, ahead(s, s.yaw, distance * Math.min(1, wall)))
			if (wall <= 1 && struck) {
				s.attackAt = null
				s.stride = pose.stride
				if (age - dt < rush) emit('clack', { x: s.x, z: s.z })
				struck(s, teeth(s, pose))
				continue
			}
			if (wall <= 1) {
				s.downAt = t
				if (lesson || age - dt < rush) emit('clack', { x: s.x, z: s.z })
				emit('pop', teeth(s, pose))
				if (lesson) Object.assign(s, { stuck: true, leavesAt: null })
				else defeat(s)
				continue
			}
			if (lesson) continue
			if (age >= rush && age - dt < rush) {
				emit('clack', { x: s.x, z: s.z })
				miss()
			}
			if (age >= rush + slide) {
				s.attackAt = null
				s.stride = pose.stride
			}
		}
	}
	return { snappers, add, step }
}
