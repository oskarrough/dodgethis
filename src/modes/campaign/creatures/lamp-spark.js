import * as THREE from 'three'
import { glowMaterial } from '../../../core/marks.js'
import { FORWARD_LAYER, glows } from '../../../core/stylepass.js'
import { clamp, easeOver } from './motion.js'

// The last of the doorkeeper's three bells lets go a spark. You are most likely standing with your nose to
// the wall it hangs on, so the spark comes down in front of your eyes, wherever you look, then sweeps out of
// the side of your view, past your head and out to the door, leaving a string of lights behind it. There it waits for you, and when you come
// it flies on to the lamp at the head of the stairs, waits for you over the turn and goes down them before you. If you still haven't looked its way after a while it
// fetches you again. While someone else waits at the turn (`met`), it only fetches you as far as the door and leaves
// him the rest, so that nothing hangs between him and you. Drawing only, and it never touches the view.

const T = { fall: 0.45, show: 0.75, pass: 1.5, out: 1.6, down: 2.6, patience: 4.5 } // seconds
const TIMES = 3 // that it comes for you
const AHEAD = 0.9 // metres before your eyes, or as far as the wall lets it
const BEADS = 64
const GAP = 0.14 // from one bead to the next, for each metre they are from your eyes
const LAST = 5 // seconds a bead hangs there, once you have come after it
const BRIEF = 0.5 // and before your face, where a string of them would lead you to the wall

