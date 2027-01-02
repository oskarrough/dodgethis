import { ease } from './motion.js'
import { settle, stood } from './weight.js'
import { gazed, SULK } from './heron-sulk.js'

// The causeway flock. Only feet, stride and the instant of commitment need recording.
// Local +Z points at the frog's last position; the head and bill never track mid-strike.
export const heronHeadRadius = 0.32
export const rift = { x: 0, z: 14.5 }
const patrol = [
	[-1.45, 26.8, 1.35],
	[2.15, 21.4, 4.96],
	[-2.35, 19.6, 3.17],
	[0.45, 16.1, 0.42],
]
const reserves = [-1.85, 1.92, -0.5]
export const flockSize = patrol.length + reserves.length
const coilTime = 0.62,
	strikeTime = 0.22,
	pinned = 1.65,
	recovery = 0.48
const impact = coilTime + strikeTime
const billLength = 1.65
const SHAVE = 1.05 // metres from his line within which the bill went by your ear
// She is slower to come round than a Snapper, and rocks longer on her two reeds.
const gait = { pace: 2.15, turn: 10, look: 20, quick: 8, shove: 6, pull: 70, drag: 7, tread: 1.5 }

export function createHeron(x, z, stride, lane = x, enterAt = 0) {
	return {
		x,
		y: 0,
		z,
		yaw: Math.atan2(-x, 34 - z),
		stride,
		lane,
		enterAt,
		openAt: Infinity,
		lastAttack: 0,
		attackAt: null,
		reach: 3,
		hurt: false,
		downAt: null,
	}
}

export function createHerons() {
	return [
		...patrol.map(([x, z, stride]) => createHeron(x, z, stride)),
		...reserves.map((lane, i) => createHeron(rift.x, rift.z, 1.1 + i * 2.35, lane, Infinity)),
	]
}

export function heronPose(bird, t) {
	const deathAge = bird.downAt === null ? null : Math.max(0, t - bird.downAt)
	const age = bird.attackAt === null ? -1 : (bird.downAt ?? t) - bird.attackAt
	const stuckAge = Math.max(0, age - impact)
	const hold = 1 - ease((stuckAge - (bird.pinned ?? pinned)) / recovery)
	const coil = ease(age / coilTime) * hold
	const lunge = ease((age - coilTime) / strikeTime) * hold
	const stuck = age >= impact ? hold : 0
	const { stride, reach } = bird
	const target = { x: 0, y: 0.03, z: reach }
	const sway = Math.sin(stride) * (1 - coil)
	const body = {
		x: -0.075 * sway,
		y: 1.55 + 0.05 * sway * sway - 0.17 * coil - 0.12 * lunge,
		z: -0.06 - 0.18 * coil + (0.47 * reach - 0.95) * lunge,
	}
	const pitch = 0.48 - 0.23 * coil + lunge * (1.09 - 0.12 * reach)
	const yaw = 0.17 * (1 - lunge)
	const dx = billLength * Math.sin(yaw) * Math.cos(pitch),
		dy = -billLength * Math.sin(pitch),
		dz = billLength * Math.cos(yaw) * Math.cos(pitch)
	const head = {
		x: 0.16 * (1 - lunge) - lunge * dx,
		y: (2.85 - 0.52 * coil) * (1 - lunge) + lunge * (target.y - dy),
		z: (0.48 - 0.48 * coil) * (1 - lunge) + lunge * (reach - dz),
	}
	const tip = { x: head.x + dx, y: head.y + dy, z: head.z + dz }
	return { stride, coil, lunge, stuck, stuckAge, target, deathAge, body, head, tip }
}

function world(bird, p) {
	const c = Math.cos(bird.yaw),
		s = Math.sin(bird.yaw)
	return { x: bird.x + c * p.x + s * p.z, y: bird.y + p.y, z: bird.z + c * p.z - s * p.x }
}

// One death earns one reinforcement. Keep the slit open while its landing is
// occupied; the next opening is timed from actual entry, never the due time.
function reinforce(birds, t, player, emit) {
	const i = birds.findIndex((b) => b.enterAt === Infinity)
	if (
		i < 0 ||
		birds.filter((b) => b.lane !== null && b.downAt !== null).length <= i - patrol.length
	)
		return
	const next = birds[i]
	if (next.openAt === Infinity) {
		if (i > patrol.length && t < birds[i - 1].enterAt + 1.05) return
		next.openAt = t
		emit('rift', rift)
	}
	if (t < next.openAt + 1.2 || Math.hypot(player.x - rift.x, player.z - rift.z) < 1.8) return
	if (
		birds.some(
			(b) =>
				b.enterAt <= t &&
				(b.downAt === null || t - b.downAt < 0.82) &&
				Math.hypot(b.x - rift.x, b.z - rift.z) < 1.9,
		)
	)
		return
	next.enterAt = t
	emit('entry', rift)
}

