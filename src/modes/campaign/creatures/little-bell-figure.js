import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { figureParts } from './figure-parts.js'
import { lens } from './mochuelo.js'
import { fired, firing } from './rosca.js'
import { skin } from './skin.js'

// The little bell's body: one of Carillon's made small, cast thin and hollow and dipped in a brown
// glaze that breaks amber over every edge. Two pale bands run round it, a worn sun is cast on its
// back (the side you see when it hides), and it has two eyes where its master has a slit and two feet.
// little-bell.js says how all of it moves.

export const CROWN = 0.66 // the height it swings from
export const FOOT = { x: 0.11, y: 0, z: 0.05 }
const TONGUE = 0.14 // the height the clapper hangs from
const SIDES = 28

const GLAZES = {
	tenmoku: { deep: [0.1, 0.04, 0.055], lit: [0.44, 0.2, 0.1], thin: [0.84, 0.55, 0.27] },
	slip: { deep: [0.4, 0.33, 0.33], lit: [0.8, 0.69, 0.48], thin: [0.93, 0.84, 0.64] },
}

// The outside of the wall from the lip up, each [radius, height].
const WALL = [
	[0.288, 0.066],
	[0.304, 0.072],
	[0.311, 0.088],
	[0.305, 0.108],
	[0.285, 0.136],
	[0.262, 0.17],
	[0.238, 0.215],
	[0.219, 0.265],
	[0.205, 0.32],
	[0.195, 0.375],
	[0.186, 0.42],
	[0.172, 0.457],
	[0.146, 0.487],
	[0.108, 0.507],
	[0.06, 0.517],
	[0, 0.52],
]
const INSIDE = [
	[0, 0.45],
	[0.12, 0.435],
	[0.162, 0.38],
	[0.18, 0.28],
	[0.212, 0.19],
	[0.262, 0.11],
	[0.288, 0.066],
]

const lathe = (profile, sides = SIDES) =>
	new THREE.LatheGeometry(
		profile.map(([r, y]) => new THREE.Vector2(r, y)),
		sides,
	)

// Glazed as part of something that runs from `low` to `high`: the glaze pools low down and breaks
// pale near the top.
function dipped(geometry, low, high) {
	fired(geometry)
	geometry.attributes.aLow.array.fill(low)
	geometry.attributes.aHigh.array.fill(high)
	return geometry
}

// How far out the wall stands at a height, and how far it leans back there.
function wallAt(y) {
	const i = Math.max(
		1,
		WALL.findIndex(([, high]) => high >= y),
	)
	const [[r0, y0], [r1, y1]] = [WALL[i - 1], WALL[i]]
	return {
		r: r0 + ((r1 - r0) * (y - y0)) / (y1 - y0),
		lean: Math.atan2(r0 - r1, y1 - y0),
	}
}
// Lay a piece that faces +z on the wall, so far round from the face.
function laid(geometry, round, y, out = 0) {
	const { r, lean } = wallAt(y)
	return geometry
		.rotateX(-lean)
		.translate(0, y, r + out)
		.rotateY(round)
}
// A rounded band round the wall.
function band(y, half, out) {
	const low = wallAt(y - half).r
	const high = wallAt(y + half).r
	const middle = (low + high) / 2
	return lathe([
		[low - 0.006, y - half],
		[low + out * 0.7, y - half * 0.72],
		[middle + out, y],
		[high + out * 0.7, y + half * 0.72],
		[high - 0.006, y + half],
	])
}

