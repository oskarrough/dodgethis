import * as THREE from 'three'
import { playSound } from '../sound-uses.js'
import { plateHalf } from '../devices.js'
import { followerFigure } from './stone-follower-figure.js'

// The statue in the statue room (courts/statue-room.js): a small stone figure that comes after you,
// but only while nothing of it is on your screen. It is still before any of it can show, never steps
// into view, and grinds a little on the paving when it moves. It never leaves its room and never
// comes nearer than `keep`. Its feet press plates like anyone's, and you cannot walk through it.
// Seen or come to rest on its room's plate, it is slow to leave: you have `linger` seconds with your
// back turned to walk through the door it holds.
// When you are far away it shuffles home to its corner, so a door it holds does not stay open.

const S = {
	r: 0.32,
	height: 0.95,
	speed: 1.9, // while unwatched; you walk at 4.55
	homeSpeed: 1.1,
	keep: 1.25, // centre to centre
	margin: (7 * Math.PI) / 180, // the screen's edge grown by this much
	edge: 0.12, // and its outline grown by this much, round walls and corners
	settle: 0.25, // seconds wholly unseen before it moves
	linger: 6, // the same, once it has stopped on the plate; the walk to the door takes under two
	near: 0.6, // you count as in its room this far past the walls
	far: 30, // metres; past this it goes home
	scuff: 0.45, // metres between grinds
}

