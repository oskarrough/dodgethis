import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import {
	SQUARE,
	along,
	head,
	headAt,
	length,
	lipAt,
	scutes,
	tower,
} from '../courts/lasagna-coil.js'
import { balcony } from '../courts/nido-door.js'
import { lamp } from '../courts/night.js'
import { TICKLE, ticklish } from './lasagna-tickle.js'
import { SKY_GLSL, STEP, TRAIL, bearing, sky, skyAt } from '../courts/lasagna-sky.js'

// Lasagna herself: violet, banded with red, edged with red, with yellow-green spots and three pairs of
// fins folded flat along her. Her back is drawn on the same scutes the tower's stair is cut from, so
// only her flanks and belly swell when she breathes; the treads and the red edge hold still.
//
// `lasagnaFigure()` returns `{ root, draw(pose), dispose }`. A pose is { t, breath, lids: [left, right],
// gaze, smile, warmth, tongue, flick, crown, crept, home, left }: `crept` metres from her
// bed (0 is asleep in it), the place she turned for `home`, and the metres she has `left` to go.

const { sin, cos, PI, max, min, abs } = Math
const { smoothstep: ease, clamp, lerp } = THREE.MathUtils
const dye = {
	violet: '#8463a6',
	deep: '#553c78',
	red: '#cf4a3c',
	belly: '#f0bd8a',
	tread: '#bfa2d4',
	spot: '#c9cf5a',
	fin: '#f08a3c',
}
const color = (hex) => new THREE.Color(hex)

// Half of her section, from the middle of her back out over the lip and under to the belly.
// Each is [across, down, on the lip, how much it swells], across and down as shares of her.
const SECTION = [
	[0, 0, 0, 0],
	[0.45, 0, 0, 0],
	[0.84, 0, 0, 0],
	[0.87, 0, 1, 0],
	[0.99, 0, 1, 0],
	[1.03, 0.1, 0, 0.25],
	[1.06, 0.32, 0, 0.9],
	[1.01, 0.58, 0, 1],
	[0.82, 0.82, 0, 1],
	[0.46, 0.97, 0, 1],
	[0, 1, 0, 1],
]

const breathing = /* glsl */ `
	attribute vec3 push; // which way the skin goes when she fills, and how far
	attribute float along;
	uniform vec4 breath; // seconds, metres, metres to the head, how far she flicks her tail
	uniform vec4 laugh; // the hump's place along her and its height, then how hard she shakes, and when
	vec3 breathe(vec3 p) {
		float wave = .5 + .5 * sin(breath.x + (along - breath.z) * .055);
		p += push * breath.y * wave;
		float tail = 1. - smoothstep(0., 2.4, along);
		p.y += breath.w * tail * tail;
		float hump = (along - laugh.x) / 2.1;
		p.y += laugh.y * exp(-hump * hump);
		p += push * laugh.z * sin(along * 1.7 - laugh.w * 21.);
		return p;
	}`

// Carries a point of her sleeping shape to wherever that part of her has crept, and its normal with
// it. A fin opens there: `fold` is where its point stands when spread, across, up and back from the
// line under her, with 1 wherever there is a fin at all.
const creeping = /* glsl */ `
	${SKY_GLSL}
	#ifdef WINGED
		attribute vec4 fold;
		uniform float beat;
	#endif
	void creep(inout vec3 p, inout vec3 n) {
		if (way.x == 0.) return;
		vec3 lay = skyAt(along), now = skyAt(along + way.x);
		vec2 f0 = ahead(along), f1 = ahead(along + way.x);
		vec2 o0 = vec2(f0.y, -f0.x), o1 = vec2(f1.y, -f1.x);
		vec2 d = p.xz - lay.xz;
		vec3 own = vec3(dot(d, o0), p.y - lay.y, dot(d, f0));
		vec3 m = vec3(dot(n.xz, o0), n.y, dot(n.xz, f0));
		#ifdef WINGED
			// Tuck each fin against her side before its tip could brush the rail.
			float clear = smoothstep(9., 15., distance(now.xz, vec2(${balcony.x}, ${balcony.z})));
			float open = fold.w * room(along + way.x) * clear;
			vec3 spread = fold.xyz;
			spread.y += .34 * abs(fold.x) * sin(beat - along * .07);
			own = mix(own, spread, open);
			m = mix(m, vec3(0., 1., 0.), open);
		#endif
		p = vec3(now.x + own.x * o1.x + own.z * f1.x, now.y + own.y, now.z + own.x * o1.y + own.z * f1.y);
		n = vec3(m.x * o1.x + m.z * f1.x, m.y, m.x * o1.y + m.z * f1.y);
	}`

function inkSkin(role, uniforms, winged = false) {
	const material = makeStyleMaterial(role)
	for (const name of ['breath', 'laugh', 'track', 'way', 'beat'])
		if (uniforms[name]) material.uniforms[name] = uniforms[name]
	if (winged) material.defines = { ...material.defines, WINGED: 1 }
	const creeps = !!uniforms.track
	material.vertexShader =
		breathing +
		(creeps ? creeping : '') +
		material.vertexShader
			.replace('vec3 transformed = position;', 'vec3 transformed = breathe(position);')
			.replace(
				'vec3 objectNormal = normal;',
				`vec3 objectNormal = normal;${creeps ? ' creep(transformed, objectNormal);' : ''}`,
			)
	return material
}

