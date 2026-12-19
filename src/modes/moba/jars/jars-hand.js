import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import T from './jars-tune.js'

// Drawings in eye space: palm xyz, pitch/yaw/roll, finger curl, spread, thumb opposition.
// Local +Y is out of the palm, -Z runs along the fingers. The rig mirrors the drawings for Kappa's left hand.
const ready = [0.33, -0.29, -0.6, 0.53, 0.36, 0.6, 0.17, 0.32, 0.18]
// Palm up, little finger tucked. The two longer fingers lead the wrist.
const dare = [0.222, -0.176, -0.57, 0.62, 0.59, 0.07, 0.53, 0.18, 0.38]
const cradle = [0.32, -0.275, -0.59, 0.61, 0.4, 0.78, 0.57, 0.08, 0.65]
const pinch = [0.096, -0.114, -0.71, 0.69, 0.46, 1.08, 1, 0, 1]
const miss = [
	[0.063, [0.08, -0.105, -0.76, 0.52, 0.65, 0.83, -0.06, 1, 0]],
	[0.127, pinch],
	[0.158, pinch],
	[0.29, [0.345, -0.313, -0.57, 0.38, 0.31, 0.78, 0.46, 0.06, 0.51]],
	[0.405, ready],
]
const hurl = [
	[0.043, [0.095, -0.125, -0.72, 0.22, 0.7, 0.9, 0.31, 0.48, 0.31]],
	[0.088, [0.066, -0.095, -0.84, -0.19, 0.75, 0.18, -0.09, 1, 0]],
	[0.155, [0.145, -0.155, -0.77, -0.39, 0.47, -0.34, 0.12, 0.65, 0.12]],
	[0.32, [0.35, -0.305, -0.6, 0.61, 0.28, 0.69, 0.24, 0.34, 0.28]],
	[0.415, ready],
]
// The wrist gives, the palm turns down to brace, then skids out along the tiles.
const brace = [
	[0.09, [0.35, -0.36, -0.56, 0.63, 0.28, 1.02, 0.38, 0.15, 0.44]],
	[0.245, [0.18, -0.164, -0.7, 0.16, 0.68, 1.57, -0.07, 1, 0]],
	[0.44, [0.14, -0.26, -0.77, -0.24, 0.85, 2.62, 0.05, 0.92, 0.13]],
	[T.impact + T.drop, [0.107, -0.37, -0.68, -0.16, 0.99, 2.97, -0.04, 1, 0.06]],
	[0.62, [0.155, -0.332, -0.655, -0.09, 1.1, 2.86, 0.04, 0.72, 0.12]],
	[0.82, [0.193, -0.387, -0.65, -0.1, 1.17, 2.91, 0.12, 0.55, 0.19]],
]
const seat = new THREE.Vector3(0, 0.087, -0.009)
const elbow = new THREE.Vector3(0.54, -0.6, -0.38)
const axis = new THREE.Vector3(0, 0, 1)
const ballScale = 0.275

