import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { transfer } from '../courts/water-gate.js'
import { clayPalette } from '../courts/light.js'
import { through } from './skin.js'

// The ferry carp is modelled after the one painted on Water's arches: an ivory fish with a cobalt back, whose
// scales are laid like roof tiles and grow small towards the tail. Its gill covers stand proud of the
// neck, its eyes roll under heavy lids, and its fins are pressed thin enough for the rays to show.
// It faces +z. ferry-carp.js has what it does.

const { sin, cos, abs, sign, min, max, sqrt, PI } = Math
const TURN = PI * 2
const V = THREE.Vector3
const { lerp, smoothstep } = THREE.MathUtils
const sides = [-1, 1]

// --- The painted coat ---

const blue = '#36507c'
const washed = '#8299a0'
const ivory = '#ead7ba'
const ink = '#1d2a44'
const NOSE = 0.79
const LONG = 1.55
const WIDE = 1024
const HIGH = 512
const along = (z) => (NOSE - z) / LONG

// Nose to the left. The back runs along the top and the belly along the bottom, the same on either side.
function coat(c, roll, brush) {
	c.fillStyle = ivory
	c.fillRect(0, 0, WIDE, HIGH)
	// Laid from the tail forwards, so that each scale laps over the next.
	const columns = []
	for (let x = 286, wide = 50; x < WIDE + 30; x += wide * 0.66, wide = max(25, wide * 0.968))
		columns.push([x, wide])
	const TILES = 11
	const high = HIGH / TILES
	for (const [n, [x, wide]] of [...columns.entries()].reverse())
		for (let row = -1; row <= TILES; row++) {
			const y = (row + (n % 2) / 2) * high + high / 2
			const dark = y / HIGH + 0.07 * sin(x * 0.013 + 1) + 0.09 * (roll() - 0.5)
			const glaze = dark < 0.43 ? blue : dark < 0.58 ? washed : ivory
			c.beginPath()
			c.moveTo(x - wide * 0.5, y - high * 0.62)
			c.bezierCurveTo(x + wide * 0.42, y - high * 0.6, x + wide, y - high * 0.3, x + wide, y)
			c.bezierCurveTo(
				x + wide,
				y + high * 0.3,
				x + wide * 0.42,
				y + high * 0.6,
				x - wide * 0.5,
				y + high * 0.62,
			)
			c.fillStyle = glaze
			c.fill()
			// The glaze pools at the root, in the shadow of the scale before, and runs thin at the lip.
			const pool = c.createLinearGradient(x, 0, x + wide, 0)
			pool.addColorStop(0, glaze === ivory ? 'rgba(122,120,124,.42)' : 'rgba(20,32,66,.62)')
			pool.addColorStop(0.62, 'rgba(40,50,84,.05)')
			pool.addColorStop(1, 'rgba(255,240,206,.34)')
			c.fillStyle = pool
			c.fill()
			c.lineWidth = 3.2
			c.strokeStyle = glaze === ivory ? 'rgba(130,143,150,.75)' : 'rgba(240,222,188,.82)'
			c.stroke()
		}
	// A bare ivory face, with the brush carried over the brow and curled round the cheek.
	c.fillStyle = ivory
	c.beginPath()
	c.moveTo(-10, -10)
	c.lineTo(292, -10)
	c.quadraticCurveTo(352, 210, 288, HIGH + 10)
	c.lineTo(-10, HIGH + 10)
	c.fill()
	brush(
		washed,
		'M-20 -20 H316 Q312 90 268 148 Q200 170 168 124 Q112 96 64 118 Q20 130 -20 96Z',
		0.75,
	)
	brush(blue, 'M-20 -20 H318 Q310 64 262 112 Q212 128 176 84 Q120 62 78 80 Q30 88 -20 62Z')
	brush(blue, 'M252 196 Q300 236 288 316 Q278 372 236 392 Q266 356 268 310 Q272 246 252 196Z', 0.9)
	// The seam where the cheek meets the gill cover, and the shadow the cover throws on the neck.
	brush(
		washed,
		'M150 168 Q236 196 230 292 Q224 372 150 410 Q212 366 216 292 Q220 212 150 168Z',
		0.55,
	)
	c.fillStyle = 'rgba(24,34,66,.55)'
	c.beginPath()
	c.moveTo(316, 128)
	c.quadraticCurveTo(400, 275, 320, 440)
	c.quadraticCurveTo(340, 275, 316, 128)
	c.fill()
	c.fillStyle = ink
	c.beginPath()
	c.ellipse(58, 138, 8, 5, 0.5, 0, TURN)
	c.fill()
}

