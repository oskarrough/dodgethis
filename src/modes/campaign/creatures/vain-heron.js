import * as THREE from 'three'
import { glowMaterial } from '../../../core/marks.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { earshot } from '../courts/aqueduct-earshot.js'
import { bathsBell, bathsPool, reflectIn } from '../courts/still-water.js'
import { target } from '../devices.js'
import { playSound } from '../sound-uses.js'
import T from '../tune.js'
import { heronPose } from './heron.js'
import { heronFigure } from './heron-figure.js'
import { riftSeam } from './heron-view.js'
import {
	aloft,
	ballInBill,
	billEnd,
	bobAt,
	bristling,
	errandPlace,
	errandPose,
	fromBird,
	lobAt,
	planErrand,
	planLob,
	settleBall,
	towards,
} from './vain-heron-ball.js'
import { absence } from './absence.js'
import { bump } from './motion.js'
import { bridgeCue } from './vain-heron-cue.js'
import { exitPlace, exitPose, lastStep, planExit, seamOpen } from './vain-heron-exit.js'
import { alive } from './vain-heron-life.js'
import { admiring, aloof, blend, offended, risen, standing } from './vain-heron-poses.js'
import { planPreen, preenClip, preenOver, preenPose, sure } from './vain-heron-preen.js'
import { inkSpot } from './vain-heron-mark.js'
import { easeTurn, FOUND, planSpot, showing, spotPose, spotSide } from './vain-heron-spot.js'
import { still, throwOf, yourBall } from './your-throw.js'

// The most frightening creature in the World stands in the Baths' basin and bends down to look at
// himself. The one on the causeway is another bird. Until you have beaten Heltborg he will not have you
// there: he looks at you and leaves (vain-heron-exit.js), and comes back when you have gone. His slap on
// the water is what brings you to him, so he times one for you (vain-heron-cue.js).
//
// He admires himself, strikes at what he sees, and comes up with a beakful of water. Then he looks at
// you as if you had done it, or, with nobody near, looks about in case somebody saw. He stalks off a
// couple of steps, offended, and begins again. His bill hurts nobody here.
//
// Beat Heltborg and he stays. Drop your ball in his pool then, and he breaks off to give it back to you
// (vain-heron-ball.js). Come back after a real absence and he makes sure you are looking
// (vain-heron-preen.js). If the ball was inked he has a spot on his bill to be proud of
// (vain-heron-spot.js).
//
// All of it is a function of the time and of who is looking on, so Studio can scrub it.

const { sin, cos, atan2, hypot, min, max, floor, sqrt, exp, PI } = Math
const { smoothstep: ease, clamp, lerp } = THREE.MathUtils

// Where he settles first, in World metres. He goes to and fro between here and `far`, in the corner
// away from the bell, so that a throw banked off the north wall to the bell passes him by. He
// always turns about with his bill over the lip, since the two walls are too near for it.
export const heronSpot = { x: -45.2, z: 26.35 }
const far = { x: 1.5, z: 1.25 } // from there
const outward = atan2(far.x, far.z)
const spots = [
	{ x: 0, z: 0, yaw: outward },
	{ ...far, yaw: outward - PI },
]

// The pool about him, from where he settles.
const around = {
	north: bathsPool.north - heronSpot.z,
	east: bathsPool.east - heronSpot.x,
	west: bathsPool.west - heronSpot.x,
	south: bathsPool.south - heronSpot.z,
}

const missing = { far: 30, gone: 20, near: 15 } // metres, seconds and metres: Level 5's ring is not away
const NEAR = 9 // metres: closer than this, it was your fault, or he has had enough of you
const coiling = 0.62 // seconds, as heron.js has them
const impact = coiling + 0.22

const chance = (visit, i) => {
	const n = sin(visit * 12.9898 + i * 78.233) * 43758.5453
	return n - floor(n)
}

// The beats of one visit to the water, in seconds from its start. No two run quite alike.
function planVisit(n) {
	const vary = (i, least, most) => lerp(least, most, n === 0 ? 0.5 : chance(n, i))
	const strike = vary(1, 5, 9.5)
	const hit = strike + impact
	const up = hit + vary(2, 0.25, 0.5)
	const look = up + 0.8 + vary(3, 1.5, 2.3)
	const leave = look + vary(4, 2.6, 3.8)
	const turn = leave + vary(5, 2.1, 2.6)
	const settle = turn + 1.7
	return {
		strike,
		hit,
		up,
		look,
		leave,
		turn,
		settle,
		end: settle + vary(6, 1.2, 1.7),
		tilt: strike * vary(7, 0.4, 0.65), // when he tries the other cheek
		reach: vary(8, 2.3, 2.55),
		first: chance(n, 9) < 0.5 ? -1 : 1, // the side he checks first when alone
		from: spots[n % 2],
		to: spots[(n + 1) % 2],
	}
}

// Drops leave the bill further and further apart, and fall as drops do.
const drips = [0.1, 0.22, 0.36, 0.55, 0.8, 1.15, 1.6]
const gravity = 9.8
const surface = 0.045

