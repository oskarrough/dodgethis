import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { transfer } from '../courts/water-gate.js'
import { bump, clamp, ease } from './motion.js'

// One of the carp painted on Water's ferry arches, who lives under the current. It has watched your ball
// skip away and means to do as well: it comes home along the same marks, last one first.
//
// One skip brings only a shade that never comes up. Two bring a dark back under the glaze. Three or more
// and it leaps at every mark, tries one of its own in front of you, turns broadside in the air and lands flat,
// and lies there a moment with an eye on you before it slips away. The boat or a ball too close sends it under.

const DEEP = [-0.5, -0.3, -0.2] // metres under the surface, by how much of itself it shows
const PACE = 13 // metres a second between marks
const RISE = 0.5 // height of the last leap over the first
const LEAP = 0.8 // seconds in the air at the end
const SHOW = 3 // metres the last leap covers
const STARE = 1.5
const SINK = 0.7
const { lerp } = THREE.MathUtils
const { sin, cos, hypot, atan2, min, max, PI } = Math

const blue = '#42577a'
const washed = '#798f95'
const ivory = '#e0ccb1'

// Unrolled from the middle of the back (above) to the belly (below), nose to the left; fins on the right.
function coat(c, roll, brush) {
	c.fillStyle = ivory
	c.fillRect(0, 0, 640, 256)
	brush(washed, 'M-20 128 C90 180 260 176 520 122 V-20 H-20Z', 0.75)
	brush(blue, 'M-20 74 C40 92 80 84 116 118 C220 156 370 138 520 96 V-20 H-20Z')
	for (let row = 0; row < 3; row++)
		for (let i = 0; i < 9; i++) {
			c.save()
			c.translate(158 + i * 40 + (row % 2) * 20, 30 + row * 38 - i * 1.5)
			c.rotate(-PI / 2)
			c.scale(0.36, 0.42)
			brush(ivory, 'M-49 -7 Q-20 23 9 -10 Q34 17 62 -8 Q42 29 9 2 Q-15 33 -49 -7', 0.8)
			c.restore()
		}
	brush(ivory, 'M112 20 Q148 92 104 168 Q132 92 112 20', 0.95)
	brush(blue, 'M100 170 Q124 206 98 238 Q114 204 100 170', 0.7)
	c.beginPath()
	c.arc(56, 92, 21, 0, 2 * PI)
	c.fillStyle = '#ffefcc'
	c.fill()
	c.beginPath()
	c.arc(54, 90, 10, 0, 2 * PI)
	c.fillStyle = '#1d2a44'
	c.fill()
	c.fillStyle = blue
	c.fillRect(520, 0, 120, 256)
	for (let i = 0; i < 7; i++) {
		c.save()
		c.translate(520, 18 + i * 36)
		brush(i % 2 ? washed : ivory, 'M12 -3 Q60 10 122 -4 Q62 20 12 5Z', 0.8)
		c.restore()
	}
}

// Faces +z. From nose to tail: how far along, half the width, height above and below the line of the spine.
const ribs = [
	[0.78, 0.02, 0.02, 0.03],
	[0.72, 0.1, 0.08, 0.09],
	[0.56, 0.17, 0.17, 0.15],
	[0.32, 0.22, 0.25, 0.2],
	[0.04, 0.21, 0.26, 0.2],
	[-0.26, 0.15, 0.19, 0.14],
	[-0.52, 0.075, 0.11, 0.08],
	[-0.7, 0.035, 0.08, 0.06],
]
const ROUND = 10

function figure() {
	const at = []
	const uv = []
	const faces = []
	for (const [z, wide, up, down] of ribs)
		for (let i = 0; i <= ROUND; i++) {
			const a = (i / ROUND) * 2 * PI
			const y = cos(a)
			at.push(sin(a) * wide, y * (y > 0 ? up : down), z)
			uv.push((0.78 - z) / 1.85, 0.99 - 0.98 * (1 - Math.abs(1 - (2 * i) / ROUND)))
		}
	for (let r = 0; r < ribs.length - 1; r++)
		for (let i = 0; i < ROUND; i++) {
			const a = r * (ROUND + 1) + i
			const b = a + ROUND + 1
			faces.push(a, a + 1, b, a + 1, b + 1, b)
		}
	// Fins are thin wedges, so that the ink has a back to hold on to.
	const fin = (root, tip, trail, back, thick) => {
		const n = at.length / 3
		for (const side of [-1, 1])
			for (const [p, u, v] of [
				[root, 0.83, 0.1],
				[tip, 0.98, 0.1],
				[trail, 0.96, 0.8],
				[back, 0.83, 0.8],
			]) {
				at.push(p[0] + side * thick[0], p[1] + side * thick[1], p[2])
				uv.push(u, v)
			}
		faces.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 4, n + 6, n + 5, n + 4, n + 7, n + 6)
		for (let i = 0; i < 4; i++) {
			const j = (i + 1) % 4
			faces.push(n + i, n + 4 + i, n + j, n + j, n + 4 + i, n + 4 + j)
		}
	}
	// The forked tail, twisted a little so it shows from above as well as from the side.
	fin([0, 0.04, -0.66], [0.16, 0.4, -1.16], [0.1, 0.22, -1.04], [0, -0.02, -0.72], [0.012, 0])
	fin([0, 0.02, -0.66], [-0.16, -0.34, -1.12], [-0.1, -0.16, -1.02], [0, -0.04, -0.72], [0.012, 0])
	fin([0, 0.22, 0.24], [0, 0.44, -0.08], [0, 0.32, -0.32], [0, 0.17, -0.3], [0.012, 0])
	for (const s of [-1, 1])
		fin(
			[s * 0.16, -0.08, 0.42],
			[s * 0.5, -0.14, 0.12],
			[s * 0.42, -0.15, 0.02],
			[s * 0.17, -0.1, 0.24],
			[0, 0.012],
		)
	const shape = new THREE.BufferGeometry()
	shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
	shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	shape.setIndex(faces)
	shape.computeVertexNormals()
	return shape
}

