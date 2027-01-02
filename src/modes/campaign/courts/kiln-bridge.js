import * as THREE from 'three'
import { sandstone } from '../../../core/sandstone.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { addBridge, addTerrace, makeSegment } from './arch-route.js'
import { mirrorWorld } from './architecture.js'
import { porchTurn } from './doorkeeper-lodge.js'
import { carp, paintWaterDoor, transfer } from './water-gate.js'

// Only the new east branch shuts. You can always walk between the Baths, the
// ferry and Potter's Yard. The three bells stand just off the far end.
export function buildKilnBridge(collision, islands, turn, passed) {
	const { y, z } = turn
	const x = turn.x + 3.2
	const span = makeSegment('kiln-bridge', (local) => {
		addBridge(local, collision, {
			from: [turn.x, y, z],
			to: [porchTurn.x - porchTurn.half, y, z],
			clay: 'porcelain',
			kerb: 'lagoon',
		})
		addTerrace(local, collision, {
			cx: porchTurn.x,
			cz: z,
			y,
			w: 2 * porchTurn.half,
			d: 2 * porchTurn.half,
			clay: 'porcelain',
			kerb: 'lagoon',
			gaps: { west: [[z, 1.65]], south: [[porchTurn.x, 1.65]] },
		})
		const w = mirrorWorld(local, collision)
		w.vault('porcelain', x, z, 5.6, 1, y - 10, y + 4.65, 1.6, y + 2.6, { side: true, rise: 1.3 })
		w.block('lagoon', x, z, 1.22, 5.94, y + 4.6, y + 4.93, 0.06)
		for (const side of [-1, 1]) {
			w.block('celadon', x, z + side * 2.2, 1.28, 1.22, y + 2.48, y + 2.69, 0.04)
			w.dome('lagoon', x, z + side * 2.2, y + 4.92, 0.48)
		}
	})
	span.region = 'water'
	islands.push(span)
	const shutter = { x, z, halfX: 0.25, halfZ: 1.9, masonry: true }
	collision.geometry.stonework.push(shutter)
	function sink(depth) {
		shutter.bottom = y - depth * 2.65
		shutter.height = shutter.bottom + 2.6
	}
	sink(passed ? 1 : 0)
	return { shutter, sink }
}

// The carp painted on the ferry arches swim in the paving. They lead into
// the Yard first, then turn north and round the corner under the painted wave.
export function swimmingCarp(scene, keep, bridge, { yard, puffer, won, leading }) {
	let door
	if (bridge) {
		door = new THREE.Mesh(keep(sandstone(0.5, 2.6, 3.8)), keep(makeStyleMaterial('seaTeal')))
		paintWaterDoor(door, keep)
		scene.add(door)
	}
	const tile = keep(new THREE.PlaneGeometry(0.67, 1.52).rotateX(-Math.PI / 2))
	const paint = keep(
		new THREE.MeshBasicMaterial({
			map: keep(transfer(300, 810, carp)),
			transparent: true,
			depthWrite: false,
		}),
	)
	const { x, z } = porchTurn
	const path = new THREE.CurvePath()
	let from = new THREE.Vector2(-78, 100)
	function to(x, z, bend) {
		const end = new THREE.Vector2(x, z)
		path.add(
			bend
				? new THREE.QuadraticBezierCurve(from, new THREE.Vector2(...bend), end)
				: new THREE.LineCurve(from, end),
		)
		from = end
	}
	to(-78, z + 1.6)
	to(-76.4, z, [-78, z])
	to(x - 1.5, z)
	to(x, z + 1.5, [x, z])
	to(x, 75.1)
	to(x + 1.4, 76.5, [x, 76.5])
	to(-48, 76.5)
	// The resting Puffer is across the floor from this door. Keep the last
	// carp inside beckoning distance even as the one ahead of it disappears.
	if (bridge) to(puffer.x - 1.5, puffer.z + 0.5, [-45, 76.5])
	const length = path.getLength()
	const spacing = 2.1
	const fish = Array.from({ length: Math.ceil((bridge ? length : 14) / spacing) }, () => {
		const mesh = new THREE.Mesh(tile, paint)
		mesh.layers.set(FORWARD_LAYER)
		scene.add(mesh)
		return mesh
	})
	let passed = won(yard)
	let depth = passed ? 1 : 0
	let age = 0
	yard.mark = (won) => {
		if (passed !== won) age = 0
		passed = won
	}
	return (dt) => {
		age += dt
		if (door) {
			if (passed) depth = Math.min(1, depth + dt / 1.3)
			bridge.sink(THREE.MathUtils.smoothstep(depth, 0, 1))
			const { x, z, bottom } = bridge.shutter
			door.position.set(x, bottom + 1.3, z)
			door.visible = depth < 1
		}
		const onward = passed && bridge
		const guide = leading()
		const stride = (age * 2.35) % spacing
		for (const [i, mesh] of fish.entries()) {
			const d = i * spacing + stride
			mesh.visible = guide && d < (onward ? length : 14)
			if (!mesh.visible) continue
			const point = path.getPoint(d / length)
			const ahead = path.getTangent(d / length)
			const wiggle = Math.sin(d * 2.8 + age * 0.6)
			mesh.position.set(point.x, 0.934, passed ? point.y : 85 + d)
			mesh.rotation.y = (passed ? Math.atan2(-ahead.x, -ahead.y) : Math.PI) + wiggle * 0.14
			mesh.translateX(wiggle * 0.15)
		}
	}
}
