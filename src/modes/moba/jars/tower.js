import T from './jars-tune.js'

// A single stair winds clockwise around the light well. World coordinates throughout:
// from the causeway (+Z), west is left. The same sections cut the clay and stop shots.
const inside = (o, x, z) =>
	Math.abs(x - o.x) <= o.halfX + 1e-6 && Math.abs(z - o.z) <= o.halfZ + 1e-6

export function createTower() {
	const forms = []
	const stonework = []
	const base = []
	let scenery = false
	function solid(x, z, width, depth, bottom, height) {
		const box = { x, z, halfX: width / 2, halfZ: depth / 2, bottom, height }
		if (height === 0) base.push(box)
		else if (!scenery) stonework.push(box)
	}
	function block(clay, x, z, w, d, low, top, bevel = 0.12) {
		forms.push({ clay, x, z, w, d, low, top, bevel })
		solid(x, z, w, d, low, top)
	}
	function dome(clay, x, z, y, radius) {
		forms.push({ clay, x, z, low: y, radius })
	}

	// A vault is cut out of a whole slab, not built up from voussoirs. Width follows
	// the span; `side` turns it along Z. The flared feet draw in sharply, then taper.
	function vault(
		clay,
		x,
		z,
		w,
		d,
		low,
		top,
		radius,
		spring,
		{ rise = radius, side = false, flare = 0, bow = 0, lights = [], bevel = 0.1 } = {},
	) {
		const outer = (y) => w / 2 + flare * (1 - (y - low) / (top - low)) ** 4
		const bend = (y) => bow * Math.sin(Math.PI * Math.min(1, (y - low) / (spring - low)))
		const openings = [[0, low, radius, spring, rise], ...lights]
		const feet = Array.from({ length: 17 }, (_, i) => {
			const y = low + ((top - low) * i) / 16
			return [outer(y), y, bend(y)]
		})
		forms.push({ clay, x, z, d, side, feet, openings, bevel, bend })
		if (scenery) return
		// Slice at every sill and spring, with short chords around the round heads.
		const cuts = new Set([low, top])
		for (const [, sill, , shoulder, h] of openings) {
			cuts.add(sill)
			for (let i = 0; i <= 8; i++) cuts.add(shoulder + h * Math.sin((i * Math.PI) / 16))
		}
		if (flare || bow) for (const [, y] of feet) cuts.add(y)
		let bottom = low
		for (const height of [...cuts].sort((a, b) => a - b)) {
			if (height - bottom < 1e-5) continue
			const y = (bottom + height) / 2
			let left = -outer(y)
			function fill(right) {
				const mid = (left + right) / 2 + bend(y)
				if (side) solid(x, z + mid, d, right - left, bottom, height)
				else solid(x + mid, z, right - left, d, bottom, height)
			}
			for (const [cx, sill, r, shoulder, h] of openings) {
				if (y < sill || y >= shoulder + h) continue
				const half = r * Math.sqrt(1 - (Math.max(0, y - shoulder) / h) ** 2)
				fill(cx - half)
				left = cx + half
			}
			fill(outer(y))
			bottom = height
		}
	}

	const ochre = 'biscuit',
		red = 'oxide',
		white = 'porcelain',
		pale = 'sand',
		dark = 'umber'
	// A long narrow approach on a cold stone plinth. The two floor footprints touch.
	block('slate', 0, 0, 20.8, 23, -11, 0, 0.22)
	block('slate', 0, 24.75, 7.2, 26.5, -6, 0, 0.1)
	for (const s of [-1, 1]) {
		block(ochre, s * 3.48, 24.75, 0.24, 26.5, -0.5, 0.35, 0.055)
		block(red, s * 10, 0, 0.8, 22.8, -0.5, 0.7)
	}

	// The gate, set back between unequal towers. The stair passes above its inner arch.
	vault(ochre, 0, 10.1, 9.6, 1.65, 0, 11.6, 3.05, 6.35, { flare: 0.65, bevel: 0.19 })
	vault(red, 0, 8.95, 8, 0.95, 0, 7, 2.45, 3.9, { bevel: 0.13 })
	vault(white, 6.95, 10.35, 5.4, 2.1, 0, 27.8, 1.55, 16.9, {
		rise: 2.1,
		flare: 0.45,
		bow: -0.82,
		bevel: 0.11,
		lights: [-0.98, 0, 0.98].flatMap((x) =>
			[19.9, 22.1].map((y) => [x, y, 0.29, y + (y < 21 ? 0.68 : 1.7), 0.32]),
		),
	})
	// A second arch peeks through the long white slit, four metres behind its lip.
	vault(white, 6.93, 5.4, 4.65, 0.9, 11.6, 25.9, 1.18, 13.95, {
		lights: [[0.08, 16.25, 0.57, 21.5, 0.65]],
	})
	block(white, 7.65, 10.1, 3.52, 1.58, 27.72, 29.6)
	block(white, 8.22, 10.18, 2.1, 1.16, 29.5, 30.5)
	block(white, 6.95, 12, 2.5, 1.45, 15.1, 15.55)
	block(white, 6.95, 12.59, 2.5, 0.28, 15.5, 16.12)
	vault(white, 9.4, 7, 5.5, 1.2, 0, 23.75, 1.42, 13, { side: true, flare: 0.8 })
	vault(ochre, -6.9, 10.1, 5.9, 2.5, 0, 16.4, 1.38, 6.7, {
		flare: 1.25,
		bevel: 0.17,
		lights: [
			[-1.42, 10, 0.2, 14.8, 0.25],
			[-0.44, 10, 0.2, 14.8, 0.25],
		],
	})
	vault(red, -8, 7.35, 4.2, 3.6, 14.1, 19.8, 0.89, 15.2, { side: true })
	dome(pale, -8, 7.35, 19.78, 1.75)

	// West flight, north viaduct, east flight, then the narrow bridge high over the gate.
	// Half-metre treads: a dash still takes several steps per tread. No invisible ramp.
	const tier = 3.6
	for (let i = 0; i < 15; i++) {
		const h = ((i + 1) * tier) / 15
		block(pale, -7, 4.75 - i / 2, 4, 0.5, -0.05, h, 0.035)
		block(pale, 7, -2.25 + i / 2, 4, 0.5, tier - 0.3, tier + h, 0.035)
		block(pale, 4.2 - i * 0.6, 7.12, 0.6, 2.7, 2 * tier + h - 1.05, 2 * tier + h, 0.045)
	}
	block(red, 7, 1.25, 4, 7.5, 0, tier - 0.3)
	for (const s of [-1, 1]) block(ochre, s * 7, -6, 4, 7, 0, tier)
	vault(ochre, 0, -4.25, 10, 3.5, 0, tier, 4.18, 0.62, { rise: 2.36 })
	// Either cross the exposed span or slip behind its three piers on the rear walk.
	block(red, 0, -7.75, 10, 3.5, 0, tier)
	for (const x of [-3.35, 0, 3.35]) vault(red, x, -6, 3.36, 0.84, tier, 10.9, 1.24, 8.45)
	block(ochre, 6.75, 7.25, 4.5, 4.5, 0, 2 * tier)
	block(red, -6.75, 7.1, 4.5, 3.6, 2 * tier - 0.5, 3 * tier)
	// Deep reveals at the turns: disappear from the bridge and emerge a storey up.
	for (const s of [-1, 1]) {
		vault(s < 0 ? red : ochre, s * 4.94, 1.2, 7.6, 0.8, 0, 13.2, 2.4, 9.8, { side: true })
		vault(ochre, s * 7, -2.74, 4.1, 0.7, tier, 12.25, 1.58, 8.6)
		vault(red, s * 9.5, -0.8, 14.5, 1.15, 0, s < 0 ? 16.8 : 17.8, 5.2, 10.6, { side: true })
		block(red, s * 9.34, -6, 0.75, 7, 0, tier + 0.82)
	}
	// The last jar is on the far side of the crown, not a third pot to snipe from the door.
	block(ochre, -6.98, 5.25, 5, 0.75, 6.7, 15.4)
	block(ochre, -9.35, 7.3, 0.9, 4.2, 0, 16.2)
	block(white, 5.25, 5.08, 1.6, 0.62, 2 * tier, 2 * tier + 0.73)
	vault(ochre, 0, -10.1, 19.9, 1.35, 0, 15.6, 3.6, 10.4, {
		lights: [
			[-6.65, 5, 0.4, 12, 0.5],
			[6.65, 5, 0.4, 12, 0.5],
		],
	})
	block(red, 0, -9.8, 18.6, 0.62, 0, tier + 0.8)

	// A second family beyond the walkable plinth, across a deep slot of sky.
	scenery = true
	vault(red, -14.6, 6.4, 11.2, 1.6, -6, 9.1, 4.7, 2.9, { flare: 0.8 })
	vault(ochre, -21, 6.8, 5.45, 5.7, -12, 18, 1.33, 12, { flare: 2, bevel: 0.22 })
	vault(red, -18.4, 0.35, 6.3, 5, -12, 22, 1.65, 14.6, { flare: 2.2 })
	vault(ochre, -13.6, -11.2, 7.4, 6, -12, 21, 2.25, 15.2, { flare: 1.3 })
	vault(dark, 3.3, -18, 10.8, 6.2, -15, 23.6, 1.3, 16.8, { flare: 2.1 })
	vault(red, 15, -12, 6.7, 5.3, -12, 20.5, 1.68, 11.7, { flare: 1.6 })
	vault(ochre, 18, -5.7, 5.2, 4.5, -12, 13.5, 0.68, 10, { flare: 1.5 })
	vault(red, 23, 3, 9, 7, -12, 15.3, 2.55, 8, { flare: 2 })
	block(ochre, 22.5, 2.5, 6, 5, 15, 17.5, 0.33)
	dome(pale, 22.5, 2.5, 17.44, 2.25)

	const onFloor = ({ x, z }) => base.some((o) => inside(o, x, z))
	function floor(x, y, z) {
		let ground = onFloor({ x, z }) ? 0 : -Infinity
		for (const o of stonework) {
			if (o.height <= y && o.height > ground && inside(o, x, z)) ground = o.height
		}
		return ground
	}

	// Use the centre of the foot to choose a tread. Resolve the sides after choosing
	// the step so a fast dash doesn't snag the following riser. A ledge is not a stair.
	function walk(p, wasY, slide) {
		const step = 0.255
		const standing = p.grounded
		const reach = wasY + (standing ? step : 1e-5)
		const foot = floor(p.x, reach, p.z)
		const y = Math.max(p.y, foot)
		for (const o of stonework) {
			if (o.height <= y + (standing ? step : 0) || o.bottom >= p.y + T.height) continue
			if (wasY + T.height <= o.bottom && inside(o, p.x, p.z)) {
				p.y = o.bottom - T.height
				p.vy = 0
			} else slide(p, o)
		}
		const ground = floor(p.x, reach, p.z)
		p.grounded = p.y <= ground + (standing ? step : 0)
		if (p.grounded) {
			p.y = ground
			p.vy = 0
		}
		return !standing && p.grounded
	}

	// Catch the first face along a whole step, even for a steep throw at a thin
	// overhead walk. The slow-time dots use the very same sweep as the live ball.
	function flight(ball, dt, crossing) {
		const r = T.ballRadius
		const a = { x: ball.x - dt * ball.vx, y: ball.y - dt * ball.vy, z: ball.z - dt * ball.vz }
		let time = Infinity,
			wall
		for (const o of stonework) {
			if (
				Math.abs(ball.x - o.x) > o.halfX + r + Math.abs(dt * ball.vx) ||
				Math.abs(ball.z - o.z) > o.halfZ + r + Math.abs(dt * ball.vz)
			)
				continue
			const t = crossing(a, ball, o, r)
			if (t !== null && t < time) {
				wall = o
				time = t
			}
		}
		if (!wall) return null
		ball.x -= dt * (1 - time) * ball.vx
		ball.y -= dt * (1 - time) * ball.vy
		ball.z -= dt * (1 - time) * ball.vz
		if (ball.y >= wall.height + r - 1e-5 && ball.vy < 0) {
			ball.y = wall.height + r + 1e-5
			return 'floor'
		}
		if (ball.y <= wall.bottom - r + 1e-5 && ball.vy > 0) {
			ball.y = wall.bottom - r - 1e-5
			ball.vy *= -T.bounce
		} else {
			const dx = ball.x - wall.x,
				dz = ball.z - wall.z
			const nx = (Math.sign(dx) * Math.max(0, Math.abs(dx) - wall.halfX)) / r
			const nz = (Math.sign(dz) * Math.max(0, Math.abs(dz) - wall.halfZ)) / r
			const into = Math.min(0, ball.vx * nx + ball.vz * nz)
			ball.vx -= 1.6 * into * nx
			ball.vz -= 1.6 * into * nz
			ball.x += nx * 1e-5
			ball.z += nz * 1e-5
		}
		ball.bounced = true
		return 'wall'
	}
	return {
		title: 'Campana',
		seed: 319,
		spawn: { x: 0, z: 34, pitch: 0.35 },
		boxes: [],
		jars: [
			{ preset: 'tall', x: 0, y: tier, z: -3.72, fireAt: 0.8 },
			{ preset: 'big', x: 7.25, y: 2 * tier, z: 7.42, fireAt: 1.2 },
			{ preset: 'small', x: -6.75, y: 3 * tier, z: 7.23, fireAt: 1.6 },
		],
		forms,
		stonework,
		onFloor,
		floor,
		walk,
		flight,
	}
}
