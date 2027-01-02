import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { skin, through } from './skin.js'

// The mochuelo, a little owl of the night kind, all eyes and wings, who sleeps by day in Rosca's pot
// (rosca.js) because it is dark in there and nobody knocks. This is only its figure: Rosca says when it
// comes out and what it thinks of you. `kit` is Rosca's own wheel and glazes, so the two are one clay.

const sides = [-1, 1]

// Round over the rims but leave a shallow table for the moving pupil and its catchlight.
export function lens(r, depth) {
	const profile = [
		[0, -0.5],
		[0.82, -0.5],
		[1, -0.18],
		[0.99, 0.16],
		[0.88, 0.42],
		[0.55, 0.5],
		[0, 0.5],
	]
	return new THREE.LatheGeometry(
		profile.map(([x, y]) => new THREE.Vector2(r * x, depth * y)),
		r > 0.02 ? 20 : 10,
	).rotateX(Math.PI / 2)
}

// Span runs along z until we turn the wing out from the shoulder. The primaries
// overlap like roof tiles, with a plump ridge of coverts over their roots.
function wing(fired) {
	const shapes = [
		[
			[0, 0.01, 0.04, 0.08],
			[0.06, 0.02, 0.055, 0.086],
			[0.14, 0.04, 0.057, 0.079],
			[0.23, 0.06, 0.048, 0.066],
			[0.3, 0.076, 0.032, 0.04],
			[0.34, 0.1, 0.003, 0.003],
		],
		[
			[0.015, 0.015, 0.04, 0.05],
			[0.064, -0.015, 0.054, 0.084],
			[0.1, -0.035, 0.053, 0.075],
			[0.13, -0.014, 0.042, 0.063],
			[0.16, 0.01, 0.012, 0.02],
		],
		[
			[0.073, 0.022, 0.03, 0.044],
			[0.133, 0.008, 0.062, 0.078],
			[0.19, -0.012, 0.07, 0.078],
			[0.218, 0.01, 0.055, 0.06],
			[0.244, 0.055, 0.016, 0.02],
		],
		[
			[0.156, 0.042, 0.022, 0.041],
			[0.213, 0.035, 0.057, 0.068],
			[0.27, 0.021, 0.065, 0.076],
			[0.306, 0.045, 0.04, 0.056],
			[0.337, 0.098, 0.003, 0.004],
		],
	]
	const pieces = shapes.map((rows, i) =>
		fired(
			skin(
				through(
					rows.map(([z, y, up, down], k) => ({
						z,
						y,
						up,
						down,
						x: i === 0 ? -0.014 : 0.004,
						w: k === rows.length - 1 ? 0.003 : i === 0 ? 0.019 : 0.015,
					})),
					10,
				),
				10,
			).rotateY(Math.PI / 2),
		),
	)
	const whole = mergeGeometries(pieces)
	for (const g of pieces) g.dispose()
	return whole
}
const STARS = [
	[0.1, 0.045, 0.014, 0.035],
	[0.17, -0.043, 0.011, 0.016],
	[0.21, 0.07, 0.018, 0.035],
	[0.28, 0.03, 0.012, 0.035],
	[0.07, -0.045, 0.009, 0.031],
]

