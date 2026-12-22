import * as THREE from 'three'
import { glowMaterial } from '../../../core/marks.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { reflectIn } from '../courts/still-water.js'
import { createHeron, heronPose } from './heron.js'
import { heronFigure } from './heron-figure.js'

// The most frightening creature in the World, once you have beaten Heltborg, stands in the Baths'
// basin and bends down to look at himself. The one on the causeway is another bird.
//
// He admires himself, strikes at what he sees, and comes up with a beakful of water. Then he looks at
// you as if you had done it, or, with nobody near, looks about in case somebody saw. He stalks off a
// couple of steps, offended, and begins again. His bill hurts nobody here.
//
// All of it is a function of the time and of who is looking on, so Studio can scrub it.
// Hook: one entry in `ARRIVALS` (homecoming.js). `lent.pool` is the basin's `stillWater`.

const { sin, cos, atan2, hypot, min, max, floor, sqrt, PI } = Math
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

const NEAR = 9 // metres: closer than this, it was your fault
const bill = 1.65
const coiling = 0.62 // seconds, as heron.js has them
const impact = coiling + 0.22

const aimed = (head, pitch, yaw = 0) => ({
	x: head.x + bill * cos(pitch) * sin(yaw),
	y: head.y - bill * sin(pitch),
	z: head.z + bill * cos(pitch) * cos(yaw),
})

const standing = { ...heronPose(createHeron(0, 0, 0), 0), arch: 0, turn: 0, cock: 0 }

// Feet planted, neck arched over and the long bill a hand's breadth above the water.
const low = { x: 0, y: 0.92, z: 1.12 }
const admiring = {
	...standing,
	coil: 1,
	lunge: 1,
	body: { x: 0, y: 1.36, z: -0.02 },
	head: low,
	tip: aimed(low, 0.49),
	arch: 0.5,
	// One eye to the water.
	turn: 0.22,
	cock: -0.28,
}

// Upright again, bill nearly level, so that what he caught can run out of the end of it.
const high = { x: 0.1, y: 2.72, z: 0.5 }
const risen = { ...standing, head: high, tip: aimed(high, 0.2, 0.1) }

// Chin drawn in and nose in the air, which also keeps the bill out of the wall when he gets there.
function aloof({ x, y, z }, nod) {
	const head = { x, y, z: z - 0.25 + nod }
	return { head, tip: aimed(head, 0.12) }
}

const between = (a, b, k) => ({
	x: lerp(a.x, b.x, k),
	y: lerp(a.y, b.y, k),
	z: lerp(a.z, b.z, k),
})

// Halfway between two poses, with the bill kept to its length.
function blend(a, b, k) {
	if (k <= 0) return a
	if (k >= 1) return b
	const head = between(a.head, b.head, k)
	const tip = between(a.tip, b.tip, k)
	const d = { x: tip.x - head.x, y: tip.y - head.y, z: tip.z - head.z }
	const stretch = bill / (hypot(d.x, d.y, d.z) || 1)
	const pose = {
		...b,
		stuckAge: max(a.stuckAge, b.stuckAge),
		body: between(a.body, b.body, k),
		head,
		tip: { x: head.x + d.x * stretch, y: head.y + d.y * stretch, z: head.z + d.z * stretch },
	}
	for (const key of ['coil', 'lunge', 'stuck', 'arch', 'turn', 'cock'])
		pose[key] = lerp(a[key], b[key], k)
	return pose
}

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

const offended = (pose, pride) => ({
	...pose,
	// Feathers up as after a blow, without the blow (creatures/blow.js).
	affront: { age: 9, shove: 0, whip: 0, pride, back: { x: 0, z: 0 }, force: 0, y: 0 },
})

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

const burst = 12

