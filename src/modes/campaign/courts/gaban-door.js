import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { gabanFigure } from '../creatures/gaban-figure.js'
import T from '../tune.js'
import { addSpan, addTerrace } from './arch-route.js'
import { levelRound } from './level-door.js'

// Off the landing behind the Sluice, where four Gabáns keep your ball from you, one of them has a porch
// to himself. Six stone arms reach out round it, each with a globe in its hand. Come close and he
// holds out all six of his own.
const level = 22
const y = 3.6 // the landing's deck
const door = { x: 35, z: 57, r: 1.65, spring: y + 2.3 }
const outside = { x: door.x - 4.2, y, z: door.z, yaw: Math.PI / 2, pitch: 0 }
const admiring = { ...outside, x: door.x - 6, yaw: -Math.PI / 2, pitch: 0.1 }
const near = 8 // metres at which he asks for your ball
// Bearings round the arch, and how far out each hand is held.
const hands = [-1, 1].flatMap((side) =>
	[
		{ out: 2.75, up: 1.15 },
		{ out: 2.95, up: 2.55 },
		{ out: 2.5, up: 3.95 },
	].map(({ out, up }) => ({ z: door.z + side * out, y: y + up })),
)
export const gabanGap = [door.z, 1.6] // in the landing's east kerb, centre and half width

export function buildGabanDen(local, collision) {
	addSpan(local, collision, {
		from: [25.2, y, door.z],
		to: [28, y, door.z],
		width: 3,
		kerb: 'biscuit',
	})
	addTerrace(local, collision, {
		cx: 32.5,
		cz: door.z,
		y,
		w: 9,
		d: 8,
		clay: 'sand',
		kerb: 'biscuit',
		gaps: { west: [[door.z, 1.6]] },
	})
	// He stands in the recess. The stone you meet is just past the threshold, in front of him.
	local.block('umber', door.x + 1.5, door.z, 1, 6.6, y - 0.3, y + 4.6)
	collision.block('umber', door.x + 0.95, door.z, 2.1, 6.6, y - 0.3, y + 4.6)
	for (const w of [local, collision]) {
		w.vault('oxide', door.x, door.z, 6.8, 1.4, y, y + 4.9, door.r + 0.15, door.spring, {
			side: true,
			bevel: 0.12,
		})
		w.vault('porcelain', door.x - 0.75, door.z, 4.2, 0.3, y, y + 4.45, door.r, door.spring, {
			side: true,
			bevel: 0.06,
		})
		w.block('celadon', door.x + 0.4, door.z, 3, 7, y + 4.9, y + 5.2, 0.06)
	}
	for (const h of hands) {
		local.block('biscuit', door.x - 1, h.z, 1, 0.5, h.y - 0.6, h.y - 0.28, 0.12)
		local.block('porcelain', door.x - 1.3, h.z, 0.62, 0.72, h.y - 0.32, h.y - 0.2, 0.05)
	}
}

export function gabanDoor(scene, signal, memory, cleared) {
	const id = `island-level-${level}`
	const { scale } = T.shooters.find((s) => s.id === 'gaban')
	const him = gabanFigure()
	// His figure squashes itself, so his size goes on a group round it.
	const root = new THREE.Group().add(him.root)
	root.position.set(door.x + 0.1, y, door.z)
	root.rotation.y = -Math.PI / 2
	root.scale.setScalar(scale)
	const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.05, 0.32) })
	const iron = new THREE.MeshBasicMaterial({ color: '#362d47' })
	const globe = new THREE.SphereGeometry(0.27, 16, 12)
	const globes = hands.map((h) => {
		const mesh = new THREE.Mesh(globe, iron)
		mesh.layers.set(FORWARD_LAYER)
		mesh.position.set(door.x - 1.3, h.y + 0.05, h.z)
		return mesh
	})
	scene.add(root, ...globes)
	signal.addEventListener(
		'abort',
		() => {
			him.dispose()
			for (const o of [gold, iron, globe]) o.dispose()
		},
		{ once: true },
	)
	const coat = { mode: 'guard', was: 'guard', since: -9 }
	let t = 0
	return {
		id,
		level,
		way: { x: door.x, y, z: door.z, yaw: -Math.PI / 2 },
		tell() {},
		draw(dt, player) {
			for (const mesh of globes) mesh.material = cleared.has(id) ? gold : iron
			const away = Math.hypot(player.x - door.x, player.z - door.z)
			root.visible = away < 38
			if (!root.visible) return
			t += dt
			const mode = away < near && Math.abs(player.y - y) < 2 ? 'beg' : 'guard'
			if (mode !== coat.mode) Object.assign(coat, { was: coat.mode, mode, since: t })
			him.draw({ t, coat })
		},
		cross(p) {
			if (
				p.grounded &&
				Math.abs(p.y - y) < 0.45 &&
				Math.abs(p.z - door.z) < door.r - 0.3 &&
				p.x > door.x - 1.4 &&
				p.x < door.x + 0.6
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
