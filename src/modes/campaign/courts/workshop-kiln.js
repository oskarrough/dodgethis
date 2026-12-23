import * as THREE from 'three'
import { KIND } from './workshop-light.js'
import { dice } from './workshop-parts.js'
import { kiln, logs, room } from './workshop.js'

const reds = ['#c27a5a', '#b56b50', '#cd8a66', '#a8624e', '#c68260']
const iron = '#4a4150'

// A wood-fired kiln, nearly as tall as the room. The coat lays its bricks; the arch, the irons and
// the fire's mouth are cut for real.
export function buildKiln({ put, box, rod }) {
	const { x0, x1, front, top } = kiln
	const back = room.south
	const middle = (x0 + x1) / 2
	const { brick, firebrick, plain, wood } = KIND
	const roll = dice(41)
	const door = { half: 0.58, low: 0.78, spring: 1.65 }
	const mouth = { half: 0.33, low: 0.2, top: 0.53 }
	const deep = 0.34

	// The face, with the door's arch and the firebox left open.
	const face = new THREE.Shape()
	face.moveTo(x0, 0).lineTo(x1, 0).lineTo(x1, top).lineTo(x0, top).closePath()
	const arch = new THREE.Path()
	arch.moveTo(middle - door.half, door.low).lineTo(middle + door.half, door.low)
	arch.lineTo(middle + door.half, door.spring)
	arch.absarc(middle, door.spring, door.half, 0, Math.PI, false)
	arch.closePath()
	const fire = new THREE.Path()
	fire.moveTo(middle - mouth.half, mouth.low).lineTo(middle + mouth.half, mouth.low)
	fire
		.lineTo(middle + mouth.half, mouth.top)
		.lineTo(middle - mouth.half, mouth.top)
		.closePath()
	face.holes.push(arch, fire)
	put(
		new THREE.ExtrudeGeometry(face, { depth: deep, bevelEnabled: false, curveSegments: 14 }),
		reds[0],
		brick,
		[0, 0, front],
	)
	box(x0, x1, 0, top, front + deep, back, reds[0], brick)
	// Three steps in, and the stack goes up through the ceiling.
	box(x0 + 0.08, x1 - 0.08, top, top + 0.09, front + 0.08, back, reds[2], brick)
	box(x0 + 0.2, x1 - 0.2, top + 0.09, top + 0.17, front + 0.2, back, reds[0], brick)
	box(1.5, 2.3, top + 0.17, room.ceiling, -1.5, -0.7, reds[0], brick)

	// The arch: one course of bricks on end.
	const count = 21
	for (let i = 0; i < count; i++) {
		const turn = (Math.PI * (i + 0.5)) / count
		const r = door.half + 0.085
		put(
			new THREE.BoxGeometry(0.16 + roll(-0.008, 0.008), 0.092, 0.08),
			reds[Math.floor(roll(0, reds.length))],
			plain,
			[
				middle + Math.cos(turn) * r,
				door.spring + Math.sin(turn) * r,
				front + 0.01 + roll(-0.008, 0.008),
			],
			[0, 0, turn],
		)
	}

	// Bricked up for the firing, with two holes to watch the flame by.
	const shut = front + 0.06
	box(
		middle - door.half,
		middle + door.half,
		door.low,
		door.spring + door.half,
		shut,
		shut + 0.1,
		'#e6b98c',
		firebrick,
	)
	for (const [x, y] of [
		[middle + 0.02, 1.98],
		[middle - 0.13, 1.3],
	])
		put(
			new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12),
			'#2d2230',
			plain,
			[x, y, shut],
			[Math.PI / 2, 0, 0],
		)
	for (const y of [1.02, 1.66]) {
		box(middle - 0.68, middle + 0.68, y - 0.032, y + 0.032, front - 0.055, front - 0.02, iron)
		for (const side of [-1, 1]) {
			const x = middle + side * 0.66
			box(x - 0.035, x + 0.035, y - 0.065, y + 0.065, front - 0.07, front + 0.01, iron)
		}
	}

	// The firebox: a sooty throat, ash, and what is left of the last logs.
	box(
		middle - mouth.half,
		middle + mouth.half,
		mouth.low,
		mouth.top,
		front + deep - 0.02,
		front + deep - 0.005,
		'#2a1f2c',
	)
	box(
		middle - 0.3,
		middle + 0.3,
		mouth.low,
		mouth.low + 0.035,
		front + 0.05,
		front + 0.3,
		'#8a7479',
		KIND.ember,
	)
	rod(
		[middle - 0.2, 0.27, front + 0.2],
		[middle + 0.08, 0.3, front + 0.07],
		0.035,
		'#a9744a',
		wood,
		8,
	)
	rod(
		[middle + 0.2, 0.27, front + 0.22],
		[middle - 0.02, 0.27, front + 0.06],
		0.035,
		'#94603f',
		wood,
		8,
	)
	box(kiln.hearth.x0, kiln.hearth.x1, 0, kiln.hearth.top, kiln.hearth.front, front, reds[2], brick)
	box(middle - 0.14, middle + 0.14, 0.04, 0.16, kiln.hearth.front - 0.02, kiln.hearth.front, iron)

	// Split logs fill the gap between the kiln and the wall, and the poker leans beside them.
	const size = 0.13
	for (let row = 0; row * size < logs.top - 0.05; row++)
		for (let i = 0; i < 5 - (row % 2); i++) {
			const x = logs.x0 + 0.07 + (row % 2) * size * 0.5 + i * size
			const y = 0.065 + row * size * 0.93
			const out = logs.front + roll(0, 0.07)
			const g = new THREE.CylinderGeometry(0.068, 0.068, back - out, 5 + Math.floor(roll(0, 3)))
			put(
				g,
				['#c98f5b', '#b67c4e', '#d6a36c'][Math.floor(roll(0, 3))],
				wood,
				[x, y, (out + back) / 2],
				[Math.PI / 2, roll(0, 3), 0],
			)
		}
	const grip = [2.71, 1.0, front - 0.04]
	rod([2.64, 0.01, front - 0.26], grip, 0.013, iron, plain, 6)
	put(new THREE.TorusGeometry(0.04, 0.011, 6, 12), iron, plain, [grip[0], grip[1] + 0.045, grip[2]])
}
