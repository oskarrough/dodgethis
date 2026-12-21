import * as THREE from 'three'
import { plantKit } from './plant-kit.js'

// A caper bush on the Aqueduct quay. It has rooted in the joint at the foot of the north
// quay's west bollard, where nobody sweeps, and sends its stems across the warm coping and
// over the lip toward the basin, hung with round grey-green leaves. Halfway down the sunlit
// face it has opened one flower: four ivory petals and a burst of lilac stamens.
const coping = { top: 0.9, face: 83.095, from: -16.5, to: -11.2, back: 81.85 }
const wall = { face: 83.05, top: 0.72 } // the biscuit course under the coping, set back a little
const root = new THREE.Vector3(-15.66, coping.top, 82.88) // beside the bollard's south-east foot

export function addCaper(uniforms) {
	const kit = plantKit(uniforms, 6151)
	const { daylight, wire, blade, dome, random } = kit
	const bark = new THREE.Color('#8a5c4f'),
		heart = new THREE.Color('#6c8c7b'),
		leaf = new THREE.Color('#a7bfa3'),
		soil = new THREE.Color('#8d6a55'),
		grit = new THREE.Color('#6a4b42'),
		ivory = new THREE.Color('#fbf2df'),
		cream = new THREE.Color('#f2e4c6'),
		lilac = new THREE.Color('#ad8dc2'),
		pollen = new THREE.Color('#f1d590')
	const up = new THREE.Vector3(0, 1, 0)
	const out = new THREE.Vector3(0, 0, 1)

	// A little crust of soil in the joint, and the stems' woody knot above it.
	for (let i = 0; i < 4; i++) {
		const at = root
			.clone()
			.add(new THREE.Vector3((random() - 0.3) * 0.08, 0, (random() - 0.5) * 0.06))
		dome(at, up, 0.02 + random() * 0.016, {
			top: soil,
			foot: grit,
			light: daylight(at),
			squash: 0.5,
		})
	}

	// The surface a point sits nearest, so a leaf lies on the stone beneath it.
	const surface = (p) => (p.z > coping.face - 0.02 ? out : up)

	// One stem from the root: across the coping to the lip, then down the face, its tip
	// turning out and up again as capers do. Returns the points it passes through.
	function stem(x, z, hang, curl) {
		const path = [root.clone().add(new THREE.Vector3(0, 0.02, 0))]
		const lip = new THREE.Vector3(x, coping.top + 0.025, coping.face + 0.012)
		const rise = root
			.clone()
			.lerp(lip, 0.45)
			.setY(coping.top + 0.05 + random() * 0.025)
		path.push(rise, lip)
		if (hang > 0) {
			const steps = 5
			for (let j = 1; j <= steps; j++) {
				const t = j / steps
				const y = coping.top - hang * t
				// Hang clear of the coping's lip all the way down, never tucked under it.
				const off = coping.face + 0.016 + curl * t * t
				path.push(new THREE.Vector3(x + curl * 0.6 * t, y + curl * 0.5 * t * t, off))
			}
		} else {
			path.push(lip.clone().add(new THREE.Vector3(z, -0.012, -0.03)))
		}
		const lit = daylight(path.at(-1))
		wire(path, 0.0055, 0.002, lit, bark)
		return path
	}

	// Round leaves in alternate pairs along a stem, each on a short stalk, lying out from
	// the surface below it and turned a little toward the sun.
	function leaves(path, from) {
		let hand = 1
		for (let j = from; j < path.length - 1; j++) {
			for (const t of [0.35, 0.8]) {
				const at = path[j].clone().lerp(path[j + 1], t)
				const along = path[j + 1].clone().sub(path[j]).normalize()
				const normal = surface(at).clone().addScaledVector(kit.toSun, 0.35).normalize()
				const side = new THREE.Vector3().crossVectors(normal, along).normalize()
				hand = -hand
				const axis = side
					.multiplyScalar(hand)
					.addScaledVector(along, 0.5)
					.addScaledVector(normal, 0.25)
					.normalize()
				const across = new THREE.Vector3().crossVectors(normal, axis).normalize()
				const r = 0.026 + random() * 0.016
				const foot = at.clone().addScaledVector(axis, 0.01)
				const light = daylight(foot)
				wire([at, foot], 0.0018, 0.0014, light, bark)
				blade(foot, axis, across, r, { heart, rim: leaf, light, lift: 0.1, sides: 12 })
			}
		}
	}

	// Three stems spill over the lip; two shorter ones creep along the coping toward the east.
	const hanging = [
		stem(-15.52, 0, 0.3, 0.035),
		stem(-15.36, 0, 0.21, 0.05),
		stem(-15.7, 0, 0.14, 0.03),
	]
	const creeping = [stem(-15.2, 0.12, 0, 0), stem(-15.45, 0.08, 0, 0)]
	for (const path of [...hanging, ...creeping]) leaves(path, 1)

	// The flower, on its own stalk off the longest stem, facing out across the water.
	const node = hanging[0][4]
	const centre = node.clone().add(new THREE.Vector3(0.035, 0.02, 0.05))
	const light = daylight(centre)
	wire(
		[
			node,
			node
				.clone()
				.lerp(centre, 0.5)
				.setZ(centre.z - 0.01),
			centre,
		],
		0.0022,
		0.0016,
		light,
		bark,
	)
	const face = out.clone().addScaledVector(up, 0.4).addScaledVector(kit.toSun, 0.2).normalize()
	const a0 = new THREE.Vector3().crossVectors(face, up).normalize()
	const b0 = new THREE.Vector3().crossVectors(face, a0)
	for (let i = 0; i < 4; i++) {
		const angle = Math.PI / 4 + (i * Math.PI) / 2 + (random() - 0.5) * 0.2
		const axis = a0
			.clone()
			.multiplyScalar(Math.cos(angle))
			.addScaledVector(b0, Math.sin(angle))
			.addScaledVector(face, -0.18)
			.normalize()
		const across = new THREE.Vector3().crossVectors(face, axis).normalize()
		const foot = centre.clone().addScaledVector(axis, 0.004)
		blade(foot, axis, across, 0.036, {
			heart: cream,
			rim: ivory,
			light,
			lift: -0.12,
			lobe: 0.05,
			sides: 12,
		})
	}
	// The stamens, long and fine, each with a pale anther, and one longer pistil.
	for (let i = 0; i < 16; i++) {
		const angle = i * 2.4
		const spread = 0.35 + random() * 0.4
		const dir = face
			.clone()
			.addScaledVector(a0, Math.cos(angle) * spread)
			.addScaledVector(b0, Math.sin(angle) * spread)
			.normalize()
		const length = 0.034 + random() * 0.018
		const tip = centre.clone().addScaledVector(dir, length).addScaledVector(up, -0.004)
		const mid = centre.clone().addScaledVector(dir, length * 0.55)
		wire([centre, mid, tip], 0.0009, 0.0006, light, lilac)
		kit.dome(tip, dir, 0.0022, { top: pollen, foot: pollen, light, squash: 1 })
	}
	const pistil = centre.clone().addScaledVector(face, 0.055).addScaledVector(up, -0.01)
	wire([centre, pistil], 0.0011, 0.0011, light, heart)

	// Shadows on the coping's top, its sunlit face and the course beneath.
	const along = (p) => p.x > coping.from && p.x < coping.to
	kit.cast({
		at: new THREE.Vector3(0, coping.top, 0),
		normal: up,
		within: (p) => along(p) && p.z > coping.back && p.z < coping.face,
		reach: 0.12,
	})
	kit.cast({
		at: new THREE.Vector3(0, 0, coping.face),
		normal: out,
		within: (p) => along(p) && p.y > wall.top && p.y < coping.top,
		reach: 0.08,
	})
	kit.cast({
		at: new THREE.Vector3(0, 0, wall.face),
		normal: out,
		within: (p) => along(p) && p.y > 0.3 && p.y < wall.top,
		reach: 0.1,
	})
	return kit.finish('caper-bush')
}
