import * as THREE from 'three'
import T from '../tune.js'
import { wrap } from './motion.js'

// Tinaja alone. She pops the cup off the rug with a stamp, tosses it from her mouth and catches it
// there. Now and then one goes wide: she scrambles under it, all but goes over, freezes, and looks to
// either side in case somebody saw. She looks straight past you, because you are too far off to count.
// Come near and the cup is back in its place before you can swear to anything.
//
// All of it is drawn: `start.at`, where you feed and challenge her, never leaves the middle of the rug.
const ALONE = 18 // metres from her before she thinks nobody is near
const COMPANY = 15 // and this close, or a ball coming her way, and she was never doing anything
const CUP_GRAVITY = 9
const HURRY = 30 // the same, once somebody might be looking
const RIM = 1.98 // the middle of a cup held in her mouth, before her own scale

const EASY = {
	leanX: 0, // radians over the edge of her foot, towards world x and z
	leanZ: 0,
	squash: 0, // positive is flatter
	spin: 0,
	bow: 0,
	brow: 0,
	bend: 0,
	open: 1,
	pupil: 0,
	x: 0,
	y: 0,
	droop: 0,
}
// How stiffly each part of her follows, and how little it overshoots. The clay is slow, the eyes quick.
const SPRINGS = {
	leanX: [15, 0.5],
	leanZ: [15, 0.5],
	squash: [19, 0.35],
	spin: [13, 0.6],
	bow: [16, 0.7],
	brow: [20, 0.6],
	bend: [18, 0.8],
	open: [26, 0.75],
	pupil: [30, 1],
	x: [26, 0.9],
	y: [26, 0.9],
	droop: [18, 0.4],
}
const FORWARD = new THREE.Vector3(0, 0, 1)
const between = (a, b) => a + (b - a) * Math.random()

