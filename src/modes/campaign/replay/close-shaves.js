import T from '../tune.js'

const contact = T.radius + T.ballRadius
const narrow = 0.45 // metres of daylight between ball and body, beyond which the scarf hangs still
const graze = 0.1 // metres of daylight that still earns the full tug
const shoulder = 0.55 // metres above her soles
const teleport = 1 // metres between two frames, farther than any dash

// Read the finished recording once for enemy balls that flew past her shoulder,
// each at its closest. A ball counts only if it was seen coming and then going,
// still in its first flight. `clear` says whether open air lay between two points.
export function findCloseShaves(frames, facts, until, clear) {
	const caught = new Map()
	for (const f of facts) if (f.kind === 'catch') caught.set(f.ball, f.t)
	const closest = new Map()
	for (let i = 1; i < frames.length && frames[i].t <= until; i++) {
		const a = frames[i - 1],
			b = frames[i]
		if (Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) > teleport) continue
		for (const from of a.balls) {
			if (from[4] || from[8]) continue
			const to = b.balls.find((ball) => ball[0] === from[0])
			if (!to || to[4] || to[8] || to[10] !== from[10]) continue
			const x0 = from[1] - a.p[0],
				z0 = from[3] - a.p[2]
			const dx = to[1] - b.p[0] - x0,
				dz = to[3] - b.p[2] - z0
			const k = -(x0 * dx + z0 * dz) / (dx * dx + dz * dz)
			if (!(k > 0 && k <= 1)) continue
			const x = x0 + dx * k,
				z = z0 + dz * k
			const away = Math.hypot(x, z)
			const gap = away - contact
			// A real overlap would have knocked her down. Allow only the slip between two samples.
			if (gap < -0.1) continue
			if (gap >= (closest.get(from[0])?.gap ?? narrow)) continue
			const feet = a.p[1] + (b.p[1] - a.p[1]) * k
			const height = from[2] + (to[2] - from[2]) * k - feet
			if (height < 0.25 || height > T.height) continue
			const t = a.t + (b.t - a.t) * k
			if (caught.get(from[0]) >= t) continue
			const c = Math.cos(b.p[3]),
				s = Math.sin(b.p[3])
			const right = x * c - z * s,
				back = x * s + z * c
			// One that crosses in front of her face never reaches the cloth.
			if (-back > Math.abs(right)) continue
			const px = a.p[0] + (b.p[0] - a.p[0]) * k,
				pz = a.p[2] + (b.p[2] - a.p[2]) * k
			if (!clear({ x: px, y: feet + shoulder, z: pz }, { x: px + x, y: feet + height, z: pz + z }))
				continue
			// The wake draws the cloth out towards the ball and along after it.
			const ease = Math.min(1, (narrow - gap) / (narrow - graze))
			const pull = 1.7 * ease * ease * (3 - 2 * ease)
			const speed = Math.hypot(to[5], to[7]) || 1
			closest.set(from[0], {
				gap,
				at: t,
				side: right < 0 ? -1 : 1,
				x: pull * ((0.8 * x) / away + (0.6 * to[5]) / speed),
				y: pull * 0.3,
				z: pull * ((0.8 * z) / away + (0.6 * to[7]) / speed),
			})
		}
	}
	return [...closest.values()]
}
