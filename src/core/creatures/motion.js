// The small sums every creature moves by.

// An angle brought within half a turn either way.
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))

// From 0 to 1 with soft ends, and the same over `time` seconds after `from`.
export const ease = (u) => {
	const k = clamp(u)
	return k * k * (3 - 2 * k)
}
export const easeOver = (t, from, time) => ease((t - from) / time)

export const turnBetween = (a, b, k) => a + wrap(b - a) * k

// A walker between two steps of its rules. Whatever is not a place or a stride belongs to the earlier one.
export function between(from, to, k) {
	const mix = (x, y) => x + (y - x) * k
	const now = { ...from, x: mix(from.x, to.x), z: mix(from.z, to.z) }
	if ('yaw' in from) now.yaw = turnBetween(from.yaw, to.yaw, k)
	if ('stride' in from) now.stride = mix(from.stride, to.stride)
	if (from.weight && to.weight) {
		now.weight = {}
		for (const key in from.weight) now.weight[key] = mix(from.weight[key], to.weight[key])
		now.weight.face = turnBetween(from.weight.face, to.weight.face, k)
	}
	return now
}

// Up and down again as `u` goes from 0 to 1.
export const bump = (u) => (u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0)
