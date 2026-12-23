import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { centre, crown } from './heltborg-crown.js'

// Metres from the lamp. The diagonal passes through both hoops at once, one swift
// above the lamp and one below. The third pulls out of the dive a little early.
const gap = (crown.radius - crown.tube) / 2
const flights = [
	[
		[-28, 10, -12],
		[-13, 2, -8],
		[-4, gap, -5],
		[0, gap, 0],
		[5, 1, 3.5],
		[13, 3, 2],
		[31, 13, -8],
	],
	[
		[-33, 6, -14],
		[-15, -1, -10],
		[-4, -1.5, -5],
		[0, -gap, 0],
		[5, -1, 3.5],
		[12, 1, 1],
		[27, 9, -7],
	],
	[
		[-36, 9, -21],
		[-14, 1, -10],
		[-5, -0.4, -5],
		[-3, 1.5, -2],
		[0, 4.8, 1.5],
		[5, 3.8, 5],
		[12, 0, 4],
		[23, 6, -5],
	],
].map((path) => new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p))))

// One folded breast, a fork of the tail and a sickle wing. Mirror for the far side.
const faces = [0, 1, 5, 1, 2, 5, 2, 3, 5, 3, 2, 4, 1, 6, 9, 6, 7, 9, 7, 8, 9, 1, 9, 2]
const half = 10
// Even a call straight back to the glove takes 0.6 seconds. Leave room for
// the next flight to overtake the last without cutting the ordinary one short.
const chaseTime = 2.4
const maxChases = 4

export function addCrownSwifts(group, own) {
	const geometry = own(new THREE.BufferGeometry())
	const count = flights.length * 2 * half * (1 + maxChases)
	const points = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
		THREE.DynamicDrawUsage,
	)
	const indices = []
	for (let i = 0; i < count; i += half) for (const v of faces) indices.push(i + v)
	geometry.setIndex(indices)
	geometry.setAttribute('position', points)
	// Give the lens the same inked depth as the hoops, not the sky behind the wings.
	const ink = own(makeStyleMaterial('ink', { flat: true, side: THREE.DoubleSide }))
	const mesh = new THREE.Mesh(geometry, ink)
	mesh.name = 'crown-swifts'
	mesh.position.set(crown.x, centre, crown.z)
	mesh.visible = false
	group.add(mesh)

	const at = new THREE.Vector3(),
		ahead = new THREE.Vector3(),
		behind = new THREE.Vector3()
	const forward = new THREE.Vector3(),
		right = new THREE.Vector3(),
		up = new THREE.Vector3()
	const p = new THREE.Vector3()
	let vertex, scale
	function mark(x, y, z) {
		p.copy(at)
			.addScaledVector(right, scale * x)
			.addScaledVector(up, scale * y)
			.addScaledVector(forward, scale * z)
		points.setXYZ(vertex++, p.x, p.y, p.z)
	}

	const chases = []
	const previous = new THREE.Vector3()
	const crossing = new THREE.Vector3()
	let watched, releasedAt, answered

	// The ball's centre must pass through the open disc, not just graze the
	// outside of the jade. A diagonal throw through both hoops earns one flight.
	function throughHoop(ball, axis) {
		const u = (crown[axis] - previous[axis]) / (ball[axis] - previous[axis])
		return (
			u > 0 &&
			u <= 1 &&
			crossing.lerpVectors(previous, ball, u).distanceTo(mesh.position) < crown.radius - crown.tube
		)
	}

	// True when a throw goes through.
	function watchThrow(balls, t) {
		const ball = balls.find((b) => b.owner === 'you' && !b.gone)
		if (!ball) return false
		let through = false
		if (ball !== watched || ball.releasedAt !== releasedAt) {
			watched = ball
			releasedAt = ball.releasedAt
			answered = false
		} else if (!answered && (throughHoop(ball, 'x') || throughHoop(ball, 'z'))) {
			answered = through = true
			if (chases.length === maxChases) chases.shift()
			chases.push({
				start: t,
				direction: new THREE.Vector3(Math.sign(ball.vx) || 1, 1, Math.sign(ball.vz) || 1),
			})
		}
		previous.copy(ball)
		return through
	}

	function flock(age, direction) {
		const duration = direction ? chaseTime : 10
		if (age <= 0 || age >= duration) return
		// In pursuit, join the flight close to the lamp and follow the throw through.
		const u = direction ? 0.35 + 0.5 * (age / duration) : age / duration
		scale = THREE.MathUtils.smoothstep(Math.min(age, duration - age), 0, direction ? 0.29 : 1.6)
		for (let i = 0; i < flights.length; i++) {
			const path = flights[i]
			path.getPointAt(u, at)
			path.getPointAt(Math.min(1, u + 0.04), ahead)
			path.getPointAt(Math.max(0, u - 0.04), behind)
			if (direction) {
				at.multiply(direction)
				ahead.multiply(direction)
				behind.multiply(direction)
			}
			forward.subVectors(ahead, behind).normalize()
			right.set(-forward.z, 0, forward.x).normalize()
			// Dip the inside wing into the bend.
			const bend = ahead.sub(at).normalize().dot(right)
			right.applyAxisAngle(forward, THREE.MathUtils.clamp(3 * bend, -1, 1))
			up.crossVectors(right, forward)

			// Two beats before each glide. The last is still beating as it pulls up.
			const phase = (age + 1.92 - i * (direction ? 0.32 : 0.68)) % 1.92
			const beat =
				phase < 0.6
					? 0.65 * Math.sin((phase * Math.PI) / 0.6) * Math.sin((phase * Math.PI) / 0.15)
					: 0
			for (const side of [-1, 1]) {
				const span = side * Math.cos(beat),
					lift = Math.sin(beat)
				mark(0, 0, 0.37)
				mark(0.12 * side, 0, 0.13)
				mark(0.075 * side, 0, -0.2)
				mark(0, 0, -0.33)
				mark(0.21 * side, 0, -0.6)
				mark(0, -0.12, 0.04)
				mark(0.39 * span, 0.09 + 0.3 * lift, 0.22)
				mark(0.69 * span, 0.05 + 0.62 * lift, 0.05)
				mark(0.88 * span, -0.04 + 0.84 * lift, -0.38)
				mark(0.44 * span, 0.05 + 0.36 * lift, -0.05)
			}
		}
	}

	function draw(t) {
		vertex = 0
		flock(t % 43)
		while (chases.length && t - chases[0].start >= chaseTime) chases.shift()
		for (const chase of chases) flock(t - chase.start, chase.direction)
		mesh.visible = vertex > 0
		if (!mesh.visible) return
		geometry.setDrawRange(0, (vertex / half) * faces.length)
		points.needsUpdate = true
		geometry.computeVertexNormals()
		geometry.computeBoundingSphere()
	}
	return { mesh, draw, watchThrow }
}
