import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER, makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { easeOver } from './motion.js'

// What Sopor is fired from, and the pool he sleeps beside (sopor.js has the rules of the game). Four
// plates of cuttlebone lie over one another on his back, toasted at the lip, and the crack across the
// upper two was mended with three staples. Under them he has a pleated foot, one shut eye and one arm.
// He faces +z, out over the water.
//
// His reflection is the same clay pressed flat, face up, with the blue of the pool in its glaze. Its
// eye is open. It has no sun of its own, and is lit as he is, from over your left shoulder.

export const RADIUS = 1.115 // of the water
export const SHORE = 1.04 // from his middle to the middle of the water
export const STRETCH = 1.775 // how much longer he is in the water
const { sin, cos, abs, sign, sqrt, max, min, PI } = Math
const TURN = PI * 2
const V = THREE.Vector3
const smoothstep = THREE.MathUtils.smoothstep
const lerp = THREE.MathUtils.lerp

// --- The glazes ---

// Each is dark where it pools, `lit` in the sun and `thin` where it runs off an edge. `clay` is what
// lies under it.
const GLAZES = {
	bone: {
		clay: 'skimmerIvory',
		deep: [0.5, 0.35, 0.36],
		lit: [0.93, 0.78, 0.57],
		thin: [0.72, 0.4, 0.2],
	},
	plum: {
		clay: 'enamelDusk',
		deep: [0.05, 0.03, 0.12],
		lit: [0.2, 0.11, 0.33],
		thin: [0.5, 0.33, 0.55],
	},
	lid: {
		clay: 'enamelViolet',
		deep: [0.12, 0.06, 0.18],
		lit: [0.36, 0.2, 0.42],
		thin: [0.68, 0.45, 0.58],
	},
	cup: {
		clay: 'skimmerIvory',
		deep: [0.55, 0.33, 0.27],
		lit: [1, 0.76, 0.46],
		thin: [1, 0.9, 0.7],
	},
	well: {
		clay: 'skimmerBack',
		deep: [0.13, 0.05, 0.1],
		lit: [0.4, 0.2, 0.19],
		thin: [0.7, 0.42, 0.3],
	},
	red: {
		clay: 'terracotta',
		deep: [0.25, 0.05, 0.05],
		lit: [0.64, 0.17, 0.08],
		thin: [0.9, 0.45, 0.25],
	},
	amber: { clay: 'cream', deep: [0.8, 0.5, 0.2], lit: [1, 0.8, 0.38], thin: [1, 0.93, 0.7] },
	ink: { clay: 'ink', deep: [0.014, 0.016, 0.05], lit: [0.02, 0.024, 0.07], thin: [0.1, 0.1, 0.2] },
}
const names = Object.keys(GLAZES)
const WATER = new THREE.Color('#3a6380')
const SUN = new V(-0.35, 0.75, 0.56).normalize()

// Every point carries its glaze and how far along the grain it lies (uv), and how thick the glaze is there
// (aCoat): 0 is bare clay, 0.5 a full coat and 1 an edge.
const clay = () =>
	makeStyleMaterial('skimmerIvory', {
		print: {
			glsl: /* glsl */ `
const float CLAY[${names.length}] = float[${names.length}](${names.map((n) => `${styleId(GLAZES[n].clay)}.`).join(',')});
float printId(vec2 uv) { return CLAY[int(uv.x + .5)]; }`,
		},
	})
