import { onBus } from '../../../core/audio.js'
import { playSound } from '../sound-uses.js'
import { clamp, wrap } from './motion.js'
import { restingHeron } from './resting-heron.js'

// Between Level 7 and Level 6 the Heron leaves his causeway and waits on West Glass, where you come up. He looks
// at you, then stalks off down the stair to the Aqueduct, a few steps ahead, and stops at the foot of the last
// stair with the bears in view above him. Fall behind and he waits; turn back and he comes after you. Throw at
// him and he ducks, is pleased with himself, and goes on. He has no collider, so he can never be in your way.
//
// Hook: `const guide = heronGuide(walk, bird, floor, signal)`, then `yaw += guide(dt, sim, on, eased, inkBall,
// lineClear)` each frame. `on` is whether he leads at all, `eased` whether your view may be turned towards him.

const { sin, cos, hypot, atan2, exp, min, max, abs } = Math

const road = [
	[-5.5, 52.7],
	[-5.3, 56.2],
	[-4.5, 58],
	[-3.4, 59.6],
	[-3.4, 69.8],
	[-2.2, 73],
	[4, 74],
	[9.8, 77.2],
]
const BEARS = { x: 24.5, z: 75.5 }
const legs = road.slice(1).map(([x, z], i) => {
	const [fromX, fromZ] = road[i]
	return { x: fromX, z: fromZ, dx: x - fromX, dz: z - fromZ, long: hypot(x - fromX, z - fromZ) }
})
const length = legs.reduce((sum, leg) => sum + leg.long, 0)

const NEAR = 5.5 // metres from his road at which you are following him
const LEAD = 5 // metres he keeps ahead
const SLACK = 1.2 // and this much more before he sets off again
const BACK = 6 // metres you must turn back before he comes after you
const NOTICE = 0.6 // seconds he looks at you before he first goes
const LOST = 30 // metres off, he is simply where he should be when you next see him
const STRIDE = 1.5 // radians of his gait to a metre
// Your view goes with him on West Glass, while your own hand on it rests.
const TURN = { rest: 0.5, speed: 1.1, enough: 0.2, until: 62 }

function along(u) {
	let left = clamp(u, 0, length)
	for (const leg of legs) {
		if (left <= leg.long || leg === legs.at(-1)) {
			const k = min(1, left / leg.long)
			return { x: leg.x + leg.dx * k, z: leg.z + leg.dz * k, heading: atan2(leg.dx, leg.dz) }
		}
		left -= leg.long
	}
}

function nearest({ x, z }) {
	let best = { off: Infinity, u: 0 }
	let before = 0
	for (const { x: ax, z: az, dx, dz, long } of legs) {
		const k = clamp(((x - ax) * dx + (z - az) * dz) / long ** 2)
		const off = hypot(x - ax - dx * k, z - az - dz * k)
		if (off < best.off) best = { off, u: before + k * long }
		before += long
	}
	return best
}

export function heronGuide(scene, bird, floor, signal) {
	const heron = restingHeron(bird, () => root.position.y, signal)
	const { root } = heron.figure
	root.rotation.order = 'YXZ'
	root.visible = false
	scene.add(root)
	signal.addEventListener('abort', () => heron.figure.dispose(), { once: true })

	let u = null // metres along his road, or null while he is on his causeway
	let going = 0 // 1 onward, -1 back, 0 waiting
	let pace = 0
	let stride = bird.stride
	let raised = 1 // how far his head is up again after a duck
	let noticed = 0
	let age = 0
	let lastYaw = null
	let rested = 0
	let turned = false // you have taken the view yourself since he set off

	function call(player) {
		const dx = root.position.x - player.x
		const dz = root.position.z - player.z
		const d = hypot(dx, dz)
		const pan = (dx * cos(player.yaw) - dz * sin(player.yaw)) / max(1, d)
		onBus('world', () =>
			playSound('heron.squawk', { spatial: { pan, gain: 1 / (1 + (d / 12) ** 2) }, gain: 0.4 }),
		)
	}

	function put(at, dt) {
		const y = floor(at.x, root.position.y + 0.6, at.z)
		root.position.x = at.x
		root.position.z = at.z
		if (Number.isFinite(y)) root.position.y += (y - root.position.y) * (1 - exp(-12 * dt))
	}

	// How far to turn your view this frame.
	function ease(dt, player, eased) {
		const mine = lastYaw !== null && abs(wrap(player.yaw - lastYaw)) > 1e-4
		lastYaw = player.yaw
		if (mine) {
			rested = 0
			turned = true
		} else rested += dt
		if (!eased || turned || !noticed || rested < TURN.rest) return 0
		if (player.x < -12 || player.z > TURN.until || player.z < 50.5) return 0
		const off = wrap(atan2(player.x - root.position.x, player.z - root.position.z) - player.yaw)
		if (abs(off) < TURN.enough) return 0
		const by = clamp(off * 1.6, -TURN.speed, TURN.speed) * dt
		lastYaw += by
		return by
	}

	return (dt, sim, on, eased, inkBall, lineClear) => {
		const { player } = sim
		if (!on) {
			u = null
			root.visible = false
			return 0
		}
		const { off, u: yours } = nearest(player)
		const near = off < NEAR && abs(player.y - root.position.y) < 4
		const away = hypot(player.x - root.position.x, player.z - root.position.z)
		if (u === null || away > LOST) {
			const beside = off < NEAR
			u = min(length, yours + (beside ? LEAD : 0))
			const at = along(u)
			root.position.set(at.x, floor(at.x, 3, at.z), at.z)
			root.rotation.y = atan2(player.x - at.x, player.z - at.z)
			going = pace = noticed = 0
			lastYaw = null
			turned = false
			heron.reset()
			heron.walk(stride)
		}
		root.visible = hypot(player.x - root.position.x, player.z - root.position.z) > 1.3
		if (!dt) return 0
		age += dt

		heron.step(dt, sim, inkBall, false, lineClear)
		if (near) {
			if (!noticed) call(player)
			noticed += dt
		} else if (off > 2 * NEAR) {
			noticed = 0
			turned = false
		}
		const goal = min(length, yours + (near ? LEAD : 0))
		const ahead = goal - u
		if (heron.busy) {
			going = pace = raised = 0
		} else {
			if (near && noticed > NOTICE && (ahead > SLACK || (ahead > 0.1 && goal === length))) going = 1
			else if (ahead < -(near ? BACK : 1)) going = -1
			else if (going * ahead < 0.1) going = 0
			// He does not hurry, unless you are about to tread on his heels.
			const wish = going && min(6.5, 2.2 + 1.2 * abs(ahead))
			pace += (wish - pace) * (1 - exp(-7 * dt))
			const step = going * min(pace * dt, abs(ahead))
			u += step
			stride += STRIDE * abs(step)
			raised = min(1, raised + dt / 0.35)
			heron.walk(stride, raised)
		}
		const at = along(u)
		put(at, dt)
		const toYou = atan2(player.x - at.x, player.z - at.z)
		const arrived = u > length - 0.2 && age % 3.6 < 1.9
		const want = heron.busy
			? toYou
			: going
				? at.heading + (going < 0 ? Math.PI : 0)
				: arrived
					? atan2(BEARS.x - at.x, BEARS.z - at.z)
					: toYou
		root.rotation.y += wrap(want - root.rotation.y) * (1 - exp(-6 * dt))
		return ease(dt, player, eased)
	}
}
