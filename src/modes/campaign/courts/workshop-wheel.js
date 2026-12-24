import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
const slapUrl = '/sfx/kept/snapper.hit--a-leather-ball-smacks-a-fat-fleshy-plant-003.ogg'
import { KIND } from './workshop-light.js'
import { workbench } from './workshop-parts.js'
import { bench, pot, room, wheel } from './workshop.js'

const timber = '#d59a62'
const top = '#e6cbaa'
const cream = '#ead9c4'

// The bench under the big window, with the wheel let into it and a seat beside it.
export function buildBench({ box, turned, put }) {
	const { wood, plain } = KIND
	const { x0, x1, front } = bench
	const back = room.north + 0.1
	const high = bench.top
	const [tub0, tub1] = [wheel.x - 0.5, wheel.x + 0.5]
	box(x0, tub0, high - 0.07, high, back, front, top, wood)
	for (const z of [front - 0.12, back + 0.14])
		for (const x of [x0 + 0.08, tub0 - 0.14])
			box(x - 0.055, x + 0.055, 0, high - 0.07, z - 0.055, z + 0.055, timber, wood)
	box(x0 + 0.05, tub0 - 0.05, high - 0.17, high - 0.07, front - 0.1, front - 0.06, timber, wood)
	// The tub that catches the slip.
	box(tub0, tub1, 0.08, high - 0.04, wheel.z - 0.52, front, cream)
	box(tub0, tub1, high - 0.04, high, wheel.z - 0.52, front, '#d8c4b0')
	turned(
		[
			[0.11, 0],
			[0.11, 0.06],
		],
		'#6d6472',
		[wheel.x, high, wheel.z],
		14,
	)
	// The seat, on its two boards.
	box(tub1 + 0.1, x1, high - 0.12, high - 0.05, wheel.z - 0.45, front, top, wood)
	for (const x of [tub1 + 0.24, x1 - 0.14])
		box(x - 0.04, x + 0.04, 0, high - 0.12, wheel.z - 0.35, front - 0.1, timber, wood)
	// Slip bucket, sponge and trimmings.
	turned(
		[
			[0, 0],
			[0.15, 0],
			[0.18, 0.3],
			[0.2, 0.3],
			[0.2, 0.33],
			[0.165, 0.33],
			[0.155, 0.24],
			[0, 0.24],
		],
		cream,
		[0.55, high, -5.75],
		22,
	)
	box(0.62, 0.8, high, high + 0.07, -5.12, -5, '#e2b13f', plain)
	for (const [x, z, r] of [
		[0.32, -5.45, 0.07],
		[0.45, -5.36, 0.05],
		[0.24, -5.3, 0.045],
	])
		put(
			new THREE.TorusGeometry(r, 0.014, 5, 12, 5),
			'#b98f79',
			plain,
			[x, high + 0.014, z],
			[Math.PI / 2, 0, r * 40],
		)
}

function head() {
	const { turned, put, finish } = workbench()
	const r = wheel.radius
	turned(
		[
			[0, -0.045],
			[r - 0.02, -0.045],
			[r, -0.03],
			[r, -0.01],
			[r - 0.012, 0],
			[0, 0],
		],
		'#b9b2b8',
		[0, 0, 0],
		36,
	)
	// A smear of slip off centre shows it turning.
	put(
		new THREE.TorusGeometry(0.29, 0.011, 4, 18, 2.2),
		'#e2cbb4',
		KIND.plain,
		[0, 0.002, 0],
		[Math.PI / 2, 0, 0],
	)
	put(
		new THREE.CylinderGeometry(0.022, 0.022, 0.014, 8),
		'#6d6472',
		KIND.plain,
		[0.34, 0.002, 0.03],
	)
	return finish()
}