function glaze(light, wet) {
	const shades = (key) => ({ value: names.map((n) => new V(...GLAZES[n][key])) })
	return new THREE.ShaderMaterial({
		uniforms: {
			uLightDir: wet ? { value: SUN } : light,
			uDeep: shades('deep'),
			uLit: shades('lit'),
			uThin: shades('thin'),
			uWater: { value: WATER },
		},
		defines: wet ? { WET: 1 } : {},
		transparent: !wet,
		depthWrite: wet,
		polygonOffset: !wet,
		polygonOffsetUnits: -1,
		vertexShader: /* glsl */ `
			attribute float aCoat;
			varying vec3 p, n, eye;
			varying vec2 grain;
			varying float coat;
			void main() {
				p = position;
				grain = uv;
				coat = aCoat;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
				#ifdef WET
					n = normal;
					eye = vec3(0., 0., 1.);
				#else
					n = normalMatrix * normal;
					eye = -mvPosition.xyz;
				#endif
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 uLightDir, uWater;
			uniform vec3 uDeep[${names.length}], uLit[${names.length}], uThin[${names.length}];
			varying vec3 p, n, eye;
			varying vec2 grain;
			varying float coat;
			vec3 chance(vec3 c) {
				c = fract(c * vec3(.1031, .1030, .0973));
				c += dot(c, c.yxz + 33.33);
				return fract((c.xxy + c.yxx) * c.zyx);
			}
			// Iron in the clay, come up through the glaze in the kiln.
			float specks(vec3 at, float few) {
				vec3 cell = floor(at), r = chance(cell);
				float size = .1 + .24 * r.y * r.y;
				float d = length(at - cell - .35 - .3 * r);
				float aa = length(fwidth(at)) * .6;
				return step(few, r.z) * (1. - smoothstep(size - aa, size + aa, d)) * (1. - smoothstep(.5, 1.2, aa));
			}
			void main() {
				int which = int(grain.x + .5);
				vec3 N = normalize(n), V = normalize(eye);
				float sun = smoothstep(-.45, .85, dot(N, uLightDir));
				float gleam = dot(reflect(-V, N), uLightDir);
				vec3 c = mix(uDeep[which], uLit[which], sun) * (.78 + .22 * smoothstep(.1, .7, coat));
				if (which == 0) {
					// A cuttlebone grows a line at a time, out towards the lip.
					float line = grain.y * 9. + .16 * sin(p.x * 17.) + .08 * sin(p.x * 41. + 2.);
					float soft = fwidth(line);
					float groove = 1. - smoothstep(.07, .13 + soft, abs(fract(line) - .5));
					c *= 1. - .17 * groove * (1. - smoothstep(.25, .6, soft));
					c = mix(c, uThin[0] * (.5 + .4 * sun), .62 * specks(p * 19., .7));
				}
				if (which == 1) c = mix(c, uThin[1] * (.4 + .5 * sun), .5 * specks(p * 15., .55));
				c = mix(c, mix(uThin[which] * .62, uThin[which], sun), smoothstep(.72, .95, coat) * .85);
				c += vec3(.6, .64, .62) * smoothstep(.93, .995, gleam) * (which == ${names.indexOf('ink')} ? .3 : 1.);
				float drawn = smoothstep(.02, .3, dot(N, V));
				#ifdef WET
					c = mix(c, uWater, .36);
					gl_FragColor = vec4(mix(uDeep[${names.indexOf('ink')}], c, drawn), 1.);
				#else
					gl_FragColor = vec4(c, .94 * smoothstep(.1, .16, coat) * drawn);
				#endif
			}`,
	})
}

// --- The potter's tools ---

// A skin over `at(i, j, p)`, whose first direction runs round and meets itself. Seen from outside, that one
// goes to the right while the other goes up. `coat` and `grain` are told the same i and j.
function skin(around, along, at, name, coat = 0.55, grain = () => 0) {
	const position = []
	const uv = []
	const thick = []
	const index = []
	const p = new V()
	for (let j = 0; j <= along; j++)
		for (let i = 0; i < around; i++) {
			at(i, j, p)
			position.push(p.x, p.y, p.z)
			uv.push(names.indexOf(name), grain(i, j))
			thick.push(typeof coat === 'number' ? coat : coat(i, j, p))
			if (j === along) continue
			const a = j * around + i
			const b = j * around + ((i + 1) % around)
			index.push(a, b, a + around, b, b + around, a + around)
		}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	geometry.setAttribute('aCoat', new THREE.Float32BufferAttribute(thick, 1))
	geometry.setIndex(index)
	geometry.computeVertexNormals()
	return geometry
}
const path = (points) => new THREE.CatmullRomCurve3(points.map((p) => new V(...p)))
// A coil rolled along a line, `thick(t)` at each place. Its ends are closed.
function coil(points, thick, name, coat, along = 24, around = 8) {
	const line = path(points)
	const { normals, binormals } = line.computeFrenetFrames(along)
	return skin(
		around,
		along,
		(i, j, p) => {
			const t = j / along
			const a = (i / around) * TURN
			const end = sqrt(max(0, 1 - max(0, 1 - min(t, 1 - t) * along) ** 2))
			line
				.getPointAt(t, p)
				.addScaledVector(normals[j], cos(a) * thick(t) * end)
				.addScaledVector(binormals[j], sin(a) * thick(t) * end)
		},
		name,
		coat,
	)
}
// Turned from [radius, height] rows, bottom first.
const turned = (rows, around, name, coat) =>
	skin(
		around,
		rows.length - 1,
		(i, j, p) => {
			const a = (i / around) * TURN
			p.set(rows[j][0] * sin(a), rows[j][1], rows[j][0] * cos(a))
		},
		name,
		coat,
	)
