import T from '../tune.js'
import { impressions, slyTime } from './copycat-impressions.js'
import { bridge, copycatMind } from './copycat-mind.js'

// The Copycat's moments for Studio. A player made of nothing but instructions crosses the bridge in
// front of the real mind, and each frame is kept, so the scrubber can go to any of them.

const { atan2, floor, hypot, min, PI } = Math
const FRAME = 1 / 60

// `go(t, u)` is how the player moves at `t`, having come `u` metres along the bridge.
// `from` is the mode the clip opens on, `before` how much earlier, and `end` how long it lasts.
// `won` is whom you have beaten, and has you look at it.
const across = (u) => u > 0.05 && u < 0.25 // early enough for the first gap
const plays = (id, name, from, before, end, go) => ({ id, name, from, before, end, go })
export const copycatScenes = [
	plays('fall', 'Into the gap', 'fall', 1, 3.2, (t, u) => ({ west: u < 0.5 ? 1 : 0 })),
	plays('hop', 'Over the gap', 'hop', 0.8, 2.4, (t, u) => ({
		west: u < 0 ? 1 : 0,
		jump: across(u),
	})),
	plays('bump', 'Into the arch', 'bump', 1, 2, (t, u) => ({
		west: u < 5 ? 1 : 0,
		jump: across(u),
	})),
	// Over, back for a run-up, and a dead stop.
	plays('slide', 'Under the arch', 'slide', 0.8, 4, (t, u, { splat }) => ({
		west:
			splat === null ? 1 : splat < 1.2 ? 0 : splat < 1.7 ? -1 : splat > 2.6 && splat < 2.95 ? 1 : 0,
		jump: across(u),
	})),
	plays('fuss', 'Left behind', 'fuss', 0.6, 5.4, (t, u) => ({ west: u < 19 ? 1 : 0 })),
	plays('ball', 'Struck by a ball', 'bopped', 0.4, 3.2, (t, u) => ({
		west: u < -4 ? 1 : 0,
		bop: t > 3,
	})),
	...Object.entries(impressions).map(([id, { time }]) => ({
		id,
		name: `As the ${id[0].toUpperCase()}${id.slice(1)}`,
		from: 'act',
		before: 0.4,
		end: slyTime + time + 2.4,
		won: [id],
		go: (t, u) => ({ west: u < 0 ? 1 : 0 }),
	})),
]

export function playScene({ from, before, end, won, go }) {
	const mind = copycatMind(() => won ?? [])
	const p = {
		x: bridge.x + 10,
		y: bridge.y,
		z: bridge.z - 0.3,
		vx: 0,
		vy: 0,
		yaw: PI / 2,
		pitch: 0,
		grounded: true,
	}
	const frames = []
	const since = {}
	let opens = null
	for (let t = 0; t < 40; t += FRAME) {
		const { west, jump, bop } = go(t, bridge.x - p.x, {
			splat: since.splat === undefined ? null : t - since.splat,
		})
		p.vx += (-west * T.speed - p.vx) * min(1, T.accel * FRAME)
		if (jump && p.grounded) {
			p.vy = T.jump
			p.grounded = false
		}
		if (!p.grounded) {
			p.vy -= T.gravity * FRAME
			p.y += p.vy * FRAME
			if (p.y <= bridge.y) {
				p.y = bridge.y
				p.grounded = true
			}
		}
		p.x += p.vx * FRAME
		if (won) {
			const dx = mind.x - p.x,
				dz = mind.z - p.z
			p.yaw = atan2(-dx, -dz)
			p.pitch = atan2(mind.y + 0.45 - p.y - T.eye, hypot(dx, dz))
		}
		const was = mind.mode
		if (bop && !since.bopped) mind.bop(-8, 2)
		mind.step(FRAME, p)
		mind.cues.length = 0
		if (mind.mode !== was) since[mind.mode] ??= t
		if (opens === null && mind.mode === from) opens = frames.length
		frames.push({
			x: mind.x,
			y: mind.y,
			z: mind.z,
			yaw: mind.yaw,
			pose: mind.pose,
			you: { x: p.x, y: p.y, z: p.z },
		})
		if (opens !== null && frames.length > opens + end / FRAME) break
	}
	const first = Math.max(0, (opens ?? 0) - floor(before / FRAME))
	return {
		at: (t) => frames[min(frames.length - 1, first + floor(t / FRAME + 1e-6))],
	}
}
