import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../stylepass.js'
import { straw, cord, grain, wool, salt, gaze, weathered } from './barquero-cloth.js'
import * as shapes from './barquero-shapes.js'
import { barqueroHat, LOOSE } from './barquero-hat.js'
import { barqueroPlea } from './barquero-plea.js'
import { clamp, wrap } from './motion.js'

const { smoothstep: ease, damp, lerp } = THREE.MathUtils
const pulse = (t, start, peak, end) => ease(t, start, peak) - ease(t, peak, end)

// A violet felt coat, a broad straw hat and a driftwood pole, at half the size Studio's Altamesa shows him
// (barquero-shapes.js cuts them). He stands on the +Z rail, facing in.
export function createBarquero() {
	const root = new THREE.Group()
	root.name = 'barquero'
	root.rotation.order = 'YXZ'
	const materials = {}
	function part(geometry, role, parent = root, print) {
		const key = print ? `${role}:${print.name}` : role
		const material = (materials[key] ??= makeStyleMaterial(role, {
			print,
			flat: role === 'cream',
		}))
		const mesh = new THREE.Mesh(geometry, material)
		parent.add(mesh)
		return mesh
	}
	const coat = part(shapes.coatShape(), 'enamelViolet', root, wool)
	coat.scale.z = 0.7
	part(shapes.hemShape(), 'enamelDusk', coat, salt)
	part(shapes.shawlShape(), 'enamelDusk', coat, wool)
	part(shapes.togglesShape(), 'skimmerIvory', coat)
	part(shapes.clogsShape(), 'driftwood')
	const hide = weathered()
	const face = part(shapes.headShape(), 'skimmerVein', root, hide)
	face.rotation.order = 'YXZ'
	part(shapes.whiskersShape(), 'skimmerIvory', face)
	const stare = gaze(hide)
	const eyes = [-1, 1].map((side) => {
		const eye = part(
			new THREE.SphereGeometry(1, 18, 12).rotateX(-Math.PI / 2).scale(0.023, 0.032, 0.015),
			'cream',
			face,
			stare,
		)
		eye.position.set(side * 0.062, 0.005, -0.142)
		eye.rotation.y = side * 0.3
		const brow = part(shapes.browShape(side), 'skimmerIvory', face)
		brow.position.set(side * 0.064, 0.056, -0.162)
		return { eye, brow }
	})
	const hat = part(shapes.hatShape(), 'sand', face, straw)
	hat.position.y = 0.1
	hat.rotation.order = 'XZY'
	part(shapes.liningShape(), 'driftwood', hat)
	// He mends the edge he takes hold of with the same cord he winds round the crown.
	part(shapes.bandShape(), 'driftwood', hat, cord)
	// Across the worn place, from the underside back through the straw.
	function stitch(x, depth, lean) {
		const thread = new THREE.CatmullRomCurve3([
			new THREE.Vector3(x, 0.01, depth),
			new THREE.Vector3(x, -0.006, depth),
			new THREE.Vector3(x, -0.006, 0.292),
			new THREE.Vector3(x + lean, 0.02, 0.309),
			new THREE.Vector3(x + lean, 0.037 + (0.3 - depth) * 0.3, depth),
			new THREE.Vector3(x + lean, 0.02, depth),
		])
		return new THREE.TubeGeometry(thread, 14, 0.0052, 6)
	}
	const seam = mergeGeometries([
		stitch(-0.027, 0.259, 0.009),
		stitch(0.005, 0.24, 0.014),
		stitch(0.039, 0.254, 0.006),
	])
	part(seam, 'driftwood', hat).rotation.y = shapes.MENDED
	const wits = barqueroHat()
	const plea = barqueroPlea()
	// His palm has taken the corners off the timber and worn through the stain.
	const pole = part(
		shapes.poleShape([
			[0, 0],
			[0.026, 0.001],
			[0.03, 0.012],
			[0.03, 0.22],
			[0.032, 0.37],
		]),
		'driftwood',
		root,
		grain,
	)
	part(
		shapes.poleShape([
			[0.032, 0.37],
			[0.03, 0.55],
			[0.032, 0.78],
		]),
		'sand',
		pole,
		grain,
	)
	part(
		shapes.poleShape([
			[0.032, 0.78],
			[0.03, 1],
			[0.03, 1.4],
			[0.029, 1.885],
			[0.025, 1.899],
			[0, 1.9],
		]),
		'driftwood',
		pole,
		grain,
	)
	const up = new THREE.Vector3(0, 1, 0)
	const reach = new THREE.Vector3()
	const grip = new THREE.Vector3()
	const foot = new THREE.Vector3()
	const along = new THREE.Vector3()
	const at = new THREE.Vector3()
	const shoulder = new THREE.Vector3()
	const elbow = new THREE.Vector3()
	const wrist = new THREE.Vector3()
	const points = new THREE.Vector3() // the way his forearm does
	// Sleeve, cuff and hand. `turn` has the hand round the right way once the arm is placed.
	function arm(side, hand, turn) {
		const sleeve = shapes.sleeveShape()
		part(sleeve.geometry, 'enamelViolet', root, wool)
		const cuff = part(shapes.cuffShape(), 'enamelDusk', root, wool)
		root.add(hand)
		const place = (x, y, z) => {
			shoulder.set(side * 0.118, 0.645 * coat.scale.y, -0.025)
			hand.position.set(x, y, z)
			// The nearer his hand, the further back his elbow.
			const slack = 1 - ease(shoulder.distanceTo(hand.position), 0.2, 0.55)
			elbow.lerpVectors(shoulder, hand.position, 0.5)
			elbow.x += side * 0.05 * slack
			elbow.y -= 0.045 * slack
			elbow.z += 0.07 * slack
			points.subVectors(hand.position, elbow).normalize()
			wrist.copy(hand.position).addScaledVector(points, -0.075)
			sleeve.bend(shoulder, elbow, wrist)
			cuff.position.copy(wrist)
			cuff.quaternion.setFromUnitVectors(up, points)
			turn()
		}
		place.hand = hand
		return place
	}
	// The fist stays square on the pole, its wrist to the sleeve.
	const fist = part(shapes.fistShape(), 'skimmerVein')
	const hold = arm(1, fist, () => {
		unturn.copy(pole.quaternion).invert()
		lid.copy(points).applyQuaternion(unturn)
		fist.quaternion.setFromAxisAngle(up, Math.atan2(-lid.x, -lid.z)).premultiply(pole.quaternion)
	})
	// The other shows you its palm, inwards and a little up, as if there were a ball on it.
	const open = new THREE.Group()
	part(shapes.palmShape(), 'skimmerVein', open)
	const fingers = part(shapes.fingersShape(), 'skimmerVein', open)
	fingers.position.y = shapes.KNUCKLE
	const shown = new THREE.Vector3(-0.62, -0.5, 0.6)
	const across = new THREE.Vector3()
	const behind = new THREE.Vector3()
	const frame = new THREE.Matrix4()
	const wave = arm(-1, open, () => {
		across.crossVectors(points, shown).normalize()
		behind.crossVectors(across, points)
		open.quaternion.setFromRotationMatrix(frame.makeBasis(across, points, behind))
	})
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
	const crown = new THREE.Vector3(0, 0.1, 0)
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
		// Down over his eyes, it comes forward far enough to clear his brow.
		hat.position.set(0, 0.1 + air, Math.min(0, 0.9 * (air + 0.03)))
		hat.rotation.set(0.16 * knock - 0.28 * peek + pitch, 0, roll + say.tilt * saying)
		if (apart) carryHat(props.hat)
		boardHat()
		const awake = Math.max(wide, say.wide * saying)
		stare.uniforms.uAwake.value = awake
		for (const { eye, brow } of eyes) {
			eye.position.y = 0.005 + 0.062 * look
			eye.scale.y = 1 + 0.25 * awake - 0.72 * smug
			brow.position.y = 0.056 + 0.044 * look + 0.01 * awake - 0.016 * smug
			brow.position.z = -0.162 + 0.05 * look + 0.006 * awake // his forehead slopes away
		}
		eyes[0].eye.scale.y *= 1 - 0.9 * peek * pulse(t, 4.4, 4.55, 4.91)
		// The brim shades him down to the nose, until it goes.
		hide.uniforms.uShade.value = ease(hat.position.distanceTo(crown), 0.05, 0.3)
		// The free hand goes to the edge of the brim, on its own side.
		const said = say.arm * saying
		const reached = (from, brim, i) => from + (brim - from) * hand + (say.hand[i] - from) * said
		fingers.rotation.x = -0.12 - 0.75 * Math.max(hand, 0.8 * beckon)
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
