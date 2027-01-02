import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { thrown } from '../../../core/creatures/jar-clay.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { figureParts } from './figure-parts.js'
import { clamp } from './motion.js'
import { fired, firing } from './rosca.js'
import { smooth } from './skin.js'

// The bodies of the doorkeeper and his three little ones: round pots of one red clay under a honey glaze, their
// lips dipped in thick white that ran down the shoulder before it set, each in runs of its own. The eyelids are
// clay and slide over a white ball, and the handles are arms with a white fist. doorkeeper.js says how they feel.

export const TALL = 0.82
const { sin, cos, min, max, abs, sqrt, tan } = Math
const SIDES = 36
const ROUND = 76 // columns round the white, close enough to draw a run
const BENDS = 14 // along an arm
const ROUNDS = 12 // and round it
const FACE = 0.455 // the height of the eyes
const EYE = { across: 0.108, w: 0.06, h: 0.053, proud: 0.018 }

const GLAZES = {
	honey: { deep: [0.33, 0.12, 0.1], lit: [0.8, 0.43, 0.25], thin: [0.96, 0.7, 0.42], turned: 0.07 },
	white: { deep: [0.62, 0.55, 0.58], lit: [0.97, 0.93, 0.83], thin: [1, 0.98, 0.92] },
}

// The outside of the wall, foot to neck, and then over the lip and down the throat: [radius, height].
const WALL = [
	[0, 0.012],
	[0.11, 0.01],
	[0.135, 0],
	[0.157, 0.004],
	[0.162, 0.03],
	[0.18, 0.06],
	[0.236, 0.14],
	[0.276, 0.235],
	[0.291, 0.34],
	[0.277, 0.45],
	[0.236, 0.56],
	[0.195, 0.65],
	[0.19, 0.69],
]
const LIP = [
	[0.158, 0.69],
	[0.172, 0.745],
	[0.2, 0.79],
	[0.222, 0.817],
	[0.243, 0.819],
	[0.252, 0.8],
	[0.238, 0.77],
	[0.206, 0.725],
	[0.19, 0.69],
	[0.195, 0.65],
	[0.236, 0.56],
	[0.277, 0.45],
	[0.291, 0.34],
	[0.276, 0.235],
]
// Where the white ran: how far round from the face, how far below the neck it got, and how wide.
const RUNS = [
	[
		[-0.5, 0.05, 0.16],
		[0.78, 0.15, 0.15],
		[-1.02, 0.2, 0.14],
		[2.2, 0.27, 0.16],
		[2.75, 0.13, 0.15],
		[-2.5, 0.31, 0.17],
		[-3.02, 0.08, 0.14],
	],
	[
		[0.55, 0.06, 0.16],
		[-0.84, 0.19, 0.15],
		[-2.1, 0.12, 0.16],
		[2.4, 0.3, 0.17],
		[3.05, 0.17, 0.15],
	],
	[
		[-0.1, 0.035, 0.2],
		[0.9, 0.22, 0.16],
		[-0.92, 0.11, 0.15],
		[2.15, 0.11, 0.15],
		[-2.3, 0.26, 0.17],
		[2.95, 0.22, 0.15],
	],
	[
		[0.25, 0.04, 0.17],
		[-0.76, 0.14, 0.15],
		[1.0, 0.1, 0.14],
		[-2.75, 0.33, 0.18],
		[2.5, 0.19, 0.16],
	],
]

const wall = thrown(WALL, { turn: 0.4, step: 0.06, floor: 0 })
function measure(y) {
	const i = max(
		5,
		wall.findIndex((p, n) => n > 4 && p.y >= y),
	)
	const [a, b] = [wall[i - 1], wall[i]]
	return a.x + (b.x - a.x) * clamp((y - a.y) / (b.y - a.y))
}
// The faces ask for it thousands of times a frame, so it is measured once, every two millimetres up to the neck.
const radii = Array.from({ length: 346 }, (_, i) => measure(i * 0.002))
function radiusAt(y) {
	const at = clamp(y / 0.002, 0, radii.length - 1.001)
	const i = Math.floor(at)
	return radii[i] + (radii[i + 1] - radii[i]) * (at - i)
}
const lathe = (points, sides = SIDES) =>
	new THREE.LatheGeometry(
		points.map((p) => (p.isVector2 ? p : new THREE.Vector2(...p))),
		sides,
	)
function glazedFrom(geometry, low, high) {
	fired(geometry)
	geometry.attributes.aLow.array.fill(low)
	geometry.attributes.aHigh.array.fill(high)
	return geometry
}