// --- The clay ---

// What each piece is glazed with.
const SKIN = 0
const FIN = 1
const EYE = 2
const LIP = 3
const LID = 4
const GAPE = 5

// A skin over `at(i, j, p)`, closed round `i`. `mark(i, j)` is two numbers for the glaze, `sway(i, j)` how
// far and which way the water carries it, and `line` the share of the full ink line round it.
function clay(around, rows, at, kind, { mark = () => [0, 0], sway, line = 1 } = {}) {
	const position = []
	const marks = []
	const sways = []
	const index = []
	const p = new V()
	for (let j = 0; j <= rows; j++)
		for (let i = 0; i < around; i++) {
			at(i, j, p)
			position.push(p.x, p.y, p.z)
			marks.push(kind, ...mark(i, j), typeof line === 'number' ? line : line(i, j))
			sways.push(...(sway?.(i, j) ?? [0, 0, 0]))
			if (j === rows) continue
			const a = j * around + i
			const b = j * around + ((i + 1) % around)
			index.push(a, b, a + around, b, b + around, a + around)
		}
	// The ink is drawn on the far side of the clay, so every piece must know its outside.
	const [a, b, d, middle] = [new V(), new V(), new V(), new V()]
	for (let i = 0; i < position.length; i += 3) middle.add(a.fromArray(position, i))
	middle.divideScalar(position.length / 3)
	let volume = 0
	for (let i = 0; i < index.length; i += 3) {
		const [x, y, z] = [a, b, d].map((v, k) => v.fromArray(position, 3 * index[i + k]).sub(middle))
		volume += x.dot(y.cross(z))
	}
	if (volume < 0) index.reverse()
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.setAttribute('aMark', new THREE.Float32BufferAttribute(marks, 4))
	geometry.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 3))
	geometry.setIndex(index)
	geometry.computeVertexNormals()
	return geometry
}

// z, sheer, half the breadth, and how far above and below.
const ribs = through(
	[
		[0.784, -0.02, 0.014, 0.01, 0.014],
		[0.768, -0.018, 0.064, 0.046, 0.056],
		[0.7, -0.008, 0.116, 0.1, 0.1],
		[0.59, 0, 0.158, 0.152, 0.138],
		[0.45, 0, 0.192, 0.204, 0.17],
		[0.28, 0, 0.216, 0.246, 0.196],
		[0.07, 0, 0.216, 0.262, 0.204],
		[-0.15, 0, 0.176, 0.216, 0.166],
		[-0.36, 0.004, 0.114, 0.146, 0.11],
		[-0.54, 0.01, 0.064, 0.098, 0.074],
		[-0.68, 0.014, 0.038, 0.084, 0.07],
		[-0.755, 0.014, 0.022, 0.088, 0.078],
	].map(([z, y, w, up, down]) => ({ z, y, w, up, down })),
	140,
)
// A place on the skin, `a` round from the middle of the back.
function surface(z, a, p) {
	let i = ribs.findIndex((r) => r.z <= z)
	if (i < 1) i = i ? ribs.length - 1 : 1
	const [r, s] = [ribs[i - 1], ribs[i]]
	const k = min(1, max(0, (r.z - z) / (r.z - s.z)))
	const mix = (key) => lerp(r[key], s[key], k)
	const high = cos(a)
	p.set(sin(a) * mix('w'), mix('y') + high * mix(high > 0 ? 'up' : 'down'), z)
	// A full cheek low on the head, a hollow for the eye and a groove behind the brow.
	const flank = abs(sin(a))
	const round = (at, wide) => Math.exp(-(((a > PI ? TURN - a : a) - at) ** 2) / wide)
	const near = (at, wide) => Math.exp(-((z - at) ** 2) / wide)
	const puff =
		0.024 * round(1.95, 0.24) * near(0.56, 0.008) -
		0.016 * round(1.1, 0.07) * near(0.615, 0.003) -
		0.012 * round(0, 0.5) * near(0.5, 0.004)
	p.x += sign(sin(a)) * puff * flank
	p.y += puff * high
	return p
}
function outward(z, a, n) {
	const [p, q, r] = [new V(), new V(), new V()]
	surface(z, a + 0.02, p).sub(surface(z, a - 0.02, r))
	surface(z + 0.01, a, q).sub(surface(z - 0.01, a, r))
	return n.crossVectors(q, p).normalize()
}
const round = (a) => 1 - abs(1 - a / PI)

