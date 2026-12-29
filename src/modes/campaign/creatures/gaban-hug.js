import { bump, ease, wrap } from './motion.js'

// `hugs`, on a Gabán: once he is the last one standing he throws nothing more. He clambers out and comes to
// fetch you. Four arms open to take you in while the lowest pair stays over his belly. He goes for the place
// where you stood when they opened, so step aside. The four close on one another in a knot, he needs his
// last two hands to undo it, and nobody is minding the belly. His miss chips loose a stone for an empty hand,
// as a Heron's does.
//
// `heading`, `far`, `fromX` and `fromZ` say where he goes, flat in `jar.coat` like all the rest of him.
export const H = {
	walk: 3.4, // m/s
	stride: 3, // radians per metre
	near: 3.5, // he opens his arms this far from you
	reach: 0.62, // seconds with his arms open before he goes
	lunge: 0.32, // seconds that takes
	past: 0.7, // metres beyond the place where you stood
	wide: 0.98, // half the width of his embrace
	deep: 0.95, // and how far before him it closes
	hold: 1.5, // metres from you when he has you
	knot: 1.8, // seconds until he has his arms back
	turn: 0.4, // of which he takes these to come round to you
	step: 0.62, // a wall this low he clambers over
	over: 1.1, // metres from it at which he begins to climb
}
const HUGS = ['reach', 'lunge', 'knot']
export const hugging = (coat) => HUGS.includes(coat?.mode)
export const shielded = ({ mode }) => mode === 'reach' || mode === 'lunge'

const bearing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
const between = (a, b, k) => a + wrap(b - a) * k

// `room(jar, to)`: the share of the way to `to` he can go. `route(jar, player)`: the next corner on his way.
// `clear(jar)`: nothing taller than a step stands between you. `low`: the walls he clambers over.
export function createHugRules({ player, room, route, clear, low, miss }) {
	const climb = (jar) => {
		let y = 0
		for (const o of low) {
			const away = Math.hypot(
				Math.max(0, Math.abs(jar.x - o.x) - o.halfX),
				Math.max(0, Math.abs(jar.z - o.z) - o.halfZ),
			)
			y = Math.max(y, (o.height + 0.05) * ease((H.over - away) / (H.over - 0.35)))
		}
		jar.y = jar.base + y
	}
	const move = (jar, x, z) => {
		// Along a wall he slides; only one straight before him stops him. False if he got nowhere.
		let moved = false
		for (const to of [
			{ x, z },
			{ x, z: jar.z },
			{ x: jar.x, z },
		]) {
			const k = room(jar, to)
			jar.x += (to.x - jar.x) * k
			jar.z += (to.z - jar.z) * k
			moved = k > 0.01
			if (moved) break
		}
		climb(jar)
		return moved
	}
	return {
		// True once he has you.
		step(jar, t, dt, go) {
			const { coat } = jar
			const age = t - coat.since
			if (coat.mode === 'stalk') {
				const away = Math.hypot(player.x - jar.x, player.z - jar.z)
				const seen = clear(jar)
				if (away < H.near && seen) {
					coat.stride = 0
					coat.heading = bearing(jar, player)
					coat.fromX = jar.x
					coat.fromZ = jar.z
					coat.far = away + H.past
					go(jar, 'reach', t, 'heave')
					return false
				}
				const at = seen ? player : route(jar, player)
				if (!at) return false
				const to = bearing(jar, at)
				const far = Math.min(H.walk * dt, Math.hypot(at.x - jar.x, at.z - jar.z))
				move(jar, jar.x + Math.sin(to) * far, jar.z + Math.cos(to) * far)
				coat.stride = (coat.stride || 0.01) + far * H.stride
			} else if (coat.mode === 'reach') {
				if (age >= H.reach) go(jar, 'lunge', t, 'lob')
			} else if (coat.mode === 'lunge') {
				const far = coat.far * Math.min(1, age / H.lunge)
				const sin = Math.sin(coat.heading)
				const cos = Math.cos(coat.heading)
				const moved = move(jar, coat.fromX + sin * far, coat.fromZ + cos * far)
				const dx = player.x - jar.x
				const dz = player.z - jar.z
				const ahead = dx * sin + dz * cos
				if (
					Math.abs(dx * cos - dz * sin) < H.wide &&
					ahead > -0.2 &&
					ahead < H.deep &&
					player.y < jar.y + jar.mouth
				) {
					// At arm's length, so that you see who has you.
					const back = Math.max(0, H.hold - ahead)
					move(jar, jar.x - sin * back, jar.z - cos * back)
					return true
				}
				if (age >= H.lunge || !moved) {
					go(jar, 'knot', t, 'startle')
					miss()
				}
			}
			return false
		},
		yaw({ x, z, coat }, t) {
			const you = bearing({ x, z }, player)
			if (shielded(coat)) return coat.heading
			return coat.mode === 'knot'
				? between(coat.heading, you, ease((t - coat.since) / H.turn))
				: you
		},
	}
}

