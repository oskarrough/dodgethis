import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import T from './jars-tune.js'

const up = new THREE.Vector3(0, 1, 0)
const { smoothstep, lerp } = THREE.MathUtils
const oval = (w, h, d, x = 0, y = 0, z = 0) =>
	new THREE.IcosahedronGeometry(1, 1).scale(w, h, d).translate(x, y, z)

// A slim waist between broad shoulders and folded thighs. Cut the tapered
// cream sweeps into the flank itself, so they share the skin's light and ink.
function torso() {
	// Height, half-width, depth, centre Z, angle and half-width of the sweep.
	const sections = [
		[-0.26, 0, 0, 0.095, 0.74, 0],
		[-0.19, 0.16, 0.17, 0.104, 0.72, 0],
		[-0.1, 0.198, 0.228, 0.082, 0.78, 0.045],
		[0, 0.218, 0.239, 0.04, 0.86, 0.091],
		[0.128, 0.273, 0.235, -0.024, 1.01, 0.106],
		[0.225, 0.286, 0.208, -0.081, 1.22, 0.07],
		[0.324, 0.201, 0.16, -0.098, 1.36, 0],
		[0.39, 0, 0, -0.098, 1.36, 0],
	]
	const vertices = [],
		skin = [],
		bib = []
	for (const [y, w, d, z, angle, band] of sections) {
		const half = [0, 0.35, angle - band, angle + band, 1.63, 2.03, 2.4, 2.77, Math.PI]
		const ring = [
			...half,
			...half
				.slice(1, -1)
				.reverse()
				.map((v) => -v),
		]
		const start = vertices.length / 3
		for (const a of ring) vertices.push(w * Math.sin(a), y, z + d * Math.cos(a))
		if (!start) continue
		for (let i = 0; i < ring.length; i++) {
			const a = start + i,
				b = start + ((i + 1) % ring.length)
			const side = Math.min(i, ring.length - 1 - i)
			const faces = side === 2 || side >= 5 ? bib : skin
			faces.push(a - ring.length, b - ring.length, a, a, b - ring.length, b)
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
	geometry.setIndex([...skin, ...bib])
	geometry.addGroup(0, skin.length, 0)
	geometry.addGroup(skin.length, bib.length, 1)
	geometry.computeVertexNormals()
	return geometry
}

// Feet at the origin, looking down -Z. Pose only from the current slice so
// dragging backwards through a landing gives the same spring as playing it.
export function createReplayFrog() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	function joint(at) {
		const node = new THREE.Group()
		at.add(node)
		return node
	}
	const root = new THREE.Group()
	root.name = 'replay-frog'
	root.visible = false
	const green = own(makeStyleMaterial('courtShade', { side: THREE.DoubleSide }))
	const butter = own(makeStyleMaterial('yours'))
	const ink = own(makeStyleMaterial('ink', { flat: true }))
	const cream = own(makeStyleMaterial('cream', { flat: true }))
	function paint(at, material, ...pieces) {
		const geometry = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces)
		if (pieces.length > 1) for (const piece of pieces) piece.dispose()
		const mesh = new THREE.Mesh(own(geometry), material)
		at.add(mesh)
		return mesh
	}

	const body = joint(root)
	paint(body, [green, butter], torso())
	const head = joint(body)
	head.position.set(0, 0.344, -0.122)
	const skull = [oval(0.45, 0.226, 0.345)]
	const marks = [oval(0.195, 0.014, 0.044, 0, -0.058, -0.303)]
	const eyes = []
	for (const s of [-1, 1]) {
		// The straight lids cut down towards the nose. No smile, even on a win.
		const socket = (g) => g.rotateY(-s * 0.46).translate(s * 0.291, 0.151, -0.108)
		skull.push(socket(oval(0.159, 0.164, 0.166)))
		eyes.push(socket(oval(0.122, 0.078, 0.057, 0, -0.003, -0.124)))
		marks.push(
			socket(oval(0.05, 0.055, 0.024, -s * 0.02, -0.01, -0.169)),
			socket(
				oval(0.155, 0.028, 0.054)
					.rotateZ(s * 0.2)
					.translate(0, 0.043, -0.147),
			),
			oval(0.017, 0.013, 0.019, s * 0.067, 0.031, -0.332),
		)
	}
	paint(head, green, ...skull)
	paint(head, butter, oval(0.39, 0.142, 0.3, 0, -0.118, -0.025))
	paint(head, cream, ...eyes)
	paint(head, ink, ...marks)

	// Three splayed fingers joined by a scalloped web. The opposing thumb gets
	// its own pivot; the broad pale pads fold in towards the ball, not through it.
	function fan(palm, foot) {
		const fingers = joint(palm)
		const web = new THREE.Shape()
		web.moveTo(-0.109, 0)
		for (const [x, y] of [
			[-0.158, 0.139],
			[-0.081, 0.108],
			[0, 0.185],
			[0.081, 0.108],
			[0.158, 0.139],
			[0.109, 0],
		])
			web.lineTo(x, y)
		const sheet = new THREE.ShapeGeometry(web)
		const skin = [sheet.toNonIndexed().rotateX(-Math.PI / 2)]
		sheet.dispose()
		const pads = []
		for (const s of [-1, 0, 1]) {
			const length = s ? 0.22 : 0.26
			const ray = (g) => g.rotateY(s * 0.42).translate(s * 0.083, 0, 0)
			skin.push(
				ray(oval(0.041, 0.034, length * 0.59, 0, 0, -length * 0.46)),
				ray(oval(0.061, 0.031, 0.058, 0, 0, -length)),
			)
			pads.push(ray(oval(0.045, 0.016, 0.042, 0, foot ? -0.023 : 0.023, -length)))
		}
		paint(fingers, green, ...skin)
		paint(fingers, butter, ...pads)
		return fingers
	}
	const axis = new THREE.Vector3()
	function limb(radius, depth) {
		const pivot = joint(root)
		paint(pivot, green, oval(radius, 0.63, depth))
		return (from, to) => {
			pivot.position.lerpVectors(from, to, 0.5)
			pivot.scale.y = axis.subVectors(to, from).length()
			pivot.quaternion.setFromUnitVectors(up, axis.normalize())
		}
	}
	const held = new THREE.Mesh(
		own(new THREE.IcosahedronGeometry(T.heldRadius, 2)),
		own(makeStyleMaterial('ammo')),
	)
	const sides = [-1, 1].map((s) => {
		const left = s < 0
		const foot = joint(root)
		foot.scale.set(0.84, 0.93, 1.16)
		paint(foot, green, oval(0.131, 0.054, 0.16, 0, 0, -0.084))
		fan(foot, true).position.z = -0.155
		const palm = joint(root)
		palm.scale.setScalar(left ? 1 : 0.56)
		paint(palm, green, oval(0.188, 0.071, 0.172))
		paint(palm, butter, oval(0.15, 0.039, 0.137, 0, 0.04, -0.009))
		const fingers = fan(palm, false)
		fingers.position.z = -0.137
		const thumb = joint(palm)
		thumb.position.set(s * 0.115, 0.022, 0.055)
		paint(
			thumb,
			green,
			oval(0.051, 0.044, 0.119, 0, 0, -0.092),
			oval(0.067, 0.036, 0.062, 0, 0, -0.199),
		)
		paint(thumb, butter, oval(0.049, 0.018, 0.046, 0, 0.026, -0.199))
		if (left) {
			held.position.set(0, T.heldRadius + 0.052, -0.028)
			palm.add(held)
		}
		return {
			s,
			foot,
			palm,
			fingers,
			thumb,
			thigh: limb(0.192, 0.198),
			shin: limb(0.09, 0.087),
			ankle: limb(0.073, 0.06),
			upper: limb(0.079, 0.078),
			forearm: limb(left ? 0.103 : 0.075, left ? 0.105 : 0.074),
		}
	})

	const hip = new THREE.Vector3(),
		knee = new THREE.Vector3(),
		heel = new THREE.Vector3(),
		shoulder = new THREE.Vector3(),
		elbow = new THREE.Vector3()
	function draw(frame, fallen = 0) {
		const {
			t,
			p: [x, y, z, yaw, pitch],
			velocity: { vx, vy, vz },
			kappaAction: action,
		} = frame
		const age = (kind) => (action?.kind === kind ? action.age : Infinity)
		const reach = 1 - smoothstep(Math.min(age('catch'), age('grab')), 0.02, 0.19)
		const release = 1 - smoothstep(age('throw'), 0.07, 0.32)
		const dash = 1 - smoothstep(age('dash'), 0.12, 0.25)
		const land = frame.landAge
		const squash = (smoothstep(land, 0, 0.048) - smoothstep(land, 0.048, 0.23)) * (1 - fallen)
		// The feet kick behind on the way up, fold under her at the crest and
		// spread on descent. A falling frog never plays the launch backwards.
		const air = frame.grounded ? 0 : 1 - fallen
		const launch = air * smoothstep(vy, 0.9, 6.4) * smoothstep(T.jump - vy, 0, 1.65)
		const tuck = air * (1 - smoothstep(Math.abs(vy), 0.7, 5.2))
		const speed = Math.hypot(vx, vz)
		const stride = Math.max(T.speed, speed)
		const run = frame.grounded ? (speed / stride) * (1 - fallen) * (1 - dash) * (1 - squash) : 0
		const dx = (vx * Math.cos(yaw) - vz * Math.sin(yaw)) / stride
		const dz = (vx * Math.sin(yaw) + vz * Math.cos(yaw)) / stride
		// Short two-footed bounds with one foot coming through just before its mate.
		const phase = t * 19
		const bound = Math.max(0, Math.sin(phase)) * run
		const height =
			0.502 +
			launch * 0.127 -
			tuck * 0.034 -
			squash * 0.104 -
			dash * 0.068 +
			bound * 0.097 -
			run * 0.038
		const fall = (fallen * Math.PI) / 2
		root.position.set(x, y + 0.357 * Math.sin(fall), z)
		root.rotation.set(fall, yaw, 0, 'YXZ')
		body.position.set(0, height, 0)
		body.scale.set(1 + squash * 0.1, 1 - squash * 0.16, 1 + squash * 0.1)
		body.rotation.set(
			-0.18 * run - 0.26 * dash - 0.18 * launch + 0.08 * tuck,
			-0.32 * release + 0.16 * reach,
			0.039 * run * Math.cos(phase),
		)
		head.rotation.x = pitch * 0.42 - body.rotation.x
		held.visible = frame.held != null
		for (const { s, foot, palm, fingers, thumb, thigh, shin, ankle, upper, forearm } of sides) {
			const swing = Math.cos(phase + s * 0.27) * run
			const lift = Math.max(0, Math.sin(phase + s * 0.27)) * run
			const kick = Math.max(launch, 0.52 * dash)
			// Hip to forward knee, back to a high heel, then forward to the web.
			// The Z opens into a long trailing leg, not a stretched vertical shin.
			hip.set(s * 0.128, height - 0.079, 0.195)
			knee.set(
				s * (0.448 - kick * 0.201 + squash * 0.052),
				height - 0.148 - kick * 0.086 + tuck * 0.068,
				-0.131 + kick * 0.398 - tuck * 0.066 - dz * swing * 0.075,
			)
			heel.set(
				s * (0.385 - 0.164 * kick + 0.06 * tuck) - dx * swing * 0.091,
				0.158 + 0.14 * tuck + 0.091 * lift - 0.043 * squash,
				0.302 + kick * 0.188 - dz * swing * 0.113,
			)
			foot.position.set(
				s * (0.373 - 0.144 * kick + 0.091 * tuck) - dx * swing * 0.139,
				0.051 + lift * 0.124 + tuck * 0.134 + 0.097 * kick,
				0.132 + kick * 0.48 - dz * swing * 0.186,
			)
			foot.rotation.set(-0.175 * kick, -s * (0.56 + kick * 1.93 + 0.24 * tuck), 0, 'YXZ')
			thigh(hip, knee)
			shin(knee, heel)
			ankle(heel, foot.position)
			shoulder.set(s * 0.212, height + 0.102, -0.155)
			elbow.set(s * 0.478, height - 0.042, -0.197)
			if (s < 0) {
				const extend = Math.max(reach, release)
				const grip = held.visible ? 1 : 0
				const curl = grip * (1 - 0.62 * reach)
				palm.position.set(
					-0.572 - 0.082 * grip + 0.346 * extend,
					height - 0.108 + 0.186 * grip + extend * (0.221 + pitch * 0.27),
					-0.364 - 0.36 * extend - 0.04 * grip,
				)
				palm.rotation.set(
					0.32 + grip * 0.23 - release * 0.54,
					-0.39 * extend,
					-0.49 - 0.34 * grip + 0.42 * release,
					'YXZ',
				)
				elbow.z -= 0.25 * extend
				elbow.y += 0.173 * extend
				fingers.rotation.x = 0.16 + 0.86 * curl - 0.21 * release
				thumb.rotation.set(0.28 + curl * 0.91, 1.31, 0, 'YXZ')
			} else {
				palm.position.set(
					0.415 + 0.19 * release,
					Math.max(0.135, height - 0.263 + 0.114 * launch),
					-0.414 + 0.137 * swing + 0.19 * release,
				)
				palm.rotation.set(-0.33, -0.51, 2.93, 'YXZ')
				thumb.rotation.y = -1.31
			}
			palm.position.y = lerp(palm.position.y, 0.46, fallen)
			upper(shoulder, elbow)
			forearm(elbow, palm.position)
		}
	}
	return {
		root,
		held,
		draw,
		dispose() {
			root.removeFromParent()
			for (const part of owned) part.dispose()
		},
	}
}
