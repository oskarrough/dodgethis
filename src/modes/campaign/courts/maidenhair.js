import * as THREE from 'three'
import { DRAIN_BED, DRAIN_MOUTH, drainHook, drainWest } from './aqueduct-drain.js'
import { plantKit } from './plant-kit.js'

// Maidenhair at the Drowned Stair. Where the passage meets the falls, spray beads on the
// north jamb and the low sun reaches just round the corner. One seam there has taken a few
// dark wire stems; each arches out and down under its little fans. The rest stays bare.
const face = drainHook.z - 1.3 // the jamb's inner face, where the clear span begins
const corner = drainWest(DRAIN_MOUTH) // the passage's west lip, behind the falls
const joint = DRAIN_BED + 1.12 // the damp seam, at a walker's eye

export function addMaidenhair(uniforms) {
	const kit = plantKit(uniforms, 4127)
	const { random, daylight, point, triangle, wire, toSun } = kit
	const stem = new THREE.Color('#2b2540'),
		heart = new THREE.Color('#5d8a52'),
		leaf = new THREE.Color('#93bd6c'),
		edge = new THREE.Color('#d2e69a'),
		moss = new THREE.Color('#5c8549'),
		mossTop = new THREE.Color('#9dbf69')
	// A walker's eye just in from the kerb, looking at the jamb (the viewpoint in the handoff).
	const viewer = new THREE.Vector3(
		drainWest(DRAIN_MOUTH - 1.1),
		DRAIN_BED + 1.05,
		drainHook.z - 0.25,
	)
	const sky = new THREE.Vector3(0, 0.35, 0)
	const out = new THREE.Vector3(0, 0, 1)

	// One pinnule: a fan on a hair stalk, its outer edge cut into shallow lobes.
	function fan(at, axis, along, r) {
		const tip = at.clone().addScaledVector(axis, r * 0.35)
		const light = daylight(tip)
		wire([at, tip], 0.0016, 0.001, light * 0.9, stem)
		// Turn the blade to face someone standing in the mouth, tipped a little toward the sky,
		// so most fans show their faces instead of their edges.
		const normal = viewer.clone().sub(tip).normalize().multiplyScalar(0.75).add(sky).normalize()
		axis = axis.clone().addScaledVector(normal, -axis.dot(normal)).normalize()
		along = new THREE.Vector3().crossVectors(normal, axis)
		const facing = 0.72 + 0.4 * Math.abs(normal.dot(toSun))
		const centre = point(tip, heart, light * facing)
		const spread = 0.85 + random() * 0.35
		const lobes = 8
		const green = leaf.clone().lerp(edge, light > 0.9 ? 0.55 + random() * 0.4 : 0.1)
		for (let k = 0; k <= lobes; k++) {
			const angle = -spread + (2 * spread * k) / lobes
			const reach = r * (k % 2 ? 0.86 : 1) * (0.82 + 0.18 * Math.cos(angle))
			const dir = axis
				.clone()
				.multiplyScalar(Math.cos(angle))
				.addScaledVector(along, Math.sin(angle))
			point(tip.clone().addScaledVector(dir, reach), green, light * facing)
			if (k) triangle(centre, centre + k, centre + k + 1)
		}
	}

	// A cushion of moss bulging out of a damp seam: a few squashed domes of uneven size.
	function cushion(x, y, lumps) {
		for (let i = 0; i < lumps; i++) {
			const r = 0.016 + random() * 0.018
			const at = new THREE.Vector3(x + (random() - 0.5) * 0.07, y + (random() - 0.6) * 0.04, face)
			const light = daylight(at.clone().setZ(face + 0.03))
			kit.dome(at, out, r, { top: mossTop, foot: moss, light })
		}
	}

	// A frond leaves the seam heading out and up, then gravity draws its tip down.
	function frond(x, y, turn, lift, length, droop) {
		const at = new THREE.Vector3(x, y, face - 0.01)
		const heading = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn))
		const path = [at.clone()]
		let pitch = lift
		const segments = 9
		for (let j = 1; j <= segments; j++) {
			pitch -= droop / segments
			const step = heading
				.clone()
				.multiplyScalar(Math.cos(pitch))
				.setY(Math.sin(pitch))
				.multiplyScalar(length / segments)
			path.push(path[j - 1].clone().add(step))
		}
		wire(path, 0.0034, 0.0014, daylight(path[segments]) * 0.95, stem)
		// Fans on alternate sides of the upper stem, largest in the middle, smallest at the tip.
		for (let j = 3; j <= segments; j++) {
			const along = path[j]
				.clone()
				.sub(path[j - 1])
				.normalize()
			const side = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize()
			const hand = j % 2 ? 1 : -1
			const axis = side
				.multiplyScalar(hand)
				.addScaledVector(along, 0.45)
				.add(new THREE.Vector3(0, -0.35, 0))
				.normalize()
			const t = (j - 3) / (segments - 3)
			const r =
				length * (0.1 + 0.08 * Math.sin(Math.PI * (0.25 + 0.6 * t))) * (0.8 + random() * 0.4)
			fan(path[j], axis, along, r)
		}
		const last = path[segments]
			.clone()
			.sub(path[segments - 1])
			.normalize()
		fan(path[segments], last, new THREE.Vector3(0, 1, 0).cross(last).normalize(), length * 0.1)
	}

	// The main crown sits in the seam a forearm in from the lip, where the sun reaches, and
	// its fronds lean along the jamb so the stone stays behind them. A smaller crown hangs
	// lower down the same seam, half in the jamb's shade.
	const main = corner + 0.3
	const low = corner + 0.47
	cushion(main + 0.01, joint, 5)
	cushion(low, joint - 0.2, 3)
	frond(main, joint + 0.01, -0.35, 0.95, 0.34, 2.1)
	frond(main + 0.02, joint + 0.02, 0.15, 1.15, 0.3, 2.3)
	frond(main + 0.03, joint, 0.6, 0.8, 0.27, 1.9)
	frond(main - 0.01, joint - 0.01, -0.7, 0.5, 0.22, 1.6)
	frond(main + 0.02, joint + 0.02, 0.3, 1.35, 0.17, 2.4)
	frond(low, joint - 0.19, 0.75, 0.7, 0.2, 1.8)
	frond(low + 0.01, joint - 0.2, 0.3, 0.95, 0.14, 2)

	return kit.finish('maidenhair-ferns')
}