function wetPot() {
	const { turned, put, finish } = workbench()
	const { radius: r, height: h } = pot
	turned(
		[
			[0, 0],
			[r * 0.62, 0],
			[r * 0.72, h * 0.08],
			[r * 0.94, h * 0.32],
			[r, h * 0.52],
			[r * 0.92, h * 0.74],
			[r * 0.7, h * 0.88],
			[r * 0.68, h * 0.93],
			[r * 0.82, h],
			[r * 0.72, h],
			[r * 0.58, h * 0.9],
			[r * 0.8, h * 0.6],
			[0, h * 0.25],
		],
		'#c99c80',
		[0, 0, 0],
		28,
	)
	put(
		new THREE.TorusGeometry(r * 0.985, 0.007, 4, 16, 1.7),
		'#dfbda3',
		KIND.plain,
		[0, h * 0.42, 0],
		[Math.PI / 2, 0, 0],
	)
	return finish()
}

const up = new THREE.Vector3(0, 1, 0)
const axis = new THREE.Vector3()
const lean = new THREE.Quaternion()
const spin = new THREE.Quaternion()

// The wheel never quite stops. Hit the pot and it sags away from the ball, the wheel races, and as
// it slows the clay draws itself up and true again.
export function turningWheel(root, light) {
	const plate = light.add(root, head(), true)
	const clay = light.add(root, wetPot(), true)
	plate.position.set(wheel.x, wheel.top, wheel.z)
	clay.position.copy(plate.position)
	let angle = 0
	let speed = 2.4
	let idle = 3 // seconds until it next lurches by itself
	const sag = { x: 0, z: 0, vx: 0, vz: 0, squat: 0, v: 0 }
	return {
		pieces: [plate, clay],
		// `at` is the touch, in the room's metres. True when the wheel was what the ball met.
		hit(at, hard, spatial) {
			const dx = at.x - wheel.x
			const dz = at.z - wheel.z
			const d = Math.hypot(dx, dz)
			if (
				d > wheel.radius + 0.05 ||
				at.y < wheel.top - 0.12 ||
				at.y > wheel.top + pot.height + 0.08
			)
				return false
			const k = Math.min(1, hard / 12)
			speed = Math.min(17, speed + 5 + 7 * k)
			idle = 40
			// Most balls catch the rim of the head first. That jolts the clay nearly as hard.
			const jolt = (d < pot.radius + 0.06 ? 1 : 0.75) * (2 + 3 * k)
			sag.vx -= (dx / (d || 1)) * jolt
			sag.vz -= (dz / (d || 1)) * jolt
			sag.v += jolt * 1.4
			playSample(slapUrl, { gain: 0.3 + 0.3 * k, rate: 1.25, rateJitter: 0.08, spatial })
			return true
		},
		draw(dt) {
			const h = Math.min(dt, 1 / 30)
			// It runs a little rough. Now and then it lurches and the clay slumps, so that you notice it
			// from the door.
			idle -= h
			if (idle < 0) {
				idle = 6 + 3 * Math.random()
				speed += 6
				sag.vx += 1.9
				sag.v += 2.2
			}
			speed += (2.4 - speed) * (1 - Math.exp(-0.55 * h))
			angle = (angle + speed * h) % (Math.PI * 2)
			const spring = (value, v) => v + (-90 * value - 5.5 * v) * h
			sag.vx = spring(sag.x, sag.vx)
			sag.vz = spring(sag.z, sag.vz)
			sag.v += (-60 * sag.squat - 6 * sag.v) * h
			sag.x = THREE.MathUtils.clamp(sag.x + sag.vx * h, -0.4, 0.4)
			sag.z = THREE.MathUtils.clamp(sag.z + sag.vz * h, -0.4, 0.4)
			sag.squat = THREE.MathUtils.clamp(sag.squat + sag.v * h, -0.15, 0.4)
			plate.rotation.y = angle
			const tilt = Math.hypot(sag.x, sag.z)
			lean.setFromAxisAngle(axis.set(sag.z, 0, -sag.x).normalize(), tilt)
			clay.quaternion.copy(lean).multiply(spin.setFromAxisAngle(up, angle))
			clay.scale.set(1 + sag.squat * 0.5, 1 - sag.squat, 1 + sag.squat * 0.5)
			plate.settle()
			clay.settle()
		},
	}
}
