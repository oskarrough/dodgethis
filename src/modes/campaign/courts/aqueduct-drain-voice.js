import * as THREE from 'three'
import { worldLoop } from '../../../core/audio.js'
import { earshot } from './aqueduct-earshot.js'

// The Drowned Stair's falls, heard softly through the Aqueduct's own recording. Called with the
// camera each frame, and with nothing when the walk pauses or ends, which stops the loop.
const mouth = new THREE.Vector3(-97.2, 1.2, 85.25) // before the curtain, at the passage's end
const reach = 6
const level = 0.3

export function drainVoice(signal) {
	const loop = worldLoop('/sfx/kept/aqueduct.spill--waterfall-001.ogg', signal)
	const delta = new THREE.Vector3()
	const right = new THREE.Vector3()
	return (camera) => {
		if (!camera) return loop()
		delta.copy(mouth).sub(camera.eye)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const distance = delta.length()
		const near = 1 / (1 + (distance / reach) ** 2)
		const gain = earshot(distance, reach, level)
		loop(gain, (0.8 * delta.dot(right)) / Math.max(distance, 1), 2400 + 12000 * near)
	}
}
