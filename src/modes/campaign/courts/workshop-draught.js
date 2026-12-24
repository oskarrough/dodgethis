import { kiln, room, toRoom, toWorld } from './workshop.js'

// The kiln's firebox. A ball that gets in sinks into the ash, the draught wakes the embers under
// it, and out it rolls over the hearth. Nothing stays in there.
const hold = 0.5 // seconds in the ash
const away = 2.6 // m/s on the way out
const longest = 3 // seconds; after that it is a spent ball like any other

export function createDraught(radius) {
	const { mouth, deep, front, hearth } = kiln
	const past = kiln.hearth.front - 0.9 // where it is let go, out on the floor
	const middle = (kiln.x0 + kiln.x1) / 2
	const since = new WeakMap()
	const within = ({ x, y, z }) =>
		Math.abs(x - middle) < mouth.half &&
		y > mouth.low &&
		y < mouth.top &&
		z > front &&
		z < Math.min(front + deep, room.south)
	return {
		fed: 0, // how many balls it has had; the picture watches this (workshop-view.js)
		// As a current of water does (aqueduct-current.js): true while it has hold of the ball.
		step(ball, dt) {
			if (!ball.bounced) return false
			const at = toRoom(ball)
			let t = since.get(ball)
			if (t === undefined) {
				if (!within(at)) return false
				t = 0
				this.fed++
				ball.vx *= 0.08
				ball.vz *= 0.08
				ball.vy = Math.min(0, ball.vy)
			}
			since.set(ball, t + dt)
			if (t > longest || at.z < past || at.y > mouth.top) return false
			const still = t < hold
			const k = 1 - Math.exp(-(still ? 14 : 5) * dt)
			// The room is a quarter turn off the World: out of the fire is the World's +x.
			const out = still ? 0 : away
			const across = still || at.z < front ? 0 : (middle - at.x) * 4
			ball.vx += (out - ball.vx) * k
			ball.vz += (across - ball.vz) * k
			// Just clear of the brick, or the floor would stop it dead.
			const floor = at.z > hearth.front - radius * 0.5 ? hearth.top : 0
			const rest = toWorld({ x: 0, y: floor + radius + 0.005, z: 0 }).y
			if (ball.y <= rest + 0.02 && ball.vy <= 0) {
				ball.y = Math.max(ball.y, rest)
				ball.vy = 0
			}
			return true
		},
	}
}