// `wall` is the x of the face the bells hang on, `door` and `turn` where the spark waits, `lamp` what it
// flies by between them, `foot` where it ends.
export function lampSpark(scene, { wall, door, lamp, turn, foot, within }, owned) {
	const own = (o) => (owned.push(o), o)
	const ball = own(new THREE.SphereGeometry(1, 16, 12))
	const core = new THREE.Mesh(ball, own(new THREE.MeshBasicMaterial({ color: '#ffd65a' })))
	const halo = new THREE.Mesh(ball, own(glowMaterial('#ffb52e', 0.35)))
	halo.scale.setScalar(1.9)
	const spark = new THREE.Group()
	// An ink edge, or it is lost against its own lamp.
	const ink = own(new THREE.MeshBasicMaterial({ color: '#2b2440', side: THREE.BackSide }))
	const edged = (mesh, wide) => {
		const edge = new THREE.Mesh(ball, ink)
		edge.scale.setScalar(wide)
		edge.layers.set(FORWARD_LAYER)
		mesh.add(edge)
	}
	edged(core, 1.2)
	spark.add(core, halo)
	const string = new THREE.Group()
	const gold = own(new THREE.MeshBasicMaterial({ color: '#ffc02e' }))
	const beads = Array.from({ length: BEADS }, () => {
		const mesh = new THREE.Mesh(ball, gold)
		mesh.visible = false
		edged(mesh, 1.2)
		string.add(mesh)
		return { mesh, age: LAST, last: LAST }
	})
	for (const m of [core, halo, ...beads.map((b) => b.mesh)]) m.layers.set(FORWARD_LAYER)
	glows(halo, '#c97a10')
	const root = new THREE.Group()
	root.add(spark, string)
	root.visible = false
	scene.add(root)

	const at = new THREE.Vector3()
	const from = new THREE.Vector3()
	const side = new THREE.Vector3()
	const look = new THREE.Vector3()
	const right = new THREE.Vector3()
	const up = new THREE.Vector3()
	const front = new THREE.Vector3()
	const dropped = new THREE.Vector3()
	const gate = new THREE.Vector3(door.x, door.y, door.z)
	const end = new THREE.Vector3(lamp.x, lamp.y, lamp.z)
	const bend = new THREE.Vector3(turn.x, turn.y, turn.z)
	const low = new THREE.Vector3(foot.x, foot.y, foot.z)
	let act = null
	let t = 0
	let come = 0
	let next = 0

	const play = (name) => {
		act = name
		t = 0
		from.copy(at)
	}
	// Near your eyes it is as small as it must be, and far off as large as it needs to be.
	const size = (p, eye, near, far) => clamp(p.distanceTo(eye) * 0.055, near, far)

	function update(dt, camera, player, met = false) {
		if (!root.visible || !camera) return
		t += dt
		const { eye } = camera
		look.set(0, 0, -1).applyQuaternion(camera.quaternion)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		up.set(0, 1, 0).applyQuaternion(camera.quaternion)
		const inside = within(player)
		if (!inside && ['fall', 'show', 'pass', 'wait'].includes(act)) play('out')
		if (met && ['out', 'over', 'turn'].includes(act)) play('gone')
		if (act === 'fall' || act === 'show') {
			// Low in the view and on the far side from your hand, over dark stone rather than the lamps.
			front.copy(look).addScaledVector(up, -0.24).addScaledVector(right, 0.12)
			const room = front.x < 0 ? (eye.x - wall - 0.08) / -front.x : AHEAD
			front.multiplyScalar(clamp(room, 0.15, AHEAD)).add(eye)
			if (act === 'fall') {
				at.lerpVectors(from, front, easeOver(t, 0, T.fall))
				if (t > T.fall) play('show')
			} else {
				at.copy(front)
				at.y += 0.03 * Math.sin(t * 9)
				if (t > T.show) {
					play('pass')
					// Past whichever side of your head has more of the room.
					const s = eye.z > door.z ? -1 : 1
					side.set(eye.x - 0.25, eye.y + 0.1, eye.z + s * 0.8)
					if (look.x > 0.3) side.lerpVectors(at, gate, 0.4)
				}
			}
		} else if (act === 'pass') {
			const k = easeOver(t, 0, T.pass)
			const [a, b, c] = [(1 - k) ** 2, 2 * k * (1 - k), k * k]
			at.set(0, 0, 0).addScaledVector(from, a).addScaledVector(side, b).addScaledVector(gate, c)
			if (t > T.pass) play('wait')
		} else if (act === 'wait') {
			at.copy(gate)
			at.y += 0.12 * Math.sin(t * 4)
			front.subVectors(gate, eye)
			const seen = front.dot(look) > 0.75 * front.length()
			if (met && seen) play('gone')
			else if (Math.hypot(player.x - door.x, player.z - door.z) < 2.2) play('out')
			else if (t > T.patience && !seen && come < TIMES) {
				come++
				play('fall')
			}
		} else if (act === 'out') {
			at.lerpVectors(from, end, easeOver(t, 0, T.out))
			at.y += 0.5 * Math.sin(Math.PI * clamp(t / T.out))
			if (t > T.out) play('over')
		} else if (act === 'over') {
			at.lerpVectors(from, bend, easeOver(t, 0, 0.8))
			if (t > 0.8) play('turn')
		} else if (act === 'turn') {
			at.copy(bend)
			at.y += 0.12 * Math.sin(t * 4)
			if (Math.hypot(player.x - turn.x, player.z - turn.z) < 2.4) play('down')
		} else if (act === 'down') {
			at.lerpVectors(from, low, easeOver(t, 0, T.down))
			if (t > T.down) play('gone')
		}
		spark.visible = act !== 'gone'
		spark.position.copy(at)
		spark.scale.setScalar(size(at, eye, 0.02, 0.17) * (1 + 0.1 * Math.sin(t * 13)))
		if (
			['pass', 'out', 'over', 'down'].includes(act) &&
			at.distanceTo(dropped) > GAP * Math.max(0.35, at.distanceTo(eye))
		) {
			dropped.copy(at)
			const bead = beads[next++ % BEADS]
			bead.age = 0
			bead.last = met || (act === 'pass' && at.x < eye.x + 0.4) ? BRIEF : LAST
			bead.mesh.position.copy(at)
		}
		let lit = spark.visible
		for (const bead of beads) {
			if (bead.last === BRIEF || act === 'down' || act === 'gone') bead.age += dt
			const left = 1 - bead.age / bead.last
			const { mesh } = bead
			mesh.visible = left > 0 && mesh.position.distanceTo(eye) > 0.3
			lit ||= left > 0
			if (mesh.visible)
				mesh.scale.setScalar(size(mesh.position, eye, 0.008, 0.06) * Math.min(1, left * 2.5))
		}
		root.visible = lit
	}
	return Object.assign(update, {
		root,
		// From the bell that was lit last.
		go({ x, y, z }) {
			at.set(x, y, z)
			dropped.copy(at)
			come = 1
			root.visible = true
			play('fall')
		},
	})
}
