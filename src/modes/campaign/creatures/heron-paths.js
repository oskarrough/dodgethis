// Where the leading Heron (heron-guide.js) can walk between West Glass and the last stair, and where he can stand
// to be in your picture. A grid over the paving, measured while he waits for you.

const { hypot, atan2, sin, cos, tan, atan, abs, round, max, PI } = Math

export const NECK = 1.5 // metres before him that his head comes when he leans
export const LOW = 1.45 // and above his floor, about level with your eyes
const BILL = 1.9 // metres, with a little to spare
// How far he turns his head for one eye to be on you, with his bill going past you. `look` is from the way his
// neck points to you.
export function eyeing(look) {
	const off = atan2(sin(look), cos(look))
	return max(-1.9, Math.min(1.9, off - 0.65 * Math.sign(off || 1)))
}
// How far he turns it to point his bill the way on, `way` from where his neck points. His head always swings by
// way of straight ahead, and stops well short of you.
function pointing(look, way) {
	const eye = eyeing(look)
	const on = max(-1.9, Math.min(1.9, atan2(sin(way), cos(way))))
	return on * eye > 0 ? Math.sign(on) * Math.min(abs(on), abs(eye)) : on
}
const CELL = 0.25
const BOX = { x: -8.2, z: 51.2, wide: 85, deep: 112 }
const GIRTH = 0.25
const STEP = 0.32 // metres he climbs from one cell to the next
const ROOM = 0.95 // metres from you

