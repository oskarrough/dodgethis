import * as THREE from 'three'
import T from '../tune.js'
import { clamp, wrap } from './motion.js'
import { snapperPose } from './snapper.js'
import { seen as sees, viewFollow } from './view-follow.js'
import { yourBall } from './your-throw.js'

// From the little ones' waking until Level 4 is first won, its Snapper waits at the turn before their room, in
// the middle of your view as you come out, with the race behind him and the stairs beside him.
//
// Throw your ball at him and he snaps it up, shows it to you between his teeth and hops down the stairs with it,
// waiting at their head until you come. Follow him, and the fight begins once you are down there. He steps out of
// the way of whoever walks on, and if you go down without him he leaps over your head to be there first. Click with
// your hand empty and he hops and claps for you. Go off, over the race's bridge or back into the room, and the ball
// comes home to you.
//
// Hook: `const landing = landingSnapper(host, spots, ground)`, then `landing.step(dt, player, challenged,
// elsewhere)` each frame before the creatures are posed; it says whether he is down there waiting to fight you.
// `landing.carry(sim)` once they are posed. `yaw += landing.follow(dt, player, eased)` turns your view after him.
// `hit()` takes a throw or a Challenge and is false once he is at his own flagstone, where the walk's rules hold;
// `call(player)` answers an empty-handed click. `ground` has `floor`, `lineClear`, `wanted()`, `cue(kind, at)` and
// `callHome()`.

const { hypot, atan2, sin, abs, exp, max, min, PI } = Math

const PACE = 5.4 // m/s: a little quicker than you
const SHOW = 1.5 // seconds from the catch until he goes
const COMES = 5.2 // metres from the head of the stairs at which he takes you to be following
const ARRIVED = 6 // metres from his flagstone, once you are off the stairs
const EDGE = { stop: 0.62, go: 0.36 } // radians off the middle of your view, as the Gabán has them
const NEAR = 3
const CLOSE = 2.8 // metres at which he goes down though you can't see down the stairs yet, or you would walk round him
const OPENING = 1.45 // metres either side of the middle of the stairs that you can look down them between the posts
const ROOM = 1.25 // metres he leaves whoever walks by him
const LEAP = { time: 0.95, high: 3.7 }
const GONE = { away: 4, lost: 11 } // seconds you are out of his reach, or have him out of sight
const CALL = 1 // seconds an answer to your click lasts

