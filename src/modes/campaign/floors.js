import T from './tune.js'

// Two floors that change the price of a step. Glaze is slippery: you glide on after you let go, and
// time runs until you stop. Sand gives way: a step covers less ground, so everything in the air
// comes further. Both do the same to a Snapper (creatures/snapper.js). A level lists them as rounded
// rectangles; the rest of the paving is plain stone. In the World, where one floor can pass over
// another, each also gives its height.

// Metres inside the edge: positive on the floor, negative outside it.
export function inset({ x, z, halfX, halfZ, round = 0 }, at) {
	const dx = Math.abs(at.x - x) - halfX + round,
		dz = Math.abs(at.z - z) - halfZ + round
	return round - Math.min(Math.max(dx, dz), 0) - Math.hypot(Math.max(dx, 0), Math.max(dz, 0))
}

export function createFloors(list) {
	// Footing that is not a list of patches counts as plain stone, so a preview cannot fail on it.
	const patches = Array.isArray(list)
		? list.filter((floor) => floor && typeof floor === 'object')
		: []
	const level = ({ y }, point) => y === undefined || Math.abs(point.y - y) < 0.25
	const at = (point) =>
		patches.find((floor) => level(floor, point) && inset(floor, point) > 0)?.kind ?? null
	const gliding = (p) => p.footing === 'glaze' && Math.hypot(p.vx, p.vz) > 1e-6

	// The floor you last stood on keeps its hold until you land: a leap off the glaze carries you
	// on, and one out of the sand never gets going.
	function step(p, mx, mz, dt) {
		p.pushX = mx
		p.pushZ = mz
		const { glaze, sand } = T.floors
		const run = T.speed + (p.hop ?? 0)
		if (p.dash > 0) {
			const speed =
				p.footing === 'glaze' ? run : T.dash.speed * (p.footing === 'sand' ? sand.dash : 1)
			p.vx = p.dashX * speed
			p.vz = p.dashZ * speed
			return
		}
		if (p.footing !== 'glaze') {
			const speed = p.footing === 'sand' ? T.speed * sand.speed : run
			const k = Math.min(1, T.accel * dt)
			p.vx += (mx * speed - p.vx) * k
			p.vz += (mz * speed - p.vz) * k
			return
		}
		// Feet push but never brake. A dash only turns you: there is nothing to kick against.
		const before = Math.min(run, Math.hypot(p.vx, p.vz))
		p.vx += mx * glaze.push * dt
		p.vz += mz * glaze.push * dt
		const coasting = Math.hypot(mx, mz) < 0.01
		const limit = coasting ? Math.max(0, before - glaze.friction * dt) : run
		const speed = Math.hypot(p.vx, p.vz)
		if (speed > limit) {
			p.vx *= limit / speed
			p.vz *= limit / speed
		}
	}

	// Where the glaze will have carried you, if you keep pushing as you are: he throws there, so
	// your line decides whether the ball finds you or the stone you glide behind.
	function ahead(player, seconds, settle) {
		const p = { ...player }
		const dt = 1 / 60
		for (let t = 0; t < seconds; t += dt) {
			if (p.dash > 0) p.dash -= dt
			step(p, player.pushX, player.pushZ, dt)
			p.x += p.vx * dt
			p.z += p.vz * dt
			settle(p)
			p.footing = at(p)
		}
		return p
	}

	// Gliding with a ball in hand draws one throw at once, so no crossing slips between two.
	function draws(p) {
		const armed = p.footing === 'glaze' && p.held !== null
		const now = armed && !p.drawn
		p.drawn = armed
		return now
	}

	return {
		at,
		step,
		draws,
		ahead,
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
