import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { PALETTE } from '../../../core/style.js'
import { heronFigure } from './heron-figure.js'
import { heronPose } from './heron.js'
import { LOW as LEVEL, NECK } from './heron-paths.js'
import { bump } from './motion.js'
import { billEnd } from './vain-heron-ball.js'
import { aimed, bill, blend, offended, risen } from './vain-heron-poses.js'
import { hailing } from './heron-rally.js'
import { still, throwOf } from './your-throw.js'

// The Heron who rests on Heltborg's causeway, waiting to be challenged. Throw your ball at him and he drops
// flat, lets it go over, and comes up very pleased with himself. If the ball had been in the ink
// (courts/ink-soles.js) it has left one drop on his bill. He finds it, goes cross-eyed, and flicks it off.
//
// Hook: `heron.step(dt, sim, inkBall, yielding, lineClear)` each frame once the walk has posed him, with `dt`
// 0 while paused and `yielding` true while he bows or answers a Challenge, which come first. While he is
// `busy` the walk turns him to face you. He only ever reads the ball: it flies on as if he were not there.

const { sin, cos, hypot, atan2, max } = Math
const { smoothstep: ease, lerp } = THREE.MathUtils

const FAST = 10 // m/s: anything slower is beneath his notice
const LEAD = 0.22 // seconds before it reaches him that he sees it coming
const WIDTH = 0.95 // metres to either side of him that still feel like a near miss
// Metres above his floor. A lower ball goes between his legs, a higher one over his head.
const LOW = 1.15
const HIGH = 3.4

// Seconds after the ball has gone over.
const UP = 0.26
const PLEASED = 0.62
const SPOT = 1.5 // his eye falls on the drop, or without one he settles
const CROSSED = 1.75
const WIND = 2.45
const FLICK = 2.62
const OFF = 2.68 // the drop leaves the bill
const FLICKED = 2.74
const SETTLE = 3
const DONE = 3.6
const DRY_DONE = 2.1
const YIELD = 0.16 // seconds in which he drops all this for a bow or a Challenge

const DROP_AT = 1.1 // metres along the bill
const RIDGE = 0.055 // and from the middle of it there to the middle of the drop
const DROP = 0.06