export function landingSnapper(host, spots, { floor, lineClear, wanted, cue, callHome }) {
	const { seat, head, foot, reach, midway } = spots
	const home = { x: host.at.x, z: host.at.z, y: host.ground, rest: host.rest }
	const lift = host.at.y - host.ground
	const view = viewFollow()
	const teeth = new THREE.Vector3()
	let on = false
	let down = true // on his own flagstone, or on his way back to it
	let asked = false
	let ball = null
	let path = null
	let leap = null // { from, to, age, down }
	let mode = 'rest' // or 'show', 'go', 'wait'
	let age = 0
	let clock = 0
	let stride = 0
	let unseen = 0
	let leaves = false // you have looked at him at the head of the stairs, and he is off down them
	let sinceCall = Infinity
	let last = null
	let speed = 0

	// From the landing you see down the stairs only through their opening. Between the bars of the railing
	// doesn't count.
	const rail = head.z - 0.6
	const inOpening = (player, at) => {
		if (player.z <= rail || at.z >= rail) return true
		const k = (player.z - rail) / (player.z - at.z)
		return abs(player.x + (at.x - player.x) * k - head.x) < OPENING
	}
	const seen = (player, at, y) => inOpening(player, at) && sees(player, at, y, lineClear)
	const far = (player, at = host.at) => hypot(player.x - at.x, player.z - at.z)
	const off = (player, at = host.at) => wrap(atan2(player.x - at.x, player.z - at.z) - player.yaw)
	const within = ({ x, z }) =>
		x > reach.west && x < reach.east && z > reach.north && z < reach.south
	const below = (player) => within(player) && player.y < seat.y - 0.55
	const onStairs = (player) => below(player) && player.y > home.y + 0.25

	function put(x, y, z) {
		host.ground = y
		host.at.set(x, y + lift, z)
		host.figure.root.position.copy(host.at)
	}
	function set(next) {
		mode = next
		age = 0
	}
	function settle(there) {
		down = there
		path = leap = host.running = null
		set('rest')
		const at = there ? home : seat
		put(at.x, at.y, at.z)
		host.rest = there ? home.rest : seat.rest
		host.bow(0)
	}
	function letGo() {
		const had = !!ball
		asked = host.keeps = false
		ball = null
		if (had) callHome()
	}
	function jump(to, there) {
		leap = { from: { x: host.at.x, y: host.ground, z: host.at.z }, to, age: 0, there }
		path = null
		cue('windup', host.at)
	}
	// Where he comes down when you may be standing on his own flagstone.
	function landingSpot(player) {
		return [home, midway].find((at) => far(player, at) > ROOM + 0.3) ?? null
	}

	function fly(dt) {
		leap.age += dt
		const k = min(1, leap.age / LEAP.time)
		const { from, to } = leap
		const { x, z } = host.at
		put(
			from.x + (to.x - from.x) * k,
			from.y + (to.y - from.y) * k + LEAP.high * 4 * k * (1 - k),
			from.z + (to.z - from.z) * k,
		)
		host.running = { heading: atan2(host.at.x - x, host.at.z - z) }
		if (k < 1) return
		put(to.x, to.y, to.z)
		down = leap.there
		leap = host.running = null
		host.rest = down ? home.rest : seat.rest
		set('rest')
		cue('arrive', host.at)
	}
	function run(dt, player) {
		const { at } = host
		const [to] = path
		const dx = to.x - at.x
		const dz = to.z - at.z
		const d = hypot(dx, dz)
		const step = min(PACE * dt, d)
		const x = at.x + (dx / (d || 1)) * step
		const z = at.z + (dz / (d || 1)) * step
		// You are in his road: over you he goes, or he waits.
		if (far(player, { x, z }) < ROOM && far(player, { x, z }) < far(player)) return false
		const y = floor(x, host.ground + 0.6, z)
		const ground = Number.isFinite(y)
			? host.ground + (y - host.ground) * (1 - exp(-16 * dt))
			: host.ground
		const hops = Math.floor(stride / PI)
		stride += 2.4 * step
		if (Math.floor(stride / PI) > hops) cue('step', at)
		put(x, ground, z)
		host.running = { heading: atan2(dx, dz) }
		if (d - step < 0.04) path.shift()
		return true
	}
	function stand(player) {
		host.running = { heading: atan2(player.x - host.at.x, player.z - host.at.z) }
	}

	// From your challenge until he stands before his post.
	function flee(dt, player) {
		const away = far(player)
		const visible = seen(player, host.at, host.ground)
		const aside = abs(off(player))
		if (mode === 'show') {
			stand(player)
			if (age < SHOW || (visible && aside > (view.rests ? EDGE.stop : EDGE.go) && away > NEAR))
				return
			path = [head, foot, home]
			leaves = false
			set('go')
		}
		if (onStairs(player) && host.at.z > head.z - 0.6) {
			const to = landingSpot(player)
			return to ? jump(to, true) : stand(player)
		}
		// At the head of the stairs he waits until you look at him from where you can also see down them, or
		// from close by.
		const atHead = path.length === 2 && abs(host.at.z - head.z) < 0.6
		const looks = away < COMES && aside < EDGE.go && visible
		if (atHead && (onStairs(player) || (looks && (away < CLOSE || inOpening(player, foot)))))
			leaves = true
		const waits = atHead && !leaves
		const turned = visible && aside > (mode === 'wait' ? EDGE.go : EDGE.stop) && away > NEAR
		if (waits || (turned && path.length === 3)) {
			if (mode !== 'wait') set('wait')
			return stand(player)
		}
		if (mode === 'wait') set('go')
		if (!run(dt, player)) {
			const to = landingSpot(player)
			return onStairs(player) && to ? jump(to, true) : stand(player)
		}
		if (path.length) return
		down = true
		path = host.running = null
		host.rest = home.rest
		set('rest')
		cue('arrive', host.at)
	}

	// At the turn he gives you room, on the side away from you.
	function giveWay(dt, player) {
		const near = far(player, seat) < 2.6
		const side = player.z > seat.z + 0.35 ? -1 : 1
		const z = near ? clamp(player.z + side * ROOM, seat.z - 1.05, seat.z + 1.05) : seat.z
		const by = (z - host.at.z) * (1 - exp(-9 * dt))
		stride += 3 * abs(by)
		put(seat.x, seat.y, host.at.z + by)
	}

	function draw(player) {
		const moves = !!host.running && (mode === 'go' || !!leap)
		const has = !!ball
		const calls = sinceCall < CALL
		const wants = !down && !asked && player.held !== null && far(player) < 12
		const claps = calls ? abs(sin(sinceCall * 11)) : 0
		// With your ball he keeps his chin up and his teeth on it. Before you throw, he asks for it.
		const gape = has
			? 0.24 + 0.12 * claps
			: calls
				? claps
				: wants
					? 0.32 + 0.3 * sin(clock * 5)
					: 0.06
		const airs = has && !moves
		const base = snapperPose(
			{ stride: moves && !leap ? stride : 0, attackAt: null, downAt: null },
			0,
		)
		const bob = airs || calls || (wants && clock % 2.2 < 0.84) ? abs(sin((clock * PI) / 0.42)) : 0
		host.figure.draw(
			{
				...base,
				center: base.center + (airs || calls ? 0.34 : 0.16) * bob,
				coil: leap ? 0 : base.coil,
				whip: {
					x: 0,
					z: 0,
					bend: 0,
					late: leap ? 0.4 : 0,
					askew: airs ? 0.12 * sin(clock * 7) : 0,
					dip: has ? -0.3 : -0.08,
					gape,
				},
			},
			clock,
		)
	}

	return {
		get waits() {
			return on && !down
		},
		get bears() {
			return on && !!ball
		},
		call() {
			if (!on || !ball) return false
			view.again()
			if (sinceCall > CALL) {
				sinceCall = 0
				cue('clack', host.at)
			}
			return true
		},
		follow(dt, player, eased) {
			if (!on) return 0
			// Hidden on the stairs, he is looked for where they begin. Close by him at their head you look down
			// them, for your view would go round and round after him.
			const leads = leaves && path?.length === 2 && player.z > rail && far(player) < CLOSE
			const at = !inOpening(player, host.at)
				? { x: head.x, z: rail }
				: leads
					? { x: head.x, z: rail - 3.4 }
					: host.at
			return view.turn(dt, player, off(player, at), eased && !!ball && (!down || !!path), speed)
		},
		hit() {
			if (!on || (down && !leap)) return false
			if (!asked) {
				asked = true
				host.keeps = true // whatever hits him now stays between his teeth
				unseen = 0
				view.again()
				if (!leap) set('show')
			}
			return true
		},
		reset() {
			asked = host.keeps = false
			ball = last = null
			sinceCall = Infinity
			if (on) settle(false)
		},
		step(dt, player, challenged, elsewhere) {
			if (!wanted()) {
				if (on) {
					letGo()
					settle(true)
				}
				return (on = false)
			}
			if (!dt) return false
			if (!on) {
				// He comes up while you are with the little ones. If you are looking, you see him land.
				on = true
				settle(true)
				if (!last && below(player)) down = true
				else if (seen(player, seat, seat.y) || seen(player, home, home.y)) jump(seat, false)
				else settle(false)
			}
			if (last) speed += (far(player, last) / dt - speed) * (1 - exp(-6 * dt))
			last = { x: player.x, z: player.z }
			clock += dt
			age += dt
			sinceCall += dt
			if (challenged) {
				draw(player)
				return false
			}
			if (elsewhere && asked) {
				letGo()
				settle(down)
			}
			if (leap) {
				fly(dt)
				draw(player)
				return false
			}
			const visible = seen(player, host.at, host.ground)
			if (asked) {
				unseen = !within(player)
					? unseen + dt * (GONE.lost / GONE.away)
					: visible || view.following || far(player) < NEAR
						? 0
						: unseen + dt
				if (ball && !visible && sinceCall > 2.6) this.call()
				if (unseen > GONE.lost) {
					letGo()
					if (!down) path = [seat]
					set('rest')
				}
			}
			if (asked && !down) flee(dt, player)
			else if (path) {
				// Back to his place, or on to his flagstone once you have stepped off it.
				if (!run(dt, player)) stand(player)
				if (!path.length) {
					path = host.running = null
					host.rest = down ? home.rest : seat.rest
				}
			} else if (!down) {
				if (below(player)) {
					const to = landingSpot(player)
					if (to) jump(to, true)
				} else {
					giveWay(dt, player)
					if (far(player) < 16) host.rest = atan2(player.x - host.at.x, player.z - host.at.z)
				}
			} else if (far(home) > 0.05) {
				if (far(player, home) > ROOM + 0.3) path = [home]
			} else if (!asked && !below(player)) {
				// You have gone up again and lost sight of him, so he is before you once more.
				const clear = far(player, seat) > 5 && !visible
				if (clear && !seen(player, seat, seat.y)) settle(false)
			}
			if (asked || !down || path || leap) draw(player)
			return asked && down && !path && !onStairs(player) && far(player, home) < ARRIVED
		},
		// Your ball, between his teeth.
		carry(sim) {
			if (!on) return
			if (host.mouthful) {
				ball = host.mouthful
				host.mouthful = null
			}
			if (!ball) return
			if (yourBall(sim.balls) !== ball) {
				// It has come home to you by another way, so there is nothing to follow him for.
				ball = null
				asked = host.keeps = false
				if (!down && !leap) path = [seat]
				set('rest')
				return
			}
			host.figure.bite(teeth)
			Object.assign(ball, { x: teeth.x, y: max(teeth.y, host.ground + T.ballRadius), z: teeth.z })
			Object.assign(ball, { vx: 0, vy: 0, vz: 0, rest: 0, bounced: true })
		},
	}
}
