import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { figureParts } from './figure-parts.js'
import { lens } from './mochuelo.js'
import { firing } from './rosca.js'
import { skin, through } from './skin.js'

// The small chair's body: a country chair with a rush seat, fired in clay by somebody who knew the
// wooden ones well. Its posts are turned and a little bowed, honey glaze breaks pale over every
// ring, and the white of its feet was dipped on last. The one red slat has lost a corner, and the
// leg that was mended short is still bound with cord. Front is +z. chair.js says how it moves.

export const SEAT = 0.3 // the height the legs hang from
const HALF = 0.17 // from the middle to each post
const FACE = { y: -0.06, z: 0.168 }

const GLAZES = {
	honey: { deep: [0.25, 0.1, 0.09], lit: [0.64, 0.37, 0.17], thin: [0.94, 0.74, 0.43] },
	// The same honey, with the feet dipped white.
	shod: {
		deep: [0.25, 0.1, 0.09],
		lit: [0.64, 0.37, 0.17],
		thin: [0.94, 0.74, 0.43],
		line: [-0.28, 0.026, 0.95, 0.89, 0.78],
	},
	rush: { deep: [0.42, 0.32, 0.25], lit: [0.84, 0.72, 0.44], thin: [0.98, 0.91, 0.69] },
	red: { deep: [0.36, 0.05, 0.09], lit: [0.74, 0.15, 0.1], thin: [0.95, 0.55, 0.36] },
}

// How thick the glaze lies, told at every point: 0 is bare clay, 0.5 a full coat, and 1 is where it
// has run off an edge and breaks pale.
function glazedAs(geometry, thin) {
	const { position } = geometry.attributes
	const low = new Float32Array(position.count)
	const high = new Float32Array(position.count)
	for (let i = 0; i < position.count; i++) {
		const y = position.getY(i)
		const h = typeof thin === 'number' ? thin : thin(position.getX(i), y, position.getZ(i), i)
		low[i] = y - h
		high[i] = low[i] + 1
	}
	geometry.setAttribute('aLow', new THREE.BufferAttribute(low, 1))
	geometry.setAttribute('aHigh', new THREE.BufferAttribute(high, 1))
	return geometry
}

// Turned on a lathe, from the foot up, each [radius, height, glaze].
function turned(profile, sides = 14) {
	const geometry = new THREE.LatheGeometry(
		profile.map(([r, y]) => new THREE.Vector2(r, y)),
		sides,
	)
	return glazedAs(geometry, (x, y, z, i) => profile[i % profile.length][2] ?? 0.55)
}
// Push each point sideways by its height. The bow is too slight for the light to notice.
function bowed(geometry, x, z) {
	const { position } = geometry.attributes
	for (let i = 0; i < position.count; i++) {
		const y = position.getY(i)
		position.setX(i, position.getX(i) + x(y))
		position.setZ(i, position.getZ(i) + z(y))
	}
	return geometry
}