function body() {
	const AROUND = 28
	const ROWS = 40
	// Closer together over the head, where the modelling is.
	const at = (j) => lerp(0.784, -0.755, (j / ROWS) ** 1.25)
	return clay(AROUND, ROWS, (i, j, p) => surface(at(j), (i / AROUND) * TURN, p), SKIN, {
		mark: (i, j) => [along(at(j)), round((i / AROUND) * TURN)],
	})
}

// The gill cover grows out of the cheek and ends in a thick, rolled lip that laps over the first scales.
function gill(side) {
	const ACROSS = 12
	const ROWS = 9
	const n = new V()
	const place = (i, j) => {
		const back = i > ACROSS
		const u = (back ? 2 * ACROSS + 1 - i : i) / ACROSS
		const v = j / ROWS
		const a = lerp(0.8, 2.72, u)
		const lip = 0.3 - 0.062 * sin(u * PI) ** 0.8
		return { back, u, v, a: side > 0 ? a : TURN - a, z: lerp(0.53, lip, v) }
	}
	return clay(
		2 * ACROSS + 2,
		ROWS,
		(i, j, p) => {
			const { back, u, v, a, z } = place(i, j)
			const swell = sqrt(max(0, sin(u * PI)))
			const proud = (0.046 * v ** 1.6 - 0.006) * swell
			const thick = 0.013 * swell * sqrt(max(0, 1 - max(0, (v - 0.86) / 0.14) ** 2))
			surface(z, a, p).addScaledVector(outward(z, a, n), proud + (back ? -thick : thick))
		},
		SKIN,
		{
			mark(i, j) {
				const { a, z } = place(i, j)
				return [along(z), round(a)]
			},
			line: (i, j) => 0.75 * place(i, j).v * sin(place(i, j).u * PI),
		},
	)
}

// A coil rolled along a line, `thick(t)` at each place.
function coil(points, thick, kind, { rows = 10, around = 6, ...more } = {}) {
	const line = new THREE.CatmullRomCurve3(points.map((p) => new V(...p)))
	const { normals, binormals } = line.computeFrenetFrames(rows)
	return clay(
		around,
		rows,
		(i, j, p) => {
			const t = j / rows
			const a = (i / around) * TURN
			const r = j && j < rows ? thick(t) : 0
			line
				.getPointAt(t, p)
				.addScaledVector(normals[j], cos(a) * r)
				.addScaledVector(binormals[j], sin(a) * r)
		},
		kind,
		more,
	)
}

// A ball of an eye that turns in its socket under a heavy lid, which makes it look unimpressed.
const EYEBALL = 0.046
export const eyes = sides.map((side) => {
	const a = side > 0 ? 1.1 : TURN - 1.1
	const out = outward(0.612, a, new V())
	out.z += 0.16
	out.normalize()
	const ahead = new V(0, 0, 1).addScaledVector(out, -out.z).normalize()
	const up = new V().crossVectors(ahead, out).multiplyScalar(side).normalize()
	if (up.y < 0) up.negate()
	return { at: surface(0.612, a, new V()).addScaledVector(out, -0.008), out, ahead, up }
})
function eye({ at, out, ahead, up }) {
	const on = (x, y, r) => {
		const z = sqrt(max(0, 1 - x * x - y * y))
		return new V()
			.copy(at)
			.addScaledVector(ahead, x * r)
			.addScaledVector(up, y * r)
			.addScaledVector(out, z * r)
			.toArray()
	}
	const AROUND = 14
	const spot = (i, j) => {
		const a = (i / AROUND) * TURN
		const r = sin((j / 6) * (PI / 2))
		return [cos(a) * r, sin(a) * r]
	}
	const arc = (from, to, flat) =>
		Array.from({ length: 7 }, (_, i) => {
			const a = lerp(from, to, i / 6)
			return on(cos(a) * 0.94, sin(a) * flat - 0.02, EYEBALL * 1.05)
		})
	return [
		clay(AROUND, 6, (i, j, p) => p.fromArray(on(...spot(i, j), EYEBALL)), EYE, {
			mark: spot,
			line: 0,
		}),
		coil(arc(-0.25, PI + 0.3, 0.6), (t) => 0.007 + 0.012 * sin(t * PI), LID, {
			rows: 16,
			around: 8,
			line: 0.25,
		}),
		coil(arc(-0.1, -PI + 0.1, 0.86), (t) => 0.005 + 0.005 * sin(t * PI), LID, {
			rows: 16,
			around: 8,
			line: 0.25,
		}),
	]
}

