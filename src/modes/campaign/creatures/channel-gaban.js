import T from '../tune.js'
import { wrap } from './motion.js'

// Between the wins of Level 7 and Level 6, the Gabán you meet in the Aqueduct's channel, straight ahead from the
// arch, is Level 6's. Throw your ball at him and he makes off with it, up the last stair to his own flagstone,
// stopping wherever you lose sight of him. Come up after him and the fight begins. Go up without meeting him and
// he comes in from the side of his own court, while your back is to the channel. Level 2's is away meanwhile.
//
// Hook: `const channel = channelGaban(host, guest, ground)`, `channel.seat(on, top)` when the wins change (`top`
// starts him upstairs), then `channel.step(dt, player)` each frame before the creatures are posed; it says whether
// he is upstairs waiting for you to come and fight. `channel.hit()` takes a throw or a Challenge, and is false once
// he is up there, where the walk's own rules hold. `ground` has `floor` and `lineClear(a, b)`.

const { hypot, atan2, sin, cos, min, exp, sign } = Math

const ROAD = [
	[7.5, 79.6],
	[10.4, 76.6],
	[20.6, 76.6],
]
// Where he can come from, if his flagstone is before your eyes: the corners of his court.
const WINGS = [
	[22.5, 69.5],
	[30, 69],
	[30, 80],
	[22, 85],
]
const PACE = 6.6 // m/s: a little quicker than you can follow
const LOOK = 0.7 // seconds he looks at your ball before he goes
const KEEP = 0.6 // seconds he runs on after you lose sight of him
const NEAR = 3 // metres from you at which he goes on, seen or not
const BERTH = 1.8 // metres he keeps from you as he goes by
const VIEW = 0.72 // the cosine of how far off the middle of your view you still see him
const REACH = { wide: 0.9, high: 0.8 } // metres beyond his body from which his arms fetch a ball down here

