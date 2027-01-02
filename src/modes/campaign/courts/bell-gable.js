import * as THREE from 'three'
import { glows, makeStyleMaterial, FORWARD_LAYER } from '../../../core/stylepass.js'
import { glowMaterial } from '../../../core/marks.js'
import { hex } from '../../../core/style.js'
import { catalogue } from '../catalogue.js'
import { wayOut as out } from '../borrowed.js'
import { flaredBell } from '../devices-view.js'
import { bump } from '../creatures/motion.js'
import { addTerrace } from './arch-route.js'

const level = 16
const { encounter, island: id } = catalogue.get(level)

// Where the west bridge meets the stair down to the Snapper, a gable with three bells stands over a lit
// doorway, and somebody round is hopping about inside. Step in and it is the borrowed shot. The bells
// chime one after another as you come near; once you have rung them all in there, they hang gold out here.
const y = 0.9 // the west landing's deck
// It stands along the west edge and faces east, so the doorway looks straight down the bridge at you.
const door = { x: -54.3, z: 80.72, r: 1.1, spring: y + 1.85 }
const outside = { x: -52.2, y, z: door.z, yaw: -Math.PI / 2, pitch: 0 }
// After a win you stand back on the bridge, looking up at all three gold bells.
const admiring = { x: -49.08, y, z: 77.47, yaw: 2.13, pitch: 0.25 }
const gateway = 10.45 // where you stand leaning on the level's first gate
const bells = [
	{ z: door.z + 1.35, y: y + 4.35 },
	{ z: door.z, y: y + 5.05 },
	{ z: door.z - 1.35, y: y + 4.35 },
]
const radius = 0.36
const near = 15 // metres at which they start to call
const call = { apart: 0.55, every: 11, sway: 1.6 } // seconds

// Where the Puffers' wall comes down (bell-passage.js), the terrace is open to their court as well.
export const courtSide = [80.3, 1.05] // centre and half width

export function buildBellGable(local, collision, apart) {
	addTerrace(local, collision, {
		cx: -53,
		cz: 80.75,
		y,
		w: 4.4,
		d: 4.1,
		clay: 'sand',
		kerb: 'lagoon',
		plinthDepth: 10,
		gaps: { north: [[-52.35, 2.7]], ...(apart && { east: [courtSide] }) },
	})
	const lights = bells.map((b) => [b.z - door.z, b.y - 0.62, 0.52, b.y + 0.12, 0.52])
	for (const w of [local, collision]) {
		w.vault('porcelain', door.x, door.z, 4.08, 0.8, y, y + 6.1, door.r, door.spring, {
			side: true,
			lights,
			bevel: 0.07,
		})
		w.block('jade', door.x - 0.52, door.z, 0.26, 2.9, y, y + 3.3, 0.04)
		w.block('celadon', door.x, door.z, 1.06, 4.14, y + 6.1, y + 6.34, 0.06)
		w.block('lagoon', door.x, door.z, 0.98, 4.12, y + 3.42, y + 3.58, 0.04)
	}
	local.dome('lagoon', door.x, door.z, y + 6.34, 0.5)
	for (const b of bells)
		collision.block('biscuit', door.x, b.z, radius * 1.5, radius * 1.5, b.y - 0.3, b.y + 0.3)
}

function archway() {
	const shape = new THREE.Shape()
	const foot = y - door.spring
	shape.moveTo(-door.r, foot)
	shape.lineTo(door.r, foot)
	shape.lineTo(door.r, 0)
	shape.absarc(0, 0, door.r, 0, Math.PI, false)
	return new THREE.ShapeGeometry(shape, 24)
}