function poseAt(plan, age, gaze) {
	const { strike, up, look, leave, turn, settle, end, tilt, reach, first } = plan
	if (age < strike) {
		const other = ease(age, tilt, tilt + 0.9) * (1 - ease(age, strike - 0.8, strike - 0.2))
		return { ...admiring, turn: 0.22 - 0.4 * other, cock: -0.28 + 0.5 * other }
	}
	if (age < look) {
		const bird = { stride: 0, reach, attackAt: 0, downAt: null }
		// He keeps his feet planted for all of it; only the neck draws back.
		const struck = { ...standing, ...heronPose(bird, min(age, up) - strike), coil: 1 }
		if (age < up) return blend(admiring, struck, ease(age - strike, 0, 0.5))
		const pose = blend(struck, risen, ease(age, up, up + 0.8))
		// A shake of the head at the taste of it.
		const taste = age - up - 0.9
		if (taste > 0) return { ...pose, turn: 0.16 * sin(taste * 19) * Math.exp(-taste * 4) }
		return pose
	}
	if (age < leave) {
		const held = ease(age, look, look + 0.35) * (1 - ease(age, leave - 0.45, leave))
		if (gaze !== null) {
			// Feathers up, head over to one side, and he waits for you to say something.
			return offended({ ...risen, turn: gaze * held, cock: 0.2 * held }, 0.8 * held)
		}
		const half = (look + leave) / 2
		const across = ease(age, half - 0.2, half + 0.2)
		return { ...risen, turn: first * lerp(1.35, -1.5, across) * held }
	}
	if (age < settle) {
		// Two strides over, then two more on the spot to turn about: a whole number, to end as he began.
		const walked = ease(age, leave, turn)
		const turned = ease(age, turn, settle)
		const stride = 2 * PI * (walked + turned)
		const step = {
			...standing,
			...heronPose({ stride, reach: 3, attackAt: null, downAt: null }, 0),
		}
		const haughty = { ...step, ...aloof(step.head, 0.07 * sin(2 * stride)) }
		const start = ease(age, leave, leave + 0.4)
		return offended({ ...blend(risen, haughty, start), stride }, 0.45 * start * (1 - turned))
	}
	const last = { ...standing, ...aloof(standing.head, 0) }
	return blend(last, admiring, ease(age, settle, end))
}

function placeAt({ from, to, leave, turn, settle }, age) {
	const k = ease(age, leave, turn)
	return {
		x: lerp(from.x, to.x, k),
		z: lerp(from.z, to.z, k),
		// Round by way of the lip, there and back.
		yaw: lerp(from.yaw, to.yaw, ease(age, turn, settle)),
	}
}

const modeAt = ({ strike, up, look, leave, settle }, age) =>
	age < strike
		? 'admire'
		: age < up
			? 'strike'
			: age < look
				? 'dribble'
				: age < leave
					? 'look'
					: age < settle
						? 'stalk'
						: 'settle'

// His feet are his own to move, and his bill is out of the water.
const atLeisure = ({ strike, up, leave, settle }, age) =>
	age < strike || (age >= up && age < leave) || age >= settle

const bowing = 1 // seconds to bend down again from upright
const burst = 12
const lap = 0.9 // seconds from one ring round a bobbing ball to the next

