import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { catalogue } from '../catalogue.js'
import { bump, easeOver } from '../creatures/motion.js'
import { addTerrace } from './arch-route.js'
import { night } from './night.js'

const level = 19
const { encounter, island: id } = catalogue.get(level)

// The two lower arches share the turn in the bridge. The upper one looks north,
// across the last bend in Lasagna's round. Her first climb goes east of the balcony.
const moon = { x: 13.35, y: 0.9, z: 81.25 }
const stair = { ...moon, x: 17.5 }
const back = { x: 10.6, y: 20.7, z: 86.9 }
export const balcony = { ...back, z: 84.9, yaw: 0.83, pitch: -0.07 }
const outside = (door) => ({ ...door, z: 84.5, yaw: Math.PI / 2, pitch: 0 })
export const byBalcony = (p) =>
	p.y >= back.y - 0.05 && Math.hypot(p.x - balcony.x, p.z - balcony.z) < 5
const returnDoor = { x: encounter.spawn.x, z: encounter.spawn.z + 2.25 }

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
			w.vault('indigo', x, z + dir * 0.42, 4.1, 0.92, y, y + 4.5, 1.44, y + 2.5)
			w.block('slate', x, z, 4.14, 1.92, y + 4.48, y + 4.78, 0.07)
			for (const side of [-1, 1])
				w.block('porcelain', x + side * 1.74, z + dir * 0.86, 0.58, 0.38, y, y + 2.53, 0.06)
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
	let won = memory[id] ?? false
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
	function panel(door, size = 1) {
		const root = new THREE.Group()
		scene.add(root)
		root.position.set(door.x, door.y + 1.62, door.z)
		root.scale.setScalar(size)
		if (door === back) root.rotation.y = Math.PI
		return root
	}
	function seal(door, color, size) {
		const root = panel(door, size)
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
	// The two ends of the shortcut carry the same flight of steps.
	const tread = keep(new THREE.BoxGeometry(1, 1, 0.04))
	function steps(door, color) {
		const root = panel(door)
		for (let i = 0; i < 4; i++) {
			const x = i * 0.52 - 0.78
			const y = -0.65 + i * 0.4
			mesh(root, tread, ink, x, y - 0.17, 0.04).scale.set(0.52, 0.4, 1)
			mesh(root, tread, color, x, y, 0.09).scale.set(0.59, 0.12, 1)
		}
		const top = mesh(root, brass, gold, 0.78, 0.9, 0.12)
		top.scale.setScalar(0.69)
		return top
	}
	const stairStar = steps(stair, amber)
	steps(back, gold)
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
	const sign = panel({ x: 11.285, y: 1.62, z: moon.z }, size)
	mesh(sign, tread, ink, 0, -0.25, 0.045).scale.set(1.48, 0.24, 1)
	mesh(sign, tread, turquoise, 0, -0.12, 0.09).scale.set(1.68, 0.17, 1)
	mesh(sign, bead, turquoise, 0, -0.5, 0.09).scale.y = 1.45
	const side = mesh(sign, brass, gold, 0, 0.31, 0.12)
	sign.rotation.y = -Math.PI / 2
	scene.attach(side)
	const nest = side.position.clone()
	const peer = face(side)
	let sinceHit = Infinity
	// The arch hides the last turn. Carry the sparks out through the gap in the
	// parapet and across the paving, so the turn is in view before you reach it.
	const path = new THREE.CatmullRomCurve3([
		new THREE.Vector3(11.15, 3.14, 81.93),
		new THREE.Vector3(10.47, 2.18, 83.1),
		new THREE.Vector3(11.45, 1.14, 84.5),
		new THREE.Vector3(13.45, 1.14, 84.5),
		new THREE.Vector3(13.55, 1.14, 83.04),
		new THREE.Vector3(13.35, 1.8, 81.47),
	])
	const gap = new THREE.Vector3(11.45, 2.22, 84.5)
	const turn = new THREE.Vector3(14.42, 2.19, 83.4)
	const cradle = new THREE.Vector3(moon.x, moon.y + 1.88, moon.z + 0.12)
	// High on the far side of the gap, clear of the star and the shutter.
	const perch = { x: 14.45, y: 4.1, z: 84.9, door: cradle }
	let flight
	function home() {
		flight = null
		sinceHit = Infinity
		side.visible = true
		side.position.copy(nest)
		side.rotation.set(0, -Math.PI / 2, 0)
		side.scale.setScalar(size)
	}

	// The clock stops at each bend. Wait in the gap until your feet have
	// cleared the parapet and at the turn until you look towards the arch.
	const atGap = 0.85
	const atTurn = 1.45
	const arrived = 2.4
	function nextStop(player, distance) {
		const looking = (at) => {
			const x = player.x - at.x
			const z = player.z - at.z
			return x * Math.sin(player.yaw) + z * Math.cos(player.yaw) > 0.69 * Math.hypot(x, z)
		}
		if (Math.abs(player.x - moon.x) < 2.2 && distance < 5 && looking(moon)) return arrived
		const near = player.z > 83.12 && Math.hypot(player.x - gap.x, player.z - gap.z) < 3.25
		return near && (looking(turn) || looking(gap)) ? atTurn : atGap
	}

	function guide(dt, player) {
		sinceHit += dt
		const p = side.position
		if (!flight) {
			if (sinceHit >= 2.15) return home()
			const out = easeOver(sinceHit, 0, 0.32) * (1 - easeOver(sinceHit, 1.55, 0.6))
			p.copy(nest)
			p.x -= 1.14 * out
			p.y += (0.66 + 0.36 * bump(sinceHit / 0.64)) * out
			side.scale.setScalar(size + out)
			side.rotation.z = 0.42 * Math.sin(7 * sinceHit) * out
			peer(false, sinceHit * 0.8)
		} else {
			const distance = cradle.distanceTo(player)
			flight.closest = Math.min(flight.closest, distance)
			flight.away = distance > 5 ? flight.away + dt : 0
			if (night.value <= 0.8 || distance > flight.closest + 5.5 || flight.away > 45) return home()
			const limit = nextStop(player, distance)
			// Once you've won, it still takes its little lap and flies home.
			if (won) flight.t = (sinceHit / 3.95) * arrived
			else if (flight.t < limit) flight.t = Math.min(limit, flight.t + dt)
			const t = flight.t
			if (t >= arrived) {
				if (won) return home()
				side.visible = false
				return
			}
			const settle = easeOver(t, atTurn, arrived - atTurn)
			p.lerpVectors(nest, gap, easeOver(t, 0.14, 0.71))
			p.x -= 0.84 * bump(t / atGap)
			const cross = easeOver(t, atGap, atTurn - atGap)
			p.lerp(turn, cross).lerp(cradle, settle)
			// Dip towards the door and back again until you turn your head.
			p.z += 0.76 * bump(cross) - 0.59 * cross * (1 - settle) * bump((sinceHit % 1.65) / 1.15)
			p.y +=
				(0.37 * bump(sinceHit / 0.45) + 0.12 * Math.sin(5 * sinceHit) + 0.34 * bump(cross)) *
				(1 - settle)
			side.rotation.z = 0.32 * Math.sin(6 * sinceHit) * (1 - settle)
			side.scale.setScalar(size + 0.8 * easeOver(t, 0, 0.22) - 0.31 * settle)
			peer(true, sinceHit)
		}
		side.rotation.y = Math.atan2(player.x - p.x, player.z - p.z)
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
	const dark = new THREE.Color('#a4776b')
	return {
		id,
		level,
		perch: () => (flight && !won ? perch : null),
		open: () => night.value > 0.8,
		way: { x: moon.x, y: moon.y, z: moon.z, yaw: 0 }, // facing in
		...hooks,
		tell(f) {
			if (f.kind !== 'wall') return
			if (Math.hypot(f.x - moon.x, f.y - moon.y - 1.62, f.z - moon.z) < 1.55) age = 0
			if (sign.position.distanceTo(f) < 0.81) {
				if (!side.visible) home()
				// Another knock makes it hop, not abandon its post.
				sinceHit = 0
				if (night.value > 0.8) {
					if (flight && !won) flight.away = 0
					else flight = { t: 0, closest: Infinity, away: 0 }
				}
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
			sleeper.visible = !flight || !side.visible || age < 1.55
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
			if (near(moon) && this.open()) return 'enter'
		},
		round(touch, leave) {
			home()
			let passed = false
			return {
				level,
				ownSky: true,
				touch,
				returnDoor,
				encounter: {
					...encounter,
					nido: 'world',
					boxes: [
						...encounter.boxes,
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
				tally(outcome, record) {
					passed = outcome === 'won'
					if (!passed) return
					won = memory[id] = true
					memory.remember?.({ ...record, [id]: true, at: balcony })
				},
				leave() {
					leave(passed ? balcony : outside(moon), passed)
				},
			}
		},
	}
}
