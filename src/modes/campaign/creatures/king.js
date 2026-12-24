import T from '../tune.js'
import { clamp, ease, wrap } from './motion.js'

// The king: a fat caterpillar in a crown, who flies by rippling his fringe. To him every ball is a crown
// jewel and you are a throne. He snatches what you throw, sets it on his crown and gloats with his eyes
// shut, then hovers above you, wiggles his bottom and sits down. Nothing touches him in the air. But the
// ball is still yours: call it home and it drags the crown after it, and the king after the crown, down
// onto his back at your feet. Three balls while he lies there and the crown is gone.
// Then he sulks, flat on the floor, and it is your turn to sit on him.
//
// He is one plain flat object, `sim.king`, so a snapshot and a replay can copy him. `y` is his middle.

export const K = {
	lies: 0.62, // metres from the floor to his middle when he sits or lies on it
	drift: 2.5, // height he hovers at, wanting your ball
	gloatAt: 2.1, // height and distance of a good gloat: well in sight
	gloatOff: 4,
	above: 3, // height he waits at above you
	grab: 1.05, // from his middle to a ball he can snatch
	eager: 0.22, // seconds a thrown ball flies before he goes for it
	dither: 9, // seconds he waits for a ball before he comes to sit anyway
	gloat: [3.2, 2.7, 2.2], // seconds, by how many points he has lost
	pace: [3.2, 3.6, 3.9], // m/s when he comes to sit; you walk at 4.55
	tired: 7, // seconds of following before he sits wherever he has got to
	wiggle: [1.6, 1.4, 1.25], // the warning, from the moment his place is fixed
	shade: 1.35, // radius of the shadow he will fill: outside it you are safe
	drop: 0.38, // then down
	seat: 0.95, // metres from his middle to yours that still count as sat upon
	beside: 1.5, // metres from you that he slips to if you have wandered back beneath him
	dazed: 2,
	beat: 0.3, // real seconds from your press until the ball comes, the crown straining at him
	tug: 0.6, // seconds he strains before the crown springs back, if you let it go
	fall: 0.85,
	near: 3, // metres from you that he lands, dragged no further than `drag`
	drag: 6,
	down: 6, // seconds on his back
	rise: 1.1,
	slink: 2.6, // seconds of creeping off bareheaded before he lies down to sulk
	sulk: 12, // seconds he lies there for you to climb on, before the level is won
	patience: 30, // and at most, while you stand near and wonder
	aboard: 1.15, // walk this near and you are on his back
	hop: 4, // and from this near the button puts you there
	seatUp: 0.42, // your feet above his middle
	// The ride: a dive gathers speed and a climb spends it, as in the long fall.
	ride: {
		longest: 45, // seconds before he has had enough
		cruise: 9,
		slowest: 5,
		fastest: 22,
		weight: 14, // speed a dive wins and a climb costs, each second
		low: 1.5, // his middle above the ground or whatever stands on it
		high: 24,
		halfX: 58, // past these he turns for home
		halfZ: 42,
		bank: 2.1, // how fast the sideways keys turn you, in radians a second
		tuck: 1.5, // and the forward and back keys tip you
		home: 15, // m/s when he brings you down
		grumble: 5, // seconds between complaints
	},
}
export const POINTS = 3

export const createKing = ({ x, z }) => ({
	x,
	y: K.drift,
	z,
	yaw: 0,
	mode: 'hover', // fetch, lift, gloat, come, wiggle, drop, dazed, tug, fall, down, rise, bare, throne; sulk, climb, ride, land, off
	since: 0,
	ball: null, // the id of the ball on his crown
	hits: 0,
	hitAt: -Infinity,
	fromX: x,
	fromY: K.drift,
	fromZ: z,
	toX: x,
	toZ: z,
	homeX: x, // where you climbed on: ground, whatever else is
	homeZ: z,
	foot: 0, // the height of the ground he lies on, or lay on last
	offX: x, // where he sets you down
	offZ: z,
	missed: false, // you have stepped out from under him since he fixed his place
	speed: 0,
	pitch: 0, // of the ride: over 0 he climbs
	bank: 0,
	mounts: false, // you have stood clear of him, so walking up to him is climbing on
	over: true, // there is ground beneath him
})

// While your call has hold of him, time runs whole even if you stand still.
export const swept = (king) =>
	king.mode === 'tug' ||
	king.mode === 'fall' ||
	king.mode === 'bare' ||
	king.mode === 'rise' ||
	king.mode === 'sulk' ||
	carried(king)

