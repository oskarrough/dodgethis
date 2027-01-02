import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { carpFigure, eyes } from './ferry-carp-figure.js'
import { bump, clamp, ease } from './motion.js'

// One of the carp painted on Water's ferry arches (ferry-carp-figure.js), who lives under the current. It
// has watched your ball skip away and means to do as well: it comes home along the same marks, last one first.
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
const SLAPS = [0.6, 0.95] // when its tail goes up as it lies there
const SLAP = 0.28 // and how long until it comes down
const { lerp } = THREE.MathUtils
const { sin, cos, hypot, atan2, min, max, PI } = Math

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
	const { body, uniforms } = carpFigure(own, y)
	body.visible = false
	const splash = spray(own, y)
	root.add(body, splash.mesh)

	const at = new THREE.Vector3() // where it is by the rules; `pose` draws it there
	let mode = null // wait, swim, leap, stare, sink
	let age = 0
	let shows = 0
	let stops = [] // the marks of the throw, last first
	let owed = null // a throw it has yet to answer, while it is busy with the last
	let leg = 0
	let time = 0 // seconds this leg takes
	let warned = false // the mark ahead has begun to close
	let turn = 0
	let pitch = 0 // how far its nose is down
	let side = 1
	const from = { x: 0, z: 0 }
	const to = { x: 0, z: 0 }

	const go = (next) => {
		mode = next
		age = 0
	}
	// The tail comes down on the water behind it, and leaves a small ring there.
	const tip = new THREE.Vector3()
	function slap(size, clear) {
		tip.set(0, 0, -1.05).applyEuler(body.rotation).add(at)
		if (clear(tip.x, tip.z, size)) ring(tip.x, tip.z, size)
	}
	// The eye on your side follows you as far as it will go.
	const look = new THREE.Vector3()
	const level = new THREE.Quaternion()
	function watch(p, dt) {
		const { gaze } = uniforms
		const near = mode === 'stare' || mode === 'leap'
		look.set(p.x - at.x, p.y + 1.5 - at.y, p.z - at.z)
		look.normalize().applyQuaternion(level.copy(body.quaternion).invert())
		const { ahead, up } = eyes[look.x < 0 ? 0 : 1]
		const k = 1 - Math.exp(-14 * dt)
		gaze.value.x += ((near ? clamp(0.6 * look.dot(ahead), -0.3, 0.3) : 0.12) - gaze.value.x) * k
		gaze.value.y += ((near ? clamp(0.5 * look.dot(up), -0.2, 0.16) : 0) - gaze.value.y) * k
	}
	const place = (x, height, z) => at.set(x, y + height, z)

	function head(point, strength) {
		from.x = at.x
		from.z = at.z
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

	// It comes down from a mark as it went up to it, whatever lies ahead, and its nose follows its weight.
	function pose(dt) {
		body.position.copy(at)
		const since = age / 0.2
		let nose = pitch
		if (mode === 'swim' && shows === 2 && leg && since < 1) {
			const high = 0.45 + (RISE * leg) / stops.length
			body.position.y = y + max(DEEP[2], high * (1 - since ** 2))
			nose = min(0.75, since * 0.9)
		}
		body.rotation.x += (nose - body.rotation.x) * (1 - Math.exp(-22 * dt))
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
			side = 1
			uniforms.swim.value = 0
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
			this.move(dt, p, clear)
			if (body.visible && dt > 0) pose(dt)
		},
		move(dt, p, clear) {
			splash.step(dt)
			if (!mode || !(dt > 0)) return
			age += dt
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
				pitch = 0
				uniforms.shown.value = 0
				body.visible = true
				go('swim')
				head(first, 0.45)
				body.rotation.y = turn
				return
			}
			if (mode !== 'sink' && !clear(at.x, at.z, 1.3)) dive()
			uniforms.swim.value += dt * (mode === 'stare' ? 5 : 17)
			const { shown, bend, flip, lid } = uniforms
			watch(p, dt)
			flip.value = lid.value = 0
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
				pitch = rising * min(0.75, (near / 0.2) * 0.9)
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
				pitch = -0.8 * cos(PI * u) * (1 - ease((u - 0.6) / 0.4))
				body.rotation.z = side * 0.32 * ease((u - 0.3) / 0.6)
				if (u < 1) return
				ring(at.x, at.z, 1.25)
				ring(at.x, at.z, 0.7)
				splash.at(at.x, at.z, 1.1)
				say('carp.flop', at.x, at.z, 1)
				go('stare')
			} else if (mode === 'stare') {
				// Flat out, and quite pleased with it: two slaps of the tail for you to do that again.
				const raised = SLAPS.reduce((sum, at) => sum + bump((age - at) / SLAP), 0)
				bend.value = 0.05 + 0.16 * raised
				flip.value = 0.34 * raised
				SLAPS.forEach((at, i) => {
					const down = at + SLAP
					if (age >= down && age - dt < down) slap(0.42 + 0.1 * i, clear)
				})
				// A slow blink once it has settled, and a harder look at you with each slap.
				lid.value = 0.16 + 0.84 * bump((age - 0.3) / 0.24) - 0.16 * min(1, raised)
				at.y = y + 0.1 - 0.16 * bump(age / 0.4) + 0.012 * sin(age * 6)
				pitch = 0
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
				pitch = 0.35 * ease(u * 2)
				// Never seen through the planks.
				shown.value = clear(at.x, at.z, 1) ? min(shown.value, 1 - ease(u)) : 0
				if (u < 1) return
				mode = null
				body.visible = false
				if (owed) this.answer(owed)
				owed = null
			}
		},
		at,
		dispose: () => root.remove(body, splash.mesh),
	}
}
