import * as THREE from 'three'
import { ends, rolled, soft, together } from '../../../core/creatures/barquero-shapes.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { figureParts } from './figure-parts.js'

// What the Stone Follower is carved from (stone-follower.js moves it): a small hooded figure on a moulded plinth,
// in a heavy mantle that parts over a pleated robe, its hands folded under its chin and a pale face far back in
// the hood. It faces +z, 0.94 tall, and stands inside the square its plinth makes.

const { sin, cos, abs, sqrt, hypot, exp, max, min, PI } = Math
const TURN = PI * 2
const sides = [-1, 1]
const smoothstep = THREE.MathUtils.smoothstep
const lerp = THREE.MathUtils.lerp
const swell = (x, wide) => exp(-((x / wide) ** 2))
const PALE = 'skimmerIvory'
const id = (role) => `${styleId(role)}.`

// --- The mason's tools ---

// A smooth line through [x, y, …] rows, from 0 to 1.
const line = (rows) => {
	const curve = new THREE.SplineCurve(rows.map(([x, y]) => new THREE.Vector2(x, y)))
	const p = new THREE.Vector2()
	return (v) => curve.getPoint(v, p)
}
// A skin over `at(u, v, p)`: u runs to the right as you look at it, v from the top down. `print(u, v, p)` is
// where a point lies in the grain, in metres.
function skin(across, down, at, print) {
	const geometry = new THREE.PlaneGeometry(1, 1, across, down)
	const { position, uv } = geometry.attributes
	const p = new THREE.Vector3()
	for (let j = 0, n = 0; j <= down; j++)
		for (let i = 0; i <= across; i++, n++) {
			at(i / across, j / down, p)
			position.setXYZ(n, p.x, p.y, p.z)
			uv.setXY(n, ...print(i / across, j / down, p))
		}
	return soft(geometry)
}
// Carved all the way round from [radius, height] rows, top first, with the seam down its back.
function round(rows, across, down, shape) {
	const wall = line(rows)
	return skin(
		across,
		down,
		(u, v, p) => {
			const phi = (u - 0.5) * TURN
			const { x: r, y } = wall(v)
			p.set(r * sin(phi), y, r * cos(phi))
			shape?.(p, phi, v)
		},
		(u, _, p) => [(u - 0.5) * TURN * 0.2, p.y],
	)
}

// --- The grain ---

const GRAIN = /* glsl */ `
float chance(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudy(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3. - 2. * f);
	return mix(mix(chance(i), chance(i + vec2(1., 0.)), f.x), mix(chance(i + vec2(0., 1.)), chance(i + 1.), f.x), f.y);
}
// A dark grain here and there, left out where it would only shimmer.
bool flecked(vec2 m) {
	vec2 q = m * 95.;
	vec2 i = floor(q);
	vec2 off = vec2(chance(i + 3.), chance(i + 9.)) * .5 + .25;
	return fwidth(q.x) + fwidth(q.y) < .9 && chance(i) > .93 && length(fract(q) - off) < .2;
}`
const print = (body) => ({
	glsl: /* glsl */ `${GRAIN}
float printId(vec2 uv) {
	${body}
	return uStyleId;
}`,
})
// Lichen has settled on the mantle from the hem up, and two lines are cut round it above the hem.
const MANTLE = print(/* glsl */ `
	float age = .62 * cloudy(uv * 15.) + .38 * cloudy(uv * 62. + 7.);
	if (age > .74 + .25 * smoothstep(.2, .5, uv.y)) return ${id('sand')};
	float hem = uv.y - .172 - .004 * sin(uv.x * 41.);
	if (abs(hem) < .0022 || abs(hem - .014) < .0016) return ${id('seaTeal')};
	if (flecked(uv)) return ${id('seaTeal')};`)
const PLAIN = print(/* glsl */ `if (flecked(uv)) return ${id('seaTeal')};`)
// The crack begins where the hood is chipped and runs to its rim.
const HOOD = print(/* glsl */ `
	float age = .62 * cloudy(uv * 15. + 31.) + .38 * cloudy(uv * 62.);
	if (age > .8) return ${id('sand')};
	float wander = .075 + .007 * sin(uv.y * 75.) + .004 * sin(uv.y * 190.);
	if (uv.y > .0 && abs(uv.x - wander) < .0026) return ${id('ink')};
	if (flecked(uv)) return ${id('seaTeal')};`)
