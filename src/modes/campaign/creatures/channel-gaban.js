import T from '../tune.js'
import { channelPaths } from './channel-paths.js'
import { clamp, wrap } from './motion.js'

// Between the wins of Level 7 and Level 6, the Gabán you meet in the Aqueduct's channel, straight ahead from the
// arch, is Level 6's. Throw your ball at him and he holds it up for you to see, then makes off with it, up the last
// stair to his own flagstone. Come up after him and the fight begins. Go up without meeting him and he comes in from
// the side of his own court, while your back is to the channel. Level 2's is away meanwhile.
//
// You are to see all of it. Your view goes round with him while your hand rests on the mouse. While you move it he
// goes no farther than the edge of your picture, and hops there with the ball held up until you have turned to him.
// Lose him all the same, or walk off, and he comes round in front of you with it. Click with your hand empty and he
// calls and waves it. Leave the Aqueduct and the ball comes home to you, and he goes back to his place.
//
// Hook: `const channel = channelGaban(host, guest, ground)`, `channel.seat(on, top)` when the wins change (`top`
// starts him upstairs), then `channel.step(dt, player)` each frame before the creatures are posed; it says whether
// he is upstairs waiting for you to come and fight. `yaw += channel.follow(dt, player, eased)` turns your view, and
// `channel.call(player)` answers an empty-handed click, if he has your ball. `channel.hit()` takes a throw or a Challenge, and is false once
// he is up there, where the walk's own rules hold. `ground` has `floor`, `lineClear(a, b)`, `say(fact, player)` for
// his voice and `callHome()` for the ball.

const { hypot, atan2, sin, cos, min, exp, sign, abs } = Math

// Behind the arch's leg, or before it. He takes the side on which you can see him, and thinks again as you move,
// until he has come to the leg.
const ROADS = [
	[
		[1.6, 80],
		[8.5, 80],
		[10.6, 77.4],
		[20.6, 76.8],
	],
	[
		[-0.5, 79],
		[2.6, 74.3],
		[8, 74.3],
		[11, 75.9],
		[20.6, 76.2],
	],
]
const LEG = { x: 1.2, z: 78.5 } // he can still change his mind before the one and beyond the other
const LOOK = 0.3 // seconds between his looks at what you can see
const AHEAD = 3 // metres of his road he looks along, more than he runs between two looks
const GAP = 2.4 // metres he will run out of your sight. Before a longer stretch he waits for you
const HEAD = { x: 20.6, y: 3.6, z: 76.6 } // of the stair, where he waits for you to come up
// Where he can come from, if his flagstone is before your eyes: the corners of his court.
const WINGS = [
	[22.5, 69.5],
	[30, 69],
	[30, 80],
	[22, 85],
]
const PACE = 6.6 // m/s: a little quicker than you can follow
const SHOW = 1.6 // seconds from his catch until he goes, most of them with your ball held up
const NEAR = 3 // metres from you at which he goes on, seen or not
const FOLLOWED = 9 // metres from the head of the stair, before he goes on to his flagstone
const BERTH = 1.8 // metres he keeps from you as he goes by
const VIEW = 0.72 // the cosine of how far off the middle of your view you still see him
// Radians off the middle of your view: he stops there, and goes on once you have turned this near to him.
const EDGE = { stop: 0.62, go: 0.36 }
// Your view: how long your hand must have rested on the mouse, radians a second, and how near is near enough.
const TURN = { rest: 0.45, gain: 3, speed: 1.7, enough: 0.12 }
const KEEP = 0.7 // seconds he runs on behind a stone
const LOST = 1.1 // seconds out of your sight before he comes to find you
const AGAIN = 0.6 // seconds between looks for a place before you, while you walk
const STAND = 1.3 // seconds he stands before you, so that you see what he has
const HASTE = 8.5 // m/s, coming round in front of you
const GONE = 6 // seconds you have been off his paving, or out of his reach, when you count as gone
const CALL = 1 // seconds a call and its wave last
const REACH = { wide: 0.9, high: 0.8 } // metres beyond his body from which his arms fetch a ball down here