export function heronAtWater(pool) {
	const root = new THREE.Group()
	const figure = heronFigure()
	root.add(figure.root)
	const mark = inkSpot(figure.root)
	const clearReflection = reflectIn(pool, figure.root)
	const bead = new THREE.IcosahedronGeometry(1, 1)
	const glass = glowMaterial('#d9efeb', 0.85)
	const drops = new THREE.InstancedMesh(bead, glass, 2 * burst + drips.length)
	drops.layers.set(FORWARD_LAYER)
	drops.renderOrder = 4
	drops.frustumCulled = false
	drops.visible = false
	root.add(drops)
	const owned = []
	const seam = riftSeam((thing) => {
		owned.push(thing)
		return thing
	})
	root.add(seam.root)
	const matrix = new THREE.Matrix4()

	let visit = 0
	let began = 0
	let plan = planVisit(0)
	// Whether you are to blame is settled as he turns to look, and not changed until he has finished.
	let blamed = null
	let gaze = 0
	let last = 0
	let worn = null // the spot on his bill
	let shown = null // the turn of his head that shows it to you, a little behind
	let turned = 0 // and when that was
	let lively = true
	// As he was last drawn. `next` is the visit to begin when an errand has broken into this one.
	let bowed = null // the pose he broke off to bend down again, and his last strike on the water
	let now = { place: spots[0], stand: spots[0], pose: admiring, free: true, next: 0 }

	const drawn = (pose, t) => (lively ? alive(pose, t) : pose)
	const inPool = (place, x, z) => fromBird(place, { x, y: 0, z })
	const touch = (slot, at, age, force) =>
		pool.uniforms.touched.value[slot].set(
			root.position.x + at.x,
			root.position.z + at.z,
			age,
			force,
		)

	const drop = (x, y, z, r) => {
		matrix.makeScale(r, 1.35 * r, r).setPosition(x, y, z)
		drops.setMatrixAt(drops.count++, matrix)
	}
	function leap(at, since) {
		for (let i = 0; i < burst; i++) {
			const a = i * 2.4
			const out = 0.6 + 0.9 * chance(i, 11)
			const y = surface + (1.6 + 1.7 * chance(i, 12)) * since - 0.5 * gravity * since * since
			if (y >= surface)
				drop(
					at.x + sin(a) * out * since,
					y,
					at.z + cos(a) * out * since,
					0.022 + 0.02 * chance(i, 13),
				)
		}
	}

	// A ball came down at `rings`, `age` seconds ago, and rocks there until `until`.
	function rock({ x, z, age, until }) {
		leap({ x, z }, age)
		// Two slots by turns, so that one ring is still running out as the next begins.
		const newest = floor(min(age, until) / lap)
		for (const n of [newest - 1, newest]) {
			const since = age - n * lap
			if (n < 0 || since >= 2 * lap) continue
			touch(n % 2, { x, z }, since, (n ? 0.55 : 1) * (1 - ease(since, 1.3 * lap, 2 * lap)))
		}
	}

	function splash(place, age) {
		const { hit, up, leave, settle, reach } = plan
		const since = age - hit
		if (since >= 0 && since < 6) {
			const at = inPool(place, 0, reach)
			if (age < leave) touch(0, at, since, 1 - ease(since, 3.5, 5))
			leap(at, since)
		}
		const mouth = up + 0.65
		if (age >= mouth && age < leave) {
			for (const wait of drips) {
				const falling = age - mouth - wait
				if (falling < 0) break
				// From wherever the end of his bill was when it let go.
				const hung = drawn(poseAt(plan, mouth + wait, null), began + mouth + wait)
				const at = fromBird(place, billEnd(hung))
				const fall = sqrt((2 * (at.y - surface)) / gravity)
				if (falling < fall) drop(at.x, at.y - 0.5 * gravity * falling * falling, at.z, 0.032)
				else touch(1, at, falling - fall, 0.16)
			}
		}
		const steps = 2 * (ease(age, leave, plan.turn) + ease(age, plan.turn, settle))
		if (steps >= 1) {
			// The time of the last whole step, found again from the pace he keeps.
			const whole = min(4, floor(steps))
			const [start, stop] = whole <= 2 ? [leave, plan.turn] : [plan.turn, settle]
			const part = whole % 2 ? 0.5 : 1
			const down = lerp(start, stop, part)
			const then = placeAt(plan, down)
			const side = whole % 2 ? 1 : -1
			touch(2, inPool(then, side * 0.19, 0.5), age - down, 0.14)
		}
	}

	function show(place, held, t, rings, routine) {
		const pose = drawn(held, t)
		figure.root.visible = true
		seam.open(0)
		figure.root.position.set(place.x, 0, place.z)
		figure.root.rotation.y = place.yaw
		figure.draw(pose, t)
		mark.draw(pose, worn)
		for (const touched of pool.uniforms.touched.value) touched.w = 0
		drops.count = 0
		if (routine !== null) splash(place, routine)
		if (rings) rock(rings)
		drops.visible = drops.count > 0
		drops.instanceMatrix.needsUpdate = true
	}

	// His head follows you, a little behind.
	function follow(place, onlooker, t) {
		const wanted = towards(place, onlooker)
		const dt = t - last
		gaze = dt < 0 || dt > 0.2 ? wanted : lerp(gaze, wanted, 1 - exp(-7 * dt))
		last = t
	}

	function present(place, side, onlooker, t) {
		const dt = t - turned
		const wanted = showing(place, onlooker, side, shown)
		shown = shown === null || dt < 0 || dt > 0.2 ? wanted : easeTurn(shown, wanted, dt)
		turned = t
		return shown
	}

	return {
		root,
		now: () => now,
		wear(spot) {
			worn = spot
		},
		// In Studio's older take he stands as still as he once did.
		enliven(on) {
			lively = on
		},
		// `onlooker` is you, in metres from where he settles, and whether you are `near` enough to blame.
		// `rings` are round a ball in the water, and `pride` is what an errand has left him with.
		draw(t, onlooker = null, rings = null, pride = 0) {
			const before = visit
			if (t < began) {
				visit = began = 0
				plan = planVisit(0)
			}
			while (t >= began + plan.end) {
				began += plan.end
				plan = planVisit(++visit)
			}
			const age = t - began
			const place = placeAt(plan, age)
			if (age < plan.look || visit !== before) blamed = null
			if (age >= plan.look && blamed === null) {
				blamed = !!onlooker?.near
				last = -1
			}
			if (blamed && onlooker) follow(place, onlooker, t)
			let pose = poseAt(plan, age, blamed ? gaze : null)
			if (age >= plan.strike) bowed = null
			if (bowed) {
				const k = ease(age, 0, bowing)
				const ruffled = (bowed.pose.affront?.pride ?? 0) * (1 - k)
				pose = blend(bowed.pose, pose, k)
				if (ruffled > 0) pose = offended(pose, ruffled)
			}
			if (pride > 0) pose = offended(pose, max(pride, pose.affront?.pride ?? 0))
			const moved = age >= plan.leave
			now = {
				place,
				pose,
				stand: moved ? plan.to : plan.from,
				free: atLeisure(plan, age),
				next: moved ? visit + 1 : visit,
				// When his bill meets the water on this visit, and where.
				strike: { t: began + plan.hit, at: inPool(plan.from, 0, plan.reach) },
			}
			show(place, pose, t, rings, age)
			if (bowed?.strike) {
				const since = t - bowed.strike.t
				touch(0, bowed.strike.at, since, 1 - ease(since, 3.5, 5))
			}
			return { mode: modeAt(plan, age), ...place }
		},
		rising: () => plan.up + 0.8 - plan.strike,
		// Brings him down to the water as fast as he can go without a jerk, by leaving out only stretches
		// in which he does not move. Answers whether he is there, and then holds him, bent and waiting.
		poise(t, dt) {
			const age = t - began
			const { strike, tilt, up, leave } = plan
			if (age < tilt || (age >= strike - 0.2 && age < strike)) {
				if (bowed && age < bowing) return false
				began += dt
				return true
			}
			if (age >= tilt + 0.9 && age < strike - 0.8) began = t - (strike - 0.8)
			// The last drop has fallen from his bill. He need not stalk off first.
			else if (age >= up + 2.95 && age < leave) {
				bowed = { pose: now.pose, strike: now.strike }
				began = t
				blamed = null
			}
			return false
		},
		// Only from `poise`.
		strike(t) {
			began = t - plan.strike
		},
		// `errand` has a plan and an age of its own, and the routine waits.
		run({ plan: errand, age, seen }, t, onlooker, rings = null) {
			const place = errandPlace(errand, age)
			follow(place, onlooker, t)
			const pose =
				errand.kind === 'spot'
					? spotPose(errand, age, present(place, errand.side, onlooker, t))
					: errand.kind === 'preen'
						? preenPose(errand, age, gaze, seen)
						: errandPose(errand, age, gaze)
			now = { ...now, place, pose, free: true } // only another errand can break into this one
			show(place, pose, t, rings, null)
			return { mode: errand.kind, ...place }
		},
		// He goes, and is `gone` behind the wall before the seam has shut.
		leave({ plan: exit, age }, t, onlooker, rings = null) {
			const place = exitPlace(exit, age)
			if (age < exit.hold) follow(place, onlooker, t)
			const pose = exitPose(exit, age, gaze)
			now = { ...now, place, pose, free: false }
			show(place, pose, t, age < exit.through ? rings : null, null)
			figure.root.visible = age < exit.gone
			seam.place(exit.seam.x, exit.seam.z)
			seam.open(seamOpen(exit, age))
			const { struck } = exit
			const since = age - exit.through
			if (since > 0) {
				// The water does not know about the wall, so it has to lose sight of him by itself.
				const held = exp(0.95 * min(since, exit.gone - exit.through))
				touch(0, exit.seam, since, held * (1 - ease(age, exit.gone, exit.end)))
			} else if (struck && !rings && age + struck.age < 6) {
				const ringing = age + struck.age
				touch(0, struck.at, ringing, 1 - ease(ringing, 3.5, 5))
				leap(struck.at, ringing)
				drops.visible = drops.count > 0
				drops.instanceMatrix.needsUpdate = true
			}
			const step = lastStep(exit, age)
			const foot = step && inPool(exitPlace(exit, step.at), step.side * 0.19, 0.5)
			if (foot && foot.z > around.north) touch(2, foot, age - step.at, 0.14)
			return { mode: 'leave', ...place }
		},
		// Back to the water, on the spot where the errand found him.
		resume(t) {
			bowed = null
			visit = now.next
			began = t
			plan = planVisit(visit)
			blamed = null
		},
		// The same, from whatever attitude he is in.
		breakOff(t) {
			const { pose, strike } = now
			this.resume(t)
			bowed = { pose, strike: strike.t <= t ? strike : null } // he may not have struck yet
		},
		rewind() {
			bowed = null
			visit = began = 0
			plan = planVisit(0)
		},
		dispose() {
			for (const touched of pool.uniforms.touched.value) touched.w = 0
			clearReflection()
			figure.dispose()
			mark.dispose()
			drops.dispose()
			bead.dispose()
			glass.dispose()
			for (const thing of owned) thing.dispose()
			root.removeFromParent()
		},
	}
}