const PLINTH = print(/* glsl */ `if (flecked(uv)) return ${id('driftwood')};`)
// U and V are where a point is on the face, across and up.
const FACE = print(/* glsl */ `
	float lip = -.0735 - 2.5 * uv.x * uv.x;
	if (abs(uv.x) < .029 && abs(uv.y - lip) < .0021) return ${id('ink')};
	float wander = .05 + .005 * sin(uv.y * 110.) + .22 * (uv.y - .05);
	if (uv.y > .047 && abs(uv.x - wander) < .0018) return ${id('ink')};`)
// A heavy lid, and under it an eye that has found you.
const EYE = {
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float lid = .12 - .25 * uv.x * uv.x;
	if (uv.y > lid) return uStyleId;
	if (uv.y > lid - .17 || length(uv + vec2(0., .1)) < .36) return ${id('ink')};
	return ${id('cream')};
}`,
}

// --- The plinth ---

// A square worn round at the corners: a broad foot, a hollow, and a lip for the robe to stand on.
const plinthShape = () =>
	round(
		[
			[0, 0.12],
			[0.19, 0.12],
			[0.236, 0.118],
			[0.25, 0.107],
			[0.243, 0.093],
			[0.227, 0.08],
			[0.23, 0.063],
			[0.262, 0.05],
			[0.28, 0.038],
			[0.28, 0.012],
			[0.272, 0],
		],
		56,
		24,
		(p, phi) => {
			const square = (abs(sin(phi)) ** 5 + abs(cos(phi)) ** 5) ** (-1 / 5)
			// Somebody has knocked a corner off it.
			const chip = 1 - 0.075 * swell(phi - 0.83, 0.13) * smoothstep(p.y, 0.02, 0.06)
			p.x *= square * chip
			p.z *= square * chip
		},
	)

// --- The cloth ---

// The robe beneath, in narrow pleats that gather at the chest and spread on the stone.
const robeShape = () =>
	round(
		[
			[0.11, 0.62],
			[0.13, 0.54],
			[0.137, 0.42],
			[0.155, 0.27],
			[0.19, 0.16],
			[0.212, 0.128],
			[0.2, 0.119],
		],
		132,
		12,
		(p, phi) => {
			const low = smoothstep(0.6 - p.y, 0, 0.35)
			const pleat = sqrt(abs(cos(11 * phi + 0.35 * sin(3 * phi)))) - 0.6
			const out = 1 + (0.019 * (0.35 + 0.65 * low) * pleat) / hypot(p.x, p.z)
			p.x *= out
			p.z *= out * 0.97
		},
	)

// How far round from the front the mantle has parted, at a height.
const parted = (y) =>
	0.3 +
	0.34 * swell(y - 0.5, 0.09) +
	0.3 * smoothstep(0.42 - y, 0, 0.28) -
	0.2 * swell(y - 0.62, 0.05)
const fall = line([
	[0.1, 0.665],
	[0.165, 0.62],
	[0.208, 0.54],
	[0.222, 0.45],
	[0.215, 0.35],
	[0.228, 0.24],
	[0.256, 0.16],
	[0.262, 0.137],
	[0.25, 0.126],
	[0.225, 0.135],
])
// The mantle at `phi`. It hangs from the elbows, so its folds run together there and open towards the hem.
function drape(phi, v, p) {
	const { x: r, y } = fall(v)
	const low = smoothstep(0.6 - y, 0, 0.44)
	const side = sin(phi)
	const way = phi + 0.16 * sin(2 * phi + 0.6) + 0.5 * (y - 0.45) * side * cos(phi)
	const ridge = abs(cos(4.5 * way + 0.5)) ** 0.75 - 0.62
	const small = cos(9 * way + 1.3)
	// The forearms push it out on either hand.
	const elbow =
		0.034 *
		swell(y - 0.465, 0.075) *
		swell(abs(sin(phi)) - 0.95, 0.3) *
		smoothstep(cos(phi), -0.5, 0.1)
	const out = r + (0.01 + 0.036 * low) * ridge + 0.004 * low * small + elbow
	p.set(out * side, y + 0.006 * low * sin(3 * phi + 1), out * cos(phi) * lerp(0.84, 0.94, low))
}
const mantleShape = () => {
	const body = skin(
		96,
		30,
		(u, v, p) => {
			const gap = parted(fall(v).y)
			// From one edge round the back to the other; each edge turns in over itself.
			const phi = lerp(gap, TURN - gap, u)
			drape(phi, v, p)
			const edge = 1 - 0.11 * max(0, 1 - min(u, 1 - u) / 0.012) ** 2
			p.x *= edge
			p.z *= edge
		},
		(u, v, p) => [lerp(parted(p.y), TURN - parted(p.y), u) * 0.2, p.y],
	)
	// A rolled border down either side of the opening.
	const at = new THREE.Vector3()
	const borders = sides.map((side) =>
		rolled(
			Array.from({ length: 12 }, (_, i) => {
				const v = lerp(0.1, 0.8, i / 11)
				drape(side * (parted(fall(v).y) + 0.045), v, at)
				return [at.x * 0.975, at.y, at.z * 0.975]
			}),
			(u) => 0.017 * ends(u, 0.05, 0.04),
			34,
			10,
		),
	)
	return together([body, ...borders])
}

// A thick collar in three soft rolls, lowest in front.
const collarShape = () =>
	round(
		[
			[0.085, 0.69],
			[0.118, 0.704],
			[0.147, 0.69],
			[0.152, 0.672],
			[0.17, 0.66],
			[0.186, 0.64],
			[0.184, 0.617],
			[0.196, 0.602],
			[0.193, 0.578],
			[0.16, 0.57],
		],
		48,
		24,
		(p, phi) => {
			const front = swell(phi, 1)
			p.y -= 0.032 * front + 0.006 * sin(2 * phi + 0.8) * (1 - front)
			p.z = p.z * 0.86 + 0.012 * front
			p.x *= 0.99
		},
	)

// Bell sleeves, hollow at the wrist, that hang a little below the hands.
const sleeveShape = (side) =>
	round(
		[
			[0, -0.015],
			[0.03, -0.01],
			[0.04, 0.012],
			[0.05, 0.016],
			[0.056, 0.006],
			[0.053, -0.02],
			[0.047, -0.06],
			[0.036, -0.1],
			[0.015, -0.118],
		],
		30,
		18,
		(p, phi) => {
			const wrist = smoothstep(p.y, -0.11, 0.01)
			const fold = 1 + 0.07 * wrist * cos(5 * phi + side)
			p.x *= fold
			p.z *= fold
			if (p.z > 0) p.z *= 1 + 0.5 * wrist
		},
	)
		// Its mouth looks inwards along x, and the slack of it hangs down.
		.rotateX(PI / 2)
		.applyMatrix4(
			new THREE.Matrix4()
				.lookAt(
					new THREE.Vector3(side * 0.045, 0.515, 0.168),
					new THREE.Vector3(side * 0.2, 0.455, 0.06),
					THREE.Object3D.DEFAULT_UP,
				)
				.setPosition(side * 0.052, 0.514, 0.163),
		)

// One hand closed over the other, with the thumbs crossed on top.
function handsShape() {
	const ball = (x, y, z, w, h, d) =>
		soft(new THREE.SphereGeometry(1, 20, 14).scale(w, h, d)).translate(x, y, z)
	const fingers = [0, 1, 2, 3].map((i) => {
		const y = 0.549 - i * 0.0205
		const long = [0.9, 1, 0.97, 0.84][i]
		return rolled(
			[
				[0.048, y + 0.006, 0.182],
				[0.03, y + 0.004, 0.208],
				[0.002, y, 0.215],
				[-0.028 * long, y - 0.003, 0.206],
				[-0.046 * long, y - 0.005, 0.186],
			],
			(u) =>
				(0.0142 + 0.0016 * swell(u - 0.3, 0.1) + 0.0008 * swell(u - 0.62, 0.08)) *
				ends(u, 0.05, 0.1),
			20,
			10,
		)
	})
	const thumb = (side, lift) =>
		rolled(
			[
				[side * 0.046, 0.548, 0.172],
				[side * 0.026, 0.569 + lift, 0.184],
				[side * -0.002, 0.574 + lift, 0.194],
				[side * -0.022, 0.569 + lift, 0.198],
			],
			(u) => (0.0125 - 0.002 * u) * ends(u, 0.06, 0.14),
			16,
			10,
		)
	return together([
		ball(0.032, 0.521, 0.177, 0.034, 0.043, 0.026),
		ball(-0.03, 0.518, 0.174, 0.034, 0.043, 0.026),
		// The fingers are only half cut free of this, so the grooves between them stay shallow.
		ball(0, 0.518, 0.189, 0.054, 0.045, 0.035),
		...fingers,
		thumb(-1, 0),
		thumb(1, 0.014),
	])
}

// --- The head ---

// The hood goes round an axis from the back of the head to the face: out over the crown, round a thick rim and back in.
function hoodShape() {
	const wall = line([
		[0, 0.02],
		[0.09, 0.022],
		[0.112, 0.05],
		[0.118, 0.1],
		[0.129, 0.122],
		[0.146, 0.118],
		[0.156, 0.095],
		[0.161, 0.05],
		[0.163, 0],
		[0.153, -0.06],
		[0.117, -0.118],
		[0.06, -0.146],
		[0, -0.15],
	])
	return skin(
		60,
		40,
		(u, v, p) => {
			const phi = (0.5 - u) * TURN // from the crown
			const { x: r, y: z } = wall(v)
			const outside = smoothstep(v, 0.34, 0.5)
			const back = smoothstep(-z, -0.06, 0.13)
			// Cloth drawn back from the rim in a few slack folds.
			const fold = abs(cos(3.5 * phi)) - 0.64
			let out = r * (1 + 0.05 * outside * (1 - back * 0.5) * fold * smoothstep(abs(phi), 0.25, 0.9))
			// A blunt peak at the crown, and the piece that has gone from it.
			out += 0.014 * swell(phi, 0.5) * swell(z + 0.015, 0.09) * outside
			const gone = hypot((phi - 0.5) * 0.16, (z - 0.07) * 0.9)
			out -= 0.02 * outside * (1 - smoothstep(gone, 0.014, 0.034))
			p.set(out * sin(phi), out * cos(phi), z)
			if (p.y < 0) p.y *= 0.95
			// The crown leans out over the face.
			p.z += 0.2 * max(0, p.y - 0.04) * smoothstep(z, -0.05, 0.1)
		},
		(u, _, p) => [(0.5 - u) * TURN * 0.16, p.z],
	)
}

// A long, solemn face: brow and nose cut in one stroke, deep sockets, and a mouth that keeps what it knows.
const faceShape = () =>
	skin(
		44,
		48,
		(u, v, p) => {
			const a = (u - 0.5) * PI
			const b = (0.5 - v) * PI
			const x = 0.113 * sin(a) * cos(b) * (1 - 0.16 * max(0, -sin(b)))
			const y = 0.126 * sin(b)
			const on = (cx, cy, w, h = w) => swell(abs(x) - cx, w) * swell(y - cy, h)
			let out = 0.085 * cos(a) * cos(b)
			out += 0.019 * swell(y - 0.042 + 1.2 * x * x, 0.0145) * swell(x, 0.085)
			out -= 0.015 * on(0.045, 0.006, 0.027, 0.024)
			out += 0.006 * on(0.058, -0.04, 0.03, 0.026)
			const along = smoothstep(0.05 - y, 0, 0.082)
			const tip = smoothstep(y, -0.041, -0.028)
			out +=
				lerp(0.014, 0.038, along) *
				tip *
				swell(x, lerp(0.0135, 0.02, along)) *
				smoothstep(0.085 - y, 0, 0.06)
			out += 0.006 * on(0, -0.064, 0.026, 0.007) + 0.0075 * on(0, -0.084, 0.022, 0.008)
			out -= 0.005 * on(0, -0.0735, 0.027, 0.0035)
			out += 0.007 * on(0, -0.108, 0.026, 0.014)
			p.set(x, y, 0.034 + out)
		},
		(_u, _v, p) => [p.x, p.y],
	)
const eyesShape = () =>
	together(
		sides.map((side) => {
			const eye = new THREE.SphereGeometry(1, 24, 18)
			const { position, uv } = eye.attributes
			for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i), position.getY(i))
			return soft(eye)
				.scale(0.0275, 0.0215, 0.0165)
				.rotateZ(side * 0.07)
				.rotateY(side * 0.2)
				.translate(side * 0.046, 0.005, 0.097)
		}),
	)

export function followerFigure() {
	const { own, dispose } = figureParts()
	const root = new THREE.Group()
	root.name = 'stone-follower'
	const head = new THREE.Group()
	root.add(head)
	const add = (parent, geometry, role, print) =>
		parent.add(new THREE.Mesh(own(geometry), own(makeStyleMaterial(role, { print }))))

	add(root, plinthShape(), 'sand', PLINTH)
	add(root, together([robeShape(), ...sides.map(sleeveShape)]), 'scenery', PLAIN)
	add(root, mantleShape(), 'scenery', MANTLE)
	add(root, collarShape(), 'scenery', PLAIN)
	add(root, handsShape(), PALE)
	add(head, hoodShape(), 'scenery', HOOD)
	add(head, faceShape(), PALE, FACE)
	add(head, eyesShape(), PALE, EYE)

	return {
		root,
		// At home it stands straight. Once it is after you its head is sunk and on one side.
		pose(following) {
			head.position.set(following ? 0.044 : 0, following ? 0.742 : 0.775, following ? 0.048 : 0)
			head.rotation.set(following ? -0.17 : -0.05, 0, following ? -0.32 : 0)
		},
		dispose,
	}
}
