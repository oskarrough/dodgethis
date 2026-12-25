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
export const copycatScenes = [
	{
		id: 'meet',
		name: 'Meet',
		from: 'spot',
		before: 1,
		end: 5,
		go: (t, u) => ({ west: u < -6 ? 1 : 0 }),
	},
	{
		id: 'overshoot',
		name: 'Overshoot',
		from: 'skid',
		before: 0.4,
		end: 2.2,
		go: (t, u) => ({ west: u < 7 ? 1 : 0 }),
	},
	{
		id: 'tiptoe',
		name: 'Tiptoe back',
		from: 'tiptoe',
		before: 0.3,
		end: 5.5,
		go: (t, u) => ({ west: u < 7 ? 1 : 0 }),
	},
	{
		id: 'caught',
		name: 'Caught out',
		from: 'tiptoe',
		before: 0.2,
		end: 2.5,
		go: (t, u, it) => ({ west: u < 7 || it.mode === 'scramble' || it.sneaking > 0.8 ? 1 : 0 }),
	},
	{
		id: 'jump',
		name: 'Copy a jump',
		from: 'mimic',
		before: 0.2,
		end: 4,
		go: (t, u, it) => ({ west: u < 7 ? 1 : 0, jump: it.standing > 1 && it.standing < 1.05 }),
	},
	{
		id: 'win',
		name: 'It wins',
		from: 'won',
		before: 1.2,
		end: 6,
		go: (t, u) => ({ west: u < 16.6 ? 1 : 0 }),
	},
	{
		id: 'lose',
		name: 'It loses',
		from: 'lost',
		before: 2.2,
		end: 7,
		go: (t, u) => ({ west: u < 16.6 ? 1 : 0, jump: u > 7.5 && u < 7.8 }),
	},
	{
		id: 'ball',
		name: 'Struck by a ball',
		from: 'bopped',
		before: 0.4,
		end: 3.2,
		go: (t, u) => ({ west: u < -3 ? 1 : 0, bop: t > 6 }),
	},
	...Object.entries(impressions).map(([id, { time }]) => ({
		id,
		name: `As the ${id[0].toUpperCase()}${id.slice(1)}`,
		from: 'act',
		before: 0.4,
		end: slyTime + time + 2.4,
		won: [id],
		go: (t, u) => ({ west: u < 7 ? 1 : 0 }),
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
		const been = (mode) => (mind.mode === mode ? t - since[mode] : 0)
		const { west, jump, bop } = go(t, bridge.x - p.x, {
			mode: mind.mode,
			sneaking: been('tiptoe'),
			standing: been('mimic'),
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
		if (mind.mode !== was) since[mind.mode] = t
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
