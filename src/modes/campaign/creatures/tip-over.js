import * as THREE from 'three'

// Tip a body over the rim of its foot, not through the floor. `toward` is the way it goes over.
const edge = new THREE.Vector3()
const axis = new THREE.Vector3()
const turn = new THREE.Quaternion()
const up = new THREE.Vector3(0, 1, 0)
export function tipOver(pot, foot, lean, toward = 0, spin = 0) {
	const rim = lean < 0 ? -foot : foot
	edge.set(Math.sin(toward) * rim, 0, Math.cos(toward) * rim)
	axis.set(Math.cos(toward), 0, -Math.sin(toward))
	turn.setFromAxisAngle(axis, lean)
	pot.position.copy(edge)
	pot.position.sub(edge.applyQuaternion(turn))
	pot.quaternion.setFromAxisAngle(up, spin).premultiply(turn)
}
