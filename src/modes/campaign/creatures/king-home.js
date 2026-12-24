import { centre, crown } from '../courts/heltborg-crown.js'
import { K, createKingRules } from './king.js'
import { clamp, wrap } from './motion.js'

// The king at home in the World: he swims round the mast of Heltborg's crown and beckons. Send your ball
// through a hoop and he has it, and carries it off to gloat in the nearest court with room for his fight.
// Follow him in and the fight begins (`fight`). Call the ball and it comes, and he goes home without it.
// Once beaten he wants no more jewels: a throw through the hoops fetches him down to be ridden.
//
// He keeps the same flat object as in his fight, so the same figure, camera and sounds serve him.

const HOME = {
	round: 3.4, // metres from the mast
	under: 4.4, // and below the lamp: the snake passes over the hoops at night
	turn: 0.35, // radians a second
	pace: 17,
	reach: 2.2, // a throw this near him is as good as one through the hoops
	aloft: 13, // metres over the court he circles until you come: clear of its walls, so you can find him
	wheel: 2.6, // how wide
	call: 4, // seconds between his calls from up there
	bored: 90, // seconds he waits in a court before he throws your ball back
}
// The courts whose walls suit his fight.
const courts = [5, 7, 8, 9, 10]
const ridden = ['sulk', 'climb', 'ride', 'land', 'off']

export const kingAtHome = (decks, beaten) => ({
	x: crown.x + HOME.round,
	z: crown.z,
	decks,
	beaten,
})

