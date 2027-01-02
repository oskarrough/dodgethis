import T from '../tune.js'
import { H, createHugRules, hugging, shielded } from './gaban-hug.js'

// Gabán: a great shaggy creature with six arms, like three people in one coat. Four of the arms are
// folded over his belly, and whatever you throw at them he catches, looks over and politely lobs back.
// But his own throw takes every arm he has, and leaves the belly bare until they are folded again. And
// if you catch a ball of his he forgets his dignity: up go his arms in surprise, and then all six hands
// come out for it. His belly is bare from the moment you have the ball, so a quick throw is a good one.
// Two balls in the belly and he sits down. Keep throwing at his folded arms and he wags a hand
// at you, and lifts his own ball slowly. He does it once you have your ball back and can use it.
//
// What he is about is one plain flat object, `jar.coat`, so a snapshot and a replay can copy it. `was` is
// the mode he came from, for the drawing.

export const G = {
	heave: 0.65, // seconds that the ball goes up before the ordinary windup
	open: 1.5, // after the throw, until the arms are folded again
	every: 4.4, // from one throw to the next, unless his level gives him his own `every`
	startle: 0.4, // arms thrown up when you catch his throw, before the hands come out
	soft: 0.12, // the same after a polite lob, which he half hoped you would catch
	beg: 4, // how long the hands stay out
	missed: 0.9, // and how long after you have thrown the ball somewhere else
	look: 0.95, // he turns your ball over before he gives it back
	hurt: 1.2,
	counts: 1.9, // the same in a first fight, where he holds up a hand: one more
	wide: 3, // throws that miss him altogether, in a first fight, before he shows you
	tries: 3, // throws at his folded arms before he shows you what to do instead
	handy: 3, // but first he waits for you to pick your ball up, this long at most after it lands
	no: 1.6, // he wags a hand at you and slaps his folded arms: not here
	slow: 1.5, // and then his own ball goes up slowly, so that you see the belly
	fold: 0.3, // while his arms are still closing, a ball thrown before they began gets through
	sits: 0.6, // beaten, before he shuffles out of the way
	shuffle: 0.9,
	shake: 1, // he shakes his head at a ball meant for somebody else
	calm: 1.5, // the least time between folding his arms and the next throw
}

export const createCoat = () => ({
	mode: 'guard',
	was: 'guard',
	since: -9,
	shots: 0,
	soft: false,
	tries: 0,
	hint: 0, // he means to show you, and has waited for you since then
	slow: false,
	lesson: false, // that was his first ball to someone who may never have caught one
})

const clamp01 = (k) => Math.max(0, Math.min(1, k))

const BARE = ['heave', 'open', 'startle', 'beg', 'knot']
export const bare = ({ mode }) => BARE.includes(mode)

// With nobody but him left, your hand empty and no ball in the air or near your feet, there is nothing to
// think over: you are waiting for his throw, and slowed down that would take most of a minute.
const NEAR = 4 // metres
const waiting = (jars, balls, { x, z }) =>
	balls.every(
		(b) => b.gone || (b.bounced && b.owner !== 'held' && Math.hypot(b.x - x, b.z - z) > NEAR),
	) &&
	jars.some((j) => j.alive) &&
	jars.every((j) => !j.alive || j.coat || j.aside)

// Standing still slows the world, but never while his hands are on their way.
export const hurried = (jars, balls, t, player) =>
	(waiting(jars, balls, player) && !jars.some((j) => j.alive && hugging(j.coat))) ||
	(!balls.some((b) => b.owner === 'jar' && !b.bounced && !b.gone) &&
		jars.some(({ alive, coat }) => {
			if (!alive || !coat) return false
			const { mode, since, hint, slow } = coat
			return (
				// On his way to you with his belly covered. Once his arms open, time is your own.
				(coat.hugs && !hugging(coat)) ||
				(slow && t - since < 1) ||
				(mode === 'guard' && hint > 0 && balls.some((b) => b.owner === 'held')) ||
				mode === 'startle' ||
				mode === 'inspect' ||
				mode === 'no' ||
				(mode === 'hurt' && coat.teaches) ||
				(mode === 'beg' && t - since < 0.35)
			)
		}))