const samples = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n))

// --- His back ---

// A plate arches over the back between two pointed ends. Its lip follows a line of its own, so that it can
// turn up over the eye. `surface(u, s)` runs from tip to tip, and from lip to lip over the ridge.
const AROUND = [
	...[-1, -0.97, -0.92, -0.84, -0.72, -0.56, -0.38, -0.19, 0].map((s) => [s, 1]),
	...[0.19, 0.38, 0.56, 0.72, 0.84, 0.92, 0.97, 1].map((s) => [s, 1]),
	...[0.5, -0.1, -0.7].map((side) => [1, side, true]),
	...[1, 0.82, 0.4, -0.4, -0.82, -1].map((s) => [s, -1]),
	...[-0.7, -0.1, 0.5].map((side) => [-1, side, true]),
]
function plate(edge, crown, depth, seed) {
	const lip = path(edge.map((p) => [...p, 0]))
	const ridge = path(crown.map((p) => [...p, 0]))
	const rim = new V()
	function surface(u, s, p) {
		const v = abs(s)
		lip.getPoint(u, rim)
		// No lip was ever cut quite straight.
		rim.y += 0.007 * sin(u * 23 + seed + sign(s)) * sin(u * PI)
		ridge.getPoint(u, p).lerp(rim, 1 - cos((v * PI) / 2))
		p.z = sign(s) * depth * sin((v * PI) / 2) * max(0, sin(u * PI)) ** 0.46
		return p
	}
	const [du, ds, other] = [new V(), new V(), new V()]
	function out(u, s, normal) {
		const near = min(0.97, max(0.03, u))
		surface(near + 0.01, s, du).sub(surface(near - 0.01, s, other))
		surface(near, s + 0.01, ds).sub(surface(near, s - 0.01, other))
		return normal.crossVectors(ds, du).normalize()
	}
	const normal = new V()
	const LONG = 32
	const geometry = skin(
		AROUND.length,
		LONG,
		(i, j, p) => {
			const u = (1 - cos((j / LONG) * PI)) / 2
			const [s, face, over] = AROUND[i]
			out(u, s, normal)
			const body = 0.25 + 0.75 * sqrt(max(0, sin(u * PI)))
			const flare = 0.012 * smoothstep(abs(s), 0.8, 1)
			surface(u, s, p).addScaledVector(
				normal,
				(face > 0 ? 0.004 + face * flare : face * 0.016) * body,
			)
			// Rolled over at the lip, as soft as a cup's.
			if (over) p.addScaledVector(ds.normalize(), sign(s) * 0.016 * sqrt(1 - face * face) * body)
		},
		'bone',
		(i) => {
			const [s, face, over] = AROUND[i]
			return over ? 0.97 : face < 0 ? 0.4 : lerp(0.55, 0.93, smoothstep(abs(s), 0.9, 1))
		},
		(i) => abs(AROUND[i][0]),
	)
	const lying = (u, s, high = 0) => {
		const p = new V()
		out(u, s, normal)
		return surface(u, s, p)
			.addScaledVector(normal, 0.004 + high)
			.toArray()
	}
	return { geometry, lying }
}