export function channelGaban(host, guest, { floor, lineClear }) {
	const home = { at: host.at.clone(), ground: host.ground, rest: host.rest }
	const below = { at: guest.at.clone(), ground: guest.ground, rest: guest.rest }
	const lift = home.at.y - home.ground
	let on = false
	let up = true // on his own flagstone, or coming in to it from the side
	let asked = false // he has your challenge
	let path = null
	let age = 0
	let unseen = 0
	let stride = 0
	let side = 0

	function put(x, y, z) {
		host.ground = y
		host.at.set(x, y + lift, z)
		host.figure.root.position.copy(host.at)
	}
	function rest(there) {
		up = there
		path = host.running = null
		host.gait(0, false)
		const { at, ground, rest } = there ? home : below
		put(at.x, ground, at.z)
		host.rest = rest
		host.reach = there ? null : REACH
	}
	function seen(player, { x, z }, y) {
		const dx = x - player.x
		const dz = z - player.z
		const d = hypot(dx, dz)
		if (-dx * sin(player.yaw) - dz * cos(player.yaw) < VIEW * d) return false
		const eye = { x: player.x, y: player.y + T.eye, z: player.z }
		return [1, 2].some((h) => lineClear(eye, { x, y: y + h, z }))
	}
	const upstairs = ({ x, y, z }) => x > 10.9 && x < 34 && z > 64 && z < 83 && y > 1.2

	const crowds = (player) =>
		hypot(player.x - home.at.x, player.z - home.at.z) < BERTH + 0.3 && upstairs(player)

	function run(dt, player) {
		const { at } = host
		const [to] = path
		if (up && crowds(player) && hypot(player.x - at.x, player.z - at.z) < BERTH + 0.3) {
			// You stand on his flagstone, so he stops beside it.
			path = host.running = null
			host.gait(0, false)
			return
		}
		const dx = to[0] - at.x
		const dz = to[1] - at.z
		const d = hypot(dx, dz)
		const step = min(PACE * dt, d)
		let ux = dx / (d || 1)
		let uz = dz / (d || 1)
		// Round you, never through you.
		const px = player.x - at.x
		const pz = player.z - at.z
		const near = hypot(px, pz)
		if (near < BERTH && px * ux + pz * uz > 0) {
			side ||= sign(px * uz - pz * ux) || 1
			ux = (-pz / near) * side
			uz = (px / near) * side
		} else if (near > BERTH + 0.5) side = 0
		const x = at.x + ux * step
		let z = at.z + uz * step
		if (x > 11 && x < 20) z = Math.max(75.6, min(77.6, z))
		const y = floor(x, host.ground + 0.6, z)
		const ground = Number.isFinite(y)
			? host.ground + (y - host.ground) * (1 - exp(-14 * dt))
			: host.ground
		stride += hypot(x - at.x, z - at.z)
		put(x, ground, z)
		host.running.heading = atan2(ux, uz)
		host.gait(2.4 * stride, true, 0.5)
		if (d - step < 0.05) path.shift()
		if (!path.length) rest(true)
	}

	return {
		get waits() {
			return on && !up
		},
		seat(now, top = false) {
			if (now === on) return
			on = now
			asked = host.keeps = false
			rest(!on || top)
			// He is nowhere to be met meanwhile.
			guest.at.copy(below.at)
			if (on) guest.at.x += 1000
			guest.figure.root.position.copy(guest.at)
		},
		// On a restart.
		reset() {
			asked = host.keeps = false
			if (on) rest(false)
		},
		hit() {
			if (!on || (up && !path)) return false
			if (up) return (asked = host.keeps = true) // he is nearly there, and answers when he is
			if (!asked) {
				asked = host.keeps = true
				age = unseen = side = 0
				path = [...ROAD, [home.at.x, home.at.z]]
				host.running = { heading: host.figure.root.rotation.y }
			}
			return true
		},
		step(dt, player, challenged) {
			if (!on || !dt) return false
			if (challenged) {
				asked = host.keeps = false
				return false
			}
			const visible = seen(player, host.at, host.ground)
			if (!up && upstairs(player) && host.at.x < player.x) {
				// You went up without him. He is there before you, by a way of his own.
				if (!visible) {
					const from = [[home.at.x, home.at.z], ...WINGS].find(
						([x, z]) => !seen(player, { x, z }, home.ground),
					)
					if (from) {
						up = true
						host.reach = null
						host.rest = home.rest
						put(from[0], home.ground, from[1])
						path = [[home.at.x, home.at.z]]
						host.running = { heading: 0 }
					}
				}
			} else if (up && !path && !asked && !upstairs(player)) {
				// Gone down again, you find him in the channel once more.
				const far = hypot(player.x - below.at.x, player.z - below.at.z) > 9
				if (far && !visible && !seen(player, below.at, below.ground)) rest(false)
			}
			if (up && !path && !asked && !crowds(player) && host.at.distanceTo(home.at) > 0.05) {
				path = [[home.at.x, home.at.z]]
				host.running = { heading: host.figure.root.rotation.y }
			}
			if (!path) return asked && up
			age += dt
			unseen = visible ? 0 : unseen + dt
			const close = hypot(player.x - host.at.x, player.z - host.at.z) < NEAR
			const toYou = atan2(player.x - host.at.x, player.z - host.at.z)
			if (age < LOOK && !up) host.running.heading = toYou
			else if (up || close || unseen < KEEP) run(dt, player)
			else {
				host.running.heading = toYou
				host.gait(0, false)
			}
			return false
		},
		// A save made at his feet opens a few steps before him, and one made upstairs finds him there. The fight
		// itself is saved on his own flagstone.
		before(player) {
			if (on && upstairs(player)) {
				rest(true)
				if (!crowds(player)) return null
				const [x, z] = [21.5, 76.7]
				return { x, y: home.ground, z, yaw: atan2(x - home.at.x, z - home.at.z), pitch: 0 }
			}
			if (!on || up || hypot(player.x - below.at.x, player.z - below.at.z) > 2.5) return null
			const x = below.at.x - 0.7
			const z = below.at.z - 4
			return { x, y: below.ground, z, yaw: wrap(atan2(x - below.at.x, z - below.at.z)), pitch: 0 }
		},
	}
}