// How fast the world runs, at least, while you stand and watch the first ball of a `lesson` come: soon
// here, and slower once it is in reach, with time to see the rings and click. If you aren't looking at it
// by then, time all but stops, as it always did, until you turn to it. Take a step while it flies
// and time is your own again, so a catch you walk to is as slow as ever.
const COMING = 0.6
const IN_REACH = 0.3
const UNHURRIED = 0.12 // in reach, from a `patient` one: about four seconds to find the click
export function arriving(ball, hand, catchable, patient) {
	const away = Math.hypot(ball.x - hand.x, ball.y - hand.y, ball.z - hand.z)
	if (away > T.reach) return COMING
	if (catchable() !== ball) return 0
	return patient ? UNHURRIED : IN_REACH
}
export function createLesson(player) {
	let watched = null // the ball, and where you stood when it was thrown
	return (jars, balls, hand, catchable) => {
		const ball = balls.find((b) => b.owner === 'jar' && !b.gone && !b.bounced)
		const jar = ball && jars[ball.from]
		if (!jar?.coat?.lesson || player.held !== null) return 0
		if (watched?.id !== ball.id) watched = { id: ball.id, x: player.x, y: player.y, z: player.z }
		const { x, y, z } = watched
		if (Math.hypot(player.x - x, player.y - y, player.z - z) > 0.05) watched.x = Infinity
		if (watched.x === Infinity) return 0
		return arriving(ball, hand, catchable, jar.opening?.patient)
	}
}

