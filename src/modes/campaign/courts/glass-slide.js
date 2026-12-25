// Along the drop on West Glass, and down its stair, the stone carries you on. Lean on the kerb or the mirror
// with the drop before you and an ordinary slide leaves you only that sliver of your step which runs along it,
// or wedges you in the north corner, while the way on is the stair to your right.
//
// Hook: `glassSlide(player, before, dt, wish)` after each step of the simulation, where `before` is where the
// player stood and `wish` the way they want to walk. Only while the Heron leads and the glass is shut.

const PACE = 4 // m/s, a little under a walk
const QUICKEN = 14 // per second, as T.accel
const NORTH = 0.42 // the share of your step that may point back north, about 25 degrees
const REACH = { x0: -3.4, x1: -2.4, z0: 51.4, z1: 70.75, low: -0.2, high: 1.1 }
// From here the stair's kerb ends just short of the channel's rim, and the notch between them would catch you.
const FOOT = 69.2

export function createGlassSlide() {
	let pace = 0
	return (p, before, dt, wish) => {
		const way = Math.hypot(wish.x, wish.z)
		const { x0, x1, z0, z1, low, high } = REACH
		const leaning =
			p.grounded &&
			way > 0.1 &&
			wish.x > 0.2 * way &&
			wish.z > -NORTH * way &&
			p.x > x0 &&
			p.x < x1 &&
			p.z > z0 &&
			p.z < z1 &&
			p.y > low &&
			p.y < high &&
			(p.z > FOOT || p.x - before.x < 0.2 * wish.x * dt) // stone holds you
		if (!leaning) {
			pace = 0
			return
		}
		pace = Math.max(pace, p.vz)
		pace += (PACE * Math.min(1, way) - pace) * Math.min(1, QUICKEN * dt)
		p.vz = Math.max(p.vz, pace)
	}
}
