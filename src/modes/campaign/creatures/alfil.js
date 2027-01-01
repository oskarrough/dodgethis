import { bump, clamp, ease } from './motion.js'
import { facing, settle, stood } from './weight.js'

// Alfil: an upright, human-proportioned ceramic fencer who works cover in quick steps.
// Steps out from behind a pillar to plant wide, coils far back for a clear warning, whips a fast flat
// throw, then shifts off the line. One clean headshot drops him; a torso hit staggers and cracks him,
// and the second drops him.

export const ALFIL = {
	pace: 4.9, // m/s footwork between cover and peek
	windup: 0.54, // s of clear fencer coil before release
	follow: 0.36, // s of lunge follow-through after release
	stagger: 0.62, // s reeled back by a torso hit
	pause: [1.35, 1.95], // s between attacks while engaged
	ballSpeed: 13.2, // m/s across the ground (fast enough to pressure, clear to dodge)
	loft: 0.14, // low flat drive
	headRadius: 0.26, // clean headshot sphere matched to drawn porcelain helm + crest
	torsoRadius: 0.34, // readable upright chest/waist
	radius: 0.42, // solid body footprint
	closeDist: 4.4, // metres: inside this he steps back/sideways to keep fencer distance
}

const gait = {
	pace: ALFIL.pace,
	turn: 17,
	look: 24,
	quick: 13,
	shove: 12,
	pull: 155,
	drag: 11,
	tread: 2.1,
}

export function createAlfil(spec, index = 0) {
	const x = spec.x
	const z = spec.z
	const peekX = spec.peekX ?? x
	const peekZ = spec.peekZ ?? z
	const yaw = spec.yaw ?? 0
	return {
		index,
		x,
		y: 0,
		z,
		yaw,
		homeX: x,
		homeZ: z,
		peekX,
		peekZ,
		range: spec.range ?? 16,
		mode: 'guard', // 'guard' | 'stepOut' | 'windup' | 'follow' | 'stepBack' | 'stagger'
		since: 0,
		nextAt: spec.firstAt ?? 0.7 + index * 0.35,
		attackAt: null, // kept null unless actively winding/throwing so weight.js tracks footwork
		throwAt: -Infinity,
		staggerAt: -Infinity,
		hurt: false,
		downAt: null,
		headshot: false,
		stride: index * 1.7,
		side: spec.side ?? (peekX >= x ? 1 : -1),
		weight: null,
	}
}

export function createAlfils(list = []) {
	return list.map((spec, i) => createAlfil(spec, i))
}

