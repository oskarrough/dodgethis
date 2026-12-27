import T from '../tune.js'
import { along, length, scutes, tower } from './lasagna-coil.js'

// Lasagna is a stair of many small stones with her own next coil hanging low over it. To the walk the
// side of any stone is a wall to somebody in the air. So a hop beside the next tread, or up into her
// belly, used to throw you metres sideways and off her back. Here her belly stops your head and her
// treads let your feet by, as they do on foot. Only somebody in the air against one of her own stones
// is treated so. Everything else goes to the World's walk untouched, and no other place uses this.
//
// Hook: give the World's simulation `walk: walkOnLasagna(architecture, solids)`, with her own stones.

const TREAD = 0.255 // metres you step up on foot, the walk's own step
const DEEP = 0.5 // metres your head may reach into her belly; any more is her side, a wall as before
const SLIT = { from: 2.95, to: tower.roof } // metres up: lower you can hop out of it, and higher there is none
const ROUND = 6.2 // metres from the tower's middle to the middle of her back

export function walkOnLasagna({ walk, floor }, solids) {
	const hers = new Set(solids)
	const tops = new Set(scutes.map(({ top }) => top))
	const over = (o, p) => Math.abs(p.x - o.x) <= o.halfX && Math.abs(p.z - o.z) <= o.halfZ
	return (p, wasY, slide) =>
		walk(p, wasY, (at, o) => {
			if (p.grounded || !hers.has(o)) return slide(at, o)
			const dx = at.x - Math.max(o.x - o.halfX, Math.min(at.x, o.x + o.halfX))
			const dz = at.z - Math.max(o.z - o.halfZ, Math.min(at.z, o.z + o.halfZ))
			if (dx * dx + dz * dz >= T.radius * T.radius) return
			const under = o.bottom - T.height
			if (at.y - under < DEEP && under >= floor(at.x, wasY + 1e-5, at.z)) {
				at.y = under
				at.vy = Math.min(0, at.vy)
				return
			}
			if (!tops.has(o.height) || o.height - at.y > TREAD) return slide(at, o)
			if (over(o, at)) at.y = o.height
			// Between her and the round wall there is a slit. Your feet find her back instead.
			else if (
				at.vy <= 0 &&
				o.height > SLIT.from &&
				o.height <= SLIT.to &&
				Math.hypot(at.x - tower.x, at.z - tower.z) < ROUND &&
				floor(at.x, wasY + 1e-5, at.z) < o.height - 2 * TREAD
			) {
				at.x -= dx
				at.z -= dz
				at.y = o.height
			}
		})
}

// Fall right off her and the wind sets you back on her, facing up the stair. Null anywhere else.
// Hook: `upLasagna(solids, ground)` gives the `{ yaw }` to land with.
const AHEAD = 3 // metres further up her that you face
export function upLasagna(solids, { x, y, z }) {
	const under = (o) =>
		Math.abs(o.height - y) < 0.05 && Math.abs(x - o.x) <= o.halfX && Math.abs(z - o.z) <= o.halfZ
	if (!solids.some(under)) return null
	let at = 0
	let nearest = Infinity
	for (const { from, to, top } of scutes) {
		if (Math.abs(top - y) > 0.05) continue
		for (let s = from; s <= to; s += 0.25) {
			const p = along(s)
			const far = Math.hypot(p.x - x, p.z - z)
			if (far < nearest) [nearest, at] = [far, s]
		}
	}
	// Some stones of her head are as high as a stair far away.
	if (nearest > 2 || at + AHEAD > length) return null
	const next = along(at + AHEAD)
	return { yaw: Math.atan2(x - next.x, z - next.z) }
}
