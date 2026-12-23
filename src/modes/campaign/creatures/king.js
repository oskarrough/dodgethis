import T from '../tune.js'
import { clamp, wrap } from './motion.js'

// The king: a fat caterpillar in a crown, who flies by rippling his fringe. To him every ball is a crown
// jewel and you are a throne. He snatches what you throw, sets it on his crown and gloats with his eyes
// shut, then hovers above you, wiggles his bottom and sits down. Nothing touches him in the air. But the
// ball is still yours: call it home and it drags the crown after it, and the king after the crown, down
// onto his back at your feet. Three balls while he lies there and the crown is gone.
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
	slink: 2.6, // seconds of creeping off bareheaded before the level is won
}
export const POINTS = 3

export const createKing = ({ x, z }) => ({
	x,
	y: K.drift,
	z,
	yaw: 0,
	mode: 'hover', // fetch, lift, gloat, come, wiggle, drop, dazed, tug, fall, down, rise, bare, throne
	since: 0,
	ball: null, // the id of the ball on his crown
	hits: 0,
	hitAt: -Infinity,
	fromX: x,
	fromY: K.drift,
	fromZ: z,
	toX: x,
	toZ: z,
	missed: false, // you have stepped out from under him since he fixed his place
})

// While your call has hold of him, time runs whole even if you stand still.
export const swept = (king) =>
	king.mode === 'tug' || king.mode === 'fall' || king.mode === 'bare' || king.mode === 'rise'

const airborne = ['hover', 'fetch', 'come', 'wiggle', 'dazed']
const falling = (ball) => ball.owner === 'you' && !ball.gone

export function createKingRules(king, { player, balls, clear, touches, emit, win }) {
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
		step(t, dt) {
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
						king.x += Math.sin(king.yaw) * 1.7 * dt
						king.z += Math.cos(king.yaw) * 1.7 * dt
						clear(king)
					}
					if (age > K.slink) win()
				}
			}
			if (king.ball !== null) wear()
			return null
		},
	}
}