// Studio's clip: one visit with somebody standing on the court side, and one with nobody there.
export const studioVisits = (() => {
	const plans = [planVisit(0), planVisit(1)]
	const second = plans[0].end
	const player = { x: 0.5, z: 6, near: true }
	return {
		end: second + plans[1].end,
		markers: plans.flatMap(({ hit, look }, i) => [
			{ t: i * second + hit, kind: 'pin' },
			{ t: i * second + look, kind: 'arrive' },
		]),
		onlooker: (t) => (t < second ? player : null),
	}
})()

// Studio's other clip: your ball comes down in the pool, and he gives it back. `spotted` if he has had a
// spot of ink to admire until then.
function flingClip(spotted) {
	const landed = 2
	const you = { x: 0.5, z: 6, near: true }
	const chest = { ...you, y: T.eye - 0.15 }
	const stand = spots[0]
	const from = { x: 1.2, y: 0.2, z: 1.9, vx: 0, vz: 0 }
	const ball = settleBall(from, stand, around)
	const side = spotSide(stand)
	const doting = { plan: planSpot({ stand, yaw: stand.yaw, pose: admiring, side, fresh: false }) }
	const plan = planErrand({
		kind: 'fetch',
		stand,
		yaw: stand.yaw,
		pose: spotted
			? spotPose(doting.plan, landed, showing(stand, you, side, null))
			: poseAt(planVisit(0), landed, null),
		lost: spotted ? side : 0,
		ball,
		spot: you,
		pool: around,
	})
	const throwing = 0.8
	const yours = planLob(chest, from, throwing)
	const bobbing = (age) => bobAt(from, ball, age)
	const his = planLob(ballInBill(plan, plan.release, bobbing(plan.release)), chest, aloft)
	const back = landed + plan.end
	return {
		plan,
		landed,
		end: back + 3,
		markers: [
			{ t: landed, kind: 'pin' },
			{ t: landed + plan.pick, kind: 'catch' },
			{ t: landed + plan.release, kind: 'spit' },
			{ t: landed + plan.release + aloft, kind: 'arrive' },
		],
		// Draws him, and answers where the ball is, or null while it is in your hand.
		draw(bird, t) {
			const age = t - landed
			const rings = age < 0 ? null : { ...ball, age, until: plan.pick }
			if (spotted) bird.wear({ side, washed: age < 0 ? null : age })
			if (age < 0 && spotted) bird.run({ ...doting, age: t }, t, you)
			else if (age < 0) bird.draw(t, you)
			else if (age < plan.end) bird.run({ plan, age }, t, you, rings)
			else {
				bird.draw(landed, you)
				bird.resume(back)
				bird.draw(t, you, rings, bristling * (1 - ease(t - back, 1, 6)))
				bird.rewind()
			}
			if (age < -throwing || age > plan.release + aloft) return null
			if (age < 0) return lobAt(yours, age + throwing)
			if (age < plan.pick) return bobbing(age)
			if (age < plan.release) return ballInBill(plan, age, bobbing(age))
			return lobAt(his, age - plan.release)
		},
	}
}
export const studioFling = flingClip(false)
export const studioSpotLost = flingClip(true)