// The mouth hangs a little open, a soft ring of a lip looking forwards and down.
function mouth() {
	const middle = new V(0, -0.036, 0.77)
	const down = new V(0, -0.28, 1).normalize()
	const up = new V(0, down.z, -down.y)
	const AROUND = 18
	const ring = (i, r, out, p) => {
		const a = (i / AROUND) * TURN
		p.copy(middle)
			.addScaledVector(up, sin(a) * 0.034 * r)
			.addScaledVector(down, out)
		p.x += cos(a) * 0.054 * r
	}
	return [
		clay(
			AROUND,
			8,
			(i, j, p) => {
				const a = (j / 8) * TURN
				const full = 1 + 0.3 * abs(sin((i / AROUND) * TURN))
				ring(i, 1 + 0.32 * full * cos(a), 0.012 + 0.017 * full * sin(a), p)
			},
			LIP,
			{ line: 0.4 },
		),
		clay(AROUND, 1, (i, j, p) => ring(i, j ? 0 : 0.9, 0.012 - 0.02 * j, p), GAPE, { line: 0 }),
	]
}

const barbels = (side) =>
	[
		[
			[0.058, -0.056, 0.766],
			[0.088, -0.098, 0.786],
			[0.128, -0.15, 0.742],
			[0.142, -0.178, 0.66],
			[0.17, -0.172, 0.585],
		],
		[
			[0.05, -0.006, 0.772],
			[0.082, 0.006, 0.806],
			[0.122, -0.022, 0.812],
			[0.15, -0.066, 0.778],
		],
	].map((points) =>
		coil(
			points.map(([x, y, z]) => [side * x, y, z]),
			(t) => 0.0125 * (1 - t) ** 0.7 + 0.0035,
			LIP,
			{
				rows: 12,
				line: 0.28,
				sway: (_, j) => [side * 0.022 * (j / 12) ** 2, 0.026 * (j / 12) ** 2, 0],
			},
		),
	)

// A fin is pressed flat between its first ray (u = 0) and its last. `web(u, v, p)` runs from the root to the
// hem, which dips between one ray and the next.
function fin(web, { rays, across = rays, rows = 7, thick = 0.016, sway }) {
	const du = new V()
	const dv = new V()
	const q = new V()
	const n = new V()
	const spot = (i, j) => [(i > across ? 2 * across + 1 - i : i) / across, j / rows]
	return clay(
		2 * across + 2,
		rows,
		(i, j, p) => {
			const [u, v] = spot(i, j)
			const near = min(0.99, max(0.01, v))
			const by = min(0.99, max(0.01, u))
			web(by + 0.01, near, du).sub(web(by - 0.01, near, q))
			web(by, near + 0.01, dv).sub(web(by, near - 0.01, q))
			n.crossVectors(du, dv).normalize()
			// Stout along the leading ray, and nothing at all at the hem.
			const t = thick * (1 - v) ** 0.55 * (0.45 + 0.9 * (1 - u) ** 6)
			web(u, v, p).addScaledVector(n, i > across ? -t : t)
		},
		FIN,
		{
			mark: (i, j) => {
				const [u, v] = spot(i, j)
				return [u * rays, v]
			},
			sway: (i, j) => {
				const [u, v] = spot(i, j)
				return sway.map((s) => s * v * v * (0.5 + 0.5 * u))
			},
			line: 0.62,
		},
	)
}
const hem = (u, rays) => 1 - 0.07 * abs(sin(u * rays * PI))

