import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { createTraveller } from '../../../core/traveller/figure.js'
import T from '../tune.js'

const { smoothstep } = THREE.MathUtils
const size = 0.85

export function createReplaySalvia() {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const rig = createTraveller(own, { size })
	const { root, wrist } = rig
	root.visible = false
	// The ball's centre is a child of the wrist for the orbit camera to follow.
	const held = new THREE.Mesh(
		own(new THREE.IcosahedronGeometry(T.heldRadius, 2)),
		own(makeStyleMaterial('ammo')),
	)
	held.position.set(0, T.heldRadius / size + 0.065, -0.039)
	held.scale.setScalar(1 / size)
	wrist.add(held)
	function draw(frame, fallen = 0, walls = []) {
		const {
			t,
			p: [x, y, z, yaw, pitch],
			velocity: { vx, vy, vz },
			playerAction: action,
		} = frame
		const age = (kind) => (action?.kind === kind ? action.age : Infinity)
		const reach = 1 - smoothstep(Math.min(age('catch'), age('grab')), 0.02, 0.19)
		const release = 1 - smoothstep(age('throw'), 0.07, 0.32)
		const dash = 1 - smoothstep(age('dash'), 0.12, 0.25)
		const lift = frame.grounded ? 0 : 1 - fallen
		const rise = lift * smoothstep(vy, 0, T.jump)
		const tuck = lift * (1 - smoothstep(Math.abs(vy), 0.7, 5.2))
		const land = smoothstep(frame.landAge, 0, 0.048) - smoothstep(frame.landAge, 0.048, 0.23)
		const run = frame.grounded
			? Math.min(1, Math.hypot(vx, vz) / T.speed) * (1 - fallen) * (1 - dash)
			: 0
		const stride = Math.max(T.speed, Math.hypot(vx, vz))
		const dx = (vx * Math.cos(yaw) - vz * Math.sin(yaw)) / stride
		const dz = (vx * Math.sin(yaw) + vz * Math.cos(yaw)) / stride
		root.position.set(x, y, z)
		root.rotation.y = yaw
		held.visible = frame.held != null
		rig.pose(t, {
			run,
			dx,
			dz,
			rise,
			tuck,
			land,
			dash,
			fallen,
			pitch,
			reach,
			release,
			grip: held.visible ? 1 : 0,
			hand: frame.hand ?? undefined,
			trail: {
				p: frame.p,
				playerAt: frame.playerAt,
				float: frame.jumping ? 1 - smoothstep(Math.abs(vy), 0.45, 4.7) : 0,
				floor: frame.grounded ? 0 : -Math.max(0, (T.jump ** 2 - vy ** 2) / (2 * T.gravity)),
				walls,
			},
		})
	}
	return {
		root,
		rig,
		held,
		draw,
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
