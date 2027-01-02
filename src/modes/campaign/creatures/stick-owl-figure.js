import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { styleId } from '../../../core/stylepass.js'
import { bump, ease } from './motion.js'
import { skin, through } from './skin.js'

// The stick owl's drawing: an egg of cream clay, dipped head first in terracotta that has run down his back,
// with two eyes too big for it, on two long bare legs. He moves as the mochuelo does (mochuelo.js), who is his
// cousin of the night. And his stick, which is far too long and is in two pieces from the start, though
// he doesn't know it.

const { sin, PI, max, min } = Math
const SCALE = 1.75
const LEG = 0.27
export const BELLY = LEG + 0.225 // from his soles to his middle
export const STICK = { half: 0.86, snap: 0.3 } // half its length, and where it breaks
const BEAK = new THREE.Vector3(0, -0.02, 0.33)
const EYE = 0.08
const sides = [-1, 1]
const id = (role) => `${styleId(role)}.`

const glaze = /* glsl */ `
bool glint(float at) { return reflect(-uLightDir, normalize(vNormalV)).z > at; }
`
// `uv.x` runs round from the middle of his breast, `uv.y` from his bottom to his crown.
const COAT = {
	name: 'owl-coat',
	role: 'cream',
	glsl: /* glsl */ `${glaze}
float printId(vec2 uv) {
	float side = min(uv.x, 1. - uv.x);
	float hem = mix(.86, .26, smoothstep(.15, .4, side)) + .035 * sin(side * 71.) + .015 * sin(side * 163.);
	if (uv.y > hem) return glint(.975) ? ${id('cream')} : ${id('terracotta')};
	// Barbs down his breast, in rows, each a stroke of the brush.
	float row = uv.y * 17.;
	float n = floor(row);
	vec2 p = vec2(fract(uv.x * 22. + .5 * mod(n, 2.)) - .5, fract(row) - .5);
	p.x *= 1.7 + 1.5 * p.y; // a drop, round below
	if (n > 2. && n < 9. && side < .2 && length(p) < .34) return ${id('terracotta')};
	return ${id('cream')};
}`,
}
// An eye looks along the pole of its sphere. `uGaze` is where, and how wide the pupil is.
const gaze = () => ({
	name: 'owl-eye',
	role: 'ammo',
	uniforms: { uGaze: { value: new THREE.Vector3(0, 0, 1) } },
	glsl: /* glsl */ `
uniform vec3 uGaze;
float printId(vec2 uv) {
	float a = uv.x * 6.28318;
	vec2 p = -sin((1. - uv.y) * 3.14159) * vec2(cos(a), sin(a));
	vec2 q = p - uGaze.xy;
	if (length(q - uGaze.z * vec2(-.21, .23)) < .17) return ${id('cream')};
	if (length(q - uGaze.z * vec2(.24, -.27)) < .065) return ${id('cream')};
	if (length(q) < .6 * uGaze.z) return ${id('ink')};
	// The brow's shade on the top of the iris.
	return length(p + vec2(0., .13)) > .87 ? ${id('pufferHoney')} : ${id('ammo')};
}`,
})
const DIPPED = {
	name: 'owl-dipped',
	role: 'terracotta',
	glsl: /* glsl */ `${glaze}
float printId(vec2 uv) { return glint(.975) ? ${id('cream')} : ${id('terracotta')}; }`,
}
// Each feather is dipped in teal, with a pale line before the dip.
const FEATHER = {
	name: 'owl-feather',
	role: 'cream',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float tip = uv.y + .05 * cos(uv.x * 12.56637);
	if (tip > .6) return ${id('seaTeal')};
	return tip > .42 && tip < .49 ? ${id('terracotta')} : ${id('cream')};
}`,
}
const COVERT = {
	name: 'owl-covert',
	role: 'terracotta',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	vec2 p = vec2(uv.x * 8., uv.y * 5.);
	p.x += .5 * mod(floor(p.y), 2.);
	return length(fract(p) - .5) < .22 ? ${id('cream')} : ${id('terracotta')};
}`,
}
// Scutes down a bare shin.
const SHIN = {
	name: 'owl-shin',
	role: 'ammoShaft',
	glsl: /* glsl */ `
float printId(vec2 uv) { return fract(uv.y * 11.) < .16 ? ${id('driftwood')} : ${id('ammoShaft')}; }`,
}
const TOE = {
	name: 'owl-toe',
	role: 'ammoShaft',
	glsl: /* glsl */ `
float printId(vec2 uv) { return uv.y > .74 ? ${id('ink')} : ${id('ammoShaft')}; }`,
}