export function stoneFollower(scene, offset, room, stonework) {
	const floorY = offset.y
	const bounds = {
		x0: room.x0 + offset.x + S.r,
		x1: room.x1 + offset.x - S.r,
		z0: room.z0 + offset.z + S.r,
		z1: room.z1 + offset.z - S.r,
	}
	const home = { x: room.home.x + offset.x, z: room.home.z + offset.z }
	const plate = { x: room.plate.x + offset.x, z: room.plate.z + offset.z }
	const middle = { x: (bounds.x0 + bounds.x1) / 2, z: (bounds.z0 + bounds.z1) / 2 }
	const body = { x: home.x, y: floorY, z: home.z, yaw: 0 }
	// A live box for the walk and the shots, moved in place like a door.
	const solid = {
		x: body.x,
		z: body.z,
		halfX: S.r,
		halfZ: S.r,
		bottom: floorY,
		height: floorY + S.height,
	}
	// The stone that can hide it: everything within reach of its room, fixed once.
	const walls = stonework.filter(
		(o) =>
			o !== solid &&
			Math.abs(o.x - middle.x) < 30 + o.halfX &&
			Math.abs(o.z - middle.z) < 30 + o.halfZ &&
			o.height > floorY - 4 &&
			o.bottom < floorY + 8,
	)

	const figure = followerFigure()
	const { root } = figure
	scene.add(root)

	const eye = new THREE.Vector3()
	const forward = new THREE.Vector3()
	const right = new THREE.Vector3()
	const up = new THREE.Vector3()
	let unseen = S.settle
	let walked = S.scuff
	let watched = false
	let wait = S.settle

	function lineClear(a, b, doors) {
		for (const list of [walls, doors])
			for (const o of list) {
				let t0 = 0,
					t1 = 1
				for (const [p, d, lo, hi] of [
					[a.x, b.x - a.x, o.x - o.halfX, o.x + o.halfX],
					[a.y, b.y - a.y, o.bottom, o.height],
					[a.z, b.z - a.z, o.z - o.halfZ, o.z + o.halfZ],
				]) {
					if (Math.abs(d) < 1e-9) {
						if (p <= lo || p >= hi) t1 = -1
					} else {
						let u = (lo - p) / d,
							v = (hi - p) / d
						if (u > v) [u, v] = [v, u]
						t0 = Math.max(t0, u)
						t1 = Math.min(t1, v)
					}
					if (t0 > t1) break
				}
				if (t1 - t0 > 1e-4) return false
			}
		return true
	}
	// Any of nine points on its outline, grown a little, inside the grown screen with a clear line.
	function visible(x, z, view, doors) {
		const dx = x - eye.x,
			dz = z - eye.z
		const l = Math.hypot(dx, dz) || 1
		const w = S.r + S.edge
		const tx = Math.tan(Math.atan(view.tanX) + S.margin),
			ty = Math.tan(Math.atan(view.tanY) + S.margin)
		for (const h of [0.04, S.height / 2, S.height + S.edge])
			for (const k of [-1, 0, 1]) {
				const p = { x: x - (dz / l) * w * k, y: floorY + h, z: z + (dx / l) * w * k }
				const px = p.x - eye.x,
					py = p.y - eye.y,
					pz = p.z - eye.z
				const depth = px * forward.x + py * forward.y + pz * forward.z
				if (depth <= 0.05) continue
				if (Math.abs(px * right.x + py * right.y + pz * right.z) > depth * tx) continue
				if (Math.abs(px * up.x + py * up.y + pz * up.z) > depth * ty) continue
				if (lineClear(eye, p, doors)) return true
			}
		return false
	}

	const patience = () =>
		Math.abs(body.x - plate.x) <= plateHalf && Math.abs(body.z - plate.z) <= plateHalf
			? S.linger
			: S.settle

	function place(following) {
		// Only a step wholly out of sight can change the set of its head.
		figure.pose(following)
		root.position.set(body.x, body.y, body.z)
		root.rotation.y = body.yaw
		solid.x = body.x
		solid.z = body.z
	}

	function scuff(camera) {
		const dx = body.x - camera.eye.x,
			dz = body.z - camera.eye.z
		const d = Math.hypot(dx, dz, body.y + 0.4 - camera.eye.y)
		if (d > 24) return
		const pan = (0.8 * (dx * right.x + dz * right.z)) / Math.max(d, 1)
		playSound('stone-follower.scuff', {
			rate: 1.55,
			rateJitter: 0.12,
			spatial: { gain: 0.5 / (1 + (d / 5) ** 2), pan },
		})
	}

	function step(dt, player, camera, aspect, doors = []) {
		if (!dt || !camera) return
		eye.copy(camera.eye)
		forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		up.set(0, 1, 0).applyQuaternion(camera.quaternion)
		const tanY = Math.tan((camera.fov * Math.PI) / 360)
		const view = { tanX: tanY * aspect, tanY }

		watched = visible(body.x, body.z, view, doors)
		unseen = watched ? 0 : unseen + dt
		if (watched) {
			walked = S.scuff // it grinds as it sets off again
			wait = patience()
		}
		if (unseen < wait) return

		const level = Math.abs(player.y - floorY) < 1
		const inRoom =
			level &&
			player.x > bounds.x0 - S.r - S.near &&
			player.x < bounds.x1 + S.r + S.near &&
			player.z > bounds.z0 - S.r - S.near &&
			player.z < bounds.z1 + S.r + S.near
		const away = Math.hypot(player.x - middle.x, player.z - middle.z) > S.far
		let goal, pace
		if (inRoom) {
			goal = player
			pace = S.speed
		} else if (away) {
			goal = home
			pace = S.homeSpeed
		} else return
		const dx = goal.x - body.x,
			dz = goal.z - body.z
		const d = Math.hypot(dx, dz)
		const room = inRoom ? d - S.keep : d
		if (room <= 0.01) {
			// At rest behind your back, it starts its wait afresh when you walk away.
			unseen = 0
			wait = patience()
			return
		}
		const move = Math.min(pace * dt, room)
		const x = THREE.MathUtils.clamp(body.x + (dx / d) * move, bounds.x0, bounds.x1)
		const z = THREE.MathUtils.clamp(body.z + (dz / d) * move, bounds.z0, bounds.z1)
		const moved = Math.hypot(x - body.x, z - body.z)
		if (moved < 1e-4) return
		// Never caught mid-stride: a step that would show is a step not taken.
		if (visible(x, z, view, doors)) return
		body.x = x
		body.z = z
		body.yaw = Math.atan2(dx, dz)
		place(inRoom)
		walked += moved
		if (walked >= S.scuff) {
			walked = 0
			scuff(camera)
		}
	}

	function reset() {
		body.x = home.x
		body.z = home.z
		body.yaw = Math.atan2(-1, 1) // across the room, towards the doorway you come in by
		unseen = wait = S.settle
		walked = S.scuff
		place(false)
	}

	reset()
	return {
		solid,
		root,
		step,
		reset,
		// For the plates: feet like anyone's.
		weight: () => ({ x: body.x, y: body.y, z: body.z, r: S.r }),
		get watched() {
			return watched
		},
		dispose() {
			root.removeFromParent()
			figure.dispose()
		},
	}
}