// And what comes of it if that ball was inked. You walk round him once he has found it, and back.
export const studioSpot = (() => {
	const { plan: fling, landed, draw } = studioFling
	const opening = landed + fling.pick - 1
	const picked = 1
	const found = landed + fling.end - opening
	const { stand } = fling
	const side = spotSide(stand)
	const pose = errandPose(fling, fling.end, 0)
	const plan = planSpot({ stand, yaw: stand.yaw, pose, side, fresh: true })
	const walk = found + FOUND + 2
	const round = 10
	return {
		end: walk + round,
		markers: [
			{ t: picked, kind: 'catch' },
			{ t: found + 0.6, kind: 'pin' },
			{ t: found + FOUND, kind: 'arrive' },
		],
		draw(bird, t) {
			bird.wear(t < picked ? null : { side, washed: null })
			if (t < found) return draw(bird, t + opening)
			const a = 0.08 - 1.7 * bump((t - walk) / round)
			const you = { x: 6 * sin(a), z: 6 * cos(a), near: true }
			bird.run({ plan, age: t - found }, t, you)
			return null
		},
	}
})()

// And another: you come back while he is admiring himself.
export const studioPreen = (() => {
	const back = 1
	const you = { x: 0.5, z: 6, near: true }
	const stand = spots[0]
	const pose = poseAt(planVisit(0), back, null)
	const plan = planPreen({
		stand,
		yaw: stand.yaw,
		pose,
		pool: around,
		gaze: towards(stand, you),
	})
	return {
		end: back + preenClip.end,
		markers: preenClip.markers.map(({ t, kind }) => ({ t: back + t, kind })),
		draw(bird, t) {
			const age = t - back
			const seen = age >= preenClip.seen ? preenClip.seen : null
			if (age < 0 || preenOver(age, seen)) bird.draw(max(0, min(t, back)), you)
			else bird.run({ plan, age, seen }, t, you)
		},
	}
})()

const exitFrom = ({ place, pose, strike }, t) =>
	planExit({
		place,
		pose,
		struck: t >= strike.t ? { age: t - strike.t, at: strike.at } : null,
		pool: around,
	})

// Studio's third clip: he is bent over the water when he finds you looking, and he goes.
export const studioExit = (() => {
	const caught = 2
	const you = { x: 0.5, z: 6, near: true }
	const plan = planExit({
		place: spots[0],
		pose: poseAt(planVisit(0), caught, null),
		struck: null,
		pool: around,
	})
	return {
		end: caught + plan.end + 0.4,
		markers: [
			{ t: caught, kind: 'arrive' },
			{ t: caught + plan.turn, kind: 'pin' },
			{ t: caught + plan.walk, kind: 'spit' },
		],
		draw(bird, t) {
			if (t < caught) bird.draw(t, you)
			else bird.leave({ plan, age: t - caught }, t, you)
		},
	}
})()