// The painted skin over it, in the World's own light: honey in the sun, violet in the shade, and the
// tower's shadow falling round the far side.
function paintSkin(uniforms, { scaled = false, banded = false, winged = false, lid = false } = {}) {
	const creeps = !!uniforms.track
	return new THREE.ShaderMaterial({
		defines: {
			...(lid && { LID: 1 }),
			...(scaled && { SCALED: 1 }),
			...(banded && { BANDED: 1 }),
			...(winged && { WINGED: 1 }),
		},
		uniforms,
		vertexColors: true,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetUnits: -2,
		side: scaled ? THREE.FrontSide : THREE.DoubleSide,
		vertexShader: /* glsl */ `
			${breathing}
			${creeps ? creeping : ''}
			attribute float around;
			varying vec3 dye, n, p, wp;
			varying vec2 skin;
			void main() {
				dye = color;
				n = normal;
				p = breathe(position);
				${creeps ? 'creep(p, n);' : ''}
				skin = vec2(along, around);
				wp = (modelMatrix * vec4(p, 1.)).xyz;
				vec4 mvPosition = modelViewMatrix * vec4(p, 1.); // in the ink's own order, so their depths agree
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 sun;
			uniform mat4 modelMatrix;
			uniform vec4 laugh;
			uniform vec4 drum; // x, z, radius, top
			uniform vec2 lantern; // 1 in the open sky, and how much brighter than day a lamp is there
			varying vec3 dye, n, p, wp;
			varying vec2 skin;
			float behindTower(vec3 q) {
				vec2 d = q.xz - drum.xy, s = sun.xz;
				float run = -dot(d, s) / dot(s, s);
				if (run <= 0. || q.y + run > drum.w) return 0.;
				return 1. - smoothstep(drum.z - .12, drum.z + .12, length(d + run * s));
			}
			void main() {
				vec3 N = normalize(n) * (gl_FrontFacing ? 1. : -1.);
				float far = length(cameraPosition - wp);
				float direct = 1. - behindTower(p + N * .08);
				float light = pow(max(0., dot(N, normalize(sun))), .55) * direct;
				vec3 clay = dye;
				float lit = .3; // of a lamp's light, her own, in the sky at night
				#ifdef WINGED
				lit = .5;
				#endif
				#if defined(SCALED) && !defined(BANDED)
				lit = .14; // her face, so that her eyes outshine it
				#endif
				#ifdef BANDED
				// Violet rings and red with crooked edges, one yellow spot in the middle of each violet.
				float soft = max(.02, fwidth(skin.x));
				float zig = abs(fract(skin.y * 1.1) - .5) * .7;
				float at = (fract((skin.x + zig) / 6.4) - .5) * 6.4; // metres from the violet's middle
				float band = smoothstep(1.7 - soft, 1.7 + soft, abs(at));
				float mid = (fract(skin.x / 6.4 + .03) - .5) * 6.4;
				float spot = 1. - smoothstep(.3 - soft, .3 + soft, length(vec2(mid, skin.y - 3.)));
				vec3 coat = mix(mix(vec3(.23,.125,.38), vec3(.62,.5,.09), spot), vec3(.62,.07,.045), band);
				// In the sky the bands run on right round her, with a second row of spots beneath.
				float under = 1. - smoothstep(.34 - soft, .34 + soft, length(vec2(mid, (skin.y - 5.5) * .8)));
				coat = mix(coat, vec3(.62,.5,.09), under);
				float sides = step(1.93, skin.y) * (1. - smoothstep(4.3, 4.6, skin.y) * (1. - lantern.x));
				clay = mix(clay, coat, sides);
				lit = mix(.34, .9, max(spot, under));
				#endif
				#ifdef SCALED
				// Bow each diagonal into the one behind it. The free tip faces the tail;
				// leave a little ink beneath it and let the upper edge pick up the sky.
				vec2 q = skin * vec2(1.48, 1.94);
				float show = smoothstep(1.86, 2.24, skin.y) * (1. - smoothstep(3.55, 4.65, skin.y));
				#ifdef BANDED
				show *= 1. - .82 * spot;
				float crest = laugh.y * (1. - smoothstep(0., 3., abs(skin.x - laugh.x)));
				// A few pale scales turn over at the sides of each tread.
				show += (.25 + crest) * smoothstep(.5, 1.2, skin.y) * (1. - smoothstep(1.23, 1.37, skin.y));
				#else
				q *= vec2(1.6, 2.3);
				show *= .65 * (1. - smoothstep(2.4, 3.1, skin.x));
				float crest = 0.;
				#endif
				float pixel = max(fwidth(q.x), fwidth(q.y));
				show *= 1. - smoothstep(.06, .23, pixel);
				if (show > 0.) {
					q.y += .14 * sin(q.x * 1.3 + q.y * .6);
					float u = fract(q.y * 2.);
					q.x += .46 * u * (1. - u);
					vec2 scale = fract(vec2(q.x + q.y, q.x - q.y));
					float tip = min(scale.x, scale.y);
					float root = 1. - max(scale.x, scale.y);
					float w = max(.035, pixel);
					float seam = 1. - smoothstep(0., w, min(tip, root));
					float edge = smoothstep(0., w, tip) * (1. - smoothstep(w, w + .095, tip));
					vec3 normalWorld = normalize(mat3(modelMatrix) * N);
					float turn = abs(dot(normalize(cameraPosition - wp), normalWorld));
					float sheen = smoothstep(.35, 1.1, turn + .32 * (scale.x - scale.y));
					vec3 pearl = mix(vec3(.085,.35,.38), vec3(.44,.24,.31), sheen);
					clay *= 1. - show * (.39 * seam + .24 * (tip - root));
					clay += pearl * show * (edge + .14) * (.08 + .58 * sheen + crest * 2.);
				}
				#endif
				float sky = .46 + .3 * N.y;
				vec3 shade = clay * vec3(.42,.33,.5) * sky * 1.3 + vec3(.01,.012,.034);
				vec3 honey = clay * vec3(1.26,1.1,.95) + vec3(.07,.035,.03);
				vec3 col = mix(shade, honey, light);
				float haze = smoothstep(24., 72., far) * .43;
				col = mix(col, vec3(.83,.59,.52), haze);
				col = mix(col, max(col, clay * 1.15), lantern.x) * (1. + lantern.y * lit);
				#ifdef LID
				// The upper fold and the lash travel with the lid, even when she peeks.
				float fold = p.y + .16 * p.z;
				float arc = fold + .45 * p.x * p.x;
				col *= 1. - .4 * (1. - smoothstep(.0, .018, abs(arc - .155)));
				col += vec3(.12,.07,.095) * (1. - smoothstep(.0, .04, abs(arc - .115)));
				col = mix(vec3(.012,.012,.05), col, smoothstep(.018, .026, abs(fold)));
				#endif
				gl_FragColor = vec4(col, .9);
			}`,
	})
}

