import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import T from '../tune.js'
import { bump, easeOver } from './motion.js'
import { still, throwOf, yourBall } from './your-throw.js'

// West Glass, against the short kerb between the Orchard road and the owl's door.
// Local +z runs east, out across the water. His curled arm is on your right.
const bank = -7.76
const mid = 55.35
const radius = 1.115
const shore = 1.04
const stretch = 1.775
const grip = { x: 0.68, y: 0.764 }
const release = 1.05
const { sin, cos, PI, hypot } = Math

export function sopor(walk, signal) {
	const pool = new THREE.Group()
	pool.position.set(bank, 0, mid)
	pool.rotation.y = PI / 2
	walk.add(pool)
	const paint = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
	const ink = '#202342',
		fin = '#655187',
		slip = '#ffe3ba',
		water = '#3a6380'
	// Bake the colour into each moving piece. In the water the same carving lies
	// pressed flat, its face towards the sky, with the blue of the pool in the glaze.
	function carving(parent, parts, wet = false) {
		const pieces = parts.map(([shape, tint, x = 0, y = 0, z = 0]) => {
			const geo = shape.clone().translate(x, y, z)
			const normals = geo.attributes.normal
			const colors = []
			const dye = new THREE.Color(tint)
			if (wet) dye.lerp(new THREE.Color(water), 0.31)
			for (let i = 0; i < normals.count; i++) {
				let light = 0.66 + 0.32 * normals.getY(i) + 0.14 * normals.getZ(i) - 0.19 * normals.getX(i)
				if (shape.parameters?.func === skirt)
					light *= 0.61 + 0.43 * cos(geo.attributes.uv.getX(i) * 28 * PI)
				// Small losses in the glaze, most of them along the lip.
				let wear = 0
				if (tint === slip) {
					const uv = geo.attributes.uv
					const seed = sin(93.7 * uv.getX(i) + 38.1 * uv.getY(i)) * 781.9
					if (seed - Math.floor(seed) < (uv.getY(i) > 0.91 ? 0.25 : 0.036)) wear = 0.36
				}
				colors.push(
					dye.r * light * (1 - wear * 0.43),
					dye.g * light * (1 - wear),
					dye.b * light * (1 - wear),
				)
			}
			geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
			return geo
		})
		const mesh = new THREE.Mesh(mergeGeometries(pieces), paint)
		mesh.layers.set(FORWARD_LAYER)
		parent.add(mesh)
		return mesh
	}
	const ring = (a, b, arc = 2 * PI) => new THREE.RingGeometry(a, b, 72, 1, 0, arc).rotateX(-PI / 2)
	const oval = (w, h, d) => new THREE.SphereGeometry(1, 14, 7).scale(w, h, d)
	const basin = [
		[ring(0, radius), water, 0, 0.012, shore],
		[ring(radius, radius + 0.12), ink, 0, 0.012, shore],
	]
	for (let i = 0; i < 32; i++) {
		const a = (i * PI) / 16
		const x = (radius + 0.06) * sin(a),
			z = shore + (radius + 0.06) * cos(a)
		for (const [w, h, d, color] of [
			[0.147, 0.016, 0.081, ink],
			[0.142, 0.018, 0.076, i === 4 ? fin : slip],
		]) {
			basin.push([
				oval(w, h, d).rotateZ(-0.07).rotateY(a),
				color,
				x,
				color === ink ? 0.014 : 0.015,
				z,
			])
		}
	}
	carving(pool, basin)
	const glints = []
	for (const [r, a, len] of [
		[0.82, 0.35, 1.9],
		[0.87, 2.4, 1.34],
		[0.67, 3.8, 1.84],
		[0.92, 5, 0.79],
	]) {
		glints.push([ring(r, r + 0.0075, len).rotateY(a), '#a2d9e3', 0, 0.072, shore])
	}
	carving(pool, glints)
	const ripple = carving(pool, [[ring(0.99, 1), '#b2eaef', 0, 0.075, 0]])
	const V = THREE.Vector3
	const path = (points) => new THREE.CatmullRomCurve3(points.map((p) => new V(...p)))
	const line = (points, r = 0.007, color = ink) => [
		new THREE.TubeGeometry(path(points), Math.max(points.length, 8), r, 6),
		color,
	]
	const samples = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n))

	// The broad foot pleats like a bellows, almost flat against the paving.
	function skirt(u, v, p) {
		const a = u * 2 * PI
		const fold = cos(14 * a)
		const r = 0.475 + 0.342 * (1 - v) ** 2 + 0.069 * fold * (1 - v)
		p.set(r * sin(a) - 0.085, 0.055 + 0.635 * v + 0.043 * fold * (1 - v) ** 4, r * 0.535 * cos(a))
	}
	// Each piece of cuttlebone arches over the back between two pointed ends.
	// The front lip follows a separate curve so it can turn up over the eye.
	function plate(edge, crown, depth) {
		const lip = path(edge),
			ridge = path(crown)
		function surface(u, v, p) {
			const rim = lip.getPoint(u)
			p.copy(ridge.getPoint(u)).lerp(rim, 1 - cos((v * PI) / 2))
			p.z = depth * sin((v * PI) / 2) * Math.pow(Math.max(0, sin(u * PI)), 0.46)
			return p
		}
		const parts = []
		for (const side of [-1, 1]) {
			const point = (u, v) =>
				surface(u, v, new V())
					.multiply(new V(1, 1, side))
					.toArray()
			const arch = new ParametricGeometry(
				(u, v, p) => p.fromArray(point(side === 1 ? 1 - u : u, v)),
				side === 1 ? 48 : 22,
				side === 1 ? 16 : 9,
			)
			parts.push(
				[arch, slip],
				line(
					samples(36, (u) => point(u, 1)),
					0.0075,
				),
				line(
					samples(36, (u) => point(u, 0.975)),
					0.011,
					'#cd976c',
				),
			)
		}
		return { parts, surface }
	}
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
	)
	const join = (v, x = 0) => {
		const p = (v <= 1 ? upper : crest).surface(
			v <= 1 ? 0.664 - 0.095 * (1 - v) : 0.587 - 0.144 * (v - 1),
			v <= 1 ? v : 2 - v,
			new V(),
		)
		return [p.x + x, p.y + 0.01, p.z + 0.011]
	}
	const repair = [
		line(samples(14, (v) => join(0.64 + 0.36 * v))),
		line(samples(14, (v) => join(1.02 + 0.8 * v))),
	]
	for (const v of [0.897, 1.155, 1.46]) {
		const stud = [join(v, -0.052), join(v - 0.013), join(v, 0.052)]
		repair.push(
			line(stud, 0.02),
			line(
				stud.map(([x, y, z]) => [x, y + 0.006, z + 0.008]),
				0.016,
				'#ca6543',
			),
		)
	}
	const almond = (u, v, p) => {
		const a = PI * (1 - u)
		p.set(
			0.246 + 0.239 * cos(a),
			0.475 + 0.105 * sin(a) ** 1.62 * (2 * v - 1) + 0.012 * u,
			0.596 + 0.045 * sin(a),
		)
	}
	const brow = samples(20, (u) => [
		0.246 + 0.25 * cos(PI * u),
		0.527 - 0.067 * sin(PI * u),
		0.504 + 0.098 * sin(PI * u),
	])
	const lids = [
		line(brow, 0.014),
		line(
			brow.map(([x, y, z]) => [x, y + 0.068, z - 0.005]),
			0.005,
			'#5d426a',
		),
		line(
			brow.map(([x, y, z]) => [x, y - 0.025, z - 0.004]),
			0.009,
			'#b5869c',
		),
	]
	const eye = [
		[new ParametricGeometry(almond, 24, 2), '#ffdf9a'],
		line(samples(20, (u) => almondPoint(u, 0))),
		line(samples(20, (u) => almondPoint(u, 1))),
		line(
			[
				[0.231, 0.42, 0.652],
				[0.271, 0.556, 0.655],
				[0.307, 0.447, 0.653],
				[0.343, 0.548, 0.648],
				[0.389, 0.426, 0.64],
			],
			0.019,
		),
	]
	function almondPoint(u, v) {
		const p = new V()
		almond(u, v, p)
		return p.toArray()
	}
	const folds = [
		[new ParametricGeometry(skirt, 112, 14), fin],
		line(
			samples(112, (u) => {
				const p = new V()
				skirt(u, 0, p)
				return p.toArray()
			}),
			0.009,
		),
		[oval(0.73, 0.074, 0.47), ink, -0.08, 0.063, 0],
		[oval(0.298, 0.214, 0.19), ink, 0.237, 0.485, 0.391],
		[oval(0.292, 0.202, 0.193), '#876689', 0.237, 0.49, 0.403],
	]

	// A taper all the way to the tip, with the cups running down the inside of the bend.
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
	const arm = [
		[
			new ParametricGeometry(
				(t, u, p) => {
					const tangent = curl.getTangent(t),
						a = 2 * PI * u
					p.set(tangent.y * cos(a), -tangent.x * cos(a), sin(a))
						.multiplyScalar(width(t))
						.add(curl.getPoint(t))
				},
				48,
				14,
			),
			fin,
		],
	]
	for (let i = 0; i < 10; i++) {
		const t = 0.14 + i * 0.078
		const c = curl.getPoint(t),
			d = curl.getTangent(t),
			r = width(t)
		for (const [offset, size, dye] of [
			[0.83, 0.56, ink],
			[0.87, 0.53, '#ffdea4'],
			[0.99, 0.34, '#d59d75'],
		]) {
			arm.push([
				new THREE.SphereGeometry(1, 10, 5)
					.scale(r * size * 0.8, r * size, r * 0.24)
					.rotateZ(-Math.atan2(d.x, d.y)),
				dye,
				c.x + r * d.y * 0.23,
				c.y - r * d.x * 0.23,
				c.z + r * offset,
			])
		}
	}
	function figure(wet) {
		const root = new THREE.Group()
		pool.add(root)
		if (wet) {
			root.rotation.x = PI / 2
			root.scale.set(0.78, stretch, -0.058)
			root.position.y = 0.024
		}
		const body = carving(root, [...folds, ...cheek.parts, ...lower.parts, ...lids], wet)
		const mantle = carving(body, [...upper.parts, ...crest.parts, ...repair], wet)
		const peek = wet && carving(body, eye, true)
		const tentacle = carving(body, arm, wet)
		return (time, pull, stir = 0, hiding = false, grasp = 0, wave = 0) => {
			body.scale.y = 1 + (hiding ? 0 : 0.025 * sin(time * 2.35)) + 0.14 * stir
			if (wet) {
				peek.visible = !hiding
				const parent = hiding ? body : pool
				if (tentacle.parent !== parent) parent.add(tentacle)
			}
			if (wet && !hiding) {
				// The arm alone comes up out of the picture. Offer the open curl,
				// dip to scoop, then draw the ball in before throwing it back.
				const lift = 0.105 * wave + 0.1 * grasp
				tentacle.position.set(0.32, 0.035, 0.286)
				tentacle.rotation.set(PI / 2 - lift, 0, 0.36 * wave + 0.25 * grasp)
				tentacle.scale.set(0.78 + 0.3 * wave + 0.18 * grasp, 1.52 - 0.19 * grasp, -0.058 - lift)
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
	const above = figure(false),
		below = figure(true)
	signal.addEventListener('abort', () => {
		pool.traverse((part) => part.geometry?.dispose())
		paint.dispose()
	})
	let caught, age, time, rally, tug, wave, beat
	function reset() {
		caught = null
		age = rally = tug = beat = 10
		time = wave = 0
		ripple.visible = false
		above(0, 0)
		below(0, 0)
	}
	reset()
	function step(sim, dt) {
		const p = sim.player
		pool.visible = hypot(p.x - bank, p.z - mid) < 32
		if (!pool.visible && !caught) return
		time += dt
		age += dt
		rally += dt
		tug += dt
		beat += dt
		const ball = yourBall(sim.balls)
		if (caught && !still(caught, ball)) caught = null
		if (ball && !ball.bounced && !ball.lies) {
			// A throw against the sleeping shell glances down into the waiting arm.
			const shell =
				hypot((ball.x - bank) / 0.74, (ball.y - 0.46) / 0.59, (ball.z - mid + 0.08) / 0.91) < 1
			// Meet a low throw one substep before the paving does.
			const left = ball.vy < 0 ? (ball.y - T.ballRadius) / -ball.vy : -1
			const x = ball.x + left * ball.vx
			const z = ball.z + left * ball.vz
			const waterHit = left >= 0 && left <= 1 / 100 && hypot(x - bank - shore, z - mid) < radius
			if (shell || waterHit) {
				caught = { ...throwOf(ball), x: ball.x, z: ball.z, y: ball.y, start: shell ? -0.22 : 0 }
				if (waterHit && rally < 10 && hypot(x - bank - stretch * grip.y, z - mid + grip.x) < 0.39)
					tug = 0
				beat = 10
				age = caught.start
				Object.assign(ball, { vx: 0, vy: 0, vz: 0, bounced: true, turnedAt: sim.t })
			}
		}
		const grasp = easeOver(age, 0, 0.35) * (1 - easeOver(age, release - 0.2, 0.2))
		const pull = easeOver(tug, 0.16, 0.46) * (1 - easeOver(tug, 1.65, 0.52))
		// A moment after the return the sleeper stirs. The culprit snaps back
		// into his pose, holds its breath, then risks another look.
		const stir = easeOver(beat, 0.61, 0.33) * (1 - easeOver(beat, 1.14, 0.44))
		const hiding = beat > 0.85 && beat < 2.32
		const offer =
			hypot(p.x - bank, p.z - mid) < 7
				? beat < 3.14
					? bump((beat - 2.44) / 0.7)
					: easeOver(age, 1.4, 0.4) * (bump((time % 3) / 0.85) + bump(((time % 3) - 0.85) / 0.85))
				: 0
		wave += (offer - wave) * Math.min(1, dt * 13)
		above(time, pull, stir, hiding)
		below(time, 0, hiding ? stir : 0, hiding, grasp, wave)
		ripple.visible = age >= 0 && age < release
		if (ripple.visible) {
			ripple.scale.setScalar(0.26 + 0.77 * age)
			ripple.position.z = shore
		}
		if (!caught) return
		const take = easeOver(age, caught.start, 0.21 - caught.start)
		ball.x = caught.x + (bank + stretch * grip.y - caught.x) * take
		ball.z = caught.z + (mid - grip.x - caught.z) * take + 0.16 * grasp
		ball.y =
			caught.y +
			(0.2 - caught.y) * easeOver(age, caught.start, 0.09 - caught.start) +
			0.07 * grasp +
			0.25 * easeOver(age, release - 0.2, 0.2)
		ball.vy = 0
		if (age < release) return
		const target = sim.hand()
		const flight = 0.56
		ball.vx = (target.x - ball.x) / flight
		ball.vz = (target.z - ball.z) / flight
		ball.vy = (target.y - ball.y) / flight + 0.5 * T.ballGravity * flight
		ball.turnedAt = sim.t
		caught = null
		rally = 0
		if (tug > 2.17) beat = 0
	}
	// Crossing the glass or leaving for a Challenge ends the game of catch.
	function away(sim) {
		if (still(caught, yourBall(sim.balls))) sim.callHome()
		reset()
	}
	const berth = { ground: 0, bodies: [{ r: 0.54, y: 0, top: 0.97 }], figure: { root: pool } }
	return { step, reset, away, berth }
}