// Keep a lane on the long walk, then turn in to strike. A bird behind a
// planted neighbour will skirt its flank instead of walking into its back.
function stalk(bird, birds, t, dt, player, blocked, supported) {
	const dz = player.z - bird.z
	const lane =
		bird.lane === null ? player.x : Math.max(-2.65, Math.min(2.65, bird.lane + player.x * 0.22))
	const dx = player.x - bird.x + (lane - player.x) * ease((Math.abs(dz) - 2) / 3)
	const step = (bird.pace ?? 2.15) * dt
	const heading = Math.atan2(dx, dz)
	const side = Math.sign(bird.lane) || 1
	for (const angle of [heading, heading + side * 1.35, heading - side * 1.35]) {
		const next = { x: bird.x + Math.sin(angle) * step, y: 0, z: bird.z + Math.cos(angle) * step }
		if (
			birds.some(
				(b) =>
					b !== bird &&
					b.downAt === null &&
					t >= b.enterAt &&
					Math.hypot(b.x - next.x, b.z - next.z) < 1.58,
			)
		)
			continue
		if (!supported(next) || blocked(bird, next, 0.56)) continue
		bird.x = next.x
		bird.z = next.z
		bird.stride += (step * Math.PI) / 1.05
		return
	}
}

// Move on the same stone as the player, with an unobstructed strip for the bill.
// Check the swept tip and the actual shaft even if the player dashes behind cover.
export function stepHerons(birds, t, dt, player, env) {
	const before = stood(birds)
	const struck = hunt(birds, t, dt, player, env)
	settle(birds, before, dt, gait)
	return struck
}

function hunt(
	birds,
	t,
	dt,
	player,
	{ blocked, supported, touches, emit, miss, chase, walkBlocked, spear, clear, over },
) {
	if (birds[flockSize - 1]?.enterAt === Infinity) reinforce(birds, t, player, emit)
	const ready = !birds.some((b) => b.attackAt !== null && t - b.attackAt < 1.05)
	// The first bird owns the opening exchange: the others keep stalking but hold
	// their bill until its first strike has landed, or 3 s of waiting at most.
	const first = birds[0]?.lane === null ? undefined : birds[0]
	if (first && first.lastAttack > 0 && t - first.lastAttack >= impact + 0.6) first.spent = true
	if (first && (first.downAt !== null || t - (first.heldSince ?? Infinity) > 3)) first.spent = true
	let attacker
	for (const bird of birds) {
		if (bird.downAt !== null || t < bird.enterAt) continue
		// Struck by a pot's ball, he lets go a strike he was still coiling for and stares at her.
		if (t < bird.glare?.until && (bird.attackAt === null || t - bird.attackAt < coilTime)) {
			bird.attackAt = null
			bird.yaw = Math.atan2(bird.glare.x - bird.x, bird.glare.z - bird.z)
			continue
		}
		if (bird.sulk) {
			sulk(bird, t, dt, player, { clear, emit, over })
			continue
		}
		if (bird.attackAt !== null) {
			const age = t - bird.attackAt
			// `tracks`: for so many seconds of his wind-up he goes on turning with you, and then he has
			// made up his mind. Step aside before that and he only takes better aim.
			if (age < bird.tracks) {
				const d = Math.hypot(player.x - bird.x, player.z - bird.z)
				const was = bird.yaw
				bird.yaw = Math.atan2(player.x - bird.x, player.z - bird.z)
				const reach = d > 0.001 && d < 4.6 ? plunge(bird, d, blocked, supported) : null
				if (reach === null) bird.yaw = was
				else bird.reach = reach
			}
			if (age >= impact + (bird.pinned ?? pinned) + recovery) bird.attackAt = null
			if (age < coilTime || age - dt >= impact) continue
			const pose = heronPose(bird, t)
			const tip = world(bird, pose.tip),
				head = world(bird, pose.head)
			const from = world(bird, heronPose(bird, t - dt).tip)
			if (blocked(head, tip, 0.07) || blocked(from, tip, 0.07)) continue
			if (touches(from, tip) && !blocked(tip, player, 0.04)) return { ...tip, shooter: head }
			const broke = bird.followThrough ? spear(from, tip, 0.07) : null
			if (bird.tracks && broke) bird.broke = broke
			if (bird.tracks) graze(bird, tip, player, emit)
			if (age >= impact) {
				emit('pin', tip)
				if (bird.broke) bird.sulk = { at: t, ...bird.broke }
				else miss(bird)
			}
			continue
		}
		const dx = player.x - bird.x,
			dz = player.z - bird.z
		const d = Math.hypot(dx, dz)
		if (d < 0.001) continue
		bird.yaw = Math.atan2(dx, dz)
		// A zone bird has no causeway lane. Follow the same corners as the pack,
		// but only the bill, not the whole bird, has to fit to strike.
		const free = bird.lane === null
		if (d > 3.8 || (free && blocked(bird, { ...player, y: 0 }, 0.12))) {
			// `waits`, on a zone's `hunter`: he stays where he is and watches you until you come down to him.
			if (bird.waits && player.y > 1) continue
			const goal = free ? chase(bird, player) : player
			if (goal) stalk(bird, birds, t, dt, goal, free ? walkBlocked : blocked, supported)
			continue
		}
		if (first && bird !== first && bird.lane !== null && !first.spent) {
			first.heldSince ??= t
			continue
		}
		if (
			!ready ||
			t < (bird.readyAt ?? bird.enterAt + 0.5) ||
			(attacker && attacker.lastAttack <= bird.lastAttack)
		)
			continue
		const reach = plunge(bird, d, blocked, supported)
		if (reach === null) continue
		attacker = bird
		bird.reach = reach
	}
	if (attacker) {
		attacker.attackAt = attacker.lastAttack = t
		if (attacker.tracks) Object.assign(attacker, { broke: null, grazed: false })
		// Heard from the bird herself, not the paving she means to strike.
		emit('coil', { x: attacker.x, y: attacker.y, z: attacker.z })
	}
}

