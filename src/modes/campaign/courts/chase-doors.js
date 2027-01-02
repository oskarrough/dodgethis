import * as THREE from 'three'
import T from '../tune.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { guacharoFigure } from '../creatures/guacharo-figure.js'
import { heronFigure } from '../creatures/heron-figure.js'
import { createHeron, heronPose } from '../creatures/heron.js'
import { snapperFigure } from '../creatures/snapper-figure.js'
import { snapperPose } from '../creatures/snapper.js'
import { jarFigure } from '../../../core/creatures/jar-figure.js'
import { easeOver } from '../creatures/motion.js'
import { createDeviceView } from '../devices-view.js'
import { plateHalf } from '../devices.js'
import { addSpan, addTerrace } from './arch-route.js'
import { levelRound } from './level-door.js'

// Straight on from the Sluice landing, six arches with a keeper in each.
const y = 3.6
const z = 86
export const chaseArches = [
	{ x: 49, level: 12 },
	{ x: 44, level: 13 },
	{ x: 39, level: 14 },
	{ x: 54, level: 15 },
	{ x: 59, level: 23 },
	{ x: 34, level: 24 },
]
const centre = 46.5
const width = 5 * chaseArches.length
const strike = { every: 3.6, reach: 1.1 } // the Spearfisher at his practice: seconds, metres
const shutter = { slats: 8, tall: 0.6, head: 4.15, near: 9 } // metres

