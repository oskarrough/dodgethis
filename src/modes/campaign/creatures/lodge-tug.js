import * as THREE from 'three'

import { glowMaterial } from '../../../core/marks.js'
import { FORWARD_LAYER, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { clamp, easeOver } from './motion.js'

// The game in the little ones' room. One of them hops out, gulps your ball and goes back to bed with it. A
// call pulls the ball towards you with him still round it, and where you stand decides which way he goes.
// From in front he only stretches and twangs back, however often you call; from the side he pops out. The
// second pulls his shutter down: from in front he is squashed against it, from across the room he slides
// along the shelf into the empty bed and out. The last shuts the middle bed too, so he must be drawn along
// twice. After three failed calls he looks at the way out. Leave, and your ball comes home.

// Seconds of each thing he does.
const PULL = { eye: 0.9, hop: 0.9, stretch: 1.4, squash: 1.5, slide: 0.8, pop: 0.7 }
const WAIT = 0.8 // seconds you are in the room, ball in hand, before one opens an eye
const PEEK = 3 // failed calls before he looks at the way out
const SHUT = new Set(['hide', 'squash', 'slide']) // when the shutters are down
// How far across you must stand for each metre you stand off the wall.
const SIDE = { open: 0.42, shut: 0.6 }

export function lodgeTug(scene, spots, owned, say) {
	const beds = spots.little
	const wall = spots.spark.wall
	const own = (o) => (owned.push(o), o)
	const teal = own(makeStyleMaterial('seaTeal'))
	// Slats with gaps between, so that you see who sits behind them, and your ball shining in him.
	const SLATS = [0.04, 0.56, 0.68] // heights: none across his face
	const shutters = beds.map(({ y }, i) => {
		const [z0, z1] = spots.openings[i]
		const slat = own(new THREE.BoxGeometry(0.05, 0.065, z1 - z0 - 0.04))
		const root = new THREE.Group()
		const slats = SLATS.map((up) => {
			const mesh = new THREE.Mesh(slat, teal)
			mesh.position.y = up
			root.add(mesh)
			return mesh
		})
		root.position.set(wall - 0.05, y, (z0 + z1) / 2)
		scene.add(root)
		return { root, slats, open: 1 }
	})
	// Your ball, shining through his belly under his face.
	const round = own(new THREE.SphereGeometry(0.1, 16, 12))
	const belly = new THREE.Mesh(round, own(new THREE.MeshBasicMaterial({ color: '#ffc02e' })))
	const halo = new THREE.Mesh(round, own(glowMaterial('#ffb52e', 0.4)))
	halo.scale.setScalar(1.5)
	belly.add(halo)
	for (const m of [belly, halo]) m.layers.set(FORWARD_LAYER)
	glows(halo, '#c97a10')
	belly.position.set(0, 0.17, 0.2)
	const shine = (one) => belly.parent !== one.body && one.body.add(belly)
	const freed = beds.map(() => false)
	let thief = null // who is after your ball: his number, the bed he is in, the beds he shut, what he does
	const squash = new THREE.Vector3(1, 1, 1)
	const at = { x: 0, y: 0, z: 0, turn: Math.PI / 2, look: 0, mood: 'startled', squash }
	const MIDDLE = 1
	let rest = 0 // seconds you have stood in the room with nobody after your ball

	// How far across you stand from the bed he is in: 0 from in front, and signed along the wall.
	const across = (player) => {
		const bed = beds[thief.bed]
		return (player.z - bed.z) / Math.max(1.6, player.x - bed.x)
	}
	// How flat or how long he is, that long after a call he withstood.
	const hold = (t) => clamp(t / 0.1) * (1 - easeOver(t, 0.95, 0.4))
	const play = (act) => {
		Object.assign(thief, { act, t: 0 })
		say(act)
	}
	const carries = () => thief?.ball != null

	// The middle one is first. Then the one you stand before, so that you must cross the room for him. The
	// last has watched all this, and shuts the middle bed as well as his own.
	function next(player) {
		if (!freed[MIDDLE]) return { i: MIDDLE, shut: [] }
		const left = [0, 2].filter((i) => !freed[i])
		if (left.length === 1) return { i: left[0], shut: [left[0], MIDDLE] }
		const i = player.z < beds[MIDDLE].z ? 0 : 2
		return { i, shut: [i] }
	}
	function begin(i, shut) {
		thief = { i, bed: i, shut, ball: null, act: 'eye', t: 0, lean: 0, to: i, fails: 0 }
	}
	function take(sim) {
		const b = sim.balls.find((o) => o.id === sim.player.held)
		if (!b) return
		sim.player.held = null
		Object.assign(b, { owner: 'you', releasedAt: sim.t, bounced: true, rest: 0, gone: false })
		thief.ball = b.id
	}
	function call(player) {
		if (!carries()) return false
		if (thief.act !== 'hide') return true
		const far = across(player)
		const open = thief.shut.length === 0
		// From the middle bed the walls leave less room to stand aside, so less will do.
		if (Math.abs(far) > (thief.bed === MIDDLE ? SIDE.open : SIDE.shut)) {
			const to = thief.bed + Math.sign(far)
			if (open) play('pop')
			else if (beds[to]) {
				thief.to = to
				play('slide')
			}
		}
		if (thief.act === 'hide') {
			thief.fails++
			play(open ? 'stretch' : 'squash')
		}
		return true
	}
	function step(dt, player, woken) {
		const inside = spots.within(player)
		if (!thief && !woken && inside && player.held != null && !freed.every(Boolean)) {
			rest += dt
			if (rest > WAIT) {
				const { i, shut } = next(player)
				begin(i, shut)
			}
		} else rest = 0
		belly.visible = carries()
		const { act, t = 0 } = thief ?? {}
		const flat = act === 'squash' || act === 'stretch' ? hold(t) : 0
		for (const [i, s] of shutters.entries()) {
			const shut = SHUT.has(act) && thief.shut.includes(i)
			s.open += ((shut ? 0 : 1) - s.open) * (1 - Math.exp(-dt * 14))
			s.root.position.y = beds[i].y - spots.tall * s.open
			s.root.visible = s.open < 0.97
			// The slats jump out as he strikes them, and rattle.
			const hit = act === 'squash' && thief.bed === i ? flat : 0
			for (const [n, slat] of s.slats.entries())
				slat.position.x = hit * (0.13 + 0.05 * Math.sin(t * 60 + n * 2))
		}
		if (!thief) return
		thief.t += dt
		thief.left = !inside
		pose(player, flat, dt)
	}
	function pose(player, flat, dt) {
		const { act, t } = thief
		const bed = beds[thief.bed]
		// He strains after you all the while: he leans and looks to whichever side you walk.
		const want = carries() ? clamp(across(player), -1.2, 1.2) : 0
		thief.lean += (want - thief.lean) * (1 - Math.exp(-dt * 9))
		const { lean } = thief
		Object.assign(at, bed, { turn: Math.PI / 2 - 0.5 * lean, look: 0, mood: 'startled' })
		squash.set(1, 1, 1)
		if (act === 'eye') {
			at.x += 0.12 * easeOver(t, 0.2, 0.4)
			if (t > PULL.eye) play('hop')
		} else if (act === 'hop') {
			// Out to your glove, a gulp, and back to bed.
			const k = 1 - Math.abs(1 - clamp(t / PULL.hop) * 2)
			at.x += (player.x - 0.75 - bed.x) * k
			at.z += (player.z - bed.z) * k
			at.y += (player.y + 0.55 - bed.y) * k + 0.25 * Math.sin(Math.PI * k)
			at.mood = carries() ? 'gulping' : 'gaping'
			if (t > PULL.hop / 2) thief.takes = true
			if (t > PULL.hop) play('hide')
		} else if (act === 'pop') {
			// Like a cork, past your feet.
			const k = clamp(t / PULL.pop)
			at.x += (Math.max(wall + 0.7, player.x - 1.1) - bed.x) * k
			at.y += (spots.exit.floor - bed.y) * k + 0.8 * Math.sin(Math.PI * k)
			squash.set(1 - 0.2 * (1 - k), 1 + 0.25 * (1 - k), 1 - 0.2 * (1 - k))
			if (k === 1) thief.done = true
		} else if (act === 'slide') {
			const side = Math.sign(thief.to - thief.bed)
			at.z += 0.14 * lean
			at.z += (beds[thief.to].z - at.z) * easeOver(t, 0, PULL.slide)
			at.turn = Math.PI / 2 - side * 0.9
			if (t > PULL.slide) {
				thief.bed = thief.to
				thief.fails = 0
				play(thief.shut.includes(thief.bed) ? 'hide' : 'pop')
			}
		} else {
			at.z += 0.14 * lean
			const exit = thief.shut.length
				? beds.findIndex((_, n) => freed[n] && !thief.shut.includes(n))
				: -1
			const side = exit < 0 ? Math.sign(lean) : Math.sign(exit - thief.bed)
			if (act === 'stretch') {
				// He hangs on by his handles to the edge of the bed, and twangs back.
				at.x += 0.5 * flat
				at.z += 0.3 * lean * flat
				squash.set(1 - 0.2 * flat, 1 - 0.08 * flat, 1 + 0.6 * flat)
				at.mood = 'strain'
			} else if (act === 'squash') {
				// Flat against the slats, then along them after you, as far as the post.
				at.x += 0.2 * flat
				at.z += 0.2 * clamp(lean, -1, 1) * easeOver(t, 0.3, 0.5) * flat
				squash.set(1 + 0.4 * flat, 1 - 0.12 * flat, 1 - 0.65 * flat)
				at.mood = t > 0.75 ? 'fretting' : 'strain'
				if (t > 0.75) at.turn = Math.PI / 2 - side * 0.9
			} else if (thief.fails >= PEEK && t % 2.4 > 1.1) {
				// After a few of those he cannot help looking at the way out.
				at.turn = Math.PI / 2 - side * 1.1
				at.z += side * 0.1
				at.mood = 'fretting'
			}
			if (act !== 'hide' && t > PULL[act]) play('hide')
		}
	}
	// After each step of the sim: the ball is wherever he is, and home with you if you leave.
	function ball(sim) {
		if (!thief) return
		if (thief.takes && !carries()) {
			take(sim)
			if (!carries()) return (thief = null)
			say('gulp')
		}
		if (!carries()) return thief.left && (thief = null)
		const b = sim.balls.find((o) => o.id === thief.ball && o.owner === 'you' && !o.gone)
		if (!b) return (thief = null)
		const still = { vx: 0, vy: 0, vz: 0, gravity: 0, rest: 0 }
		Object.assign(b, { x: at.x, y: at.y + 0.2, z: at.z, ...still })
		if (!thief.done && !thief.left) return
		if (thief.done) freed[thief.i] = true
		thief = null
		sim.callHome()
	}
	// The glove sinks out of the way while he is being pulled, so that you see where he goes.
	let low = 0
	const lowers = (dt) => {
		const want = carries() && thief.act !== 'hide' ? 0.17 : 0
		return (low += (want - low) * (1 - Math.exp(-dt * 9)))
	}
	return {
		lowers,
		shine,
		reset: () => (thief = null),
		freed: (i) => freed[i],
		call,
		step,
		ball,
		at: (i) => (thief?.i === i ? at : null),
		thief: () => thief,
	}
}
