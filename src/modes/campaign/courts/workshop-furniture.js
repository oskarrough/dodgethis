import * as THREE from 'three'
import { KIND, lamps } from './workshop-light.js'
import { dice } from './workshop-parts.js'
import { potter } from './workshop-pots.js'
import { corner, drying, farBench, ledge, nook, radiator, room, table } from './workshop.js'

const { wood, plain, worn, bulb } = KIND
const timber = '#d59a62'
const top = '#e6cbaa'
const painted = '#d9c9bd'
const iron = '#5b5364'

// Tables, shelves and all that stands on them. Nobody has tidied for a while.
export function furnish(still) {
	const { box, rod, bent, put } = still
	const roll = dice(41)
	const pots = potter(still, roll)

	function trestle({ x0, x1, z0, z1, top: high }, shelf) {
		box(x0, x1, high - 0.07, high, z0, z1, top, wood)
		for (const x of [x0 + 0.08, x1 - 0.08])
			for (const z of [z0 + 0.08, z1 - 0.08])
				box(x - 0.05, x + 0.05, 0, high - 0.07, z - 0.05, z + 0.05, timber, wood)
		if (shelf) box(x0 + 0.04, x1 - 0.04, shelf - 0.03, shelf, z0 + 0.04, z1 - 0.04, timber, wood)
	}

	// The heavy table under the small window, with the round boards beneath it.
	trestle(table, 0.1)
	for (const [z, r, n] of [
		[-4.55, 0.2, 13],
		[-4.08, 0.21, 9],
		[-3.62, 0.19, 14],
		[-3.2, 0.18, 7],
	])
		pots.boards([-2.86 + roll(-0.04, 0.04), 0.1, z], r, n)
	pots.boards([-3.02, table.top, -4.6], 0.2, 2)
	pots.nest([-3.02, table.top + 0.06, -4.6], 0.15, 3)
	const lump = new THREE.IcosahedronGeometry(0.15, 1).scale(1.2, 0.75, 1)
	put(lump, '#b98f79', plain, [-2.8, table.top + 0.09, -3.95])
	pots.brushes([-3.2, table.top, -3.75], 9)
	pots.bowl([-2.72, table.top, -4.32], 0.09)
	rod([-2.72, table.top + 0.012, -3.7], [-2.86, table.top + 0.012, -3.42], 0.012, '#5f8f86', plain)
	pots.jar([-3.1, table.top, -3.2], 0.13, 0.32, '#8a4f3c')
	pots.mug([-2.75, table.top, -3.12])

	// A matching pair on little shelves either side of the small window.
	for (const [z, y] of [
		[room.side.z1 + 0.4, 1.15],
		[room.side.z0 - 0.4, 1.26],
	]) {
		box(room.x0, room.x0 + 0.47, y - 0.05, y, z - 0.29, z + 0.29, timber, wood)
		rod([room.x0, y - 0.27, z], [room.x0 + 0.36, y - 0.04, z], 0.03, timber, wood)
		pots.twin([room.x0 + 0.23, y, z])
	}

	// The far bench, and over it the white shelf in the corner, full to the top.
	trestle(farBench, 0.14)
	pots.clutter([-3.25, 0.14, -6.55], [-2.15, 0.14, -6.55], 0.3)
	pots.tin([-2.85, farBench.top, -6.5], 0.42, 0.05, 0.3, '#c9b29c')
	pots.brushes([-2.35, farBench.top, -6.6], 6)
	const { x0, x1, z1, levels } = corner
	for (const x of [x0, x1 - 0.035])
		box(x, x + 0.035, levels[0] - 0.03, levels.at(-1) + 0.03, room.north, z1, painted, worn)
	for (const [i, y] of levels.entries()) {
		box(x0, x1, y - 0.025, y, room.north, z1, painted, worn)
		const gap = (levels[i + 1] ?? y + 0.4) - y
		pots.clutter([x0 + 0.02, y, -6.74], [x1 - 0.02, y, -6.74], gap, 1, levels[i + 1] ? 0 : 0.5)
	}

	// A radiator, with a tray put on it to dry and forgotten.
	for (let x = radiator.x0 + 0.05; x < radiator.x1; x += 0.095)
		box(x, x + 0.065, 0.08, radiator.top - 0.03, room.north + 0.03, radiator.z1, painted, worn)
	box(radiator.x0 + 0.02, radiator.x1, 0.13, 0.18, room.north + 0.05, radiator.z1 - 0.03, painted)
	put(
		new THREE.BoxGeometry(0.42, 0.3, 0.025),
		'#e6d3bd',
		plain,
		[-1.6, radiator.top + 0.12, -6.8],
		[-0.25, 0, 0.03],
	)
	for (const [x, y, r, rim, middle] of [
		[-2.2, 2.0, 0.15, '#4d4a5e', '#5d5a70'],
		[-1.8, 1.88, 0.19, '#c7a06a', '#ead9c4'],
		[-1.42, 2.13, 0.14, '#b8694a', '#e2cfae'],
	])
		pots.plate([x, y, room.north + 0.02], r, rim, middle, true)
	for (const [y, z, r, rim, middle] of [
		[2.15, -5.45, 0.2, '#6f7f9a', '#d9d2c8'],
		[1.72, -5.85, 0.14, '#8a4f3c', '#c98f6c'],
		[2.1, -2.75, 0.17, '#7d8f7a', '#e6d3bd'],
	])
		pots.plate([room.x0 + 0.02, y, z], r, rim, middle, false)

	// The board across the big window: brushes, a jar or two, and room for the good bowl.
	box(ledge.x0, ledge.x1, ledge.top - 0.04, ledge.top, room.north, ledge.z1, '#c9925f', wood)
	for (const x of [-0.95, -0.72, 0.1, 0.42])
		pots.brushes([x, ledge.top, -6.78], Math.floor(roll(4, 9)))
	pots.jar([-0.3, ledge.top, -6.79], 0.08, 0.2)
	pots.mug([2.6, ledge.top, -6.78])

	// The drying shelves by the kiln, floor to ceiling, and what waits on them for the fire.
	const { x0: d0, z0: near, z1: far, levels: racks } = drying
	for (const z of [near + 0.03, (near + far) / 2, far - 0.03])
		for (const x of [d0 + 0.03, room.x1 - 0.04])
			box(x - 0.025, x + 0.025, 0, 2.6, z - 0.025, z + 0.025, timber, wood)
	for (const [i, y] of racks.entries()) {
		box(d0, room.x1 - 0.01, y - 0.03, y, near, far, top, wood)
		const x = (d0 + room.x1) / 2
		const gap = (racks[i + 1] ?? y + 0.5) - y
		if (i === 0 || i > 2)
			pots.clutter([x, y, near + 0.06], [x, y, far - 0.05], gap, 1.35, racks[i + 1] ? 0 : 0.5)
		else
			for (let z = near + 0.19; z < far - 0.14; z += roll(0.29, 0.33))
				if (roll() < 0.9)
					pots.nest(
						[x + roll(-0.03, 0.03), y, z],
						roll(0.13, 0.16),
						Math.floor(roll(1, 5)),
						'#d9b79c',
					)
	}

	// The nook to the left of the door: a small table, one shelf, and the apron on its hook.
	trestle({ ...nook, z0: nook.z0, z1: nook.z1 }, 0.12)
	pots.boards([-3.0, 0.12, -0.64], 0.2, 8)
	pots.tin([-2.4, 0.12, -0.64], 0.34, 0.24, 0.3, '#a56c43')
	pots.jar([-3.05, nook.top, -0.62], 0.15, 0.38, '#6f7f9a')
	pots.nest([-2.55, nook.top, -0.66], 0.15, 4)
	pots.mug([-2.2, nook.top, -0.55])
	box(nook.x0, nook.x1 - 0.1, 1.37, 1.4, room.south - 0.27, room.south, timber, wood)
	pots.clutter([nook.x0 + 0.03, 1.4, -0.5], [nook.x1 - 0.13, 1.4, -0.5], 0.32)
	apron(still, [-1.42, 1.62, room.south - 0.04])

	// Two shades on one long cable, slung from hook to hook and sagging between them.
	const [a, b] = lamps
	const roof = room.ceiling - 0.03
	const hooks = [
		[room.x0 + 0.02, 2.75, -5.2],
		[b[0], roof, b[2]],
		[a[0], roof, a[2]],
		[room.x1 - 0.02, 3.0, -4.6],
	]
	for (let i = 0; i < hooks.length - 1; i++) {
		const [p, q] = [hooks[i], hooks[i + 1]]
		const sag = [0.4, 0.62, 0.35][i]
		const line = [0, 0.25, 0.5, 0.75, 1].map((k) => [
			p[0] + (q[0] - p[0]) * k,
			p[1] + (q[1] - p[1]) * k - sag * 4 * k * (1 - k),
			p[2] + (q[2] - p[2]) * k,
		])
		bent(line, 0.011, iron, plain, 26, 5)
	}
	for (const at of hooks) put(new THREE.SphereGeometry(0.03, 7, 5), iron, plain, at)
	for (const [i, [x, y, z]] of [a, b].entries()) {
		rod([x, y + 0.2, z], [x, roof, z], 0.009, iron, plain, 5)
		const tint = i ? '#d9a13f' : '#e6d9cc'
		const shade = [
			[0.23, 0],
			[0.225, 0.03],
			[0.1, 0.14],
			[0.05, 0.17],
			[0.045, 0.24],
			[0, 0.24],
		]
		still.turned(shade, tint, [x, y, z], 22, KIND.shade)
		still.turned([...shade].reverse(), '#f3e6cf', [x, y - 0.004, z], 22, KIND.shade)
		put(new THREE.SphereGeometry(0.055, 10, 8), '#fff0cc', bulb, [x, y + 0.03, z])
	}
}