// A dozen drops thrown up in a crown, flown by the graphics card from the one number.
function spray(own, y) {
	const seeds = Array.from({ length: 14 }, (_, i) => {
		const a = i * 2.4
		const out = 0.55 + 0.75 * ((i * 0.618) % 1)
		return [cos(a) * out, 1.5 + 1.5 * ((i * 0.38) % 1), sin(a) * out]
	})
	const drops = own(new THREE.BufferGeometry())
	drops.setAttribute('position', new THREE.Float32BufferAttribute(seeds.flat(), 3))
	const uniforms = { age: { value: 0 }, tall: { value: 900 } }
	const mesh = new THREE.Points(
		drops,
		own(
			new THREE.ShaderMaterial({
				uniforms,
				transparent: true,
				depthWrite: false,
				vertexShader: /* glsl */ `
					uniform float age, tall;
					varying float gone;
					void main() {
						vec3 p = position * age - vec3(0., 4.5 * age * age, 0.);
						gone = step(p.y, -.01);
						p.xz += normalize(position.xz) * .35;
						gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
						gl_PointSize = tall * (.05 + .012 * position.y) * projectionMatrix[1][1] * .5 / gl_Position.w;
					}`,
				fragmentShader: /* glsl */ `
					varying float gone;
					void main() {
						float away = length(gl_PointCoord - .5);
						if (away > .5 || gone > .5) discard;
						gl_FragColor = vec4(mix(vec3(1.,.98,.92), vec3(.3,.52,.58), step(.36, away)), 1.);
					}`,
			}),
		),
	)
	mesh.frustumCulled = false
	mesh.visible = false
	mesh.layers.set(FORWARD_LAYER)
	mesh.renderOrder = 6
	const size = new THREE.Vector2()
	mesh.onBeforeRender = (renderer) => {
		const target = renderer.getRenderTarget()
		uniforms.tall.value = target ? target.height : renderer.getDrawingBufferSize(size).y
	}
	return {
		mesh,
		at(x, z, big) {
			mesh.position.set(x, y, z)
			mesh.scale.setScalar(big)
			uniforms.age.value = 0
			mesh.visible = true
		},
		step(dt) {
			if (!mesh.visible) return
			uniforms.age.value += dt
			mesh.visible = uniforms.age.value < 0.7
		},
	}
}

