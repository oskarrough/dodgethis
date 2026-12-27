import { length } from './lasagna-coil.js'
import { STEP, sky, skyAt } from './lasagna-sky.js'

// Fall off the World at night and Lasagna leaves her round, dives through a gap between the islands,
// comes up beneath you and carries you home on her neck, then swims back to where she belongs.
// This is only her way there and back. As on her round, every part of her passes where her head has
// been, so all there is to steer is the head; the trail it leaves is the rest of her.

export const CATCH = {
	patience: 15, // seconds from the edge; not under you by then, she leaves you to the wind
	show: 26, // metres ahead of you that she first shows herself
	seen: 1.1, // seconds you see her there before she takes you up
	unseen: 5, // seconds you fly before she takes you up, if you never look her way
	reach: 3.5, // metres from her neck at which she takes you up
	eager: 2, // and this much further each second you keep out of it
	board: 0.9, // seconds in which you settle on her neck
	dash: 46, // m/s on her way to you
	ride: 21, // m/s with you on her neck
	gather: 26, // m/s won or lost each second
	bend: 9, // metres, the tightest circle she turns
	steep: 0.82, // radians, the most she climbs or dives
	tilt: 1.7, // radians a second, how fast she changes that
	neck: 6.5, // metres behind the hinge of her jaw where you sit
	room: 3, // metres of open air she wants on every side
	above: 12, // height at which the gaps between the islands begin
	below: -27, // and where they end, beneath the lowest stone
}
const { abs, atan2, cos, hypot, max, min, sin, tan, PI, exp } = Math
const clamp = (v, lo, hi) => min(hi, max(lo, v))
const wrap = (a) => atan2(sin(a), cos(a))
const smooth = (k) => ((k = clamp(k, 0, 1)), k * k * (3 - 2 * k))
const apart = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// Where the stone is, in columns two metres square.
// A generator, to be run a little each frame: it takes a third of a second in all.
export function* surveyStone(stonework) {
	const CELL = 2
	const columns = new Map()
	const key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)
	for (const o of stonework) {
		if (abs(o.x) > 1000) continue
		const [w, d] = [o.halfX + CATCH.room, o.halfZ + CATCH.room]
		for (let x = o.x - w; x < o.x + w + CELL; x += CELL)
			for (let z = o.z - d; z < o.z + d + CELL; z += CELL) {
				const k = key(x, z)
				if (!columns.has(k)) columns.set(k, [])
				columns.get(k).push([o.bottom ?? -99, o.height])
			}
		yield
	}
	const at = (x, z) => columns.get(key(x, z)) ?? []
	const free = ([x, y, z]) =>
		at(x, z).every(([low, top]) => y + CATCH.room + 2 < low || y - 1 > top)
	const top = (x, z) => at(x, z).reduce((h, o) => max(h, o[1]), -99)
	// Every straight slope that leads from above the islands to beneath them.
	const gaps = []
	const drop = CATCH.above - CATCH.below
	const run = drop / tan(CATCH.steep - 0.08)
	for (let x = -120; x <= 110; x += 5)
		for (let z = -100; z <= 140; z += 5) {
			yield
			for (let i = 0; i < 16; i++) {
				const [dx, dz] = [sin((i * PI) / 8), cos((i * PI) / 8)]
				const on = (k) => [x + dx * run * k, CATCH.above - drop * k, z + dz * run * k]
				let clear = true
				for (let k = -0.2; clear && k <= 1.1; k += 0.04) clear = free(on(k))
				if (clear) gaps.push({ over: on(0), under: on(1), dx, dz })
			}
		}
	return { free, top, gaps }
}

