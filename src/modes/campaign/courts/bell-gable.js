import * as THREE from 'three'
import { glows, makeStyleMaterial, FORWARD_LAYER } from '../../../core/stylepass.js'
import { glowMaterial } from '../../../core/marks.js'
import { hex } from '../../../core/style.js'
import trial from '../playground-borrowed.json'
import { bump } from '../creatures/motion.js'
import { addTerrace } from './arch-route.js'

// Where the west bridge meets the stair down to the Snapper, a gable with three bells stands over a lit
// doorway, and somebody round is hopping about inside. Step in and it is the borrowed shot. The bells
// chime one after another as you come near; once you have rung them all in there, they hang gold out here.
const y = 0.9 // the west landing's deck
const door = { x: -53, z: 82, r: 1.1, spring: y + 1.85 }
const outside = { x: door.x, y, z: 79.9, yaw: 0, pitch: 0 }
const bells = [
	{ x: door.x + 1.35, y: y + 4.35 },
	{ x: door.x, y: y + 5.05 },
	{ x: door.x - 1.35, y: y + 4.35 },
]
const radius = 0.36
const near = 15 // metres at which they start to call
const call = { apart: 0.55, every: 11, sway: 1.6 } // seconds

export function buildBellGable(local, collision) {
	addTerrace(local, collision, {
		cx: door.x,
		cz: 80.75,
		y,
		w: 4.4,
		d: 4.1,
		clay: 'sand',
		kerb: 'biscuit',
		plinthDepth: 10,
		gaps: { north: [[door.x, 2.2]] },
	})
	const lights = bells.map((b) => [b.x - door.x, b.y - 0.62, 0.52, b.y + 0.12, 0.52])
	for (const w of [local, collision]) {
		w.vault('porcelain', door.x, door.z, 4.3, 0.8, y, y + 6.1, door.r, door.spring, {
			lights,
			bevel: 0.07,
		})
		w.block('oxide', door.x, door.z + 0.52, 2.9, 0.26, y, y + 3.3, 0.04)
		w.block('celadon', door.x, door.z, 4.6, 1.06, y + 6.1, y + 6.34, 0.06)
		w.block('biscuit', door.x, door.z, 4.44, 0.98, y + 3.42, y + 3.58, 0.04)
	}
	local.dome('oxide', door.x, door.z, y + 6.34, 0.5)
	for (const b of bells)
		collision.block('biscuit', b.x, door.z, radius * 1.5, radius * 1.5, b.y - 0.3, b.y + 0.3)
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
	let won = memory?.borrowed ?? false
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

	// Flat light in the doorway, and her shape on it. It faces north, towards the bridge.
	const inside = new THREE.Group()
	inside.position.set(door.x, door.spring, door.z + 0.3)
	inside.rotation.y = Math.PI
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
	const ball = keep(new THREE.SphereGeometry(radius, 24, 16))
	const band = keep(new THREE.TorusGeometry(radius * 1.02, 0.035, 8, 32).rotateX(Math.PI / 2))
	const hook = keep(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8))
	const hung = bells.map((b) => {
		const swing = new THREE.Group()
		swing.position.set(b.x, b.y + 0.6, door.z)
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

	const ring = (i) => {
		struck[i] = 0
		chime({ x: bells[i].x, y: bells[i].y, z: door.z })
	}

	return {
		id: 'borrowed',
		// A ball against the gable sets the nearest bell going.
		tell(fact) {
			if (fact.kind !== 'wall' || Math.abs(fact.z - door.z) > 1) return
			const hit = bells.findIndex((b) => Math.hypot(b.x - fact.x, b.y - fact.y) < 0.75)
			if (hit >= 0) ring(hit)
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
			for (const [i, { swing, head, lit }] of hung.entries()) {
				struck[i] += dt
				const k = Math.min(1, struck[i] / call.sway)
				swing.rotation.x = 0.55 * (1 - k) * Math.sin(k * Math.PI * 5)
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
			const look = Math.max(-1, Math.min(1, (door.x - player.x) / 4))
			for (const { lid, pupil: dot } of eyes) {
				lid.scale.y = won ? 0.25 : time % 4.1 > 3.95 ? 0.08 : 1
				dot.position.x = 0.05 * look
			}
		},
		cross(p) {
			if (p.grounded && Math.abs(p.x - door.x) < door.r && Math.abs(p.y - y) < 0.45)
				if (p.z > door.z - 0.75 && p.z < door.z + 1) return 'enter'
		},
		round(touch, leave) {
			// The trial's back wall opens in its far corner: walk out there and you are on the bridge again.
			const out = { x: -9.3, z: 9.5, half: 1 }
			const boxes = trial.boxes.flatMap((b) => {
				if (b.z !== out.z) return [b]
				const [x0, x1] = [b.x - b.halfX, b.x + b.halfX]
				return [
					[x0, out.x - out.half],
					[out.x + out.half, x1],
				].map(([a, c]) => ({ ...b, x: (a + c) / 2, halfX: (c - a) / 2 }))
			})
			let passed = false
			return {
				level: 0,
				ownSky: true,
				touch,
				wayOut: out,
				encounter: { ...trial, boxes, leftIsland: (p) => p.z > out.z - 0.2 },
				tally(outcome) {
					passed = outcome === 'won'
					if (!passed) return
					won = true
					memory?.remember({ borrowed: true, at: outside })
				},
				leave() {
					leave(outside, passed)
				},
			}
		},
	}
}
