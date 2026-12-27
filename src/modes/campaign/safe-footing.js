// The last ground you stood on that will still be there: where a save and the wind put you back.
// Mark a solid `temporary` if it moves or goes away under your feet, and it is never remembered.
// Make this after the platforms join the stonework: it picks them out once, those still out of reach too.

const standsOn = (o, { x, y, z }) =>
	Math.abs(y - o.height) < 0.3 &&
	Math.abs(x - o.x) <= o.halfX + 0.05 &&
	Math.abs(z - o.z) <= o.halfZ + 0.05

export function safeFooting({ x, y, z, yaw, pitch }, stonework) {
	const temporary = stonework.filter((o) => o.temporary)
	const at = { x, y, z, yaw, pitch }
	return {
		// One point, moved as you walk. Copy it to keep it, and change it only through `remember`.
		at,
		// False on temporary footing, and then the last safe ground stands.
		remember(spot, yaw, pitch) {
			for (const o of temporary) if (standsOn(o, spot)) return false
			at.x = spot.x
			at.y = spot.y
			at.z = spot.z
			at.yaw = yaw
			at.pitch = pitch
			return true
		},
	}
}
