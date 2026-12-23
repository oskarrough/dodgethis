import T from './tune.js'

// Two floors that change the price of a step. Glaze is slippery: you glide on after you let go, and
// time runs until you stop. Sand gives way: a step covers less ground, so everything in the air
// comes further. A level lists them as rounded rectangles; the rest of the paving is plain stone.

// Metres inside the edge: positive on the floor, negative outside it.
export function inset({ x, z, halfX, halfZ, round = 0 }, at) {
	const dx = Math.abs(at.x - x) - halfX + round,
		dz = Math.abs(at.z - z) - halfZ + round
	return round - Math.min(Math.max(dx, dz), 0) - Math.hypot(Math.max(dx, 0), Math.max(dz, 0))
}

export function createFloors(list) {
	const at = (point) => list.find((floor) => inset(floor, point) > 0)?.kind ?? null
	const gliding = (p) => p.footing === 'glaze' && Math.hypot(p.vx, p.vz) > 1e-6

	// The floor you last stood on keeps its hold until you land: a leap off the glaze carries you
	// on, and one out of the sand never gets going.
	function step(p, mx, mz, dt) {
		const { glaze, sand } = T.floors
		if (p.dash > 0) {
			const speed = T.dash.speed * (p.footing === 'sand' ? sand.dash : 1)
			p.vx = p.dashX * speed
			p.vz = p.dashZ * speed
			return
		}
		if (p.footing !== 'glaze') {
			const speed = T.speed * (p.footing === 'sand' ? sand.speed : 1)
			const k = Math.min(1, T.accel * dt)
			p.vx += (mx * speed - p.vx) * k
			p.vz += (mz * speed - p.vz) * k
			return
		}
		// Feet push but never brake. Only a dash takes you faster than a walk.
		const before = Math.min(glaze.fastest, Math.hypot(p.vx, p.vz))
		p.vx += mx * glaze.push * dt
		p.vz += mz * glaze.push * dt
		const coasting = Math.hypot(mx, mz) < 0.01 || before > T.speed
		const limit = Math.max(0, coasting ? before - glaze.friction * dt : Math.max(before, T.speed))
		const speed = Math.hypot(p.vx, p.vz)
		if (speed > limit) {
			p.vx *= limit / speed
			p.vz *= limit / speed
		}
	}

	return {
		at,
		step,
		gliding,
		jump: (p) => T.jump * (p.footing === 'sand' ? T.floors.sand.jump : 1),
		// A loose ball skates across glaze and drops dead in sand.
		land(ball, point) {
			const keep = { glaze: T.floors.glaze.roll, sand: 0 }[at(point)] ?? 0.75
			ball.vx *= keep
			ball.vz *= keep
			if (!keep) ball.vy = 0
		},
	}
}
