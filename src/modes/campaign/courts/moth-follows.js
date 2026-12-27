import { MathUtils, Vector3 } from 'three'

// Hawk moths forage on the wing and learn where a flower will be worth the trip. Take the shade off
// the one who drinks by day (hold still and strike the pin) and she comes after it. When the next
// buds are a single mark off she flies on ahead, knocks at one with her straw and waits there for
// you to bring the shade. Bring it, and the pollen on her straw wakes the whole ring in full sun:
// she flies one lap of the dial with two more moths behind her, and every flower opens as she
// passes. The ring stays open until the sun moves on. If the shadow lies between flowers when you
// stand still, she comes all the same, hungry, and as shy as ever until you strike the pin. She has no clock of her own: she waits as
// long as you like, and forgets it all once you are out of sight.

const LAP = Math.PI * 2
const MARK = LAP / 12
const PAUSE = 1.65 // seconds you stand still before she comes to a ring with no flower open
const ROUND = 3.6 // seconds for her lap
const SIP = 0.7 // seconds at the new flower before she sets off
const FILE = 0.5 // radians from one moth to the next behind her

export function createMothFollows(moths, flowers, centre, slowSun) {
	const [leader] = moths
	const angleOf = (p) => Math.atan2(p.x - centre.x, p.z - centre.z)
	const ring = Math.hypot(flowers[0].foot.x - centre.x, flowers[0].foot.z - centre.z)
	// How far round the dial, the way the shadow goes, from one angle to another: 0 to a lap.
	const ahead = (from, to) => MathUtils.euclideanModulo(from - to, LAP)
	const goal = new Vector3()
	let mode = null // 'follow', 'round', 'landing' or 'feast'
	let bud = null
	let age = 0 // seconds since the shade last left her, or in the round
	let bound = 0
	let sip = 0
	let landings = []
	let still = 0
	let tame = false // once you have moved the sun for her

	function reset() {
		mode = bud = null
		still = 0
	}

	// Whether the shadow covers a flower's foot when it points this way (slow-sun.js, covers).
	function shades(angle, off) {
		const half = slowSun.half * (Math.abs(Math.sin(angle)) + Math.abs(Math.cos(angle)))
		return Math.abs(off) < MARK && ring * Math.abs(Math.sin(off)) < half * 0.97
	}

	// The flower the shadow will next lie on if you keep striking the pin, and how many strikes off.
	// Should your walking have set it so that it steps over them all, the nearest one ahead.
	function nextBud(shade) {
		for (let marks = 0; marks < 12; marks++) {
			const angle = shade - marks * MARK
			let best = null
			for (const flower of flowers) {
				const off = MathUtils.euclideanModulo(angle - angleOf(flower.foot) + Math.PI, LAP) - Math.PI
				if (shades(angle, off) && (!best || Math.abs(off) < best.off))
					best = { flower, marks, off: Math.abs(off) }
			}
			if (best) return best
		}
		const flower = flowers.reduce((a, b) =>
			ahead(shade, angleOf(b.foot)) < ahead(shade, angleOf(a.foot)) ? b : a,
		)
		return { flower, marks: ahead(shade, angleOf(flower.foot)) < MARK * 1.5 ? 1 : 2 }
	}

	// Tread near her and she only rises over your head, for by now she knows you.
	function clear(player) {
		const near = Math.hypot(goal.x - player.x, goal.z - player.z)
		goal.y += 1.9 * (1 - MathUtils.smoothstep(near, 0.3, 0.6))
	}

	function follow(player, dt, dark) {
		if (Math.abs(slowSun.bound - bound) > MARK / 2) {
			bound = slowSun.bound
			age = 0
			tame = true
		}
		age += dt
		const shade = slowSun.angle - (slowSun.bound - slowSun.turned)
		const next = nextBud(shade)
		// Night needs no shade, and she goes back to her own rounds.
		if (dark && next.marks) {
			mode = null
			leader.leave()
			return
		}
		bud = next.flower
		if (!leader.group.visible) {
			leader.appear(goal.copy(bud.tip).setY(centre.y + 7))
			leader.dust()
		}
		if (next.marks > 1) {
			sip = 0
			// Startled for a moment, then after it, to hang over the dark end of the shadow.
			if (age < 0.3) goal.copy(leader.group.position).setY(leader.group.position.y + 0.12)
			else
				goal.set(
					centre.x + Math.sin(shade) * ring * 0.86,
					centre.y + 0.42 + 0.03 * Math.sin(age * 3),
					centre.z + Math.cos(shade) * ring * 0.86,
				)
			clear(player)
			leader.fly(goal, player, dt, 5)
			return
		}
		// Three quick knocks on the shut petals, and a pause to see whether anybody is in.
		const knock = Math.max(0, Math.sin(age * 15)) * (age % 1.7 < 1.05 ? 0.035 : 0)
		goal.lerpVectors(bud.tip, bud.throat, MathUtils.smoothstep(bud.open, 0.3, 1))
		goal.y += (1 - bud.open) * (0.02 + knock)
		const { y } = goal
		clear(player)
		leader.fly(goal, player, dt, 7)
		const drinking =
			next.marks === 0 &&
			bud.open === 1 &&
			goal.y - y < 0.01 &&
			leader.group.position.distanceTo(goal) < 0.03
		sip = drinking ? sip + dt : 0
		if (sip < SIP) return
		mode = 'round'
		age = 0
		bound = slowSun.bound
	}

	const along = () => LAP * MathUtils.smootherstep(age, 0, ROUND)

	function round(player, dt) {
		age += dt
		const start = angleOf(bud.foot)
		for (const [i, moth] of moths.entries()) {
			const angle = start - along() + i * FILE
			const fall = 1 - MathUtils.smoothstep(age, i * 0.3, 0.9 + i * 0.3)
			goal.set(
				centre.x + Math.sin(angle) * ring,
				centre.y + 0.52 + 0.1 * Math.sin(age * 4 + i * 2),
				centre.z + Math.cos(angle) * ring,
			)
			if (i) goal.y += 7 * fall
			clear(player)
			if (i && !moth.group.visible) moth.appear(goal)
			moth.fly(goal, player, dt, 9)
		}
		if (age < ROUND) return
		mode = 'landing'
		// The other two take the open flowers nearest you, where you can watch them.
		const near = ({ throat }) => Math.hypot(throat.x - player.x, throat.z - player.z)
		const free = flowers.filter((f) => f !== bud && near(f) > 0.9).sort((a, b) => near(a) - near(b))
		landings = [bud, free[0], free[2]]
	}

	function landing(player, dt, dark) {
		let down = 0
		for (const [i, moth] of moths.entries()) {
			goal.copy(landings[i].throat)
			moth.fly(goal, player, dt, 5)
			if (moth.group.position.distanceTo(goal) < 0.01) down++
		}
		if (down < moths.length) return
		mode = 'feast'
		for (const [i, moth] of moths.entries()) moth.settle(landings[i], !i && !dark)
	}

	// No flower lies in the shade and none is open, but you stand still beside the ring.
	function hungry(player, dt, quiet) {
		const beside = (f) =>
			Math.abs(player.y - f.foot.y) <= 0.3 &&
			Math.hypot(f.throat.x - player.x, f.throat.z - player.z) < 4
		const waits =
			quiet && !leader.group.visible && !flowers.some((f) => f.open > 0) && flowers.some(beside)
		still = waits ? still + dt : 0
		return still > PAUSE
	}

	return {
		reset,
		// Whether her pollen holds this flower open in the sun.
		wakes(flower) {
			if (mode === 'feast' || mode === 'landing') return true
			return mode === 'round' && ahead(angleOf(bud.foot), angleOf(flower.foot)) <= along()
		},
		get feast() {
			return mode === 'feast'
		},
		// True while she and the others fly for the shadow, not for themselves.
		step(player, dt, dark) {
			if (mode && mode !== 'follow' && Math.abs(slowSun.bound - bound) > MARK / 2) {
				// The sun has moved on: the ring shuts, and she sets off after the shade again.
				for (const moth of moths.slice(1)) moth.leave()
				leader.leave()
				mode = dark ? null : 'follow'
			}
			const quiet = player.grounded && Math.hypot(player.vx, player.vz) < 0.04
			if (!mode && !dark && quiet && leader.flower && leader.flower.open < 1) {
				mode = 'follow'
				bound = slowSun.bound
				age = sip = 0
				tame = true
				leader.leave()
				leader.dust()
			}
			if (!mode && !dark && hungry(player, dt, quiet)) {
				mode = 'follow'
				bound = slowSun.bound
				age = sip = still = 0
				tame = false
			}
			// Until you have struck the pin for her, a step sends her off as it always did.
			if (mode === 'follow' && !tame && !quiet) {
				mode = null
				leader.leave()
			}
			if (mode === 'follow') follow(player, dt, dark)
			else if (mode === 'round') round(player, dt)
			else if (mode === 'landing') landing(player, dt, dark)
			return !!mode && mode !== 'feast'
		},
	}
}
