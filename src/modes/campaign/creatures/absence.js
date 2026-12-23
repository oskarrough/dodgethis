// Whether you have been properly away from a creature, and not yet been greeted. Nothing is saved: if
// the first look round finds you far off, you have come from a fight or another day, and that counts.
//
// `far` is how many metres count as gone, `gone` how many seconds of it, and within `near` you are back.
export function absence({ far, gone, near }) {
	let away = null // seconds you have been gone, or null before the first look round
	let due = false
	return {
		get due() {
			return due
		},
		step(dt, distance) {
			if (away === null) due = distance > far
			away = distance > far ? (away ?? 0) + dt : distance < near ? 0 : (away ?? 0)
			if (away > gone) due = true
		},
		greeted() {
			due = false
		},
	}
}