// `floor` gives the height he stands at.
export function restingHeron(bird, floor, signal) {
	const figure = heronFigure()
	const rest = { ...heronPose(bird, 0), arch: 0, turn: 0, cock: 0, glance: 0 }
	// His feet stay where they were put.
	const pleased = { ...risen, stride: rest.stride, cock: 0.16 }

	function ducked(side) {
		const head = { x: 0.1 * side, y: 0.66, z: 0.95 }
		// The bill goes to one side, or it would look like a strike.
		return {
			...rest,
			coil: 1,
			body: { x: 0, y: 0.48, z: -0.3 },
			head,
			tip: aimed(head, 0.08),
			turn: 1.15 * side,
			cock: 0.2 * side,
		}
	}
	function crossEyed(strain) {
		const head = { x: 0.04, y: 2.35, z: 0.42 - 0.08 * strain }
		// The stare he has with his bill stuck in the paving, long after the shudder has gone out of it.
		return { ...rest, head, tip: aimed(head, 0.62 + 0.1 * strain), stuck: 1, stuckAge: 9 }
	}
	function shaking(turn) {
		const head = { x: 0.04, y: 2.45, z: 0.4 }
		return { ...rest, head, tip: aimed(head, 0.5), turn, cock: -0.4 * turn }
	}

	const geometry = new THREE.SphereGeometry(DROP, 14, 10)
	const material = new THREE.MeshBasicMaterial({
		color: new THREE.Color(PALETTE.ink).multiplyScalar(0.45),
	})
	const drop = new THREE.Mesh(geometry, material)
	drop.layers.set(FORWARD_LAYER)
	drop.rotation.order = 'YXZ'
	drop.visible = false
	figure.root.add(drop)
	signal.addEventListener(
		'abort',
		() => {
			geometry.dispose()
			material.dispose()
		},
		{ once: true },
	)

	let under = rest // his place in the bow, or simply at rest
	let pose = rest
	let pride = 0
	let scene = null
	let leaving = null
	let known = null // the last throw he ducked, which won't trouble him twice
	let inked = false // the drop is on his bill
	let fall = null // and then it isn't

	function show(blink = 0) {
		// The figure blinks at one instant of its own clock.
		figure.draw(pride > 0 ? offended(pose, pride) : pose, 0.7107 * blink)
	}

	function drawDrop(dt) {
		if (inked) {
			const at = billEnd(pose, DROP_AT - bill)
			const { head, tip, turn } = pose
			const pitch = atan2(head.y - tip.y, hypot(tip.x - head.x, tip.z - head.z))
			const yaw = atan2(tip.x - head.x, tip.z - head.z) + turn
			drop.position.set(
				at.x + RIDGE * sin(yaw) * sin(pitch),
				at.y + RIDGE * cos(pitch),
				at.z + RIDGE * cos(yaw) * sin(pitch),
			)
			drop.rotation.set(pitch, yaw, 0)
			drop.scale.set(1, 0.72, 1.25)
		} else if (fall) {
			fall.age += dt
			const { from, side, age } = fall
			const y = from.y + 1.6 * age - 4.5 * age * age
			if (y > 0.02) {
				fall.landed = age
				drop.position.set(from.x + 2.4 * side * age, y, from.z + 0.4 * age)
				drop.scale.set(0.8, 1.15, 0.8)
			} else {
				const dry = 1 - ease(age, fall.landed + 0.5, fall.landed + 1.1)
				drop.position.y = 0.02
				drop.rotation.set(0, 0, 0)
				drop.scale.set(1.7 * dry, 0.12, 1.7 * dry)
				if (!dry) fall = null
			}
		}
		drop.visible = inked || !!fall
	}

	// Seconds until your ball goes through the place where he stands, if it is about to.
	function threat(sim, lineClear) {
		const { x, z } = figure.root.position
		for (const ball of sim.balls) {
			if (ball.owner !== 'you' || ball.gone || still(known, ball)) continue
			const { vx, vy, vz } = ball
			const across = hypot(vx, vz)
			if (across < FAST) continue
			const dx = x - ball.x
			const dz = z - ball.z
			const eta = (dx * vx + dz * vz) / across ** 2
			if (eta <= 0 || eta > LEAD) continue
			const miss = (dx * vz - dz * vx) / across
			const y = ball.y + vy * eta - 0.5 * ball.gravity * eta * eta
			const height = y - floor()
			if (Math.abs(miss) > WIDTH || height < LOW || height > HIGH) continue
			if (!lineClear(ball, { x: ball.x + vx * eta, y, z: ball.z + vz * eta })) continue
			return { ball, eta }
		}
	}

	function act(dt) {
		const { from, vain, eta } = scene
		const before = scene.t
		const t = (scene.t += dt)
		if (scene.wet && before < 0 && t >= 0) {
			inked = true
			fall = null
		}
		pose = from
		pride = vain
		const then = (next, start, stop) => {
			if (t > start) pose = blend(pose, next, ease(t, start, stop))
		}
		const bristle = (to, start, stop) => {
			pride = lerp(pride, to, ease(t, start, stop))
		}
		if (eta) {
			then(ducked(scene.side), -eta, -0.15 * eta)
			bristle(0, -eta, 0)
			then(pleased, UP, PLEASED)
			bristle(0.5, UP, PLEASED)
		}
		// Once he has seen the drop he sees it through. By now he has turned to face you.
		if (t >= SPOT && scene.found === undefined) {
			scene.found = inked
			scene.side = inwards()
		}
		const { side } = scene
		if (scene.found) {
			then(crossEyed(ease(t, CROSSED, WIND)), SPOT, CROSSED)
			bristle(0, SPOT, CROSSED)
			then(shaking(-0.4 * side), WIND, FLICK)
			then(shaking(0.8 * side), FLICK, FLICKED)
			bristle(0.8, FLICK, FLICKED)
			if (inked && t >= OFF) {
				inked = false
				fall = { from: drop.position.clone(), side, age: 0, landed: 0 }
			}
			then(rest, SETTLE, DONE)
			bristle(0, SETTLE, DONE)
		} else {
			then(rest, SPOT, DRY_DONE)
			bristle(0, SPOT, DRY_DONE)
		}
		const over = t >= (scene.found ? DONE : DRY_DONE)
		if (over) {
			scene = null
			pose = rest
			pride = 0
		}
		show(over ? 0 : max(bump((t - 0.95) / 0.3), scene.found ? bump((t - 2) / 0.3) : 0))
	}

	// Whichever of his sides has the wider stretch of causeway, so that nothing goes over the edge.
	const inwards = () => (figure.root.position.x * cos(figure.root.rotation.y) > 0 ? -1 : 1)

	function begin(t, more) {
		scene = { t, side: inwards(), from: pose, vain: pride, ...more }
		leaving = null
	}

	show()
	return {
		figure,
		// Still letting a throw go over, and pleased with himself: a Challenge waits for that.
		get ducking() {
			return !!scene?.eta && scene.t < PLEASED
		},
		get busy() {
			return !!scene
		},
		// He is not solid, so a throw at him is aimed at whatever stands far behind him, and lobbed over his
		// head to reach it. Bring one whose sight line (from `eye`, along `yaw` and `pitch`) crosses him down
		// to where you looked.
		meet(ball, eye, yaw, pitch, lineClear) {
			const { x, z } = figure.root.position
			const dx = x - eye.x
			const dz = z - eye.z
			const ahead = -dx * sin(yaw) - dz * cos(yaw)
			const aside = dx * cos(yaw) - dz * sin(yaw)
			const y = eye.y + ahead * Math.tan(pitch)
			const height = y - floor()
			if (ahead <= 0 || Math.abs(aside) > WIDTH || height < LOW || height > HIGH) return
			if (!lineClear(eye, { x: eye.x - ahead * sin(yaw), y, z: eye.z - ahead * cos(yaw) })) return
			const { vx, vz } = ball
			const time = ((x - ball.x) * vx + (z - ball.z) * vz) / (vx * vx + vz * vz)
			if (!(time > 0)) return
			const to = floor() + Math.min(max(height, LOW + 0.1), HIGH - 0.1)
			ball.vy = (to - ball.y) / time + 0.5 * ball.gravity * time
		},
		bow(depth) {
			// Lower the long bill without tipping the bird off its feet.
			const { head, tip } = rest
			under = {
				...rest,
				head: { ...head, y: head.y - 0.66 * depth, z: head.z + 0.26 * depth },
				tip: { ...tip, y: tip.y - 1.22 * depth, z: tip.z - 0.22 * depth },
			}
			if (scene || leaving) return
			pose = under
			show()
		},
		step(dt, sim, inkBall, yielding, lineClear, answers = () => {}) {
			if (yielding) {
				if (scene) leaving = { from: pose, vain: pride, age: 0 }
				scene = null
			} else if (dt > 0) {
				const coming = threat(sim, lineClear)
				if (coming) {
					known = throwOf(coming.ball)
					answers(coming.ball)
					begin(-coming.eta, { eta: coming.eta, wet: !!inkBall?.wet() })
				} else if (inked && !scene && !leaving) begin(SPOT, {}) // a courtesy kept him from it
			}
			if (leaving) {
				leaving.age += dt
				const k = ease(leaving.age, 0, YIELD)
				pose = blend(leaving.from, under, k)
				pride = leaving.vain * (1 - k)
				if (k === 1) leaving = null
				show()
			} else if (scene && dt > 0) act(dt)
			if (inked || fall) drawDrop(dt)
		},
		// Going to his post he carries his head high and does not hurry. `stride` is in radians of his
		// own gait. Call it after `step`, which he is told to yield to for the whole trip. A drop that
		// was falling from his bill stays where it fell, not under his feet.
		// After a duck `raised` brings his head up again from 0 to 1.
		// `leaning` stretches his neck out before him, 0 to 1, with his head `turned` to one side
		// and his bill `lifted`, in radians.
		walk(stride, raised = 1, leaning = 0, turned = 0, lifted = 0) {
			const gait = heronPose({ ...bird, stride }, 0)
			scene = leaving = fall = null
			drop.visible = inked
			const going = {
				...pleased,
				stride,
				body: {
					...pleased.body,
					x: pleased.body.x + gait.body.x - rest.body.x,
					y: pleased.body.y + gait.body.y - rest.body.y,
				},
			}
			pose = blend({ ...rest, stride }, going, raised)
			if (leaning > 0.001) {
				const head = { x: 0, y: LEVEL, z: NECK }
				pose = blend(
					pose,
					{ ...pose, head, tip: aimed(head, 0.1 - lifted), turn: turned, cock: 0 },
					leaning,
				)
			}
			// Turned before his neck goes out, so that his bill never sweeps across your picture.
			if (turned) pose = { ...pose, turn: turned }
			show()
		},
		// He throws up his wings and calls (heron-rally.js).
		hail(t) {
			figure.draw(hailing(rest, t), 0)
		},
		reset() {
			scene = leaving = known = fall = null
			inked = drop.visible = false
			pose = under = rest
			pride = 0
			show()
		},
	}
}
