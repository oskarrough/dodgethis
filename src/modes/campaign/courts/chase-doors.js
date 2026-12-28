import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { heronFigure } from '../creatures/heron-figure.js'
import { createHeron, heronPose } from '../creatures/heron.js'
import { snapperFigure } from '../creatures/snapper-figure.js'
import { snapperPose } from '../creatures/snapper.js'
import { standaloneLevels } from '../progress.js'
import { addSpan, addTerrace } from './arch-route.js'

// Straight on from the Sluice landing, with a solid bay left at either end for the next pair.
const y = 3.6
const z = 86
const doors = [
	{ x: 49, level: 12 },
	{ x: 44, level: 13 },
]

export function buildChaseTerrace(local, collision) {
	addSpan(local, collision, { from: [49, y, 72.2], to: [49, y, 79], width: 3.88, kerb: 'oxide' })
	addTerrace(local, collision, {
		cx: 46.5,
		cz: 83.5,
		y,
		w: 20,
		d: 9,
		clay: 'sand',
		kerb: 'oxide',
		gaps: { north: [[49, 1.94]] },
	})
	// The beasts stand in the recess. The solid face is at the bars, just beyond the threshold,
	// so a shut door stops you before you can stand in its keeper.
	local.block('umber', 46.5, z + 1.3, 20, 1.4, y - 0.3, y + 5)
	collision.block('umber', 46.5, z + 0.62, 20, 2.76, y - 0.3, y + 5)
	for (const w of [local, collision]) {
		for (const x of [39, 54]) {
			w.block('oxide', x, z, 5, 1.2, y - 0.3, y + 5)
			w.block('biscuit', x, z + 0.5, 5, 2.7, y + 5, y + 5.3, 0.06)
		}
		for (const { x } of doors) {
			w.vault('oxide', x, z, 5, 1.5, y, y + 5.6, 1.8, y + 3)
			w.vault('porcelain', x, z - 0.8, 4.25, 0.35, y, y + 5.1, 1.64, y + 3)
			w.block('celadon', x, z + 0.3, 5, 2.9, y + 5.6, y + 5.95, 0.06)
		}
	}
}

// The bars on the second arch go up when you beat the Snapper. Both beasts stay for a rematch.
export function chaseDoors(scene, signal, memory, cleared) {
	const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.05, 0.32) })
	const iron = new THREE.MeshBasicMaterial({ color: '#362d47' })
	const globe = new THREE.SphereGeometry(0.44, 16, 12)
	const bar = new THREE.CylinderGeometry(0.075, 0.075, 4.7, 8)
	const bars = new THREE.Group()
	for (let i = -2; i <= 2; i++) {
		const rod = new THREE.Mesh(bar, iron)
		rod.layers.set(FORWARD_LAYER)
		rod.position.set(doors[1].x + i * 0.6, y + 2.35, z - 0.76)
		bars.add(rod)
	}
	scene.add(bars)
	signal.addEventListener(
		'abort',
		() => {
			for (const resource of [bar, globe, iron, gold]) resource.dispose()
		},
		{ once: true },
	)
	return doors.map(({ level, x }, i) => {
		const id = `island-level-${level}`
		const outside = { x, y, z: z - 3.5, yaw: 0, pitch: 0 }
		const next = { ...outside, x: doors[1].x, z: z - 5, yaw: Math.PI, pitch: 0.1 }
		const lamp = new THREE.Mesh(globe, iron)
		lamp.layers.set(FORWARD_LAYER)
		lamp.position.set(x, y + 5.35, z - 0.94)
		const guard = i ? heronFigure() : snapperFigure()
		guard.root.position.set(x, y, z - 0.12)
		guard.root.rotation.y = Math.PI
		scene.add(guard.root, lamp)
		signal.addEventListener('abort', () => guard.dispose(), { once: true })
		const bird = i && createHeron(x, z, 0)
		const open = () => !i || cleared.has('island-level-12')
		let time = 0
		return {
			id,
			level,
			way: { x, z, yaw: Math.PI },
			tell() {},
			draw(dt, player) {
				lamp.material = cleared.has(id) ? gold : iron
				if (i) bars.visible = !open()
				guard.root.visible = Math.hypot(player.x - x, player.z - z) < 38
				if (!guard.root.visible) return
				time += dt
				if (bird) {
					bird.stride = time * 3
					guard.root.position.x = x + 0.6 * Math.sin(time)
					guard.root.rotation.y = Math.PI - 0.65 * Math.cos(time)
					guard.draw(heronPose(bird, time), time)
				} else {
					const snap = { stride: time * 5, attackAt: null, downAt: null }
					guard.draw(snapperPose(snap, time), time)
				}
			},
			cross(p) {
				if (
					open() &&
					p.grounded &&
					Math.abs(p.y - y) < 0.45 &&
					Math.abs(p.x - x) < 1.45 &&
					p.z > z - 1.55 &&
					p.z < z + 0.6
				)
					return 'enter'
			},
			round(touch, leave) {
				let passed = false
				const back = () => (passed && !i ? next : outside)
				return {
					level,
					ownSky: true,
					touch,
					encounter: standaloneLevels.get(level),
					tally(outcome, record) {
						passed = outcome === 'won'
						if (!passed) return
						cleared.add(id)
						memory?.remember({ cleared: [...cleared], at: back(), ...record })
					},
					leave() {
						leave(back(), passed)
					},
				}
			},
		}
	})
}