export function createKingHome(king, { decks, beaten }, env) {
	const { player, balls, emit } = env
	let now = 0
	const go = (mode, tell) => {
		Object.assign(king, { mode, since: now, fromX: king.x, fromY: king.y, fromZ: king.z })
		if (tell) emit('king', { act: tell, x: king.x, y: king.y, z: king.z })
	}
	const on = (d, p, edge = 0.6) =>
		Math.abs(p.x - d.x) < d.halfX - edge && Math.abs(p.z - d.z) < d.halfZ - edge
	// Only the open paving of a level: you can walk home from any of it.
	function land(at) {
		const spot = env.land(at)
		return spot && decks.some((d) => on(d, spot) && Math.abs(spot.y - d.y) < 0.1) ? spot : null
	}
	const stone = (at) => env.stone(at, 5, -8)
	const place = { x: 0, z: 45, halfX: 62, halfZ: 70, high: 46, longestLanding: 20 }
	const rules = createKingRules(king, {
		...env,
		land,
		stone,
		floor: () => false,
		win: () => go('home'),
		place,
	})
	Object.assign(king, { y: centre - HOME.under, mode: 'home', beaten, over: false })

	// The open ground nearest a point, on one of these decks.
	function nearest(p, list) {
		let best = null
		for (const d of list) {
			const x = clamp(p.x, d.x - d.halfX + 1.5, d.x + d.halfX - 1.5)
			const z = clamp(p.z, d.z - d.halfZ + 1.5, d.z + d.halfZ - 1.5)
			const spot = land({ x, y: d.y + 0.05, z })
			const away = spot && Math.hypot(spot.x - p.x, spot.y - p.y, spot.z - p.z)
			if (spot && away < (best?.away ?? Infinity)) best = { ...spot, away, deck: d }
		}
		return best
	}
	// Over whatever stands between, and down once he is there.
	function swim(x, y, z, dt) {
		const dx = x - king.x
		const dz = z - king.z
		const d = Math.hypot(dx, dz)
		const step = Math.min(d, Math.min(HOME.pace, 1 + d * 2.5) * dt)
		if (d > 0.01) {
			king.x += (dx / d) * step
			king.z += (dz / d) * step
			if (d > 1) face(Math.atan2(dx, dz), dt)
		}
		const over = d > 2.5 ? Math.max(y, stone(king) + 1.5) : y
		king.y += clamp((over - king.y) * 4, -HOME.pace, HOME.pace) * dt
		return d < 0.3 && Math.abs(king.y - y) < 0.3
	}
	const face = (want, dt) =>
		(king.yaw = wrap(king.yaw + wrap(want - king.yaw) * (1 - Math.exp(-5 * dt))))
	const jewel = () =>
		king.ball === null
			? null
			: balls.find((b) => b.id === king.ball && b.owner === 'you' && !b.gone)

	let court = null
	function target(spot) {
		king.toX = spot.x
		king.toZ = spot.z
		king.foot = spot.y
	}
	// He lies down on the paving beside a point, for you to climb on.
	function lieBy(p) {
		const side = {
			x: p.x - 3 * Math.sin(p.yaw + 0.5),
			y: p.y + 0.05,
			z: p.z - 3 * Math.cos(p.yaw + 0.5),
		}
		const close = env.land(side)
		const level = close && Math.abs(close.y - p.y) < 0.1
		const near = level && Math.hypot(close.x - side.x, close.z - side.z) < 1.2
		const spot = near ? close : nearest(p, decks)
		if (!spot) return go('home')
		target(spot)
		king.mounts = false
		go('visit', 'grumble')
	}

	// You have come to his court, or stand at its edge.
	const here = () =>
		on(court.deck, player, -2) && player.y > court.deck.y - 1 && player.y < court.deck.y + 3

	return {
		boards: rules.boards,
		board: rules.board,
		tug: () => false,
		called(t) {
			now = t
			if (king.ball === null) return
			king.ball = null
			go('home', 'tug')
		},
		hit() {},
		// Your throw has passed a hoop.
		offer(ball, t) {
			now = t
			if (king.mode !== 'home') return
			if (king.beaten) return lieBy(player)
			king.ball = ball.id
			const list = decks.filter((d) => courts.includes(d.level))
			// Before you if you stand there already, never on your head.
			for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 3.1]) {
				const x = player.x - Math.sin(player.yaw + turn) * K.gloatOff
				const z = player.z - Math.cos(player.yaw + turn) * K.gloatOff
				court = nearest({ x, y: player.y, z }, list)
				if (!court || Math.hypot(court.x - player.x, court.z - player.z) > 2.5) break
			}
			if (!court) return void (king.ball = null)
			target(court)
			Object.assign(king, { x: ball.x, y: ball.y - 1.05, z: ball.z })
			go('bring', 'snatch')
		},
		// The court he waits in, once you have walked into it.
		fight() {
			if (king.mode !== 'gloat' || !jewel() || !player.grounded) return null
			if (king.y > king.foot + K.gloatAt + 0.4) return null // still on his way down to you
			const { deck } = court
			return on(deck, player, 1) && Math.abs(player.y - deck.y) < 0.01
				? { level: deck.level, x: king.x, z: king.z }
				: null
		},
		// Back from his fight, or it was left. The ball he wore here goes back to your hand.
		after(won, t) {
			now = t
			const ball = jewel()
			if (ball) ball.gone = true
			king.ball = null
			go('home')
			if (!won) return
			king.beaten = true
			lieBy(player)
			Object.assign(king, { x: king.toX, z: king.toZ, y: king.foot + K.lies })
		},
		step(t, dt, input) {
			now = t
			if (king.mode === 'home') {
				const near = (b) => Math.hypot(b.x - king.x, b.y - king.y, b.z - king.z) < HOME.reach
				// One still on its way to the hoops goes through first: the swifts are waiting for it.
				const bound = (b) => {
					const [x, y, z] = [crown.x - b.x, centre - b.y, crown.z - b.z]
					const ahead = (x * b.vx + y * b.vy + z * b.vz) / Math.hypot(b.vx, b.vy, b.vz)
					return ahead > 0 && x * x + y * y + z * z - ahead * ahead < (crown.radius + 0.3) ** 2
				}
				const ball = balls.find(
					(b) => b.owner === 'you' && !b.gone && !b.bounced && near(b) && !bound(b),
				)
				if (ball) this.offer(ball, t)
			}
			if (ridden.includes(king.mode)) return rules.step(t, dt, input)
			const age = t - king.since
			if (king.ball !== null && !jewel()) {
				king.ball = null
				go('home')
			}
			if (king.mode === 'home') {
				const a = t * HOME.turn
				const x = crown.x + Math.sin(a) * HOME.round
				const z = crown.z + Math.cos(a) * HOME.round
				if (Math.hypot(king.x - x, king.z - z) > 1) swim(x, centre - HOME.under, z, dt)
				else {
					Object.assign(king, { x, z })
					king.y += (centre - HOME.under - king.y) * (1 - Math.exp(-3 * dt))
					// He looks down at you while he waits.
					face(Math.atan2(player.x - x, player.z - z), dt)
				}
			} else if (king.mode === 'bring') {
				const y = king.foot + (here() ? K.gloatAt : HOME.aloft)
				if (swim(king.toX, y, king.toZ, dt) || age > 20) go('gloat', 'gloat')
			} else if (king.mode === 'gloat') {
				if (here()) {
					swim(king.toX, king.foot + K.gloatAt, king.toZ, dt)
					face(Math.atan2(player.x - king.x, player.z - king.z) + 0.6, dt)
				} else {
					const a = age * 1.6
					swim(
						king.toX + Math.sin(a) * HOME.wheel,
						king.foot + HOME.aloft,
						king.toZ + Math.cos(a) * HOME.wheel,
						dt,
					)
					if (Math.floor(age / HOME.call) > Math.floor((age - dt) / HOME.call))
						emit('king', { act: 'gloat', x: king.x, y: king.y, z: king.z })
				}
				if (age > HOME.bored) {
					jewel().gone = true
					king.ball = null
					go('home', 'beckon')
				}
			} else if (king.mode === 'visit') {
				if (swim(king.toX, king.foot + K.lies, king.toZ, dt) || age > 20) go('sulk', 'sulk')
			}
			const ball = jewel()
			if (ball)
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
			return null
		},
	}
}
