// How hard a caught ball strikes the glove, 0 for a drop or a scoop and 1 for a full shove.
// The glove and the catch sound both judge by this. `incoming` is the ball's velocity as the
// player meets it, when it had one.
export function catchForce(incoming) {
	const speed = incoming ? Math.hypot(incoming.x, incoming.y, incoming.z) : 0
	// A flat ball strikes the palm; a falling one drops into it.
	const drop = speed ? Math.max(0, Math.min(1, (-1.8 * incoming.y) / speed)) : 1
	return Math.max(0, Math.min(1, (speed - 4) / 10)) * (1 - 0.65 * drop)
}