// `y` is the surface. `berth(x, z)` brings a point into the current; `ring(x, z, size, back)` draws one on
// the water, closing up if `back`; `say(id, x, z, strength)` sounds there.
export function ferryCarp(root, own, { y, berth, ring, say }) {
	const shape = own(figure())
	const uniforms = {
		coat: { value: own(transfer(640, 256, coat)) },
		surface: { value: y },
		swim: { value: 0 },
		bend: { value: 0 },
		shown: { value: 1 },
	}
	const paint = (inked) =>
		own(
			new THREE.ShaderMaterial({
				uniforms,
				transparent: true,
				side: inked ? THREE.BackSide : THREE.DoubleSide,
				vertexShader: /* glsl */ `
					uniform float swim, bend;
					varying vec2 vUv;
					varying vec3 vWorld, vNormal;
					void main() {
						vec3 p = position${inked ? ' + normal * .022' : ''};
						float tail = .16 + .84 * smoothstep(.5, -1.1, p.z);
						p.x += bend * tail * tail * sin(swim + p.z * 2.6);
						vUv = uv;
						vNormal = normalize(mat3(modelMatrix) * normal);
						vWorld = (modelMatrix * vec4(p, 1.)).xyz;
						gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
					}`,
				fragmentShader: /* glsl */ `
					uniform sampler2D coat;
					uniform float surface, shown;
					varying vec2 vUv;
					varying vec3 vWorld, vNormal;
					void main() {
						const vec3 ink = vec3(.055,.085,.16);
						vec3 col = ${
							inked
								? 'ink'
								: `texture2D(coat, vUv).rgb * mix(vec3(.6,.62,.8), vec3(1.12,1.04,.94),
							smoothstep(-.35, .55, dot(normalize(vNormal), vec3(-.55,.74,-.38))))`
						};
						// The glaze closes over whatever is under it, and a lip of foam stands where it breaks.
						float deep = surface - vWorld.y;
						float under = smoothstep(0., .02, deep);
						col = mix(col, vec3(.07,.24,.33), under * (.45 + .4 * smoothstep(0., .35, deep)));
						col = mix(col, vec3(1.,.98,.92), .85 * (1. - smoothstep(.0, .035, abs(deep))));
						float alpha = shown * mix(1., .8 * exp(-3.4 * max(deep, 0.)), under);
						if (alpha < .01) discard;
						gl_FragColor = vec4(col, alpha);
					}`,
			}),
		)
	const body = new THREE.Group()
	body.rotation.order = 'YXZ'
	for (const inked of [false, true]) {
		const mesh = new THREE.Mesh(shape, paint(inked))
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = inked ? 5 : 4
		body.add(mesh)
	}
	body.visible = false
	const splash = spray(own, y)
	root.add(body, splash.mesh)

	let mode = null // wait, swim, leap, stare, sink
	let age = 0
	let shows = 0
	let stops = [] // the marks of the throw, last first
	let owed = null // a throw it has yet to answer, while it is busy with the last
	let leg = 0
	let time = 0 // seconds this leg takes
	let warned = false // the mark ahead has begun to close
	let turn = 0
	let side = 1
	const from = { x: 0, z: 0 }
	const to = { x: 0, z: 0 }

	const go = (next) => {
		mode = next
		age = 0
	}
	const place = (x, height, z) => body.position.set(x, y + height, z)

	function head(point, strength) {
		from.x = body.position.x
		from.z = body.position.z
		Object.assign(to, point, { strength })
		time = clamp(hypot(to.x - from.x, to.z - from.z) / PACE, shows ? 0.4 : 0.7, 1.2)
		// Already at your feet, it has nowhere to turn to.
		if (hypot(to.x - from.x, to.z - from.z) > 0.3) turn = atan2(to.x - from.x, to.z - from.z)
		age = 0
		warned = false
	}

	// A little way off your feet, on the line it came home by.
	function doorstep(p) {
		const last = stops.at(-1)
		const dx = p.x - last.x
		const dz = p.z - last.z
		const far = hypot(dx, dz) || 1
		const run = max(0, far - 7.2 - (shows === 2 ? SHOW : 0)) / far
		return berth(last.x + dx * run, last.z + dz * run)
	}

	function dive() {
		if (!mode || mode === 'sink') return
		if (mode === 'wait') return void go(null)
		go('sink')
	}

	return {
		// A new throw is on the water. A mere shade makes way for it, but once it means to leap it will leap.
		yield() {
			if (shows < 2) dive()
		},
		clear() {
			mode = owed = null
			body.visible = splash.mesh.visible = false
		},
		answer(marks) {
			if (mode) return void (owed = marks)
			stops = marks.toReversed()
			shows = min(2, marks.length - 1)
			leg = 0
			body.visible = false
			go('wait')
		},
		// Nothing touches it, but it doesn't care to be thrown at.
		mind(ball) {
			if (!body.visible || mode === 'sink' || mode === 'wait') return
			const at = body.position
			if (hypot(ball.x - at.x, ball.y - at.y, ball.z - at.z) > 1.1) return
			if (at.y > y - 0.1) {
				ring(at.x, at.z, 0.9)
				splash.at(at.x, at.z, 0.8)
				say('carp.flop', at.x, at.z, 0.7)
			}
			dive()
		},
		// `clear(x, z, room)` is whether the boat leaves it that much water.
		step(dt, p, clear) {
			splash.step(dt)
			if (!mode || !(dt > 0)) return
			age += dt
			const at = body.position
			if (mode === 'wait') {
				if (age < 0.4) return
				const first = stops[0]
				const next = stops[1] ?? p
				const dx = first.x - next.x
				const dz = first.z - next.z
				const far = hypot(dx, dz) || 1
				const start = berth(first.x + (dx / far) * 4, first.z + (dz / far) * 4)
				place(start.x, DEEP[shows], start.z)
				body.rotation.set(0, 0, 0)
				uniforms.shown.value = 0
				body.visible = true
				go('swim')
				head(first, 0.45)
				body.rotation.y = turn
				return
			}
			if (mode !== 'sink' && !clear(at.x, at.z, 1.3)) dive()
			uniforms.swim.value += dt * (mode === 'stare' ? 5 : 17)
			const { shown, bend } = uniforms
			if (mode === 'swim') {
				bend.value = 0.15
				const u = min(1, age / time)
				const last = leg === stops.length
				// It gathers itself on the way in to the last mark, and no other.
				const k = last ? 1 - (1 - u) ** 1.6 : u
				const spot = berth(lerp(from.x, to.x, k), lerp(from.z, to.z, k))
				const left = (1 - u) * time
				// Over the marks it leaps the way the ball did, a little higher at each.
				const near = min(left, leg ? age : Infinity)
				const high = 0.45 + (RISE * (last ? 0 : leg + 1)) / stops.length
				const over = shows === 2 && !last ? high * (1 - (near / 0.2) ** 2) : -Infinity
				const height = max(DEEP[shows], over)
				at.x = spot.x
				at.z = spot.z
				at.y = y + height
				body.rotation.y += atan2(sin(turn - body.rotation.y), cos(turn - body.rotation.y)) * 0.2
				const rising = height > DEEP[shows] ? (left <= age ? -1 : 1) : 0
				body.rotation.x = rising * min(0.75, (near / 0.2) * 0.9)
				// With one skip it is gone again before it gets to you.
				const gone = shows ? 1 : 1 - ease((u - 0.35) / 0.4) * (last ? 1 : 0)
				shown.value = min(gone, leg ? 1 : u * 2)
				if (!warned && left < 0.32) {
					warned = true
					if (clear(to.x, to.z, 0.7)) {
						ring(to.x, to.z, last ? 0.9 : 1.3, true)
						say('carp.echo', to.x, to.z, to.strength)
					}
				}
				if (u < 1) return
				if (!last) {
					leg++
					const point = leg === stops.length ? doorstep(p) : stops[leg]
					head(point, 0.45 + (0.55 * leg) / stops.length)
				} else if (shows === 2) {
					go('leap')
					turn = atan2(p.x - at.x, p.z - at.z)
					const run = clamp(hypot(p.x - at.x, p.z - at.z) - 7, 0.8, SHOW)
					const land = berth(at.x + sin(turn) * run, at.z + cos(turn) * run)
					from.x = at.x
					from.z = at.z
					Object.assign(to, land)
					// Broadside, now to the left and now to the right, heeled over so that you get the eye.
					side = -side
					ring(at.x, at.z, 0.7)
					splash.at(at.x, at.z, 0.7)
					say('carp.leap', at.x, at.z, 1)
				} else dive()
			} else if (mode === 'leap') {
				const u = min(1, age / LEAP)
				bend.value = 0.1
				shown.value = 1
				at.x = lerp(from.x, to.x, u)
				at.z = lerp(from.z, to.z, u)
				at.y = y + lerp(DEEP[2], 0.1, u) + 4 * 1.05 * u * (1 - u)
				body.rotation.y = turn + side * 1.25 * ease((u - 0.25) / 0.7)
				body.rotation.x = -0.8 * cos(PI * u) * (1 - ease((u - 0.6) / 0.4))
				body.rotation.z = side * 0.32 * ease((u - 0.3) / 0.6)
				if (u < 1) return
				ring(at.x, at.z, 1.25)
				ring(at.x, at.z, 0.7)
				splash.at(at.x, at.z, 1.1)
				say('carp.flop', at.x, at.z, 1)
				go('stare')
			} else if (mode === 'stare') {
				// Flat out, and quite pleased with it: two slaps of the tail for you to do that again.
				bend.value = 0.05 + 0.16 * (bump((age - 0.6) / 0.28) + bump((age - 0.95) / 0.28))
				at.y = y + 0.1 - 0.16 * bump(age / 0.4) + 0.012 * sin(age * 6)
				body.rotation.x = 0
				if (age > STARE) go('sink')
			} else {
				const u = min(1, age / SINK)
				const speed = 2.2 * ease(u * 2)
				bend.value = 0.17
				const spot = berth(
					at.x + sin(body.rotation.y) * speed * dt,
					at.z + cos(body.rotation.y) * speed * dt,
				)
				at.x = spot.x
				at.z = spot.z
				at.y -= dt * 1.1
				body.rotation.z *= Math.exp(-7 * dt)
				body.rotation.x = 0.35 * ease(u * 2)
				// Never seen through the planks.
				shown.value = clear(at.x, at.z, 1) ? min(shown.value, 1 - ease(u)) : 0
				if (u < 1) return
				mode = null
				body.visible = false
				if (owed) this.answer(owed)
				owed = null
			}
		},
		dispose: () => root.remove(body, splash.mesh),
	}
}
