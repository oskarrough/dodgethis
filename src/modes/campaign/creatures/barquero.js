import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { barqueroHat } from './barquero-hat.js'
import { clamp, wrap } from './motion.js'

const { smoothstep: ease, damp } = THREE.MathUtils
const pulse = (t, start, peak, end) => ease(t, start, peak) - ease(t, peak, end)

// The three shapes of Studio's ferryman, at half scale: eight-sided violet coat,
// broad sand hat and square driftwood pole. He stands on the +Z rail, facing in.
export function createBarquero() {
	const root = new THREE.Group()
	root.name = 'barquero'
	const materials = {}
	function part(geometry, role, parent = root) {
		const material = (materials[role] ??= makeStyleMaterial(role, {
			flat: role === 'cream' || role === 'hole',
		}))
		const mesh = new THREE.Mesh(geometry, material)
		parent.add(mesh)
		return mesh
	}
	function turned(profile, role, parent) {
		const points = profile.map(([r, y]) => new THREE.Vector2(r, y))
		const geometry = new THREE.LatheGeometry(points, 8).toNonIndexed()
		geometry.computeVertexNormals()
		return part(geometry, role, parent)
	}
	const coat = turned(
		[
			[0.29, 0],
			[0.34, 0.045],
			[0.33, 0.095],
			[0.31, 0.1],
			[0.16, 0.69],
			[0.205, 0.72],
			[0.19, 0.76],
			[0, 0.76],
		],
		'enamelViolet',
	)
	coat.scale.z = 0.7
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
	)
	hat.position.y = 0.1
	hat.rotation.order = 'XZY'
	const wits = barqueroHat()
	const pole = part(new THREE.BoxGeometry(0.06, 1.9, 0.06).translate(0, 0.95, 0), 'driftwood')
	const up = new THREE.Vector3(0, 1, 0)
	const reach = new THREE.Vector3()
	function arm(side) {
		const sleeve = part(new THREE.CylinderGeometry(0.09, 0.068, 1, 8), 'enamelViolet')
		const hand = part(new THREE.DodecahedronGeometry(0.083), 'sand')
		const shoulder = new THREE.Vector3(side * 0.128, 0, -0.025)
		return (x, y, z) => {
			shoulder.y = 0.665 * coat.scale.y
			hand.position.set(x, y, z)
			reach.subVectors(hand.position, shoulder)
			sleeve.position.lerpVectors(shoulder, hand.position, 0.46)
			sleeve.scale.y = reach.length() * 0.9
			sleeve.quaternion.setFromUnitVectors(up, reach.normalize())
			return hand.position
		}
	}
	const hold = arm(1)
	const wave = arm(-1)
	let time = 0
	let waiting = 0
	let rowing = 0
	let hailing = Infinity
	// `you` is where you stand from the middle of him, and `eyed` whether you have him and your ball in mind.
	function update(dt, fill, afloat, sailing, you = null, eyed = false) {
		wits.step(dt, sailing, eyed)
		const {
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
		const idle = 1 - busy
		time += dt * idle
		waiting = afloat ? waiting + dt * idle : 0
		rowing = damp(rowing, sailing ? 1 : 0, 7, dt)
		hailing += dt
		// Two knocks, then an ear to the pole as if he expected an answer.
		const beat = time % 4.2
		const parched = 1 - ease(fill, 0, 0.33)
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
			0.86 + 0.14 * lift + 0.04 * knock - 0.055 * listen + 0.013 * Math.sin(time * 2.6) - knees
		face.position.set(0.076 * listen, 0.74 * coat.scale.y + 0.075, -0.025)
		const ahead = -0.88 - 0.45 * parched + 0.56 * welcome + 0.22 * stroke
		const toYou = you ? clamp(wrap(Math.atan2(-you.x, -you.z) - ahead), -2.2, 2.2) : 0
		face.rotation.set(
			-0.19 + 0.39 * lift + 0.32 * listen - 0.14 * beckon + chin,
			ahead + turn * toYou,
			-0.43 * listen + 0.28 * peek,
		)
		hat.position.y = 0.1 + air
		hat.rotation.set(0.16 * knock - 0.28 * peek + pitch, 0, roll)
		for (const eye of eyes) {
			eye.position.y = 0.005 + 0.062 * look
			eye.scale.y = 1 + 0.25 * wide - 0.72 * smug
		}
		eyes[0].scale.y *= 1 - 0.9 * peek * pulse(t, 4.4, 4.55, 4.91)
		// The free hand goes to the edge of the brim, on its own side.
		const to = (from, brim) => from + (brim - from) * hand
		wave(
			to(-0.23 + 0.15 * welcome, -0.33),
			to(0.42 + 0.12 * lift + 0.21 * welcome + 0.2 * beckon, face.position.y + 0.125),
			to(-0.12 - 0.26 * welcome + 0.13 * beckon, -0.1),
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
		const grip = hold(
			0.435 + 0.07 * over + 0.08 * stroke,
			0.56 + 0.21 * knock + 0.3 * raise - 0.16 * dip,
			0.025 + 0.255 * over - 0.1 * dip,
		)
		pole.quaternion.setFromUnitVectors(up, reach.subVectors(grip, pole.position).normalize())
	}
	update(0, 0, false, false)
	return {
		root,
		update,
		touch: wits.touch,
		knock: wits.knock,
		calm: wits.calm,
		// As he was made, for Studio to play him again from the start.
		rewind() {
			time = waiting = rowing = 0
			hailing = Infinity
			wits.calm()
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
