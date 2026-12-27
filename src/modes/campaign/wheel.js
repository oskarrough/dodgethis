// A potter's wheel for a floor (`wheel` in an encounter). It turns with the world's own clock, so it
// spins while you walk and all but stops while you stand. An unfinished pot stands on it, with
// windows bitten out of its rim, and whoever is on the wheel goes round with it.
//
// The angle is a plain function of world time. A retry, a rewind and a replay need nothing more.
// Bearings are degrees, measured like a yaw: 0 is +z, 90 is +x.

const spacing = 0.35 // metres between the round posts that stand in for the curved wall
const rad = Math.PI / 180

export const wheelAngle = (wheel, t) => wheel.rate * t

// The stretches of clay round the wheel: full height between the windows, a sill and a lintel at each.
export function wheelWalls({ height, sill, lintel, windows }) {
	const sorted = windows.map(({ at, wide, sill: own = sill }) => ({
		from: at - wide / 2,
		to: at + wide / 2,
		sill: own, // none at all makes a doorway of it
	}))
	sorted.sort((a, b) => a.from - b.from)
	return sorted.flatMap(({ from, to, sill }, i) => {
		const next = sorted[i + 1]?.from ?? sorted[0].from + 360
		return [
			...(sill ? [{ from, to, bottom: 0, height: sill }] : []),
			{ from, to, bottom: lintel, height },
			{ from: to, to: next, bottom: 0, height },
		]
	})
}

export function createWheel(wheel) {
	const { x, z, r, ring, thick } = wheel
	let widestGap = 0
	const posts = wheelWalls(wheel).flatMap(({ from, to, bottom, height }) => {
		const count = Math.ceil(((to - from) * rad * ring) / spacing)
		if (count > 0) widestGap = Math.max(widestGap, ((to - from) * rad) / count)
		return Array.from({ length: count + 1 }, (_, i) => ({
			bearing: (from + ((to - from) * i) / count) * rad,
			solid: { x: 0, z: 0, r: thick / 2, bottom, height, turns: true },
		}))
	})

	function set(t) {
		const angle = wheelAngle(wheel, t)
		for (const { bearing, solid } of posts) {
			solid.x = x + Math.sin(bearing + angle) * ring
			solid.z = z + Math.cos(bearing + angle) * ring
		}
	}

	// Where the floor will have taken someone who stands at `at` for `seconds`. Walking against the
	// turn (`walk`, metres a second) takes that much off the ride; walking with it adds nothing.
	function ahead(at, seconds, walk) {
		const dx = at.x - x,
			dz = at.z - z
		const out = Math.hypot(dx, dz)
		if (out > r) return at
		let ride = 1
		if (walk && out > 0.01) {
			const along = (walk.vx * dz - walk.vz * dx) / out
			ride = Math.min(1, Math.max(0, 1 + along / (wheel.rate * out)))
		}
		const s = Math.sin(wheel.rate * seconds * ride),
			c = Math.cos(wheel.rate * seconds * ride)
		return { x: x + dx * c + dz * s, z: z + dz * c - dx * s }
	}

	function ride(body, dt) {
		const to = ahead(body, dt)
		body.x = to.x
		body.z = to.z
	}

	set(0)
	return {
		solids: posts.map((post) => post.solid),
		// Seen head-on, the widest gap leaves these two posts on either side of an
		// arrival. Between their inner and outer edges no turn of the wheel will help.
		arrivalBand(radius) {
			if (!widestGap) return null
			const centre = ring * Math.cos(widestGap / 2)
			const reach = Math.sqrt((radius + thick / 2) ** 2 - (ring * Math.sin(widestGap / 2)) ** 2)
			return { x, z, inner: centre - reach, outer: centre + reach }
		},
		set,
		ahead,
		// Balls in the air keep their own line. One that has come to rest rides along.
		step(t, dt, player, balls) {
			set(t)
			ride(player, dt)
			for (const ball of balls) if (ball.bounced && ball.y < 0.2) ride(ball, dt)
		},
	}
}
