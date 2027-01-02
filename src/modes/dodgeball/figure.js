import * as THREE from 'three'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { createTraveller } from '../../core/traveller/figure.js'
import { bootShape } from '../../core/traveller/shapes.js'
import { tune } from './tune.js'

const { damp, smoothstep } = THREE.MathUtils
const FOLLOW = 0.4 // seconds her arm and shoulders stay with a thrown ball
const turnTo = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))

// Ekko's traveller in her team's colour, worn over a core body. The capsule still does the walking and takes
// the hits; its springs still lean and squash whatever hangs from `body.visual`.
export function createFigure(body, role) {
	const { visual, radius, halfHeight } = body
	const { size, turn } = tune.figure
	visual.geometry.dispose()
	visual.geometry = new THREE.BufferGeometry()
	for (const part of visual.children) part.visible = false

	const own = (thing) => thing // dispose() walks the figure, since a death swaps its materials
	const cloth = makeStyleMaterial(role)
	const leather = makeStyleMaterial('driftwood')
	const rig = createTraveller(own, {
		size,
		patch: cloth,
		outfit: {
			hood: cloth,
			sleeve: cloth,
			boot: () => new THREE.Mesh(bootShape(), leather),
		},
	})
	rig.root.position.y = -radius - halfHeight
	rig.root.traverse((part) => (part.castShadow = true))
	visual.add(rig.root)

	let time = 0
	let thrown = Infinity
	let caught = Infinity
	let landed = Infinity
	let facing = 0 // off the body's own heading
	let run = 0

	// `aim` is where a ball in the hand would go: she runs any way she likes and keeps her front to it.
	function animate(dt, { charge, holding, aim }) {
		time += dt
		thrown += dt
		caught += dt
		landed += dt
		const letGo = 1 - smoothstep(thrown, 0.07, FOLLOW)
		const swing = smoothstep(thrown, 0, 0.09) - smoothstep(thrown, 0.09, FOLLOW)
		const looks = holding || thrown < FOLLOW
		const want = looks ? turnTo(Math.atan2(-aim.x, -aim.z) - body.yaw) : 0
		facing += turnTo(want - facing) * (1 - Math.exp(-turn * dt))
		rig.root.rotation.y = facing

		const yaw = body.yaw + facing
		const { x: vx, y: vy, z: vz } = body.velocity
		const speed = Math.hypot(vx, vz)
		const dash = body.dashing ? 1 : 0
		const top = tune.player.speed
		run = damp(run, body.grounded && !dash ? Math.min(1, speed / top) : 0, 16, dt)
		const stride = Math.max(top, speed)
		const rise = body.grounded ? 0 : smoothstep(vy, 0, tune.player.jumpSpeed)
		rig.pose(time, {
			run,
			dx: (vx * Math.cos(yaw) - vz * Math.sin(yaw)) / stride,
			dz: (vx * Math.sin(yaw) + vz * Math.cos(yaw)) / stride,
			rise,
			tuck: body.grounded ? 0 : 1 - smoothstep(Math.abs(vy), 0.7, 5.2),
			land: smoothstep(landed, 0, 0.048) - smoothstep(landed, 0.048, 0.23),
			dash,
			grip: holding ? 1 : 0,
			reach: 1 - smoothstep(caught, 0.02, 0.19),
			release: letGo,
			// Winding up takes the ball back over her shoulder; the throw brings it all forward.
			lift: 0.42 * charge - 0.08 * swing,
			pull: 0.62 * charge - 0.08 * swing,
			lean: 0.2 * charge - 0.24 * swing,
			roll: 0.12 * charge - 0.07 * swing,
			fistLift: 0.16 * charge,
			// The tails stream behind her run: older points of a path she would have taken at this speed.
			trail: {
				p: [0, 0, 0, yaw],
				playerAt: (t, out) =>
					Object.assign(out, { x: vx * (t - time), y: 0, z: vz * (t - time), yaw }),
			},
		})
	}

	const palm = new THREE.Vector3()
	return {
		coat: rig.body.parent, // leans with her
		animate,
		react(type) {
			if (type === 'shot') thrown = 0
			else if (type === 'pickup') caught = 0
			else if (type === 'land') landed = 0
		},
		// Where a ball of this radius sits in the open glove, in the world.
		palm(ballRadius) {
			rig.wrist.updateWorldMatrix(true, false)
			return rig.wrist.localToWorld(palm.set(0, ballRadius / size + 0.065, -0.039))
		},
		dispose() {
			rig.root.traverse((part) => {
				part.geometry?.dispose()
				part.material?.dispose()
			})
		},
	}
}