const bell = { x: bathsBell.x - heronSpot.x, y: target.y, z: bathsBell.z - heronSpot.z }
const bellRoom = target.r + T.ballRadius
const lip = {
	west: bathsPool.lip.x - bathsPool.lip.halfX - heronSpot.x,
	z: bathsPool.lip.z + bathsPool.lip.halfZ - heronSpot.z,
}

const slapReach = 21 // metres; it falls silent at twice this

// His bill on the water. It lies barely two fingers deep over the stone, so it slaps and is gone.
function slap(at, player) {
	const dx = at.x - player.x
	const dz = at.z - player.z
	const distance = hypot(dx, at.y - (player.y + T.eye), dz)
	const gain = earshot(distance, slapReach, 1)
	if (gain < 0.003) return
	const right = dx * cos(player.yaw) - dz * sin(player.yaw)
	const spatial = { pan: (0.8 * right) / max(distance, 1), gain }
	playSound('heron.slap', { spatial })
}

export function vainHeron(scene, home, _, { pool, floor: footing, inkBall }, signal) {
	const bird = heronAtWater(pool)
	const { root } = bird
	root.position.copy(home)
	root.visible = false
	scene.add(root)
	signal.addEventListener('abort', bird.dispose, { once: true })
	let t = 0
	let pace = 1
	let state = { mode: 'away', x: 0, z: 0 }
	const onlooker = { x: 0, z: 0, near: false }

	// There is only ever the one ball, and the simulation keeps it. He moves it while it is still yours
	// and in play, so that a call takes it out of the water, out of his bill or out of the air alike.
	let wet = null // the ball in his pool, until he lets go of it or has given it the look
	let slighted = false // it was taken from him, and he has yet to look at you for it
	let snubbed = null // the throw he will not fetch, for as long as it is in play
	let flung = null // the throw he has sent back, until it is caught or gone
	let errand = null // `errand.wet` is the ball it is for, which need not be the one now in the pool
	let rings = null
	let since = Infinity // seconds since the last errand
	let exit = null
	let affair = null // the throw that has already driven him out once
	let beauty = null // the ink on his bill: which side, whether he has `found` it, seconds since it was `washed`
	let bothered = false // by a ball in his pool
	const cue = bridgeCue()
	const missed = absence(missing)
	const crown = new THREE.Vector3()
	let hurrying = false // to be ready for you on the bridge

	const calm = () => {
		if (rings) rings.until = min(rings.until, rings.age)
	}

	const relative = ({ x, y, z }) => ({ x: x - home.x, y: y - home.y, z: z - home.z })
	const put = (ball, at, motion) =>
		Object.assign(ball, {
			x: home.x + at.x,
			y: home.y + at.y,
			z: home.z + at.z,
			vx: 0,
			vy: 0,
			vz: 0,
			rest: 0,
			...motion,
		})

	// It has struck the floor and is still down by the water. A throw banked over to the bell is not.
	function inWater(ball) {
		const { x, y, z } = relative(ball)
		return (
			ball.bounced &&
			y > 0 &&
			y < T.ballRadius + 0.35 &&
			x > around.west + 0.3 &&
			x < around.east &&
			z > around.north &&
			z < around.south - 0.1
		)
	}

	function notice(ball, player) {
		const { stand } = bird.now()
		const from = { ...relative(ball), vx: ball.vx, vz: ball.vz }
		const { near: within, ...at } = settleBall(from, stand, around)
		// His own throw come back to him is beneath him, or he would be at it all day.
		const near = within && !still(flung, ball)
		// The floor beneath you, if you were in the air at the time.
		const y = footing(player.x, player.y + 0.01, player.z)
		const spot = relative({ ...player, y: Number.isFinite(y) ? y : player.y })
		const thrown = throwOf(ball)
		const inked = !!inkBall?.wet()
		wet = { thrown, from, at: near ? at : { x: from.x, z: from.z }, near, spot, inked, age: 0 }
		rings = { ...wet.at, age: 0, until: near ? Infinity : 1 }
		if (!near) snubbed = thrown
	}

	// The stone in the way, and the bell for as long as the ball may still be falling.
	function clears(flight, sim) {
		const world = ({ x, y, z }) => ({ x: x + home.x, y: y + home.y, z: z + home.z })
		const steps = 16
		for (let i = 0; i < steps; i++) {
			const a = world(lobAt(flight, (flight.time * i) / steps))
			const b = world(lobAt(flight, (flight.time * (i + 1)) / steps))
			if (sim.cameraReach(a, b) < 1) return false
		}
		for (let s = 0; s < flight.time + 0.4; s += 0.03) {
			const at = lobAt(flight, s)
			if (hypot(at.x - bell.x, at.y - bell.y, at.z - bell.z) < bellRoom + 0.5) return false
		}
		return true
	}

	function begin(kind, sim) {
		const { place, stand, pose } = bird.now()
		const found = { kind, stand, yaw: place.yaw, pose, ball: wet?.at, pool: around }
		errand = { plan: null, age: 0, wet: kind === 'stare' ? null : wet }
		if (kind !== 'stare' && beauty && beauty.washed === null && !wet.inked) {
			if (beauty.found) found.lost = beauty.side
			beauty.washed = 0
		}
		if (kind !== 'fetch') {
			errand.plan = planErrand(found)
			return
		}
		const attempt = (spot, height, time) => {
			const plan = planErrand({ ...found, spot })
			const from = ballInBill(plan, plan.release, { ...wet.at, y: 0 })
			errand.plan = plan
			errand.flight = planLob(from, { ...spot, y: spot.y + height }, time)
			return clears(errand.flight, sim)
		}
		const { spot } = wet
		if (hypot(spot.x - stand.x, spot.z - stand.z) < 16 && attempt(spot, T.eye - 0.15, aloft)) return
		// No way through, or too far to throw. If you were in the basin, he drops it between you.
		const inside =
			spot.z > around.north &&
			spot.z < lip.z &&
			spot.x > lip.west &&
			spot.x < around.east &&
			spot.y < 3
		const between = { x: (spot.x + stand.x) / 2, y: 0, z: (spot.z + stand.z) / 2 }
		if (inside && attempt(between, 0.3, 1.5)) return
		attempt({ x: clamp(spot.x, -3.5, 0.6), y: 0, z: lip.z + 0.9 }, 0.3, 1.5)
	}

	// He must never ring the bell for you, nor shut the gate it opened, however his throw may bounce.
	function shyOfBell(ball) {
		const at = relative(ball)
		const dx = at.x - bell.x
		const dz = at.z - bell.z
		const d = hypot(dx, dz)
		if (hypot(d, at.y - bell.y) > bellRoom + 0.4 || dx * ball.vx + dz * ball.vz > 2.5 * d) return
		ball.vx = d > 0.01 ? (2.5 * dx) / d : 0
		ball.vz = d > 0.01 ? (2.5 * dz) / d : 2.5
	}

	function minded(sim) {
		const ball = yourBall(sim.balls)
		if (!still(snubbed, ball)) snubbed = null
		if (!still(flung, ball)) flung = null
		if (wet?.near && !still(wet.thrown, ball)) {
			calm()
			// Only the errand for that very ball is over. Any other he sees through.
			if (errand?.wet === wet) errand = null
			slighted = errand?.plan.kind !== 'stare'
			wet = null
		}
		// Too late to be looking askance at a ball that has long since gone.
		if (wet && !wet.near && !errand && wet.age > 3) wet = null
		// One he has yet to snub gives way to your next throw.
		if (ball && !still(wet?.thrown, ball) && !still(snubbed, ball) && inWater(ball))
			notice(ball, sim.player)
	}

	function carry(sim) {
		const { from, at, age } = wet
		const { ball } = wet.thrown
		const bobbing = bobAt(from, at, age)
		// Until he comes for this one, it waits in the water.
		if (errand?.wet !== wet || errand.age < errand.plan.pick) return put(ball, bobbing)
		const { plan, flight } = errand
		calm()
		if (wet.inked && beauty?.washed !== null) wearInk({ side: spotSide(plan.stand), washed: null })
		if (errand.age < plan.release) return put(ball, ballInBill(plan, errand.age, bobbing))
		const { vx, vy, vz } = flight
		// Yours to catch on its way down, like Tinaja's.
		put(ball, flight.from, {
			vx,
			vy,
			vz,
			gravity: T.ballGravity,
			toss: true,
			bounced: false,
			releasedAt: sim.t, // or its wake would begin behind his bill
		})
		flung = throwOf(ball)
		wet = null
	}

	function wearInk(ink) {
		beauty = ink
		bird.wear(ink)
	}

	// Whenever nothing else wants him. He has it by heart after the first time.
	function dote(dt) {
		if (!beauty) return
		if (beauty.washed !== null) {
			beauty.washed += dt
			if (beauty.washed > 3) wearInk(null)
			return
		}
		if (errand?.plan.kind === 'spot') {
			beauty.found ||= errand.age > FOUND
			return
		}
		if (errand || !bird.now().free) return
		const { place, stand, pose } = bird.now()
		const { side, found } = beauty
		errand = { plan: planSpot({ stand, yaw: place.yaw, pose, side, fresh: !found }), age: 0 }
	}

	// You are close, there is no stone between you, and you are looking at where his head will come up.
	function caught({ player, cameraReach }, watched) {
		if (!onlooker.near) return false
		const at = fromBird(bird.now().place, risen.head)
		const head = { x: home.x + at.x, y: home.y + at.y, z: home.z + at.z }
		const eye = { x: player.x, y: player.y + T.eye, z: player.z }
		return watched(head) && cameraReach(eye, head) === 1
	}

	// Before Heltborg is beaten. He leaves your ball where it lies, and it will not drive him out twice.
	function shy(sim, watched) {
		const ball = yourBall(sim.balls)
		if (ball && !still(affair, ball) && inWater(ball)) {
			affair = throwOf(ball)
			bothered = !exit
			const { x, z } = relative(ball)
			rings = { x, z, age: 0, until: 1 }
		}
		if (exit) return
		// A strike once begun is seen through.
		if (state.mode === 'strike' || (!bothered && !caught(sim, watched))) return
		exit = { plan: exitFrom(bird.now(), t), age: 0 }
		bothered = false
	}

	function depart(dt) {
		exit.age += dt
		t += dt
		if (rings && (rings.age += dt) > rings.until + 2) rings = null
		state = bird.leave(exit, t, onlooker, rings)
		if (exit.age < exit.plan.end) return
		exit = errand = wet = rings = null
		slighted = false
		since = Infinity
		pace = 1
		root.visible = false
		state = { ...state, mode: 'away' }
	}

	// Is your eye on where his head comes up?
	function beheld(inView) {
		const at = fromBird(bird.now().place, risen.head)
		return inView(crown.set(home.x + at.x, home.y + at.y, home.z + at.z))
	}

	// After it, and once each time you come back. A ball or a Challenge puts an end to it at once.
	function preen(dt, sim, inView, challenged) {
		const distance = hypot(onlooker.x, onlooker.z)
		missed.step(dt, distance)
		const taken = challenged || !!wet || slighted || !!yourBall(sim.balls)
		if (errand?.plan.kind === 'preen') {
			if (taken) {
				errand = null
				bird.breakOff(t)
			} else if (errand.seen === null && sure(errand.age, beheld(inView))) errand.seen = errand.age
			return
		}
		// He puts by his own reflection for you, but not before he has found the spot in it.
		const busy = errand && !(errand.plan.kind === 'spot' && beauty?.found)
		if (!missed.due || taken || busy || since < 6 || !bird.now().free) return
		if (distance > missing.near || !beheld(inView)) return
		missed.greeted()
		const { place, stand, pose } = bird.now()
		const plan = planPreen({
			stand,
			yaw: place.yaw,
			pose,
			pool: around,
			gaze: towards(place, onlooker),
			best: beauty && (() => showing(place, onlooker, beauty.side, null)),
		})
		errand = { plan, age: 0, wet: null, seen: null }
	}

	// Before Heltborg is beaten, a strike for you to hear as you come up from Level 4.
	function heed(player, dt) {
		const wanted = cue.step(
			{ x: player.x - home.x + heronSpot.x, z: player.z - home.z + heronSpot.z },
			dt,
			bird.rising(),
		)
		const ready = wanted && bird.poise(t, dt * pace)
		hurrying = !!wanted && !ready
		if (!ready || wanted !== 'strike') return
		bird.strike(t)
		cue.done()
	}

	return {
		arrive() {
			cue.rearm()
			root.visible = true
			if (t) bird.resume(t)
			state = bird.draw(t)
		},
		away: () => state.mode === 'away',
		// Not called while the World is paused, so he holds still with everything else.
		// `settled` once Heltborg is beaten; `watched` tells whether a point is in your view.
		step(dt, sim, { settled, watched, inView, challenged }) {
			const { player } = sim
			onlooker.x = player.x - home.x
			onlooker.z = player.z - home.z
			onlooker.near =
				hypot(onlooker.x - state.x, onlooker.z - state.z) < NEAR && Math.abs(player.y - home.y) < 3
			if (!settled) shy(sim, watched)
			if (exit) return depart(dt)
			if (settled) {
				minded(sim)
				preen(dt, sim, inView, challenged)
			}
			// He will leave the spot for a ball, or to look at you for taking one.
			if (errand?.plan.kind === 'spot' && (wet || slighted)) errand = null
			const eager = !errand && (wet || slighted)
			// Called away in the middle of a step, he finishes it, but he hurries.
			const rushed = hurrying || (eager && !bird.now().free)
			pace = lerp(pace, rushed ? 2 : 1, 1 - exp(-6 * dt))
			if (!settled) heed(player, dt)
			else hurrying = false
			const before = t
			t += dt * pace
			since += dt
			if (rings && (rings.age += dt) > rings.until + 2) rings = null
			if (wet) wet.age += dt
			if (errand) errand.age += dt
			else if (eager && bird.now().free) {
				const kind = slighted ? 'stare' : wet.near ? 'fetch' : 'snub'
				begin(kind, sim)
				slighted = false
				if (kind === 'snub') wet = null
			}
			dote(dt)
			if (errand?.plan.kind === 'preen') {
				if (preenOver(errand.age, errand.seen)) {
					errand = null
					bird.resume(t)
				}
			} else if (errand && errand.age >= errand.plan.end) {
				errand = null
				since = 0
				bird.resume(t)
			}
			state = errand
				? bird.run(errand, t, onlooker, rings)
				: bird.draw(t, onlooker, rings, bristling * (1 - ease(since, 1, 6)))
			const { strike } = bird.now()
			// Only as it happens: a leap in time passes over it in silence.
			if (!errand && before < strike.t && t >= strike.t && t - before < 0.25)
				slap({ x: home.x + strike.at.x, y: home.y + surface, z: home.z + strike.at.z }, player)
			if (wet?.near) carry(sim)
			if (flung) shyOfBell(flung.ball)
		},
		state: () => ({ mode: state.mode, x: home.x + state.x, z: home.z + state.z }),
	}
}
