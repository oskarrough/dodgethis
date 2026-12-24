import * as THREE from 'three'
import { pufferPose } from '../sim.js'
import T from '../tune.js'
import { botijoAct } from './botijo-acting.js'
import { bump, clamp, easeOver as ease } from './motion.js'

// Old friends on the rail. As the ferry brings you home from Water, creatures you have beaten come up along
// the crown of Level 3's gatehouse to see you in. One is up too early, and ducks. One leans out after you
// too far, and has to catch itself. One is late, and comes up in a hurry.
//
// Hook: `const rail = railWelcome(starts, cleared)`, then `rail(age, player)` each frame once the walk has
// posed its creatures, with `age` the seconds into the crossing home or null when there is none. Everything
// is a function of that age, so a pause holds it, and when the voyage ends for any reason they are back in
// their rings. Only the figures are borrowed: where you challenge them does not move.

// Wins whose rings can't be made out from the water, so that nobody sees the empty place.
const LEVELS = [5, 6, 7, 8, 9, 10]
const CROWN = 8.62 // the top of the wall, solid for a metre or more below
const INSIDE = 82.58 // the middle of it, where a creature fits out of sight
const PLACES = { early: -24.1, late: -27, lean: -29.5 } // x, clear of the arch below
const EDGE = { tinaja: 83, botijo: 83.1, puffer: 83.4 } // z: as far forward as each must be to be seen
const HIDDEN = 0.24 // how far a creature squashes itself to fit

const { sin, cos, atan2, abs, max } = Math

// In seconds of the crossing. The view ahead loses them at about 3. Nothing else moves while the one who
// leans is leaning, from 1.98 to 2.6, and the catch is over while a level gaze still holds it.
const LEAN = 1.98
const SLIP = 2.16
const CAUGHT = 2.42
const DUCK = { lean: 4.2, late: 4.32, early: 4.47 }
const DOWN = 0.2

// `up` is 0 inside the wall and 1 on top of it, `hop` metres above that, `out` 0 to 1 from the middle of the
// wall to its edge, `face` how far it has turned to you and `tilt` radians over the edge, towards the water.
const acts = {
	early(t) {
		// Up like a cork, a good look, nobody near enough, and down again. Then as if for the first time.
		const back = ease(t, 1.5, 0.22)
		return {
			up: max(ease(t, 0.62, 0.13) * (1 - ease(t, 1.32, 0.12)), back),
			hop: 0.95 * bump((t - 0.67) / 0.32),
			out: max(ease(t, 0.7, 0.2) * (1 - ease(t, 1.22, 0.12)), ease(t, 1.55, 0.2)),
			face: t < 1.47 ? ease(t, 0.72, 0.15) : ease(t, 1.54, 0.22),
			tilt: 0.24 * ease(t, 1, 0.1) * (1 - ease(t, 1.2, 0.08)),
		}
	},
	late(t) {
		// Straight up past the edge of the wall and back to it.
		return {
			up: ease(t, 1.66, 0.1),
			hop: 0.85 * bump((t - 1.69) / 0.25),
			out: ease(t, 1.68, 0.12) + 0.9 * bump((t - 1.72) / 0.22),
			face: ease(t, 1.74, 0.16),
			tilt: -0.3 * bump((t - 1.76) / 0.18),
		}
	},
	lean(t, alone) {
		const rise = alone ? 0.95 : 1.42
		// Alone it has time to be sure that it is you.
		const glad = alone ? bump((t - 1.46) / 0.24) + 0.6 * bump((t - 1.7) / 0.18) : 0
		return {
			up: ease(t, rise, 0.18),
			hop: 0.3 * bump((t - rise - 0.1) / 0.28) + 0.32 * glad,
			out: ease(t, rise + 0.12, 0.24),
			face: ease(t, rise + 0.14, 0.26),
			tilt: leaning(t),
		}
	},
}

function leaning(t) {
	const back = ease(t, CAUGHT, 0.12)
	const out = 0.22 * ease(t, LEAN, 0.16) + 0.46 * ease(t, SLIP, 0.13)
	const teeter = 0.07 * sin((t - SLIP) * 55) * bump((t - SLIP - 0.08) / 0.22)
	return (out + teeter) * (1 - back) - 0.1 * bump((t - CAUGHT - 0.08) / 0.24)
}
// 1 from the moment its foot goes until it has it back.
const alarm = (t) => ease(t, SLIP, 0.06) * (1 - ease(t, CAUGHT + 0.08, 0.14))

const still = { lift: 0, droop: 0 }
const calm = {
	lean: 0,
	toward: 0,
	spin: 0,
	bow: 0,
	brow: 0,
	bend: 0,
	open: 1,
	wink: 0,
	pupil: 0,
	x: 0,
	y: 0,
}

