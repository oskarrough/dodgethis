import * as THREE from 'three'

// The mochuelo, a little owl of the night kind, all eyes and wings, who sleeps by day in Rosca's pot
// (rosca.js) because it is dark in there and nobody knocks. This is only its figure: Rosca says when it
// comes out and what it thinks of you. `kit` is Rosca's own wheel and glazes, so the two are one clay.

const sides = [-1, 1]

// A wing from the shoulder at x = 0: a long leading edge and three scallops behind it.
function wing() {
	const s = new THREE.Shape()
	s.moveTo(0, 0.045)
	s.quadraticCurveTo(0.16, 0.15, 0.34, 0.1)
	s.quadraticCurveTo(0.33, 0, 0.27, -0.055)
	s.quadraticCurveTo(0.23, -0.035, 0.19, -0.09)
	s.quadraticCurveTo(0.145, -0.06, 0.1, -0.11)
	s.quadraticCurveTo(0.05, -0.08, 0, -0.07)
	return new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false, curveSegments: 5 })
}
const STARS = [
	[0.1, 0.045, 0.014],
	[0.17, -0.02, 0.011],
	[0.21, 0.07, 0.018],
	[0.28, 0.03, 0.012],
	[0.07, -0.045, 0.009],
]

export function mochueloFigure({ part, glazed, thrown, faceted }) {
	const root = new THREE.Group()
	root.name = 'mochuelo'
	// An egg, blunt end up, with an ear at each corner and the feet tucked under.
	const body = new THREE.Group()
	root.add(body)
	glazed(
		thrown([
			[0, -0.14],
			[0.07, -0.125],
			[0.125, -0.05],
			[0.145, 0.04],
			[0.128, 0.11],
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
			new THREE.ConeGeometry(0.034, 0.1, 5),
			'godmodeDeep',
			body,
			side * 0.088,
			0.155,
		)
		ear.rotation.z = -side * 0.42
		const foot = part(
			new THREE.ConeGeometry(0.03, 0.05, 5),
			'ammoShaft',
			body,
			side * 0.048,
			-0.145,
			0.035,
		)
		foot.rotation.x = 0.5
		const disc = (r, depth) => new THREE.CylinderGeometry(r, r, depth, 20).rotateX(Math.PI / 2)
		const eye = new THREE.Group()
		eye.position.set(side * 0.077, 0.045, 0.118)
		eye.rotation.y = side * 0.24
		body.add(eye)
		const ball = new THREE.Group()
		eye.add(ball)
		part(disc(0.087, 0.03), 'ink', ball, 0, 0, 0, true)
		part(disc(0.074, 0.012), 'ammo', ball, 0, 0, 0.015, true)
		const pupil = part(disc(0.05, 0.01), 'ink', ball, 0, 0, 0.022, true)
		part(disc(0.014, 0.006), 'cream', pupil, -0.017, 0.018, 0.006, true)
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
			true,
		)
		return { side, eye: ball, pupil, lid }
	})
	const beak = part(new THREE.ConeGeometry(0.02, 0.05, 4), 'portalSpicy', body, 0, 0.0, 0.158, true)
	beak.rotation.x = Math.PI * 0.86
	const wings = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.105, 0.02, -0.03)
		shoulder.rotation.order = 'YZX'
		body.add(shoulder)
		const flat = wing()
		if (side < 0) flat.rotateY(Math.PI).translate(0, 0, 0.014)
		const blade = glazed(faceted(flat), 'dusk', shoulder, 0, 0, 0, 'godmodeDeep')
		for (const [x, y, r] of STARS)
			part(
				new THREE.CylinderGeometry(r, r, 0.022, 5).rotateX(Math.PI / 2),
				'yours',
				blade,
				side * x,
				y,
				0.007,
				true,
			)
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
