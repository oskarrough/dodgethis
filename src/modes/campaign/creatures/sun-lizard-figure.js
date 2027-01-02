import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { clamp, ease } from './motion.js'
import { skin, through } from './skin.js'

// The sun lizard, as a potter would make him: thrown in one smooth piece, dipped in teal that has pooled
// along his back and run down his sides, and left bare clay where he stands. So is the end of his tail,
// where it comes away. He faces +z. The tail hangs on the trunk, or lies wherever `drop` puts it.

const { cos, sin, PI, max } = Math
const SIZE = 1.5
const TALL = 0.05 // from the stone to the middle of him, lying down
const RUMP = -0.16
export const RUMP_AT = RUMP * SIZE // in metres, when he lies at home
const JOINTS = 7 // what `wag` counts along the tail
const LONG = 0.43
const sides = [-1, 1]
const id = (role) => `${styleId(role)}.`

// `uv.x` runs round from the belly with 0.5 on top, `uv.y` from tail to nose. A glint sits where the sun
// would on a wet glaze.
const glaze = /* glsl */ `
float height(vec2 uv) { return -cos(uv.x * 6.28318); }
bool glint(float at) { return reflect(-uLightDir, normalize(vNormalV)).z > at; }
`
const coat = /* glsl */ `${glaze}
float printId(vec2 uv) {
	if (uv.y < .1) return ${id('terracotta')};
	float up = height(uv);
	if (up < -.62 + .06 * sin(uv.y * 31.)) return ${id('skimmerIvory')};
	if (glint(.965 + 5. * (uv.y - .74) * (uv.y - .74))) return ${id('cream')};
	if (glint(.98 + 9. * (uv.y - .36) * (uv.y - .36))) return ${id('cream')};
	float run = .5 + .5 * sin(uv.y * 44. + (uv.x > .5 ? 1.7 : 0.));
	return up > .78 - .5 * run * run ? ${id('lizardGlaze')} : ${id('seaTeal')};
}`
// A long mouth, turned up at the corner, and two nostrils.
const face = /* glsl */ `${glaze}
float printId(vec2 uv) {
	float side = abs(uv.x - .5);
	float back = clamp((.9 - uv.y) / .5, 0., 1.);
	float mouth = .292 - .05 * back * back * back + .012 * sin(back * 6.28318);
	if (uv.y > .4 && abs(side - mouth) < .0095) return ${id('ink')};
	if (length(vec2((side - .1) * .55, uv.y - .9)) < .016) return ${id('ink')};
	if (side > mouth) return ${id('skimmerIvory')};
	if (glint(.965)) return ${id('cream')};
	float crown = .15 - .13 * smoothstep(.35, .85, uv.y) + .02 * sin(uv.y * 40.);
	return side < crown ? ${id('lizardGlaze')} : ${id('seaTeal')};
}`
// An eye looks along the pole of its sphere, where `uv.y` is 1.
const gaze = /* glsl */ `
float printId(vec2 uv) {
	vec2 p = (1. - uv.y) * vec2(cos(uv.x * 6.28318), sin(uv.x * 6.28318));
	if (length(p - vec2(-.07, .07)) < .045) return ${id('cream')};
	float r = length(p);
	return r < .17 ? ${id('ink')} : r < .47 ? ${id('pufferHoney')} : ${id('seaTeal')};
}`
// The dip stops short of the wrist.
const dipped = /* glsl */ `${glaze}
float printId(vec2 uv) {
	if (uv.y > .8 + .035 * sin(uv.x * 12.56637)) return ${id('terracotta')};
	return glint(.97) ? ${id('cream')} : ${id('seaTeal')};
}`
// Rings that close up towards the tip, over bare clay where it broke.
const banded = /* glsl */ `${glaze}
float printId(vec2 uv) {
	if (uv.y < .025) return ${id('terracotta')};
	if (glint(.97 + 2.5 * (uv.y - .12) * (uv.y - .12))) return ${id('cream')};
	if (uv.y > .93) return ${id('lizardGlaze')};
	float ring = fract(5.5 * pow(uv.y, .85) + .035 * sin(uv.x * 18.84956));
	return ring < .56 ? ${id('skimmerFur')} : ${id('skimmerIvory')};
}`

