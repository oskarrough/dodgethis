import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { heronFigure } from '../creatures/heron-figure.js'
import { createHeron, heronPose } from '../creatures/heron.js'
import { snapperFigure } from '../creatures/snapper-figure.js'
import { snapperPose } from '../creatures/snapper.js'
import { jarFigure } from '../creatures/jar-figure.js'
import { easeOver } from '../creatures/motion.js'
import { addSpan, addTerrace } from './arch-route.js'
import { levelRound } from './level-door.js'

// Straight on from the Sluice landing, four arches with a keeper in each.
const y = 3.6
const z = 86
const doors = [
	{ x: 49, level: 12 },
	{ x: 44, level: 13 },
	{ x: 39, level: 14 },
	{ x: 54, level: 15 },
]
const strike = { every: 3.6, reach: 1.1 } // the Spearfisher at his practice: seconds, metres
const shutter = { slats: 8, tall: 0.6, head: 4.15, near: 9 } // metres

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
		for (const { x } of doors) {
			w.vault('oxide', x, z, 5, 1.5, y, y + 5.6, 1.8, y + 3)
			w.vault('porcelain', x, z - 0.8, 4.25, 0.35, y, y + 5.1, 1.64, y + 3)
			w.block('celadon', x, z + 0.3, 5, 2.9, y + 5.6, y + 5.95, 0.06)
		}
	}
}

// Each keeper paces, strikes or waits in his arch until you come near enough to walk in on him.
function snapperKeeper() {
	const figure = snapperFigure()
	return {
		figure,
		draw(time) {
			figure.draw(snapperPose({ stride: time * 5, attackAt: null, downAt: null }, time), time)
		},
	}
}
function heronKeeper(scene, x) {
	const figure = heronFigure()
	const bird = createHeron(x, z, 0)
	return {
		figure,
		draw(time) {
			bird.stride = time * 3
			figure.root.position.x = x + 0.6 * Math.sin(time)
			figure.root.rotation.y = Math.PI - 0.65 * Math.cos(time)
			figure.draw(heronPose(bird, time), time)
		},
	}
}
// The Spearfisher keeps his feet still and drives his bill into the sill, over and over.
function spearKeeper(scene, x) {
	const figure = heronFigure()
	const bird = createHeron(x, z, 0)
	bird.reach = strike.reach
	return {
		figure,
		draw(time) {
			bird.attackAt = Math.floor(time / strike.every) * strike.every + 0.9
			if (time < bird.attackAt) bird.attackAt = null
			figure.draw(heronPose(bird, time), time)
		},
	}
}
// Behind the shutter stands a Tinaja. It rises as you come up to it, and falls again behind you.
function shutterKeeper(scene, x, signal) {
	const figure = jarFigure('tinaja')
	figure.fracture.visible = false
	figure.root.scale.setScalar(0.765)
	const slat = new THREE.BoxGeometry(3.5, shutter.tall - 0.04, 0.08)
	const paint = makeStyleMaterial('seaTeal')
	const slats = Array.from({ length: shutter.slats }, () => {
		const mesh = new THREE.Mesh(slat, paint)
		mesh.position.set(x, y, z - 0.68)
		scene.add(mesh)
		return mesh
	})
	signal.addEventListener('abort', () => [slat, paint].forEach((o) => o.dispose()), { once: true })
	let up = 0
	return {
		figure,
		back: 0.25, // clear of the slats
		draw(time, dt, player) {
			const near = Math.hypot(player.x - x, player.z - z) < shutter.near
			up = Math.max(0, Math.min(1, up + (near ? 2.2 : -1.4) * dt))
			const k = easeOver(up, 0, 1)
			for (const [i, mesh] of slats.entries())
				mesh.position.y =
					y + 0.3 + THREE.MathUtils.lerp(i * shutter.tall, shutter.head + i * 0.07, k)
		},
	}
}
const keepers = { 12: snapperKeeper, 13: heronKeeper, 14: spearKeeper, 15: shutterKeeper }

// The bars on the second arch go up when you beat the Snapper. The other three stand open from the
// start, and every keeper stays for a rematch.
export function chaseDoors(scene, signal, memory, cleared) {
	const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.05, 0.32) })
	const iron = new THREE.MeshBasicMaterial({ color: '#362d47' })
	const globe = new THREE.SphereGeometry(0.44, 16, 12)
	const bar = new THREE.CylinderGeometry(0.075, 0.075, 4.7, 8)
	const barred = doors.find((d) => d.level === 13)
	const bars = new THREE.Group()
	for (let i = -2; i <= 2; i++) {
		const rod = new THREE.Mesh(bar, iron)
		rod.layers.set(FORWARD_LAYER)
		rod.position.set(barred.x + i * 0.6, y + 2.35, z - 0.76)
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
	return doors.map(({ level, x }) => {
		const id = `island-level-${level}`
		const outside = { x, y, z: z - 3.5, yaw: 0, pitch: 0 }
		const next = { ...outside, x: barred.x, z: z - 5, yaw: Math.PI, pitch: 0.1 }
		const lamp = new THREE.Mesh(globe, iron)
		lamp.layers.set(FORWARD_LAYER)
		lamp.position.set(x, y + 5.35, z - 0.94)
		const keeper = keepers[level](scene, x, signal)
		const { root } = keeper.figure
		root.position.set(x, y, z + (keeper.back ?? -0.12))
		root.rotation.y = Math.PI
		scene.add(root, lamp)
		signal.addEventListener('abort', () => keeper.figure.dispose(), { once: true })
		const gated = level === barred.level
		const open = () => !gated || cleared.has('island-level-12')
		let time = 0
		return {
			id,
			level,
			way: { x, y, z, yaw: Math.PI },
			...(gated && { open }),
			tell() {},
			draw(dt, player) {
				lamp.material = cleared.has(id) ? gold : iron
				if (gated) bars.visible = !open()
				root.visible = Math.hypot(player.x - x, player.z - z) < 38
				if (!root.visible) return
				time += dt
				keeper.draw(time, dt, player)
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
			round: levelRound(level, {
				cleared,
				memory,
				back: (won) => (won && level === 12 ? next : outside),
			}),
		}
	})
}