const together = (list) => {
	const whole = mergeGeometries(list)
	for (const g of list) g.dispose()
	return whole
}
// Turned on the wheel, from [how wide, how high] at a few places, bottom first.
function thrown(profile, count = 40, around = 36) {
	const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)))
	const points = curve.getPoints(count)
	for (const p of points) p.x = max(0, p.x)
	return new THREE.LatheGeometry(points, around)
}
// A flat petal out along x: thin, `wide` from edge to edge at its fullest, with a round end.
function petal(long, wide, thick, bend = 0) {
	const shape = [
		[0, 0.5],
		[0.3, 0.85],
		[0.62, 1],
		[0.85, 0.78],
		[0.96, 0.42],
		[1, 0.02],
	]
	const sections = shape.map(([k, w]) => ({
		z: long * k,
		y: bend * k * k,
		w: thick * (0.35 + 0.65 * w) * (k === 1 ? 0.05 : 1),
		up: (wide / 2) * w,
	}))
	return skin(through(sections, 15), 12).rotateY(PI / 2)
}

// A hooked bill, hung over whatever he carries.
const bill = () =>
	skin(
		through(
			[
				{ z: 0.118, y: 0.012, w: 0.021, up: 0.021, down: 0.014 },
				{ z: 0.15, y: 0.018, w: 0.0215, up: 0.019, down: 0.011 },
				{ z: 0.18, y: 0.019, w: 0.0175, up: 0.015, down: 0.009, tip: -0.25 },
				{ z: 0.203, y: 0.009, w: 0.0125, up: 0.0115, down: 0.007, tip: -0.85 },
				{ z: 0.212, y: -0.01, w: 0.0062, up: 0.0055, down: 0.005, tip: -1.35 },
				{ z: 0.21, y: -0.026, w: 0.0006, up: 0.0006, tip: -1.6 },
			],
			22,
		),
		16,
	)
// Two locks at each corner of his head, swept up and out.
const tuft = (side) =>
	together(
		[
			[1, 0, 0],
			[0.68, 0.5, -0.008],
		].map(([size, turn, back]) =>
			skin(
				through(
					[
						{ z: -0.03, y: 0, w: 0.02, up: 0.026 },
						{ z: 0.01, y: 0, w: 0.022, up: 0.029 },
						{ z: 0.05, y: 0.004, w: 0.014, up: 0.019 },
						{ z: 0.083, y: 0.014, w: 0.006, up: 0.008 },
						{ z: 0.098, y: 0.022, w: 0.0005, up: 0.0005 },
					],
					14,
				),
				12,
			)
				.scale(size, size, size)
				.rotateX(-PI / 2)
				.rotateY(-side * PI * 0.5)
				.rotateZ(-side * (0.32 + turn))
				.translate(0, 0, back),
		),
	)
// The wing from its shoulder at x = 0: a speckled covert over five feathers.
const quills = [
	[0.14, 0.05, 0.1, 0.2],
	[0.12, 0.032, -0.24, 0.19],
	[0.09, 0.016, -0.62, 0.165],
	[0.06, 0, -1.02, 0.135],
	[0.03, -0.006, -1.42, 0.11],
]
const plumes = (side) =>
	together(
		quills.map(([x, y, turn, long], i) =>
			petal(long, 0.07, 0.007)
				.rotateZ(turn)
				.translate(x, y, 0.004 * (i - 2)),
		),
	).rotateY(side < 0 ? PI : 0)
const covert = (side) =>
	skin(
		through(
			[
				{ z: -0.02, y: 0, w: 0.004, up: 0.012 },
				{ z: 0, y: 0, w: 0.018, up: 0.046 },
				{ z: 0.07, y: 0.018, w: 0.021, up: 0.05 },
				{ z: 0.15, y: 0.048, w: 0.017, up: 0.036 },
				{ z: 0.21, y: 0.068, w: 0.01, up: 0.02 },
				{ z: 0.23, y: 0.073, w: 0.001, up: 0.001 },
			],
			20,
		),
		16,
	).rotateY((side * PI) / 2)

