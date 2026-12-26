import * as THREE from 'three'
import { clayColors } from './light.js'

const cobalt = '#215090'
const ivory = clayColors.porcelain

// A succession of cuts across a plume, from its right edge to its left as we
// travel along it. Roll the two edges back into the wall, leaving a broad ridge.
// Each cut is [right X, Y, left X, Y, height above the face], in metres.
function plume(cuts, steps = 3) {
	const rail = (i) =>
		new THREE.CatmullRomCurve3(
			cuts.map((c) => new THREE.Vector3(c[i], c[i + 1], c[4])),
			false,
			'catmullrom',
		).getPoints((cuts.length - 1) * steps)
	const right = rail(0)
	const left = rail(2)
	const roll = [
		[0, 0],
		[0.055, 0.76],
		[0.18, 0.89],
		[0.5, 1],
		[0.82, 0.89],
		[0.945, 0.76],
		[1, 0],
	]
	const vertices = []
	const faces = []
	for (const [i, a] of right.entries()) {
		const b = left[i]
		for (const [u, h] of roll) {
			const n = vertices.length / 3
			const prev = n - roll.length
			if (i && u) faces.push(prev - 1, n - 1, prev, prev, n - 1, n)
			vertices.push(a.x + u * (b.x - a.x), a.y + u * (b.y - a.y), h * (a.z + 0.01) - 0.01)
		}
	}
	const g = new THREE.BufferGeometry()
	g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
	g.setIndex(faces)
	g.computeVertexNormals()
	return g.toNonIndexed()
}

// The west pier, in metres from the middle of its opening. The long back
// turns at the spring of the arch and curls up beside the pair of lights.
function heron(lay) {
	lay(
		plume(
			[
				[2.62, 0, 1.6, 0, 0],
				[2.18, 2.85, 1.56, 2.85, 0.07],
				[2.33, 5.3, 1.52, 5.3, 0.086],
				[2.73, 6.85, 1.52, 6.7, 0.094],
				[2.52, 8.19, 1.29, 7.51, 0.101],
				[1.65, 9.17, 0.75, 8.03, 0.109],
				[0.35, 9.58, 0.06, 8.27, 0.109],
				[-0.89, 9.54, -0.97, 8.35, 0.098],
				[-1.79, 9.82, -2.05, 8.86, 0.082],
				[-2.15, 10.77, -2.64, 10.24, 0.078],
				[-2.13, 12.21, -2.63, 12.1, 0.066],
				[-1.97, 13.45, -2, 13.46, 0.008],
			],
			4,
		),
		ivory,
	)

	// The primaries follow the splay of the pier, one laid over the next.
	for (const cuts of [
		[
			[-2.82, 0, -3.76, 0, 0],
			[-2.28, 1.1, -3.33, 1.1, 0.07],
			[-1.57, 3.63, -2.62, 3.42, 0.086],
			[-1.56, 5.79, -1.59, 5.75, 0.008],
		],
		[
			[-1.53, 0, -2.64, 0, 0],
			[-1.53, 1.51, -2.22, 1.3, 0.062],
			[-1.5, 3.39, -1.53, 3.39, 0.008],
		],
		[
			[-3.4, 1.15, -3.42, 1.17, 0.016],
			[-2.35, 2.85, -2.96, 2.71, 0.09],
			[-1.56, 4.93, -2.54, 4.63, 0.101],
			[-1.52, 6.75, -1.79, 6.64, 0.062],
			[-1.44, 7.32, -1.47, 7.32, 0.016],
		],
		[
			[-2.93, 3.8, -2.95, 3.82, 0.008],
			[-2.06, 5.02, -2.71, 4.97, 0.098],
			[-1.49, 6.61, -2.44, 6.21, 0.109],
			[-1.11, 7.72, -1.69, 7.63, 0.082],
			[-0.71, 8.18, -0.74, 8.2, 0.023],
		],
		[
			[-2.75, 5.62, -2.77, 5.63, 0.016],
			[-1.91, 6.71, -2.51, 6.73, 0.105],
			[-1.19, 7.7, -1.92, 7.97, 0.113],
			[-0.17, 8.21, -0.81, 8.68, 0.121],
			[0.44, 8.25, 0.4, 8.31, 0.016],
		],
		[
			[-2.69, 7.17, -2.71, 7.2, 0.008],
			[-1.8, 7.92, -2.27, 8.13, 0.113],
			[-0.6, 8.16, -1.19, 8.78, 0.133],
			[0.49, 8.25, -0.05, 8.75, 0.125],
			[0.96, 7.96, 0.97, 8, 0.008],
		],
	])
		lay(plume(cuts), ivory)

	// The two blades of the bill meet under the eye.
	lay(
		plume([
			[0.46, 9.11, -0.29, 9.11, 0.078],
			[0.52, 9.83, -0.05, 10.03, 0.101],
			[0.84, 10.16, 0.15, 10.8, 0.109],
			[1.23, 10.24, 0.74, 11.24, 0.115],
			[1.59, 10.28, 1.37, 10.84, 0.109],
			[2.26, 10.05, 2.09, 10.35, 0.082],
			[2.58, 9.86, 2.59, 9.88, 0],
		]),
		ivory,
	)
	lay(
		plume([
			[1.22, 10.53, 1.21, 10.56, 0.09],
			[1.71, 10.39, 1.53, 10.79, 0.139],
			[2.26, 10.11, 2.11, 10.43, 0.116],
			[2.59, 9.86, 2.6, 9.9, 0.008],
		]),
		ivory,
	)
	lay(
		plume([
			[0.02, 10.35, 0.01, 10.36, 0.051],
			[0.58, 10.86, 0.49, 11.22, 0.129],
			[1.22, 10.85, 1.16, 11.33, 0.148],
			[1.61, 10.69, 1.62, 10.74, 0.051],
		]),
		ivory,
	)
	const eye = (x, y, z, r, color) =>
		lay(
			new THREE.SphereGeometry(r, 10, 6).scale(1, 0.8, 0.63).translate(x, y, z).toNonIndexed(),
			color,
		)
	eye(1.09, 10.76, 0.092, 0.127, cobalt)
	eye(1.14, 10.75, 0.164, 0.061, ivory)
	lay(
		plume([
			[0.23, 13.54, 0.21, 13.56, 0],
			[0.94, 13.88, 0.74, 14.19, 0.074],
			[1.88, 14.15, 1.61, 14.46, 0.078],
			[2.4, 14.54, 2.39, 14.57, 0.016],
		]),
		ivory,
	)
}