export function mochueloFigure({ part, glazed, thrown, fired }) {
	const root = new THREE.Group()
	root.name = 'mochuelo'
	// An egg, blunt end up, with an ear at each corner and the feet tucked under.
	const body = new THREE.Group()
	root.add(body)
	glazed(
		thrown([
			[0, -0.14],
			[0.04, -0.136],
			[0.07, -0.125],
			[0.099, -0.098],
			[0.125, -0.05],
			[0.14, -0.005],
			[0.145, 0.04],
			[0.142, 0.078],
			[0.128, 0.11],
			[0.103, 0.134],
			[0.07, 0.148],
			[0, 0.155],
		]),
		'dusk',
		body,
		0,
		0,
		0,
		'godmodeDeep',
	)
	const eyes = sides.map((side) => {
		const ear = part(
			skin(
				[
					{ z: -0.05, y: 0, w: 0.031, up: 0.023 },
					{ z: -0.02, y: 0.002, w: 0.03, up: 0.021 },
					{ z: 0.013, y: 0.008, w: 0.02, up: 0.014 },
					{ z: 0.05, y: -0.008, w: 0.002, up: 0.003 },
				],
				10,
			).rotateX(-Math.PI / 2),
			'godmodeDeep',
			body,
			side * 0.088,
			0.155,
		)
		ear.rotation.z = -side * 0.42
		const foot = part(
			mergeGeometries(
				[-1, 0, 1].map((toe) =>
					skin(
						[
							{ z: -0.023, y: 0.009, w: 0.01, up: 0.013 },
							{ z: 0.002, y: 0, w: 0.012, up: 0.015 },
							{ z: 0.018, y: -0.004, w: 0.01, up: 0.011 },
							{ z: 0.026, y: -0.013, w: 0.002, up: 0.003 },
						],
						8,
					).translate(toe * 0.018, 0, 0),
				),
			),
			'ammoShaft',
			body,
			side * 0.048,
			-0.145,
			0.035,
		)
		foot.rotation.x = 0.5

		const eye = new THREE.Group()
		eye.position.set(side * 0.077, 0.045, 0.118)
		eye.rotation.y = side * 0.24
		body.add(eye)
		const ball = new THREE.Group()
		eye.add(ball)
		part(lens(0.087, 0.03), 'ink', ball, 0, 0, 0, true)
		part(lens(0.074, 0.012), 'ammo', ball, 0, 0, 0.015, true)
		const pupil = part(lens(0.05, 0.01), 'ink', ball, 0, 0, 0.022, true)
		part(lens(0.014, 0.006), 'cream', pupil, -0.017, 0.018, 0.006, true)
		// The upper lid is a half round which comes down over the eye. Its straight edge is the look.
		const lid = part(
			new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16, 1, false, Math.PI / 2, Math.PI).rotateX(
				Math.PI / 2,
			),
			'godmodeDeep',
			eye,
			0,
			0,
			0.026,
		)
		return { side, eye: ball, pupil, lid }
	})
	const beak = part(
		skin(
			[
				{ z: -0.025, y: 0, w: 0.014, up: 0.012 },
				{ z: -0.008, y: -0.002, w: 0.02, up: 0.018 },
				{ z: 0.01, y: -0.003, w: 0.015, up: 0.013 },
				{ z: 0.028, y: 0.008, w: 0.001, up: 0.002 },
			],
			10,
		).rotateX(-Math.PI / 2),
		'portalSpicy',
		body,
		0,
		0,
		0.158,
	)
	beak.rotation.x = Math.PI * 0.86
	const wings = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.105, 0.02, -0.03)
		shoulder.rotation.order = 'YZX'
		body.add(shoulder)
		const blade = glazed(wing(fired), 'dusk', shoulder, 0, 0, 0, 'godmodeDeep')
		blade.scale.x = side
		for (const [x, y, r, z] of STARS)
			part(new THREE.SphereGeometry(r, 8, 5).scale(1, 1, 0.65), 'yours', blade, x, y, z, true)
		return { side, shoulder }
	})

	return {
		root,
		// `open` is the eyes, `heavy` how far the lids are down over them and `cross` how they slant; `x` and
		// `y` where it looks. `spread` is the wings, folded at nought, and `beat` where in the beat they are.
		draw({ open, pupil, heavy, cross, x, y, spread, beat, puff }) {
			for (const { side, eye, pupil: dot, lid } of eyes) {
				eye.scale.y = Math.max(0.09, open)
				dot.scale.set(pupil, pupil, 1)
				dot.position.x = x * 0.022
				dot.position.y = y * 0.02
				lid.position.y = 0.1 - 0.085 * heavy
				lid.rotation.z = side * cross
				lid.visible = open > 0.4 && heavy > 0.02
			}
			for (const { side, shoulder } of wings) {
				const up = 0.2 + 0.85 * Math.sin(beat * Math.PI * 2)
				shoulder.rotation.set(
					0,
					side * (1 - spread) * 1.35,
					side * (up * spread - 0.7 * (1 - spread)),
				)
				shoulder.scale.setScalar(0.45 + 0.55 * spread)
			}
			body.position.y = -0.035 * Math.sin(beat * Math.PI * 2) * spread
			body.scale.set(1 + 0.16 * puff, 1 + 0.05 * puff, 1 + 0.16 * puff)
		},
	}
}