// He has you on his back, and your legs have nothing to do.
export const carried = (king) =>
	king.mode === 'climb' || king.mode === 'ride' || king.mode === 'land' || king.mode === 'off'

// How far a ride goes: the numbered levels' mesa, unless he is out in the World (king-home.js).
const MESA = {
	x: 0,
	z: 0,
	halfX: K.ride.halfX,
	halfZ: K.ride.halfZ,
	high: K.ride.high,
	longestLanding: 8,
}

// Your keys steer him as well as your eyes, once you have let go of the ones that walked you up to him.
export function createReins() {
	let deaf = false
	return (king, look, move, dt) => {
		if (king.mode === 'climb' || king.mode === 'land') {
			// You climbed on looking at him. He lifts your eyes to the sky, and levels them to land.
			const level = king.mode === 'climb' ? 0.06 : -0.12
			look.pitch += (level - look.pitch) * (1 - Math.exp(-4 * dt))
		}
		if (king.mode === 'climb') deaf = true
		if (king.mode !== 'ride') return look
		if (Math.hypot(move.x, move.z) < 0.01) deaf = false
		if (!deaf) {
			look.yaw -= move.x * K.ride.bank * dt
			look.pitch = clamp(look.pitch + move.z * K.ride.tuck * dt, -1.1, 1)
		}
		return look
	}
}

const airborne = ['hover', 'fetch', 'come', 'wiggle', 'dazed']
const falling = (ball) => ball.owner === 'you' && !ball.gone

