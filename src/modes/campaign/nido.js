import { easeOver } from './creatures/motion.js'
import { yourBall } from './creatures/your-throw.js'
import T from './tune.js'

// Nido. The guácharo plays catch as it does out in the World. Here its favourite place
// to wait for the next ball happens to be within a wing's reach of the socket.
const lap = 3.2
const reach = 2.2

export function createNido(sim, devices, emit, win, inWorld) {
	const { player, balls } = sim
	const [seat] = devices.sockets
	const gate = seat && devices.doorNamed(seat.to[0])
	if (!gate) return null
	// In the World, leaning on the open gateway is enough. The trial keeps its
	// finish at the middle of the shutter, where its recordings crossed it.
	const mouth = gate.solid.z + gate.solid.halfZ + T.radius
	const x = seat.x - 0.95
	const y = 2.25
	const z = seat.z + 0.8
	const f = {
		mode: 'watch',
		since: 0,
		laugh: 0,
		ball: null,
		returned: null,
		x,
		y,
		z,
		fromX: x,
		fromY: y,
		fromZ: z,
		biteX: x,
		biteY: y,
		biteZ: z,
	}

	function go(mode, act) {
		Object.assign(f, { mode, since: sim.t, fromX: f.x, fromY: f.y, fromZ: f.z })
		if (act) emit('guacharo', { act, x: f.x, y: f.y, z: f.z })
	}

	function gulp(ball) {
		if (f.mode === 'lap' || f.mode === 'spit' || ball.gone) return false
		const hungry = f.mode === 'watch'
		const d = Math.hypot(ball.x - f.x, ball.y - f.y, ball.z - f.z)
		if (d > (hungry ? reach : 0.8)) return false
		go('lap', 'gulp')
		Object.assign(f, { ball: ball.id, biteX: ball.x, biteY: ball.y, biteZ: ball.z })
		Object.assign(ball, { vx: 0, vy: 0, vz: 0, bounced: true, toss: false, rest: 0 })
		return true
	}

	function spit(ball) {
		// Return along the sightline to the socket, close enough to catch without turning.
		const dx = seat.x - player.x
		const dz = seat.z - player.z
		const short = Math.min(0.45, 1.65 / Math.max(1, Math.hypot(dx, dz)))
		const time = 1
		Object.assign(ball, {
			vx: (player.x + dx * short - ball.x) / time,
			vy: (player.y + T.eye + 0.04 - ball.y) / time + T.ballGravity * time * 0.5,
			vz: (player.z + dz * short - ball.z) / time,
			gravity: T.ballGravity,
			releasedAt: sim.t,
			toss: true,
			bounced: false,
		})
		f.ball = null
		f.returned = ball.id
		go('spit', 'spit')
	}

	function step(dt, input) {
		const age = sim.t - f.since
		const ball = yourBall(balls)
		if (f.mode === 'lap') {
			if (ball?.id !== f.ball) {
				// Called out of its cheeks. Before takeoff it is still within reach.
				f.ball = null
				go(age < 0.45 ? 'watch' : 'puzzled')
				return
			}
			// Down to snatch the ball, then a great banking turn over the door.
			const snap = easeOver(age, 0, 0.13)
			const away = easeOver(age, 0.16, 0.8)
			const a = Math.PI * 2 * easeOver(age, 0.75, lap - 0.75)
			const glide = (start, bite, to) =>
				(start + (bite - start) * snap * 0.65) * (1 - away) + to * away
			f.x = glide(f.fromX, f.biteX, seat.x + 2.25 + 0.92 * Math.sin(a))
			f.y = glide(f.fromY, f.biteY + 0.18, 2.35 + 0.42 * Math.sin(a) + 0.55 * (1 - Math.cos(a)))
			f.z = glide(f.fromZ, f.biteZ, z + 0.62 * Math.cos(a))
			ball.x = f.biteX + (f.x - f.biteX) * snap
			ball.y = f.biteY + (f.y - 0.12 - f.biteY) * snap
			ball.z = f.biteZ + (f.z + 0.15 - f.biteZ) * snap
			if (age >= lap) spit(ball)
			return
		}
		if (f.mode === 'spit') {
			if (player.held === f.returned) {
				f.laugh = 0
				go('glad', 'glad')
			} else if (player.held !== null) go('puzzled')
			else if (!ball || ball.bounced) go('shrug', 'shrug')
			return
		}
		// A foot in the slot holds the shutter down even if you call the ball as you pass.
		if (
			gate.lift &&
			(player.z < gate.solid.z || (inWorld && gate.lift === 1 && player.z <= mouth + 1e-5)) &&
			Math.abs(player.x - gate.solid.x) < gate.solid.halfX
		)
			return win()
		if (seat.on && f.mode !== 'cheer') go('cheer', 'glad')
		if (f.mode === 'cheer') {
			if (!seat.on) go('watch')
			return
		}
		// It laughs twice as long if you run about with the ball. Standing still
		// already gives you plenty of time to line up your throw.
		if (f.mode === 'glad') {
			f.laugh += dt / (sim.moving(input) ? 3 : 1.55)
			if (f.laugh >= 1) go('watch')
		} else if (f.mode !== 'watch' && age > (f.mode === 'shrug' ? 0.85 : 1.55)) go('watch')
		if (f.mode === 'watch') {
			const k = easeOver(sim.t, f.since, 0.55)
			f.x = x + (f.fromX - x) * (1 - k)
			f.y = y + (f.fromY - y) * (1 - k)
			f.z = z + (f.fromZ - z) * (1 - k)
		}
		if (ball && !ball.bounced) gulp(ball)
	}

	return {
		state: f,
		gulp,
		step,
		// Let a still player watch the lap and the lob; give them their thinking time back
		// for the catch and the shot past the bird. A miss rolls home without a long wait.
		hurried: () =>
			f.mode === 'lap' ||
			(f.mode === 'spit' && sim.t - f.since < 0.86) ||
			(f.mode === 'cheer' && sim.t - f.since < 1) ||
			yourBall(balls)?.bounced,
	}
}