class Skin {
	position = []
	color = []
	along = []
	around = []
	push = []
	index = []
	get count() {
		return this.position.length / 3
	}
	vertex(p, tint, s = 0, t = 0, push = [0, 0, 0]) {
		this.position.push(...p)
		this.color.push(tint.r, tint.g, tint.b)
		this.along.push(s)
		this.around.push(t)
		this.push.push(...push)
	}
	face(...vertices) {
		this.index.push(...vertices)
	}
	build() {
		const g = new THREE.BufferGeometry()
		const set = (name, list, size) =>
			g.setAttribute(name, new THREE.Float32BufferAttribute(list, size))
		set('position', this.position, 3)
		set('color', this.color, 3)
		set('along', this.along, 1)
		set('around', this.around, 1)
		set('push', this.push, 3)
		g.setIndex(this.index)
		g.computeVertexNormals()
		return g
	}
}

// Metres round her from the middle of her back, for the paint: 1.75 to 3.9 is her flank.
const ROUND = [0]
for (let i = 1; i < SECTION.length; i++) {
	const [a, b] = [SECTION[i - 1], SECTION[i]]
	ROUND.push(
		ROUND[i - 1] + Math.hypot((b[0] - a[0]) * 1.6, (b[1] - a[1]) * 2.6, (b[2] - a[2]) * 0.38),
	)
}

function body() {
	const skin = new Skin()
	const P = Object.fromEntries(Object.entries(dye).map(([k, v]) => [k, color(v)]))
	const n = 2 * (SECTION.length - 1)
	// `level` is the tread this ring belongs to. Every scute and riser has rings of its own, so their
	// edges stay crisp.
	function ring(s, level, riser = false) {
		const p = along(s)
		const { outX, outZ } = p
		const lip = lipAt(s)
		const deep = min(p.deep, level - tower.court + 0.03)
		const first = skin.count
		for (let j = 0; j < n; j++) {
			const side = j < SECTION.length ? 1 : -1
			const i = side > 0 ? j : n - j
			const [across, down, onLip, swells] = SECTION[i]
			const r = side * across * p.wide
			const y = level - down * deep + (onLip ? (side > 0 ? lip : lip * 0.35) : 0)
			const c = i <= 2 ? (riser ? P.deep : P.tread) : i <= 5 ? P.red : i >= 9 ? P.belly : P.violet
			const q = side * across,
				d = -max(0, down - 0.4)
			const push = (swells * p.wide) / Math.hypot(q, d)
			skin.vertex(
				[p.x + r * outX, y, p.z + r * outZ],
				c,
				s,
				ROUND[i],
				swells ? [outX * q * push, d * push, outZ * q * push] : undefined,
			)
		}
		return first
	}
	const join = (a, b) => {
		for (let j = 0; j < n; j++) {
			const k = (j + 1) % n
			skin.face(a + j, b + k, a + k, a + j, b + j, b + k)
		}
	}
	for (const [i, { from, to, top }] of scutes.entries()) {
		if (i) join(ring(from, scutes[i - 1].top, true), ring(from, top, true))
		const steps = Math.max(1, Math.ceil((to - from) / 0.5))
		let last = ring(from, top)
		for (let k = 1; k <= steps; k++) {
			const next = ring(from + ((to - from) * k) / steps, top)
			join(last, next)
			last = next
		}
	}
	return skin.build()
}