// Tinaja against the light: belly, neck and lip.
function jar() {
	const shape = new THREE.Shape()
	shape.moveTo(-0.3, 0)
	shape.bezierCurveTo(-0.86, 0.22, -0.8, 0.92, -0.27, 1.02)
	shape.lineTo(-0.27, 1.13)
	shape.lineTo(-0.4, 1.16)
	shape.lineTo(-0.38, 1.28)
	shape.lineTo(0.38, 1.28)
	shape.lineTo(0.4, 1.16)
	shape.lineTo(0.27, 1.13)
	shape.lineTo(0.27, 1.02)
	shape.bezierCurveTo(0.8, 0.92, 0.86, 0.22, 0.3, 0)
	return new THREE.ShapeGeometry(shape, 16)
}

export function bellGable(scene, signal, memory, chime) {
	let won = memory[id] ?? false
	let time = 0
	let calling = Infinity // seconds since the first bell of this call
	let called = 0
	const struck = bells.map(() => Infinity)
	const owned = []
	const keep = (thing) => (owned.push(thing), thing)
	const root = new THREE.Group()
	root.name = 'bell-gable'
	scene.add(root)
	const add = (parent, geometry, material, x, up, z) => {
		const mesh = new THREE.Mesh(geometry, material)
		mesh.position.set(x, up, z)
		parent.add(mesh)
		return mesh
	}

	// Flat light in the doorway, and her shape on it. It faces east, down the bridge.
	const inside = new THREE.Group()
	inside.position.set(door.x - 0.3, door.spring, door.z)
	inside.rotation.y = Math.PI / 2
	root.add(inside)
	const lamp = (color) => keep(new THREE.MeshBasicMaterial({ color }))
	const light = lamp(new THREE.Color(2.6, 1.55, 0.62))
	const shade = lamp('#2c4a63')
	const white = lamp('#fff3dc')
	const flat = (parent, geometry, material, x, up, z) => {
		const mesh = add(parent, geometry, material, x, up, z)
		mesh.layers.set(FORWARD_LAYER)
		return mesh
	}
	flat(inside, keep(archway()), light, 0, 0, 0)
	const her = new THREE.Group()
	inside.add(her)
	flat(her, keep(jar()), shade, 0, 0, 0.02)
	const eye = keep(new THREE.PlaneGeometry(0.2, 0.15))
	const pupil = keep(new THREE.PlaneGeometry(0.08, 0.1))
	const eyes = [-0.18, 0.18].map((x) => {
		const lid = new THREE.Group()
		lid.position.set(x, 0.72, 0.03)
		her.add(lid)
		flat(lid, eye, white, 0, 0, 0)
		return { lid, pupil: flat(lid, pupil, shade, 0, 0, 0.01) }
	})

	const cream = keep(makeStyleMaterial('cream'))
	const gold = keep(makeStyleMaterial('ammo'))
	const clay = keep(makeStyleMaterial('terracotta'))
	const halo = keep(glowMaterial(hex('ammo'), 0.5))
	const ball = keep(flaredBell(radius))
	const band = keep(new THREE.TorusGeometry(radius * 0.63, 0.035, 8, 32).rotateX(Math.PI / 2))
	const hook = keep(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8))
	const hung = bells.map((b) => {
		const swing = new THREE.Group()
		swing.position.set(door.x, b.y + 0.6, b.z)
		root.add(swing)
		const head = add(swing, ball, cream, 0, -0.6, 0)
		add(swing, band, clay, 0, -0.6, 0)
		add(swing, hook, clay, 0, -0.15, 0)
		const lit = add(swing, ball, halo, 0, -0.6, 0)
		lit.scale.setScalar(1.3)
		glows(lit, hex('ammo'))
		return { swing, head, lit }
	})
	signal.addEventListener('abort', () => owned.forEach((o) => o.dispose()), { once: true })

	const ring = (i, rate, hit) => {
		// These bells have square colliders. Aim from the actual mark towards the bell.
		hung[i].recoil = hit && Math.atan2(door.x - hit.x, bells[i].z - hit.z)
		struck[i] = 0
		chime({ x: door.x, ...bells[i], rate })
	}

	return {
		id,
		level,
		way: { x: door.x, y, z: door.z, yaw: Math.PI / 2 }, // facing in
		// Rung from elsewhere, and quiet for a while after.
		toll(i, rate) {
			calling = 0
			called = bells.length
			ring(i, rate)
		},
		// The bells hang deep in the wall, so from below a good throw often lands on the stone beside one.
		// Anything that strikes their storey rings the nearest.
		tell(fact) {
			if (fact.kind !== 'wall' && fact.kind !== 'bounce') return
			if (!(Math.abs(fact.x - door.x) < 1 && Math.abs(fact.z - door.z) < 2.3)) return
			if (fact.y < y + 3) return
			const far = bells.map((b) => Math.hypot(b.z - fact.z, b.y - fact.y))
			ring(far.indexOf(Math.min(...far)), undefined, fact)
		},
		draw(dt, player) {
			time += dt
			const away = Math.hypot(player.x - door.x, player.z - door.z)
			calling += dt
			if (!won && dt && away < near && calling > call.every) {
				calling = 0
				called = 0
			}
			if (called < bells.length && calling >= called * call.apart && calling < call.every)
				ring(called++)
			for (const [i, { swing, head, lit, recoil }] of hung.entries()) {
				struck[i] += dt
				const k = Math.min(1, struck[i] / call.sway)
				const sway = (1 - k) * Math.sin(k * Math.PI * 5)
				// Mostly across the doorway, where you can see it, as far as the niche has room for.
				swing.rotation.x = (recoil == null ? 0.26 : -0.26 * Math.cos(recoil)) * sway
				swing.rotation.z = (recoil == null ? 0.35 : 0.35 * Math.sin(recoil)) * sway
				head.material = won ? gold : cream
				lit.visible = won
			}
			// She hops from post to post in there, as she will when you come in. Beaten, she sulks.
			const beat = time % 3.4
			const leg = Math.floor(time / 3.4) % 2 ? 1 : -1
			const k = won ? 0.5 : Math.min(1, beat / 0.8)
			const side = (k * k * (3 - 2 * k) * 2 - 1) * leg
			her.position.set(
				0.34 * side,
				y - door.spring + 0.06 + 0.24 * (won ? 0 : bump(beat / 0.8)),
				0.02,
			)
			const look = Math.max(-1, Math.min(1, (door.z - player.z) / 4))
			for (const { lid, pupil: dot } of eyes) {
				lid.scale.y = won ? 0.25 : time % 4.1 > 3.95 ? 0.08 : 1
				dot.position.x = 0.05 * look
			}
		},
		// Back from a win, they ring once more, in gold.
		home(passed) {
			if (passed) calling = called = 0
		},
		cross(p) {
			if (p.grounded && Math.abs(p.z - door.z) < door.r && Math.abs(p.y - y) < 0.45)
				if (p.x < door.x + 0.75 && p.x > door.x - 1) return 'enter'
		},
		round(touch, leave) {
			// The level's back wall opens in its far corner: walk out there and you are on the bridge again.
			const boxes = encounter.boxes.flatMap((b) => {
				if (b.z !== out.z) return [b]
				const [x0, x1] = [b.x - b.halfX, b.x + b.halfX]
				return [
					[x0, out.x - out.half],
					[out.x + out.half, x1],
				].map(([a, c]) => ({
					...b,
					finish: 'oxide',
					trim: { cap: 'celadon' },
					x: (a + c) / 2,
					halfX: (c - a) / 2,
				}))
			})
			let passed = false
			return {
				level,
				ownSky: true,
				lesson: !won,
				touch,
				wayOut: out,
				encounter: {
					...encounter,
					borrowed: { ...encounter.borrowed, z: gateway, first: !won },
					boxes,
					leftIsland: (p) => p.z > out.z - 0.2,
				},
				tally(outcome, record) {
					passed = outcome === 'won'
					if (!passed) return
					won = memory[id] = true
					memory.remember?.({ ...record, [id]: true, at: admiring })
				},
				leave() {
					leave(passed ? admiring : outside, passed)
				},
			}
		},
	}
}
