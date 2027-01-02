import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { skin, through } from './skin.js'
import { figureParts } from './figure-parts.js'

// The guácharo, after a child's pencil drawing marked "rare" and "fly": a round shaggy dark thing with a
// forked horn sweeping up from each side, slit eyes, a small mouth of zigzag teeth and a ragged fringe.
// The horns are its wings. This is only the figure; guacharo.js flies it. It faces +z.

export const R = 0.6 // metres from its middle to its hide
const sides = [-1, 1]

// The lengths of the fringe from one flank round the front to the other, as uneven as they were drawn.
const RAGS = [0.42, 0.62, 0.4, 0.78, 0.5, 0.88, 0.46, 0.72, 0.4, 0.66, 0.38]

// A pair of flattened tines, bent back in flight. The outer one carries the weight
// of the shoulder all the way to the fork. Sections run up, with the ridge facing forward.
function horn() {
	const blade = (rows) =>
		skin(
			through(
				rows.map(([z, x, y, w, up]) => ({ z, x, y: -y, w, up })),
				21,
			),
			12,
		).rotateX(-Math.PI / 2)
	return mergeGeometries([
		blade([
			[-0.09, 0, 0, 0.065, 0.05],
			[0.025, 0.115, 0, 0.19, 0.1],
			[0.17, 0.29, 0.012, 0.19, 0.097],
			[0.36, 0.49, 0.005, 0.135, 0.077],
			[0.56, 0.627, -0.026, 0.091, 0.058],
			[0.79, 0.736, -0.087, 0.049, 0.036],
			[1, 0.8, -0.165, 0.003, 0.003],
		]),
		blade([
			[0.23, 0.34, 0.01, 0.067, 0.05],
			[0.41, 0.345, 0.034, 0.132, 0.086],
			[0.58, 0.314, 0.05, 0.13, 0.082],
			[0.76, 0.279, 0.042, 0.101, 0.063],
			[0.96, 0.256, -0.006, 0.058, 0.035],
			[1.16, 0.26, -0.097, 0.003, 0.003],
		]),
	])
}

// Each lock rolls out of the hide, folds over the next row and flicks up at the end.
// Local +z runs down the lock, +y away from the hide.
function lock(length, width, bend) {
	return skin(
		[
			{ z: 0, y: -0.055, w: width * 0.46, up: 0.028 },
			{ z: length * 0.23, y: -0.012, w: width * 0.91, up: 0.055 },
			{ z: length * 0.43, y: 0.016, w: width, up: 0.066 },
			{ z: length * 0.65, y: 0.026, w: width * 0.8, up: 0.056, x: bend * 0.16 },
			{ z: length * 0.82, y: 0.033, w: width * 0.5, up: 0.038, x: bend * 0.5 },
			{ z: length * 0.95, y: 0.056, w: width * 0.16, up: 0.015, x: bend * 0.86 },
			{ z: length, y: 0.073, w: 0.004, up: 0.004, x: bend },
		],
		10,
	)
}

function hide() {
	const pieces = [new THREE.SphereGeometry(R, 32, 22)]
	for (const [b, count] of [
		[1.22, 7],
		[0.81, 11],
		[0.39, 15],
		[-0.04, 16],
		[-0.46, 14],
		[-0.85, 10],
	]) {
		for (let i = 0; i < count; i++) {
			const a = ((i + (b * 7) / 3) / count) * Math.PI * 2
			const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
			// Leave the face and the moving fringe clear.
			if (off < (b > 1 ? 0.3 : b < -0.3 ? 1.55 : 1)) continue
			const wave = Math.sin(i * 5 + b * 9)
			const length = 0.38 + 0.055 * wave
			const tuft = lock(length, b > 1 ? 0.116 : 0.15, 0.07 * Math.cos(i * 4 + b))
			tuft
				.translate(0, R, -length * 0.48)
				.rotateX(Math.PI / 2 - b)
				.rotateY(a)
			pieces.push(tuft)
		}
	}
	return mergeGeometries(pieces)
}

// Three crooked hairs, between the eyes and at the sides of them.
const curl = (x, h) =>
	new THREE.TubeGeometry(
		new THREE.CatmullRomCurve3(
			[0, 1, 2, 3, 4].map((i) => {
				const y = 0.32 - i * h
				const at = x + (i % 2 ? 0.028 : -0.02)
				return new THREE.Vector3(at, y, Math.sqrt(R * R - at * at - y * y) + 0.012)
			}),
		),
		12,
		0.011,
		4,
	)

