// A zone offers room for a whole creature. Try the usual seeded spiral first;
// the editor and stationary practice targets prefer the centre.
export function zoneSpot(zone, r, angle, walls, { architecture, bounds, onFloor, turningWheel }) {
	const reach = zone.r - r
	if (reach < 0) return null
	const y = zone.y ?? 0
	const nearby = (o) =>
		Math.abs(o.x - zone.x) <= zone.r + (o.r ?? o.halfX) &&
		Math.abs(o.z - zone.z) <= zone.r + (o.r ?? o.halfZ)
	const blockers = walls.filter(nearby)
	const band = turningWheel?.arrivalBand(r)
	function fits(x, z) {
		if (band) {
			const d = Math.hypot(x - band.x, z - band.z)
			if (d >= band.inner && d <= band.outer) return false
		}
		for (const o of blockers) {
			const dx = Math.max(0, Math.abs(x - o.x) - (o.halfX ?? 0))
			const dz = Math.max(0, Math.abs(z - o.z) - (o.halfZ ?? 0))
			if (dx * dx + dz * dz <= (r + (o.r ?? 0)) ** 2) return false
		}
		if (architecture) return supported(architecture, x, y, z, r)
		if (bounds && (Math.abs(x) > bounds.halfX - r || Math.abs(z) > bounds.halfZ - r)) return false
		if (!onFloor({ x, z })) return false
		return [-1, 1].every((dx) => [-1, 1].every((dz) => onFloor({ x: x + dx * r, z: z + dz * r })))
	}
	for (let i = angle === undefined ? 0 : 32; i >= 0; i--) {
		const radius = reach * Math.sqrt(i / 32)
		const a = (angle ?? 0) + i * 2.4
		const x = zone.x + Math.cos(a) * radius
		const z = zone.z + Math.sin(a) * radius
		if (fits(x, z)) return { x, z }
	}

	// A narrow pocket can sit between every turn of the spiral. Its boundary
	// consists of straight edges and circular arcs. Check their intersections
	// (and the extremes of an uncut circle), not a finer, still fallible grid.
	const xs = new Set([zone.x]),
		zs = new Set([zone.z])
	const circles = [{ x: zone.x, z: zone.z, r: reach }]
	// The movement sweep counts contact as a hit. Stand just clear of a wall.
	if (band) {
		const { x, z, inner, outer } = band
		if (inner > 1e-7) circles.push({ x, z, r: inner - 1e-7 })
		circles.push({ x, z, r: outer + 1e-7 })
	}
	const gap = r + 1e-7
	function edges(o, margin) {
		for (const sign of [-1, 1]) {
			const x = o.x + sign * (o.halfX + margin)
			const z = o.z + sign * (o.halfZ + margin)
			if (Math.abs(x - zone.x) <= reach + 1e-9) xs.add(x)
			if (Math.abs(z - zone.z) <= reach + 1e-9) zs.add(z)
		}
	}
	for (const o of blockers) {
		if (o.r) circles.push({ x: o.x, z: o.z, r: gap + o.r })
		else {
			edges(o, gap)
			for (const sx of [-1, 1])
				for (const sz of [-1, 1]) {
					const x = o.x + sx * o.halfX,
						z = o.z + sz * o.halfZ
					if (Math.hypot(x - zone.x, z - zone.z) <= zone.r) circles.push({ x, z, r: gap })
				}
		}
	}
	if (architecture) {
		// Each point under the foot may rest on a different slab.
		for (const o of [...architecture.base, ...architecture.stonework]) {
			if (!nearby(o) || Math.abs(o.height - y) >= 1e-5) continue
			for (const [dx] of sole) edges(o, dx * r)
		}
	} else if (bounds) edges({ x: 0, z: 0, halfX: bounds.halfX, halfZ: bounds.halfZ }, -r)
	function tryPoint(x, z) {
		return Math.hypot(x - zone.x, z - zone.z) <= reach + 1e-9 && fits(x, z) ? { x, z } : null
	}
	for (const x of xs)
		for (const z of zs) {
			const p = tryPoint(x, z)
			if (p) return p
		}
	for (const [i, a] of circles.entries()) {
		for (const x of xs) {
			const dz = Math.sqrt(a.r ** 2 - (x - a.x) ** 2)
			const p = tryPoint(x, a.z + dz) ?? tryPoint(x, a.z - dz)
			if (p) return p
		}
		for (const z of zs) {
			const dx = Math.sqrt(a.r ** 2 - (z - a.z) ** 2)
			const p = tryPoint(a.x + dx, z) ?? tryPoint(a.x - dx, z)
			if (p) return p
		}
		for (let j = 0; j < i; j++) {
			const b = circles[j]
			const dx = b.x - a.x,
				dz = b.z - a.z
			const d = Math.hypot(dx, dz)
			if (!d || d > a.r + b.r || d < Math.abs(a.r - b.r)) continue
			const along = (a.r ** 2 - b.r ** 2 + d * d) / (2 * d)
			const side = Math.sqrt(Math.max(0, a.r ** 2 - along ** 2)) / d
			const x = a.x + (dx * along) / d,
				z = a.z + (dz * along) / d
			const p = tryPoint(x - dz * side, z + dx * side) ?? tryPoint(x + dz * side, z - dx * side)
			if (p) return p
		}
	}
	return null
}

const sole = [
	[0, 0],
	...Array.from({ length: 16 }, (_, i) => {
		const a = (i * Math.PI) / 8
		return [Math.cos(a), Math.sin(a)]
	}),
]

export function supported(architecture, x, y, z, r) {
	return sole.every(
		([dx, dz]) => Math.abs(architecture.floor(x + dx * r, y + 1e-5, z + dz * r) - y) < 1e-5,
	)
}
