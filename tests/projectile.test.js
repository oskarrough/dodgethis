import { expect, test } from 'bun:test'
import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createProjectile } from '../src/modes/dodgeball/projectile.js'
import { buildCourt } from '../src/modes/dodgeball/court.js'
import { tune } from '../src/core/tune.js'

await RAPIER.init({})

const aim = new THREE.Vector3(0, 0, -1)
const hand = new THREE.Vector3(2, 1.6, 3)

test.each(['arrow', 'bowl'])(
	'%s ammo cycles grounded/held/flying without leaking colliders',
	(kind) => {
		const scene = new THREE.Scene()
		const world = new RAPIER.World({ x: 0, y: tune.physics.gravity, z: 0 })
		buildCourt(scene, world, RAPIER)
		const courtColliders = world.colliders.len()
		const projectile = createProjectile(scene, world, RAPIER, { position: [1, 0, 2] })
		// Ammo at rest is grabbable and owns no collider; only a flying shot does.
		function expectGrounded() {
			expect(projectile.state).toBe('grounded')
			expect(world.colliders.len()).toBe(courtColliders)
			expect(Math.abs(projectile.position.x)).toBeLessThanOrEqual(5)
			expect(Math.abs(projectile.position.z)).toBeLessThanOrEqual(11.5)
		}
		try {
			expectGrounded()
			projectile.hold()
			projectile.setHeldPose(hand, aim)
			expect(projectile.state).toBe('held')
			expect(world.colliders.len()).toBe(courtColliders)
			projectile.ground() // eliminated holder drops ammo at the hand
			expectGrounded()

			projectile.launch(hand, aim, 'A', 15, { kind })
			expect(projectile.state).toBe('flying')
			expect(world.colliders.len()).toBe(courtColliders + 1)
			for (let i = 0; i < 10; i++) world.step()
			projectile.ground() // hit drops from the body, including the bowl's hidden arrow mesh
			expectGrounded()

			projectile.hold()
			projectile.launch(hand, aim, 'A', 30, { kind })
			for (let i = 0; i < 600 && projectile.state === 'flying'; i++) {
				world.step()
				projectile.update()
			}
			expectGrounded() // natural touchdown / bowl settlement, including the rim clamp
		} finally {
			projectile.dispose()
			world.free()
		}
	},
)