export function heronAtWater(pool) {
	const root = new THREE.Group()
	const figure = heronFigure()
	root.add(figure.root)
	const clearReflection = reflectIn(pool, figure.root)
	const bead = new THREE.IcosahedronGeometry(1, 1)
	const glass = glowMaterial('#d9efeb', 0.85)
	const drops = new THREE.InstancedMesh(bead, glass, burst + drips.length)
	drops.layers.set(FORWARD_LAYER)
	drops.renderOrder = 4
	drops.frustumCulled = false
	drops.visible = false
	root.add(drops)
	const matrix = new THREE.Matrix4()

	let visit = 0
	let began = 0
	let plan = planVisit(0)
	// Whether you are to blame is settled as he turns to look, and not changed until he has finished.
	let blamed = null
	let gaze = 0
	let last = 0

	const inPool = (place, x, z) => ({
		x: place.x + cos(place.yaw) * x + sin(place.yaw) * z,
		z: place.z + cos(place.yaw) * z - sin(place.yaw) * x,
	})
	const touch = (slot, at, age, force) =>
		pool.uniforms.touched.value[slot].set(
			root.position.x + at.x,
			root.position.z + at.z,
			age,
			force,
		)

	function splash(place, age) {
		const { hit, up, leave, settle, reach } = plan
		const [blow, drip, foot] = pool.uniforms.touched.value
		blow.w = drip.w = foot.w = 0
		drops.count = 0
		const drop = (x, y, z, r) => {
			matrix.makeScale(r, 1.35 * r, r).setPosition(x, y, z)
			drops.setMatrixAt(drops.count++, matrix)
		}
		const since = age - hit
		if (since >= 0 && since < 6) {
			const at = inPool(place, 0, reach)
			if (age < leave) touch(0, at, since, 1 - ease(since, 3.5, 5))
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
		const mouth = up + 0.65
		if (age >= mouth && age < leave) {
			for (const wait of drips) {
				const falling = age - mouth - wait
				if (falling < 0) break
				// From wherever the end of his bill was when it let go.
				const { head, tip, turn } = poseAt(plan, mouth + wait, null)
				const dx = tip.x - head.x
				const dz = tip.z - head.z
				const at = inPool(
					place,
					head.x + dx * cos(turn) + dz * sin(turn),
					head.z + dz * cos(turn) - dx * sin(turn),
				)
				const fall = sqrt((2 * (tip.y - surface)) / gravity)
				if (falling < fall) drop(at.x, tip.y - 0.5 * gravity * falling * falling, at.z, 0.032)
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
		drops.visible = drops.count > 0
		drops.instanceMatrix.needsUpdate = true
	}

	return {
		root,
		// `onlooker` is you, in metres from where he settles, and whether you are `near` enough to blame.
		draw(t, onlooker = null) {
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
			if (blamed && onlooker) {
				const to = atan2(onlooker.x - place.x, onlooker.z - place.z) - place.yaw
				// As far round as a neck will go. Walk behind him and he swings round by the front.
				const wanted = clamp(atan2(sin(to), cos(to)), -2.3, 2.3)
				const dt = t - last
				gaze = dt < 0 || dt > 0.2 ? wanted : lerp(gaze, wanted, 1 - Math.exp(-7 * dt))
				last = t
			}
			figure.root.position.set(place.x, 0, place.z)
			figure.root.rotation.y = place.yaw
			figure.draw(poseAt(plan, age, blamed ? gaze : null), t)
			splash(place, age)
			return { mode: modeAt(plan, age), ...place }
		},
		dispose() {
			for (const touched of pool.uniforms.touched.value) touched.w = 0
			clearReflection()
			figure.dispose()
			drops.dispose()
			bead.dispose()
			glass.dispose()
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

export function vainHeron(scene, home, _, { pool }, signal) {
	const bird = heronAtWater(pool)
	const { root } = bird
	root.position.copy(home)
	root.visible = false
	scene.add(root)
	signal.addEventListener('abort', bird.dispose, { once: true })
	let t = 0
	let state = { mode: 'away', x: 0, z: 0 }
	const onlooker = { x: 0, z: 0, near: false }
	return {
		arrive() {
			root.visible = true
			state = bird.draw(t)
		},
		// Not called while the World is paused, so he holds still with everything else.
		step(dt, { player }) {
			t += dt
			onlooker.x = player.x - home.x
			onlooker.z = player.z - home.z
			onlooker.near =
				hypot(onlooker.x - state.x, onlooker.z - state.z) < NEAR && Math.abs(player.y - home.y) < 3
			state = bird.draw(t, onlooker)
		},
		state: () => ({ mode: state.mode, x: home.x + state.x, z: home.z + state.z }),
	}
}