export function lasagnaCatch(stone) {
	let trail, nose, yaw, climb, pace, stage, age, line, lapAt, joined, waited

	// Follow a broken line, always looking a little way ahead on it. True once at its end.
	function follow(dt, speed, lift = true) {
		const ahead = 11
		let goal = line.points[line.i]
		while (hypot(goal[0] - nose[0], goal[2] - nose[2]) < ahead) {
			if (line.i === line.points.length - 1) break
			goal = line.points[++line.i]
		}
		steer(dt, goal, speed, lift)
		return line.i === line.points.length - 1 && hypot(goal[0] - nose[0], goal[2] - nose[2]) < ahead
	}
	const walk = (...corners) => {
		const points = []
		for (let i = 1; i < corners.length; i++) {
			const [a, b] = [corners[i - 1], corners[i]]
			const n = Math.ceil(apart(a, b) / 3)
			for (let j = 1; j <= n; j++) points.push(a.map((v, c) => v + ((b[c] - v) * j) / n))
		}
		line = { points, i: 0 }
	}
	function steer(dt, goal, speed, lift) {
		pace += clamp(speed - pace, -CATCH.gather * dt, CATCH.gather * dt)
		const flat = hypot(goal[0] - nose[0], goal[2] - nose[2])
		const turn = (pace / CATCH.bend) * dt
		yaw += clamp(wrap(atan2(goal[0] - nose[0], goal[2] - nose[2]) - yaw), -turn, turn)
		let y = goal[1]
		// Over the World she keeps above whatever stands in her way.
		if (lift && nose[1] > CATCH.above - 4)
			for (let d = 0; d < 30; d += 3)
				y = max(y, stone.top(nose[0] + sin(yaw) * d, nose[2] + cos(yaw) * d) + 5)
		const want = clamp(atan2(y - nose[1], max(6, flat)), -CATCH.steep, CATCH.steep)
		climb += clamp((want - climb) * 4, -CATCH.tilt, CATCH.tilt) * dt
		const go = pace * dt
		put([
			nose[0] + sin(yaw) * cos(climb) * go,
			nose[1] + sin(climb) * go,
			nose[2] + cos(yaw) * cos(climb) * go,
		])
	}
	// Let the head go to a new place, and leave the trail in even steps behind it.
	function put(to) {
		for (;;) {
			const last = trail.at(-1)
			const d = apart(last, to)
			if (d < STEP) break
			trail.push(last.map((v, i) => v + ((to[i] - v) * STEP) / d))
		}
		const keep = Math.ceil(length / STEP) + 60
		if (trail.length > keep + 400) trail.splice(0, trail.length - keep)
		nose = to
	}
	// The place `back` metres behind her nose, of the line under her.
	function behind(back) {
		const spare = apart(trail.at(-1), nose)
		if (back < 0) {
			const on = [sin(yaw) * cos(climb), sin(climb), cos(yaw) * cos(climb)]
			return nose.map((v, i) => v - on[i] * back)
		}
		if (back < spare) return nose.map((v, i) => v + ((trail.at(-1)[i] - v) * back) / spare)
		const u = trail.length - 1 - (back - spare) / STEP
		const i = clamp(Math.floor(u), 0, trail.length - 2)
		return trail[i].map((v, c) => v + (trail[i + 1][c] - v) * min(1, u - i))
	}
	const cheapest = (cost) => {
		let best = null
		for (const gap of stone.gaps) {
			const c = cost(gap)
			if (!best || c < best.c) best = { gap, c }
		}
		return best
	}
	const lead = ({ over, dx, dz }, far) => [over[0] - dx * far, over[1] + 4, over[2] - dz * far]
	const beyond = ({ under, dx, dz }, far) => [
		under[0] + dx * far,
		under[1] - 1,
		under[2] + dz * far,
	]
	const go = (next) => ((stage = next), (age = 0))

	return {
		get stage() {
			return stage
		},
		behind,
		get neck() {
			return behind(CATCH.neck)
		},
		// From her round, `crept` metres along it. False if there is no way to reach you in time.
		start(crept, eye) {
			trail = []
			for (let i = -4; i <= 460; i++) trail.push(skyAt(crept + i * STEP, Infinity))
			nose = skyAt(crept + length, Infinity)
			const last = skyAt(crept + length - 1, Infinity)
			yaw = atan2(nose[0] - last[0], nose[2] - last[2])
			climb = 0
			pace = 8
			return this.again(eye)
		},
		// The same from wherever she is on her way back, so long as that is above the islands.
		again(eye) {
			if (nose[1] < CATCH.above - 4) return false
			const to = [eye.x, eye.y - 20, eye.z]
			const way = cheapest((gap) => {
				const first = lead(gap, 18)
				const turn = abs(wrap(atan2(first[0] - nose[0], first[2] - nose[2]) - yaw))
				const on = abs(
					wrap(atan2(to[0] - gap.under[0], to[2] - gap.under[2]) - atan2(gap.dx, gap.dz)),
				)
				return apart(nose, first) + turn * 14 + apart(gap.under, to) + on * 12
			})
			if (!way || way.c > 400) return false
			walk(nose, lead(way.gap, 18), way.gap.over, way.gap.under)
			waited = 0
			go('dive')
			return true
		},
		// Each frame while she hunts, `ready` once you have seen her. True once her neck is under you.
		come(dt, eye, velocity, ready) {
			age += dt
			if (stage === 'dive') {
				if (follow(dt, CATCH.dash)) go('close')
				return false
			}
			const v = hypot(velocity.x, velocity.z)
			const on = v > 2 ? atan2(velocity.x, velocity.z) : atan2(eye.x - nose[0], eye.z - nose[2])
			const [dx, dz] = [sin(on), cos(on)]
			// First out ahead of you, where you see her, then back until her neck is under you.
			const lead = ready ? CATCH.neck + 1 : CATCH.show
			const spot = [eye.x + dx * lead, eye.z + dz * lead]
			const short = (spot[0] - nose[0]) * dx + (spot[1] - nose[2]) * dz
			const wide = hypot(spot[0] - nose[0] - dx * short, spot[1] - nose[2] - dz * short)
			const [nx, y, nz] = behind(CATCH.neck)
			const far = hypot(nx - eye.x, nz - eye.z)
			const past = max(0, 14 - max(0, short))
			const low = eye.y - 3.6 - min(4, wide * 0.25)
			const goal = [spot[0] + dx * past, min(low, CATCH.below - 2), spot[1] + dz * past]
			// Level with you or ahead she matches your speed; from behind she comes as fast as she can.
			steer(dt, goal, clamp(v + 0.9 * (short + wide), 5, CATCH.dash), false)
			// Turn as you like, you can't slip off her for ever: she takes you up from further each second.
			if (ready) waited += dt
			return ready && far < CATCH.reach + CATCH.eager * waited && abs(eye.y - y) < 10
		},
		// You are on. `to` is where she lets you down: open air over the edge you fell from.
		carry(to) {
			const goal = [to.x, to.y, to.z]
			const { gap } = cheapest((g) => {
				const first = beyond(g, 16)
				const turn = abs(wrap(atan2(first[0] - nose[0], first[2] - nose[2]) - yaw))
				return apart(nose, first) + turn * 12 + apart(g.over, goal)
			})
			const out = atan2(goal[0] - gap.over[0], goal[2] - gap.over[2])
			walk(nose, beyond(gap, 16), gap.under, gap.over, goal, [
				goal[0] + sin(out) * 40,
				goal[1] + 8,
				goal[2] + cos(out) * 40,
			])
			line.set = goal
			line.near = Infinity
			go('carry')
		},
		// True when you are over the place.
		bear(dt) {
			age += dt
			const [x, , z] = behind(CATCH.neck)
			const d = hypot(x - line.set[0], z - line.set[2])
			const end = follow(dt, CATCH.ride)
			const passing = nose[1] > CATCH.above - 6 && d < 9 && d > line.near
			line.near = nose[1] > CATCH.above - 6 ? min(line.near, d) : Infinity
			return passing || end || age > 40
		},
		// Back to her round: the nearest of it that lies ahead of her.
		leave() {
			let best = null
			for (let q = 0; q < sky.lap; q += 4) {
				const [a, b] = [skyAt(sky.enter + q, Infinity), skyAt(sky.enter + q + 2, Infinity)]
				const flat = hypot(a[0] - nose[0], a[2] - nose[2])
				if (flat < 35) continue
				const to = atan2(a[0] - nose[0], a[2] - nose[2])
				const c =
					flat + abs(wrap(to - yaw)) * 25 + abs(wrap(atan2(b[0] - a[0], b[2] - a[2]) - to)) * 25
				if (!best || c < best.c) best = { q, c }
			}
			lapAt = best.q + sky.enter
			joined = 0
			if (nose[1] > CATCH.above - 6) walk(nose, skyAt(lapAt, Infinity))
			else {
				const { gap } = cheapest(
					(g) => apart(nose, beyond(g, 16)) + apart(g.over, skyAt(lapAt, Infinity)),
				)
				walk(nose, beyond(gap, 16), gap.under, gap.over, skyAt(lapAt, Infinity))
			}
			go('back')
		},
		// Undefined until all of her is on it again, then how far along it her tail lies.
		rejoin(dt) {
			age += dt
			if (stage === 'back') {
				if (follow(dt, CATCH.ride)) go('join')
				return
			}
			// Slide onto the round itself, so that it can take her over without a jolt.
			const goal = skyAt(lapAt + 11, Infinity)
			const from = nose
			steer(dt, goal, 12, true)
			lapAt += apart(from, nose)
			joined += apart(from, nose)
			const k = smooth(joined / 60)
			const on = skyAt(lapAt, Infinity)
			put(nose.map((v, i) => v + (on[i] - v) * (k === 1 ? 1 : 1 - exp(-6 * k * dt))))
			if (joined > 60 + length + 4) return lapAt - length
		},
	}
}