function back() {
	const lower = plate(
		[
			[-0.9, 0.295],
			[-0.65, 0.32],
			[-0.35, 0.395],
			[0.02, 0.612],
		],
		[
			[-0.9, 0.295],
			[-0.54, 0.59],
			[-0.31, 0.645],
			[0.02, 0.612],
		],
		0.495,
		1,
	)
	const cheek = plate(
		[
			[-0.53, 0.39],
			[-0.34, 0.274],
			[-0.176, 0.317],
			[0.004, 0.565],
		],
		[
			[-0.53, 0.39],
			[-0.35, 0.49],
			[-0.13, 0.554],
			[0.004, 0.565],
		],
		0.414,
		4,
	)
	const upper = plate(
		[
			[-0.74, 0.575],
			[-0.49, 0.62],
			[-0.13, 0.575],
			[0.24, 0.655],
			[0.56, 0.55],
		],
		[
			[-0.74, 0.575],
			[-0.37, 0.812],
			[-0.04, 0.91],
			[0.32, 0.81],
			[0.56, 0.55],
		],
		0.647,
		2.3,
	)
	const crest = plate(
		[
			[-0.45, 0.87],
			[-0.24, 0.89],
			[0.018, 0.79],
			[0.23, 0.758],
			[0.52, 0.62],
		],
		[
			[-0.45, 0.87],
			[-0.23, 0.95],
			[0.056, 0.94],
			[0.32, 0.846],
			[0.52, 0.62],
		],
		0.579,
		5.1,
	)
	// The crack wanders, as cracks do, and runs on from the crest into the plate under it.
	const jag = (s) => 0.006 * sin(s * 31) + 0.004 * sin(s * 67)
	const onUpper = (s, across = 0, high) =>
		upper.lying(0.664 - 0.095 * (1 - s) + jag(s) + across, s, high)
	const onCrest = (s, across = 0, high) =>
		crest.lying(0.587 - 0.144 * (1 - s) + jag(s + 1) + across, s, high)
	const repair = [
		coil(
			samples(14, (k) => onUpper(0.62 + 0.38 * k)),
			(t) => 0.0025 + 0.005 * t,
			'ink',
			0,
			26,
			6,
		),
		coil(
			samples(22, (k) => onCrest(0.12 + 0.88 * k)),
			(t) => 0.0025 + 0.005 * t,
			'ink',
			0,
			34,
			6,
		),
	]
	// A staple bites in on either side of the crack and stands off it between.
	for (const [on, s] of [
		[onUpper, 0.86],
		[onCrest, 0.83],
		[onCrest, 0.5],
	])
		repair.push(
			coil(
				[
					on(s, -0.05, -0.02),
					on(s, -0.047, 0.01),
					on(s, -0.036, 0.021),
					on(s, 0, 0.024),
					on(s, 0.036, 0.021),
					on(s, 0.047, 0.01),
					on(s, 0.05, -0.02),
				],
				() => 0.0165,
				'red',
				0.6,
				18,
				8,
			),
		)
	return {
		still: [lower.geometry, cheek.geometry],
		mantle: [upper.geometry, crest.geometry, ...repair],
	}
}

// --- His foot and his eye ---

// The broad foot pleats like a bellows, almost flat against the paving, and its hem is turned under.
function foot() {
	const PLEATS = 14
	const AROUND = PLEATS * 12
	const rows = [-2, -1, 0, 0.04, 0.11, 0.2, 0.3, 0.42, 0.56, 0.72, 0.88, 1, 1]
	// Full and round outside, pinched where two folds meet.
	const fold = (i) => 2 * abs(cos((i / AROUND) * PI * PLEATS)) ** 0.75 - 1
	return skin(
		AROUND,
		rows.length - 1,
		(i, j, p) => {
			const a = (i / AROUND) * TURN
			const v = max(0, rows[j])
			const under = max(0, -rows[j])
			const f = fold(i) * (1 + 0.16 * sin(3 * a + 1))
			const r = 0.475 + 0.342 * (1 - v) ** 2 + 0.069 * f * (1 - v) - [0, 0.014, 0.11][under]
			const y = 0.058 + 0.632 * v + 0.036 * f * (1 - v) ** 4 - [0, 0.014, 0.01][under]
			// Gathered in at the top, out of sight under the plates.
			const drawn = j === rows.length - 1 ? 0 : 1 - 0.3 * smoothstep(v, 0.72, 1) ** 2
			p.set(r * drawn * sin(a) - 0.085, y - 0.03 * (1 - drawn), r * drawn * 0.535 * cos(a))
		},
		'plum',
		(i, j) => {
			const hem = 1 - smoothstep(rows[j], 0.02, 0.13)
			return rows[j] < -1 ? 0.2 : lerp(0.4 + 0.18 * fold(i), 0.95, hem)
		},
	)
}

