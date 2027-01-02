import * as THREE from 'three'
import { playSound } from '../sound-uses.js'
import { chairBody, SEAT } from './chair-figure.js'
import { wrap } from './motion.js'

// A small rush-seated chair that lives at the far end of the Drowned Stair (courts/chair-terrace.js),
// sitting just in from the kerb with its face to the falls. It is old, a little out of true, and
// nobody has sat on it in years. Its face is the rail under the seat's front edge: two dark knots
// under the lip of the seat. Come close and it turns that face to you, without getting up. Its body
// is in chair-figure.js.
//
// Throw a ball past it and it bolts, all four legs going, under the table by the north wall, and
// stands there on the plate shaking. It comes out again only while it hears feet: every metre you
// walk brings it a little nearer home, and when you stop it stops too, caught with two legs in the
// air. It cannot hear you jump. Go right away and it creeps home by itself in the end.

const C = {
	r: 0.24, // half its footprint, for the collider
	height: 0.58,
	scare: 1.7, // metres: a loose ball passing this close sends it under the table
	scareSpeed: 3, // m/s: a ball lying still is no fright
	bolt: 5.2, // m/s, flat out
	hold: 1, // metres of your footsteps it stays quite still under the table
	creep: 0.7, // metres it creeps for every metre you walk after that
	alone: 25, // metres: with nobody this near it comes home at its own pace
	homing: 0.8, // m/s, when alone
	stride: 0.11, // metres for each half step of a pair of legs
	swing: 0.42, // radians a leg swings fore and aft
	wary: 2.6, // metres: this close it turns to face you
}
const REST = -Math.PI / 2 // facing west, at the falls

