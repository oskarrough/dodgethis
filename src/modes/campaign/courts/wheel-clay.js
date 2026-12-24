import { wheelWalls } from '../wheel.js'
import { wallAt } from './wheel-pot.js'

// What a ball meets at the Wheel's home: the pot as you see it, belly, neck and lip, with its openings
// wherever they have turned to, and the jar inside it. The simulation asks for it through `pots`.
const rows = 30
const rad = Math.PI / 180
const { hypot, min, max, sin, cos, abs } = Math

export function potClay(pot, jar) {
	const { x, y, z, thick, height } = pot
	const spine = Array.from({ length: rows + 1 }, (_, i) => {
		const h = (height * i) / rows
		const wall = wallAt(h)
		const slope = (wallAt(h + 0.02).middle - wallAt(h - 0.02).middle) / 0.04
		// Half its thickness, square to the slope of the wall.
		return { h, r: wall.middle, half: ((thick / 2) * wall.thick) / hypot(1, slope) }
	})
	const spineAt = (h) => {
		const i = min(rows - 1, max(0, Math.floor((h / height) * rows)))
		const a = spine[i],
			b = spine[i + 1]
		const u = (h - a.h) / (b.h - a.h)
		return { h, r: a.r + (b.r - a.r) * u, half: a.half + (b.half - a.half) * u }
	}
	// Each stretch of wall from edge to edge. The ends are drawn in by the thickness they are rounded by.
	const walls = wheelWalls(pot).map(({ from, to, bottom, height: top }) => {
		const low = bottom + spineAt(bottom).half
		const high = top - spineAt(top).half
		const line = [spineAt(low), ...spine.filter((p) => p.h > low && p.h < high), spineAt(high)]
		return { middle: ((from + to) / 2) * rad, reach: ((to - from) / 2) * rad, line }
	})

	const clay = { id: 'wheel-pot', angle: 0, fired: false, touch }

	function toWall(px, h, pz) {
		const out = hypot(px, pz)
		const bearing = Math.atan2(px, pz) - clay.angle
		let best = Infinity
		for (const { middle, reach, line } of walls) {
			const off = Math.atan2(sin(bearing - middle), cos(bearing - middle))
			const past = off - max(-reach, min(reach, off))
			const r = out * cos(past)
			const aside = out * sin(past)
			for (let i = 1; i < line.length; i++) {
				const a = line[i - 1],
					b = line[i]
				const dr = b.r - a.r,
					dh = b.h - a.h
				const k = max(0, min(1, ((r - a.r) * dr + (h - a.h) * dh) / (dr * dr + dh * dh)))
				const gap = hypot(r - a.r - k * dr, h - a.h - k * dh, aside)
				best = min(best, gap - a.half - k * (b.half - a.half))
			}
		}
		return best
	}
	function toJar(px, h, pz) {
		if (!jar.home || jar.full) return Infinity
		const s = jar.size
		const out = hypot(px, pz)
		return min(
			hypot(out, h - jar.up - 0.8 * s) - 1.1 * s,
			hypot(out, h - jar.up - 1.55 * s) - 0.6 * s,
		)
	}

	// The first touch of a ball, or of a line of sight if `radius` is 0, on its way from a to b.
	function touch(a, b, radius) {
		const from = { x: a.x - x, y: a.y - y, z: a.z - z }
		const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
		const length = hypot(d.x, d.y, d.z)
		if (length < 1e-9) return null
		// Nothing of it, or of her in the air, lies outside this ball.
		const middle = 2.7
		const near = 3.4 + radius
		const m = from.y - middle
		const along = -(from.x * d.x + m * d.y + from.z * d.z) / length
		const c = from.x ** 2 + m * m + from.z ** 2 - near * near
		const inside = along * along - c
		if (inside < 0 || along + Math.sqrt(inside) < 0) return null
		let gone = max(0, along - Math.sqrt(inside))
		for (let i = 0; i < 90 && gone <= length; i++) {
			const k = gone / length
			const p = [from.x + d.x * k, from.y + d.y * k, from.z + d.z * k]
			const wall = toWall(...p)
			const her = toJar(...p)
			const gap = min(wall, her)
			if (gap <= radius + 1e-3) {
				const field = her < wall ? toJar : toWall
				const e = 1e-3
				const slope = [0, 1, 2].map((j) => {
					const more = [...p],
						less = [...p]
					more[j] += e
					less[j] -= e
					return field(...more) - field(...less)
				})
				const size = hypot(...slope) || 1
				const [nx, ny, nz] = slope.map((v) => v / size)
				// Already leaving it: a ball set down against the clay may go.
				if (nx * d.x + ny * d.y + nz * d.z >= 0) {
					gone += max(0.01, abs(gap - radius))
					continue
				}
				return {
					time: k,
					normal: { x: nx, y: ny, z: nz },
					point: { x: x + p[0] - nx * gap, y: y + p[1] - ny * gap, z: z + p[2] - nz * gap },
					precision: field === toWall && p[1] > 2.4,
					pot: field === toJar ? jar : clay,
				}
			}
			gone += max(1e-3, 0.9 * (gap - radius))
		}
		return null
	}
	return clay
}