// How far along his line the bill comes down, or null where there is no stone for it.
function plunge(bird, d, blocked, supported) {
	const reach = Math.max(1.15, d)
	const target = world(bird, { x: 0, y: 0.03, z: reach })
	if (!supported(target) || blocked({ ...bird, y: 0.15 }, target, 0.12)) return null
	// He drives the bill through your place. Inside a bill's length, or up against
	// a wall, he must stab down as usual or the point would pass over your head.
	if (bird.followThrough && d > billLength) {
		const far = reach + Math.min(bird.followThrough, d - billLength)
		const end = world(bird, { x: 0, y: 0.03, z: far })
		if (supported(end) && !blocked(target, end, 0.12)) return far
	}
	return reach
}

// Told once, as the point of the bill draws level with somebody who has only just stepped off its line.
function graze(bird, tip, player, emit) {
	const s = Math.sin(bird.yaw),
		c = Math.cos(bird.yaw)
	const along = (p) => (p.x - bird.x) * s + (p.z - bird.z) * c
	if (bird.grazed || along(player) <= 0 || along(tip) < along(player)) return
	bird.grazed = true
	const off = Math.abs((player.x - bird.x) * c - (player.z - bird.z) * s)
	if (off < SHAVE) emit('shave', { ...tip, closeness: 1 - off / SHAVE })
}

