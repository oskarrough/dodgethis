import * as THREE from 'three'
// The -compat build: the bundler build's wasm does not load under bun.
import RAPIER from '@dimforge/rapier3d-compat'
import { buildCourt } from '../src/modes/dodgeball/court.js'
import { tune } from '../src/core/tune.js'

await RAPIER.init({})

export function createDodgeballCourt() {
	const scene = new THREE.Scene()
	const world = new RAPIER.World({ x: 0, y: tune.physics.gravity, z: 0 })
	world.timestep = 1 / 60
	buildCourt(scene, world, RAPIER)
	const eventQueue = new RAPIER.EventQueue(true)
	return {
		scene,
		world,
		RAPIER,
		eventQueue,
		free() {
			eventQueue.free()
			world.free()
		},
	}
}