export function createJarHand(root, own, ballGeometry, ballMaterial) {
	const rig = new THREE.Group()
	// Keep the forearm in front of nearby walls without changing its apparent size.
	rig.scale.set(-0.44, 0.44, 0.44)
	root.add(rig)
	const palm = new THREE.Group(),
		arm = new THREE.Group()
	// Keep the airborne offset above the recorded drawing, including the ball.
	// Applying it to the saved palm or orb coordinates would double it on replay.
	const sway = new THREE.Group()
	rig.add(sway)
	sway.add(arm, palm)
	const green = own(makeStyleMaterial('courtShade'))
	const butter = own(makeStyleMaterial('yours'))
	const ink = own(makeStyleMaterial('ink', { flat: true }))
	function part(parent, geometry, material, x = 0, y = 0, z = 0) {
		const mesh = new THREE.Mesh(own(geometry), material)
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}

	// The belly colour runs up into a single pale shield on the underside of the hand.
	const oval = (x, y, z) => new THREE.IcosahedronGeometry(1, 1).scale(x, y, z)
	part(palm, oval(0.103, 0.04, 0.096), green)
	part(palm, oval(0.084, 0.023, 0.075), butter, 0, 0.021, -0.003)
	const forearm = part(
		arm,
		new THREE.CylinderGeometry(0.084, 0.047, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5),
		green,
	)
	// The fingers curl as continuous arcs. Each has a broad root, a thin neck and
	// a flat sucking disc that rides the tangent at the end of the arc.
	const widths = [1.12, 1, 0.83, 0.71, 0.62, 0.88]
	const ring = Array.from(
		{ length: 8 },
		(_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)),
	)
	const triangles = []
	for (let i = 1; i < ring.length - 1; i++) triangles.push(0, i, i + 1)
	for (let i = 0; i < widths.length - 1; i++) {
		for (let j = 0; j < ring.length; j++) {
			const a = i * ring.length + j,
				b = i * ring.length + ((j + 1) % ring.length)
			triangles.push(a, a + ring.length, b, b, a + ring.length, b + ring.length)
		}
	}
	function skin(parent, material, count, indices) {
		const geometry = new THREE.BufferGeometry()
		const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
			THREE.DynamicDrawUsage,
		)
		geometry.setAttribute('position', positions)
		geometry.setIndex(indices)
		part(parent, geometry, material).frustumCulled = false
		return {
			positions,
			update() {
				positions.needsUpdate = true
				geometry.computeVertexNormals()
			},
		}
	}
	function digit(x, y, z, length, radius) {
		const base = new THREE.Group()
		base.position.set(x, y, z)
		palm.add(base)
		const stalk = skin(base, green, widths.length * ring.length, triangles)
		const disc = part(base, oval(radius * 1.46, radius * 0.68, radius * 1.34), green)
		part(disc, oval(radius * 1.12, radius * 0.38, radius), butter, 0, radius * 0.45, 0)
		const web = new THREE.Vector3()
		function bend(angle) {
			const arc = length / angle
			for (let i = 0; i < widths.length; i++) {
				const theta = (angle * i) / (widths.length - 1)
				const c = Math.cos(theta),
					s = Math.sin(theta)
				const cy = arc * (1 - c),
					cz = -arc * s
				const r = radius * widths[i]
				for (let j = 0; j < ring.length; j++) {
					const h = ring[j].y * r * 0.79
					stalk.positions.setXYZ(i * ring.length + j, ring[j].x * r, cy + h * c, cz + h * s)
				}
				if (i === 3) web.set(0, cy, cz).applyQuaternion(base.quaternion).add(base.position)
				if (i === widths.length - 1) disc.position.set(0, cy, cz)
			}
			disc.rotation.x = angle
			stalk.update()
		}
		return { base, bend, web }
	}
	const fingers = [
		digit(-0.06, 0, -0.036, 0.119, 0.024),
		digit(0, 0, -0.054, 0.155, 0.026),
		digit(0.06, 0, -0.04, 0.132, 0.025),
	]
	const thumb = digit(0.064, 0.01, 0.034, 0.128, 0.028)

	// Scallop the membrane between each pair. The outer corners follow the fingers
	// even when a catch interrupts the reach, or the whole hand turns over to brace.
	const membrane = own(makeStyleMaterial('courtShade', { side: THREE.DoubleSide }))
	const webs = [0, 1].map(() => skin(palm, membrane, 5, [0, 1, 2, 0, 2, 4, 4, 2, 3]))
	const notch = new THREE.Vector3()
	function spread(i) {
		const a = fingers[i],
			b = fingers[i + 1]
		notch.lerpVectors(a.web, b.web, 0.5).multiplyScalar(0.76)
		const sheet = webs[i]
		const points = [a.base.position, a.web, notch, b.web, b.base.position]
		for (let j = 0; j < points.length; j++)
			sheet.positions.setXYZ(j, points[j].x, points[j].y, points[j].z)
		sheet.update()
	}
	const ball = new THREE.Mesh(ballGeometry, ballMaterial)
	sway.add(ball)

	// Two brush cuts along the wrist's path. Only contact gets a crown of short rays.
	const brush = own(
		new THREE.ShapeGeometry(
			new THREE.Shape([
				new THREE.Vector2(0, 0),
				new THREE.Vector2(0.11, -0.5),
				new THREE.Vector2(1, 0),
				new THREE.Vector2(0.1, 0.5),
			]),
		),
	)
	const paper = own(makeStyleMaterial('cream', { flat: true }))
	function stroke(parent, x, y, turn, length, width) {
		const mark = new THREE.Mesh(brush, ink)
		mark.position.set(x, y, 0)
		mark.rotation.z = turn
		mark.scale.set(length, width, 1)
		const fill = new THREE.Mesh(brush, paper)
		fill.position.set(0.026, 0, 0.001)
		fill.scale.set(0.84, 0.55, 1)
		mark.add(fill)
		parent.add(mark)
	}
	const rush = new THREE.Group(),
		impact = new THREE.Group()
	sway.add(rush, impact)
	stroke(rush, 0.108, 0.06, -0.76, 0.26, 0.015)
	stroke(rush, -0.07, -0.084, -0.91, 0.18, 0.011)
	for (const angle of [0.16, 1.05, 2.48, 3.48, 4.77]) {
		stroke(
			impact,
			0.08 * Math.cos(angle),
			0.08 * Math.sin(angle),
			angle,
			angle === 2.48 ? 0.103 : 0.067,
			0.024,
		)
	}

	let age, action, keys, from
	let sourceScale = ballScale // Practice starts with a ball already in the palm.
	let contact = 0.055
	let lift = 0,
		beat = 0
	// The last two channels are extra curl on the long fingers. Ordinary actions
	// ease them out from the current drawing, just like the wrist.
	const pose = [...ready, 0, 0]
	const source = new THREE.Vector3(),
		meeting = new THREE.Vector3(),
		direction = new THREE.Vector3()
	function poseFingers(p = pose, relax = 0) {
		const fan = p[7],
			oppose = p[8]
		for (let i = 0; i < fingers.length; i++) {
			const side = i - 1
			const curl = p[6] + (i === 0 ? 0 : p[8 + i]) - relax
			const splay = 0.12 + fan * 0.54 - curl * 0.24
			fingers[i].base.rotation.set(curl * 0.83, -side * splay, side * curl * 0.12, 'ZXY')
			fingers[i].bend(0.28 + curl * 2.69 + (2 - i) * 0.052)
		}
		thumb.base.rotation.set(0.24 + oppose * 1.16, -1.08 - oppose * 0.86, 0, 'YXZ')
		thumb.bend(0.37 + oppose * 2.13)
		spread(0)
		spread(1)
	}
	// The middle pad hooks first. Keep the crook for a beat, then let the web open slowly.
	function pull(t) {
		return THREE.MathUtils.smoothstep(t, 0.06, 0.32) - THREE.MathUtils.smoothstep(t, 0.43, 0.86)
	}
	function beckon(dt, down) {
		// Releasing freezes the beat and reverses the lift from wherever it got to.
		lift = THREE.MathUtils.clamp(lift + (down ? dt / 0.29 : -dt / 0.24), 0, 1)
		if (lift === 0) beat = 0
		else if (down && lift === 1) beat = (beat + dt) % 1.04
		const k = THREE.MathUtils.smoothstep(lift, 0, 1)
		const hook = THREE.MathUtils.smoothstep(lift, 0.35, 1)
		const tug = pull(beat - 0.09) * hook
		for (let i = 0; i < ready.length; i++) pose[i] = THREE.MathUtils.lerp(ready[i], dare[i], k)
		pose[2] += 0.035 * tug
		pose[3] += 0.11 * tug
		pose[9] = -0.51 * k + 0.85 * pull(beat) * hook
		pose[10] = -0.47 * k + 0.77 * pull(beat - 0.055) * hook
		poseFingers()
	}
	function reset() {
		sway.position.y = 0
		relaxing = false
		keys = null
		action = null
		lift = beat = 0
		pose.fill(0)
		age = 0
		for (let i = 0; i < ready.length; i++) pose[i] = ready[i]
		poseFingers()
		ball.visible = rush.visible = impact.visible = false
	}
	function start(fact) {
		// An interruption starts at the last drawing, never at the rest pose.
		from = pose.slice()
		lift = beat = 0
		age = 0
		action = fact.kind
		if (action !== 'catch') {
			keys = action === 'knock' ? brace : action === 'throw' ? hurl : miss
			return
		}
		// Transfer the one visible orb from its last screen position into the palm.
		source.copy(fact).sub(rig.position).applyQuaternion(rig.quaternion.clone().invert())
		// Undo the rig's reflection so the incoming ball stays on its actual side of the sight.
		source.x = -source.x
		const project = 0.74 / Math.max(0.1, -source.z)
		source.multiplyScalar(project)
		sourceScale = (project * T.ballRadius) / T.heldRadius
		// An early grab is already reaching. Finish that squeeze without opening twice.
		contact = fact.closing ? 0.03 : 0.055
		const meet = [
			source.x * 0.7 + 0.084,
			source.y * 0.7 - 0.094,
			-0.76,
			0.48,
			0.6,
			1.02,
			...(fact.closing ? from.slice(6, 9) : [-0.05, 1, 0]),
		]
		meeting.copy(seat).applyEuler(new THREE.Euler(meet[3], meet[4], meet[5], 'YXZ'))
		meeting.add(direction.fromArray(meet))
		const clamp = [...meet.slice(0, 6), 0.66, 0.02, 0.77]
		keys = [
			[contact, meet],
			[0.083, clamp],
			[0.116, clamp],
			[0.205, [0.236, -0.27, -0.505, 0.89, 0.54, 1.1, 0.62, 0.04, 0.7]],
			[0.33, [0.332, -0.287, -0.594, 0.55, 0.36, 0.72, 0.54, 0.1, 0.62]],
			[0.41, cradle],
		]
	}
	// World velocity is the jump clock. The wrist gives as the feet push off,
	// drifts weightless at the crest and takes the landing a beat after the feet.
	function jumpSway(p, held, slice) {
		sway.position.y = 0
		if (!slice || slice.knock) return 0
		const { smoothstep } = THREE.MathUtils
		const {
			grounded,
			jumping,
			landAge: land,
			velocity: { vy },
		} = slice
		// Leave authored gestures alone. Both the live hand and a scrubbed drawing
		// carry the same wrist and finger channels, including a half-released beckon.
		const rest = held ? cradle : ready
		const busy = Math.hypot(p[0] - rest[0], p[1] - rest[1], p[2] - rest[2], (p[6] - rest[6]) * 0.15)
		const free = 1 - smoothstep(busy, 0.006, 0.076)
		if (!free) return 0
		const air = jumping && !grounded
		const crest = air ? 1 - smoothstep(Math.abs(vy), 0.35, 4.7) : 0
		const lag = air ? smoothstep(vy, 2, 6.7) * (1 - smoothstep(vy, 6.7, T.jump)) : 0
		const dip = grounded ? smoothstep(land, 0, 0.052) - smoothstep(land, 0.052, 0.23) : 0
		sway.position.y = free * (held ? 0.4 : 1) * (0.017 * crest - 0.021 * lag - 0.018 * dip)
		return held ? 0 : free * crest * 0.08
	}
	let relaxing = false
	function draw(eye, facing, dt, bob, held, beckoning, slice) {
		rig.position.copy(eye)
		rig.quaternion.copy(facing)
		age += dt
		if (keys) {
			scrubbed = false
			let last = from,
				time = 0
			for (const [end, target] of keys) {
				const t = Math.min(1, (age - time) / (end - time))
				const k = t * t * (3 - 2 * t)
				for (let i = 0; i < pose.length; i++)
					pose[i] = THREE.MathUtils.lerp(last[i] ?? 0, target[i] ?? 0, k)
				if (t < 1) break
				last = target
				time = end
			}
			poseFingers()
			if (age >= keys.at(-1)[0]) keys = null
		} else if (!held && action !== 'knock' && (beckoning || lift > 0)) {
			scrubbed = false
			beckon(dt, beckoning)
		} else if (scrubbed) {
			scrubbed = false
			poseFingers()
		}
		const relax = jumpSway(pose, held, slice)
		if (relax || relaxing) poseFingers(pose, relax)
		relaxing = relax > 0
		const [x, y, z, pitch, yaw, roll] = pose
		palm.position.set(x, y + bob * 0.38, z)
		palm.rotation.set(pitch, yaw, roll, 'YXZ')
		arm.position.set(0, -0.006, 0.054).applyQuaternion(palm.quaternion).add(palm.position)
		direction.copy(elbow).sub(arm.position)
		forearm.scale.z = direction.length()
		arm.quaternion.setFromUnitVectors(axis, direction.normalize())
		ball.visible = held
		if (held) {
			const remaining = Math.max(0, 1 - age / contact)
			if (remaining > 0) {
				ball.position.lerpVectors(meeting, source, remaining)
				ball.position.y += bob * 0.38 * (1 - remaining)
			} else ball.position.copy(seat).applyQuaternion(palm.quaternion).add(palm.position)
			ball.scale.setScalar(ballScale + (sourceScale - ballScale) * remaining)
		}
		const strokeTime = age / (action === 'catch' ? contact : 0.095)
		rush.visible = !!action && action !== 'knock' && strokeTime < 1
		if (rush.visible) {
			rush.position.copy(palm.position)
			rush.scale.setScalar(Math.sin(Math.PI * strokeTime))
		}
		const hit = (age - contact) / 0.061
		impact.visible = held && action === 'catch' && hit >= 0 && hit < 1
		if (impact.visible) {
			impact.position.copy(ball.position)
			impact.scale.setScalar(0.8 + hit * 0.52)
		}
	}

	// Compact 18-channel drawing state so any moment in time reconstructs the exact finger curl,
	// palm-to-orb transfer and ink contact rays without mutating live hand momentum.
	let lastBob = 0
	let scrubbed = false
	function capture(bob = lastBob) {
		lastBob = bob
		const out = new Float32Array(18)
		for (let i = 0; i < 11; i++) out[i] = pose[i] ?? 0
		out[11] = ball.visible ? ball.scale.x : 0
		out[12] = ball.position.x
		out[13] = ball.position.y
		out[14] = ball.position.z
		out[15] = rush.visible ? rush.scale.x : 0
		out[16] = impact.visible ? impact.scale.x : 0
		out[17] = bob
		return out
	}

	const rollAxis = new THREE.Vector3(0, 0, 1)
	const scrubPose = new Float32Array(11)
	function applyPose(eye, facing, channels, roll = 0, slice) {
		scrubbed = true
		rig.position.copy(eye)
		rig.quaternion.copy(facing)
		if (roll) rig.rotateOnAxis(rollAxis, roll)
		for (let i = 0; i < 11; i++) scrubPose[i] = channels[i]
		poseFingers(scrubPose, jumpSway(scrubPose, channels[11] > 1e-4, slice))
		const bob = channels[17]
		const [x, y, z, pitch, yaw, r] = scrubPose
		palm.position.set(x, y + bob * 0.38, z)
		palm.rotation.set(pitch, yaw, r, 'YXZ')
		arm.position.set(0, -0.006, 0.054).applyQuaternion(palm.quaternion).add(palm.position)
		direction.copy(elbow).sub(arm.position)
		forearm.scale.z = direction.length()
		arm.quaternion.setFromUnitVectors(axis, direction.normalize())
		ball.visible = channels[11] > 1e-4
		if (ball.visible) {
			ball.scale.setScalar(channels[11])
			ball.position.set(channels[12], channels[13], channels[14])
		}
		rush.visible = channels[15] > 1e-4
		if (rush.visible) {
			rush.position.copy(palm.position)
			rush.scale.setScalar(channels[15])
		}
		impact.visible = channels[16] > 1e-4
		if (impact.visible) {
			impact.position.copy(ball.position)
			impact.scale.setScalar(channels[16])
		}
	}

	function snapshot() {
		return {
			age,
			action,
			keys: keys ? keys.map(([end, target]) => [end, target.slice()]) : null,
			from: from ? from.slice() : null,
			sourceScale,
			contact,
			lift,
			beat,
			pose: pose.slice(),
			source: source.toArray(),
			meeting: meeting.toArray(),
		}
	}

	function restore(snap) {
		age = snap.age
		action = snap.action
		keys = snap.keys ? snap.keys.map(([end, target]) => [end, target.slice()]) : null
		from = snap.from ? snap.from.slice() : null
		sourceScale = snap.sourceScale
		contact = snap.contact
		lift = snap.lift
		beat = snap.beat
		for (let i = 0; i < pose.length; i++) pose[i] = snap.pose[i] ?? 0
		source.fromArray(snap.source)
		meeting.fromArray(snap.meeting)
		poseFingers()
	}

	const animating = () => !!keys || lift > 0
	return { rig, start, draw, reset, capture, applyPose, snapshot, restore, animating }
}