export function buildChaseTerrace(local, collision, bridge = 0) {
	addSpan(local, collision, {
		from: [49, y, 72.2 + bridge],
		to: [49, y, 79],
		width: 3.88,
		kerb: 'oxide',
	})
	addTerrace(local, collision, {
		cx: centre,
		cz: 83.5,
		y,
		w: width,
		d: 9,
		clay: 'sand',
		kerb: 'oxide',
		gaps: {
			north: [
				[49, 1.94],
				[59.25, 2.25],
			],
			east: [[82.125, 3.125]],
		},
	})
	// The beasts stand in the recess. The solid face is at the bars, just beyond the threshold,
	// so a shut door stops you before you can stand in its keeper.
	local.block('umber', centre, z + 1.3, width, 1.4, y - 0.3, y + 5)
	collision.block('umber', centre, z + 0.62, width, 2.76, y - 0.3, y + 5)
	// Three blind arches on the return, high above the walking line.
	local.block('celadon', 60.7, 82.55, 0.46, 4.95, y + 2.45, y + 2.65, 0.06)
	for (const bay of [80.95, 82.55, 84.15])
		local.vault('biscuit', 60.7, bay, 1.6, 0.38, y + 2.6, y + 5.6, 0.55, y + 4.55, { side: true })
	for (const w of [local, collision]) {
		// Altamesa's gallery is just a leap away. Return the tollhouse round the
		// exposed corner, above a jump from its rim, leaving the old kerb clear.
		w.block('oxide', 59.25, 79.5, 4.5, 1, y, y + 6.3)
		w.block('oxide', 61.08, 82.625, 0.76, 5.25, y, y + 6.3)
		w.block('sand', 59.25, 79.5, 4.5, 1.1, y + 6.3, y + 6.55, 0.06)
		w.block('sand', 61.08, 82.65, 0.86, 5.2, y + 6.3, y + 6.55, 0.06)
		for (const { x, level } of chaseArches) {
			w.vault('oxide', x, z, 5, 1.5, y, y + 5.6, 1.8, y + 3)
			w.vault(
				level === 24 ? 'umber' : level === 13 ? 'sienna' : 'sand',
				x,
				z - 0.8,
				4.25,
				0.35,
				y,
				y + 5.1,
				1.64,
				y + 3,
			)
			w.block(level === 13 ? 'biscuit' : 'celadon', x, z + 0.3, 5, 2.9, y + 5.6, y + 5.95, 0.06)
		}
	}
	// All six rooms were cut from the same shelf. The slats of the shutter,
	// the tollman's accounts and the bands on the lamp posts carry through.
	for (const { x, level } of chaseArches) {
		if (level === 13) continue
		for (const sign of [-1, 1]) {
			const post = x + sign * 1.9
			const bands =
				level === 24 ? [0.44, 0.69, 0.84, 2.62] : level === 15 ? [0.65, 2.52, 2.71] : [0.55, 1.94]
			for (const h of bands)
				local.block(
					level === 24 ? 'sand' : 'umber',
					post,
					z - 0.99,
					0.43,
					0.09,
					y + h,
					y + h + 0.09,
					0.03,
				)
		}
		if (level === 23)
			for (const dx of [-0.7, -0.42, -0.14, 0.14, 0.42, 0.7])
				local.block('sand', x + dx, z - 0.82, 0.13, 0.23, y + 5.23, y + 5.53, 0.036)
		if (level === 14) {
			local.block('sand', x + 0.2, z - 0.8, 3.2, 0.23, y + 5.32, y + 5.4, 0.025)
			for (let i = 0; i < 4; i++)
				local.block(
					'sand',
					x - 1.42 - 0.14 * i,
					z - 0.8,
					0.15,
					0.23,
					y + 5.17 + 0.04 * i,
					y + 5.55 - 0.04 * i,
					0.025,
				)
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
	figure.root.scale.setScalar(T.shooters.find((s) => s.id === 'tinaja').scale)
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

// Two steps across the threshold and a look up the road before he goes back.
function tollKeeper(scene, x, signal) {
	const figure = snapperFigure()
	const owned = []
	const plate = createDeviceView(scene, (o) => (owned.push(o), o))
	const mark = 0.62
	plate.set([{ device: 'plate', x: x + mark, y, z: z - 0.12 }])
	signal.addEventListener('abort', () => owned.forEach((o) => o.dispose()), { once: true })
	return {
		figure,
		draw(time) {
			const u = time % 4
			const across = easeOver(u, 0, 1.2) - easeOver(u, 2, 1.2)
			const stride = (u < 2 ? across : 2 - across) * 2 * Math.PI
			const offset = 1.36 * across - 0.68
			const down = Math.abs(offset - mark) <= plateHalf
			plate.draw({ plates: [down] })
			figure.root.position.set(x + offset, y + (down ? 0.02 : 0), z - 0.12)
			figure.root.rotation.y = Math.PI + (u < 2 ? -1 : 1) * Math.sin(Math.PI * across)
			figure.draw(snapperPose({ stride, attackAt: null, downAt: null }, time), time)
		},
	}
}
// Even in daylight the guácharo keeps one lamp alight beneath its chin.
function lanternKeeper(scene, x, signal, globe, gold) {
	const figure = guacharoFigure()
	const ball = new THREE.Mesh(globe, gold)
	ball.layers.set(FORWARD_LAYER)
	ball.scale.setScalar(0.47)
	ball.position.set(0, -0.46, 0.69)
	figure.root.add(ball)
	return {
		figure,
		draw(t, dt, player) {
			const beat = (1 - Math.cos(t * 8)) / 2
			figure.root.position.y = y + 1.8 + beat * 0.15
			figure.draw({ t, beat, gaze: [Math.tanh(x - player.x), -0.3], gape: 0.6 })
		},
	}
}
const keepers = {
	12: snapperKeeper,
	13: heronKeeper,
	14: spearKeeper,
	15: shutterKeeper,
	23: tollKeeper,
	24: lanternKeeper,
}

// The bars on the second arch go up when you beat the Snapper. The other five stand open from the
// start, and every keeper stays for a rematch.
export function chaseDoors(scene, signal, memory, cleared, dx = 0) {
	const mouths = chaseArches.map((d) => ({ ...d, x: d.x + dx }))
	const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.05, 0.32) })
	const iron = new THREE.MeshBasicMaterial({ color: '#362d47' })
	const globe = new THREE.SphereGeometry(0.44, 16, 12)
	const bar = new THREE.CylinderGeometry(0.075, 0.075, 4.7, 8)
	const barred = mouths.find((d) => d.level === 13)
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
	return mouths.map(({ level, x }) => {
		const id = `island-level-${level}`
		const outside = { x, y, z: z - 3.5, yaw: level === 23 ? Math.PI / 2 : 0, pitch: 0 }
		const next = { ...outside, x: barred.x, z: z - 5, yaw: Math.PI, pitch: 0.1 }
		const lamp = new THREE.Mesh(globe, iron)
		lamp.layers.set(FORWARD_LAYER)
		lamp.position.set(x, y + 5.35, z - 0.94)
		const keeper = keepers[level](scene, x, signal, globe, gold)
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
				back(won) {
					if (won && level === 12) return next
					// From the shutters, look along the arches towards Verónica, not out over the kerb.
					if (won && level === 15) return { ...outside, yaw: Math.PI / 2 }
					return outside
				},
			}),
		}
	})
}