// The white, from down in his throat over the lip to wherever each run came to rest. It is thickest just before
// it ends, where the last of it gathered.
function dipped(runs) {
	const path = thrown(LIP, { turn: 0.6, step: 0.06 })
	const along = [0]
	for (let i = 1; i < path.length; i++) along.push(along[i - 1] + path[i].distanceTo(path[i - 1]))
	const neck = along[path.findIndex((p, i) => i > 10 && p.y <= 0.691)]
	const fixed = along.filter((s) => s < neck - 0.01)
	const late = [0, 0.35, 0.62, 0.8, 0.91, 0.975, 1]
	const thick = [0.007, 0.007, 0.008, 0.01, 0.011, 0.008, -0.004]
	const place = (s, out) => {
		const i = clamp(
			along.findIndex((to) => to >= s),
			1,
			path.length - 1,
		)
		const [a, b] = [path[i - 1], path[i]]
		const k = (s - along[i - 1]) / (along[i] - along[i - 1])
		const long = a.distanceTo(b)
		return [
			a.x + (b.x - a.x) * k - ((b.y - a.y) / long) * out,
			a.y + (b.y - a.y) * k + ((b.x - a.x) / long) * out,
		]
	}
	const position = []
	const index = []
	const rows = fixed.length + late.length
	for (let j = 0; j < rows; j++)
		for (let c = 0; c <= ROUND; c++) {
			const a = ((c % ROUND) / ROUND) * Math.PI * 2
			const n = j - fixed.length
			let [r, y] = [0, 0]
			if (n < 0) [r, y] = place(fixed[j], 0.004)
			else {
				let far = 0.045 + 0.006 * sin(3 * a + runs.length)
				for (const [at, long, wide] of runs) {
					const off = abs(Math.atan2(sin(a - at), cos(a - at)))
					far += long * Math.exp(-((off / wide) ** 4))
				}
				;[r, y] = place(neck + far * late[n], thick[n])
			}
			position.push(sin(a) * r, y, cos(a) * r)
			if (j === rows - 1 || c === ROUND) continue
			const k = j * (ROUND + 1) + c
			index.push(k, k + ROUND + 1, k + 1, k + 1, k + ROUND + 1, k + ROUND + 2)
		}
	const geometry = new THREE.BufferGeometry()
	geometry.setIndex(index)
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	return glazedFrom(smooth(geometry, rows, ROUND), 0, TALL)
}

// A handle pulled from the shoulder, thinner along the way, that ends in a curled fist.
function handle(side) {
	const at = [
		[-0.02, -0.05],
		[0.05, -0.075],
		[0.115, -0.06],
		[0.158, -0.01],
		[0.168, 0.055],
	].map(([x, y]) => new THREE.Vector3(side * x, y, 0))
	const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), BENDS, 1, ROUNDS)
	const { position } = tube.attributes
	const middle = new THREE.Vector3()
	const p = new THREE.Vector3()
	for (let i = 0; i <= BENDS; i++) {
		const k = i / BENDS
		tube.parameters.path.getPointAt(k, middle)
		const thick = 0.026 + 0.024 * (1 - k) ** 3 + 0.004 * k
		for (let j = 0; j <= ROUNDS; j++) {
			p.fromBufferAttribute(position, i * (ROUNDS + 1) + j)
			p.sub(middle).multiplyScalar(thick)
			p.z *= 1.22 // a strap is wider than it is thick
			p.add(middle)
			position.setXYZ(i * (ROUNDS + 1) + j, p.x, p.y, p.z)
		}
	}
	tube.computeVertexNormals()
	smoothSeam(tube, BENDS + 1, ROUNDS + 1)
	const arm = glazedFrom(tube, -0.4, 0.3)
	const fist = glazedFrom(
		new THREE.SphereGeometry(0.039, 14, 10)
			.scale(1.06, 0.95, 1.08)
			.translate(side * 0.166, 0.078, 0),
		-0.2,
		0.3,
	)
	return { arm, fist }
}
function smoothSeam(geometry, rings, row) {
	const { normal } = geometry.attributes
	const n = new THREE.Vector3()
	const m = new THREE.Vector3()
	for (let i = 0; i < rings; i++) {
		const [a, b] = [i * row, i * row + row - 1]
		n.fromBufferAttribute(normal, a).add(m.fromBufferAttribute(normal, b)).normalize()
		for (const k of [a, b]) normal.setXYZ(k, n.x, n.y, n.z)
	}
}

// How far the eyeballs push out at a point of the face.
const ball = (u, v) => sqrt(max(0, 1 - u * u - v * v))