// Round lengths that are bent afresh every frame. `bend(n, at, across)` takes the nth: `at(u, out)` gives its
// middle line, `across` is the way its rings are turned, and `thick(u)` is how stout it is.
function bendy(count, rings, around, thick, reach) {
	const row = around + 1
	const size = count * (rings + 1) * row
	const geometry = new THREE.BufferGeometry()
	const field = (name, width) => {
		const attribute = new THREE.BufferAttribute(new Float32Array(size * width), width)
		geometry.setAttribute(name, attribute)
		return attribute
	}
	const position = field('position', 3).setUsage(THREE.DynamicDrawUsage)
	const normal = field('normal', 3).setUsage(THREE.DynamicDrawUsage)
	const uv = field('uv', 2)
	const index = []
	for (let n = 0; n < count; n++)
		for (let i = 0; i <= rings; i++)
			for (let k = 0; k <= around; k++) {
				const a = (n * (rings + 1) + i) * row + k
				uv.setXY(a, k / around, i / rings)
				if (i < rings && k < around) index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
			}
	geometry.setIndex(index)
	// It never leaves here, and need not be measured again each frame.
	geometry.boundingSphere = new THREE.Sphere(...reach)
	const middle = Array.from({ length: rings + 1 }, () => new THREE.Vector3())
	const ahead = new THREE.Vector3()
	const wide = new THREE.Vector3()
	const high = new THREE.Vector3()
	const out = new THREE.Vector3()
	return {
		geometry,
		bend(n, at, across) {
			middle.forEach((point, i) => at(i / rings, point))
			for (let i = 0; i <= rings; i++) {
				ahead.subVectors(middle[Math.min(i + 1, rings)], middle[max(i - 1, 0)]).normalize()
				wide.crossVectors(across, ahead).normalize()
				high.crossVectors(ahead, wide)
				const r = thick(i / rings)
				for (let k = 0; k <= around; k++) {
					const a = (k / around) * 2 * PI
					const v = (n * (rings + 1) + i) * row + k
					out.copy(high).multiplyScalar(-cos(a)).addScaledVector(wide, sin(a))
					normal.setXYZ(v, out.x, out.y, out.z)
					out.multiplyScalar(r).add(middle[i])
					position.setXYZ(v, out.x, out.y, out.z)
				}
			}
			position.needsUpdate = true
			normal.needsUpdate = true
		},
	}
}

// Full just behind the break, then a long taper to a fine round end.
const tailThick = (u) =>
	(u < 0.02 ? u / 0.02 : 1) *
	(0.0285 + 0.0045 * sin(PI * clamp(u / 0.3))) *
	(1 - 0.86 * u ** 0.9) *
	Math.sqrt(clamp((1 - u) / 0.03))
// A good thigh, a knee, and a fine wrist.
const legThick = (u) => 0.0235 - 0.0125 * ease(u / 0.85) + 0.002 * sin(PI * clamp((u - 0.3) / 0.4))

// A low palm, and four stout toes with round ends.
function footShape() {
	const palm = new THREE.SphereGeometry(0.018, 12, 8).scale(1, 0.55, 1.1).translate(0, 0.001, 0.002)
	const toes = [-0.95, -0.32, 0.32, 0.95].map((turn, i) => {
		const long = [0.033, 0.042, 0.042, 0.033][i]
		const sections = [
			{ z: 0, y: 0.001, w: 0.0085, up: 0.007 },
			{ z: long * 0.5, y: 0.003, w: 0.0068, up: 0.0055 },
			{ z: long * 0.82, y: -0.002, w: 0.0092, up: 0.0055 },
			{ z: long * 0.97, y: -0.003, w: 0.0066, up: 0.004 },
			{ z: long, y: -0.003, w: 0.0004, up: 0.0004 },
		]
		return skin(through(sections, 9), 8).rotateY(turn)
	})
	const foot = mergeGeometries([palm, ...toes])
	for (const g of [palm, ...toes]) g.dispose()
	return foot
}