export function guacharoFigure() {
	const { own, part, dispose } = figureParts()

	const root = new THREE.Group()
	root.name = 'guacharo'
	const body = new THREE.Group()
	root.add(body)
	const dark = new THREE.Group() // all of it but the eyes, which open first
	body.add(dark)
	part(hide(), 'enamelDusk', dark)
	for (const g of [curl(0, 0.07), curl(-0.43, 0.06), curl(0.43, 0.06)]) part(g, 'ink', dark)

	// A rolled ink rim around a shallow lens, flat enough for the slit to slide across it.
	const lens = (r, depth) =>
		skin(
			[
				[-0.036, 0.6],
				[-0.012, 0.96],
				[0, 1],
				[depth * 0.65, 0.96],
				[depth * 0.93, 0.78],
				[depth, 0.35],
			].map(([z, k]) => ({ z, w: r * k, up: r * k, y: 0 })),
			24,
		)
	const eyes = sides.map((side) => {
		const eye = new THREE.Group()
		eye.position.set(side * 0.225, 0.17, 0.53)
		eye.rotation.set(-0.16, side * 0.28, 0)
		body.add(eye)
		part(lens(0.182, 0.031), 'ink', eye, 0, 0, 0, true)
		part(lens(0.154, 0.019), 'eye', eye, 0, 0, 0.025, true)
		const slit = part(
			skin(
				[
					[-0.1, 0.003],
					[-0.067, 0.063],
					[0, 0.1],
					[0.067, 0.063],
					[0.1, 0.003],
				].map(([z, w]) => ({ z, w, y: 0, up: 0.008 })),
				10,
			).rotateX(Math.PI / 2),
			'ink',
			eye,
			0,
			0,
			0.048,
			true,
		)
		return { side, eye, slit }
	})

	// Its mouth is a dark pod with the teeth hung in a zigzag, lit from behind when your ball is in there.
	const mouth = new THREE.Group()
	mouth.position.set(0, -0.17, 0.555)
	mouth.rotation.x = 0.22
	dark.add(mouth)
	const pod = new THREE.Shape()
		.moveTo(-0.25, 0.07)
		.quadraticCurveTo(0, 0.1, 0.25, 0.07)
		.quadraticCurveTo(0.17, -0.12, 0, -0.13)
		.quadraticCurveTo(-0.17, -0.12, -0.25, 0.07)
	const slab = (shape, depth) =>
		new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
	part(slab(pod, 0.05), 'ink', mouth, 0, 0, 0, true).scale.set(1.12, 1.16, 1)
	const inside = own(makeStyleMaterial('hole', { flat: true }))
	const throat = new THREE.Mesh(own(slab(pod, 0.012)), inside)
	throat.position.z = 0.05
	mouth.add(throat)
	const fangs = Array.from({ length: 5 }, (_, i) => {
		const lean = (2 - i) * 0.012
		const length = i % 2 ? 0.14 : 0.104
		return skin(
			[
				{ z: 0, y: 0, w: 0.032, up: 0.009 },
				{ z: 0.02, y: 0.007, w: 0.046, up: 0.018 },
				{ z: 0.06, y: 0.012, w: 0.031, up: 0.015, x: lean * 0.32 },
				{ z: length * 0.87, y: 0.007, w: 0.011, up: 0.009, x: lean * 0.75 },
				{ z: length, y: 0, w: 0.003, up: 0.003, x: lean },
			],
			10,
		)
			.rotateX(Math.PI / 2)
			.translate((i - 2) * 0.082, 0.082 - lean * lean * 24, 0.066)
	})
	const teeth = part(mergeGeometries(fangs), 'cream', mouth)

	const cheeks = sides.map((side) => {
		const cheek = part(
			skin(
				through(
					[
						{ z: -0.18, y: 0.02, w: 0.024, up: 0.03 },
						{ z: -0.09, y: 0.02, w: 0.166, up: 0.158 },
						{ z: 0.04, y: 0, w: 0.2, up: 0.18, down: 0.212 },
						{ z: 0.15, y: -0.022, w: 0.148, up: 0.128 },
						{ z: 0.21, y: -0.033, w: 0.018, up: 0.018 },
					],
					13,
				),
				16,
			),
			'enamelDusk',
			dark,
			side * 0.31,
			-0.17,
			0.37,
		)
		return { side, cheek }
	})
	// Where the hide is thin the Ball shows through it.
	const shine = part(
		mergeGeometries(
			[-0.95, -0.72, 0.72, 0.95, -0.28, 0.28, 0].map((a, i) => {
				const b = i < 4 ? -0.24 - 0.1 * (i % 2) : -0.78
				const g = skin(
					[-0.05, -0.028, 0, 0.028, 0.05].map((z) => ({
						z,
						y: 0,
						w: 0.05 - Math.abs(z) * 0.96,
						up: 0.05 - Math.abs(z) * 0.96,
					})),
					8,
				).rotateX(Math.PI / 2)
				g.scale(0.55, 2, 1.65).rotateX(-b).rotateY(a)
				const r = i < 4 ? R + 0.118 : R + 0.035
				return g.translate(
					Math.sin(a) * Math.cos(b) * r,
					Math.sin(b) * r,
					Math.cos(a) * Math.cos(b) * r,
				)
			}),
		),
		'ammo',
		dark,
		0,
		0,
		0,
		true,
	)

	const wings = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * R * 0.9, 0.02, -0.02)
		shoulder.scale.x = side
		dark.add(shoulder)
		part(horn(), 'sand', shoulder)
		return { side, shoulder }
	})

	const rags = RAGS.map((length, i) => {
		const a = -1.5 + (3 * i) / (RAGS.length - 1)
		const hinge = new THREE.Group()
		const r = R * 0.8
		hinge.position.set(Math.sin(a) * r, -0.3 - 0.07 * Math.cos(a), Math.cos(a) * r)
		hinge.rotation.y = a
		dark.add(hinge)
		const rag = lock(length, 0.142, 0.085 * Math.sin(2.3 * i))
			.rotateX(Math.PI / 2)
			.translate(0, 0.1, 0)
		part(rag, i % 2 ? 'enamelDusk' : 'enamelViolet', hinge)
		return { hinge, a, i }
	})

	return {
		root,
		// Where a ball sits in its mouth, in the scene.
		bite: (out) => body.localToWorld(out.set(0, -0.12, 0.15)),
		// `open` is the eyes, `gaze` where the slits look, `gape` the mouth, `full` your ball in its cheeks,
		// `beat` the wings from 0 (as drawn, swept up) to 1 (pressed down), `shrug` its shoulders,
		// `drift` how the fringe trails, forward and across. `body` false leaves only the eyes.
		draw({
			t = 0,
			open = 1,
			gaze = [0, 0],
			gape = 0,
			full = 0,
			beat = 0,
			shrug = 0,
			drift = [0, 0],
			body: whole = true,
		} = {}) {
			dark.visible = whole
			for (const { eye, slit } of eyes) {
				eye.visible = open > 0.02
				eye.scale.set(1, Math.max(0.04, open), 1)
				slit.scale.set(0.27 + 0.2 * gape, 1.18, 1)
				slit.position.x = gaze[0] * 0.075
				slit.position.y = gaze[1] * 0.035
			}
			mouth.scale.set(1 + 0.12 * gape + 0.15 * full, 1 + 1.1 * gape, 1)
			teeth.scale.y = 1 / (1 + 0.6 * gape)
			inside.uniforms.uStyleId.value = styleId(full > 0.5 ? 'ammo' : 'hole')
			for (const { side, cheek } of cheeks) {
				cheek.scale.setScalar(0.7 + 0.5 * full)
				cheek.position.x = side * (0.31 + 0.06 * full)
			}
			shine.visible = full > 0.5
			shine.scale.setScalar(1 + 0.02 * Math.sin(t * 9))
			for (const { side, shoulder } of wings) {
				shoulder.rotation.z = side * (0.35 * shrug - 1.05 * beat)
				shoulder.position.y = 0.02 + 0.16 * shrug
			}
			for (const { hinge, i } of rags) {
				hinge.rotation.x = drift[0] + 0.1 * Math.sin(t * 5 + i * 1.7) - 0.12
				hinge.rotation.z = drift[1] + 0.07 * Math.sin(t * 4 + i * 2.3)
			}
			body.scale.set(1 + 0.08 * full, 1 + 0.03 * full - 0.06 * shrug, 1 + 0.08 * full)
		},
		dispose,
	}
}