export function chairFigure(scene, spots, signal) {
	const { home, hide, rest = REST } = spots
	const { root, body, legs, dispose } = chairBody()
	scene.add(root)

	// The way home from under the table, along which it creeps.
	const path = { x: home.x - hide.x, z: home.z - hide.z }
	const length = Math.hypot(path.x, path.z)
	path.x /= length
	path.z /= length
	const homeward = Math.atan2(path.x, path.z)

	const at = { x: home.x, z: home.z }
	const solid = {
		x: at.x,
		z: at.z,
		halfX: C.r,
		halfZ: C.r,
		bottom: home.y,
		height: home.y + C.height,
	}
	let mode = 'home' // home, bolting, hidden (and creeping out)
	let yaw = rest
	let heard = 0 // metres of footsteps since it got under the table
	let out = 0 // metres it has crept along the way home
	let travelled = 0 // for the gait: a stride for every so far
	let gait = 0 // 0 with its feet together, 1 in full stride
	let t = 0
	let last = null // where the player stood last frame
	const ear = { gain: 0, pan: 0 }
	const eye = new THREE.Vector3()
	const right = new THREE.Vector3()

	function listen(camera) {
		if (!camera) return (ear.gain = 0)
		eye.copy(camera.eye)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const dx = at.x - eye.x,
			dz = at.z - eye.z
		const d = Math.hypot(dx, dz, home.y + 0.3 - eye.y)
		ear.gain = d > 24 ? 0 : 1 / (1 + (d / 4) ** 2)
		ear.pan = (0.8 * (dx * right.x + dz * right.z)) / Math.max(d, 1)
	}
	function sound(what, gain, rate, rateJitter = 0.08) {
		if (!ear.gain) return
		playSound(`chair.${what}`, {
			rate,
			rateJitter,
			spatial: { gain: gain * ear.gain, pan: ear.pan },
		})
	}

	function move(x, z) {
		const stepped = Math.hypot(x - at.x, z - at.z)
		const before = Math.floor(travelled / C.stride)
		travelled += stepped
		at.x = solid.x = x
		at.z = solid.z = z
		if (Math.floor(travelled / C.stride) === before) return
		if (mode === 'bolting') sound(before & 1 ? 'right' : 'left', 0.32, 1.5 + 0.2 * (before & 1))
		else sound('tiptoe', 0.18, 0.75)
	}

	function frightened(balls) {
		for (const b of balls) {
			const speed = Math.hypot(b[5], b[6], b[7])
			if (speed < C.scareSpeed) continue
			const rise = b[2] - home.y
			if (rise < -0.3 || rise > 1.9) continue
			if (Math.hypot(b[1] - at.x, b[3] - at.z) < C.scare) return true
		}
		return false
	}

	function step(dt, player, balls) {
		t += dt
		// Footsteps: what a grounded walker covers, never a jump or a ride through a portal.
		let steps = 0
		if (last && player.grounded) {
			const d = Math.hypot(player.x - last.x, player.z - last.z)
			if (d < 1) steps = d
		}
		last = { x: player.x, z: player.z }
		const alone = Math.hypot(player.x - home.x, player.z - home.z) > C.alone

		const exposed = mode === 'home' || (mode === 'hidden' && out > 0.3)
		if (exposed && frightened(balls)) {
			mode = 'bolting'
			sound('scrape', 0.4, 2.3)
		}

		if (mode === 'bolting') {
			const dx = hide.x - at.x,
				dz = hide.z - at.z
			const d = Math.hypot(dx, dz)
			yaw += wrap(Math.atan2(dx, dz) - yaw) * Math.min(1, dt * 18)
			const go = Math.min(d, C.bolt * dt)
			if (d > 1e-4) move(at.x + (dx / d) * go, at.z + (dz / d) * go)
			if (d - go < 1e-3) {
				mode = 'hidden'
				heard = out = 0
				sound('bump', 0.45, 1.3, 0.04) // its back knocks the table
			}
		} else if (mode === 'hidden') {
			heard += alone ? (C.homing * dt) / C.creep : steps
			const want = Math.min(length, Math.max(0, heard - C.hold) * C.creep)
			// Turn round under the table to face the way out, then inch along it.
			yaw += wrap(homeward - yaw) * Math.min(1, dt * 6)
			if (want > out) {
				out = want
				move(hide.x + path.x * out, hide.z + path.z * out)
			}
			if (out >= length) mode = 'home'
		} else {
			// At home: the falls, unless you are close, and then you.
			const dx = player.x - at.x,
				dz = player.z - at.z
			const near = Math.hypot(dx, dz) < C.wary && Math.abs(player.y - home.y) < 1
			const want = near ? Math.atan2(dx, dz) : rest
			yaw += wrap(want - yaw) * Math.min(1, dt * (near ? 2.5 : 1.2))
		}
	}

	function pose(dt = 0) {
		gait += ((mode === 'home' ? 0 : 1) - gait) * (1 - Math.exp(-dt * (mode === 'home' ? 9 : 30)))
		// The legs swing in diagonal pairs, so a chair stopped mid-stride shows it.
		const phase = (travelled / C.stride) * Math.PI
		const swing = Math.sin(phase) * C.swing * gait
		legs[0].rotation.x = legs[2].rotation.x = swing
		legs[1].rotation.x = legs[3].rotation.x = -swing
		const cowering = mode === 'hidden' && out < 0.05
		const tremble = cowering ? 0.006 : 0
		root.position.set(at.x + Math.sin(t * 83) * tremble, home.y, at.z + Math.cos(t * 71) * tremble)
		root.rotation.y = yaw
		body.position.y = SEAT + Math.abs(Math.sin(phase)) * 0.012 - (cowering ? 0.015 : 0)
		const lean = mode === 'bolting' ? 0.14 : mode === 'hidden' ? 0.06 : 0
		// It rests on its short leg, and rocks a little when it is content.
		const rock = mode === 'home' ? Math.sin(t * 0.9) * 0.018 + Math.sin(t * 2.1) * 0.006 : 0
		body.rotation.set(lean, 0, -0.03 + rock)
	}

	function reset() {
		mode = 'home'
		yaw = rest
		heard = out = gait = 0
		last = null
		at.x = solid.x = home.x
		at.z = solid.z = home.z
		pose()
	}

	signal.addEventListener(
		'abort',
		() => {
			root.removeFromParent()
			dispose()
		},
		{ once: true },
	)

	reset()
	const update = (dt, player, balls = [], camera = null) => {
		if (!dt) return
		listen(camera)
		step(Math.min(dt, 1 / 20), player, balls)
		pose(Math.min(dt, 1 / 20))
	}
	update.solid = solid
	// For the plates: feet like anyone's.
	update.weight = () => ({ x: at.x, y: home.y, z: at.z, r: C.r })
	update.reset = reset
	update.state = () => ({ mode, heard, out })
	return update
}