// Three toes before and one behind, each ending in a claw that rests on the stone.
const claws = () =>
	together(
		[
			[-0.5, 0.098],
			[0, 0.112],
			[0.5, 0.098],
			[PI, 0.066],
		].map(([turn, long]) =>
			skin(
				through(
					[
						{ z: 0, y: 0.006, w: 0.013, up: 0.014 },
						{ z: long * 0.35, y: 0.003, w: 0.0115, up: 0.0115 },
						{ z: long * 0.66, y: 0.001, w: 0.0135, up: 0.0115 },
						{ z: long * 0.78, y: 0.002, w: 0.008, up: 0.008 },
						{ z: long * 0.92, y: 0, w: 0.0045, up: 0.005 },
						{ z: long, y: -0.008, w: 0.0005, up: 0.0005 },
					],
					15,
				),
				10,
			).rotateY(turn),
		),
	)

export function owlFigure(part) {
	const root = new THREE.Group()
	root.name = 'stick-owl'
	root.rotation.order = 'YXZ'
	const middle = new THREE.Group()
	middle.rotation.order = 'YXZ'
	root.add(middle)
	const body = new THREE.Group()
	body.scale.setScalar(SCALE)
	middle.add(body)
	const egg = [
		[0, -0.14],
		[0.045, -0.136],
		[0.095, -0.108],
		[0.13, -0.045],
		[0.146, 0.03],
		[0.136, 0.095],
		[0.095, 0.14],
		[0.045, 0.156],
		[0, 0.16],
	]
	part(thrown(egg), COAT, body)
	for (const side of sides) part(tuft(side), DIPPED, body, side * 0.085, 0.137, -0.012)
	// A stub of a tail, which has never been any help to him.
	part(
		together(
			[-0.34, 0.34, 0].map((turn, i) =>
				petal(0.13, 0.06, 0.009)
					.rotateX(PI / 2)
					.rotateY(PI / 2 + turn)
					.translate(0, 0.006 * i, 0),
			),
		),
		FEATHER,
		body,
		0,
		-0.07,
		-0.1,
	).rotation.x = -0.5
	part(bill(), 'ammoShaft', body)

	const look = gaze()
	const eyes = sides.map((side) => {
		// Everything about an eye is round in here, and flattened by half.
		const eye = new THREE.Group()
		eye.position.set(side * 0.077, 0.045, 0.116)
		eye.rotation.y = side * 0.24
		eye.scale.z = 0.5
		body.add(eye)
		const ball = new THREE.Group()
		eye.add(ball)
		part(new THREE.SphereGeometry(EYE, 36, 24).rotateX(PI / 2), look, ball, 0, 0, 0, true)
		part(new THREE.TorusGeometry(EYE, 0.0095, 12, 40).scale(1, 1, 2), 'ink', ball, 0, 0, 0, true)
		// One lid rolls down for a blink. The other is his brow, and its straight edge is the look.
		const lid = part(
			new THREE.SphereGeometry(EYE * 1.05, 28, 12, 0, 2 * PI, 0, PI / 2),
			DIPPED,
			ball,
		)
		const brow = part(
			thrown(
				[
					[0, 0],
					[0.05, -0.001],
					[0.083, 0],
					[0.0925, 0.009],
					[0.089, 0.026],
					[0.07, 0.057],
					[0.037, 0.079],
					[0, 0.086],
				],
				30,
				32,
			),
			DIPPED,
			eye,
		)
		return { side, eye: ball, lid, brow }
	})
	const wings = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.118, 0.02, -0.03)
		shoulder.rotation.order = 'YZX'
		body.add(shoulder)
		part(plumes(side), FEATHER, shoulder)
		part(covert(side), COVERT, shoulder)
		return { side, shoulder }
	})
	const legs = sides.map((side) => {
		const hip = new THREE.Group()
		hip.position.set(side * 0.09, -0.225, 0)
		middle.add(hip)
		// His breeches, and the long bare shin out of them.
		part(
			thrown(
				[
					[0, -0.088],
					[0.022, -0.09],
					[0.031, -0.078],
					[0.043, -0.045],
					[0.055, 0],
					[0.05, 0.04],
					[0, 0.06],
				],
				22,
				24,
			),
			'cream',
			hip,
		)
		part(
			thrown(
				[
					[0.021, -LEG + 0.008],
					[0.0165, -LEG + 0.028],
					[0.0135, -LEG + 0.07],
					[0.0145, -0.13],
					[0.018, -0.07],
				],
				24,
				16,
			),
			SHIN,
			hip,
		)
		const foot = part(claws(), TOE, hip, 0, -LEG + 0.011, 0)
		return { side, hip, foot }
	})
	const beak = new THREE.Group()
	beak.position.copy(BEAK)
	middle.add(beak)

	return {
		root,
		beak,
		// `sit` drops him on his bottom with his feet out, `bow` tips him towards the floor, `tip` rolls him
		// back over, `stride` is where in his step he is and `run` how much he is stepping at all.
		// `open` is the eyes, `heavy` how far the brows are down over them and `cross` how they slant; `x` and
		// `y` where he looks. `spread` is the wings, folded at nought, and `beat` where in the beat they are.
		draw(p) {
			middle.position.y =
				BELLY - (LEG - 0.03) * p.sit - 0.12 * p.bow + 0.03 * p.run * Math.abs(sin(p.stride))
			middle.rotation.set(0.95 * p.bow - 1.1 * p.tip + 0.3 * p.lean, 0, p.sway)
			for (const { side, hip, foot } of legs) {
				const swing = 0.85 * p.run * sin(p.stride + (side * PI) / 2)
				hip.rotation.x = -middle.rotation.x * (1 - p.sit) - 1.45 * p.sit + swing
				hip.scale.y = 1 - 0.35 * p.bow
				// The foot that is behind him peels off the stone, and the one before him lands flat.
				foot.rotation.x = -0.2 * p.sit - 0.7 * min(swing, 0) + 0.3 * max(swing, 0)
			}
			look.uniforms.uGaze.value.set(0.26 * p.x, 0.24 * p.y, p.pupil)
			for (const { side, eye, lid, brow } of eyes) {
				eye.scale.y = max(1, p.open)
				lid.rotation.x = -PI / 2 + 2.75 * ease(1 - p.open)
				brow.position.y = 0.1 - 0.085 * p.heavy
				brow.rotation.z = side * p.cross
				brow.scale.setScalar(max(1e-3, ease(p.heavy / 0.1)))
			}
			const beat = sin(p.beat * PI * 2)
			for (const { side, shoulder } of wings) {
				const up = 0.2 + 0.85 * beat
				shoulder.rotation.set(
					0,
					side * (1 - p.spread) * 1.35,
					side * (up * p.spread - 0.7 * (1 - p.spread)),
				)
				shoulder.scale.setScalar(0.6 + 0.4 * p.spread)
			}
			body.position.y = -0.035 * SCALE * beat * p.spread
			body.scale.set(1 + 0.16 * p.puff, 1 + 0.05 * p.puff, 1 + 0.16 * p.puff).multiplyScalar(SCALE)
		},
	}
}