export function channelGaban(host, guest, ground) {
	const { floor, lineClear, say, callHome } = ground
	const home = { at: host.at.clone(), ground: host.ground, rest: host.rest }
	const below = { at: guest.at.clone(), ground: guest.ground, rest: guest.rest }
	const paths = channelPaths({ x: below.at.x, y: below.ground, z: below.at.z }, ground)
	const lift = home.at.y - home.ground
	let on = false
	let up = true // on his own flagstone, or coming in to it from the side
	let asked = false // he has your challenge
	let path = null
	let mode = 'show' // or 'go', 'wait' at the edge of your view, and 'fetch' and 'stand' to find you again
	let age = 0 // in this mode
	let unseen = 0
	let gone = 0
	let had = false // your ball, since you threw it
	let sinceCall = Infinity
	let calls = 0
	let lastYaw = null
	let rested = 0 // seconds your hand has been off the mouse
	let turned = false // you have taken the view yourself since he set off
	let following = false
	let last = null
	let sinceLook = 0
	let leaves = false // his next steps would hide him from you
	let speed = 0 // yours
	let stride = 0
	let side = 0
	let sinceSeen = 0
	let found = false

	function put(x, y, z) {
		host.ground = y
		host.at.set(x, y + lift, z)
		host.figure.root.position.copy(host.at)
	}
	function rest(there) {
		up = there
		path = host.running = host.flaunt = null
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
	const off = (player) => wrap(atan2(player.x - host.at.x, player.z - host.at.z) - player.yaw)
	const bears = () => on && asked && !!host.holds

	function set(next) {
		mode = next
		age = 0
	}
	// He calls from where he is, loud enough to tell you where that is.
	function call(player, loud = 1) {
		sinceCall = 0
		const dx = host.at.x - player.x
		const dz = host.at.z - player.z
		const k = min(1, 5 / (hypot(dx, dz) || 1))
		const { x, z } = player
		say({ kind: 'gaban', act: 'taunt', x: x + dx * k, y: host.ground, z: z + dz * k, loud }, player)
	}
	const upstairs = ({ x, y, z }) => x > 10.9 && x < 34 && z > 64 && z < 83 && y > 1.2

	const crowds = (player) =>
		hypot(player.x - home.at.x, player.z - home.at.z) < BERTH + 0.3 && upstairs(player)

	function run(dt, player, pace = PACE) {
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
		const step = min(pace * dt, d)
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
		let x = at.x + ux * step
		let z = at.z + uz * step
		if (x > 11 && x < 20 && z > 74.5 && z < 78.7) z = Math.max(75.6, min(77.6, z))
		let y = floor(x, host.ground + 0.6, z)
		if (side && !(abs(y - host.ground) < 0.6)) {
			// No floor there to go round you on.
			x = at.x + (dx / (d || 1)) * step
			z = at.z + (dz / (d || 1)) * step
			y = floor(x, host.ground + 0.6, z)
		}
		const ground = Number.isFinite(y)
			? host.ground + (y - host.ground) * (1 - exp(-14 * dt))
			: host.ground
		stride += hypot(x - at.x, z - at.z)
		put(x, ground, z)
		host.running.heading = atan2(ux, uz)
		host.gait(2.4 * stride, true, 0.5)
		if (d - step < 0.05) path.shift()
		if (path.length) return
		if (mode === 'fetch') set('stand')
		else rest(true)
	}
	function stand(player) {
		host.running.heading = atan2(player.x - host.at.x, player.z - host.at.z)
		host.gait(0, false)
	}
	// How many metres of a road are hidden from you, and how many of those come in one stretch right before him.
	function hidden(road, player) {
		const eye = { x: player.x, y: player.y + T.eye, z: player.z }
		let { x, z } = host.at
		let y = host.ground
		let all = 0
		let next = 0
		let gone = 0
		let ended = false
		for (const [toX, toZ] of road) {
			const steps = Math.ceil(hypot(toX - x, toZ - z) / 0.6)
			const dx = (toX - x) / (steps || 1)
			const dz = (toZ - z) / (steps || 1)
			const step = hypot(dx, dz)
			for (let n = 0; n < steps; n++) {
				x += dx
				z += dz
				gone += step
				const to = floor(x, y + 0.6, z)
				if (Number.isFinite(to)) y = to
				if (![2, 1].some((h) => lineClear(eye, { x, y: y + h, z }))) {
					all += step
					if (!ended) next += step
				} else if (next || gone > AHEAD) ended = true
			}
		}
		return { all, next }
	}
	function bestRoad(player) {
		const [behind, before] = ROADS.map((road) => hidden(road, player).all)
		return [...ROADS[before < behind ? 1 : 0], [home.at.x, home.at.z]]
	}
	const onward = (player) => [
		...paths.route({ x: host.at.x, y: host.ground, z: host.at.z }, HEAD, player),
		[home.at.x, home.at.z],
	]

	// With your ball, from the catch until he is upstairs with you behind him.
	function flee(dt, player) {
		age += dt
		const { at } = host
		const far = hypot(player.x - at.x, player.z - at.z)
		const visible = seen(player, at, host.ground)
		const aside = abs(off(player))
		// Your view is on its way to him, so he is not lost.
		unseen = visible || (following && aside > 0.3) ? 0 : unseen + dt
		const head = path.length === 1 && hypot(at.x - HEAD.x, at.z - HEAD.z) < 1.5
		const stays = head && hypot(player.x - HEAD.x, player.z - HEAD.z) > FOLLOWED

		if (mode !== 'fetch' && unseen > LOST && far > NEAR) set('fetch')
		if (mode === 'fetch') {
			if (visible && aside < 0.5 && far > 2.5 && far < 10) {
				if ((sinceSeen += dt) > 0.35) {
					set('stand')
					call(player, calls++ < 3 ? 1 : 0.4)
				}
			} else sinceSeen = 0
			if (mode === 'fetch' && (age === dt || age > AGAIN)) {
				age = 0
				const eye = { x: player.x, y: player.y + T.eye, z: player.z }
				const way = paths.intoView({ x: at.x, y: host.ground, z: at.z }, player, eye)
				found = !!way?.length
				if (found) path = way
				// Nowhere better to stand, and you can see him from here.
				else if (visible) set('stand')
			}
			if (mode === 'fetch' && found) return run(dt, player, HASTE)
			return stand(player)
		}
		if (mode === 'show' || mode === 'stand') {
			const enough = age > (mode === 'show' ? SHOW : STAND)
			if (enough && visible && aside < (rested > TURN.rest ? EDGE.stop : EDGE.go)) {
				if (mode === 'stand') path = onward(player)
				set('go')
			} else if (mode === 'stand' && far < NEAR) {
				path = onward(player)
				set('go')
			}
			return stand(player)
		}
		const close = far < NEAR && !stays
		if ((sinceLook += dt) > LOOK) {
			sinceLook = 0
			if (at.x < LEG.x && at.x > -3 && at.z > LEG.z && at.z < 86) path = bestRoad(player)
			leaves = at.x < HEAD.x - 3 && visible && hidden(path.slice(0, -1), player).next > GAP
		}
		if (
			mode === 'wait' &&
			(close || (age > 0.4 && visible && aside < EDGE.go && !stays && !leaves))
		)
			set('go')
		if (
			mode === 'go' &&
			!close &&
			(stays || leaves || unseen > KEEP || (visible && aside > EDGE.stop))
		)
			set('wait')
		if (mode === 'go') run(dt, player)
		else stand(player)
	}

	// You have gone somewhere he does not go, or there is no showing himself to you: the ball is yours again.
	function letGo(player) {
		if (seen(player, host.at, host.ground) || seen(player, below.at, below.ground)) return
		had = asked = host.keeps = false
		rest(false)
		callHome()
	}

	return {
		get waits() {
			return on && !up
		},
		get bears() {
			return bears()
		},
		// An empty-handed click. True if he has your ball, and it is he who answers.
		call(player) {
			if (!bears()) return false
			turned = false
			if (sinceCall > CALL) call(player)
			return true
		},
		// How far to turn your view this frame.
		follow(dt, player, eased) {
			following = false
			if (!on || !dt) return 0
			if (lastYaw !== null && abs(wrap(player.yaw - lastYaw)) > 1e-4) {
				rested = 0
				turned = true
			} else rested += dt
			lastYaw = player.yaw
			if (!eased || !bears() || up || mode === 'fetch' || rested < TURN.rest) return 0
			// Take the view yourself and walk, and you are going somewhere.
			if (turned && speed > 0.4) return 0
			const by = off(player)
			following = true
			if (abs(by) < TURN.enough) return 0
			const step = clamp(by * TURN.gain, -TURN.speed, TURN.speed) * dt
			lastYaw += step
			return step
		},
		seat(now, top = false) {
			if (now === on) return
			on = now
			had = asked = host.keeps = false
			rest(!on || top)
			// He is nowhere to be met meanwhile.
			guest.at.copy(below.at)
			if (on) {
				guest.at.x += 1000
				paths.measure()
			}
			guest.figure.root.position.copy(guest.at)
		},
		// On a restart.
		reset() {
			had = asked = host.keeps = false
			if (on) rest(false)
		},
		hit() {
			if (!on || (up && !path)) return false
			if (up) return (asked = host.keeps = true) // he is nearly there, and answers when he is
			if (!asked) {
				asked = host.keeps = true
				unseen = side = gone = calls = 0
				turned = false
				set('show')
				path = bestRoad(last ?? below.at)
				leaves = false
				sinceLook = 0
				host.running = { heading: host.figure.root.rotation.y }
			}
			return true
		},
		step(dt, player, challenged, elsewhere = false) {
			if (!on || !dt) return false
			if (bears()) had = true
			if (had && !challenged && (elsewhere || !host.holds)) {
				// You are off to fight somebody else, or the ball has come home to you by another way.
				had = asked = host.keeps = false
				rest(false)
				callHome()
				return false
			}
			if (last)
				speed += (hypot(player.x - last.x, player.z - last.z) / dt - speed) * (1 - exp(-6 * dt))
			last = { x: player.x, y: player.y, z: player.z }
			sinceCall += dt
			host.flaunt = bears()
				? {
						wave: sinceCall < CALL ? sinceCall : null,
						hops: !up && mode !== 'go' && mode !== 'fetch' && (mode !== 'show' || age > SHOW),
					}
				: null
			if (challenged) {
				had = asked = host.keeps = false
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
			if (up && asked && !path && host.holds && !upstairs(player)) {
				// You turned back at the last moment, and he comes down again after you.
				unseen = visible ? 0 : unseen + dt
				if (unseen > 2 * LOST && hypot(player.x - HEAD.x, player.z - HEAD.z) > FOLLOWED + 2) {
					up = false
					host.running = { heading: host.figure.root.rotation.y }
					path = onward(player)
					set('fetch')
				}
			}
			if (bears()) {
				// With your nose to a wall there is no place before you, so he lets himself be heard, and is patient.
				const hid = mode === 'fetch' && !found
				if (hid && !up && sinceCall > 3) call(player)
				gone = up ? 0 : !paths.knows(player) ? gone + dt : hid ? gone + dt / 5 : 0
				if (gone > GONE) letGo(player)
			}
			if (!path) return asked && up
			if (up) run(dt, player)
			else flee(dt, player)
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