// What each does with its own body. `null` puts it back as it stood in its ring.
const bodies = {
	tinaja(figure, part, t) {
		if (t === null) return figure.act({ ...calm, hands: [still, still] })
		const fright = part === 'lean' ? alarm(t) : 0
		// Her handles go round like arms.
		const hands = [0, 1].map((i) => ({
			lift: 0.05 * fright,
			droop: -0.45 - fright * (0.75 + 0.6 * sin(t * 44 + i * 2.4)),
		}))
		const below = ease(t, 2.95, 0.3) // you, passing under her
		figure.act({
			...calm,
			open: 2.2 + 0.9 * fright,
			pupil: 1,
			brow: 0.14 + 0.06 * fright,
			bow: 0.12 * below,
			y: -below,
			hands,
		})
	},
	// It is beneath him to be pleased, but once you are close his bail gives him away.
	botijo(figure, part, t) {
		figure.act(botijoAct({ t: t ?? 0, beat: t === null || t < 2.9 ? undefined : { hitAt: 2.9 } }))
	},
	puffer(figure, part, t) {
		if (t === null) return figure.draw(0, 0, pufferPose(0), false, 0)
		// He holds even his fins still for the lean, unless it is his.
		const paddled = part === 'lean' ? t : t < 1.95 ? t : 1.95 + max(0, t - 2.6)
		// The face he makes after a spit: a gape, wide eyes, and then as if nothing had happened.
		const [struck, over] = part === 'lean' ? [SLIP, CAUGHT] : [0, 1.75]
		const age = Math.min(0.1, max(0, t - struck)) + 2.5 * max(0, t - over)
		figure.draw(paddled, age < 0.6 ? -age : 0, pufferPose(0), false, 0)
	},
}

const kindOf = ({ encounter }) =>
	T.shooters.find(({ preset }) => preset === encounter.jars[0].preset).id

// At most three: a creature of each kind before a second of any, and after that the latest wins.
export function railCast(starts, cleared) {
	const won = [...cleared]
		.reverse()
		.map((name) => starts.find(({ island }) => island.name === name))
		.filter((start) => start && LEVELS.includes(start.island.level))
		.map((start) => ({ start, kind: kindOf(start) }))
		.filter(({ kind }) => kind in EDGE) // Gabán has not learnt to climb the wall
	const first = won.filter(({ kind }, i) => won.findIndex((w) => w.kind === kind) === i)
	const friends = [...first, ...won.filter((w) => !first.includes(w))].slice(0, 3)
	const cast = []
	const give = (part, kinds) => {
		const next = kinds.map((k) => friends.find(({ kind }) => kind === k)).find(Boolean)
		if (!next) return
		friends.splice(friends.indexOf(next), 1)
		cast.push({ ...next, part })
	}
	give('lean', ['tinaja', 'puffer', 'botijo'])
	give('early', ['botijo', 'tinaja', 'puffer'])
	give('late', ['puffer', 'tinaja', 'botijo'])
	return cast
}

export function railWelcome(starts, cleared) {
	let cast = null
	const tip = new THREE.Quaternion()
	const turn = new THREE.Quaternion()
	const east = new THREE.Vector3(1, 0, 0)
	const upward = new THREE.Vector3(0, 1, 0)

	function borrow() {
		cast = railCast(starts, cleared).map((friend) => {
			const { figure, at, ground, scale } = friend.start
			figure.root.updateMatrixWorld(true)
			const box = new THREE.Box3().setFromObject(figure.root)
			return {
				...friend,
				yaw: figure.root.rotation.y,
				size: figure.root.scale.clone(),
				middle: at.y - ground, // from its feet to where its figure is held
				tall: box.max.y - ground,
				foot: friend.kind === 'puffer' ? 0.3 : T.profiles[friend.kind][1][0] * scale,
			}
		})
	}

	function giveBack() {
		for (const { start, kind, part, yaw, size } of cast) {
			const { root } = start.figure
			bodies[kind](start.figure, part, null)
			root.position.copy(start.at)
			root.rotation.set(0, yaw, 0)
			root.scale.copy(size)
		}
		cast = null
	}

	return (age, player) => {
		if (age === null) return cast && giveBack()
		if (!cast) borrow()
		for (const friend of cast) {
			const { start, kind, part, size, middle, tall, foot } = friend
			const { root } = start.figure
			const pose = acts[part](age, cast.length === 1)
			const up = pose.up * (1 - ease(age, DUCK[part], DOWN))
			// The walk hides everything while the island editor is open.
			root.visible = root.visible && up > 0.001
			bodies[kind](start.figure, part, age)
			const back = ease(age, DUCK[part] - 0.05, 0.12) // off the edge before it drops
			const x = PLACES[part]
			const z = INSIDE + (EDGE[kind] - INSIDE) * pose.out * (1 - back)
			const facing = pose.face * (1 - back) * atan2(player.x - x, player.z - z)
			// It goes over on the edge of its foot, not about its middle.
			const { tilt } = pose
			const edge = tilt < 0 ? -foot : foot
			const height = middle * (1 - HIDDEN * (1 - clamp(up)))
			root.position.set(
				x,
				CROWN -
					tall * (1 - HIDDEN) * (1 - up) +
					pose.hop +
					abs(foot * sin(tilt)) +
					height * cos(tilt),
				z + edge * (1 - cos(tilt)) + height * sin(tilt),
			)
			root.quaternion
				.copy(tip.setFromAxisAngle(east, tilt))
				.multiply(turn.setFromAxisAngle(upward, facing))
			root.scale.copy(size)
			root.scale.y *= 1 - HIDDEN * (1 - clamp(up))
		}
	}
}