// World-space pose points (hips, chest, head, hand) shared by both drawing and hit detection,
// so what you aim at is always where the ball actually lands.
export function alfilPose(a, t) {
	const downAge = a.downAt !== null ? Math.max(0, t - a.downAt) : 0
	const fallen = a.downAt !== null ? ease(downAge / 0.44) : 0
	const age = Math.max(0, t - a.since)

	let coil = 0
	let lunge = 0
	let stagger = 0
	if (a.downAt === null) {
		if (a.mode === 'windup') {
			coil = ease(age / (ALFIL.windup * 0.78))
		} else if (a.mode === 'follow') {
			const k = clamp(age / ALFIL.follow)
			// Snap from full coil through the lunge into a crisp hold, then relax smoothly.
			lunge = (1 - ease((k - 0.55) / 0.45)) * ease(age / 0.09)
			coil = (1 - ease(age / 0.08)) * 0.8
		} else if (a.mode === 'stagger') {
			const k = clamp(age / ALFIL.stagger)
			stagger = ease(age / 0.11) * (bump(k) * 0.95 + (1 - ease((k - 0.52) / 0.48)) * 0.35)
		}
	}

	const go = a.downAt === null ? (a.weight?.go ?? 0) : 0
	const rock = a.downAt === null ? clamp(a.weight?.rock ?? 0, -0.35, 0.35) : 0
	const look = a.downAt === null ? clamp(a.weight?.look ?? 0, -0.9, 0.9) : 0

	// Always alive: fencer's light bounce on the balls of the feet when guarding.
	const idle = a.downAt === null ? (1 - go) * (1 - coil) * (1 - lunge) * (1 - stagger) : 0
	const breath = idle * Math.sin(t * 3.1 + a.index * 1.4)
	const shift = idle * Math.sin(t * 1.9 + a.index * 2.1)

	const drop =
		0.16 * coil + 0.24 * lunge + 0.08 * stagger + 0.035 * Math.abs(Math.sin(a.stride)) * go
	const hipY = (0.94 - drop + 0.025 * breath) * (1 - fallen) + 0.18 * fallen
	const fwd = -0.18 * coil + 0.36 * lunge - 0.24 * stagger - 0.42 * fallen
	const lean =
		-0.22 * coil +
		0.34 * lunge -
		0.42 * stagger +
		rock * 0.35 +
		(a.headshot ? -1.45 : -1.25) * fallen
	const twist = -0.68 * coil + 0.52 * lunge + 0.35 * stagger * a.side + 0.08 * shift

	// Match drawn alfil-figure.js offsets (pelvis=hipY, cuirass=+0.38, helm=+0.90) to the millimetre.
	const headY = hipY + 0.88 * Math.cos(lean) - 0.08 * fallen
	const headZ = fwd + 0.88 * Math.sin(lean) + 0.04 * lunge
	const torsoY = hipY + 0.38 * Math.cos(lean)
	const torsoZ = fwd + 0.38 * Math.sin(lean)
	const handLocal = {
		x: 0.32 + 0.22 * coil - 0.1 * lunge,
		y: hipY + 0.42 + 0.12 * coil - 0.06 * lunge,
		z: fwd - 0.42 * coil + 0.68 * lunge,
	}

	return {
		t,
		coil,
		lunge,
		stagger,
		fallen,
		downAge,
		headshot: a.headshot,
		hurt: a.hurt,
		go,
		stride: a.stride,
		rock,
		look,
		breath,
		shift,
		hipY,
		fwd,
		lean,
		twist,
		head: { x: 0.04 * shift, y: headY, z: headZ },
		torso: { x: 0.03 * shift, y: torsoY, z: torsoZ },
		pelvis: { x: 0.02 * shift, y: hipY - 0.08, z: fwd * 0.85 },
		hand: handLocal,
		holdingBall: a.downAt === null && a.mode === 'windup',
	}
}

function localToWorld(a, p, yaw) {
	const s = Math.sin(yaw),
		c = Math.cos(yaw)
	return {
		x: a.x + p.x * c + p.z * s,
		y: a.y + p.y,
		z: a.z - p.x * s + p.z * c,
	}
}

export function alfilReleasePoint(a, t) {
	const pose = alfilPose(a, t)
	return localToWorld(a, { x: 0.24, y: pose.hipY + 0.44, z: pose.fwd + 0.65 }, a.yaw)
}

// Swept sphere hit against head (precision: true -> 1-shot drop) and upright torso (2 spheres -> stagger/drop).
export function alfilHit(a, t, start, end, radius, roundHit) {
	if (a.downAt !== null) return null
	const pose = alfilPose(a, t)
	const yaw = facing(a, Math.max(pose.coil, pose.lunge))
	const head = localToWorld(a, pose.head, yaw)
	const chest = localToWorld(a, pose.torso, yaw)
	const waist = localToWorld(a, pose.pelvis, yaw)

	const hitHead = roundHit(start, end, radius, [head, ALFIL.headRadius, true])
	const hitChest = roundHit(start, end, radius, [chest, ALFIL.torsoRadius, false])
	const hitWaist = roundHit(start, end, radius, [waist, ALFIL.torsoRadius * 0.92, false])

	let best = null
	for (const candidate of [hitHead, hitChest, hitWaist]) {
		if (!candidate) continue
		// Generous headshot tie-breaker when a shot grazes both upper chest and chin.
		if (
			!best ||
			candidate.time < best.time - 0.015 ||
			(candidate.precision && !best.precision && candidate.time <= best.time + 0.025)
		)
			best = candidate
	}
	return best ? { ...best, alfil: a } : null
}

function stepToward(a, tx, tz, pace, dt, blocked, supported) {
	const dx = tx - a.x,
		dz = tz - a.z
	const dist = Math.hypot(dx, dz)
	if (dist < 0.08) return true
	const step = Math.min(pace * dt, dist)
	const nx = a.x + (dx / dist) * step
	const nz = a.z + (dz / dist) * step
	if (
		!supported({ x: nx, z: nz }) ||
		blocked({ x: a.x, y: 0.4, z: a.z }, { x: nx, y: 0.4, z: nz }, ALFIL.radius)
	)
		return true
	a.x = nx
	a.z = nz
	a.stride += (step * Math.PI) / 0.85
	return dist - step < 0.08
}