// Hung by its neck loop: a narrow bib, then the skirt, with the strings hanging down.
function apron({ put, rod, bent }, [x, y, z]) {
	const cloth = new THREE.PlaneGeometry(1, 0.86, 14, 16)
	const { position } = cloth.attributes
	for (let i = 0; i < position.count; i++) {
		const down = 0.5 - position.getY(i) / 0.86
		const across = position.getX(i)
		const wide =
			down < 0.32
				? 0.2 + 0.07 * down
				: THREE.MathUtils.lerp(0.22, 0.42, Math.min(1, (down - 0.32) * 5))
		const fold = 0.022 * (1 + Math.sin(across * 17 + down)) * (0.3 + down)
		position.setXYZ(i, across * wide, position.getY(i) - 0.03 * across * down, 0.015 + fold)
	}
	cloth.computeVertexNormals()
	put(cloth, '#6d7a55', plain, [x, y - 0.6, z], [0, Math.PI, 0])
	const neck = y - 0.17
	bent(
		[
			[x - 0.09, neck, z - 0.02],
			[x - 0.03, y - 0.02, z - 0.03],
			[x + 0.03, y - 0.02, z - 0.03],
			[x + 0.09, neck, z - 0.02],
		],
		0.007,
		'#55603f',
	)
	for (const side of [-1, 1])
		bent(
			[
				[x + side * 0.19, y - 0.52, z - 0.03],
				[x + side * 0.23, y - 0.72, z - 0.03],
				[x + side * 0.2, y - 0.98, z - 0.03],
			],
			0.006,
			'#55603f',
		)
	rod([x, y - 0.03, z + 0.04], [x, y, z - 0.07], 0.012, iron)
}
