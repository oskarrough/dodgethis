import { clamp, wrap } from './motion.js'
import T from '../tune.js'

// Your eye on a creature that has your ball and wants to be seen with it (channel-gaban.js, landing-snapper.js).
//
// `seen(player, at, y, clear)` says whether you see it, standing at height `y`. A `viewFollow()` turns your view
// after it while your hand rests on the mouse: `turn(dt, player, by, follows, speed)` gives the radians to add
// to your yaw this frame, where `by` is how far off the middle of your view it is.

const { hypot, sin, cos, abs } = Math
const VIEW = 0.72 // the cosine of how far off the middle of your view you still see it
// How long your hand must have rested on the mouse, radians a second, and how near is near enough.
const TURN = { rest: 0.45, gain: 3, speed: 1.7, enough: 0.12 }

export function seen(player, { x, z }, y, clear) {
	const dx = x - player.x
	const dz = z - player.z
	if (-dx * sin(player.yaw) - dz * cos(player.yaw) < VIEW * hypot(dx, dz)) return false
	const eye = { x: player.x, y: player.y + T.eye, z: player.z }
	return [1, 2].some((h) => clear(eye, { x, y: y + h, z }))
}

export function viewFollow() {
	let lastYaw = null
	let rested = 0 // seconds your hand has been off the mouse
	let turned = false // you have taken the view yourself since it set off
	let following = false
	return {
		get following() {
			return following
		},
		get rests() {
			return rested > TURN.rest
		},
		again() {
			turned = false
		},
		turn(dt, player, by, follows, speed) {
			following = false
			if (!dt) return 0
			if (lastYaw !== null && abs(wrap(player.yaw - lastYaw)) > 1e-4) {
				rested = 0
				turned = true
			} else rested += dt
			lastYaw = player.yaw
			if (!follows || rested < TURN.rest) return 0
			// Take the view yourself and walk, and you are going somewhere.
			if (turned && speed > 0.4) return 0
			following = true
			if (abs(by) < TURN.enough) return 0
			const step = clamp(by * TURN.gain, -TURN.speed, TURN.speed) * dt
			lastYaw += step
			return step
		},
	}
}