export function stepAlfils(alfils, t, dt, player, env) {
	const { blocked, supported, emit, launch, random } = env
	const before = stood(alfils)

	for (const a of alfils) {
		if (a.downAt !== null) continue
		const dx = player.x - a.x,
			dz = player.z - a.z
		const dist = Math.hypot(dx, dz)
		if (dist > 0.001) a.yaw = Math.atan2(dx, dz)

		const eye = { x: player.x, y: player.y + 1.05, z: player.z }
		const head = { x: a.x, y: 1.55, z: a.z }
		const peekHead = { x: a.peekX, y: 1.55, z: a.peekZ }
		const seesNow = dist <= a.range && !blocked(head, eye, 0.08)
		const seesFromPeek =
			Math.hypot(player.x - a.peekX, player.z - a.peekZ) <= a.range && !blocked(peekHead, eye, 0.08)
		const age = t - a.since

		if (a.mode === 'stagger') {
			a.attackAt = null
			if (age >= ALFIL.stagger) {
				a.mode = 'guard'
				a.since = t
				a.nextAt = Math.min(a.nextAt, t + 0.45)
			}
			continue
		}

		if (a.mode === 'windup') {
			a.attackAt = a.since
			if (age >= ALFIL.windup) {
				const from = alfilReleasePoint(a, t)
				if (!blocked(from, eye, 0.08)) launch(a, from)
				a.mode = 'follow'
				a.since = t
				a.throwAt = t
				a.attackAt = a.since
				const [lo, hi] = ALFIL.pause
				a.nextAt = t + ALFIL.follow + lo + random() * (hi - lo)
			}
			continue
		}

		if (a.mode === 'follow') {
			a.attackAt = a.since
			if (age >= ALFIL.follow) {
				a.attackAt = null
				a.mode = 'stepBack'
				a.since = t
			}
			continue
		}

		a.attackAt = null

		// If the player rushes close, take a brisk fencer's retreat/sidestep to keep shooting space.
		if (a.mode === 'guard' && dist < ALFIL.closeDist && seesNow) {
			const rx = -dx / (dist || 1),
				rz = -dz / (dist || 1)
			const sx = -rz * a.side,
				sz = rx * a.side
			stepToward(
				a,
				a.x + (rx * 0.55 + sx * 0.8) * 2,
				a.z + (rz * 0.55 + sz * 0.8) * 2,
				ALFIL.pace,
				dt,
				blocked,
				supported,
			)
		}

		if (a.mode === 'stepOut') {
			const arrived = stepToward(a, a.peekX, a.peekZ, ALFIL.pace * 1.12, dt, blocked, supported)
			if (arrived || age > 0.75) {
				if (seesNow) {
					a.mode = 'windup'
					a.since = t
					a.attackAt = t
					emit('windup', { x: a.x, z: a.z, creature: 'gaban' })
				} else {
					a.mode = 'guard'
					a.since = t
					a.nextAt = t + 0.35
				}
			}
			continue
		}

		if (a.mode === 'stepBack') {
			const arrived = stepToward(a, a.homeX, a.homeZ, ALFIL.pace * 0.9, dt, blocked, supported)
			if (arrived || age > 0.85) {
				a.mode = 'guard'
				a.since = t
			}
			continue
		}

		// Guard: wait for the player to enter range / sightline, then step out briskly to plant & throw!
		if (t >= a.nextAt && (seesNow || seesFromPeek)) {
			const atPeek = Math.hypot(a.x - a.peekX, a.z - a.peekZ) < 0.25
			if (atPeek && seesNow) {
				a.mode = 'windup'
				a.since = t
				a.attackAt = t
				emit('windup', { x: a.x, z: a.z, creature: 'gaban' })
			} else if (seesFromPeek) {
				a.mode = 'stepOut'
				a.since = t
			} else {
				a.nextAt = t + 0.2
			}
		}
	}

	settle(alfils, before, dt, gait)
}