export function createKingRules(
	king,
	{ player, balls, clear, touches, emit, win, land, floor, stone, world, place = MESA },
) {
	let now = 0
	const go = (mode, tell = mode) => {
		king.mode = mode
		king.since = now
		king.fromX = king.x
		king.fromY = king.y
		king.fromZ = king.z
		if (tell) emit('king', { act: tell, x: king.x, y: king.y, z: king.z })
	}
	const level = (list) => list[Math.min(king.hits, list.length - 1)]
	const jewel = () => balls.find((b) => b.id === king.ball)

	// Towards a point, easing off as he comes to it. True once he is there.
	function fly(x, y, z, speed, dt) {
		const dx = x - king.x
		const dy = y - king.y
		const dz = z - king.z
		const left = Math.hypot(dx, dy, dz)
		const step = Math.min(left, Math.min(speed, 0.4 + left * 5) * dt)
		if (left > 1e-6) {
			king.x += (dx / left) * step
			king.y += (dy / left) * step
			king.z += (dz / left) * step
		}
		clear(king)
		return left < 0.25
	}
	function face(dt, off = 0) {
		const want = Math.atan2(player.x - king.x, player.z - king.z) + off
		if (Math.hypot(player.x - king.x, player.z - king.z) > 0.5)
			king.yaw = wrap(king.yaw + wrap(want - king.yaw) * (1 - Math.exp(-6 * dt)))
	}

	// Your ball, and he is close enough to have it.
	function snatch(ball) {
		king.ball = ball.id
		king.toX = player.x - Math.sin(player.yaw) * K.gloatOff
		king.toZ = player.z - Math.cos(player.yaw) * K.gloatOff
		go('lift', 'snatch')
	}

	const near = () => Math.hypot(player.x - king.x, player.z - king.z)
	// Ground with room to stand, as near as can be to where he is; the way back to where you climbed on
	// always ends on some.
	function ground(at) {
		for (let k = 0; k <= 1; k += 0.1) {
			const spot = land({
				x: at.x + (king.homeX - at.x) * k,
				y: king.y,
				z: at.z + (king.homeZ - at.z) * k,
			})
			if (spot) return spot
		}
		return { x: king.homeX, y: king.homeY ?? 0, z: king.homeZ }
	}
	function carry() {
		const back = 0.9
		player.x = king.x - Math.sin(king.yaw) * back
		player.z = king.z - Math.cos(king.yaw) * back
		player.y = king.y + K.seatUp
		player.vx = player.vy = player.vz = player.dash = 0
		player.grounded = player.jumping = false
	}
	function lie() {
		const { x, y, z } = ground(king)
		king.foot = y
		king.toX = x
		king.toZ = z
		king.mounts = false
		king.pitch = king.bank = king.speed = 0
		go('sulk')
	}
	function bringDown() {
		const { x, y, z } = ground(king)
		king.foot = y
		king.toX = x
		king.toZ = z
		go('land', null)
	}
	function ride(dt, input, age) {
		const R = K.ride
		// He goes where you look, and turns for home when he has gone far enough.
		let want = player.yaw + Math.PI
		const out = Math.max(
			Math.abs(king.x - place.x) / place.halfX,
			Math.abs(king.z - place.z) / place.halfZ,
		)
		if (out > 1) {
			const home = Math.atan2(place.x - king.x, place.z - king.z)
			want += wrap(home - want) * clamp((out - 1) * 5)
		}
		const turned = wrap(want - king.yaw) * (1 - Math.exp(-3.2 * dt))
		king.yaw = wrap(king.yaw + turned)
		king.bank += (clamp(turned / dt / 2.4, -1, 1) * 0.45 - king.bank) * (1 - Math.exp(-6 * dt))
		king.pitch += (clamp(player.pitch, -1, 0.9) - king.pitch) * (1 - Math.exp(-4 * dt))
		const was = king.y
		const flat = Math.cos(king.pitch) * king.speed * dt
		king.x += Math.sin(king.yaw) * flat
		king.z += Math.cos(king.yaw) * flat
		// He swims over whatever stands in the way, and no higher than he likes.
		const low = R.low + stone(king, 1.6)
		let y = king.y + Math.sin(king.pitch) * king.speed * dt
		if (y < low) y = Math.max(y, king.y + (low - king.y) * (1 - Math.exp(-7 * dt)))
		if (y > place.high) y = Math.min(y, king.y + (place.high - king.y) * (1 - Math.exp(-3 * dt)))
		king.y = y
		king.speed -= ((king.y - was) / Math.max(king.speed, 1)) * R.weight
		const pull = king.speed > R.cruise ? 0.25 : 1.2
		king.speed += (R.cruise - king.speed) * (1 - Math.exp(-pull * dt))
		king.speed = clamp(king.speed, R.slowest, R.fastest)
		if (Math.floor(age / R.grumble) > Math.floor((age - dt) / R.grumble))
			emit('king', { act: 'grumble', x: king.x, y: king.y, z: king.z })
		if ((input?.jump && age > 0.3) || age > R.longest) bringDown()
	}

	const reach = (r) => near() < r && Math.abs(player.y - king.foot) < 1.6
	function climb() {
		king.homeX = player.x
		king.homeZ = player.z
		king.homeY = player.grounded ? player.y : king.foot
		go('climb', 'grumble')
	}

	const spot = () => ({ x: king.fromX, z: king.fromZ })
	function aside(k) {
		const dx = king.fromX - player.x
		const dz = king.fromZ - player.z
		const d = Math.hypot(dx, dz)
		const short = Math.max(0, K.beside - d) * k
		const x = d > 0.05 ? dx / d : -Math.sin(player.yaw)
		const z = d > 0.05 ? dz / d : -Math.cos(player.yaw)
		king.x = king.fromX + x * short
		king.z = king.fromZ + z * short
		clear(king)
	}

	function wear() {
		const ball = jewel()
		if (!ball || !falling(ball)) return void (king.ball = null)
		Object.assign(ball, {
			x: king.x,
			y: king.y + 1.05,
			z: king.z,
			vx: 0,
			vy: 0,
			vz: 0,
			bounced: true,
			toss: false,
			rest: 0,
		})
	}

	// The bump shakes it off his crown: it hops towards you and is soon in your hand again.
	function shake() {
		const ball = jewel()
		king.ball = null
		if (!ball) return
		const dx = player.x - king.x
		const dz = player.z - king.z
		const d = Math.hypot(dx, dz) || 1
		Object.assign(ball, {
			x: king.x + (dx / d) * 0.8,
			z: king.z + (dz / d) * 0.8,
			y: 1.3,
			vx: (dx / d) * 2.2,
			vy: 3,
			vz: (dz / d) * 2.2,
			bounced: true,
			rest: T.linger - 1.3,
		})
	}

	return {
		// He lies near enough to climb on at the press of a button.
		boards: () => king.mode === 'sulk' && player.grounded && reach(K.hop),
		board(t) {
			now = t
			climb()
		},
		// The press itself: the crown jerks at once, wherever he is with your ball. False without it.
		tug(t) {
			if (king.ball === null || king.mode === 'tug') return king.mode === 'tug'
			now = t
			go('tug')
			return true
		},
		// The ball goes home, and he comes after it.
		called(t) {
			if (king.ball === null) return
			now = t
			king.ball = null
			let dx = king.x - player.x
			let dz = king.z - player.z
			let d = Math.hypot(dx, dz)
			// From straight above you he falls the way you are looking.
			if (d < 1.2) {
				dx = -Math.sin(player.yaw)
				dz = -Math.cos(player.yaw)
				d = 1
			}
			const land = Math.max(K.near, Math.hypot(king.x - player.x, king.z - player.z) - K.drag)
			const spot = { x: player.x + (dx / d) * land, z: player.z + (dz / d) * land }
			clear(spot)
			king.toX = spot.x
			king.toZ = spot.z
			go('fall', 'yank')
		},
		// A ball found him on his back.
		hit(t) {
			now = t
			king.hits++
			king.hitAt = t
			if (king.hits < POINTS) go('rise', 'snap')
			else go('bare')
		},
		step(t, dt, input) {
			now = t
			const age = t - king.since
			const { mode } = king
			const loose = king.ball === null && balls.find(falling)
			if (loose && airborne.includes(mode)) {
				const thrown = !loose.bounced && t - loose.releasedAt > 0.03
				const off = Math.hypot(loose.x - king.x, loose.y - king.y, loose.z - king.z)
				if (off < K.grab && (thrown || mode === 'fetch')) snatch(loose)
				else if (
					(mode === 'hover' || mode === 'come') &&
					t - loose.releasedAt > K.eager &&
					Math.hypot(loose.x - player.x, loose.z - player.z) < 18
				)
					go('fetch', null)
			}
			switch (king.mode) {
				case 'hover': {
					face(dt, 0.45)
					const dx = king.x - player.x
					const dz = king.z - player.z
					const d = Math.hypot(dx, dz) || 1
					const want = clamp(d, 5, 7)
					fly(player.x + (dx / d) * want, K.drift, player.z + (dz / d) * want, 3, dt)
					if (age > K.dither) go('come')
					break
				}
				case 'fetch':
					if (!loose) go('hover', null)
					else {
						face(dt)
						fly(loose.x, Math.max(K.lies, loose.y), loose.z, 17, dt)
					}
					break
				case 'lift':
					face(dt, 0.6)
					if ((fly(king.toX, K.gloatAt, king.toZ, 13, dt) && age > 0.3) || age > 1.6) go('gloat')
					break
				case 'gloat':
					face(dt, 0.6)
					if (age > level(K.gloat)) go('come')
					break
				case 'come':
					face(dt)
					fly(player.x, K.above, player.z, level(K.pace), dt)
					if (
						(Math.hypot(player.x - king.x, player.z - king.z) < 0.6 &&
							Math.abs(king.y - K.above) < 0.3) ||
						age > K.tired
					) {
						king.missed = false
						go('wiggle')
					}
					break
				case 'wiggle':
					// His place is fixed from here on. Step out of it once and he has missed you, even if you
					// wander back while staring up at him.
					king.missed ||= !touches(spot(), K.seat)
					fly(king.fromX, K.above, king.fromZ, 3, dt)
					if (age > level(K.wiggle)) go('drop')
					break
				case 'drop': {
					const k = clamp(age / K.drop)
					king.y = king.fromY + (K.lies - king.fromY) * k * k
					king.missed ||= !touches(spot(), K.seat)
					// Back underneath? He slips off sideways rather than land on you.
					if (king.missed) aside(k)
					else if (king.y - K.lies < T.height - 0.1 && player.y < king.y && touches(king, K.seat)) {
						// He takes his throne, and makes himself comfortable.
						king.x = player.x
						king.z = player.z
						king.yaw = wrap(player.yaw + Math.PI)
						go('throne', null)
						return { x: king.x, y: 1, z: king.z, sat: true }
					}
					if (k === 1) {
						go('dazed', 'bump')
						shake()
					}
					break
				}
				case 'dazed':
					if (age > K.dazed) go('hover', 'beckon')
					break
				case 'tug':
					face(dt)
					if (age > K.tug) go(king.ball === null ? 'hover' : 'come', null)
					break
				case 'fall': {
					const k = clamp(age / K.fall)
					king.x = king.fromX + (king.toX - king.fromX) * k
					king.z = king.fromZ + (king.toZ - king.fromZ) * k
					// A small hop as the crown takes him, then down.
					king.y = king.fromY + (K.lies - king.fromY) * k * k + 0.7 * Math.sin(Math.PI * k)
					face(dt * 3)
					if (k === 1) go('down', 'flop')
					break
				}
				case 'down':
					if (age > K.down) go('rise', null)
					break
				case 'rise': {
					king.y = king.fromY + (K.drift - king.fromY) * clamp(age / K.rise)
					face(dt)
					if (age > K.rise) go('hover', 'beckon')
					break
				}
				case 'bare': {
					if (age > 0.7) {
						const away = Math.atan2(king.x - player.x, king.z - player.z)
						king.yaw = wrap(king.yaw + wrap(away - king.yaw) * (1 - Math.exp(-5 * dt)))
						const x = king.x + Math.sin(king.yaw) * 1.7 * dt
						const z = king.z + Math.cos(king.yaw) * 1.7 * dt
						if (floor({ x, z })) Object.assign(king, { x, z })
						clear(king)
					}
					if (age > K.slink) {
						king.homeX = player.x
						king.homeZ = player.z
						// In the World the fight ends here, and he lies down to sulk outside it.
						if (world) win()
						else lie()
					}
					break
				}
				case 'sulk': {
					// Flat out on the floor, with room on his back. Walk up and climb on, or leave him be.
					const k = 1 - Math.exp(-3 * dt)
					king.x += (king.toX - king.x) * k
					king.z += (king.toZ - king.z) * k
					king.y += (king.foot + K.lies - king.y) * k
					king.mounts ||= near() > K.aboard + 0.5
					if (king.mounts && reach(K.aboard)) climb()
					else if (age > (near() < 4 ? K.patience : K.sulk)) win()
					break
				}
				case 'climb': {
					const k = ease(age / 0.45)
					const from = { x: king.homeX, z: king.homeZ }
					king.y = king.fromY + 1.6 * ease((age - 0.3) / 0.7)
					const want = player.yaw + Math.PI
					king.yaw = wrap(king.yaw + wrap(want - king.yaw) * (1 - Math.exp(-5 * dt)))
					carry()
					player.x = from.x + (player.x - from.x) * k
					player.z = from.z + (player.z - from.z) * k
					player.y = king.foot + (player.y - king.foot) * k
					king.speed = K.ride.slowest
					if (age > 1) go('ride', null)
					return null
				}
				case 'ride':
					ride(dt, input, age)
					carry()
					break
				case 'land': {
					// Over whatever stands between, and down. However far, it cannot last.
					const dx = king.toX - king.x
					const dz = king.toZ - king.z
					const d = Math.hypot(dx, dz)
					const move = Math.min(d, Math.min(K.ride.home, 1 + d * 2.5) * dt)
					if (d > 0.01) {
						king.x += (dx / d) * move
						king.z += (dz / d) * move
						if (d > 1) {
							const want = Math.atan2(dx, dz)
							king.yaw = wrap(king.yaw + wrap(want - king.yaw) * (1 - Math.exp(-3 * dt)))
						}
					}
					const y =
						d > 2.5 ? Math.max(king.foot + 3, K.ride.low + stone(king, 1.6)) : king.foot + K.lies
					king.y += clamp((y - king.y) * 3, -K.ride.home, 6) * dt
					king.pitch *= Math.exp(-4 * dt)
					king.bank *= Math.exp(-4 * dt)
					if ((d < 0.1 && king.y < king.foot + K.lies + 0.1) || age > place.longestLanding) {
						king.x = king.toX
						king.z = king.toZ
						const side = land({
							x: king.x + Math.cos(king.yaw) * 1.5,
							y: king.foot + 0.1,
							z: king.z - Math.sin(king.yaw) * 1.5,
						})
						king.homeX = side?.x ?? king.x
						king.homeZ = side?.z ?? king.z
						king.homeY = side?.y ?? king.foot
						king.offX = king.homeX
						king.offZ = king.homeZ
						go('off', null)
					}
					carry()
					break
				}
				case 'off': {
					// He tips you gently off his back.
					const k = ease(age / 0.5)
					king.y = king.foot + K.lies
					king.bank = 0.5 * Math.sin(Math.PI * clamp(age / 0.5))
					carry()
					player.x += (king.offX - player.x) * k
					player.z += (king.offZ - player.z) * k
					player.y = king.homeY + (player.y - king.homeY) * (1 - k * k)
					if (age > 0.5) {
						Object.assign(player, { x: king.offX, y: king.homeY, z: king.offZ, grounded: true })
						lie()
					}
				}
			}
			king.over = floor(king)
			if (king.ball !== null) wear()
			return null
		},
	}
}