export function heronPaths({ floor, lineClear, clear }) {
	const heights = new Float32Array(BOX.wide * BOX.deep).fill(NaN)
	let measured = 0
	const at = (i) => ({ x: BOX.x + (i % BOX.wide) * CELL, z: BOX.z + ((i / BOX.wide) | 0) * CELL })

	// A little each frame, or the whole of it would be felt.
	function measure(cells = 120) {
		for (const end = Math.min(heights.length, measured + cells); measured < end; measured++) {
			const { x, z } = at(measured)
			const y = floor(x, 1.6, z)
			if (y > -0.1 && y < 1.5 && clear({ x, y, z }, GIRTH)) heights[measured] = y
		}
	}

	// The cell nearest `p` that he can stand on.
	function cell(p) {
		let best = -1
		let least = 2
		const col = round((p.x - BOX.x) / CELL)
		const row = round((p.z - BOX.z) / CELL)
		for (let r = max(0, row - 8); r <= row + 8 && r < BOX.deep; r++) {
			for (let c = max(0, col - 8); c <= col + 8 && c < BOX.wide; c++) {
				const i = r * BOX.wide + c
				if (Number.isNaN(heights[i])) continue
				const q = at(i)
				const d = hypot(q.x - p.x, q.z - p.z)
				if (d < least) {
					least = d
					best = i
				}
			}
		}
		return best
	}

	// The way to every cell he can reach, going round you where he can.
	function reach(from, player) {
		measure(heights.length)
		const start = cell(from)
		const cost = new Float32Array(heights.length).fill(Infinity)
		const back = new Int32Array(heights.length).fill(-1)
		if (start < 0) return { cost, back }
		cost[start] = 0
		const open = [start]
		while (open.length) {
			let k = 0
			for (let j = 1; j < open.length; j++) if (cost[open[j]] < cost[open[k]]) k = j
			const i = open[k]
			open[k] = open.at(-1)
			open.pop()
			const c = i % BOX.wide
			const r = (i / BOX.wide) | 0
			for (let dr = -1; dr <= 1; dr++) {
				for (let dc = -1; dc <= 1; dc++) {
					if (c + dc < 0 || c + dc >= BOX.wide || r + dr < 0 || r + dr >= BOX.deep) continue
					const j = i + dr * BOX.wide + dc
					if (!(abs(heights[j] - heights[i]) < STEP)) continue
					// Never across the corner of a stone.
					if (dr && dc && !(heights[i + dc] >= -1 && heights[i + dr * BOX.wide] >= -1)) continue
					const q = at(j)
					const close = hypot(q.x - player.x, q.z - player.z) < ROOM ? 6 : 1
					const next = cost[i] + hypot(dr, dc) * CELL * close
					if (next >= cost[j]) continue
					if (cost[j] === Infinity) open.push(j)
					cost[j] = next
					back[j] = i
				}
			}
		}
		return { cost, back }
	}

	// The points to walk to `to`, with its corners rounded off. Straight there if he knows no way.
	function route(from, to, player) {
		const { back } = reach(from, player)
		const steps = []
		for (let i = cell(to); i >= 0; i = back[i]) steps.unshift(at(i))
		const smooth = steps.map((p, i) => {
			const near = steps.slice(max(0, i - 1), i + 2)
			const mean = (axis) => near.reduce((sum, q) => sum + q[axis], 0) / near.length
			return { x: mean('x'), z: mean('z') }
		})
		return smooth.slice(1)
	}

	// Whether his neck and skull have room on both sides, and a little beyond.
	function roomy(from, to, heading) {
		return [-0.3, 0.3].every((side) => {
			const x = side * cos(heading)
			const z = -side * sin(heading)
			const end = { x: to.x + x + 0.25 * sin(heading), y: to.y, z: to.z + z + 0.25 * cos(heading) }
			return lineClear({ x: from.x + x, y: from.y, z: from.z + z }, end)
		})
	}

	// Where he should stand for you to see him: before you, as near the middle of the picture as there is
	// floor, or else beside you, with a `heading` in which his neck reaches into it.
	// `onward` is a place on the way he wants you to go.
	function spot(from, player, camera, onward) {
		const half = atan(tan((camera.fov * PI) / 360) * camera.aspect)
		const { cost } = reach(from, player)
		const eye = camera.position
		const aside = (x, z) => {
			const off = atan2(eye.x - x, eye.z - z) - player.yaw
			return abs(atan2(sin(off), cos(off))) / half
		}
		let best = null
		let least = Infinity
		for (let i = 0; i < cost.length; i++) {
			if (cost[i] === Infinity) continue
			const p = at(i)
			const y = heights[i]
			const d = hypot(p.x - eye.x, p.z - eye.z)
			if (d < ROOM || d > 5) continue
			if (d > 1.9 && aside(p.x, p.z) < 0.75) {
				const score = 2 * aside(p.x, p.z) + 0.4 * abs(d - 3) + 0.08 * cost[i]
				if (score < least && lineClear(eye, { ...p, y: y + 1.6 })) {
					least = score
					best = p
				}
			}
			if (d > 3) continue
			for (let k = 0; k < 24; k++) {
				const heading = (k * PI) / 12
				const head = { x: p.x + sin(heading) * NECK, y: y + LOW, z: p.z + cos(heading) * NECK }
				const near = hypot(head.x - eye.x, head.z - eye.z)
				if (near < 1.15 || near > 2.8 || aside(head.x, head.z) > 0.7) continue
				// Standing before you is always better.
				let score = 10 + 2 * aside(head.x, head.z) + abs(near - 1.8) + 0.08 * cost[i]
				if (score >= least || !lineClear(eye, head) || !lineClear({ ...p, y: y + LOW }, head))
					continue
				// Nor may his bill go into stone.
				const look = atan2(player.x - head.x, player.z - head.z) - heading
				const free = (turn) => {
					const way = heading + turn
					const tip = { x: head.x + BILL * sin(way), y: head.y, z: head.z + BILL * cos(way) }
					return lineClear(head, tip)
				}
				if (!free(eyeing(look)) || !roomy({ ...p, y: head.y }, head, heading)) continue
				const wish = pointing(look, atan2(onward.x - head.x, onward.z - head.z) - heading)
				let point = 0
				for (let n = 1; n <= 8 && free((wish * n) / 8); n++) point = (wish * n) / 8
				// Better still where he can point the whole way.
				score += 2 * abs(wish - point)
				if (score >= least) continue
				least = score
				best = { ...p, heading, point }
			}
		}
		return best
	}

	return { measure, route, spot }
}
