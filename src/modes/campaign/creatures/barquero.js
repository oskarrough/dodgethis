import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { straw, cord, grain, wool, salt } from './barquero-cloth.js'
import { barqueroHat, LOOSE } from './barquero-hat.js'
import { barqueroPlea } from './barquero-plea.js'
import { clamp, wrap } from './motion.js'

const { smoothstep: ease, damp, lerp } = THREE.MathUtils
const pulse = (t, start, peak, end) => ease(t, start, peak) - ease(t, peak, end)

// The three shapes of Studio's ferryman, at half scale: eight-sided violet coat,
// broad sand hat and square driftwood pole. He stands on the +Z rail, facing in.
export function createBarquero() {
	const root = new THREE.Group()
	root.name = 'barquero'
	root.rotation.order = 'YXZ'
	const materials = {}
	function part(geometry, role, parent = root, print) {
		const key = print ? `${role}:${print.name}` : role
		const material = (materials[key] ??= makeStyleMaterial(role, {
			print,
			flat: role === 'cream' || role === 'hole',
		}))
		const mesh = new THREE.Mesh(geometry, material)
		parent.add(mesh)
		return mesh
	}
	function turned(profile, role, parent, print, shape) {
		const points = profile.map(([r, y]) => new THREE.Vector2(r, y))
		const lathe = new THREE.LatheGeometry(points, 8)
		if (print === straw) {
			const courses = [0, 13, 14, 21, 24, 25, 30]
			const uv = lathe.attributes.uv
			for (let i = 0; i < uv.count; i++) uv.setY(i, courses[i % points.length])
		}
		if (shape) {
			const positions = lathe.attributes.position
			const point = new THREE.Vector3()
			for (let i = 0; i < positions.count; i++) {
				point.fromBufferAttribute(positions, i)
				shape(point, Math.floor(i / points.length) % 8)
				positions.setXYZ(i, point.x, point.y, point.z)
			}
		}
		const geometry = lathe.toNonIndexed()
		geometry.computeVertexNormals()
		return part(geometry, role, parent, print)
	}
	// The skirt hangs in heavy folds, with a shorter fall over his leading foot.
	const fall = [0, 0.008, 0.015, 0.004, 0.032, 0.01, 0.005, 0.012]
	function skirt(p, panel) {
		if (p.y < 0.15) p.y += fall[panel]
		if (panel === 4) p.x -= 0.085 * (0.7 - p.y)
	}
	const coat = turned(
		[
			[0.32, 0.05],
			[0.29, 0.18],
			[0.18, 0.55],
			[0.17, 0.71],
			[0, 0.71],
		],
		'enamelViolet',
		root,
		wool,
		skirt,
	)
	coat.scale.z = 0.7
	turned(
		[
			[0.29, 0],
			[0.345, 0.026],
			[0.326, 0.105],
			[0.295, 0.11],
		],
		'enamelDusk',
		coat,
		salt,
		skirt,
	)
	// The folded collar comes to a point a little to one side of his chin.
	turned(
		[
			[0.15, 0.63],
			[0.235, 0.635],
			[0.21, 0.7],
			[0.22, 0.76],
			[0.14, 0.76],
		],
		'enamelDusk',
		coat,
		wool,
		(p, panel) => {
			if (p.z < 0) p.z *= 1.28
			if (panel === 4) {
				p.x -= 0.045
				p.y -= p.y < 0.69 ? 0.13 : 0.04
			}
		},
	)
	const face = part(new THREE.CylinderGeometry(0.17, 0.135, 0.22, 8), 'hole')
	face.rotation.order = 'YXZ'
	const eyes = [-1, 1].map((side) => {
		const eye = part(new THREE.BoxGeometry(0.034, 0.062, 0.035), 'cream', face)
		eye.position.set(side * 0.066, 0.005, -0.132)
		return eye
	})
	const hat = turned(
		[
			[0, 0],
			[0.315, 0],
			[0.325, 0.027],
			[0.17, 0.077],
			[0.15, 0.143],
			[0.125, 0.154],
			[0, 0.154],
		],
		'sand',
		face,
		straw,
	)
	hat.position.y = 0.1
	hat.rotation.order = 'XZY'
	// He mends the edge he takes hold of with the same cord he winds round the crown.
	turned(
		[
			[0.168, 0.077],
			[0.176, 0.081],
			[0.17, 0.101],
			[0.159, 0.105],
		],
		'driftwood',
		hat,
		cord,
	)
	// Across one flat of the octagon, from the underside back through the straw.
	function stitch(x, depth, lean) {
		const thread = new THREE.CatmullRomCurve3([
			new THREE.Vector3(x, 0.01, depth),
			new THREE.Vector3(x, -0.003, depth),
			new THREE.Vector3(x, -0.003, 0.292),
			new THREE.Vector3(x + lean, 0.027, 0.302),
			new THREE.Vector3(x + lean, 0.032 + (0.3 - depth) * 0.35, depth),
			new THREE.Vector3(x + lean, 0.02, depth),
		])
		return new THREE.TubeGeometry(thread, 12, 0.007, 5)
	}
	const seam = mergeGeometries([
		stitch(-0.027, 0.259, 0.009),
		stitch(0.005, 0.24, 0.014),
		stitch(0.039, 0.254, 0.006),
	])
	part(seam, 'driftwood', hat).rotation.y = Math.PI + Math.PI / 8
	const wits = barqueroHat()
	const plea = barqueroPlea()
	// His palm has taken the corners off the timber and worn through the stain.
	function timber(p, edge) {
		if (p.y < 0.25 || p.y > 0.95) {
			if (edge % 2) {
				p.x *= Math.SQRT2
				p.z *= Math.SQRT2
			}
		} else {
			p.y += p.x * 1.8 + (edge % 2) * (p.y < 0.55 ? 0.048 : -0.024)
		}
	}
	const pole = turned(
		[
			[0, 0],
			[0.03, 0],
			[0.03, 0.22],
			[0.032, 0.36],
		],
		'driftwood',
		root,
		grain,
		timber,
	)
	turned(
		[
			[0.032, 0.36],
			[0.029, 0.55],
			[0.032, 0.77],
		],
		'sand',
		pole,
		grain,
		timber,
	)
	turned(
		[
			[0.032, 0.77],
			[0.03, 1],
			[0.03, 1.9],
			[0, 1.9],
		],
		'driftwood',
		pole,
		grain,
		timber,
	)
	const up = new THREE.Vector3(0, 1, 0)
	const reach = new THREE.Vector3()
	const grip = new THREE.Vector3()
	const foot = new THREE.Vector3()
	const along = new THREE.Vector3()
	const at = new THREE.Vector3()
	function arm(side) {
		const sleeve = part(new THREE.CylinderGeometry(0.09, 0.068, 1, 8), 'enamelViolet')
		const hand = part(new THREE.DodecahedronGeometry(0.083), 'sand')
		const shoulder = new THREE.Vector3(side * 0.128, 0, -0.025)
		const place = (x, y, z) => {
			shoulder.y = 0.665 * coat.scale.y
			hand.position.set(x, y, z)
			reach.subVectors(hand.position, shoulder)
			sleeve.position.lerpVectors(shoulder, hand.position, 0.46)
			sleeve.scale.y = reach.length() * 0.9
			sleeve.quaternion.setFromUnitVectors(up, reach.normalize())
			return hand.position
		}
		place.hand = hand
		return place
	}
	const hold = arm(1)
	const wave = arm(-1)
	let time = 0
	let waiting = 0
	let rowing = 0
	let hailing = Infinity
	// While he ferries his empty hat, both it and the pole leave their places. Disturb him and they are back at once.
	let props = null
	let apart = 0
	const lid = new THREE.Vector3()
	const turnedOver = new THREE.Quaternion()
	const tumble = new THREE.Euler(0, 0, 0, 'ZXY')
	const unturn = new THREE.Quaternion()
	// Then his hat with him in it. Whatever cuts him short, it finds its own way back to his head.
	const worn = { off: 0, side: 0, loft: 0, flip: 0, raise: 0, pitch: 0, roll: 0, punt: 0 }
	const craft = { ...worn, spin: 0, foot: [0, 0, 0], grip: [0, 0, 0] }
	const ahull = new THREE.Vector3(1, 0, 0)
	function float(dt, next) {
		if (!next) {
			for (const key in worn) craft[key] = damp(craft[key], 0, 13, dt)
			craft.spin = 0
			return 0
		}
		const spun = next.spin - craft.spin
		Object.assign(craft, next)
		return spun
	}
	// From his head, round the side of him and in under his feet.
	function boardHat() {
		const { off, side, loft, flip, raise } = craft
		if (off < 0.001) return
		unturn.copy(face.quaternion).invert()
		lid
			.set(0, 0.155 - raise, 0)
			.sub(face.position)
			.applyQuaternion(unturn)
		hat.position.lerp(lid, off)
		lid.set(-side - 0.4 * Math.sin(Math.PI * off), loft, 0).applyQuaternion(unturn)
		hat.position.add(lid)
		turnedOver.setFromAxisAngle(ahull, flip).premultiply(unturn)
		hat.quaternion.slerp(turnedOver, off)
	}
	function carryHat({ k, at: [x, y, z], roll, tip, spin }) {
		const off = k * apart
		if (!off) return
		unturn.copy(face.quaternion).invert()
		lid.set(x, y, z).sub(face.position).applyQuaternion(unturn)
		hat.position.lerp(lid, off)
		turnedOver.setFromEuler(tumble.set(tip, spin, roll)).premultiply(unturn)
		hat.quaternion.slerp(turnedOver, ease(off, 0, 0.12))
	}
	// `you` is where you stand from the middle of him, and `eyed` whether you have him and your ball in mind.
	// While he waits on the quay, `ashore` holds whether you are `near` and where the boat, the lamps and
	// the goal lie from him, and `watched` whether you have your eye on him.
	function update(dt, fill, afloat, sailing, you = null, eyed = false, ashore = null) {
		wits.step(dt, sailing, eyed)
		let {
			busy,
			lift: air,
			pitch,
			roll,
			look,
			wide,
			smug,
			chin,
			dip: knees,
			hand,
			you: turn,
		} = wits.pose
		// With your ball in his hand, the hat can come down by itself.
		if (plea.holding) busy = hand = turn = 0
		if (busy > 0) plea.startle()
		if (ashore) plea.step(dt * (1 - busy), ashore.near, ashore.watched)
		const say = plea.pose
		const saying = ashore ? say.busy * (1 - busy) : 0
		const to = ashore && (busy > 0.5 ? you : say.toward === 'you' ? you : ashore[say.toward])
		const facing = to ? Math.atan2(-to.x, -to.z) : 0
		root.rotation.y += float(dt, ashore && say.craft)
		root.rotation.y += wrap(facing + craft.spin - root.rotation.y) * (1 - Math.exp(-11 * dt))
		root.rotation.x = craft.pitch
		root.rotation.z = craft.roll
		if (ashore && say.hat) {
			props = say
			apart = 1
		} else apart = Math.max(0, apart - dt / 0.24)
		const idle = (1 - busy) * (1 - saying)
		time += dt * idle
		waiting = afloat ? waiting + dt * idle : 0
		rowing = damp(rowing, sailing ? 1 : 0, 7, dt)
		hailing += dt
		// Two knocks, then an ear to the pole as if he expected an answer.
		const beat = time % 4.2
		const parched = 1 - ease(fill, 0, 0.33)
		const shown = ashore ? 1 : 0
		const dry = parched * idle
		const knock = dry * (pulse(beat, 0, 0.38, 0.48) + 0.65 * pulse(beat, 0.54, 0.76, 0.85))
		const listen = dry * pulse(beat, 0.87, 1.42, 3.2)
		const stroke = Math.sin(time * 3.7) * rowing
		const lift = ease(fill, 0, 0.82)
		// Once the ferry floats, beckon twice. Wait long enough and he peers
		// out from under the brim with just one eye.
		const t = waiting % 6.4
		// A hail lifts the same welcoming hand mid-stroke, once, as he whistles.
		const hail = pulse(hailing, 0, 0.3, 1.5)
		const welcome = Math.max(idle * (1 - rowing) * (ease(t, 0, 0.4) - ease(t, 1.8, 2.38)), hail)
		const beckon =
			welcome * (pulse(t, 0.4, 0.66, 0.99) + pulse(t, 1, 1.27, 1.71)) +
			hail * pulse(hailing, 0.35, 0.6, 0.95)
		const peek = idle * (1 - rowing) * pulse(t, 4.25, 4.56, 5.55)
		coat.scale.y =
			0.86 +
			0.14 * lift +
			0.04 * knock -
			0.055 * listen +
			0.013 * Math.sin(time * 2.6) -
			knees -
			say.sag * saying
		const lean = say.lean * saying
		coat.rotation.z = -lean
		face.position.set(0.076 * listen + 0.7 * lean, 0.74 * coat.scale.y + 0.075, -0.025)
		// Aboard he looks along the boat; on the quay his whole body has turned already.
		const ahead = (1 - shown) * (-0.88 - 0.45 * parched) + 0.56 * welcome + 0.22 * stroke
		const toYou = you
			? clamp(wrap(Math.atan2(-you.x, -you.z) - root.rotation.y - ahead), -2.2, 2.2)
			: 0
		face.rotation.set(
			-0.19 + 0.39 * lift + 0.32 * listen - 0.14 * beckon + chin + (say.chin + 0.12) * saying,
			ahead + turn * toYou + say.turn * saying,
			-0.43 * listen + 0.28 * peek,
		)
		hat.position.set(0, 0.1 + air, 0)
		hat.rotation.set(0.16 * knock - 0.28 * peek + pitch, 0, roll + say.tilt * saying)
		if (apart) carryHat(props.hat)
		boardHat()
		for (const eye of eyes) {
			eye.position.y = 0.005 + 0.062 * look
			eye.scale.y = 1 + 0.25 * Math.max(wide, say.wide * saying) - 0.72 * smug
		}
		eyes[0].scale.y *= 1 - 0.9 * peek * pulse(t, 4.4, 4.55, 4.91)
		// The free hand goes to the edge of the brim, on its own side.
		const said = say.arm * saying
		const reached = (from, brim, i) => from + (brim - from) * hand + (say.hand[i] - from) * said
		wave(
			reached(-0.23 + 0.15 * welcome, -0.33, 0),
			reached(0.42 + 0.12 * lift + 0.21 * welcome + 0.2 * beckon, face.position.y + 0.125, 1),
			reached(-0.12 - 0.26 * welcome + 0.13 * beckon, -0.1, 2),
		)

		// Lift the foot clear of the gunwale before reaching over it. The wood
		// slides through his fist until the end finds water on the far side.
		const over = ease(fill, 0.35, 0.65)
		const dip = ease(fill, 0.66, 1)
		const raise = ease(fill, 0, 0.34)
		const recovery = rowing * ease(Math.cos(time * 3.7), -0.3, 0.6)
		pole.position.set(
			0.32 + 0.17 * over + 0.48 * stroke,
			0.21 * knock + 0.39 * raise - 0.87 * dip + 0.59 * recovery,
			0.025 + 0.72 * over,
		)
		grip.set(
			0.435 + 0.07 * over + 0.08 * stroke,
			0.56 + 0.21 * knock + 0.3 * raise - 0.16 * dip,
			0.025 + 0.255 * over - 0.1 * dip,
		)
		pole.position.lerp(foot.fromArray(craft.foot), craft.punt)
		grip.lerp(foot.fromArray(craft.grip), craft.punt)
		reach.subVectors(grip, pole.position)
		const level = apart && props.pole.k * apart
		if (level) {
			// Laid over by the top. It slides through his fist until it balances, and comes out from beside
			// him before the foot swings past his coat.
			const { hand, along, angle } = props.pole
			const slid = lerp(reach.length(), along, level)
			const slant = lerp(Math.atan2(reach.x, reach.y), angle, level)
			grip.set(
				lerp(grip.x, hand[0], level),
				lerp(grip.y, hand[1], level) + 0.08 * Math.sin(Math.PI * level),
				lerp(grip.z, hand[2], ease(level, 0, 0.55)),
			)
			reach.set(Math.sin(slant), Math.cos(slant), 0)
			pole.position.copy(grip).addScaledVector(reach, -slid)
		}
		pole.quaternion.setFromUnitVectors(up, reach.normalize())
		hold(grip.x, grip.y - 0.05 * level, grip.z)
	}
	function settle() {
		apart = 0
		Object.assign(craft, worn, { spin: 0 })
		root.rotation.set(0, 0, 0)
	}
	update(0, 0, false, false)
	return {
		root,
		update,
		// Both feet in his hat.
		get boating() {
			return craft.off > 0.7
		},
		// With his hat off there are two things to hit: it, wherever you see it, and his bare head.
		touch(ball, dt, at, ...rest) {
			if (Math.max(craft.off, apart && props.hat.k * apart) > 0.3) {
				lid.copy(hat.position).applyQuaternion(face.quaternion).add(face.position)
				lid.applyQuaternion(root.quaternion).add(at)
				if (wits.touch(ball, dt, lid, ...rest, LOOSE)) return true
			}
			return wits.touch(ball, dt, at, ...rest)
		},
		caught: plea.caught,
		letGo: plea.letGo,
		get holding() {
			return plea.holding
		},
		// Where a ball sits in his free hand.
		palm(out) {
			out.copy(wave.hand.position)
			out.y += 0.13
			out.z -= 0.13
			return out.applyQuaternion(root.quaternion).add(root.position)
		},
		// Did the ball's last stride meet his coat, or the pole? His head is the hat's business.
		struck(ball, dt, low, high, radius) {
			foot.copy(pole.position).applyQuaternion(root.quaternion).add(root.position)
			along.copy(up).applyQuaternion(pole.quaternion).applyQuaternion(root.quaternion)
			for (let i = 8; i >= 0; i--) {
				const back = (i / 8) * dt
				at.set(ball.x - ball.vx * back, ball.y - ball.vy * back, ball.z - ball.vz * back)
				const h = at.y - root.position.y
				if (h > low && h < high)
					if (Math.hypot(at.x - root.position.x, at.z - root.position.z) < 0.31 + radius)
						return true
				at.sub(foot)
				const up = clamp(at.dot(along), 0, 1.9)
				if (at.addScaledVector(along, -up).length() < 0.09 + radius) return true
			}
			return false
		},
		knock: wits.knock,
		calm() {
			wits.calm()
			plea.calm()
			settle()
		},
		// How far off his feet he is, and what he has just said.
		get hop() {
			return plea.pose.hop * (1 - wits.pose.busy) + craft.raise
		},
		cues: plea.cues,
		glad: plea.glad,
		refuse: plea.refuse,
		// As he was made, for Studio to play him again from the start.
		rewind() {
			time = waiting = rowing = 0
			hailing = Infinity
			wits.calm()
			plea.calm()
			settle()
		},
		hail() {
			hailing = 0
		},
		dispose() {
			root.traverse((part) => part.geometry?.dispose())
			for (const material of Object.values(materials)) material.dispose()
		},
	}
}