// The eye is a great soft bulb, and both its lids are laid on over it.
const EYE = { x: 0.237, y: 0.487, z: 0.4 }
const BULB = [0.29, 0.203, 0.196]
const onBulb = (p, a, high, r = 1) =>
	p.set(
		EYE.x + BULB[0] * r * sin(a) * cos(high),
		EYE.y + BULB[1] * r * sin(high),
		EYE.z + BULB[2] * r * cos(a) * cos(high),
	)
const shut = (a) => 0.02 - 0.34 * cos(a) // how high the lids meet
function head() {
	const swell = (x, at, wide) => Math.exp(-(((x - at) / wide) ** 2))
	// A lid in rows of [how far from the seam, how far off the bulb], the lower one first.
	const lid = (rows, way) => {
		const ordered = way > 0 ? rows : [...rows].reverse()
		return skin(
			44,
			rows.length - 1,
			(i, j, p) => {
				const a = (i / 44) * TURN
				const [off, high] = ordered[j]
				const front = smoothstep(cos(a), -0.75, 0.35)
				const at = shut(a) * front + way * off
				onBulb(p, a, min(1.5, max(-1.5, at)), 1 + high * (0.35 + 0.65 * front))
			},
			'lid',
			(_, j) => 0.5 + 0.45 * swell(ordered[j][0], 0.05, 0.07),
		)
	}
	return [
		skin(28, 12, (i, j, p) => onBulb(p, (i / 28) * TURN, (j / 12 - 0.5) * PI, 0.985), 'ink', 0),
		lid(
			[
				[0.03, -0.02],
				[0.018, 0.035],
				[0.04, 0.085],
				[0.1, 0.1],
				[0.2, 0.082],
				[0.29, 0.05],
				[0.34, 0.046],
				[0.42, 0.072],
				[0.53, 0.07],
				[0.64, 0.036],
				[0.7, 0.034],
				[0.8, 0.052],
				[1, 0.03],
				[1.3, 0.01],
				[1.9, 0],
			],
			1,
		),
		lid(
			[
				[0.045, -0.02],
				[0.035, 0.03],
				[0.065, 0.06],
				[0.13, 0.066],
				[0.23, 0.04],
				[0.3, 0.03],
				[0.42, 0.045],
				[0.65, 0.015],
				[1.3, 0],
			],
			-1,
		),
	]
}

