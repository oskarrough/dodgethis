import * as THREE from 'three'
import { aqueductFlow } from './aqueduct-water.js'
import { WATER_Y } from './aqueduct-current.js'

// The Drowned Stair: a pool west of the Water landing. Pull a lever at the rim and the water
// sinks away, laying bare a stair and a vaulted passage that ends behind a falling curtain of water,
// open to the cloud sea. Water here is a door (see devices.js): firm, never swum, and it
// cannot rise while anyone stands where it would be. Either lever, inside or out, holds it down.
//
// Everything is placed by distance `west` of the hook, the landing's west opening.
const hook = { x: -83, z: 85.25 } // the opening in the landing's arch; this deck starts here
const quay = 0.9
const bed = -0.9 // the pool floor and the passage floor
const water = quay - 0.32 // the firm water top, like the ferry basin's
const rise = 0.225 // each stair step, under the walker's 0.255 limit
const tread = 0.45
const steps = 7
const poolFrom = 2
const poolTo = 9
const poolHalf = 2
const mouth = 14 // the passage ends here, behind the falls
const roof = 3.2
const bay = { from: 10.5, to: 12.6 } // between the passage's two arches, open to the south

const x = (west) => hook.x - west
export const DRAIN_ID = 'drain:basin'
// For the chair's terrace off the passage's middle bay (chair-terrace.js).
// And for the maidenhair at the passage's mouth (maidenhair.js).
export {
	hook as drainHook,
	x as drainWest,
	bed as DRAIN_BED,
	roof as DRAIN_ROOF,
	bay as DRAIN_BAY,
	mouth as DRAIN_MOUTH,
}

export function buildDrainPool({ block, vault }) {
	const z = hook.z
	const strip = poolTo
	// The deck around the pool, flush with the landing.
	block('slate', x(strip / 2), z - poolHalf - 1, strip, 2, -3.2, quay, 0.12)
	block('slate', x(strip / 2), z + poolHalf + 1, strip, 2, -3.2, quay, 0.12)
	block('slate', x(poolFrom / 2), z, poolFrom, poolHalf * 2, -3.2, quay, 0.12)
	block('celadon', x(7), z, poolTo - poolFrom, poolHalf * 2, -3.2, bed, 0.06)
	block('celadon', x(11.5), z, mouth - poolTo, 6, -3.2, bed, 0.06)
	// A stair down the pool's east side. Its top steps stand clear of the water.
	for (let k = 1; k <= steps; k++) {
		block(
			'porcelain',
			x(poolFrom + tread * (k - 0.5)),
			z,
			tread,
			poolHalf * 2,
			bed,
			quay - rise * k,
			0.02,
		)
	}
	// The passage, two slabs cut with an arch, taller than the walker by a good margin. The bay
	// between them opens south onto the chair's terrace (chair-terrace.js).
	const arch = { side: true, rise: 1.1 }
	vault('porcelain', x((poolTo + bay.from) / 2), z, 6, bay.from - poolTo, bed, roof, 1.3, 0.5, arch)
	vault('porcelain', x((bay.to + mouth) / 2), z, 6, mouth - bay.to, bed, roof, 1.3, 0.5, arch)
	// Low kerb at the lip, so the first sight of the sea comes before the first step off.
	block('oxide', x(mouth - 0.15), z, 0.3, 2.6, bed, bed + 0.7, 0.05)
	// The stream above, the cistern behind it and a kerb to either side.
	block('celadon', x(poolTo + 0.15), z, 0.3, 2.9, roof - 0.1, roof + 0.7, 0.06)
	for (const side of [-1, 1])
		block('celadon', x(11.65), z + side * 1.35, 4.7, 0.2, roof - 0.1, roof + 0.3, 0.05)
	// A pier under it all, as under the landing.
	block('celadon', x(6.5), z, 9, 6, -16, -3.1, 0.2)
}

// Devices, in world coordinates. Append after the world's others so the earlier ones keep their
// slots in saved frames (doors and levers are indexed by kind, in plan order).
export function drainDevices() {
	return [
		{
			device: 'door',
			id: DRAIN_ID,
			travel: 2.6, // seconds to drain or fill, so the waterline can be watched
			bare: true, // the door is the water: devices-view draws nothing for it
			x: x((poolFrom + poolTo) / 2),
			y: bed,
			z: hook.z,
			halfX: (poolTo - poolFrom) / 2,
			halfZ: poolHalf,
			height: water - bed,
		},
		{
			device: 'lever',
			x: x(4.2),
			y: quay,
			z: hook.z - poolHalf - 0.8,
			to: [DRAIN_ID],
		},
		// Inside, so a walker who comes back to a full pool can always let it out.
		{ device: 'lever', x: x(9.8), y: bed, z: hook.z - 0.85, to: [DRAIN_ID] },
	]
}

export const drainDoorIndex = (devices) =>
	devices.filter((d) => d.device === 'door').findIndex((d) => d.id === DRAIN_ID)

// The water's surface follows the door. The falls and the stream above them are always there.
export function addDrainWater(root, light, time, doorIndex) {
	const group = new THREE.Group()
	group.name = 'drain-water'
	root.add(group)
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const flow = aqueductFlow(group, light, time, own)

	const pool = flow.surface({
		cx: x((poolFrom + poolTo) / 2),
		width: poolTo - poolFrom - 0.1,
		y: 0,
		zStart: hook.z - poolHalf + 0.05,
		zEnd: hook.z + poolHalf - 0.05,
		kind: 3,
	})
	// Local +z runs west, local +x runs south, as the ferry turns its falls.
	const lip = x(mouth - 0.1)
	const stream = flow.surface({
		cx: 0,
		width: 2.4,
		y: roof + WATER_Y,
		zStart: lip - x(poolTo + 0.3),
		zEnd: -0.04,
		kind: 0,
	})
	const fall = flow.spill({
		cx: 0,
		width: 2.4,
		footWidth: 3.2,
		lipY: roof,
		lipR: 0.3,
		lipZ: 0,
		throwZ: 0.9,
		dirZ: 1,
	})
	for (const mesh of [stream, fall]) {
		mesh.rotation.y = -Math.PI / 2
		mesh.position.set(lip, 0, hook.z)
	}
	const drop = water - bed + 0.05

	return {
		draw(frame) {
			const lift = frame?.doors?.[doorIndex] ?? 0
			pool.visible = lift < 1
			pool.position.y = water + WATER_Y - lift * drop
		},
		dispose() {
			group.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