// How he looks in it, given the poses and helpers of gaban-figure.js.
export const hugActs = ({ calm, folded, arm, twice, blendArms }) => {
	const minding = twice(arm([0.4, 0.84, 1.36], [1, -0.3, 0.5], [-1, 0.05, 0], [0, 0, -1]))
	const open = [
		twice(arm([1.62, 2.2, 0.75], [0.6, -0.7, -0.4], [0.35, 1, 0.3], [-0.4, 0, 1])),
		twice(arm([1.78, 1.38, 0.95], [0.5, -0.8, -0.4], [0.7, 0.5, 0.5], [-0.5, 0, 1])),
		minding,
	]
	const grab = [
		twice(arm([1.0, 1.75, 1.6], [1, 0.2, 0], [-0.3, 0.3, 1], [-1, 0, 0.2])),
		twice(arm([1.1, 1.2, 1.55], [1, -0.2, 0], [-0.3, 0.1, 1], [-1, 0, 0.2])),
		minding,
	]
	// Left over right over left, under his chin and well clear of the belly.
	const tied = [
		[
			arm([-0.42, 1.78, 1.12], [1, 0.5, 0.6], [-1, 0.3, 0], [0, 0, -1]),
			arm([-0.36, 1.56, 1.3], [1, 0.5, 0.6], [-1, 0.5, 0], [0, 0, -1]),
		],
		[
			arm([-0.2, 1.5, 1.42], [1, 0.2, 0.6], [-0.8, 0.8, 0], [0, 0, -1]),
			arm([-0.26, 1.72, 1.24], [1, 0.2, 0.6], [-1, -0.2, 0], [0, 0, -1]),
		],
		twice(arm([0.62, 1.5, 1.28], [1, -0.4, 0], [-0.7, 0.8, 0], [-0.6, 0, -1])),
	]
	return {
		stalk: (age, { t }) => ({
			...calm,
			squash: 0.01 * Math.sin(t * 2),
			open: 1.35,
			lid: 0.12,
			bend: 0.25,
			arms: folded,
		}),
		reach(age) {
			const back = ease(age / 0.3)
			const dip = ease((age - 0.42) / 0.2)
			return {
				...calm,
				lean: -0.12 * back + 0.2 * dip,
				squash: 0.09 * dip - 0.03 * back,
				open: 2.1,
				pupil: 0.8,
				arms: open,
			}
		},
		lunge: () => ({ ...calm, lean: 0.3, squash: -0.05, open: 2.3, pupil: 0.9, arms: grab }),
		knot(age) {
			const tug = Math.sin(age * 15) * (1 - ease((age - H.knot + 0.3) / 0.2))
			const arms = tied.map((pair, p) =>
				pair.map((one, i) => {
					const [x, y, z] = one.wrist
					return { ...one, wrist: [x + 0.07 * tug * (i ? 1 : -1), y + 0.05 * tug * (p - 1), z] }
				}),
			)
			return {
				...calm,
				lean: -0.1,
				twist: 0.09 * tug,
				squash: 0.09 * bump(age / 0.3),
				nod: 0.2,
				open: 2.2,
				pupil: 0.6,
				y: -0.7,
				arms: blendArms(arms, folded, 0.4 * ease((age - H.knot + 0.15) / 0.15)),
			}
		},
	}
}
export const HUG_TAKES = { stalk: 0.3, reach: 0.22, lunge: 0.12, knot: 0.12 }