// A forked tail: two flat points curling away from the last of her.
function fork() {
	const skin = new Skin()
	const red = color(dye.red),
		violet = color(dye.violet),
		yellow = color('#ffc85e')
	const p = along(0),
		q = along(0.6)
	const back = new THREE.Vector3(p.x - q.x, 0, p.z - q.z).normalize()
	const out = new THREE.Vector3(p.outX, 0, p.outZ)
	const y = tower.court + 0.05
	for (const side of [-1, 1]) {
		for (let i = 0; i <= 6; i++) {
			const k = i / 6
			const c = new THREE.Vector3(p.x, y, p.z)
				.addScaledVector(back, 2.1 * k - 0.15)
				.addScaledVector(out, side * (0.2 + 0.8 * k * k))
			const lift = y + 1.25 * k * k
			const w = 0.34 * (1 - k) + 0.02
			skin.vertex([c.x + out.x * w, lift, c.z + out.z * w], red)
			skin.vertex([c.x, lift + 0.2 * (1 - 0.7 * k) + 0.02, c.z], k > 0.6 ? yellow : violet)
			skin.vertex([c.x - out.x * w, lift, c.z - out.z * w], red)
		}
		const base = skin.count - 21
		for (let i = 0; i < 6; i++)
			for (let j = 0; j < 2; j++) {
				const a = base + i * 3 + j
				skin.face(a, a + 3, a + 4, a, a + 4, a + 1)
			}
	}
	return skin.build()
}

// Three pairs of fins. Asleep, each outer one is a ribbed leaf laid back along her flank and its
// fellow by the wall is folded away; in the sky they spread like a bat's wings and beat slowly.
const FINS = [24, 52, 80]
const RIBS = 9
const SPAN = 4.2 // metres from her flank to a fin's tip
function fins() {
	const skin = new Skin()
	const fold = []
	const red = color(dye.red),
		orange = color(dye.fin),
		yellow = color('#ffc85e')
	for (const at of FINS)
		for (const side of [1, -1]) {
			const first = skin.count
			for (let i = 0; i <= RIBS * 2; i++) {
				const k = i / (RIBS * 2)
				const s = at + 6.4 * k
				const p = along(s)
				const { deep, wide } = p
				// Scalloped between the ribs, long in front and drawn to a point behind.
				const reach =
					(0.25 + 0.75 * sin(PI * min(1, (1 - k) * 1.25 + 0.12)) ** 0.8) * (1 - 0.1 * (i % 2))
				const laid = (0.25 + 0.75 * sin(PI * min(1, k * 1.25 + 0.12)) ** 0.8) * (1 - 0.1 * (i % 2))
				for (let j = 0; j <= 4; j++) {
					const q = side > 0 ? (j / 4) * laid : 0
					const down = lerp(0.05, 0.72, q)
					const bulge =
						1.07 + 0.09 * sin(PI * min(1, down * 1.2)) - (down > 0.6 ? (down - 0.6) * 0.5 : 0)
					const r = side * wide * bulge + side * (i % 2 ? 0.02 : 0.07)
					skin.vertex(
						[p.x + r * p.outX, p.y - down * deep, p.z + r * p.outZ],
						j === 0 ? red : i % 2 ? orange : j === 4 ? yellow : red,
						s,
						0,
						[side * wide * 0.9 * p.outX, 0, side * wide * 0.9 * p.outZ],
					)
					const far = (j / 4) * reach
					fold.push(
						side * (wide * 0.95 + SPAN * far),
						deep * 0.72 + 0.9 * sin(far * 1.6) - (i % 2 ? 0.14 * far : 0),
						-2.6 * far * far,
						1,
					)
				}
			}
			for (let i = 0; i < RIBS * 2; i++)
				for (let j = 0; j < 4; j++) {
					const a = first + i * 5 + j
					skin.face(a, a + 1, a + 6, a, a + 6, a + 5)
				}
		}
	const g = skin.build()
	g.setAttribute('fold', new THREE.Float32BufferAttribute(fold, 4))
	return g
}

const MOUTH = 0.36 // the mouth's height, as a share of the head there
// The skull's section is a rounded square; this is its half width at height share `h`.
const cheek = (h) => (1 - abs(2 * h - 1) ** (2 / SQUARE)) ** (SQUARE / 2)
// The side of her face at height share `h`, `side` left or right.
function face(z, h, side, proud = 0) {
	const { wide: w, top, low } = headAt(z)
	return [side * (w * cheek(h) + proud), lerp(low, top, h), z]
}