export function soloCatch({ start, home, rug }, clink) {
	const { figure, ground, scale } = start
	const { root } = figure
	const pot = root.children[0] // what `act` tips and turns inside whatever poses the root
	const foot = T.profiles.tinaja[1][0] * scale
	const { cup } = rug.userData
	const level = rug.quaternion.clone() // how the cup stands on the rug
	const unturn = level.clone().invert()
	const place = cup.position.clone().applyQuaternion(level).add(rug.position)

	const goal = { ...EASY }
	const now = { ...EASY }
	const speed = Object.fromEntries(Object.keys(EASY).map((key) => [key, 0]))
	const want = (pose) => Object.assign(goal, pose)
	const body = { x: 0, y: 0, z: 0 } // metres she has strayed from her spot
	let hop = null
	let rattle = { age: 9, size: 0 }
	let script = null
	let clock = 0
	let wait = between(2, 4)
	let practised = false
	let resting = true
	let awake = 0
	let bearing = 0 // from her to you, in world radians

	// The cup: 'home', 'air', 'mouth' or 'away', which is on its way home.
	let mode = 'home'
	let flight = null
	let age = 0 // seconds in that mode
	let hurried = false
	const at = place.clone()
	const turn = level.clone()
	const slip = new THREE.Vector3() // what a catch was out by, soon made good
	const point = new THREE.Vector3()
	const held = new THREE.Quaternion()
	const tumble = new THREE.Quaternion()
	const askew = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.5, -0.2))
	const become = (next) => {
		mode = next
		age = 0
	}

	function jolt(size, flatten) {
		rattle = { age: 0, size }
		speed.squash += flatten
	}
	function hopTo(x, z, time, height) {
		if (hop) jolt(0.08, 1.2)
		hop = { from: { ...body }, x, z, time, height, age: 0 }
		speed.squash -= 1.4
	}

	// Where a cup in her mouth would be, were she standing there and leaning so.
	function mouthAt(x, z, leanX = 0, leanZ = 0) {
		const lean = Math.hypot(leanX, leanZ)
		const out = foot - foot * Math.cos(lean) + RIM * scale * Math.sin(lean)
		return new THREE.Vector3(
			home.x + x + (lean && (leanX / lean) * out),
			ground + foot * Math.sin(lean) + RIM * scale * Math.cos(lean),
			home.z + z + (lean && (leanZ / lean) * out),
		)
	}
	// Send the cup up `height` metres past her rim and down to `to`. Answers how long that takes.
	function toss(to, height) {
		const top = ground + RIM * scale + height
		const vy = Math.sqrt(2 * CUP_GRAVITY * Math.max(0.05, top - at.y))
		const time = vy / CUP_GRAVITY + Math.sqrt((2 * (top - to.y)) / CUP_GRAVITY)
		const angle = between(0, 2 * Math.PI)
		flight = {
			from: at.clone(),
			to,
			vy,
			time,
			turn: turn.clone(),
			axis: new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)),
			turns: height > 1.2 && Math.random() < 0.5 ? 2 : 1, // whole ones, so it lands upright
		}
		become('air')
		return time
	}
	// Back to its place from wherever it is, over her shoulder if need be.
	function putAway(hurry) {
		if (mode === 'home' || mode === 'away') return
		const gravity = hurry ? HURRY : 14
		const rising = mode === 'air' ? flight.vy - CUP_GRAVITY * age : hurry ? 4.5 : 3.2
		if (mode === 'mouth') speed.squash -= 2
		const time = (rising + Math.sqrt(rising ** 2 + 2 * gravity * (at.y - place.y))) / gravity
		flight = { from: at.clone(), vy: rising, gravity, time, turn: turn.clone() }
		hurried = hurry
		become('away')
	}

	// Everything below is choreography: each `yield` is how many seconds pass before the next line.
	const cheat = () => THREE.MathUtils.clamp(wrap(bearing - root.rotation.y), -0.6, 0.6)
	const skyward = { bow: -0.12, brow: 0.1, bend: 0, open: 2.3, pupil: 1, x: 0, y: 1, droop: -0.1 }
	const pleased = { bow: 0.04, brow: 0.05, open: 1.25, pupil: 0, y: 0, squash: 0, droop: 0.1 }

	function* fetch() {
		// Is anyone about? Only her eyes ask.
		want({ open: 2, pupil: 1, brow: 0.08, x: -1, spin: -0.18 })
		yield between(0.55, 0.8)
		want({ x: 1, spin: 0.18 })
		yield between(0.55, 0.8)
		want({ x: 0, y: -0.5, spin: cheat(), squash: 0.16 })
		yield 0.34
		want({ squash: 0 })
		hopTo(0, 0, 0.3, 0.26)
		yield 0.3
		jolt(0.2, 2)
		want(skyward)
		yield toss(mouthAt(0, 0), 0.5)
		want(pleased)
		yield between(0.5, 0.9)
	}

	function* practise() {
		const small = Math.random() < 0.25
		const height = small ? between(0.35, 0.55) : between(0.9, 1.9)
		const angle = between(0, 2 * Math.PI)
		const stray = small ? 0 : between(0.04, 0.2)
		const x = Math.sin(angle) * stray
		const z = Math.cos(angle) * stray
		want({ squash: 0.1 + 0.05 * height, bow: 0.07, open: 1.5, spin: cheat() })
		yield 0.2 + 0.09 * height
		want({ ...skyward, squash: -0.03 })
		speed.squash -= 2 + height
		const time = toss(mouthAt(x, z), height)
		// A shuffle to be under it, in no hurry at all.
		yield time * 0.4
		if (stray > 0.09) hopTo(x, z, 0.22, 0.07)
		yield time * 0.6 - 0.12
		want({ squash: -0.07, open: 1.6 })
		yield 0.12
		want(pleased)
		yield Math.random() < 0.3 ? between(0.9, 1.5) : between(0.25, 0.6)
	}

	function* scramble() {
		// Across your view, whichever way that is.
		const way = Math.random() < 0.5 ? -1 : 1
		const x = Math.cos(bearing) * way
		const z = -Math.sin(bearing) * way
		const lean = (k) => ({ leanX: x * k, leanZ: z * k })
		const reach = between(0.7, 0.82)
		const steps = [
			[-0.12, 0.15, 0.08, -0.08], // the wrong way first
			[0.28, 0.17, 0.11, 0.14],
			[0.62, 0.17, 0.12, 0.17],
			[1, 0.26, 0.2, 0.32],
		]
		want({ squash: 0.2, bow: 0.1, open: 1.3, spin: cheat() })
		yield between(0.4, 0.5)
		want({ ...skyward, squash: -0.03 })
		speed.squash -= 5
		const time = toss(mouthAt(x * reach, z * reach, x * 0.32, z * 0.32), between(1.9, 2.4))
		const running = steps.reduce((sum, [, seconds]) => sum + seconds, 0)
		yield time - running - 0.16
		want({ open: 3.1, brow: 0.2, bend: 0.3, droop: -0.6, squash: 0.12 })
		yield 0.16
		want({ squash: 0 })
		for (const [far, seconds, height, tip] of steps) {
			hopTo(x * reach * far, z * reach * far, seconds, height)
			want(lean(tip))
			yield seconds
		}
		// Got it. Now she only has to stay up.
		want({ ...lean(0.25), open: 0.4, pupil: 0, y: 0, bow: 0, bend: 0.35, droop: 0.3 })
		yield 0.28
		want({ ...lean(0.36), open: 3, pupil: 1, brow: 0.2, droop: -0.8 })
		yield 0.34
		want(lean(-0.07))
		yield 0.2
		jolt(0.26, 2.4)
		want(lean(0))
		yield 0.22
		// Not a sound, not a breath.
		want({ open: 2.9, brow: 0.18, bend: 0, x: 0, droop: -0.35, squash: -0.04 })
		yield between(0.55, 0.85)
		const side = Math.random() < 0.5 ? -1 : 1
		for (const look of [side, -side]) {
			want({ x: look })
			yield 0.15
			want({ spin: wrap(bearing - root.rotation.y) + look * 0.8 })
			yield between(0.8, 1.2)
		}
		// Nobody. Then it never happened.
		want({ ...pleased, open: 0.7, brow: -0.02, x: 0, spin: cheat() })
		yield between(0.45, 0.7)
		hopTo(body.x / 2, body.z / 2, 0.28, 0.08)
		yield 0.42
		hopTo(0, 0, 0.28, 0.08)
		yield between(0.7, 1.5)
	}

	function* play() {
		yield* fetch()
		let more = true
		while (more) {
			const good = practised ? Math.floor(between(1, 5)) : 2
			practised = true
			for (let i = 0; i < good; i++) yield* practise()
			yield* scramble()
			more = Math.random() < 0.65
		}
		want(EASY)
		putAway(false)
		yield 0.8
	}

	function innocent() {
		script = null
		wait = between(2.5, 5)
		want(EASY)
		if (hop || body.x || body.z) hopTo(0, 0, 0.26, 0.08)
		putAway(true)
	}

	// Your ball lying close by, or on a line that passes near her in the next two seconds.
	const coming = (ball) => {
		if (ball.owner !== 'you' || ball.gone) return false
		const dx = home.x - ball.x
		const dz = home.z - ball.z
		const v = ball.vx ** 2 + ball.vz ** 2
		const u = v > 1 ? THREE.MathUtils.clamp((dx * ball.vx + dz * ball.vz) / v, 0, 2) : 0
		return Math.hypot(dx - ball.vx * u, dz - ball.vz * u) < 5
	}

	function moveBody(dt) {
		for (let left = dt; left > 1e-6; left -= 1 / 120) {
			const step = Math.min(left, 1 / 120)
			for (const key in goal) {
				const [pull, damp] = SPRINGS[key]
				speed[key] += (pull * pull * (goal[key] - now[key]) - 2 * damp * pull * speed[key]) * step
				now[key] += speed[key] * step
			}
		}
		if (hop) {
			hop.age += dt
			const u = Math.min(1, hop.age / hop.time)
			body.x = THREE.MathUtils.lerp(hop.from.x, hop.x, u)
			body.z = THREE.MathUtils.lerp(hop.from.z, hop.z, u)
			body.y = hop.from.y * (1 - u) + 4 * hop.height * u * (1 - u)
			if (u === 1) {
				hop = null
				jolt(0.1, 1.6)
			}
		}
		rattle.age += dt
		root.position.x += body.x
		root.position.y += body.y
		root.position.z += body.z

		const hands = [0, 1].map((i) => {
			const late = Math.max(0, rattle.age - 0.012 * i)
			const ring = rattle.size * Math.exp(-7 * late)
			return {
				lift: ring * Math.abs(Math.sin(30 * late)),
				droop:
					now.droop + 1.1 * ring * Math.sin(47 * late) - body.y + 0.025 * (i ? -1 : 1) * speed.spin,
			}
		})
		figure.act({
			...now,
			lean: Math.hypot(now.leanX, now.leanZ),
			toward: Math.atan2(now.leanX, now.leanZ) - root.rotation.y,
			open: Math.max(0.12, now.open),
			pupil: THREE.MathUtils.clamp(now.pupil, 0, 1),
			wink: 0,
			hands,
		})
		pot.scale.set(1 + 0.7 * now.squash, 1 - now.squash, 1 + 0.7 * now.squash)
	}

	function moveCup(dt) {
		age += dt
		root.updateMatrix()
		pot.updateMatrix()
		point.set(0, RIM, 0).applyMatrix4(pot.matrix).applyMatrix4(root.matrix)
		held.copy(root.quaternion).multiply(pot.quaternion).multiply(askew)
		if (mode === 'air') {
			const { from, to, vy, time, axis, turns } = flight
			const u = Math.min(1, age / time)
			at.lerpVectors(from, to, u)
			at.y = from.y + vy * u * time - (CUP_GRAVITY / 2) * (u * time) ** 2
			turn.copy(flight.turn).premultiply(tumble.setFromAxisAngle(axis, 2 * Math.PI * turns * u))
			if (u === 1) {
				slip.subVectors(at, point)
				become('mouth')
				jolt(0.16, 2.6)
			}
		} else if (mode === 'away') {
			const { from, vy, gravity, time } = flight
			const u = Math.min(1, age / time)
			at.lerpVectors(from, place, THREE.MathUtils.smoothstep(u, 0, 1))
			at.y = from.y + vy * u * time - (gravity / 2) * (u * time) ** 2
			turn.slerpQuaternions(flight.turn, level, THREE.MathUtils.smoothstep(u, 0, 0.9))
			if (u === 1) become('home')
		}
		if (mode === 'mouth') {
			at.copy(point).addScaledVector(slip, Math.exp(-18 * age))
			turn.slerp(held, 1 - Math.exp(-12 * dt))
		} else if (mode === 'home') {
			// It rocks on its foot a moment before it stands still.
			const rock = age < 0.6 ? 0.3 * Math.exp(-8 * age) * Math.sin(28 * age) * (1 - age / 0.6) : 0
			at.copy(place)
			at.y += 0.09 * Math.abs(Math.sin(rock))
			turn.copy(level).multiply(tumble.setFromAxisAngle(FORWARD, rock))
		}
		cup.position.copy(at).sub(rug.position).applyQuaternion(unturn)
		cup.quaternion.copy(unturn).multiply(turn)
	}

	function rest() {
		resting = true
		Object.assign(now, EASY)
		for (const key in speed) speed[key] = 0
		const still = { lift: 0, droop: 0 }
		figure.act({ ...EASY, lean: 0, toward: 0, wink: 0, hands: [still, still] })
		pot.scale.setScalar(1)
	}

	// True once she is free for something else. The last little tremble is dropped for it.
	function ready() {
		if (resting) return true
		const calm = Object.keys(goal).every((key) => Math.abs(now[key] - goal[key]) < 0.05)
		if (script || hop || mode !== 'home' || rattle.age < 0.45 || !calm) return false
		cup.position.copy(place).sub(rug.position).applyQuaternion(unturn)
		cup.quaternion.identity()
		rest()
		return true
	}

	function step(dt, sim, engaged) {
		const p = sim.player
		const distance = Math.hypot(p.x - home.x, p.y - ground, p.z - home.z)
		const disturbed = engaged || distance < COMPANY || sim.balls.some(coming)
		bearing = Math.atan2(p.x - home.x, p.z - home.z)
		if (script) {
			if (disturbed) innocent()
			else {
				clock -= dt
				while (script && clock <= 0) {
					const cue = script.next()
					if (cue.done) {
						script = null
						wait = between(4, 9)
					} else clock += cue.value
				}
			}
		} else if (!disturbed && distance > ALONE && mode === 'home' && (wait -= dt) <= 0) {
			script = play()
			clock = 0
			resting = false
		}
		awake += ((script ? 1 : 0) - awake) * (1 - Math.exp(-6 * dt))
		if (!script && awake < 0.001) awake = 0
		if (resting) return

		moveBody(dt)
		const before = mode
		moveCup(dt)
		if (before === 'away' && mode === 'home' && hurried) clink(p)
		const quiet = Object.keys(goal).every(
			(key) => Math.abs(now[key] - goal[key]) < 0.002 && Math.abs(speed[key]) < 0.02,
		)
		if (script || hop || !quiet || mode !== 'home' || age < 0.6 || rattle.age < 1) return
		rest()
	}
	return {
		step,
		ready,
		coming,
		awake: () => awake,
		state: () => ({ playing: !!script, cup: mode }),
	}
}
