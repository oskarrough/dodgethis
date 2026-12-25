import T from '../tune.js'
import { pufferPose } from '../sim.js'
import { clamp, ease, wrap } from './motion.js'

// The way on after a first win in the World. `post.wayOn` in tune.js holds the order of the fights and, for
// every level, the ways out of it: where you come back, where the beaten one goes, and what you look at.
// A new level is one more entry there.
//
// `onwardFrom(level, won)` picks the next fight not yet won and the way out that leads to it.
//
// Gabán points and the Snapper hops (resting-gaban.js, fetching-snapper.js). This does it for the jars and
// the Puffers: cracked or dizzy, they turn to the way out, lean and hop towards it, and look back at you.
//
// Hook: `const showing = showTheWay(starts, busy)`, then `showing(dt, sim, challenged)` each frame after
// everything else has posed them, and `showing.aside(start, spot, onward, player)` on the win. `busy(start)`
// says that your ball has its attention. Leave it behind and it is back at its place.

export function onwardFrom(level, won) {
	const { order, exits } = T.post.wayOn
	const i = order.indexOf(level)
	if (i < 0) return null
	const next = [...order.slice(i + 1), ...order.slice(0, i)].find((l) => !won(l))
	// The last way out needs no `to`: it takes you anywhere the others do not.
	const exit = next && exits[level]?.find(({ to }) => !to || to.includes(next))
	return exit ? { ...exit, next } : null
}

const LEFT_BEHIND = 14 // metres
const HOP_HOME = 1.1 // seconds back to its ring, for one without a post
const BEAT = { every: 3.6, long: 2.3 } // seconds from one look at the way to the next, and how long
const { PI, abs, atan2, cos, exp, hypot, sin } = Math

export function showTheWay(starts, busy = () => false) {
	let now = null

	function rise() {
		if (!now) return
		const { start, home, rest } = now
		const { root, fracture } = start.figure
		now = null
		start.aside = false
		start.rest = rest
		start.at.copy(home)
		root.position.copy(home)
		root.rotation.set(0, rest, 0)
		if (fracture) fracture.visible = false
	}

	function aside(start, spot, onward, player) {
		rise()
		const { at, figure } = start
		now = { start, home: at.clone(), rest: start.rest, onward, age: 0, back: 0, yaw: 0 }
		Object.assign(at, { x: spot.x, z: spot.z })
		now.yaw = atan2(player.x - spot.x, player.z - spot.z)
		start.aside = true
		start.bowAge = 1 // no bow: it is in no state to
		figure.root.position.copy(at)
		if (figure.fracture) {
			figure.wound()
			figure.fracture.visible = true
		}
	}

	const frame = (dt, sim, challenged) => {
		if (!now) return
		const { start, onward, home } = now
		const { at, figure } = start
		const { root } = figure
		const p = sim.player
		const answering = challenged === start
		if (start.post && answering) {
			root.rotation.z = 0
			return // on its way to its post
		}
		// Without a post it fights from its ring, and hops back there first.
		now.back = clamp(now.back + ((answering ? 1 : -1) * dt) / HOP_HOME)
		if (now.back > 0) {
			const k = now.back
			root.position.x = at.x + (home.x - at.x) * k
			root.position.z = at.z + (home.z - at.z) * k
			root.position.y += k < 1 ? 0.55 * abs(sin(3 * PI * k)) : 0
			root.rotation.z = 0
			return
		}
		root.position.x = at.x
		root.position.z = at.z
		if (busy(start)) return
		const dx = at.x - p.x
		const dz = at.z - p.z
		if (dx * sin(p.yaw) + dz * cos(p.yaw) > 0 && hypot(dx, dz) > LEFT_BEHIND) return rise()
		now.age += dt
		const beat = now.age % BEAT.every
		const shows = beat < BEAT.long
		const to = shows ? onward : p
		start.rest = atan2(to.x - at.x, to.z - at.z)
		now.yaw += wrap(start.rest - now.yaw) * (1 - exp(-9 * dt))
		const up = shows ? ease((beat - 0.3) / 0.25) * ease((BEAT.long - beat) / 0.25) : 0
		const sway = (1 - up) * (0.06 + 0.1 * exp(-now.age / 4)) * sin(4.5 * now.age)
		const hop = up * abs(sin((PI * (beat - 0.3)) / 0.45))
		// A Puffer's body is a ball: he is dizzy, and hops higher.
		const puffer = start.encounter.jars[0]?.preset === 'small'
		if (puffer) {
			figure.draw(now.age, 0, pufferPose(0), true, 0)
			root.position.copy(at) // drawing him puts him in the middle of the map
			root.rotation.x = 0
		}
		root.rotation.y = now.yaw
		root.rotation.x += 0.34 * up
		root.rotation.z = sway
		root.position.y += (puffer ? 0.6 : 0.4) * hop
	}
	frame.aside = aside
	frame.rise = rise
	return frame
}
