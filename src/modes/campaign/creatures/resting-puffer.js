import { blip, noise, onBus } from '../../../core/audio.js'
import { pufferPose } from '../sim.js'
import T from '../tune.js'
import { pufferBreath } from './puffer-breath.js'
import { holdingBall } from './puffer-figure.js'
import { still, throwOf } from './your-throw.js'

// The Puffers who rest in the World, on Levels 3 and 5, hold their breath at you: puffer-breath.js
// decides, puffer-figure.js draws, and this puts the two in the World and lets your ball touch them.
//
// `answers(start, ball)` hears of a ball that hits him, and says whether he takes it for a Challenge.
// Until he is beaten he keeps low, in the way of a level throw, and a near miss counts as well.
//
// Hook: `const puffers = restingPuffers(starts, architecture, lineClear, cleared, answers)` once the walk's `starts` exist,
// then `puffers(dt, sim, camera, challenged)` each frame after they are posed, with `dt` 0 while paused and
// `challenged` the start now being accepted, or hopping for you to come, and `accepted` which of the
// two it is; `puffers.reset()` on a restart. He belongs to this only while
// you are within EARSHOT of him. Beyond it he is exactly as the walk built him, and anyone may borrow him.

const { abs, atan2, cos, hypot, max, min, sin, PI } = Math

const EARSHOT = 20
// While his is the next fight for you to win (`wants`) he asks for your ball instead of holding his breath at you:
// he turns to you with his mouth wide open and hops, three times and a rest, for as long as you have it. Metres
// he sees you from, seconds a hop and a round of them take, how high, how long he goes on after a throw that
// missed him, and how often he calls.
const ASK = { from: 15, hop: 0.42, every: 2.2, high: 0.5, calls: 3, voice: 9 }
const GRAZE = 0.6 // metres of air between him and a throw he still takes personally
// Metres and radians at which he takes your look for a look, and at which he believes it has gone.
const NOTICES = { reach: 6.5, cone: PI / 9 }
const FORGETS = { reach: 8, cone: (32 * PI) / 180 }

export function lookingAt(player, dx, dz, { reach, cone }) {
	const d = hypot(dx, dz)
	if (d > reach) return false
	const ahead = (-dx * sin(player.yaw) - dz * cos(player.yaw)) / max(d, 0.01)
	// Close to, he is wide.
	return d < 0.6 || ahead > cos(cone + atan2(0.5, d))
}

const voices = {
	notice: (at) => blip({ ...at, freq: 520, slideTo: 880, dur: 0.09, gain: 0.13 }),
	// Aah? Aah!
	ask(at) {
		blip({ ...at, freq: 360, slideTo: 620, dur: 0.16, gain: 0.2 })
		blip({ ...at, delay: 0.24, freq: 440, slideTo: 860, dur: 0.26, gain: 0.22 })
	},
	gulp(at) {
		noise({ ...at, from: 700, to: 2900, attack: 0.05, dur: 0.24, gain: 0.2, q: 0.6 })
		blip({ ...at, freq: 210, slideTo: 640, dur: 0.38, gain: 0.17 })
		blip({ ...at, delay: 0.4, freq: 330, slideTo: 250, dur: 0.07, gain: 0.14 })
	},
	snatch(at) {
		noise({ ...at, from: 900, to: 3200, attack: 0.02, dur: 0.14, gain: 0.2, q: 0.6 })
		blip({ ...at, freq: 380, slideTo: 760, dur: 0.15, gain: 0.13 })
	},
	// Two wet fingers on a balloon, higher the worse it gets.
	squeak(at, k) {
		const freq = 700 + 900 * k
		blip({ ...at, type: 'triangle', freq, slideTo: freq * 1.35, dur: 0.07, gain: 0.12 })
		blip({
			...at,
			type: 'triangle',
			delay: 0.08,
			freq: freq * 1.3,
			slideTo: freq,
			dur: 0.1,
			gain: 0.1,
		})
	},
	pff(at, k) {
		noise({ ...at, from: 1900, to: 420, attack: 0.03, dur: 0.25, gain: 0.16 + 0.1 * k, q: 0.5 })
		blip({ ...at, delay: 0.06, freq: 420, slideTo: 170, dur: 0.4, gain: 0.08 })
	},
	off(at) {
		noise({ ...at, from: 3100, to: 900, dur: 0.24, gain: 0.26, q: 0.5 })
		blip({ ...at, freq: 1140, slideTo: 420, dur: 0.12, gain: 0.17 })
	},
	// The lip flaps lower and more slowly as the last of the air escapes.
	flap(at, k) {
		const freq = (640 - 430 * k) * (1 + 0.12 * sin(k * 40))
		blip({
			...at,
			type: 'sawtooth',
			freq,
			slideTo: freq * 0.62,
			dur: 0.075,
			gain: 0.085 - 0.035 * k,
		})
	},
	bump(at) {
		blip({ ...at, freq: 190, slideTo: 85, dur: 0.12, gain: 0.26 })
		blip({ ...at, delay: 0.1, freq: 900, slideTo: 1250, dur: 0.08, gain: 0.08 })
	},
	dizzy(at) {
		for (let i = 0; i < 4; i++)
			blip({
				...at,
				delay: i * 0.17,
				freq: i % 2 ? 560 : 690,
				slideTo: i % 2 ? 690 : 560,
				dur: 0.16,
				gain: 0.07,
			})
	},
	hop: (at) => blip({ ...at, freq: 340, slideTo: 520, dur: 0.07, gain: 0.1 }),
	whistle(at) {
		for (const [i, freq] of [980, 1180, 880].entries())
			blip({ ...at, delay: 0.08 + i * 0.17, freq, slideTo: freq * 1.04, dur: 0.14, gain: 0.05 })
	},
	preen: (at) => noise({ ...at, from: 600, to: 1500, attack: 0.05, dur: 0.25, gain: 0.08 }),
	boing(at, k) {
		const freq = 300 - 130 * k
		blip({ ...at, freq, slideTo: freq * 2.1, dur: 0.1, gain: 0.24 })
		blip({ ...at, delay: 0.09, freq: freq * 1.9, slideTo: freq * 1.2, dur: 0.12, gain: 0.12 })
	},
}

