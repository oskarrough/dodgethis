import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { alfilFigure } from '../creatures/alfil-figure.js'
import { alfilPose, createAlfil } from '../creatures/alfil.js'
import { levelRound } from './level-door.js'

// Straight through Heltborg's Great Gate, under the broad celadon arch against the north terracotta
// wall, a porcelain fencer keeps the threshold of The Colonnade.
const level = 26
const y = 0
const door = { x: 0, z: -5.65, r: 1.35 }
const outside = { x: 0, y, z: -1.8, yaw: 0, pitch: 0 }
const homeward = { x: 0, y, z: -1.8, yaw: Math.PI, pitch: 0.04 }
const near = 8 // metres at which the sentinel coils to greet you

export function colonnadeDoor(scene, signal, memory, cleared) {
	const id = `island-level-${level}`
	const owned = []
	const keep = (o) => (owned.push(o), o)

	const porcelain = keep(makeStyleMaterial('cream'))
	const glaze = keep(makeStyleMaterial('seaTeal'))
	const frame = new THREE.Group()
	frame.name = 'colonnade-door'
	// Twin porcelain jambs and lintel flush against Heltborg's north terracotta wall (z = -6.0).
	const cuff = keep(new THREE.BoxGeometry(0.4, 0.13, 0.4))
	const jambGeo = keep(new THREE.BoxGeometry(0.36, 2.58, 0.36))
	for (const side of [-1, 1]) {
		const jamb = new THREE.Mesh(jambGeo, porcelain)
		jamb.position.set(door.x + side * 1.48, y + 1.29, -5.82)
		frame.add(jamb)
		for (const h of [0.26, 0.5, 2.38]) {
			const band = new THREE.Mesh(cuff, glaze)
			band.position.set(jamb.position.x, h, -5.82)
			frame.add(band)
		}
	}
	const lintel = new THREE.Mesh(keep(new THREE.BoxGeometry(3.38, 0.28, 0.42)), porcelain)
	lintel.position.set(door.x, y + 2.68, -5.8)
	frame.add(lintel)
	const trim = new THREE.Mesh(keep(new THREE.BoxGeometry(3.16, 0.08, 0.46)), glaze)
	trim.position.set(door.x, y + 2.53, -5.78)
	frame.add(trim)

	// Warm sunlit recess hinting at the colonnade beyond.
	const recess = new THREE.Mesh(
		keep(new THREE.PlaneGeometry(2.6, 2.54)),
		keep(makeStyleMaterial('sand', { flat: true })),
	)
	recess.position.set(door.x, y + 1.27, -5.94)
	frame.add(recess)

	// Completion lamp centered over the lintel: iron until won, gold once cleared.
	const gold = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.05, 0.32) }))
	const iron = keep(new THREE.MeshBasicMaterial({ color: '#362d47' }))
	const lamp = new THREE.Mesh(keep(new THREE.SphereGeometry(0.22, 16, 12)), iron)
	lamp.layers.set(FORWARD_LAYER)
	lamp.position.set(door.x, y + 2.7, -5.54)
	frame.add(lamp)

	// Resting Alfil sentinel standing en-garde in the doorway facing south (+z) toward the gate.
	const sentinel = keep(alfilFigure())
	const actor = createAlfil({ x: door.x, z: -5.35, yaw: 0 }, 0)
	sentinel.root.position.set(door.x, y, -5.35)
	scene.add(frame, sentinel.root)

	signal.addEventListener(
		'abort',
		() => {
			frame.removeFromParent()
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)

	let t = 0
	return {
		id,
		level,
		way: { x: door.x, y, z: door.z, yaw: 0 },
		tell() {},
		draw(dt, player) {
			lamp.material = cleared.has(id) ? gold : iron
			const away = Math.hypot(player.x - door.x, player.z - door.z)
			const seen = away < 42
			sentinel.root.visible = seen
			if (!seen) return
			t += dt
			const close = away < near && Math.abs(player.y - y) < 2
			const nextMode = close ? 'windup' : 'guard'
			if (nextMode !== actor.mode) {
				actor.mode = nextMode
				actor.since = t
			}
			const aim = Math.atan2(player.x - door.x, player.z - -5.35)
			sentinel.root.rotation.y = Math.max(-0.55, Math.min(0.55, aim))
			sentinel.draw(alfilPose(actor, t))
		},
		cross(p) {
			if (
				p.grounded &&
				Math.abs(p.y - y) < 0.45 &&
				Math.abs(p.x - door.x) < door.r &&
				p.z < -4.55 &&
				p.z > -6.1
			)
				return 'enter'
		},
		round: levelRound(level, {
			cleared,
			memory,
			back: (won) => (won ? homeward : outside),
		}),
	}
}