function skull() {
	const skin = new Skin()
	const violet = color(dye.violet),
		red = color(dye.red),
		belly = color(dye.belly),
		tread = color(dye.tread)
	const zs = []
	for (let z = -0.6; z <= 3.16; z += 0.075) zs.push(z)
	const n = 48
	for (const z of zs) {
		const { wide: w, top, low } = headAt(z)
		for (let j = 0; j < n; j++) {
			const a = (j / n) * 2 * PI
			const c = cos(a),
				d = sin(a)
			const round = (v, e) => Math.sign(v) * abs(v) ** e
			const y = lerp(low, top, 0.5 + 0.5 * round(d, SQUARE))
			const h = (y - low) / (top - low)
			const stripe = z < 0.35 || (h > 0.72 && abs(c) < 0.34 && z < 2.5)
			skin.vertex(
				[w * round(c, SQUARE), y, z],
				h < MOUTH - 0.04 ? belly : stripe ? red : h > 0.9 ? tread : violet,
				z,
				1.75 + h,
			)
		}
	}
	for (let i = 1; i < zs.length; i++)
		for (let j = 0; j < n; j++) {
			const a = (i - 1) * n,
				b = i * n,
				k = (j + 1) % n
			skin.face(a + j, b + k, b + j, a + j, a + k, b + k)
		}
	const last = (zs.length - 1) * n
	skin.vertex([0, 0.36, 3.24], violet)
	for (let j = 0; j < n; j++) skin.face(last + j, last + ((j + 1) % n), skin.count - 1)
	return skin.build()
}

// The smile: one crooked zigzag from cheek to cheek, a line of ink with little cream teeth in it.
function smile() {
	const teeth = [],
		line = []
	const points = []
	const N = 24
	for (let i = 0; i <= N; i++) {
		const u = (i / N) * 2 - 1 // -1 left cheek, 0 nose, 1 right cheek
		const side = u < 0 ? -1 : 1
		const z = 3.12 - 1.75 * abs(u) ** 1.25
		const lift = 0.16 * abs(u) ** 2.2 + (u > 0 ? 0.05 * u : 0) // crooked: higher on one side
		const p = face(z, MOUTH + lift, side, 0.035)
		if (abs(u) < 0.16) {
			p[0] = u * 2.1
			p[2] = 3.2 + 0.05
			p[1] = 0.33
		}
		points.push(p)
	}
	for (let i = 0; i < N; i++) {
		const a = points[i],
			b = points[i + 1]
		const m = [0, 1, 2].map((k) => (a[k] + b[k]) / 2)
		const drop = i % 2 ? 0.19 : -0.17
		teeth.push(...a, m[0], m[1] - drop, m[2], ...b)
		// The ink follows the zigzag, a little below the teeth.
		for (const [p, q] of [
			[a, [m[0], m[1] - drop, m[2]]],
			[[m[0], m[1] - drop, m[2]], b],
		]) {
			const t = 0.045
			line.push(p[0], p[1] - t, p[2], q[0], q[1] - t, q[2], q[0], q[1] + t, q[2])
			line.push(p[0], p[1] - t, p[2], q[0], q[1] + t, q[2], p[0], p[1] + t, p[2])
		}
	}
	const make = (list, proud) => {
		const g = new THREE.BufferGeometry()
		const p = list.slice()
		for (let i = 0; i < p.length; i += 3) {
			p[i] += Math.sign(p[i]) * proud
			p[i + 2] += proud
		}
		g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
		g.computeVertexNormals()
		return g
	}
	return { teeth: make(teeth, 0.012), line: make(line, 0.024) }
}

// A toy of a crown: five points, each with a bead.
function crownParts() {
	const band = [],
		beads = []
	for (let i = 0; i < 5; i++) {
		const a = (i / 5) * 2 * PI
		band.push(
			new THREE.ConeGeometry(0.1, 0.36, 4).toNonIndexed().translate(0, 0.38, 0.28).rotateY(a),
		)
		beads.push(
			new THREE.SphereGeometry(0.055, 8, 6).toNonIndexed().translate(0, 0.58, 0.28).rotateY(a),
		)
	}
	band.push(new THREE.CylinderGeometry(0.35, 0.31, 0.22, 15).toNonIndexed().translate(0, 0.11, 0))
	return { band: mergeGeometries(band), beads: mergeGeometries(beads) }
}

// The shadow she throws on her court, worked out once from where she lies.
function courtShadow(geometry, sun) {
	const n = 512
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = n
	const g = canvas.getContext('2d')
	const { half, court } = tower
	const p = geometry.attributes.position
	const at = (i) => {
		const up = p.getY(i) - court
		return [
			((p.getX(i) - up * sun.x - tower.x + half) / (2 * half)) * n,
			((p.getZ(i) - up * sun.z - tower.z + half) / (2 * half)) * n,
		]
	}
	g.filter = 'blur(2px)'
	g.fillStyle = '#fff'
	g.beginPath()
	const index = geometry.index.array
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [at(index[i]), at(index[i + 1]), at(index[i + 2])]
		const turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
		if (turn <= 0) continue
		g.moveTo(...a)
		g.lineTo(...b)
		g.lineTo(...c)
	}
	g.fill('nonzero')
	const map = new THREE.CanvasTexture(canvas)
	const plane = new THREE.PlaneGeometry(2 * half - 0.6, 2 * half - 0.6).rotateX(-PI / 2)
	const uv = plane.attributes.uv
	const inset = 0.3 / (2 * half)
	for (let i = 0; i < uv.count; i++)
		uv.setXY(i, lerp(inset, 1 - inset, uv.getX(i)), lerp(inset, 1 - inset, uv.getY(i)))
	const material = new THREE.MeshBasicMaterial({
		alphaMap: map,
		color: '#5a2d4a',
		transparent: true,
		opacity: 0.5,
		depthWrite: false,
	})
	const mesh = new THREE.Mesh(plane, material)
	mesh.position.set(tower.x, court + 0.012, tower.z)
	mesh.layers.set(FORWARD_LAYER)
	mesh.renderOrder = -4
	return { mesh, map }
}