// `tries`: how many throws at his folded arms before he shows you. One is enough in a first fight.
export function createGabanRules({ player, emit, toss, returning, tries = G.tries, ground }) {
	const hug = ground && createHugRules({ player, ...ground })
	const go = (jar, mode, t, tell = mode) => {
		const { coat } = jar
		coat.was = coat.mode
		coat.mode = mode
		coat.since = t
		coat.slow = coat.lesson = false
		if (tell) emit('gaban', { act: tell, jar: jar.index, x: jar.x, y: jar.y, z: jar.z })
	}
	const wait = (jar, until) => (jar.next = Math.max(jar.next, until))

	return {
		// `bides`, on a jar: he stands by from the start, catches and lobs back like any other, but throws
		// nothing of his own until everyone before him has had a throw or sat down. His `fireAt` counts from
		// then, or from the start if nobody is before him.
		relieve(jars, t) {
			if (jars.some((j) => j.alive && !j.aside && !j.coat?.bides && !j.shots)) return
			const jar = jars.find((j) => j.alive && j.coat?.bides)
			if (!jar) return
			jar.next = t + jar.coat.bides - T.windup
			jar.coat.bides = 0
			if (t) jar.coat.upAt = t
		},
		// Beaten, where he `yields` his place: he shuffles aside on his bottom, and points at `next`, the
		// place where the others come down, until they are beaten too.
		yield(jar, t, next) {
			const { coat } = jar
			coat.downAt ??= t
			coat.from ??= jar.x
			const hops = clamp01((t - coat.downAt - G.sits) / G.shuffle) * 3
			const k = hops % 1
			jar.x = coat.from + (jar.yields - coat.from) * ((Math.floor(hops) + k * k * (3 - 2 * k)) / 3)
			jar.y = jar.base + 0.5 * k * (1 - k)
			jar.yaw = Math.atan2(player.x - jar.x, player.z - jar.z)
			coat.side = Math.sign(
				(next.x - jar.x) * Math.cos(jar.yaw) - (next.z - jar.z) * Math.sin(jar.yaw),
			)
		},
		// Your ball hit him all the same: not me, him!
		missed(jar, t) {
			jar.coat.noAt = t
			emit('gaban', { act: 'no', jar: jar.index, x: jar.x, y: jar.y, z: jar.z })
		},
		// `alone`: a Gabán who `hugs` has nobody left to throw for him. True once he has you in his arms.
		step(jar, t, dt, alone) {
			const { coat } = jar
			const age = t - coat.since
			// Nobody else is left, and you have nothing he could ask for.
			if (alone && player.held === null && (coat.mode === 'open' || coat.mode === 'beg'))
				go(jar, 'guard', t)
			switch (coat.mode) {
				case 'guard':
					if (alone && jar.windup <= 0) {
						coat.hint = 0
						wait(jar, t + G.calm)
						if (age > G.fold) {
							go(jar, 'stalk', t, coat.hugs ? null : 'taunt')
							coat.hugs = true
						}
						break
					}
					if (coat.hint) {
						wait(jar, t + G.calm)
						// You are watching your ball come down, and then you go and get it.
						if (returning(jar)) coat.hint = t
						if (age < G.fold || (player.held === null && t - coat.hint < G.handy)) break
						coat.hint = 0
						// If you still don't see it, he shows you again after two more.
						coat.tries = Math.max(0, tries - 2)
						if (coat.teaches) coat.wide = 0
						go(jar, 'no', t)
						break
					}
					if (jar.windup > 0 || jar.next - t < G.heave) go(jar, 'heave', t)
					break
				case 'heave':
					if (jar.shots === coat.shots) break
					coat.shots = jar.shots
					jar.next = t + (jar.every ?? G.every)
					go(jar, 'open', t, null)
					coat.lesson = !!jar.opening?.lesson && (jar.shots === 1 || !!jar.opening.patient)
					break
				case 'open':
					if (age > G.open) go(jar, 'guard', t)
					break
				case 'startle':
					wait(jar, t + G.calm)
					if (age > (coat.soft ? G.soft : G.startle)) go(jar, 'beg', t)
					break
				case 'beg':
					wait(jar, t + G.calm)
					if (player.held !== null) coat.lostAt = null
					else coat.lostAt ??= t
					// `patient`: he holds his hands out for as long as you have the ball.
					if (
						(age > G.beg && !(jar.opening?.patient && player.held !== null)) ||
						(coat.lostAt !== null && t - coat.lostAt > G.missed)
					)
						go(jar, 'guard', t)
					break
				case 'inspect':
					wait(jar, t + G.look + G.calm + 1.2)
					if (age < G.look) break
					toss(jar, t)
					go(jar, 'guard', t, 'lob')
					if (coat.tries >= tries) coat.hint = t
					break
				case 'no':
					wait(jar, t + G.calm)
					if (age < G.no) break
					if (coat.bides) {
						go(jar, 'guard', t)
						break
					}
					jar.next = t + G.slow
					go(jar, 'heave', t)
					coat.slow = true
					break
				case 'hurt':
					wait(jar, t + G.calm)
					if (age > (coat.teaches ? G.counts : G.hurt)) go(jar, 'guard', t)
					break
				case 'knot':
					if (age > H.knot) go(jar, 'guard', t)
			}
			if (!coat.hugs) return false
			wait(jar, t + G.calm)
			return hug.step(jar, t, dt, go)
		},
		yaw: (jar, t) =>
			jar.coat?.hugs ? hug.yaw(jar, t) : Math.atan2(player.x - jar.x, player.z - jar.z),
		// You caught a ball of his. `toss` marks the polite one.
		caught(jar, ball, t) {
			const { mode } = jar.coat
			if (!jar.alive || jar.windup > 0 || mode === 'inspect' || mode === 'hurt') return
			// On his way to you he is past asking.
			if (jar.coat.hugs) return
			// Picking up the ball he gave back does not interrupt him.
			if (ball.toss && (mode === 'no' || jar.coat.slow)) return
			jar.coat.soft = !!ball.toss
			jar.coat.lostAt = null
			wait(jar, t + G.calm)
			go(jar, 'startle', t)
		},
		// In a first fight, one that went by him altogether. After a few he shows you where to throw.
		wide(jar, t) {
			const { coat } = jar
			coat.wide = (coat.wide ?? 0) + 1
			if (coat.wide >= G.wide && !coat.hint) coat.hint = t
		},
		// A ball of yours reached him. False if it did him no harm.
		struck(jar, ball, t) {
			const { mode, was, since } = jar.coat
			// You let go while the belly was bare: that throw is yours, even if his arms are now closing.
			const beaten =
				bare({ mode: was }) && ball.releasedAt < since && mode === 'guard' && t - since < G.fold
			if (bare(jar.coat) || beaten) {
				// The ball over his head is forgotten.
				jar.windup = 0
				jar.coat.tries = 0
				jar.coat.hint = 0
				if (jar.coat.teaches) jar.coat.wide = 0
				if (!jar.cracked) go(jar, 'hurt', t, null)
				return true
			}
			// It bounces off the two hands that mind the belly.
			if (shielded(jar.coat))
				emit('gaban', { act: 'guard', jar: jar.index, x: jar.x, y: jar.y, z: jar.z })
			if (mode === 'guard' || mode === 'stalk') {
				jar.coat.stride = 0
				ball.gone = true
				jar.coat.tries = (jar.coat.tries ?? 0) + 1
				go(jar, 'inspect', t)
			}
			return false
		},
	}
}

// The polite lob: from his hands to just in front of your eyes, where a click will take it. It is your
// own ball, so it does no harm if you miss it. `hand` is where it leaves from, if not from there.
export function politely(jar, player, hand) {
	const dx = player.x - jar.x
	const dz = player.z - jar.z
	const distance = Math.hypot(dx, dz) || 1
	const at = (reach) => ({ x: jar.x + (dx / distance) * reach, z: jar.z + (dz / distance) * reach })
	const from = hand ?? { ...at(1.35 * jar.scale), y: jar.y + 2.15 * jar.scale }
	const to = { ...at(Math.max(1.6, distance - 0.8)), y: player.y + T.eye }
	const time = 1.15 + 0.045 * distance
	return {
		...from,
		vx: (to.x - from.x) / time,
		vy: (to.y - from.y + 0.5 * T.ballGravity * time * time) / time,
		vz: (to.z - from.z) / time,
	}
}