function fins() {
	// Two long lobes swept back from a narrow root, each turned a little aside, so that the fork shows from
	// above as well as from beside it.
	const tail = (way) =>
		fin(
			(u, v, p) => {
				const long = lerp(0.6, 0.2, u ** 0.62) * (1 - 0.05 * abs(sin(u * 8 * PI)))
				const a = lerp(0.98, 0.04, u ** 0.85)
				const bow = a - 0.5 * v * (1 - u)
				return p.set(
					way * 0.19 * v * v * (1 - 0.55 * u),
					0.014 + way * (0.07 * (1 - u) + sin(bow) * long * v),
					-0.7 - cos(bow) * long * v,
				)
			},
			{ rays: 8, across: 16, rows: 9, sway: [0.035, 0, 0] },
		)
	const back = fin(
		(u, v, p) => {
			const high = lerp(0.235, 0.085, smoothstep(u, 0, 0.55)) * (1 - 0.3 * max(0, u - 0.8) * 5)
			const z = lerp(0.3, -0.36, u)
			surface(z, 0, p)
			p.y += -0.012 + high * hem(u, 11) * v
			p.z -= (0.13 - 0.02 * u) * v * v + 0.05 * v
			p.x += 0.018 * sin(u * 5) * v * v
			return p
		},
		{ rays: 11, across: 22, rows: 6, sway: [0.022, 0, 0] },
	)
	const under = fin(
		(u, v, p) => {
			surface(lerp(-0.38, -0.54, u), PI, p)
			p.y += 0.012 - lerp(0.16, 0.06, u) * hem(u, 5) * v
			p.z -= lerp(0.15, 0.06, u) * v
			return p
		},
		{ rays: 5, across: 10, rows: 5, sway: [0.02, 0, 0] },
	)
	// A pair sweeps out from the shoulder and a smaller pair from the belly, curved like a hand on the water.
	const pair = (side, { z, deep, a, long, out, drop, rays }) =>
		fin(
			(u, v, p) => {
				surface(z - deep * u, side > 0 ? a : TURN - a, p)
				const far = long * lerp(1, 0.42, u ** 1.3) * hem(u, rays) * v
				const swing = lerp(out, 1.42, u) + 0.35 * v * (1 - u)
				p.x += side * (cos(swing) * far - 0.012)
				p.z -= sin(swing) * far
				p.y -= drop * far * (1 - 0.75 * v)
				return p
			},
			{ rays, across: 2 * rays, rows: 7, sway: [0, 0.035, 0] },
		)
	return [
		tail(1),
		tail(-1),
		back,
		under,
		...sides.flatMap((side) => [
			pair(side, { z: 0.3, deep: 0.09, a: 2.1, long: 0.42, out: 0.3, drop: 0.55, rays: 7 }),
			pair(side, { z: -0.06, deep: 0.08, a: 2.5, long: 0.25, out: 0.5, drop: 0.7, rays: 5 }),
		]),
	]
}

function sculpt() {
	const pieces = [body(), ...mouth(), ...fins(), ...eyes.flatMap(eye)]
	for (const side of sides) pieces.push(gill(side), ...barbels(side))
	const whole = mergeGeometries(pieces)
	for (const piece of pieces) piece.dispose()
	return whole
}

// --- The glaze ---

const vertexShader = /* glsl */ `
	attribute vec4 aMark;
	attribute vec3 aSway;
	uniform float swim, bend, flip;
	varying vec3 vMark, vWorld, vNormal;
	void main() {
		vec3 p = position;
		#ifdef INKED
			if (aMark.w == 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
			p += normal * .017 * aMark.w;
		#endif
		float tail = .16 + .84 * smoothstep(.5, -1.1, p.z);
		p.x += bend * tail * tail * sin(swim + p.z * 2.6);
		p.y += flip * pow(smoothstep(.1, -1.2, p.z), 1.5);
		p += aSway * sin(swim * .8 + p.z * 5. + aMark.y * .5);
		vMark = aMark.xyz;
		vNormal = mat3(modelMatrix) * normal;
		vWorld = (modelMatrix * vec4(p, 1.)).xyz;
		gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
	}`