// The reflection's eye, wide open between two thick lids. Its pupil is a cuttlefish's.
function openEye() {
	const almond = (u, v, p) => {
		const a = PI * (1 - u)
		const k = 2 * v - 1
		return p.set(
			0.246 + 0.239 * cos(a),
			0.475 + 0.113 * sin(a) ** 1.3 * k + 0.012 * u,
			0.607 + 0.03 * sin(a) + 0.045 * sin(a) * sqrt(max(0, 1 - k * k)),
		)
	}
	const ACROSS = 30
	const OVER = 10
	const ball = skin(
		// It turns back behind itself, where nobody sees it.
		2 * ACROSS,
		OVER,
		(i, j, p) => {
			const front = i <= ACROSS
			almond(front ? i / ACROSS : 2 - i / ACROSS, j / OVER, p)
			if (!front) p.z = 0.58
		},
		'amber',
		(i, j) => 0.55 + 0.45 * sin((j / OVER) * PI) * sin((min(i, 2 * ACROSS - i) / ACROSS) * PI),
	)
	const along = (v, dy, dz) =>
		samples(20, (u) => {
			const p = almond(u, v, new V())
			return [p.x, p.y + dy * sin(u * PI), p.z + dz]
		})
	const full = (thick) => (t) => thick * (0.35 + 0.65 * sin(t * PI))
	return [
		ball,
		coil(along(1, -0.003, 0.012), full(0.012), 'ink', 0.5, 30, 6),
		coil(along(0, 0.003, 0.012), full(0.012), 'ink', 0.5, 30, 6),
		coil(along(1, 0.027, 0.01), full(0.031), 'lid', 0.72, 30, 10),
		coil(along(0, -0.02, 0.008), full(0.025), 'lid', 0.72, 30, 10),
		coil(
			[
				[0.16, 0.424, 0.665],
				[0.183, 0.474, 0.676],
				[0.208, 0.532, 0.676],
				[0.23, 0.506, 0.682],
				[0.25, 0.462, 0.684],
				[0.27, 0.506, 0.682],
				[0.292, 0.532, 0.676],
				[0.317, 0.474, 0.676],
				[0.34, 0.424, 0.665],
			],
			(t) => 0.015 + 0.007 * sin(t * PI),
			'ink',
			0.5,
			48,
			8,
		),
	]
}

// --- His arm ---

// It tapers all the way to the tip, pale inside the bend, where two rows of cups run down it turn about.
function arm() {
	const curl = path([
		[0, 0, 0],
		[0.26, 0.072, 0.036],
		[0.35, 0.246, 0.06],
		[0.28, 0.49, 0.072],
		[0.337, 0.695, 0.082],
		[0.49, 0.772, 0.095],
		[0.641, 0.742, 0.106],
		[0.704, 0.644, 0.116],
	])
	const width = (t) => 0.146 * (1 - t) ** 0.81 + 0.013
	const INSIDE = 0.27 // which way round the cups face, from straight ahead
	const [AROUND, LONG, SHOULDER] = [18, 64, 5]
	const tangent = new V()
	const side = new V()
	const facing = (t, a, p) => {
		curl.getTangent(t, tangent)
		side.set(tangent.y, -tangent.x, 0).normalize()
		return p.copy(side).multiplyScalar(sin(a)).setZ(cos(a))
	}
	const at = new V()
	const parts = [
		skin(
			AROUND,
			LONG,
			(i, j, p) => {
				// Close together at the tip, which is round.
				const t = 1 - (1 - max(0, j - SHOULDER) / (LONG - SHOULDER)) ** 1.25
				const a = (i / AROUND) * TURN
				const end = sqrt(max(0, 1 - max(0, (t - 0.975) / 0.025) ** 2))
				// The skin gathers a little outside the bend.
				const gather =
					1 - 0.02 * (1 - cos(t * 150)) * smoothstep(-cos(a - INSIDE), -0.2, 0.8) * (1 - t)
				facing(t, a, p)
					.multiplyScalar(width(t) * end * gather)
					.add(curl.getPoint(t, at))
				// The shoulder is round too, for it comes out from under him when he stirs.
				if (j < SHOULDER) {
					const open = ((j / SHOULDER) * PI) / 2
					p.multiplyScalar(sin(open)).addScaledVector(tangent, -width(0) * cos(open))
				}
			},
			'plum',
			(i, j) =>
				0.5 +
				0.42 *
					smoothstep(cos((i / AROUND) * TURN - INSIDE), 0.45, 0.95) *
					smoothstep(j, SHOULDER, SHOULDER + 9),
		),
	]
	const cup = [
		[0.62, -0.45],
		[0.8, -0.1],
		[1, 0.16],
		[1, 0.36],
		[0.84, 0.48],
		[0.66, 0.4],
		[0.56, 0.2],
	]
	const well = [
		[0.6, 0.24],
		[0.4, 0.13],
		[0.18, 0.12],
		[0, 0.17],
	]
	const turn = new THREE.Quaternion()
	const UP = new V(0, 1, 0)
	const COUNT = 17
	for (let i = 0; i < COUNT; i++) {
		const t = 0.13 + 0.82 * (i / (COUNT - 1)) ** 0.95
		const r = width(t)
		const size = r * 0.43
		const toward = facing(t, INSIDE + (i % 2 ? 0.46 : -0.46), new V())
		turn.setFromUnitVectors(UP, toward)
		curl.getPoint(t, at).addScaledVector(toward, r * 0.97)
		for (const piece of [
			turned(cup, 12, 'cup', (_, j) => (j > 2 && j < 6 ? 0.9 : 0.5)),
			turned(well, 12, 'well', 0.45),
		])
			parts.push(piece.scale(size, size, size).applyQuaternion(turn).translate(at.x, at.y, at.z))
	}
	return parts
}