function fan(lay, [, , radius, spring]) {
	const rim = radius + 0.3
	const width = 0.115
	lay(
		new THREE.RingGeometry(rim, rim + width, 54, 1, 0, Math.PI)
			.translate(0, spring, 0.012)
			.toNonIndexed(),
		ivory,
	)
	for (const s of [-1, 1])
		lay(
			new THREE.PlaneGeometry(width, spring)
				.translate(s * (rim + width / 2), spring / 2, 0.012)
				.toNonIndexed(),
			ivory,
		)

	// A fan of shorter feathers unfurls over the teal arch.
	for (const side of [-1, 1]) {
		for (let i = 0; i < 6; i++) {
			const angle = 0.015 + 0.162 * i
			const length = [1.47, 1.53, 1.77, 2.13, 1.67, 1.12][i]
			const cuts = [
				[0.1, 0, -0.1, 0, 0],
				[0.25, length * 0.47, -0.15, length * 0.47, 0.072],
				[0.47, length * 0.87, 0.02, length * 0.87, 0.096],
				[0.49, length * 0.95, 0.26, length * 0.966, 0.059],
				[0.5, length, 0.47, length * 1.01, 0],
			]
			const blade = plume(side > 0 ? cuts : cuts.map(([a, b, c, d, h]) => [-c, d, -a, b, h]), 2)
			blade
				.translate(0, rim + 0.13, 0)
				.rotateZ(-angle * side)
				.translate(0, spring, 0)
			lay(blade, '#b8dcd1')
		}
	}
}

// The primaries sweep in from the kerbs, leaving the middle of the span bare.
function causeway(add, x, z) {
	const feathers = [
		[
			clayColors.oxide,
			[
				[3.4, 2.4, 3.38, 2.4, 0],
				[3.4, 3.6, 2.93, 3.48, 0.04],
				[3.27, 4.77, 2.76, 4.61, 0.034],
				[2.62, 5.76, 2.6, 5.75, 0],
			],
		],
		[
			'#3d817c',
			[
				[3.4, 1.21, 3.39, 1.19, 0],
				[3.26, 2.51, 2.59, 2.27, 0.037],
				[2.75, 3.72, 2.07, 3.45, 0.043],
				[2.46, 4.65, 1.98, 4.47, 0.031],
				[1.83, 5.48, 1.81, 5.48, 0],
			],
		],
		[
			ivory,
			[
				[3.4, 0.14, 3.39, 0.13, 0],
				[3.22, 1.15, 2.63, 0.95, 0.033],
				[2.18, 2.48, 1.56, 2.18, 0.044],
				[1.76, 3.46, 1.31, 3.25, 0.03],
				[1.1, 4.36, 1.08, 4.35, 0],
			],
		],
	]
	for (const [tint, cuts] of feathers) {
		for (const side of [-1, 1]) {
			const blade = side > 0 ? cuts : cuts.map(([a, b, c, d, h]) => [-c, d, -a, b, h])
			for (const start of [12, 6, 0, -6]) {
				add(
					plume(blade)
						.rotateX(-Math.PI / 2)
						.translate(x, 0, z + start),
					tint,
				)
			}
		}
	}
}

export function carveGate({ x, z, d, openings, carving }, add) {
	if (carving === 'causeway') return causeway(add, x, z)
	const lay = (g, tint) => add(g.translate(x, 0, z + d / 2), tint)
	if (carving === 'fan') return fan(lay, openings[0])
	if (carving === 'heron') heron(lay)
}