const FRONT_LEG = [
	[0, -0.3],
	[0.017, -0.3],
	[0.026, -0.291],
	[0.028, -0.279],
	[0.023, -0.264],
	[0.016, -0.25],
	[0.0155, -0.24],
	[0.024, -0.232, 0.95],
	[0.024, -0.225, 0.95],
	[0.0165, -0.217],
	[0.019, -0.19],
	[0.027, -0.15],
	[0.031, -0.118],
	[0.029, -0.095, 0.7],
	[0.019, -0.074],
	[0.026, -0.066, 0.95],
	[0.026, -0.058, 0.95],
	[0.018, -0.05],
	[0.023, -0.028],
	[0.024, 0],
	[0, 0.012],
]
// Plainer behind, where nobody was meant to look.
const BACK_LEG = [
	[0, -0.3],
	[0.016, -0.3],
	[0.024, -0.291],
	[0.025, -0.279],
	[0.02, -0.262],
	[0.0165, -0.245],
	[0.02, -0.19],
	[0.0235, -0.13],
	[0.022, -0.07],
	[0.0265, -0.06, 0.95],
	[0.0265, -0.053, 0.95],
	[0.021, -0.045],
	[0.024, 0],
	[0, 0.012],
]
const KNOB = [
	[0, -0.046],
	[0.02, -0.044],
	[0.033, -0.032],
	[0.036, -0.012],
	[0.036, 0.018],
	[0.03, 0.033, 0.75],
	[0.033, 0.042, 0.95],
	[0.029, 0.054, 0.95],
	[0.014, 0.061, 0.75],
	[0, 0.063, 0.7],
]
const UPRIGHT = [
	[0, -0.046],
	[0.02, -0.044],
	[0.033, -0.032],
	[0.036, -0.01],
	[0.034, 0.028],
	[0.024, 0.046],
	[0.029, 0.054, 0.95],
	[0.029, 0.062, 0.95],
	[0.021, 0.071],
	[0.0235, 0.11],
	[0.0215, 0.17],
	[0.0235, 0.215],
	[0.018, 0.236],
	[0.0265, 0.243, 0.95],
	[0.0265, 0.249, 0.95],
	[0.015, 0.256],
	[0.0235, 0.265],
	[0.0235, 0.273, 0.7],
	[0.013, 0.281, 0.95],
	[0, 0.283, 0.95],
]
const swept = (y) => -0.026 * Math.max(0, y / 0.27) ** 2 // how far back the back leans at a height

// A board that runs across from left to right.
const SIDES = 14
const across = (sections, count) => skin(through(sections, count), SIDES).rotateY(Math.PI / 2)
// The glaze runs thin along a board's top edge, or along its bottom edge if `way` is -1.
const edged = (i, way = 1) =>
	0.52 + 0.42 * Math.max(0, -way * Math.cos(((i % (SIDES + 1)) / SIDES) * Math.PI * 2)) ** 5