// One batch of clay for the whole family, who share every part but the runs of their white and their faces.
export function doorkeeperClay() {
	const { own, material, part, dispose } = figureParts()
	const light = material('terracotta').uniforms.uLightDir
	const coats = {}
	function coat(mesh, name) {
		const over = new THREE.Mesh(mesh.geometry, (coats[name] ??= own(firing(GLAZES[name], light))))
		over.layers.set(FORWARD_LAYER)
		mesh.add(over)
		return mesh
	}
	const body = glazedFrom(lathe(wall), -0.1, 0.9)
	const throat = lathe([
		[0.16, 0.7],
		[0.158, 0.66],
		[0.175, 0.59],
	])
	const dark = new THREE.CircleGeometry(0.178, SIDES).rotateX(-Math.PI / 2)
	const band = glazedFrom(
		lathe(
			[-1, -0.6, 0, 0.6, 1].map((k) => {
				const y = 0.122 + 0.016 * k
				return [radiusAt(y) + 0.011 * (1 - k * k) - 0.002, y]
			}),
		),
		-0.4,
		0.6,
	)
	const handles = [-1, 1].map((side) => ({ side, ...handle(side) }))

	function pot(n) {
		const root = new THREE.Group()
		const pot = new THREE.Group() // leans and squashes about his foot
		root.add(pot)
		coat(part(body, 'terracotta', pot), 'honey')
		const white = dipped(RUNS[n])
		const ring = band.clone().deleteAttribute('uv')
		coat(part(mergeGeometries([white, ring]), 'cream', pot), 'white')
		white.dispose()
		ring.dispose()
		part(throat, 'terracotta', pot)
		part(dark, 'ink', pot, 0, 0.6, 0, true)
		const arms = handles.map(({ side, arm, fist }) => {
			const hinge = new THREE.Group()
			hinge.position.set(side * 0.235, 0.5, 0)
			pot.add(hinge)
			coat(part(arm, 'terracotta', hinge), 'honey')
			coat(part(fist, 'cream', hinge), 'white')
			return { side, hinge }
		})
		return { root, body: pot, arms, look: face(pot) }
	}

	// Every piece of the face is modelled on the wall itself, so it can slide about and never leave the clay.
	// `outline(u)` gives [across, bottom, top] for u from -1 to 1, and `relief` how far it stands out there.
	// Left and right share a mesh: `pieces` gives one such drawing function for each of `count`, and `done` lights them.
	function pieces(parent, role, flat, columns, steps, count) {
		const one = new THREE.PlaneGeometry(1, 1, columns, steps.length - 1)
		const geometry = mergeGeometries(Array(count).fill(one))
		const size = one.attributes.position.count
		one.dispose()
		const mesh = part(geometry, role, parent, 0, 0, 0, flat)
		// Wherever it slides, it is on this pot, so he costs nothing while he is out of sight.
		geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, FACE, 0.1), 0.45)
		const { position, normal } = geometry.attributes
		const shapes = Array.from({ length: count }, (_, n) => (outline, relief) => {
			for (let i = 0; i <= columns; i++) {
				const u = (2 * i) / columns - 1
				const [across, bottom, top] = outline(u)
				for (let j = 0; j < steps.length; j++) {
					const v = steps[j]
					const y = bottom + ((top - bottom) * (v + 1)) / 2
					// The shoulder falls away above his eyes. A lifted brow stands off it.
					const r = max(0.245, radiusAt(y))
					const out = r + relief(u, v, across, y)
					const a = across / r
					const at = n * size + j * (columns + 1) + i
					const [s, c] = [sin(a), cos(a)]
					position.setXYZ(at, s * out, y, c * out)
					if (flat) normal.setXYZ(at, s, 0, c)
				}
			}
		})
		const done = () => {
			position.needsUpdate = normal.needsUpdate = true
			if (!flat) geometry.computeVertexNormals() // ink and white take no shade
		}
		return { mesh, shapes, done }
	}
	function face(parent) {
		const even = [1, 0.85, 0.5, 0, -0.5, -0.85, -1]
		const lidSteps = [1, 0.7, 0.2, -0.45, -0.85, -0.97, -1]
		const lidThick = [-0.4, 0.55, 0.95, 1, 1, 0.75, 0]
		const thickAt = new Map(lidSteps.map((v, i) => [v, lidThick[i]]))
		const whites = pieces(parent, 'eye', true, 16, even, 2)
		const pupils = pieces(parent, 'ink', true, 12, even, 2)
		const glints = pieces(parent, 'cream', true, 6, [1, 0.5, -0.5, -1], 2)
		const lids = pieces(parent, 'terracotta', false, 14, lidSteps, 4)
		glazedFrom(lids.mesh.geometry, 0, 0.9)
		coat(lids.mesh, 'honey')
		const brows = pieces(parent, 'ink', true, 14, even, 2)
		const mouths = pieces(parent, 'ink', true, 16, [1, 0.6, 0, -0.6, -1], 1)
		const all = [whites, pupils, glints, lids, brows, mouths]
		const eyes = [-1, 1].map((side, i) => ({
			side,
			white: whites.shapes[i],
			pupil: pupils.shapes[i],
			glint: glints.shapes[i],
			upper: lids.shapes[i],
			lower: lids.shapes[i + 2],
			brow: brows.shapes[i],
			at: { x: 0, y: 0, w: EYE.w, h: EYE.h },
		}))
		const [mouth] = mouths.shapes
		const swell = (x, y) => {
			const { at } = eyes[x < 0 ? 0 : 1]
			return EYE.proud * ball((x - at.x) / at.w, (y - at.y) / at.h)
		}
		const round = (u, v) => sqrt(max(0, (1 - u * u) * (1 - v * v)))
		const disc = (x, y, r) => (u) => {
			const h = r * sqrt(1 - u * u)
			return [x + u * r, y - h, y + h]
		}
		let last = []
		return function look({ brow, bend, open, cheek, mouth: k, x, y }) {
			const next = [brow, bend, open, cheek, k, x, y]
			if (next.every((value, i) => abs(value - last[i]) < 1e-4)) return
			last = next
			const big = 1 + 0.14 * max(0, open - 1)
			for (const { side, white, pupil, glint, upper, lower, brow: stroke, at } of eyes) {
				Object.assign(at, {
					x: side * EYE.across,
					y: FACE + 0.006 * y,
					w: EYE.w * (1 + 0.5 * (big - 1)),
					h: EYE.h * big,
				})
				const edge = (u) => at.h * sqrt(max(0, 1 - u * u))
				white(
					(u) => [at.x + u * at.w, at.y - edge(u), at.y + edge(u)],
					(_u, _v, a, b) => swell(a, b) - 0.003,
				)
				const r = 0.029
				const px = at.x + x * (at.w - r - 0.006)
				const py = at.y + y * (at.h - r - 0.004) - 0.004
				pupil(disc(px, py, r), (u, v, a, b) => swell(a, b) + 0.005 * round(u, v) - 0.001)
				glint(
					disc(px - 0.01, py + 0.011, 0.0085),
					(u, v, a, b) => swell(a, b) + 0.0055 + 0.002 * round(u, v),
				)
				// The upper lid slopes with the brow, and a smile pushes the lower one up.
				const over = (u) =>
					at.h * (-0.62 + 1.2 * min(1, open) + 0.5 * max(0, open - 1) - 0.5 * bend * side * u)
				const under = (u) => at.h * (-1.12 + 1.35 * cheek * (1 - 0.55 * u * u))
				const wide = at.w + 0.008
				const fold = 0.011
				const thick = (u, v, a, b) => swell(a, b) - 0.003 + 0.0125 * thickAt.get(v) * (1 - u ** 8)
				upper((u) => {
					const e = edge((u * wide) / at.w)
					return [at.x + u * wide, at.y + clamp(over(u), -e, e), at.y + e + fold]
				}, thick)
				// Hung upside down: its thick edge is the upper one.
				lower(
					(u) => {
						const e = edge((u * wide) / at.w)
						return [at.x + u * wide, at.y - e - fold * 0.7, at.y + clamp(under(u), -e, e)]
					},
					(u, v, a, b) => swell(a, b) - 0.003 + 0.01 * lowerThick(v) * (1 - u ** 8),
				)
				stroke(
					(u) => {
						const out = side > 0 ? (u + 1) / 2 : (1 - u) / 2
						const middle =
							FACE + 0.09 + 0.8 * brow + 0.1 * bend - out * 0.17 * tan(bend) - 0.018 * out * out
						const half = 0.029 * (1 - 0.55 * out ** 2) * sqrt(max(0, 1 - u ** 6))
						return [side * (0.018 + 0.172 * out), middle - half, middle + half]
					},
					(u, v, a, b) => max(swell(a, b), 0) - 0.003 + 0.024 * sqrt(1 - v * v) * sqrt(1 - u ** 6),
				)
			}
			mouth(
				(u) => {
					const middle = 0.322 + 0.06 * k * (u * u - 0.5)
					const half = (0.0105 + 0.014 * max(0, k) * (1 - u * u)) * sqrt(max(0, 1 - u ** 6))
					return [u * (0.072 + 0.026 * abs(k)), middle - half, middle + half * 0.8]
				},
				(u, v) => -0.002 + 0.009 * sqrt(1 - v * v),
			)
			for (const { done } of all) done()
		}
		function lowerThick(v) {
			if (v === 1) return 0
			if (v === -1) return -0.4
			return v < -0.9 ? 0.2 : v < -0.5 ? 0.8 : 1
		}
	}
	return { pot, dispose }
}