export function bellFigure() {
	const { own, material, part, dispose } = figureParts()
	const light = material('driftwood').uniforms.uLightDir
	const coats = {}
	// Everything of one glaze is a single mesh, with its coat lying over it.
	const glazed = (pieces, name, biscuit, parent, x = 0, y = 0, z = 0) => {
		const whole = mergeGeometries(pieces)
		for (const piece of pieces) piece.dispose()
		const mesh = part(whole, biscuit, parent, x, y, z)
		const coat = new THREE.Mesh(whole, (coats[name] ??= own(firing(GLAZES[name], light))))
		coat.layers.set(FORWARD_LAYER)
		mesh.add(coat)
		return mesh
	}

	const root = new THREE.Group()
	root.name = 'little-bell'
	const body = new THREE.Group()
	body.position.y = CROWN
	root.add(body)

	// The loop it once hung by stands on a small collar, thicker at the foot where it was cast on.
	const loop = new THREE.TorusGeometry(0.06, 0.021, 10, 28)
	const { position } = loop.attributes
	for (let i = 0; i < position.count; i++) {
		const wide = 1 + 0.35 * Math.max(0, -position.getY(i) / 0.08)
		position.setXYZ(i, position.getX(i), position.getY(i) * 1.06, position.getZ(i) * wide)
	}
	loop.computeVertexNormals()
	glazed([dipped(lathe(WALL), -0.1, 0.52), ...sun()], 'tenmoku', 'driftwood', body, 0, -CROWN)
	part(lathe(INSIDE), 'ink', body, 0, -CROWN)
	glazed(
		[
			band(0.162, 0.014, 0.011),
			band(0.428, 0.011, 0.009),
			lathe([
				[0.088, 0.506],
				[0.086, 0.522],
				[0.07, 0.532],
				[0, 0.536],
			]),
			loop.translate(0, 0.592, 0),
		].map(fired),
		'slip',
		'sand',
		body,
		0,
		-CROWN,
	)

	const clapper = new THREE.Group()
	clapper.position.y = TONGUE - CROWN
	body.add(clapper)
	part(
		lathe(
			[
				[0, -0.112],
				[0.03, -0.106],
				[0.048, -0.086],
				[0.05, -0.066],
				[0.036, -0.044],
				[0.016, -0.028],
				[0.012, 0.06],
				[0, 0.06],
			],
			16,
		),
		'ink',
		clapper,
	)

	// Tall dark beads, each in a thin pale rim with the sky caught in it. A blink flattens all three.
	const eyes = [-1, 1].map((side) => {
		const eye = new THREE.Group()
		const at = wallAt(0.325)
		const round = side * 0.37
		eye.position.set(
			Math.sin(round) * (at.r + 0.002),
			0.325 - CROWN,
			Math.cos(round) * (at.r + 0.002),
		)
		eye.rotation.set(-at.lean, round, 0, 'YXZ')
		part(lens(0.036, 0.018).scale(1, 1.5, 1), 'cream', eye)
		part(lens(0.028, 0.024).scale(1, 1.58, 1), 'ink', eye, 0, 0, 0.005, true)
		part(lens(0.0085, 0.008), 'cream', eye, -0.009, 0.02, 0.016, true)
		body.add(eye)
		return eye
	})

	// Blunt little shoes with a turned cuff, which keep to the floor when the rest of it hops.
	const feet = [-1, 1].map((side) =>
		part(
			mergeGeometries([
				skin(
					[
						{ z: -0.062, y: 0.026, w: 0.02, up: 0.014 },
						{ z: -0.05, y: 0.029, w: 0.035, up: 0.026 },
						{ z: -0.01, y: 0.029, w: 0.041, up: 0.028 },
						{ z: 0.04, y: 0.027, w: 0.049, up: 0.026 },
						{ z: 0.072, y: 0.024, w: 0.044, up: 0.022 },
						{ z: 0.09, y: 0.021, w: 0.025, up: 0.014 },
					],
					12,
				),
				lathe(
					[
						[0.03, 0.045],
						[0.037, 0.056],
						[0.034, 0.067],
						[0, 0.071],
					],
					12,
				).translate(0, 0, -0.022),
			]),
			'ink',
			root,
			side * FOOT.x,
			FOOT.y,
			FOOT.z,
		),
	)
	const shadow = part(new THREE.CircleGeometry(0.3, 24), 'courtShade', root, 0, 0.022, 0, true)
	shadow.rotation.x = -Math.PI / 2

	return { root, body, clapper, eyes, feet, shadow, part, dispose }
}

// The old choir's mark: a boss and nine short rays, worn round.
function sun() {
	const middle = 0.3
	const rays = Array.from({ length: 9 }, (_, i) => {
		const a = (i / 9) * Math.PI * 2
		return lens(0.0085, 0.012).scale(1, 1.9, 1).translate(0, 0.061, 0).rotateZ(a)
	})
	return [lens(0.034, 0.018), ...rays].map((piece) => {
		// Wrap each round the wall, or the outer rays would stand clear of it.
		const { position } = piece.attributes
		for (let i = 0; i < position.count; i++) {
			const x = position.getX(i)
			position.setZ(i, position.getZ(i) - (x * x) / (2 * wallAt(middle).r))
		}
		piece.computeVertexNormals()
		return dipped(laid(piece, Math.PI, middle, 0.001), 0, 0.34)
	})
}