export function lasagnaFigure(sun) {
	const root = new THREE.Group()
	root.name = 'lasagna'
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const lantern = { value: new THREE.Vector2() }
	const track = new THREE.DataTexture(
		new Float32Array((sky.places.length + TRAIL) * 4),
		sky.places.length + TRAIL,
		1,
		THREE.RGBAFormat,
		THREE.FloatType,
	)
	const keep = (i, p) => track.image.data.set(p, i * 4)
	sky.places.forEach((p, i) => keep(i, p))
	track.needsUpdate = true
	own(track)
	const uniforms = {
		lantern,
		track: { value: track },
		way: { value: new THREE.Vector2(0, 1e6) },
		beat: { value: 0 },
		breath: { value: new THREE.Vector4(0, 0, length, 0) },
		laugh: { value: new THREE.Vector4() },
		sun: { value: sun },
		drum: { value: new THREE.Vector4(tower.x, tower.z, tower.drum, tower.roof) },
	}
	const headUniforms = {
		lantern,
		breath: { value: new THREE.Vector4(0, 0, 0, 0) },
		laugh: { value: new THREE.Vector4() },
		sun: { value: new THREE.Vector3() },
		drum: { value: new THREE.Vector4(1e4, 1e4, 1, 0) },
	}
	const ink = own(inkSkin('enamelViolet', uniforms))
	const paint = own(paintSkin(uniforms, { scaled: true, banded: true }))
	const forkPaint = own(paintSkin(uniforms))
	const forkInk = own(inkSkin('terracotta', uniforms))
	const finPaint = own(paintSkin(uniforms, { winged: true }))
	const finInk = own(inkSkin('terracotta', uniforms, true))
	forkInk.side = finInk.side = THREE.DoubleSide
	const dress = (geometry, under, over, parent = root) => {
		own(geometry)
		const wash = new THREE.Mesh(geometry, over)
		wash.layers.set(FORWARD_LAYER)
		wash.renderOrder = -5
		const inked = new THREE.Mesh(geometry, under)
		// The shader carries her far from where her shape says she is.
		if (parent === root) wash.frustumCulled = inked.frustumCulled = false
		parent.add(inked, wash)
	}
	const trunk = body()
	dress(trunk, ink, paint)
	dress(fork(), forkInk, forkPaint)
	dress(fins(), finInk, finPaint)
	const shadow = courtShadow(trunk, sun)
	owned.push(shadow.mesh.geometry, shadow.mesh.material, shadow.map)
	root.add(shadow.mesh)

	// Her ticklish spot, a soft gold cushion on one stair (lasagna-tickle.js).
	const spot = new THREE.Mesh(
		own(new THREE.SphereGeometry(1, 28, 10, 0, PI * 2, 0, PI / 2)),
		own(makeStyleMaterial('ammo')),
	)
	spot.position.set(ticklish.x, ticklish.y, ticklish.z)
	root.add(spot)

	const skullGroup = new THREE.Group()
	skullGroup.position.set(head.x, head.y, head.z)
	skullGroup.rotation.set(head.nod, Math.atan2(head.dx, head.dz), 0, 'YXZ')
	skullGroup.scale.setScalar(head.size)
	root.add(skullGroup)
	dress(
		skull(),
		own(inkSkin('enamelViolet', headUniforms)),
		own(paintSkin(headUniforms, { scaled: true })),
		skullGroup,
	)

	const flats = {}
	const flat = (role) =>
		(flats[role] ??= own(makeStyleMaterial(role, { flat: true, side: THREE.DoubleSide })))
	const add = (geometry, material, parent) => {
		const mesh = new THREE.Mesh(own(geometry), material)
		parent.add(mesh)
		return mesh
	}
	const mouth = smile()
	const grin = new THREE.Group()
	skullGroup.add(grin)
	add(mouth.teeth, flat('cream'), grin)
	add(mouth.line, flat('ink'), grin)

	// Two eyes, each a yellow-green almond with a slit, under a heavy violet lid that opens a crack.
	const eyes = [-1, 1].map((side) => {
		const eye = new THREE.Group()
		const [x, y, z] = face(1.95, 0.76, side, -0.09)
		eye.position.set(x, y, z)
		eye.rotation.set(0, side * 0.72, 0)
		eye.scale.setScalar(1.05)
		eye.rotateX(-0.28)
		eye.rotateZ(side * -0.16)
		skullGroup.add(eye)
		const rim = add(
			new THREE.SphereGeometry(0.36, 20, 12).scale(1.24, 0.86, 0.36),
			flat('ink'),
			eye,
		)
		const ball = add(new THREE.SphereGeometry(0.32, 20, 12).scale(1.24, 1, 0.55), flat('ammo'), eye)
		ball.position.z = 0.045
		const slit = add(new THREE.CircleGeometry(0.19, 14).scale(0.34, 1, 1), flat('ink'), eye)
		slit.position.z = 0.23
		const glint = add(new THREE.CircleGeometry(0.045, 8), flat('cream'), eye)
		glint.position.set(0.05, 0.06, 0.24)
		const lidSun = { value: new THREE.Vector3() }
		const lidPaint = own(paintSkin({ ...headUniforms, sun: lidSun }, { lid: true }))
		const lids = [1, -1].map((up) => {
			// Round in the plane of rotation, so the gold never breaks through the brow.
			const g = new THREE.SphereGeometry(0.38, 24, 9, 0, PI * 2, 0, PI / 2)
				.scale(1.22, up, 1)
				.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, -0.16))
			const lid = add(g, own(makeStyleMaterial('enamelViolet', { side: THREE.DoubleSide })), eye)
			const n = g.attributes.position.count
			const tone = color(up > 0 ? dye.violet : dye.red)
			g.setAttribute(
				'color',
				new THREE.Float32BufferAttribute(Array(n).fill(tone.toArray()).flat(), 3),
			)
			for (const [name, size] of [
				['along', 1],
				['around', 1],
				['push', 3],
			])
				g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size))
			const wash = new THREE.Mesh(g, lidPaint)
			wash.layers.set(FORWARD_LAYER)
			wash.renderOrder = -5
			lid.add(wash)
			return lid
		})
		return { eye, rim, ball, slit, glint, lids, side, lidSun }
	})

	for (const side of [-1, 1]) {
		const m = add(new THREE.CircleGeometry(0.07, 10).scale(1.5, 0.8, 1), flat('ink'), skullGroup)
		m.position.set(side * 0.27, 0.6, 3.12)
		m.rotation.set(-0.7, side * 0.5, side * 0.5)
	}

	// Her tongue: a red ribbon with a fork, out for a moment and in again.
	const tongue = new THREE.Group()
	tongue.position.set(0, 0.3, 3.12)
	skullGroup.add(tongue)
	{
		const shape = new THREE.Shape()
		shape.moveTo(-0.06, 0)
		shape.lineTo(-0.06, 0.75)
		shape.lineTo(-0.24, 1.15)
		shape.lineTo(0, 0.86)
		shape.lineTo(0.24, 1.15)
		shape.lineTo(0.06, 0.75)
		shape.lineTo(0.06, 0)
		add(new THREE.ShapeGeometry(shape).rotateX(PI / 2), flat('teamB'), tongue)
	}

	// Her breath, warm as a lamp behind a curtain.
	const puffs = Array.from({ length: 5 }, () => {
		const material = own(
			new THREE.MeshBasicMaterial({
				color: '#ffc46b',
				transparent: true,
				opacity: 0,
				depthWrite: false,
			}),
		)
		const mesh = new THREE.Mesh(puffShape, material)
		mesh.layers.set(FORWARD_LAYER)
		skullGroup.add(mesh)
		return mesh
	})

	const crown = new THREE.Group()
	crown.rotation.order = 'YXZ'
	crown.scale.setScalar(1.4)
	const { band, beads } = crownParts()
	add(band, own(makeStyleMaterial('ammo', { side: THREE.DoubleSide })), crown)
	glows(add(beads, flat('teamB'), crown), '#7a2418')
	root.add(crown)

	const restYaw = skullGroup.rotation.y
	const end = along(length)
	const seat = head.y - (end.y - end.deep) // her jaw's hinge over the line under her
	const turned = new THREE.Quaternion()
	const crownRest = { at: new THREE.Vector3(), tip: 0, yaw: 0, roll: head.crown.roll }
	const napeSpot = new THREE.Vector3()
	let napeAt = null // her nape in her head's own space
	const point = (at, [x, y, z]) => at.set(x, y, z).applyMatrix4(skullGroup.matrix)
	// Puts her head `crept` metres on from its bed. `air` is 0 there and 1 in the open sky.
	// Off her round she follows `trail`, which gives the place so many metres behind her nose.
	// `turn` is how many radians she has turned her head to look round at you.
	function carry(crept, home, air, lift, trail, turn = 0) {
		let at = [head.x, head.y - seat, head.z]
		let way = { yaw: restYaw, climb: 0 }
		if (trail) {
			at = trail(0)
			const [a, b] = [trail(0.6), trail(-0.4)]
			const [dx, dy, dz] = b.map((v, i) => v - a[i])
			way = { yaw: Math.atan2(dx, dz), climb: Math.atan2(dy, Math.hypot(dx, dz)) }
			for (let i = 0; i < TRAIL; i++) keep(sky.places.length + i, trail(length - (i - 2) * STEP))
			track.needsUpdate = true
		} else if (crept) {
			at = skyAt(length + crept, home)
			way = bearing(length + crept, home)
		}
		const [x, y, z] = at
		skullGroup.position.set(x, y + seat + lift, z)
		skullGroup.rotation.set(lerp(head.nod, 0.3 - way.climb, air), way.yaw, 0, 'YXZ')
		skullGroup.updateMatrix()
		lantern.value.set(air, air * (lamp.value - 1))
		headUniforms.sun.value.copy(sun).applyQuaternion(turned.copy(skullGroup.quaternion).invert())
		for (const { eye, lidSun } of eyes)
			lidSun.value
				.copy(sun)
				.applyQuaternion(turned.copy(skullGroup.quaternion).multiply(eye.quaternion).invert())
		point(crownRest.at, head.crown.on)
		if (!napeAt) {
			const { s, across } = head.nape
			const p = along(s)
			const { top } = scutes.find((c) => s < c.to)
			napeAt = new THREE.Vector3(
				p.x + across * p.wide * p.outX,
				top,
				p.z + across * p.wide * p.outZ,
			).applyMatrix4(skullGroup.matrix.clone().invert())
		}
		crownRest.at.lerp(napeSpot.copy(napeAt).applyMatrix4(skullGroup.matrix), 1 - air)
		crownRest.tip = lerp(head.nape.tip, skullGroup.rotation.x, air)
		crownRest.yaw = way.yaw
		crownRest.roll = lerp(head.nape.roll, head.crown.roll, air)
		// Only her head looks round: the crown on her nape stays where it is.
		if (turn) {
			skullGroup.rotation.y += turn
			skullGroup.rotation.x -= 0.4 * Math.min(1, abs(turn)) // chin up, clear of the parapet
			skullGroup.updateMatrix()
		}
	}
	carry(0, Infinity, 0, 0)

	return {
		root,
		crownRest,
		carry,
		face: (at) => point(at, [0, 0.6, 1.5]),
		draw({
			t,
			breath,
			lids,
			gaze,
			smile,
			warmth,
			tongue: out,
			flick,
			crown: worn,
			crept,
			home,
			left,
			tickle,
		}) {
			const { crest, squash, eager } = tickle
			uniforms.laugh.value.set(crest.s, crest.high, crest.high ? 0.17 : 0.1 * squash, t)
			spot.visible = !crept
			const quiver = eager * (1 - squash) * max(0, sin(t * 2.6)) * sin(t * 26)
			const wide = TICKLE.size * (1 + 0.16 * squash + 0.05 * quiver)
			spot.scale.set(wide, 0.17 * (1 - 0.7 * squash) + 0.035 * quiver, wide)
			const hump = (ticklish.s - crest.s) / 2.1
			spot.position.y = ticklish.y + crest.high * Math.exp(-hump * hump)
			uniforms.breath.value.set(breath, 0.16, length, flick)
			uniforms.way.value.set(crept, min(home, 1e6))
			uniforms.beat.value = t * 1.9
			shadow.mesh.material.opacity = 0.5 * (1 - ease(min(crept, left), 0, 30))
			shadow.mesh.visible = shadow.mesh.material.opacity > 0
			for (const [i, e] of eyes.entries()) {
				const open = lids[i]
				for (const m of [e.ball, e.slit, e.glint]) m.visible = open > 0.03
				e.lids[0].rotation.x = -1.25 * open
				e.lids[1].rotation.x = 1.0 * open
				e.slit.position.x = clamp(gaze.x * e.side, -1, 1) * 0.12
				e.slit.position.y = clamp(gaze.y, -1, 1) * 0.06
				e.slit.scale.x = lerp(1.5, 0.9, open)
			}
			// Wider from the cheeks: it climbs where it is already high.
			grin.scale.set(1 + 0.015 * smile, 1 + 0.22 * smile, 1)
			grin.position.y = -0.09 * smile
			tongue.scale.set(1, 1, max(0.001, out))
			tongue.visible = out > 0.02
			tongue.rotation.x = 0.25 * sin(t * 19) * out
			for (const [i, puff] of puffs.entries()) {
				// Out through the falling half of the breath.
				const k = (((breath / (2 * PI) - 0.25) % 1) + 1) % 1
				const u = k * 1.9 - i * 0.11
				puff.visible = u > 0 && u < 1
				if (!puff.visible) continue
				const side = i % 2 ? 1 : -1
				puff.position.set(side * (0.24 + 0.35 * u), 0.55 + 0.25 * u + 0.1 * i * u, 3.2 + 1.7 * u)
				puff.scale.setScalar(0.12 + 0.42 * u)
				puff.material.opacity = (0.16 + 0.4 * warmth) * ease(u, 0, 0.15) * (1 - u)
			}
			crown.position.copy(worn.position)
			crown.rotation.set(worn.tip, worn.yaw, worn.roll)
			crown.updateMatrix()
		},
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
const puffShape = new THREE.IcosahedronGeometry(1, 2)