// --- The pool ---

// Hand-pressed tiles lie round the water, each with its end over the next. One was replaced.
function kerb() {
	return Array.from({ length: 32 }, (_, i) => {
		const a = (i * PI) / 16
		const odd = sin(i * 12.9)
		const r = RADIUS + 0.06 + 0.004 * sin(i * 7.7)
		const tile = turned(
			[
				[1, 0],
				[1, 0.3],
				[0.96, 0.55],
				[0.86, 0.76],
				[0.68, 0.91],
				[0.4, 0.98],
				[0, 1],
			],
			16,
			i === 4 ? 'plum' : 'bone',
			(_, j) => (j < 3 ? 0.95 : 0.55),
		)
		const { uv } = tile.attributes
		for (let k = 0; k < uv.count; k++) uv.setY(k, 0)
		return tile
			.scale(0.136 + 0.005 * odd, 0.022, 0.077 + 0.003 * sin(i * 5.3))
			.rotateZ(-0.07)
			.rotateY(a + 0.03 * odd)
			.translate(r * sin(a), 0.011, SHORE + r * cos(a))
	})
}

// A line of light on the water, drawn to a point at both ends.
function glint(r, from, long, wide = 0.011) {
	const line = new THREE.RingGeometry(r, r + wide, 48, 1, from, long).rotateX(-PI / 2)
	const { position } = line.attributes
	for (let i = 0; i < position.count; i++) {
		const [x, z] = [position.getX(i), position.getZ(i)]
		const far = Math.hypot(x, z)
		const k = (r + (far - r) * sin(((i % 49) / 48) * PI)) / far
		position.setXYZ(i, x * k, 0, z * k)
	}
	return line
}
function tinted(geometry, shade) {
	const { position } = geometry.attributes
	const colors = new Float32Array(position.count * 3)
	const c = new THREE.Color()
	for (let i = 0; i < position.count; i++)
		shade(c, Math.hypot(position.getX(i), position.getZ(i))).toArray(colors, i * 3)
	geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
	return geometry
}

// --- All of it ---

const merged = (pieces) => {
	const whole = mergeGeometries(pieces)
	for (const piece of pieces) piece.dispose()
	return whole
}