export function speak({ kind, k }, spatial) {
	const voice = voices[kind]
	if (voice) onBus('world', () => voice({ spatial }, k))
}

// Put a pose of his breath on the figure. `x`, `y` and `z` are where his place is on the floor.
export function drawBreath({ root, draw }, pose, { x, y, z }) {
	const { center, radius, puff } = pose
	draw(
		pose.beat,
		0,
		{ center, radius, puff, lipY: center + 0.12, lipZ: radius + 0.06 },
		false,
		0,
		pose.face,
	)
	root.position.set(x + pose.x, y + center + pose.y, z + pose.z)
	root.rotation.set(pose.pitch, pose.yaw ?? root.rotation.y, pose.roll)
	root.scale.set(pose.wide, pose.tall, pose.wide)
}

function restingPuffer(start, seed, { stonework, floor }, lineClear, cleared, answers, wants) {
	const { figure, at, ground } = start
	const { root } = figure
	const breath = pufferBreath(seed)
	const mine = { x: at.x, y: ground, z: at.z }
	let near = false
	let touched = null // the last throw to have hit him, which won't do so twice
	let asks = 0 // how far his mouth is open for your ball
	let asked = 0 // seconds he has been at it
	let called = 0 // seconds he goes on although your hand is empty
	let full = 0 // how much of your ball is in his cheeks, on the way to a fight

	// The stone and doors by his place, whichever of them are standing now.
	const yard = {
		clear(x, y, z, r) {
			x += at.x
			y += ground
			z += at.z
			return !stonework.some((o) => {
				const dx = max(0, abs(x - o.x) - o.halfX)
				const dy = max(0, (o.bottom ?? -Infinity) - y, y - o.height)
				const dz = max(0, abs(z - o.z) - o.halfZ)
				return dx * dx + dy * dy + dz * dz < r * r && o.height > ground + 0.05
			})
		},
		floor: (x, z) => abs(floor(at.x + x, ground + 0.5, at.z + z) - ground) < 0.05,
	}

	const you = { x: 0, z: 0, yaw: 0, watching: null }
	function regard(sim) {
		const p = sim.player
		you.x = p.x - at.x
		you.z = p.z - at.z
		you.yaw = root.rotation.y
		you.watching = (keen) => {
			const range = keen ? FORGETS : NOTICES
			if (abs(p.y - ground) > 3 || !lookingAt(p, -you.x, -you.z, range)) return false
			const eye = { x: p.x, y: p.y + T.eye, z: p.z }
			return [0.9, keen ? 1.9 : 1.2].some((h) =>
				lineClear(eye, { x: at.x, y: ground + h, z: at.z }),
			)
		}
	}

	function feel(dt, sim) {
		const { pose } = breath
		const x0 = at.x + pose.x,
			y0 = ground + pose.center + pose.y + hopping(),
			z0 = at.z + pose.z
		for (const ball of sim.balls) {
			if (ball.owner !== 'you' || ball.gone || still(touched, ball)) continue
			const speed = hypot(ball.vx, ball.vy, ball.vz)
			if (speed < 1.5) continue
			// The nearest it came to the middle of him since the last frame.
			const x = ball.x - x0,
				y = ball.y - y0,
				z = ball.z - z0
			const back = min(max((x * ball.vx + y * ball.vy + z * ball.vz) / speed ** 2, 0), dt)
			const nx = x - ball.vx * back,
				ny = y - ball.vy * back,
				nz = z - ball.vz * back
			const d = max(hypot(nx, ny, nz), 0.01)
			const reach = pose.radius + T.ballRadius
			if (d > reach) {
				// Gone by him, or, while he is off on the wing, by the place he left.
				const by = (px, py, pz, r) => {
					const [ox, oy, oz] = [ball.x - px, ball.y - py, ball.z - pz]
					const past = (ox * ball.vx + oy * ball.vy + oz * ball.vz) / speed
					if (past < 0 || past > speed * dt + 0.05) return false
					return (
						Math.sqrt(max(0, ox * ox + oy * oy + oz * oz - past * past)) <
							r + T.ballRadius + GRAZE && lineClear(ball, { x: px, y: py, z: pz })
					)
				}
				const grazed =
					by(x0, y0, z0, pose.radius) || (breath.out && by(at.x, ground + 0.72, at.z, 0.55))
				if (!grazed || ball.bounced || cleared.has(start.island.name)) continue
				touched = throwOf(ball)
				if (answers(start, ball)) breath.recall(you)
				breath.bop(you)
				continue
			}
			touched = throwOf(ball)
			// Taken for a Challenge, it brings him back to his place instead of sending him flying.
			if (answers(start, ball)) breath.recall(you)
			breath.bop(you)
			// He is a bag of air. It comes off him softly, up and back the way it came.
			ball.x = x0 + (nx * reach) / d
			ball.y = max(ground + T.ballRadius, y0 + (ny * reach) / d)
			ball.z = z0 + (nz * reach) / d
			ball.vx *= -0.3
			ball.vz *= -0.3
			ball.vy = 3.6
			ball.gravity = T.ballGravity
			ball.bounced = true
			ball.turnedAt = sim.t
		}
	}

	function ask(dt, sim, busy) {
		const p = sim.player
		const eye = { x: p.x, y: p.y + T.eye, z: p.z }
		const keen =
			!busy &&
			!start.aside &&
			breath.mode === 'rest' &&
			wants(start) &&
			hypot(p.x - at.x, p.z - at.z) < ASK.from &&
			lineClear(eye, { x: at.x, y: ground + 1.2, z: at.z })
		called = max(0, called - dt)
		if (start.calls) {
			start.calls = false
			called = ASK.calls
			asked = 0
		}
		const on = keen && (p.held !== null || called > 0) && !start.running
		if (on && asked % ASK.voice === 0) breath.cues.push({ kind: 'ask', k: 0 })
		const was = asked
		asked = on ? asked + dt : 0
		if (on && Math.floor(was / ASK.voice) !== Math.floor(asked / ASK.voice) && was)
			breath.cues.push({ kind: 'ask', k: 0 })
		asks += ((on ? 1 : 0) - asks) * (1 - Math.exp(-9 * dt))
		return on || (keen && !!start.running)
	}
	const bounce = () => {
		const round = asked % ASK.every
		return round < 3 * ASK.hop ? abs(sin((PI * round) / ASK.hop)) : 0
	}
	const hopping = () => ASK.high * bounce() * asks
	const askingPose = (pose) => {
		const up = bounce()
		return {
			...pose,
			y: pose.y + hopping(),
			pitch: pose.pitch - 0.22 * asks,
			tall: pose.tall + 0.08 * up * asks,
			face: { open: asks, hole: 0.03 + 0.15 * asks, wide: 0.45 * asks, purse: 0.25 * asks },
		}
	}

	// The ball he took for a Challenge goes with him, out of sight inside him, until the fight opens.
	function keep(sim) {
		const ball = touched && sim.balls.find((b) => still(touched, b))
		if (!ball || ball.gone) return
		const { x, y, z } = root.position
		const k = min(1, 0.35 + full)
		Object.assign(ball, {
			x: ball.x + (x - ball.x) * k,
			y: ball.y + (y - ball.y) * k,
			z: ball.z + (z - ball.z) * k,
			vx: 0,
			vy: 0,
			vz: 0,
			rest: 0,
		})
	}

	function hear(camera) {
		for (const cue of breath.cues.splice(0)) {
			if (!camera) continue
			const dx = mine.x + breath.pose.x - camera.eye.x,
				dz = mine.z + breath.pose.z - camera.eye.z
			const d = hypot(dx, dz)
			const { x, y, z, w } = camera.quaternion
			// The eye's right hand, flat on the floor.
			const across = dx * (1 - 2 * (y * y + z * z)) + dz * 2 * (x * z - w * y)
			speak(cue, { gain: 1 / (1 + (d / 9) ** 2), pan: (0.8 * across) / max(d, 1) })
		}
	}

	function leave() {
		if (!near) return
		near = false
		touched = null
		full = asks = asked = called = 0
		breath.reset()
		figure.draw(0, 0, pufferPose(0), false, 0)
		root.position.copy(at)
		root.rotation.set(0, start.rest, 0)
		root.scale.setScalar(1)
	}

	return {
		breath,
		start,
		asks: () => asks > 0.02 || !!start.running,
		leave,
		step(dt, sim, camera, challenged, accepted) {
			const p = sim.player
			if (hypot(p.x - at.x, p.z - at.z) > EARSHOT) return leave()
			near = true
			mine.x = at.x
			mine.z = at.z
			// The walk has just posed him in his place: a nod, a bow, a turn towards you.
			const { x: nod, y: turned } = root.rotation
			const lift = root.position.y - at.y
			if (dt > 0) {
				regard(sim)
				const wanting = ask(dt, sim, !!challenged)
				if (wanting) you.watching = () => false // he has no breath to hold
				if (start.aside) you.watching = () => false // he is showing you the way
				if (challenged === start) breath.recall(you)
				else breath.dismiss()
				breath.keepLow(!cleared.has(start.island.name))
				feel(min(dt, 1 / 30), sim)
				breath.step(dt, you, yard)
				hear(camera)
				full = accepted && challenged === start ? min(1, full + dt / 0.35) : 0
				if (full) keep(sim)
			}
			// Going to his post he is wherever the walk has just put him.
			const where = start.astray ? { x: root.position.x, y: ground, z: root.position.z } : mine
			const { pose } = breath
			const shown = full
				? { ...pose, face: holdingBall(pose.beat, full) }
				: asks > 0.02
					? askingPose(pose)
					: pose
			drawBreath(figure, shown, where)
			const going = start.running ?? start.returning
			if (going) root.position.y += 0.4 * abs(sin((PI * going.stride) / 1.6))
			// Drawing him squares him up. While he answers you he keeps his eyes on you.
			if ((challenged === start || asks > 0.02 || start.running) && breath.pose.yaw === null)
				root.rotation.y = turned
			if (breath.mode !== 'rest') root.visible = true
			if (!breath.out) {
				root.rotation.x += nod
				root.position.y += lift
			}
		},
	}
}

export function restingPuffers(
	starts,
	architecture,
	lineClear,
	cleared,
	answers = () => false,
	wants = () => false,
) {
	const puffers = starts
		.filter(({ encounter }) => encounter.jars[0]?.preset === 'small')
		.map((start) =>
			restingPuffer(
				start,
				Math.random() * 2 ** 32,
				architecture,
				lineClear,
				cleared,
				answers,
				wants,
			),
		)
	function step(dt, sim, camera, challenged, accepted) {
		for (const puffer of puffers) puffer.step(dt, sim, camera, challenged, accepted)
	}
	step.reset = () => {
		for (const puffer of puffers) puffer.leave()
	}
	step.minds = (start) => puffers.some((one) => one.start === start && one.asks())
	step.puffers = puffers
	return step
}
