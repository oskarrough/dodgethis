import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { createTraveller } from '../../../core/traveller/figure.js'
import T from '../tune.js'
import { createOutfit } from '../outfit.js'
import { catchForce } from '../catch-force.js'
import { createScorch } from '../scorch.js'

const { smoothstep } = THREE.MathUtils
const size = 0.85
const settleTime = 0.45 // seconds, the reach of the timeline's playerAction

// Give with the ball, swing a little back past rest, then come still. It starts
// and ends at nothing, so the ball meets the palm exactly where it always did.
function recoil(age) {
	const t = Math.min(1, age / settleTime)
	return Math.sin(3 * Math.PI * t) * Math.exp(-4 * t)
}

// `missile`, when given, is the geometry and material of what is held instead of a ball.
export function createReplaySalvia(missile) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const rig = createTraveller(own, { size, outfit: createOutfit(own) })
	const { root, wrist } = rig
	root.visible = false
	// The ball's centre is a child of the wrist for the orbit camera to follow.
	const held = new THREE.Mesh(
		missile?.geometry ?? own(new THREE.IcosahedronGeometry(T.heldRadius, 2)),
		missile?.material ?? own(makeStyleMaterial('ammo')),
	)
	held.position.set(0, T.heldRadius / size + 0.065, -0.039)
	held.scale.setScalar(1 / size)
	wrist.add(held)
	// The smoke rises straight up, however she turns her wrist. It is drawn for a glove before your own
	// eyes, so out here it is larger than life, or its ink would swallow it.
	const smoke = new THREE.Group()
	smoke.scale.setScalar(4.5)
	root.add(smoke)
	let scorch
	function draw(frame, fallen = 0, walls = []) {
		const {
			t,
			p: [x, y, z, yaw, pitch],
			velocity: { vx, vy, vz },
			playerAction: action,
		} = frame
		const age = (kind) => (action?.kind === kind ? action.age : Infinity)
		const reach = 1 - smoothstep(Math.min(age('catch'), age('grab')), 0.02, 0.19)
		const thrown = age('throw')
		const letGo = 1 - smoothstep(thrown, 0.07, 0.32)
		const swing = (smoothstep(thrown, 0, 0.09) - smoothstep(thrown, 0.09, 0.4)) * (1 - fallen)
		// A toss into open sky is all fingers: the arm half reaches, and only the palm follows the ball.
		const tossed = !!action?.toss
		const release = tossed ? 0.45 * letGo : letGo
		const follow = tossed ? 0 : swing
		const waft = tossed ? swing : 0
		const caught = action?.caught
		const give = caught ? recoil(caught.age) * (1 - fallen) : 0
		const force = catchForce(caught?.relativeVelocity)
		const shove = give * force
		const scoop = give * (1 - force)
		// A throw takes the hand at once, while the shoulders finish the catch.
		const free = 1 - letGo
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
			// A hard ball rocks her back over the catching shoulder. A soft one she
			// stoops to and scoops. After a throw her weight follows the ball.
			lean: 0.26 * shove - 0.16 * scoop - 0.2 * follow + 0.06 * waft,
			roll: 0.17 * shove - 0.07 * follow,
			pull: 0.2 * shove * free - 0.08 * follow,
			lift: -0.16 * scoop * free - 0.08 * follow + 0.06 * waft,
			breath: (1 - run) * (1 - fallen) * Math.sin(t * 2.4),
			grip: held.visible ? 1 : 0,
			hand: frame.hand ?? undefined,
			trail: {
				p: frame.p,
				playerAt: frame.playerAt,
				float: frame.jumping ? 1 - smoothstep(Math.abs(vy), 0.45, 4.7) : 0,
				floor: frame.grounded ? 0 : -Math.max(0, (T.jump ** 2 - vy ** 2) / (2 * T.gravity)),
				walls,
				tugs: frame.closeShaves,
			},
		})
		if (!frame.heat) return
		scorch ??= createScorch(smoke, wrist.children[0], own)
		wrist.parent.updateMatrix()
		smoke.position.copy(wrist.position).applyMatrix4(wrist.parent.matrix)
		scorch.show([0, 0, 0], held.visible ? frame.heat.burn : 0, t)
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