// Bark with a long grain. Where it was broken or cut, the wood is pale.
const BARK = {
	name: 'owl-bark',
	role: 'driftwood',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	if (uv.y < .0005 || uv.y > .9995) return ${id('skimmerIvory')};
	float grain = uv.x * 7. + .35 * sin(uv.y * 23.) + .2 * sin(uv.y * 57.);
	float dash = fract(uv.y * 5. + .37 * floor(grain));
	return abs(fract(grain) - .5) < .07 && dash < .7 ? ${id('skimmerBack')} : ${id('driftwood')};
}`,
}
const LEAF = {
	name: 'owl-leaf',
	role: 'leaf',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float from = abs(abs(uv.x - .5) - .25);
	return from > .225 && uv.y < .9 ? ${id('yours')} : ${id('leaf')};
}`,
}
const KNOTS = [
	[-0.42, 0.008],
	[-0.17, 0.005],
	[0.33, 0.009],
	[0.72, 0.01],
	[1, 0.006],
]
// A leaf out along x on a short stalk, cupped a little, with a point that droops.
const blade = () =>
	skin(
		through(
			[
				{ z: -0.01, y: 0, w: 0.008, up: 0.008 },
				{ z: 0.03, y: 0.004, w: 0.012, up: 0.008 },
				{ z: 0.08, y: 0.012, w: 0.058, up: 0.016, down: 0.008 },
				{ z: 0.14, y: 0.016, w: 0.071, up: 0.017, down: 0.008 },
				{ z: 0.21, y: 0.008, w: 0.043, up: 0.012, down: 0.007 },
				{ z: 0.26, y: -0.009, w: 0.012, up: 0.006 },
				{ z: 0.277, y: -0.018, w: 0.0005, up: 0.0005 },
			],
			20,
		),
		14,
	).rotateY(PI / 2)