// He has broken a pot instead of you. Once his bill is free he strides past your shoulder and round to
// the far side of the pieces, where you can see what he thinks of them.
// Linger and you get all of it. Walk out on him and he is after you at once, and much more put out.
function sulk(bird, t, dt, player, { clear, emit, over }) {
	const age = t - bird.sulk.at
	const { x, z } = bird.sulk
	if (bird.attackAt !== null && age >= (bird.pinned ?? pinned) + recovery) bird.attackAt = null
	bird.gaze = gazed(bird, player, dt)
	// Each change makes a new record, for the sake of the replay.
	const off = Math.hypot(player.x - x, player.z - z)
	const nearest = Math.min(off, bird.sulk.nearest ?? Infinity)
	if (nearest !== bird.sulk.nearest) bird.sulk = { ...bird.sulk, nearest }
	const walkedOut = !over() && off > nearest + SULK.away
	if (age >= SULK.step && age < SULK.said && walkedOut && bird.sulk.left === undefined) {
		bird.sulk = { ...bird.sulk, left: t }
		emit('huff', { x: bird.x, y: 1.7, z: bird.z, left: true })
	}
	const { left } = bird.sulk
	if (left !== undefined) {
		bird.yaw = Math.atan2(player.x - bird.x, player.z - bird.z)
		if (t - left >= SULK.snub) resume(bird, t, SULK.slight)
		return
	}
	if (age >= SULK.step) {
		if (!bird.sulk.stand) bird.sulk = { ...bird.sulk, stand: standOver(bird, player, clear) }
		const { stand } = bird.sulk
		const far = Math.hypot(stand.x - bird.x, stand.z - bird.z)
		if (far > 0.01) {
			const step = Math.min(SULK.pace * dt, far)
			bird.yaw = Math.atan2(stand.x - bird.x, stand.z - bird.z)
			bird.x += Math.sin(bird.yaw) * step
			bird.z += Math.cos(bird.yaw) * step
			bird.stride += (step * Math.PI) / 1.7
		} else bird.yaw = Math.atan2(x - bird.x, z - bird.z)
	}
	if (age >= SULK.turn && age - dt < SULK.turn) emit('huff', { x: bird.x, y: 1.7, z: bird.z })
	// After the last pot there is nobody left to go after.
	if (age >= SULK.end && !over()) resume(bird, t, SULK.hurry)
}

function resume(bird, t, hurry) {
	bird.sulk = null
	bird.attackAt = null
	bird.readyAt = t + 0.2
	bird.pace += hurry
}

// Straight across from you if he can get there, or else as near to it as the walls and the pots allow.
function standOver(bird, player, clear) {
	const { x, z } = bird.sulk
	const across = Math.atan2(x - player.x, z - player.z)
	for (const turn of [0.25, -0.25, 0.7, -0.7, 1.2, -1.2, 1.7, -1.7]) {
		const stand = {
			x: x + Math.sin(across + turn) * SULK.near,
			y: 0,
			z: z + Math.cos(across + turn) * SULK.near,
		}
		if (clear(bird, stand)) return stand
	}
	return { x: bird.x, y: 0, z: bird.z }
}

// How fast time runs, at the least, for somebody who stands still before one who `tracks`: he comes at
// full speed, winds up in half of it, and once he has made up his mind the moment is yours.
export function braved(bird, t) {
	if (!bird.tracks || bird.downAt !== null) return 0
	const age = bird.attackAt === null ? Infinity : t - bird.attackAt
	return age < bird.tracks ? 0.4 : age < impact ? 0 : 1
}

// The sight line and flight use the same oriented head and breast. Transform the
// sweep into a unit sphere, then return the outward normal in world metres.
export function heronHit(bird, t, a, b, radius) {
	if (bird.downAt !== null || t < bird.enterAt) return null
	const pose = heronPose(bird, t)
	const c = Math.cos(bird.yaw),
		s = Math.sin(bird.yaw)
	let hit = null
	function part(local, x, y, z, precision) {
		const center = world(bird, local)
		const scaled = (p) => [
			((p.x - center.x) * c - (p.z - center.z) * s) / (x + radius),
			(p.y - center.y) / (y + radius),
			((p.x - center.x) * s + (p.z - center.z) * c) / (z + radius),
		]
		const start = scaled(a),
			end = scaled(b)
		const d = end.map((v, i) => v - start[i])
		const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
		const gap = dot(start, start) - 1,
			length = dot(d, d),
			approach = -dot(start, d)
		const disc = approach * approach - length * gap
		if (gap > 0 && (approach <= 0 || disc < 0)) return
		const time = gap <= 0 ? 0 : (approach - Math.sqrt(disc)) / length
		if (time > 1 || (hit && time >= hit.time)) return
		const nx = (start[0] + time * d[0]) / (x + radius),
			ny = (start[1] + time * d[1]) / (y + radius),
			nz = (start[2] + time * d[2]) / (z + radius)
		const n = Math.hypot(nx, ny, nz) || 1
		const normal = { x: (nx * c + nz * s) / n, y: ny / n, z: (nz * c - nx * s) / n }
		const point = {
			x: a.x + (b.x - a.x) * time - normal.x * radius,
			y: a.y + (b.y - a.y) * time - normal.y * radius,
			z: a.z + (b.z - a.z) * time - normal.z * radius,
		}
		hit = { time, point, normal, precision, foe: bird }
	}
	part(pose.head, heronHeadRadius, heronHeadRadius, heronHeadRadius, true)
	part(pose.body, 0.5, 0.42, 0.69, pose.stuck === 1)
	return hit
}
