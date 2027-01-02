import * as THREE from 'three'
import { sandstone } from '../../../core/sandstone.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { gabanFigure } from '../creatures/gaban-figure.js'
import T from '../tune.js'
import { mirrorWorld } from './architecture.js'
import { addSpan, addTerrace, makeSegment } from './arch-route.js'
import { moved } from './land-plan.js'
import { levelRound } from './level-door.js'

// Off the landing behind the Sluice, where four Gabáns keep your ball from you, one of them has a porch
// to himself. Six stone arms reach out round it, each with a globe in its hand. Come close and he
// holds out all six of his own.
const level = 22
const y = 3.6 // the landing's deck
const door = { x: 35, z: 57, r: 1.65, spring: y + 2.3 }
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

export function buildGabanDen(local, collision, south) {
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
		gaps: { west: [[door.z, 1.6]], ...(south && { south: [south] }) },
	})
	// He stands in the recess. The stone you meet is just past the threshold, in front of him.
	local.block('umber', door.x + 1.5, door.z, 1, 6.6, y - 0.3, y + 4.6)
	collision.block('umber', door.x + 0.95, door.z, 2.1, 6.6, y - 0.3, y + 4.6)
	for (const w of [local, collision]) {
		w.vault('indigo', door.x, door.z, 6.8, 1.4, y, y + 4.9, door.r + 0.15, door.spring, {
			side: true,
			bevel: 0.12,
		})
		w.vault('porcelain', door.x - 0.75, door.z, 4.2, 0.3, y, y + 4.45, door.r, door.spring, {
			side: true,
			bevel: 0.06,
		})
		w.block('slate', door.x + 0.4, door.z, 3, 7, y + 4.9, y + 5.2, 0.06)
	}
	for (const h of hands) {
		local.block('indigo', door.x - 1, h.z, 1, 0.5, h.y - 0.6, h.y - 0.28, 0.12)
		local.block('porcelain', door.x - 1.3, h.z, 0.62, 0.72, h.y - 0.32, h.y - 0.2, 0.05)
	}
}

// A separate opening just north of the race bridge. No part of the long way
// round to the porch depends on winning a Challenge.
export const westGlassGap = { z: 72.35, half: 1.4 }
export function buildWestGlassWalk(collision, islands, portals, awake) {
	const { z, half } = westGlassGap
	const deck = 0.9
	const x = -13.35
	const span = makeSegment('silver-walk', (local) => {
		const w = mirrorWorld(local, collision)
		w.block('indigo', -12.85, z, 3.25, 2 * half, -11, deck, 0.06)
		w.block('indigo', x - 0.95, z, 0.32, 3.52, deck, deck + 3.5, 0.06)
		w.vault('indigo', x, z, 3.62, 1.2, -11, deck + 3.55, 1.08, deck + 1.86, { side: true })
		w.vault('porcelain', x + 0.62, z, 2.4, 0.16, deck, deck + 3.05, 0.99, deck + 1.86, {
			side: true,
			bevel: 0.04,
		})
		for (const side of [-1, 1]) {
			w.block('indigo', -12, z + side * half, 1.6, 0.32, deck - 0.3, deck + 0.48, 0.06)
			local.block('porcelain', -11.95, z + side * 0.78, 3.4, 0.07, deck, deck + 0.014, 0.003)
			for (const h of [0.83, 1.58, 2.33]) {
				local.block(
					'porcelain',
					x + 0.73,
					z + side * 1.48,
					0.39,
					0.45,
					deck + h - 0.18,
					deck + h,
					0.06,
				)
				local.dome('biscuit', x + 0.75, z + side * 1.48, deck + h, 0.17)
			}
		}
	})
	span.region = 'aqueduct'
	islands.push(span)
	// Look along the diagonal across the north corner of the porch. Its centre
	// and the whole road to the Sluice stay clear, even with the glass awake.
	const shift = islands.find((i) => i.name === 'gaban-den').shift
	const at = moved({ x: door.x - 5.85, y, z: door.z - 2.55 }, shift)
	const near = { x, y: deck, z }
	const lookThrough = 20
	portals.push({
		name: 'silver-walk',
		awake,
		a: { at: near, yaw: Math.PI / 2, lookThrough },
		b: { at, yaw: Math.atan2(5.85, 2.55), lookThrough },
	})
	const rail = { x: -10.75, z, halfX: 0.19, halfZ: half, masonry: true }
	collision.geometry.stonework.push(rail)
	const height = 2.3
	let down = awake() ? 1 : 0
	function lower() {
		rail.height = deck + height * (1 - THREE.MathUtils.smoothstep(down, 0, 1))
		rail.bottom = rail.height - height
	}
	lower()
	return {
		from: { x: -9.65, y: deck, z, yaw: Math.PI / 2, pitch: 0.065 },
		seen: (p) => awake() && Math.hypot(p.x - x, p.z - z) <= lookThrough,
		mount(scene, keep) {
			const wall = new THREE.Mesh(
				keep(sandstone(2 * rail.halfX, height, 2 * half)),
				keep(makeStyleMaterial('enamelDusk')),
			)
			scene.add(wall)
			return (dt) => {
				if (awake()) down = Math.min(1, down + dt / 0.85)
				lower()
				wall.visible = down < 1
				wall.position.set(rail.x, rail.height - height / 2, z)
			}
		},
	}
}

export function gabanDoor(scene, signal, memory, cleared, shift, west, onward) {
	const entrance = moved(door, shift)
	const outside = { x: entrance.x - 4.2, y, z: entrance.z, yaw: Math.PI / 2, pitch: 0 }
	const admiring = { ...outside, x: entrance.x - 6, yaw: -Math.PI / 2, pitch: 0.1 }
	const id = `island-level-${level}`
	const { scale } = T.shooters.find((s) => s.id === 'gaban')
	const him = gabanFigure()
	// His figure squashes itself, so his size goes on a group round it.
	const root = new THREE.Group().add(him.root)
	root.position.set(entrance.x + 0.1, y, entrance.z)
	root.rotation.y = -Math.PI / 2
	root.scale.setScalar(scale)
	const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.05, 0.32) })
	const iron = new THREE.MeshBasicMaterial({ color: '#362d47' })
	const globe = new THREE.SphereGeometry(0.27, 16, 12)
	const globes = hands.map((h) => {
		const mesh = new THREE.Mesh(globe, iron)
		mesh.layers.set(FORWARD_LAYER)
		mesh.position.set(entrance.x - 1.3, h.y + 0.05, h.z + (shift?.z ?? 0))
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
		way: { x: entrance.x, y, z: entrance.z, yaw: -Math.PI / 2 },
		tell() {},
		draw(dt, player) {
			for (const mesh of globes) mesh.material = cleared.has(id) ? gold : iron
			const away = Math.hypot(player.x - entrance.x, player.z - entrance.z)
			root.visible = away < 38 || !!west?.seen(player)
			if (!root.visible) return
			t += dt
			const mode =
				(away < near && Math.abs(player.y - y) < 2) || west?.seen(player) ? 'beg' : 'guard'
			if (mode !== coat.mode) Object.assign(coat, { was: coat.mode, mode, since: t })
			him.draw({ t, coat })
		},
		cross(p) {
			if (
				p.grounded &&
				Math.abs(p.y - y) < 0.45 &&
				Math.abs(p.z - entrance.z) < entrance.r - 0.3 &&
				p.x > entrance.x - 1.4 &&
				p.x < entrance.x + 0.6
			)
				return 'enter'
		},
		round: levelRound(level, {
			cleared,
			memory,
			back: (won) => (won ? (onward?.() ?? admiring) : outside),
		}),
	}
}