const fragmentShader = /* glsl */ `
	uniform sampler2D coat;
	uniform float surface, shown, lid;
	uniform vec2 gaze;
	uniform vec3 sun;
	varying vec3 vMark, vWorld, vNormal;
	const vec3 ink = vec3(.055,.085,.16);
	const vec3 cobalt = vec3(.05,.1,.235);
	void main() {
		vec3 col = ink;
		#ifndef INKED
			int kind = int(vMark.x + .5);
			vec3 N = normalize(vNormal);
			vec3 eye = normalize(cameraPosition - vWorld);
			float facing = dot(N, eye);
			float lit = smoothstep(-.4, .7, dot(N, sun));
			float wet = 1.;
			if (kind == ${SKIN}) col = texture2D(coat, vec2(vMark.y, 1. - vMark.z)).rgb;
			if (kind == ${FIN}) {
				// Cobalt at the root, pulled out along the rays to a bare ivory hem.
				float ray = abs(fract(vMark.y) - .5) * 2.;
				float soft = fwidth(vMark.y) * 2.;
				float rib = smoothstep(.5 - soft, .74 + soft, ray);
				float pull = smoothstep(.2, .78, vMark.z + .26 * (1. - rib) + .07 * sin(vMark.y * 2.3));
				col = mix(cobalt * 1.15, vec3(.78,.63,.46), pull);
				col = mix(col, mix(vec3(.3,.37,.45), vec3(.25,.33,.43), pull), rib * .55);
				wet = .45;
			}
			if (kind == ${LIP}) col = mix(vec3(.64,.34,.25), vec3(.86,.62,.42), lit);
			if (kind == ${LID}) col = cobalt * 1.3;
			if (kind == ${GAPE}) { col = vec3(.09,.035,.05); wet = 0.; }
			if (kind == ${EYE}) {
				vec2 at = vMark.yz - gaze;
				float d = length(at), aa = fwidth(d) + .01;
				col = mix(vec3(.9,.78,.56), vec3(.66,.3,.05), 1. - smoothstep(.56 - aa, .56 + aa, d));
				col = mix(col, vec3(.86,.55,.13), (1. - smoothstep(.2, .54, length(at + vec2(0., .14)))) * .8);
				col = mix(col, ink * .3, 1. - smoothstep(.3 - aa, .3 + aa, d));
				col = mix(col, ink * .3, smoothstep(.055 + aa, .03, abs(d - .57)));
				float shut = vMark.z - .12 * vMark.y * vMark.y - mix(.5, -1.1, lid);
				col = mix(col, ink, smoothstep(-.13, -.03, shut));
				col = mix(col, cobalt * 1.5, smoothstep(0., .05, shut));
				if (shut < 0.) col += .9 * (1. - smoothstep(.09, .14, length(vMark.yz - vec2(.2, .24))));
				wet = .3;
			}
			col *= mix(vec3(.5,.52,.72), vec3(1.14,1.06,.95), lit);
			// A kiln shine on the crown of each form, and the sky along its edge.
			float gleam = dot(reflect(-eye, N), sun);
			col += vec3(.62,.6,.53) * wet * smoothstep(.95, .985, gleam);
			col += vec3(.1,.14,.17) * wet * pow(1. - abs(facing), 3.);
		#endif
		// The water closes over whatever is under it, and a lip of foam stands where it breaks.
		float deep = surface - vWorld.y;
		float under = smoothstep(0., .02, deep);
		col = mix(col, vec3(.07,.24,.33), under * (.45 + .4 * smoothstep(0., .35, deep)));
		col = mix(col, vec3(1.,.98,.92), .85 * (1. - smoothstep(.0, .035, abs(deep))));
		float alpha = shown * mix(1., .8 * exp(-3.4 * max(deep, 0.)), under);
		if (alpha < .01) discard;
		gl_FragColor = vec4(col, alpha);
	}`

// `uniforms` are what moves it: how far through its stroke it is (`swim`), how wide that is (`bend`), how
// high the tail is raised (`flip`), how shut its eyes are (`lid`), where they look (`gaze`) and how much of
// it has come out of the blue (`shown`). `y` is the surface of the water.
export function carpFigure(own, y) {
	const shape = own(sculpt())
	const uniforms = {
		coat: { value: own(transfer(WIDE, HIGH, coat)) },
		sun: { value: new V(...clayPalette.light.dir).normalize() },
		surface: { value: y },
		swim: { value: 0 },
		bend: { value: 0 },
		flip: { value: 0 },
		lid: { value: 0 },
		gaze: { value: new THREE.Vector2() },
		shown: { value: 1 },
	}
	const body = new THREE.Group()
	body.rotation.order = 'YXZ'
	for (const inked of [false, true]) {
		const mesh = new THREE.Mesh(
			shape,
			own(
				new THREE.ShaderMaterial({
					uniforms,
					defines: inked ? { INKED: 1 } : {},
					transparent: true,
					side: inked ? THREE.BackSide : THREE.DoubleSide,
					vertexShader,
					fragmentShader,
				}),
			),
		)
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = inked ? 5 : 4
		mesh.userData.solid = true
		body.add(mesh)
	}
	return { body, uniforms }
}
