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

// Up and down again as `u` goes from 0 to 1.
export const bump = (u) => (u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0)
