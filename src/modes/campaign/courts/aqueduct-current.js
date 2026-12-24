// Pure-JS aqueduct channel geometry and bounded water current for ordinary campaign balls.
// Shared by aqueduct-water.js (visuals + spatial audio) and, once wired, sim.js (ball current).

export const WATER_Y = 0.016
export const CLOUD_Y = -14.9 // world y = -14.0 (skyline cloud sea)

// Local coordinates on island-level-2 (world offset supplied by buildArchipelago()).
export const AQUEDUCT_CHANNEL = {
	cx: -5.5,
	width: 1.66,
	sourceZ: 12.18,
	kerbSouthZ: -3.26,
	kerbNorthZ: -3.74,
	lipZ: -4.0,
	lipY: 0,
	footWidth: 2.35,
	lipR: 0.34,
	throwZ: 0.85,
	speed: 2.35, // m/s northward (-Z), matching the visual current
}

// The slot in the north kerb where the channel runs out, passed to aqueduct(..., { northGaps }).
// Wide enough for a drifting ball, too narrow for a traveller who follows the water.
export const channelOutletGap = [AQUEDUCT_CHANNEL.cx, 0.25]

export const AQUEDUCT_TOWER = {
	cx: -1.66,
	width: 1.62,
	backZ: -8.32,
	lipZ: -7.225,
	lipY: 4.82,
	footWidth: 2.65,
	lipR: 0.38,
	throwZ: 0.92,
}

const STREAM_DRAG = 6 // 1/s velocity coupling into the current
const CENTER_PULL = 1.4 // 1/s gentle drift away from banks toward the channel centreline
const MAX_CENTER_SPEED = 0.65 // m/s cap on cross-channel centring
const TOUCH_CLEARANCE = 0.08 // m above water surface that still counts as touching the stream
const DEPTH_MARGIN = 0.12 // m below deck surface; ignores balls underneath the island
const MAX_VERTICAL_SPEED = 2.4 // m/s; fast arcs and bounces skim past until they settle
const FLOAT_LIFT = 0.005 // m above deck so a carried ball glides without dry-floor micro-bounces
const STALL_SPEED = 0.35 // m/s; below this (e.g. blocked by a solid kerb) normal linger cleanup runs
const MAX_CARRY_TIME = 14 // s hard safety cap so a trapped ball never lives forever

// Derive world-space stream segments from the actual built Archipelago geometry.
export function aqueductSegments(archipelago) {
	const island = archipelago?.islands?.find((i) => i.level === 2)
	if (!island) return []
	const { x: ox, y: oy, z: oz } = island.offset
	const slab = island.forms?.find((f) => f.clay === 'celadon' && f.top === 0 && f.d > 10)
	const cx = slab ? slab.x : AQUEDUCT_CHANNEL.cx
	const width = slab ? Math.min(AQUEDUCT_CHANNEL.width, slab.w - 0.12) : AQUEDUCT_CHANNEL.width
	const lipZ = slab ? slab.z - slab.d / 2 : AQUEDUCT_CHANNEL.lipZ
	const deckY = oy + (slab ? slab.top : AQUEDUCT_CHANNEL.lipY)
	return [
		{
			x0: ox + cx,
			z0: oz + AQUEDUCT_CHANNEL.sourceZ,
			x1: ox + cx,
			z1: oz + lipZ,
			width,
			deckY,
			waterY: deckY + WATER_Y,
			speed: AQUEDUCT_CHANNEL.speed,
		},
	]
}

// Evaluate one list of straight stream segments against an ordinary ball.
// Each segment flows from (x0, z0) to (x1, z1) at `speed`, so chained segments
// carry a ball smoothly around corners without a separate physics engine.
export function createWaterCurrent(segments, ballRadius) {
	const prepared = segments
		.map((s) => {
			const dx = s.x1 - s.x0
			const dz = s.z1 - s.z0
			const length = Math.hypot(dx, dz)
			if (length < 1e-4) return null
			const tx = dx / length
			const tz = dz / length
			return {
				...s,
				length,
				tx,
				tz,
				nx: -tz, // left-hand lateral unit normal
				nz: tx,
				halfW: s.width / 2,
				floatY: s.deckY + ballRadius + FLOAT_LIFT,
			}
		})
		.filter(Boolean)

	if (!prepared.length) return null

	function sample(ball) {
		for (const seg of prepared) {
			if (ball.y < seg.deckY - DEPTH_MARGIN) continue
			if (ball.y - ballRadius > seg.waterY + TOUCH_CLEARANCE) continue
			const rx = ball.x - seg.x0
			const rz = ball.z - seg.z0
			const along = rx * seg.tx + rz * seg.tz
			if (along < 0 || along > seg.length) continue
			const across = rx * seg.nx + rz * seg.nz
			if (Math.abs(across) > seg.halfW) continue
			return { seg, across }
		}
		return null
	}

	return {
		segments: prepared,
		// Apply bounded fluid drag and shallow buoyancy to a settled ball touching the stream.
		// Returns true while the ball is actively being carried (so sim.js can pause dry-floor
		// linger expiry until it stalls or leaves the stream). Never teleports past obstacles.
		step(ball, dt, gravity) {
			if (!ball.bounced || Math.abs(ball.vy) > MAX_VERTICAL_SPEED) return false
			const hit = sample(ball)
			if (!hit) return false
			const { seg, across } = hit

			// Couple horizontal velocity toward stream tangent + gentle centring away from banks.
			const centerV = Math.max(-MAX_CENTER_SPEED, Math.min(MAX_CENTER_SPEED, -across * CENTER_PULL))
			const targetVx = seg.tx * seg.speed + seg.nx * centerV
			const targetVz = seg.tz * seg.speed + seg.nz * centerV
			const k = 1 - Math.exp(-STREAM_DRAG * dt)
			ball.vx += (targetVx - ball.vx) * k
			ball.vz += (targetVz - ball.vz) * k

			// Shallow buoyancy onto the water sheet: counter gravity in full and damp bob toward floatY.
			const liftV = Math.max(-1.2, Math.min(1.2, (seg.floatY - ball.y) * 14))
			const kv = 1 - Math.exp(-14 * dt)
			ball.vy += (liftV - ball.vy) * kv + gravity * dt

			// Only suspend linger expiry while the ball is actually making headway and under cap.
			const flowSpeed = ball.vx * seg.tx + ball.vz * seg.tz
			if (flowSpeed < STALL_SPEED) return false
			ball.waterTime = (ball.waterTime ?? 0) + dt
			if (ball.waterTime >= MAX_CARRY_TIME) return false
			ball.rest = 0
			return true
		},
	}
}

export function createAqueductCurrent(archipelago, ballRadius) {
	return createWaterCurrent(aqueductSegments(archipelago), ballRadius)
}
