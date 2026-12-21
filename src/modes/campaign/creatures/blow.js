import * as THREE from 'three'

// What a thrown ball does to whoever it lands on, drawn from the simulation's own record of the blow:
// `push` is the way the ball was going, `square` how squarely it met them (0 a graze, 1 full on).
// Every pose here is a function of the blow's age in world seconds, so a replay retells it exactly.
// None of it moves the body that later throws are tested against.
const { min, max, abs, sin, cos, exp } = Math
const { smoothstep: ease, clamp } = THREE.MathUtils

// A broken pot stands for one breath, split from lip to foot, before the pieces part.
export const BREAK_HOLD = 0.022
const BREAK_TIME = 0.3

// Fired clay cannot give. It tips up on its far edge, drops back past upright, and raps itself still.
const RAPS = [
	{ at: 0, time: 0.26, lean: 1 },
	{ at: 0.26, time: 0.16, lean: -0.4 },
	{ at: 0.42, time: 0.1, lean: 0.17 },
	{ at: 0.52, time: 0.06, lean: -0.07 },
]
function rap(age) {
	for (const { at, time, lean } of RAPS) {
		if (age < at || age >= at + time) continue
		// Quick off the blow, slower over the top, then the full weight coming down.
		const u = ((age - at) / time) ** 0.62
		return 4 * u * (1 - u) * lean
	}
	return 0
}

const tip = new THREE.Quaternion()
const axis = new THREE.Vector3()
const foot = new THREE.Vector3()
const pivot = new THREE.Vector3()

// Rock a pot about the edge of its foot. `rocker` is a group of its own between the pot's place in
// the world, at `x`, `z` and facing `yaw`, and the pot's own acting, so neither disturbs the other.
// `base` is the foot's radius, `calm` fades the rock out under a warning it must not blur.
export function rockPot(rocker, blow, age, { x, z, yaw, base, slender, calm = 1 }) {
	rocker.position.set(0, 0, 0)
	rocker.quaternion.identity()
	if (!blow?.push || age < 0 || age > 0.6 || calm <= 0) return
	const { push, square } = blow
	const flat = Math.hypot(push.x, push.z)
	if (flat < 1e-3) return
	const lean = rap(age) * (0.06 + 0.18 * square) * (slender ? 1.25 : 1) * calm
	// A blow off to one side turns the pot on its foot, then it grinds back round.
	const off = (blow.z - z) * push.x - (blow.x - x) * push.z
	const spin = clamp(off * 0.75, -0.5, 0.5) * ease(age, -0.02, 0.05) * (1 - ease(age, 0.1, 0.55))
	const away = turned(push, yaw)
	axis.set(away.z / flat, 0, -away.x / flat)
	foot.set(away.x / flat, 0, away.z / flat).multiplyScalar(lean < 0 ? -base : base)
	tip.setFromAxisAngle(axis, lean)
	pivot.copy(foot).applyQuaternion(tip)
	rocker.rotation.y = spin * calm
	rocker.quaternion.premultiply(tip)
	rocker.position.copy(foot).sub(pivot)
}

// How far a broken pot has come apart: 0 while it stands split, 1 once the pieces are down.
export const parted = (age) => clamp((age - BREAK_HOLD) / BREAK_TIME, 0, 1)

// The way a ball drove, as felt by a body facing `yaw`.
export function turned(push, yaw) {
	const c = cos(yaw),
		s = sin(yaw)
	return { x: c * push.x - s * push.z, z: s * push.x + c * push.z }
}

// A Snapper is all stalk and sap. The fruit whips over on its legs and springs back past upright,
// losing a little each time. Met head on that is hard to see, so it also squats flat under the
// blow, eyes shut, and stretches up again with its head knocked to one side. None of it shows once
// the jaws draw back to bite.
export function recoil(pose, snapper, t) {
	const { blow } = snapper
	const age = blow && snapper.downAt === null ? t - blow.t : -1
	if (age < 0 || age > 1) return pose
	const free = (1 - ease(pose.coil, 0, 0.35)) * (1 - pose.chomp)
	const sway = (0.65 + 0.35 * blow.square) * free * exp(-age * 4)
	const { x, z } = turned(blow.push, snapper.yaw)
	const late = max(0, age - 0.05)
	// Knocked towards the side the ball did not touch.
	const side = turned({ x: blow.x - snapper.x, z: blow.z - snapper.z }, snapper.yaw).x > 0 ? -1 : 1
	return {
		...pose,
		whip: {
			x,
			z,
			bend: sway * sin(age * 19),
			late: sway * sin(late * 19),
			askew: side * sway * sin(late * 12),
			wince: free * ease(age, -0.01, 0.02) * (1 - ease(age, 0.16, 0.24)),
			daze: free * ease(age, 0.2, 0.26) * (1 - ease(age, 0.5, 0.75)),
		},
	}
}

// The Heron, struck and still standing. The breast is driven back along the ball's path, the neck is
// left behind and cracks after it like a rope, and then she draws herself up to look at you.
// Returns a pose of its own; the one the simulation tests throws against is left alone.
export function affronted(pose, bird, t) {
	const { blow } = bird
	const age = blow && bird.downAt === null ? t - blow.t : -1
	if (age < 0 || age > 1.5) return pose
	const back = turned(blow.push, bird.yaw)
	const force = 0.45 + 0.55 * blow.square
	// Once she coils to strike the warning is hers alone; pinned by the bill, only the body can jolt.
	const free = (1 - ease(pose.coil, 0, 0.35)) * (1 - pose.stuck)
	const loose = max(free, 0.55 * pose.stuck)
	const shove = ease(age, -0.02, 0.05) * (1 - ease(age, 0.13, 0.5)) * force * loose
	const late = max(0, age - 0.035)
	const whip = (late > 0 ? sin(late * 17) * exp(-late * 6.5) : 0) * force * free
	const pride = ease(age, 0.34, 0.58) * (1 - ease(age, 1.0, 1.5)) * free
	const move = (p, x, y, z) => ({ x: p.x + x, y: p.y + y, z: p.z + z })
	const neck = [
		back.x * 0.5 * whip,
		-0.3 * abs(whip) + 0.17 * pride,
		back.z * 0.5 * whip - 0.1 * pride,
	]
	return {
		...pose,
		body: move(pose.body, back.x * 0.36 * shove, -0.17 * shove, back.z * 0.36 * shove),
		head: move(pose.head, ...neck),
		tip: move(pose.tip, neck[0] + 0.2 * back.x * whip, neck[1] - 0.5 * whip + 0.1 * pride, neck[2]),
		affront: { age, shove, whip, pride, back, force, y: blow.y - bird.y },
	}
}

// Three feathers knocked out of her, rocking down on the air. `i` tells them apart.
export function featherAt(i, { age, back, force, y }, out) {
	const life = 1.25 + 0.12 * i
	if (age >= life) return false
	const drift = 1 - exp(-age * 5)
	const side = (i - 1) * 0.62
	const x = back.x * 0.55 + back.z * side,
		z = back.z * 0.55 - back.x * side
	const sway = sin(age * 7 + i * 2.1) * 0.16 * drift
	out.position.set(
		(x * 1.3 * force + back.z * sway) * drift,
		max(0.05, y + 0.55 * drift + 0.12 * i - 1.05 * age * age),
		(z * 1.3 * force - back.x * sway) * drift + 0.2,
	)
	out.rotation.set(0.5 * sin(age * 7 + i), i * 2.1 + age * 2.4, 0.9 * cos(age * 7 + i * 2.1))
	out.scale.setScalar(min(1, age * 40) * (1 - ease(age, life - 0.3, life)))
	return true
}