export function sunLizardFigure() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const paint = (role, glsl) => own(makeStyleMaterial(role, glsl && { print: { glsl } }))
	const add = (geometry, material, parent) => {
		const mesh = new THREE.Mesh(own(geometry), material)
		parent.add(mesh)
		return mesh
	}
	const pooled = paint('lizardGlaze')

	const root = new THREE.Group()
	root.name = 'sun-lizard'
	root.rotation.order = 'YXZ'
	root.scale.setScalar(SIZE)
	const trunk = new THREE.Group()
	root.add(trunk)
	const back = [
		{ z: -0.164, y: 0, w: 0.027, up: 0.027 },
		{ z: -0.15, y: 0, w: 0.032, up: 0.03 },
		{ z: -0.11, y: 0, w: 0.042, up: 0.034, down: 0.033 },
		{ z: -0.06, y: 0, w: 0.053, up: 0.04, down: 0.039 },
		{ z: 0, y: 0, w: 0.065, up: 0.046, down: 0.043 },
		{ z: 0.05, y: 0, w: 0.066, up: 0.048, down: 0.042 },
		{ z: 0.09, y: 0.002, w: 0.056, up: 0.044, down: 0.038 },
		{ z: 0.125, y: 0.007, w: 0.044, up: 0.034, down: 0.034 },
		{ z: 0.165, y: 0.012, w: 0.036, up: 0.026, down: 0.026 },
	]
	add(skin(through(back, 36), 24), paint('seaTeal', coat), trunk)
	// A crest of small thumbed petals, highest over the shoulders.
	const crest = Array.from({ length: 13 }, (_, i) => {
		const u = i / 12
		const big = 0.7 + 0.5 * sin(PI * (0.2 + 0.7 * (1 - u)))
		const z = 0.105 - 0.235 * u
		const high = 0.041 - 0.014 * ease((u - 0.4) / 0.6)
		const petal = [
			{ z: -0.006, y: -0.008, w: 0.007, up: 0.01 },
			{ z: 0.01, y: 0, w: 0.0062, up: 0.0085 },
			{ z: 0.021, y: 0.006, w: 0.0035, up: 0.005 },
			{ z: 0.027, y: 0.011, w: 0.0004, up: 0.0004 },
		]
		return skin(through(petal, 8), 8).rotateY(PI).scale(big, big, big).translate(0, high, z)
	})
	add(mergeGeometries(crest), pooled, trunk)
	for (const g of crest) g.dispose()

	const head = new THREE.Group()
	head.position.set(0, 0.012, 0.14)
	head.rotation.order = 'ZYX'
	trunk.add(head)
	const skull = [
		{ z: -0.03, y: 0, w: 0.026, up: 0.02 },
		{ z: -0.012, y: 0.001, w: 0.045, up: 0.03, down: 0.028 },
		{ z: 0.018, y: 0.002, w: 0.06, up: 0.037, down: 0.031 }, // the jowls
		{ z: 0.045, y: 0.002, w: 0.056, up: 0.037, down: 0.029 },
		{ z: 0.072, y: 0, w: 0.043, up: 0.027, down: 0.025 },
		{ z: 0.1, y: -0.002, w: 0.035, up: 0.021, down: 0.021 },
		{ z: 0.124, y: -0.002, w: 0.029, up: 0.019, down: 0.018 },
		{ z: 0.138, y: -0.002, w: 0.018, up: 0.013, down: 0.013 },
		{ z: 0.143, y: -0.002, w: 0.001, up: 0.001 },
	]
	add(skin(through(skull, 34), 28), paint('seaTeal', face), head)

	// Each eye stands in a turret, under a lid that never quite gets out of its way.
	const EYE = 0.022
	const balls = sides.map((side) =>
		new THREE.SphereGeometry(EYE, 20, 14)
			.rotateX(PI / 2 - 0.45) // up, to where you stand
			.rotateY(side * 1.02)
			.translate(side * 0.041, 0.024, 0.046),
	)
	add(mergeGeometries(balls), paint('seaTeal', gaze), head)
	for (const g of balls) g.dispose()
	const lids = sides.map((side) => {
		const socket = new THREE.Group()
		socket.position.set(side * 0.041, 0.024, 0.046)
		socket.rotation.y = side * 1.02
		head.add(socket)
		return add(new THREE.SphereGeometry(EYE * 1.1, 18, 8, 0, 2 * PI, 0, PI / 2), pooled, socket)
	})

	const limbs = bendy(4, 12, 12, legThick, [new THREE.Vector3(0, 0.05, 0), 0.3])
	add(limbs.geometry, paint('seaTeal', dipped), root)
	const clay = paint('terracotta')
	const sole = own(footShape())
	const legs = [-1, 1].flatMap((end) =>
		sides.map((side) => {
			const foot = new THREE.Mesh(sole, clay)
			root.add(foot)
			return { end, side, foot }
		}),
	)

	const whip = bendy(1, 44, 14, tailThick, [new THREE.Vector3(0, 0, -LONG / 2), LONG * 0.75])
	const tail = add(whip.geometry, paint('skimmerFur', banded), trunk)
	// It comes down to the stone behind him, `high` below where it joins, and turns up again at the tip.
	function bendTail(wag, high) {
		const step = LONG / 44
		let x = 0
		let z = 0
		let heading = 0
		whip.bend(
			0,
			(u, point) => {
				if (u > 0) {
					heading += (wag(u * JOINTS) * JOINTS) / 44
					// The first ring closes the end, nearly flat, as a pot breaks.
					const far = u < 1.5 / 44 ? 0.2 * step : step
					x -= far * sin(heading)
					z -= far * cos(heading)
				}
				const down = (high - tailThick(u * 0.95) - 0.002) * ease(u / 0.6)
				point.set(x, 0.03 * ease((u - 0.72) / 0.28) - down, z)
			},
			up,
		)
	}

	const hip = new THREE.Vector3()
	const knee = new THREE.Vector3()
	const toe = new THREE.Vector3()
	const up = new THREE.Vector3(0, 1, 0)
	const fore = new THREE.Vector3(0, 0, 1)
	return {
		root,
		tail,
		dispose() {
			for (const thing of owned) thing.dispose()
		},
		// `press` lifts him on his arms, `stride` walks, `hot` is the diagonal pair he holds off the stone
		// (-1, 0 or 1) and `wag` bends the tail, so many joints along it.
		draw({
			along,
			out,
			up: high,
			yaw,
			pitch,
			spin,
			press,
			stride,
			pace,
			hot,
			nod,
			look,
			turn,
			shut,
			wag,
		}) {
			root.position.set(out, high, along)
			root.rotation.set(pitch, yaw, 0)
			root.rotateY(spin)
			const tall = TALL + 0.055 * press
			trunk.position.y = tall
			trunk.rotation.x = -0.28 * press
			trunk.rotation.y = 0.16 * pace * sin(stride)
			if (tail.parent === trunk) {
				// It stays level behind him, whatever his shoulders do.
				tail.rotation.x = 0.28 * press
				bendTail(wag, tall + RUMP * sin(0.28 * press))
			} else bendTail(wag, TALL * 0.75)
			head.rotation.set(nod, look, turn)
			for (const lid of lids) lid.rotation.x = -0.35 + 1.9 * clamp(shut)
			legs.forEach(({ end, side, foot }, n) => {
				const pair = end * side
				const swing = sin(stride + (pair > 0 ? 0 : PI))
				const lift = max(0, cos(stride + (pair > 0 ? 0 : PI))) * pace
				const cool = max(0, hot * pair)
				hip.set(side * 0.04, tall - 0.006 + end * 0.02 * press, end * 0.085)
				toe.set(
					side * (0.068 + 0.03 * cool),
					0.008 + 0.03 * lift + 0.05 * cool,
					end * 0.115 + 0.045 * swing * pace,
				)
				foot.position.copy(toe)
				foot.rotation.y = side * 0.2
				toe.y += 0.005
				// Elbows back and knees forward, out to the side and a little above the line.
				knee.addVectors(hip, toe).multiplyScalar(0.5)
				knee.x += side * 0.045
				knee.y += 0.022
				knee.z -= end * 0.03
				limbs.bend(
					n,
					(u, point) =>
						point
							.copy(hip)
							.multiplyScalar((1 - u) ** 2)
							.addScaledVector(knee, 2 * u * (1 - u))
							.addScaledVector(toe, u * u),
					fore,
				)
			})
		},
		wear() {
			trunk.add(tail)
			tail.position.set(0, 0, RUMP)
			tail.rotation.set(0, 0, 0)
			tail.scale.setScalar(1)
		},
		// On the stone by itself, in the space he is drawn in.
		drop({ along, high, yaw, roll }) {
			root.parent.add(tail)
			tail.position.set(0, TALL * 0.75 * SIZE + high, along)
			tail.rotation.set(0, yaw, roll)
			tail.scale.setScalar(SIZE)
		},
	}
}
