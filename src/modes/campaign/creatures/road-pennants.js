import * as THREE from 'three'
import { pennantSpots } from '../courts/regions.js'
import { stairPennants } from './stair-pennants.js'

// The doorkeeper's little flags again, wherever the road from the Sluice turns off to High Bastion. A
// stair straight ahead draws the eye past each of these turns, so something has to flutter beside it.
export function roadPennants(walk, signal, spots = pennantSpots) {
	const owned = []
	const strings = spots.map(({ x, y, z, wide, turn, tilt = 0, count }) => {
		const place = new THREE.Group()
		place.position.set(x, y, z)
		place.rotation.set(0, turn, tilt, 'YXZ')
		walk.add(place)
		const flags = stairPennants(place, { from: -wide / 2, to: wide / 2, y: 0, z: 0, count }, owned)
		return { place, flags }
	})
	signal.addEventListener('abort', () => {
		for (const { place } of strings) place.removeFromParent()
		for (const o of owned) o.dispose()
	})
	let age = 0
	return {
		clip(ball, flight) {
			for (const { flags } of strings) flags.clip(ball, flight)
		},
		flutter(dt) {
			age += dt
			for (const { flags } of strings) flags.flutter(age)
		},
	}
}