export function soporFigure() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const pool = new THREE.Group()
	pool.name = 'sopor'
	const biscuit = own(clay())
	const dry = own(glaze(biscuit.uniforms.uLightDir, false))
	const wet = own(glaze(null, true))
	const paint = own(new THREE.MeshBasicMaterial({ vertexColors: true }))

	const forward = (geometry, material, parent) => {
		const mesh = new THREE.Mesh(geometry, material)
		mesh.layers.set(FORWARD_LAYER)
		parent.add(mesh)
		return mesh
	}
	const fired = (geometry, parent) => {
		const mesh = new THREE.Mesh(geometry, biscuit)
		parent.add(mesh)
		forward(geometry, dry, mesh)
		return mesh
	}

	// Deep in the middle and paler where it comes up to the tiles.
	const deep = new THREE.Color('#2f5676')
	const shallow = new THREE.Color('#4c8296')
	const ink = new THREE.Color('#202342')
	const flat = (r, R, rings) => new THREE.RingGeometry(r, R, 72, rings).rotateX(-PI / 2)
	forward(
		own(
			merged([
				tinted(flat(0, RADIUS, 8), (c, r) =>
					c.lerpColors(deep, shallow, smoothstep(r / RADIUS, 0.35, 1)),
				),
				tinted(flat(RADIUS, RADIUS + 0.12, 1), (c) => c.copy(ink)),
			]),
		),
		paint,
		pool,
	).position.set(0, 0.012, SHORE)
	const light = new THREE.Color('#a2d9e3')
	forward(
		own(
			tinted(
				merged([
					glint(0.82, 0.35, 1.9),
					glint(0.87, 2.4, 1.34),
					glint(0.67, 3.8, 1.84),
					glint(0.92, 5, 0.79),
				]),
				(c) => c.copy(light),
			),
		),
		paint,
		pool,
	).position.set(0, 0.072, SHORE)
	const ripple = forward(own(tinted(flat(0.985, 1, 1), (c) => c.set('#b2eaef'))), paint, pool)
	ripple.position.y = 0.075
	fired(own(merged(kerb())), pool)

	const { still, mantle: plates } = back()
	const shapes = {
		body: own(merged([foot(), ...head(), ...still])),
		mantle: own(merged(plates)),
		arm: own(merged(arm())),
		eye: own(merged(openEye())),
	}

	function figure(drowned) {
		const put = (shape, parent) => (drowned ? forward(shape, wet, parent) : fired(shape, parent))
		const root = new THREE.Group()
		pool.add(root)
		if (drowned) {
			root.rotation.x = PI / 2
			root.scale.set(0.78, STRETCH, -0.058)
			root.position.y = 0.024
		}
		const body = put(shapes.body, root)
		const mantle = put(shapes.mantle, body)
		const peek = drowned && put(shapes.eye, body)
		const tentacle = put(shapes.arm, body)
		let hidden
		return (time, pull, stir = 0, hiding = false, grasp = 0, wave = 0, remaining = 0) => {
			// The sleeping reflection is flattened by its parents. Keep that pose in pool
			// coordinates while the arm comes out of the water to meet another ball.
			if (drowned && !hiding && tentacle.parent === body && remaining) {
				root.updateMatrix()
				body.updateMatrix()
				tentacle.updateMatrix()
				hidden = new THREE.Matrix4()
					.multiplyMatrices(root.matrix, body.matrix)
					.multiply(tentacle.matrix)
			} else if (!remaining) hidden = null
			tentacle.matrixAutoUpdate = true
			body.scale.y = 1 + (hiding ? 0 : 0.025 * sin(time * 2.35)) + 0.14 * stir
			if (drowned) {
				peek.visible = !hiding
				const parent = hiding ? body : pool
				if (tentacle.parent !== parent) parent.add(tentacle)
			}
			if (drowned && !hiding) {
				// The arm alone comes up out of the picture. Offer the open curl,
				// dip to scoop, then draw the ball in before throwing it back.
				const lift = 0.105 * wave + 0.1 * grasp
				tentacle.position.set(0.32, 0.035, 0.286)
				tentacle.rotation.set(PI / 2 - lift, 0, 0.36 * wave + 0.25 * grasp)
				tentacle.scale.set(0.78 + 0.3 * wave + 0.18 * grasp, 1.52 - 0.19 * grasp, -0.058 - lift)
				if (hidden) {
					tentacle.matrixAutoUpdate = false
					tentacle.updateMatrix()
					const m = tentacle.matrix.elements
					for (let i = 0; i < 16; i++) m[i] += (hidden.elements[i] - m[i]) * remaining
				}
				return
			}
			tentacle.position.set(0.416, 0.161, 0.143)
			tentacle.rotation.z = -0.61 * (1 - pull) + 0.98 * pull + 0.92 * stir
			const draw = easeOver(pull, 0.57, 0.43)
			tentacle.rotation.x = 0.79 * pull + 0.28 * draw
			const reach = 1 - 0.175 * draw - 0.16 * stir
			tentacle.scale.set(reach, reach, 1)
			// His suckers reach the repair first, then haul the plates over his eye.
			mantle.rotation.z = -0.34 * draw
			mantle.position.set(0.025 * draw, -0.104 * draw, 0.17 * draw)
		}
	}
	return {
		pool,
		ripple,
		above: figure(false),
		below: figure(true),
		dispose() {
			for (const thing of owned) thing.dispose()
		},
	}
}
