// Where Level 6's Gabán can run with your ball (channel-gaban.js): the Aqueduct, the last stair, his own court and
// the top of the way down to the Yard. A grid over the paving, flooded once from where he sits in the channel.

const { hypot, atan2, sin, cos, abs, round, floor: down } = Math

const CELL = 0.5
const STEP = 0.36 // metres he climbs from one cell to the next
const AROUND = [-1, 0, 1].flatMap((c) => [-1, 0, 1].map((r) => [c, r])).filter(([c, r]) => c || r)
const PLACE = { near: 4, far: 9.5, best: 6, off: 0.42 } // metres from you, and radians off the middle of your view

// For `beside`: metres from you, how far to the side of your way at least, radians off the middle of your view, how
// far he will run, and the seconds you have to see him there before you are by.
const BESIDE = { near: 3.5, far: 9, best: 5, clear: 1.9, off: 0.55, run: 16, look: 0.3 }

export function channelPaths(
	start,
	{ floor, lineClear },
	BOX = { x: -30, z: 64, wide: 133, deep: 85 },
) {
	const heights = new Float32Array(BOX.wide * BOX.deep).fill(NaN)
	const tight = new Uint8Array(heights.length)
	const at = (i) => ({ x: BOX.x + (i % BOX.wide) * CELL, z: BOX.z + down(i / BOX.wide) * CELL })
	const index = (c, r) => (c < 0 || r < 0 || c >= BOX.wide || r >= BOX.deep ? -1 : r * BOX.wide + c)
	const column = (x) => round((x - BOX.x) / CELL)
	const row = (z) => round((z - BOX.z) / CELL)
	const paved = (i) => i >= 0 && !Number.isNaN(heights[i])
	let measured = false

	function measure() {
		if (measured) return
		measured = true
		const first = index(column(start.x), row(start.z))
		heights[first] = start.y
		const open = [first]
		for (let n = 0; n < open.length; n++) {
			const i = open[n]
			for (const [c, r] of AROUND) {
				if (c && r) continue
				const j = index((i % BOX.wide) + c, down(i / BOX.wide) + r)
				if (j < 0 || paved(j)) continue
				const { x, z } = at(j)
				const y = floor(x, heights[i] + 0.6, z)
				if (!(abs(y - heights[i]) < STEP)) continue
				heights[j] = y
				open.push(j)
			}
		}
		// He is broad, and keeps off edges and walls where there is room.
		for (const i of open)
			for (const [c, r] of AROUND)
				if (!paved(index((i % BOX.wide) + c, down(i / BOX.wide) + r))) tight[i]++
	}

	function cell({ x, y, z }, far = 3) {
		let best = -1
		let least = Infinity
		for (let c = -far; c <= far; c++)
			for (let r = -far; r <= far; r++) {
				const i = index(column(x) + c, row(z) + r)
				if (!paved(i) || abs(heights[i] - y) > 1.5) continue
				const p = at(i)
				const d = hypot(p.x - x, p.z - z)
				if (d < least) {
					least = d
					best = i
				}
			}
		return best
	}

	// The way to everywhere from `from`, nearest first, going round you where he can.
	function reach(from, player) {
		const cost = new Uint16Array(heights.length).fill(65535)
		const back = new Int32Array(heights.length).fill(-1)
		const first = cell(from)
		if (first < 0) return { cost, back }
		cost[first] = 0
		const waves = [[first]]
		for (let n = 0; n < waves.length; n++) {
			for (const i of waves[n] ?? []) {
				if (cost[i] !== n) continue
				const c = i % BOX.wide
				const r = down(i / BOX.wide)
				for (const [dc, dr] of AROUND) {
					const j = index(c + dc, r + dr)
					if (!paved(j) || abs(heights[j] - heights[i]) > STEP) continue
					if (dc && dr && !(paved(index(c + dc, r)) && paved(index(c, r + dr)))) continue
					const q = at(j)
					const crowded = hypot(q.x - player.x, q.z - player.z) < 2
					const next = n + (dc && dr ? 7 : 5) * (1 + (tight[j] ? 1 : 0) + (crowded ? 4 : 0))
					if (next >= cost[j]) continue
					cost[j] = next
					back[j] = i
					;(waves[next] ??= []).push(j)
				}
			}
		}
		return { cost, back }
	}

	function route(from, to, player, back = reach(from, player).back) {
		const steps = []
		for (let i = cell(to); i >= 0; i = back[i]) steps.unshift(at(i))
		return steps
			.map((p, i) => {
				const near = steps.slice(Math.max(0, i - 1), i + 2)
				const mean = (axis) => near.reduce((sum, q) => sum + q[axis], 0) / near.length
				return [mean('x'), mean('z')]
			})
			.slice(1)
	}

	return {
		measure,
		route,
		// Whether you are where he can come after you.
		knows: (player) => cell(player) >= 0,
		// The way to a place at the side of your road, where you will see him when he gets there, or null. You go on
		// at `speed` meanwhile, and he runs at `pace`. `fit` has the last word on a place.
		beside(from, player, speed, pace, fit) {
			const { cost, back } = reach(from, player)
			const found = []
			for (let i = 0; i < cost.length; i++) {
				const metres = cost[i] / 10
				if (cost[i] === 65535 || tight[i] || metres > BESIDE.run) continue
				const p = { ...at(i), y: heights[i] }
				const time = metres / pace + BESIDE.look
				const you = { x: player.x + speed.x * time, z: player.z + speed.z * time }
				const d = hypot(p.x - you.x, p.z - you.z)
				if (d < BESIDE.near || d > BESIDE.far) continue
				const turn = atan2(you.x - p.x, you.z - p.z) - player.yaw
				const off = abs(atan2(sin(turn), cos(turn)))
				if (off > BESIDE.off || d * sin(off) < BESIDE.clear) continue
				found.push({ ...p, you, score: metres + abs(d - BESIDE.best) })
			}
			found.sort((a, b) => a.score - b.score)
			const spot = found.slice(0, 80).find(({ x, y, z, you }) => {
				const eye = { x: you.x, y: player.y + player.eye, z: you.z }
				return fit({ x, y, z }) && [1, 2].every((up) => lineClear(eye, { x, y: y + up, z }))
			})
			if (!spot) return null
			const way = route(from, spot, player, back)
			return way.length ? way : null
		},
		// The way to a place well inside your picture, or null.
		intoView(from, player, eye) {
			const { cost, back } = reach(from, player)
			const found = []
			for (let i = 0; i < cost.length; i++) {
				if (cost[i] === 65535 || tight[i]) continue
				const p = { ...at(i), y: heights[i] }
				const d = hypot(p.x - player.x, p.z - player.z)
				if (d < PLACE.near || d > PLACE.far) continue
				const turn = atan2(player.x - p.x, player.z - p.z) - player.yaw
				const off = abs(atan2(sin(turn), cos(turn)))
				if (off > PLACE.off) continue
				found.push({ ...p, score: 4 * off + 0.5 * abs(d - PLACE.best) + 0.02 * cost[i] })
			}
			found.sort((a, b) => a.score - b.score)
			const spot = found
				.slice(0, 60)
				.find(({ x, y, z }) => [1, 2.2].every((up) => lineClear(eye, { x, y: y + up, z })))
			return spot ? route(from, spot, player, back) : null
		},
	}
}