// One stick: a short piece, which he keeps, and a long one with a leaf on its end, which flowers later.
export function stickFigure(part) {
	const root = new THREE.Group()
	const { half, snap } = STICK
	// Knotted, and never quite straight except where it breaks.
	const wood = (from, to, parent) => {
		const sections = Array.from({ length: 30 }, (_, i) => {
			const k = i / 29
			const x = from + (to - from) * k
			const knot = KNOTS.reduce((n, [at, big]) => n + big * Math.exp(-(((x - at) / 0.028) ** 2)), 0)
			const r = 0.0345 - 0.0035 * x + 0.0012 * sin(x * 31) + knot
			const stray = min(1, Math.abs(x) * 6)
			return {
				z: x,
				y: 0.009 * sin(x * 7.3) * stray,
				x: 0.007 * sin(x * 5.1 + 1) * stray,
				w: r,
				up: r,
			}
		})
		return part(skin(sections, 14).rotateY(PI / 2), BARK, parent)
	}
	const short = new THREE.Group()
	const long = new THREE.Group()
	short.position.x = long.position.x = -snap
	root.add(short, long)
	wood(snap - half, 0, short)
	wood(0, half + snap, long)
	const twig = part(
		thrown(
			[
				[0.024, 0],
				[0.016, 0.06],
				[0.015, 0.12],
				[0.018, 0.17],
				[0.013, 0.195],
				[0, 0.2],
			],
			14,
			12,
		),
		BARK,
		long,
		0.72,
		0,
		0,
	)
	twig.rotation.z = -0.8
	const leaf = (parent, x, turn, size = 1) => {
		const m = part(blade(), LEAF, parent, x, 0, 0)
		m.rotation.set(turn, 0, 0.85 * Math.cos(turn))
		m.scale.setScalar(size)
		return m
	}
	leaf(long, half + snap - 0.03, 0)
	// What it grows once it has taken root.
	const leaves = [0.35, 0.52, 0.7, 0.86, 1.02].map((x, i) => leaf(long, x, i * 2.4 + 0.6, 0))
	const flowers = [
		[1.18, 0, 0.03],
		[0.86, 0.17, 0.06],
		[0.6, -0.16, 0.07],
	].map(([x, y, z], i) => {
		const g = new THREE.Group()
		g.position.set(x, y, z)
		// Its face to the road, tipped a little to the sky.
		g.rotation.set(0, -1.15, 0)
		g.userData.size = i ? 1.35 : 1.8
		long.add(g)
		const petals = [0, 1, 2, 3, 4].map((k) => {
			const a = (k / 5) * Math.PI * 2
			return new THREE.SphereGeometry(0.062, 12, 9)
				.scale(0.55, 1, 0.85)
				.translate(0.02, 0.075 * Math.cos(a), 0.075 * Math.sin(a))
		})
		part(mergeGeometries(petals), i % 2 ? 'cream' : 'ammoFletch', g)
		for (const petal of petals) petal.dispose()
		part(new THREE.SphereGeometry(0.046, 14, 10), 'ammo', g, 0.045, 0, 0)
		return g
	})
	return {
		root,
		short,
		long,
		// How far the ends lag behind the middle when they strike the doorposts.
		bend(k) {
			short.rotation.y = -k
			long.rotation.y = k
		},
		// From a bare stick at 0 to one in flower at 1, leaf by leaf.
		grow(k) {
			leaves.forEach((m, i) => m.scale.setScalar(Math.max(1e-3, ease((k * 2.2 - i * 0.2) / 0.4))))
			flowers.forEach((g, i) => {
				const u = (k - 0.52 - i * 0.12) / 0.24
				g.scale.setScalar(g.userData.size * Math.max(1e-3, ease(u) + 0.35 * bump(u)))
				g.visible = u > 0
			})
			for (const m of leaves) m.visible = k > 0
		},
	}
}
