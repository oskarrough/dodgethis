import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import trial from '../playground-nido.json'
import { bump, easeOver } from '../creatures/motion.js'
import { addTerrace } from './arch-route.js'
import { night } from './night.js'

// The two lower arches share the turn in the bridge. The upper one looks north,
// across the last bend in Espira's round. Her first climb goes east of the balcony.
const moon = { x: 13.35, y: 0.9, z: 81.25 }
const stair = { ...moon, x: 17.5 }
const back = { x: 10.6, y: 20.7, z: 86.9 }
export const balcony = { ...back, z: 84.9, yaw: 0.83, pitch: -0.07 }
const outside = (door) => ({ ...door, z: 84.5, yaw: Math.PI / 2, pitch: 0 })
export const byBalcony = (p) =>
	p.y >= back.y - 0.05 && Math.hypot(p.x - balcony.x, p.z - balcony.z) < 5
const returnDoor = { x: trial.spawn.x, z: trial.spawn.z + 2.25 }

export function buildNido(local, collision) {
	addTerrace(local, collision, {
		cx: 15.425,
		cz: 83.3,
		y: moon.y,
		w: 8.35,
		d: 6.6,
		clay: 'sand',
		kerb: 'biscuit',
		gaps: { west: [[84.5, 1.6]], south: [[stair.x, 1.6]] },
	})
	addTerrace(local, collision, {
		cx: back.x,
		cz: 84.85,
		y: back.y,
		w: 5.2,
		d: 6.1,
		plinthDepth: 0.85,
		clay: 'celadon',
		kerb: 'sand',
	})
	// The balcony leans out over the path on the shoulders of the moon arch.
	for (const w of [local, collision]) {
		w.vault('oxide', 12.65, 81.92, 2.6, 1.42, 5.65, 19.9, 0.65, 17.45)
		w.block('biscuit', 12.65, 81.92, 2.85, 1.7, 18.93, 19.33, 0.07)
		w.block('sand', 10.6, 84.9, 4.65, 5.52, 19.45, 19.9)
	}
	for (const door of [moon, stair, back]) {
		const { x, y, z } = door
		const dir = door === back ? -1 : 1
		for (const w of [local, collision]) {
			w.block('umber', x, z - dir * 0.36, 4.1, 0.72, y, y + 4.35)
			w.vault('oxide', x, z + dir * 0.42, 4.1, 0.92, y, y + 4.5, 1.44, y + 2.5)
			w.block('biscuit', x, z, 4.14, 1.92, y + 4.48, y + 4.78, 0.07)
			for (const side of [-1, 1])
				w.block('sand', x + side * 1.74, z + dir * 0.86, 0.58, 0.38, y, y + 2.53, 0.06)
		}
		if (door !== moon) local.dome('porcelain', x, z, y + 4.76, 0.94)
	}
}

// Two tips, one belly. The little gold star curled up in it comes tumbling out
// if the ball rattles the shutter, then picks itself up and goes back to sleep.
function crescent() {
	const shape = new THREE.Shape()
	shape.moveTo(-0.88, 0.5)
	shape.bezierCurveTo(-1.22, -1.42, 1.22, -1.42, 0.88, 0.5)
	shape.bezierCurveTo(0.65, -0.55, -0.65, -0.55, -0.88, 0.5)
	return new THREE.ShapeGeometry(shape)
}

