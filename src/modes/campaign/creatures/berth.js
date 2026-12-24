import { MathUtils } from 'three'
import T from '../tune.js'

const { smoothstep } = MathUtils

// You cannot walk into a waiting creature in the World: you stop against it or slide round it.
// It is no wall, though. Where stone leaves too little room beside it, it draws itself in and you
// squeeze by. Come to be inside one, because it hopped or walked onto you or a fight left you there,
// and you are eased out while your feet stay your own.
//
// Hook: `const berths = createBerths(starts, ground)` once the walk's figures exist, then
// `berths.settle()` once a frame and `berths.step(player, before, dt, wish, spared)` after each step of
// the simulation, where `before` is where the player stood, `wish` the way they want to walk and
// `spared` the creature already answering a Challenge, which makes its own room. Balls never notice any of this.

const EASE = 2.4 // m/s at which you are let out
const GAP = 0.01 // clear of `crowded`, so that a fight can open where you stop
const SQUEEZE = 0.2 // metres from its girth to your eye, when stone presses you to it
const STILL = 0.02 // metres a frame
// Once round it you drift back to the line you were walking, or the frame of its doorway would stop you.
const RETURN = 3 // m/s, more than EASE, or a squeeze would keep you from it
const FORGET = 4 // metres from it
const SAME = 0.94 // the cosine within which you still walk the same way
const AHEAD = 0.1 // metres you look round its side for stone
// Walk straight at one and it holds you before it. The more of your step goes past it, the more you
// slide: this share of a step begins to, and this share slides whole. Many stand in doorways, so a
// slight slant has to carry you by.
const SLIDE = [0.15, 0.35]

export function createBerths(starts, { floor, solids, navigation }) {
	const berths = starts.map((start) => ({
		start,
		full: Math.max(start.bodies[0].r + T.radius, start.berth ?? 0) + GAP,
		least: start.bodies[0].r + SQUEEZE,
		at: null, // where it stands
		moving: false,
		squeezing: false, // you are nearer than its full berth, and got there by its side
		line: null, // the one you were walking when you met it
	}))
	const clearing = (player) => {
		const walls = solids().filter(
			(o) => o.height > player.y + 0.3 && (o.bottom ?? -Infinity) < player.y + T.height,
		)
		return (p) => navigation.sweepObstacles(p, p, T.radius - 1e-3, walls) === null
	}
	const fitting = (player) => {
		const clear = clearing(player)
		return (p) => Math.abs(floor(p.x, player.y + 0.4, p.z) - player.y) < 0.4 && clear(p)
	}

	function goBack(b, player, dt, wish) {
		const { line, at, squeezing } = b
		const near = squeezing ? b.least : b.full
		const dx = player.x - at.x
		const dz = player.z - at.z
		if (wish.x * line.hx + wish.z * line.hz < SAME || Math.hypot(dx, dz) > FORGET) {
			b.line = null
			return
		}
		if (dx * line.hx + dz * line.hz <= 0) return
		const off = (player.x - line.x) * line.hz - (player.z - line.z) * line.hx
		if (Math.abs(off) < 1e-3) return
		// No use in a line that runs into stone.
		const clear = clearing(player)
		for (const on of [0.4, 0.8, 1.2]) {
			const x = player.x - line.hz * off + line.hx * on
			const z = player.z + line.hx * off + line.hz * on
			if (!clear({ x, z })) return
		}
		const by = Math.sign(off) * Math.min(Math.abs(off), RETURN * dt)
		const p = { x: player.x - line.hz * by, z: player.z + line.hx * by }
		if (Math.hypot(p.x - at.x, p.z - at.z) >= near && fitting(player)(p)) Object.assign(player, p)
	}

	function step(b, player, before, dt, wish) {
		const { start, full, least, at, moving } = b
		const { ground, bodies } = start
		const top = ground + bodies[0].top - bodies[0].y
		const dx = player.x - at.x
		const dz = player.z - at.z
		const d = Math.hypot(dx, dz)
		if (d >= full || player.y >= top || player.y + T.height <= ground) {
			b.squeezing = false
			return
		}
		const fits = fitting(player)
		const ux = d > 1e-3 ? dx / d : Math.sin(player.yaw)
		const uz = d > 1e-3 ? dz / d : Math.cos(player.yaw)
		const was = Math.hypot(before.x - at.x, before.z - at.z)
		const way = Math.hypot(wish.x, wish.z)
		if (way > 0.01) b.line ??= { ...before, hx: wish.x / way, hz: wish.z / way }
		let slip = 1
		if (!moving && (was >= full - 1e-3 || b.squeezing)) {
			// Against its side: keep only what carries you round it.
			const sx = player.x - before.x
			const sz = player.z - before.z
			const pace = Math.hypot(sx, sz) || 1
			const past = Math.abs(sx * uz - sz * ux) / pace
			const round = (share, r) => {
				const nx = before.x - at.x + sx * share
				const nz = before.z - at.z + sz * share
				const n = r / (Math.hypot(nx, nz) || 1)
				return { x: at.x + nx * n, z: at.z + nz * n }
			}
			// Stone beside it leaves you no way round but close by, so it doesn't hold you there.
			const pinched = b.squeezing || !fits(round(AHEAD / pace, full))
			slip = pinched ? 1 : smoothstep(past, ...SLIDE)
			let to = null
			for (let r = Math.min(full, was + EASE * dt); !to && r >= least; r -= 0.02) {
				const p = round(slip, r)
				if (fits(p)) to = p
			}
			Object.assign(player, to ?? { x: before.x, z: before.z })
			b.squeezing = pinched
		} else {
			// Inside it already. Going deeper is half as quick, and never forbidden.
			const out = Math.min(full - d, Math.max(0, was - d) / 2 + EASE * dt)
			for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
				const c = Math.cos(turn)
				const s = Math.sin(turn)
				const p = {
					x: player.x + (ux * c - uz * s) * out,
					z: player.z + (uz * c + ux * s) * out,
				}
				if (!fits(p)) continue
				Object.assign(player, p)
				break
			}
		}
		// Pressed between it and stone, you keep your pace or you would never come through.
		if (b.squeezing) return
		const inward = Math.min(0, player.vx * ux + player.vz * uz)
		// Your speed outlives the slip, or a slow start round it would never gather pace.
		player.vx = slip && player.vx - ux * inward
		player.vz = slip && player.vz - uz * inward
	}

	return {
		settle() {
			for (const b of berths) {
				const { x, z } = b.start.figure.root.position
				b.moving = !!b.at && Math.hypot(x - b.at.x, z - b.at.z) > STILL
				b.at = { x, z }
			}
		},
		step(player, before, dt, wish, spared) {
			for (const b of berths) {
				if (b.start === spared || !b.at) continue
				step(b, player, before, dt, wish)
				if (b.line) goBack(b, player, dt, wish)
			}
		},
	}
}
