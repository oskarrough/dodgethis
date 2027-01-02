import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { jarActs } from '../../../core/creatures/jar-acting.js'
import { jarFigure } from '../../../core/creatures/jar-figure.js'
import { easeOver } from '../creatures/motion.js'
import T from '../tune.js'
import { addSpan, addTerrace } from './arch-route.js'
import { moved } from './land-plan.js'
import { levelRound } from './level-door.js'

// Botijo shows you to your place, and up goes the shutter on Tinaja.
const level = 21
const y = 1.8 // the landing's deck
const door = { x: 84.6, z: 45.75, r: 1.6, spring: y + 2.4 }
const usher = { x: door.x - 1.9, z: door.z - 2.75, r: 0.6 }
const near = 7.5 // metres at which he bows you in
const tall = 3.95 // the shutter, and the arch it fills
export const theatreGap = [door.z, 1.3] // in the landing's east kerb, centre and half width

export function buildAfterYouTheatre(local, collision, lands) {
	addSpan(local, collision, {
		from: [75.8, y, door.z],
		to: [78.4, y, door.z],
		width: 2.4,
		clay: 'slate',
		kerb: 'indigo',
	})
	addTerrace(local, collision, {
		cx: 82.5,
		cz: door.z,
		y,
		w: 8.2,
		d: 8.6,
		clay: 'slate',
		kerb: 'indigo',
		gaps: { west: [[door.z, 1.3]], north: lands ? [[81.5, 1.3]] : [] },
	})
	local.block('indigo', door.x + 1.55, door.z, 0.5, 7, y - 0.3, y + 4.4)
	collision.block('umber', door.x + 1.05, door.z, 1.5, 7, y - 0.3, y + 4.4)
	for (const w of [local, collision]) {
		w.vault('indigo', door.x, door.z, 7, 0.96, y, y + 4.36, door.r + 0.25, door.spring, {
			side: true,
			bevel: 0.08,
		})
		w.vault('porcelain', door.x - 0.5, door.z, 4.3, 0.3, y, y + 4.2, door.r, door.spring, {
			side: true,
			bevel: 0.05,
		})
		w.block('slate', door.x, door.z, 1.3, 7.2, y + 4.36, y + 4.62, 0.07)
		for (const side of [-1, 1])
			w.block('indigo', door.x - 0.55, door.z + side * 2.75, 0.5, 0.7, y, y + 4.36, 0.12)
	}
	for (const side of [-1, 1]) local.dome('slate', door.x, door.z + side * 3, y + 4.62, 0.42)
	// The company takes its jug along on a cart.
	for (const dz of [-0.56, 0.56])
		local.block('umber', door.x, door.z + dz, 0.5, 0.44, y + 4.6, y + 5.04, 0.21)
	local.block('oxide', door.x, door.z, 0.92, 1.84, y + 4.96, y + 5.12, 0.06)
	local.block('sand', door.x, door.z, 1.06, 1.06, y + 5.09, y + 6.09, 0.47)
	local.vault('porcelain', door.x, door.z, 0.93, 0.2, y + 5.6, y + 6.68, 0.34, y + 6.18, {
		side: true,
		bevel: 0.045,
	})
	collision.block('oxide', usher.x, usher.z, usher.r * 2, usher.r * 2, y, y + 2)
}

export function afterYouDoor(scene, signal, memory, cleared, shift) {
	const entrance = moved(door, shift)
	const outside = { x: entrance.x - 4.4, y, z: entrance.z, yaw: Math.PI / 2, pitch: 0 }
	const admiring = { ...outside, x: entrance.x - 6, yaw: -Math.PI / 2, pitch: 0.12 }
	const host = moved(usher, shift)
	const id = `island-level-${level}`
	const owned = []
	const keep = (o) => (owned.push(o), o)
	const size = (id) => T.shooters.find((s) => s.id === id).scale
	const stand = (id, x, z) => {
		const figure = keep(jarFigure(id))
		figure.fracture.visible = false
		figure.root.position.set(x, y, z)
		figure.root.rotation.order = 'YXZ'
		figure.root.rotation.y = -Math.PI / 2
		figure.root.scale.setScalar(size(id))
		scene.add(figure.root)
		return figure
	}
	const botijo = stand('botijo', host.x, host.z)
	const tinaja = stand('tinaja', entrance.x + 0.7, entrance.z)
	const shutter = new THREE.Mesh(
		keep(new THREE.BoxGeometry(0.12, 1, 2 * entrance.r + 0.3).translate(0, -0.5, 0)),
		keep(makeStyleMaterial('seaTeal')),
	)
	shutter.position.set(entrance.x - 0.27, y + tall + 0.1, entrance.z)
	const gold = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.05, 0.32) }))
	const iron = keep(new THREE.MeshBasicMaterial({ color: '#362d47' }))
	const globe = keep(new THREE.SphereGeometry(0.15, 14, 10))
	const lights = [-2.2, -1.1, 0, 1.1, 2.2].map((dz) => {
		const light = new THREE.Mesh(globe, iron)
		light.layers.set(FORWARD_LAYER)
		light.position.set(entrance.x - 0.72, y + 4.49, entrance.z + dz)
		return light
	})
	scene.add(shutter, ...lights)
	signal.addEventListener('abort', () => owned.forEach((o) => o.dispose()), { once: true })
	let t = 0
	let up = 0
	return {
		id,
		level,
		way: { x: entrance.x, y, z: entrance.z, yaw: -Math.PI / 2 },
		tell() {},
		draw(dt, player) {
			for (const light of lights) light.material = cleared.has(id) ? gold : iron
			const away = Math.hypot(player.x - entrance.x, player.z - entrance.z)
			const seen = away < 38
			botijo.root.visible = tinaja.root.visible = seen
			if (!seen) return
			t += dt
			const close = away < near && Math.abs(player.y - y) < 2
			up = Math.max(0, Math.min(1, up + (close ? 1.6 : -1.1) * dt))
			// He bows first, and then it goes up into the head of the arch.
			const bow = easeOver(up, 0, 0.5)
			const lift = easeOver(up, 0.25, 0.75)
			shutter.scale.y = tall * (1 - 0.88 * lift)
			const { root } = botijo
			// To you as you come, then half towards the stage, to say after you.
			const you = Math.atan2(player.x - host.x, player.z - host.z)
			root.rotation.y = close ? you + 0.35 * bow : -Math.PI / 2
			root.rotation.x = 0.34 * bow
			botijo.act(jarActs.botijo({ t, windup: 0 }))
			tinaja.act(jarActs.tinaja({ t, windup: 0 }))
		},
		cross(p) {
			if (
				p.grounded &&
				Math.abs(p.y - y) < 0.45 &&
				Math.abs(p.z - entrance.z) < entrance.r - 0.3 &&
				p.x > entrance.x - 0.9 &&
				p.x < entrance.x + 0.6
			)
				return 'enter'
		},
		round: levelRound(level, {
			cleared,
			memory,
			back: (won) => (won ? admiring : outside),
		}),
	}
}