export function nidoDoor(scene, signal, memory, hooks) {
	let won = memory?.nido ?? false
	let age = Infinity
	let trailTime = 0
	let touching = false
	const owned = []
	const keep = (o) => (owned.push(o), o)
	const glaze = (color) => keep(new THREE.MeshBasicMaterial({ color }))
	const turquoise = glaze('#89c4c6')
	const amber = glaze('#eba668')
	const chalk = new THREE.Color(1.7, 3.8, 3.6)
	const ink = glaze('#312945')
	const gold = glaze(new THREE.Color(4, 2.05, 0.32))
	const mesh = (parent, geometry, material, x, y, z) => {
		const m = new THREE.Mesh(geometry, material)
		m.layers.set(FORWARD_LAYER)
		m.position.set(x, y, z)
		parent.add(m)
		return m
	}
	const curve = keep(crescent())
	const ring = keep(new THREE.TorusGeometry(1.24, 0.058, 8, 48))
	const disc = keep(new THREE.CircleGeometry(1.26, 48))
	const star = new THREE.Shape()
	for (let i = 0; i < 10; i++) {
		const a = (Math.PI * i) / 5
		const r = i % 2 ? 0.21 : 0.43
		star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r)
	}
	const brass = keep(new THREE.ShapeGeometry(star))
	function seal(door, color, size = 1) {
		const root = new THREE.Group()
		scene.add(root)
		root.position.set(door.x, door.y + 1.62, door.z)
		root.scale.setScalar(size)
		if (door === back) root.rotation.y = Math.PI
		mesh(root, disc, ink, 0, 0, 0.01)
		mesh(root, ring, color, 0, 0, 0.055)
		mesh(root, curve, color, 0, 0, 0.09)
		return mesh(root, brass, gold, 0, 0.31, 0.12)
	}
	const sleeper = seal(moon, turquoise)
	const eyes = keep(new THREE.CircleGeometry(0.044, 12))
	function face(star) {
		const peep = [-1, 1].map((s) => mesh(star, eyes, ink, 0.09 * s, 0.015, 0.01))
		const mouth = mesh(star, eyes, ink, 0, -0.084, 0.01)
		return (awake, age) => {
			const yawn = awake ? 0 : bump((age - 0.45) / 1.1)
			mouth.scale.set(0.25 + 0.65 * yawn, 0.09 + 1.3 * yawn, 1)
			peep[0].scale.y = awake ? 1.6 : 0.22 + 1.33 * bump(age / 1.12)
			peep[1].scale.y = awake ? 1.6 : 0.22 + 0.65 * bump((age - 0.17) / 0.67)
		}
	}
	const doze = face(sleeper)
	const stairStar = seal(stair, amber)
	seal(back, gold)
	// The same sign hangs below the balcony, high enough to clear the Yard wall.
	const beacon = seal({ x: back.x, y: back.y - 4.9, z: 87.6 }, turquoise, 1.6)
	beacon.parent.rotation.y = -0.47
	const bead = keep(new THREE.OctahedronGeometry(0.13))
	for (const side of [-1, 0, 1]) {
		const x = side * 0.87
		const y = side ? -1.14 : -1.56
		mesh(beacon.parent, bead, gold, x, y, 0).scale.y = 1.45
		mesh(beacon.parent, bead, turquoise, x, y - 0.35, 0).scale.setScalar(0.54)
	}
	const size = 0.51
	const side = seal({ x: 11.285, y: 1.62, z: moon.z }, turquoise, size)
	const sign = side.parent
	sign.rotation.y = -Math.PI / 2
	scene.attach(side)
	const nest = side.position.clone()
	const peer = face(side)
	let sinceHit = Infinity
	let guiding = false
	// A string of sparks spills from the sign, over the low wall and into the arch.
	const path = new THREE.CatmullRomCurve3([
		new THREE.Vector3(11.15, 3.14, 81.93),
		new THREE.Vector3(10.82, 2.45, 82.79),
		new THREE.Vector3(11.33, 1.64, 83.8),
		new THREE.Vector3(12.88, 1.14, 83.9),
		new THREE.Vector3(13.35, 1.02, 82.8),
		new THREE.Vector3(13.35, 1.19, 81.47),
	])
	// Shake the star out of its crescent. At night it leads you round the corner,
	// flying high enough to see over the parapet all the way from the Aqueduct.
	function guide(dt, player) {
		sinceHit += dt
		const t = sinceHit
		const p = side.position.copy(nest)
		if (t >= (guiding ? 3.95 : 2.15)) {
			side.rotation.set(0, -Math.PI / 2, 0)
			side.scale.setScalar(size)
			sinceHit = Infinity
			return
		}
		const pop = easeOver(t, 0, 0.32)
		const out = pop * (1 - easeOver(t, 1.55, 0.6))
		const flight = guiding ? easeOver(t, 0.65, 0.8) : 0
		if (flight) {
			const along = easeOver(t, 0.65, 3.3)
			path.getPointAt(along, p)
			p.y += 1.56 + 0.19 * Math.sin(4 * Math.PI * along) - easeOver(along, 0.7, 0.25)
			p.lerp(nest, 1 - flight)
		}
		p.x -= 1.14 * out
		p.y += (0.66 + 0.36 * bump(t / 0.64)) * out * (1 - flight)
		side.rotation.y = Math.atan2(player.x - p.x, player.z - p.z)
		side.rotation.z = 0.42 * Math.sin(7 * t) * (guiding ? 1 : out)
		const grow = guiding ? pop : out
		const shrink = guiding ? easeOver(t, 3.55, 0.4) : 0
		side.scale.setScalar((size + grow) * (1 - shrink))
		peer(guiding, t * 0.8)
	}
	const sparks = path
		.getSpacedPoints(13)
		.map(({ x, y, z }, i) => mesh(scene, bead, i % 3 === 0 ? gold : turquoise, x, y, z))
	signal.addEventListener(
		'abort',
		() => {
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)
	const sleeping = new THREE.Color('#89c4c6')
	const dark = new THREE.Color('#654358')
	return {
		id: 'nido',
		way: { x: moon.x, z: moon.z, yaw: 0 }, // facing in
		...hooks,
		tell(f) {
			if (f.kind !== 'wall') return
			if (Math.hypot(f.x - moon.x, f.y - moon.y - 1.62, f.z - moon.z) < 1.55) age = 0
			if (sign.position.distanceTo(f) < 0.81) {
				sinceHit = 0
				guiding = night.value > 0.8
			}
		},
		draw(dt, player) {
			const awake = night.value > 0.8
			if (sinceHit < Infinity) guide(dt, player)
			else peer(awake, Infinity)
			trailTime += dt
			for (const [i, spark] of sparks.entries()) {
				spark.visible = awake
				if (awake) {
					const flare = bump(((trailTime + 2 - i * 0.1) % 2) / 0.53)
					spark.scale.setScalar(0.47 + flare * 0.66)
					spark.scale.y *= 1.55
				}
			}
			// Close up, all you see is the belly of the crescent. The star
			// slides down to peer at you from there before its eyes fall shut.
			const dx = player.x - moon.x
			const atDoor = !awake && Math.abs(dx) < 1.25 && Math.abs(player.y - moon.y) < 0.45
			const near = atDoor ? 1 - easeOver(Math.abs(player.z - moon.z), 0.5, 1.2) : 0
			if (near > 0.65 && !touching) {
				touching = true
				age = 0
			} else if (near < 0.45) touching = false
			age += dt
			const k = Math.min(1, age / 1.4)
			const hop = Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k) * (1 - near)
			turquoise.color.copy(sleeping).lerp(chalk, Math.max(hop, awake ? 1 : 0))
			amber.color.copy(won ? gold.color : dark)
			stairStar.visible = won
			sleeper.position.x = near * dx
			sleeper.position.y = 0.26 - 0.8 * near + 1.6 * hop
			sleeper.scale.setScalar(1 - 0.62 * near)
			sleeper.position.z = 0.12 + hop
			sleeper.rotation.z = Math.PI * 2 * (k - 1) * (1 - near) + 0.18 * near * bump(k)
			doze(awake, age)
		},
		cross(p) {
			if (!p.grounded) return
			const near = (door) =>
				Math.abs(p.x - door.x) < 1.35 &&
				Math.abs(p.y - door.y) < 0.45 &&
				Math.abs(p.z - door.z) < 0.92
			if (near(back)) return outside(stair)
			if (near(stair) && won) return balcony
			if (near(moon) && night.value > 0.8) return 'enter'
		},
		round(touch, leave) {
			let passed = false
			return {
				level: 0,
				ownSky: true,
				touch,
				returnDoor,
				encounter: {
					...trial,
					nido: 'world',
					boxes: [
						...trial.boxes,
						...[-1, 1].map((side) => ({
							x: returnDoor.x + side * 1.8,
							z: returnDoor.z,
							halfX: 0.3,
							halfZ: 0.3,
							height: 3.1,
						})),
					],
					leftIsland: (p) =>
						Math.abs(p.x - returnDoor.x) < 1.5 && Math.abs(p.z - returnDoor.z) < 0.45,
				},
				tally(outcome) {
					passed = outcome === 'won'
					if (!passed) return
					won = true
					memory?.remember({ nido: true, at: balcony })
				},
				leave() {
					leave(passed ? balcony : outside(moon), passed)
				},
			}
		},
	}
}