// The woven seat. Every cord comes up over its rail and runs in to the seam where it dives under
// its neighbour from the next side, so the four sides meet in a cross.
function rush() {
	const CORDS = 11
	const WIDE = 0.147
	const over = [
		[0.178, -0.024],
		[0.197, -0.018],
		[0.208, 0],
		[0.207, 0.02],
		[0.194, 0.035],
		[0.168, 0.041],
	]
	const position = []
	const uv = []
	const index = []
	const coat = []
	const ROUND = [0, 0.16, 0.5, 0.84, 1]
	for (let side = 0; side < 4; side++) {
		const [s, c] = [Math.sin((side * Math.PI) / 2), Math.cos((side * Math.PI) / 2)]
		for (let k = 0; k < CORDS; k++) {
			const first = position.length / 3
			// No two cords were twisted alike.
			const fat = 0.008 + 0.0022 * Math.sin(k * 2.3 + side * 1.7)
			const rows = over.length + 2
			for (const across of ROUND) {
				const u = WIDE * ((2 * (k + across)) / CORDS - 1)
				const swell = Math.sqrt(1 - (2 * across - 1) ** 2)
				for (let r = 0; r < rows; r++) {
					const seam = Math.abs(u)
					let d, y, away
					if (r < over.length) {
						;[d, y] = over[r]
						// Each cord stands out square to the rail it wraps.
						away = [
							[-0.3, -1],
							[0.7, -0.7],
							[1, 0],
							[0.85, 0.5],
							[0.4, 0.9],
							[0, 1],
						][r]
					} else {
						d = seam + (0.168 - seam) * (r === rows - 1 ? 0 : 0.5)
						y = 0.041 - 0.02 * (1 - (d / 0.168) ** 2)
						away = [0, 1]
					}
					const seamed = r === rows - 1 ? 0.35 : 1
					d += away[0] * fat * swell * seamed
					y += away[1] * fat * swell * seamed
					position.push(u * c + d * s, y, d * c - u * s)
					uv.push(across, r / (rows - 1))
					coat.push(0.28 + (r === rows - 1 ? 0.25 : 0.62) * swell)
				}
			}
			for (let a = 0; a < ROUND.length - 1; a++)
				for (let r = 0; r < rows - 1; r++) {
					const i = first + a * rows + r
					index.push(i, i + rows, i + 1, i + 1, i + rows, i + rows + 1)
				}
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	geometry.setIndex(index)
	geometry.computeVertexNormals()
	return glazedAs(geometry, (x, y, z, i) => coat[i])
}

// The front rail, which is its face: fuller in the middle, with the lower edge cut in a shallow bow.
function face() {
	return glazedAs(
		across(
			[
				{ z: -0.16, x: 0, y: 0.002, w: 0.014, up: 0.03, down: 0.026 },
				{ z: -0.11, x: -0.006, y: 0, w: 0.02, up: 0.034, down: 0.037 },
				{ z: -0.055, x: -0.011, y: 0, w: 0.024, up: 0.036, down: 0.041 },
				{ z: 0, x: -0.01, y: 0, w: 0.022, up: 0.036, down: 0.032 },
				{ z: 0.055, x: -0.011, y: 0, w: 0.024, up: 0.036, down: 0.041 },
				{ z: 0.11, x: -0.006, y: 0, w: 0.02, up: 0.034, down: 0.037 },
				{ z: 0.16, x: 0, y: 0.002, w: 0.014, up: 0.03, down: 0.026 },
			],
			19,
		),
		(x, y, z, i) => edged(i, -1),
	).translate(0, FACE.y, FACE.z)
}
// A heavy lid over each eye, like the swelling round a knot.
function lid(side) {
	const shell = new THREE.SphereGeometry(0.0275, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.42)
	return glazedAs(shell, (x, y) => (y < 0.011 ? 0.95 : 0.5))
		.scale(1.08, 0.95, 0.72)
		.rotateX(-0.16)
		.rotateZ(side * -0.16)
		.translate(side * 0.062, FACE.y + 0.004, FACE.z + 0.03)
}

// The yoke across the top, worn lower where hands have taken it.
function yoke() {
	return glazedAs(
		across(
			[
				{ z: -0.172, y: -0.006, w: 0.012, up: 0.017 },
				{ z: -0.12, x: 0.008, y: 0.002, w: 0.0155, up: 0.025 },
				{ z: -0.05, x: 0.017, y: 0.009, w: 0.0165, up: 0.025, down: 0.029 },
				{ z: 0.02, x: 0.019, y: 0.006, w: 0.0165, up: 0.022, down: 0.029 },
				{ z: 0.1, x: 0.01, y: 0.004, w: 0.016, up: 0.027, down: 0.026 },
				{ z: 0.172, y: -0.006, w: 0.012, up: 0.017 },
			],
			16,
		),
		(x, y, z, i) => edged(i),
	)
		.rotateZ(0.04)
		.translate(0, 0.205, -HALF - 0.006 + swept(0.205))
}
// The red slat. Where its corner broke away the clay was never glazed again.
function slat() {
	const bare = (x, y) => x > 0.088 && y > 0.004
	return glazedAs(
		across(
			[
				{ z: -0.168, y: 0, w: 0.008, up: 0.024 },
				{ z: -0.12, x: 0.006, y: 0, w: 0.0105, up: 0.033 },
				{ z: -0.04, x: 0.014, y: 0, w: 0.0115, up: 0.037 },
				{ z: 0.04, x: 0.014, y: 0, w: 0.0115, up: 0.037 },
				{ z: 0.088, x: 0.01, y: 0, w: 0.011, up: 0.035 },
				{ z: 0.098, x: 0.008, y: 0, w: 0.0105, up: 0.018, down: 0.034 },
				{ z: 0.125, x: 0.006, y: 0, w: 0.01, up: 0.007, down: 0.032 },
				{ z: 0.168, y: 0, w: 0.008, up: 0.004, down: 0.024 },
			],
			29,
		),
		(x, y, z, i) => (bare(x, y) ? 0 : edged(i)),
	).translate(0, 0.128, -HALF - 0.004 + swept(0.128))
}

export function chairBody() {
	const { own, material, part, dispose } = figureParts()
	const light = material('driftwood').uniforms.uLightDir
	const coats = {}
	// Everything of one glaze is a single mesh, with its coat lying over it.
	const glazed = (pieces, name, biscuit, parent) => {
		const whole = mergeGeometries(pieces)
		for (const piece of pieces) piece.dispose()
		const mesh = part(whole, biscuit, parent)
		const coat = new THREE.Mesh(whole, (coats[name] ??= own(firing(GLAZES[name], light))))
		coat.layers.set(FORWARD_LAYER)
		mesh.add(coat)
		return mesh
	}

	const root = new THREE.Group()
	root.name = 'chair'
	// Everything above the legs, so it can lean and bob on them.
	const body = new THREE.Group()
	body.position.y = SEAT
	root.add(body)

	const frame = [
		glazedAs(new THREE.BoxGeometry(0.34, 0.036, 0.34), 0.4).translate(0, -0.002, 0),
		face(),
		yoke(),
	]
	for (const side of [-1, 1]) {
		frame.push(
			turned(KNOB).translate(side * HALF, 0, HALF),
			bowed(turned(UPRIGHT), (y) => side * 0.012 * Math.sin((y / 0.28) * Math.PI), swept).translate(
				side * HALF,
				0,
				-HALF,
			),
			lid(side),
		)
	}
	glazed(frame, 'honey', 'driftwood', body)
	glazed([rush()], 'rush', 'sand', body)
	glazed([slat()], 'red', 'sand', body)

	// Under the lids, two dark knots with the sky in them.
	const eyes = (r, depth, x, y, z, role, flat) =>
		part(
			mergeGeometries(
				[-1, 1].map((side) =>
					lens(r, depth)
						.translate(x, y, z)
						.rotateX(-0.4)
						.translate(side * 0.062, FACE.y, FACE.z + 0.032),
				),
			),
			role,
			body,
			0,
			0,
			0,
			flat,
		)
	eyes(0.022, 0.016, 0, 0, 0, 'cream', false)
	eyes(0.0178, 0.019, 0, -0.001, 0.005, 'ink', true)
	eyes(0.0055, 0.006, -0.006, 0.005, 0.0145, 'cream', true)

	// Four legs, hinged under the seat's corners so they can swing.
	const legs = []
	for (const [sx, sz] of [
		[-1, 1],
		[1, 1],
		[1, -1],
		[-1, -1],
	]) {
		const hinge = new THREE.Group()
		hinge.position.set(sx * HALF, SEAT, sz * HALF)
		// Bowed out at the knee and again at the foot, as green wood dries.
		const bow = (way, much) => (y) =>
			way * much * (Math.sin((-y / 0.3) * Math.PI * 1.5) * 0.5 + (y / 0.3) ** 2)
		const leg = bowed(turned(sz > 0 ? FRONT_LEG : BACK_LEG), bow(sx, 0.01), bow(sz, 0.007))
		// One back leg was mended short; the chair has leant on it ever since.
		const mended = sx > 0 && sz < 0
		if (mended) {
			bowed(
				leg,
				(y) => (y < -0.15 ? -0.006 : 0),
				(y) => (y < -0.15 ? 0.005 : 0),
			)
			hinge.scale.y = 0.29 / 0.3
			const cord = [-0.172, -0.16, -0.148, -0.136, -0.124].map((y, i) =>
				glazedAs(new THREE.TorusGeometry(0.0235, 0.0068, 5, 12), 0.75)
					.rotateX(Math.PI / 2 + 0.12 * Math.sin(i * 2))
					.translate(0.002, y, 0),
			)
			glazed(cord, 'rush', 'sand', hinge)
		}
		glazed([leg], 'shod', 'driftwood', hinge)
		root.add(hinge)
		legs.push(hinge)
	}
	const shadow = part(new THREE.CircleGeometry(0.3, 24), 'courtShade', root, 0, 0.02, 0, true)
	shadow.rotation.x = -Math.PI / 2
	return { root, body, legs, dispose }
}
