import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'

// The bell stair: a stone stair-house on the Aqueduct's north edge, east of the channel, hung
// over the drop right beside the ivory tower's fall. A bell stands on a plinth in its stairwell,
// just below the paving, and tolls now and then. Through a low gap at the foot of the house's
// front you can see it, and a ball thrown through that gap rings it, which lowers the teal door
// beside the gap. Inside, a plate by the door lets you back out. The stair runs down along the
// back wall to a window that opens onto the falling water.
//
// Local coordinates on island-level-2 (deck top y = 0, north is -z, the channel at x = -5.5).
// The tower's curtain falls at x < -0.34, z -6.9..-5.9, so the house starts at x = 0.

// The house replaces this stretch of the north kerb: [centre x, half width].
export const kerbGap = [2.775, 2.775]

const wallTop = 2.9 // out of reach of a jump from the kerbs
const lintel = 1 // the gap at the foot of the front, too low for anyone to crawl through
const doorTop = 2
const riser = 0.25 // just within a step, so treads can be long enough to climb
const steps = 8
const tread = 0.475 // longer than the walker's radius, or the next riser but one catches her
const foot = -riser * steps // the stairwell floor
const plinth = -1 // the bell's stand, high enough that a throw under the lintel seldom clears the crown
const sill = foot + 0.4

const door = { x: 4.375, z: -3.5, halfX: 0.775, halfZ: 0.24, height: doorTop }
const bell = { x: 2.4, z: -5.45 }
const plate = { x: 4.4, z: -4.49 } // its square meets the door's inner face

// What the walk adds to its devices, in world coordinates. The ids keep clear of any draft's.
export const bellDoorId = 'aqueduct:bell-stair'
export function bellStairDevices({ x, y, z }) {
	return [
		{ device: 'door', id: bellDoorId, ...door, x: door.x + x, y, z: door.z + z },
		{
			device: 'target',
			x: bell.x + x,
			y: plinth + y,
			z: bell.z + z,
			to: [bellDoorId],
			stays: true, // another blow only rings it
		},
		{ device: 'plate', x: plate.x + x, y, z: plate.z + z, to: [bellDoorId] },
	]
}

export function buildBellStair(world) {
	const box = (clay, x0, x1, z0, z1, low, top, bevel = 0.06) =>
		world.block(clay, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, low, top, bevel)
	const stone = 'biscuit'
	const trim = 'celadon'
	const paving = 'sand'
	const base = foot - 1

	// The front, on the kerb line: a wall, the low gap, a pier, the door, a last pier.
	box(stone, 0, 1.7, -3.74, -3.26, 0, wallTop)
	box(stone, 1.7, 3.1, -3.74, -3.26, lintel, wallTop)
	box(stone, 3.1, 3.6, -3.74, -3.26, 0, wallTop)
	box(stone, 3.6, 5.15, -3.74, -3.26, doorTop, wallTop)
	box(stone, 5.15, 5.55, -3.74, -3.26, 0, wallTop)
	// The east wall hangs from the face. The west and back walls open at their corner, low down, onto
	// the tower's fall and the bay beyond it.
	// A doorway east from the head of the stair into the statue room (statue-room.js).
	box(stone, 5.15, 5.5, -7.55, -7, base, wallTop)
	box(stone, 5.15, 5.5, -7, -5.4, base, 0)
	box(stone, 5.15, 5.5, -7, -5.4, doorTop, wallTop)
	box(stone, 5.15, 5.5, -5.4, -3.74, base, wallTop)
	box(stone, 0, 0.35, -5.9, -3.74, base, wallTop)
	box(stone, 0, 0.35, -7.55, -5.9, base, sill)
	box(stone, 0, 0.35, -7.55, -5.9, -0.3, wallTop)
	box(stone, 1.4, 5.15, -7.55, -7.2, base, wallTop)
	box(stone, 0.35, 1.4, -7.55, -7.2, base, sill)
	box(stone, 0.35, 1.4, -7.55, -7.2, -0.3, wallTop)
	box(trim, -0.08, 5.63, -7.63, -3.18, wallTop, wallTop + 0.22, 0.05)

	// Inside: the landing behind the door, turning north, then a solid flight west along the back
	// wall down to the stairwell.
	box(paving, 3.65, 5.15, -5.8, -3.8, base, 0)
	box(paving, 4.15, 5.15, -7.2, -5.8, base, 0)
	for (let i = 1; i <= steps; i++) {
		const east = 4.15 - tread * (i - 1)
		box(paving, east - tread - 0.02, east, -7.2, -5.8, base, -riser * i, 0.03)
	}
	box(paving, 0.35, 3.65, -5.8, -3.8, base, foot)
	box(stone, bell.x - 0.3, bell.x + 0.3, -5.8, -5.1, foot, plinth, 0.05)
	// The house's underside steps in toward the face, so it hangs like a corbelled bay.
	box(stone, 0.05, 5.45, -7.5, -3.8, base - 1.2, base, 0.12)
	box(stone, 0.7, 4.8, -6.9, -3.8, base - 2.6, base - 1.2, 0.14)
}

// Now and then the bell tolls by itself, low and stony, as if from a long way down. It stops
// once it rings for you. A struck bell sounds bright and close; this one never does.
const TOLLS = [
	'/sfx/kept/warden.carillon.arrival--bell-heavy-004.ogg',
	'/sfx/kept/warden.carillon.fall--bell-heavy-005.ogg',
]
const reach = 34 // metres; past this the bell is silent
const quiet = [7, 12] // seconds between tolls

export function bellCall({ x, y, z }) {
	const at = new THREE.Vector3(bell.x + x, plinth + 1.2 + y, bell.z + z)
	const right = new THREE.Vector3()
	let wait = 2.5
	let n = 0
	return (camera, dt, ringing) => {
		if (ringing) {
			wait = quiet[0]
			return
		}
		wait -= dt
		if (wait > 0 || !camera) return
		wait = quiet[0] + Math.random() * (quiet[1] - quiet[0])
		const delta = at.clone().sub(camera.eye)
		const distance = delta.length()
		if (distance > reach) return
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const pan = (0.85 * delta.dot(right)) / Math.max(distance, 1)
		const fade = 1 - THREE.MathUtils.smoothstep(distance, reach * 0.6, reach)
		const gain = (fade * 0.95) / (1 + (distance / 9) ** 2)
		const url = TOLLS[n++ % 2]
		playSample(url, { gain, rate: 0.5, rateJitter: 0.02, spatial: { pan, gain: 1 } })
		// The stone gives it back a beat later, softer and from the same side.
		setTimeout(
			() => playSample(url, { gain: gain * 0.3, rate: 0.47, spatial: { pan: pan * 0.6, gain: 1 } }),
			420,
		)
	}
}
