import * as THREE from 'three'
import { nightGlow } from './night.js'
import { places } from './regions.js'
import { plantKit } from './plant-kit.js'

// Honesty in the Mirrors. Last year's plants have gone to seed in the far south corner of
// each terrace, where the kerbs meet: thin straw stems carrying flat paper discs, most of
// them long since emptied of their seeds. The two clumps answer each other across the drop
// stem for stem, as everything here does, save that on East Glass one disc has come loose
// and lies on the paving.
const paving = 0.002 // addTerrace's safeY(0)
const kerb = 0.28 // its kerbs' thickness

export function addHonesty(uniforms) {
	const kit = plantKit(uniforms, 2203)
	const { daylight, wire, blade, dome } = kit
	const straw = new THREE.Color('#ad977f'),
		plum = new THREE.Color('#8f7b8e'),
		paper = new THREE.Color('#eeeae6'),
		sheen = new THREE.Color('#e2dade'),
		satin = new THREE.Color('#d9d1d8'),
		ghost = new THREE.Color('#bfb1bb'),
		vein = new THREE.Color('#cbbfc8'),
		moss = new THREE.Color('#6f8a55'),
		mossTop = new THREE.Color('#9db66d'),
		withered = new THREE.Color('#8e8f68'),
		dry = new THREE.Color('#b3a77d')
	const up = new THREE.Vector3(0, 1, 0)

	// The one clump, drawn for either terrace: `side` -1 is West Glass, 1 is East Glass,
	// mirrored about Heltborg's axis like the stone itself.
	function clump(side) {
		const glass = side < 0 ? places.westGlass : places.eastGlass
		const outer = glass.x + (side * glass.w) / 2 - side * kerb
		const south = glass.z + glass.d / 2 - kerb
		// Local x runs away from the outer kerb toward the axis, local z away from the south kerb.
		const at = (u, y, v) => new THREE.Vector3(outer - side * u, y, south - v)
		let s = 2203
		const random = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
		// A viewer on the same terrace, a few strides in toward the arches.
		const viewer = at(2.6, 1.05, 2.4)
		const foot = at(0.17, paving, 0.16)

		// Moss in the corner joint, and the rosette of withered leaves the stems rose from.
		for (let i = 0; i < 4; i++) {
			const p = at(0.05 + random() * 0.2, paving, 0.04 + random() * 0.16)
			dome(p, up, 0.025 + random() * 0.02, { top: mossTop, foot: moss, light: daylight(p) })
		}
		for (let i = 0; i < 5; i++) {
			const a = i * 1.3 + random() * 0.4
			const axis = new THREE.Vector3(-side * Math.cos(a), -0.15, -Math.sin(a)).normalize()
			const across = new THREE.Vector3().crossVectors(up, axis).normalize()
			const p = foot
				.clone()
				.addScaledVector(axis, 0.015)
				.setY(paving + 0.03)
			const tint = withered.clone().lerp(dry, random() * 0.7)
			blade(p, axis, across, 0.065 + random() * 0.03, {
				heart: tint,
				rim: dry,
				light: daylight(p),
				lift: 0.15,
				lobe: 0.06,
				sides: 12,
			})
		}

		// A seed disc on a hair stalk, turned mostly toward the viewer.
		function disc(node, lean) {
			const stalk = node
				.clone()
				.add(new THREE.Vector3(lean.x * 0.02, -0.006 - random() * 0.01, lean.z * 0.02))
			const light = daylight(stalk)
			wire([node, stalk], 0.0012, 0.001, light, straw)
			const toward = viewer.clone().sub(stalk).normalize()
			const normal = toward
				.multiplyScalar(0.6)
				.add(new THREE.Vector3(side * (random() - 0.5), random() * 0.4, random() - 0.5))
				.normalize()
			const hang = new THREE.Vector3(0, -1, 0).addScaledVector(normal, 0.3).normalize()
			const axis = hang.addScaledVector(normal, -hang.dot(normal)).normalize()
			const across = new THREE.Vector3().crossVectors(normal, axis).normalize()
			const r = 0.042 + random() * 0.016
			const lit = light > 0.9
			blade(stalk, axis, across, r, {
				heart: lit ? paper : satin,
				rim: lit ? sheen : plum,
				light: lit ? 1.02 : light,
				band: 0.07,
				sides: 14,
				width: 0.88,
			})
			// The faint vein down the middle of the membrane.
			const tip = stalk.clone().addScaledVector(axis, r * 0.9)
			wire([stalk, tip], 0.0006, 0.0004, light * 0.95, vein)
			// Most discs have shed their seeds. A few still hold one or two, small and
			// lopsided, seen faintly through the paper.
			if (seedRandom() < 0.3) {
				const count = seedRandom() < 0.6 ? 1 : 2
				for (let k = 0; k < count; k++) pip(stalk, axis, across, normal, r, light)
			}
		}

		let t = 911
		const seedRandom = () => (t = (Math.imul(1664525, t) + 1013904223) >>> 0) / 4294967296
		function pip(stalk, axis, across, normal, r, light) {
			const p = stalk
				.clone()
				.addScaledVector(axis, r * (0.25 + 0.4 * seedRandom()))
				.addScaledVector(across, r * 0.3 * (seedRandom() - 0.5))
			const tilt = axis
				.clone()
				.addScaledVector(across, seedRandom() - 0.5)
				.normalize()
			const turn = new THREE.Vector3().crossVectors(normal, tilt).normalize()
			const size = r * (0.08 + 0.05 * seedRandom())
			for (const f of [1, -1]) {
				const q = p.clone().addScaledVector(normal, f * 0.0012)
				blade(q, tilt, turn, size, { heart: ghost, rim: ghost, light, sides: 6, width: 0.7 })
			}
		}

		// Four stems, the tallest leaning out from the corner, each branching once or twice
		// and hung with discs on the upper half.
		for (const [height, lean, branches] of [
			[0.78, 0.1, 3],
			[0.66, 0.18, 2],
			[0.55, 0.26, 2],
			[0.4, 0.06, 1],
		]) {
			const angle = 0.75 + (random() - 0.5) * 1.1
			const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
			const base = foot
				.clone()
				.add(new THREE.Vector3((random() - 0.5) * 0.04, 0, (random() - 0.5) * 0.04))
			const path = []
			for (let j = 0; j <= 6; j++) {
				const t = j / 6
				const reach = lean * height * t * t
				// Local u, v back into world x, z.
				path.push(
					base.clone().add(new THREE.Vector3(-side * dir.x * reach, height * t, -dir.z * reach)),
				)
			}
			const lit = daylight(path.at(-1))
			wire(path, 0.0034, 0.0016, lit, straw)
			for (let b = 0; b < branches; b++) {
				const from = path[3 + b]
				const turn = angle + (b % 2 ? 1 : -1) * (0.6 + random() * 0.5)
				const bend = new THREE.Vector3(-side * Math.cos(turn), 0, -Math.sin(turn))
				const twig = [
					from,
					from
						.clone()
						.addScaledVector(bend, 0.05)
						.add(new THREE.Vector3(0, 0.06, 0)),
					from
						.clone()
						.addScaledVector(bend, 0.08)
						.add(new THREE.Vector3(0, 0.13, 0)),
				]
				wire(twig, 0.0022, 0.0013, daylight(twig[2]), straw)
				disc(twig[1], bend)
				disc(twig[2], bend)
			}
			for (const j of [4, 5, 6]) disc(path[j], new THREE.Vector3(-side * dir.x, 0, -dir.z))
		}

		// Shadows on the terrace paving, and on the outer kerb's inner face where it is lit.
		const inside = (p) =>
			Math.abs(p.x - glass.x) < glass.w / 2 - kerb && Math.abs(p.z - glass.z) < glass.d / 2 - kerb
		kit.cast({ at: foot, normal: up, within: inside, reach: 0.9, strength: 0.22 })
		kit.cast({
			at: at(0, 0, 0),
			normal: new THREE.Vector3(-side, 0, 0),
			within: (p) => p.y > paving && p.y < paving + 0.36 && Math.abs(p.z - glass.z) < glass.d / 2,
			reach: 0.5,
			strength: 0.22,
		})
		return at
	}

	clump(-1)
	const east = clump(1)
	// The asymmetry: one disc loose on East Glass, lying flat a stride out from its clump.
	const loose = east(0.62, paving + 0.004, 0.48)
	const light = daylight(loose)
	const axis = new THREE.Vector3(0.4, 0, -1).normalize()
	blade(loose, axis, new THREE.Vector3().crossVectors(up, axis), 0.05, {
		heart: paper,
		rim: sheen,
		light,
		band: 0.07,
		sides: 14,
	})
	// Two of its seeds still in it, faint and lopsided like the rest.
	for (const [along, off, size] of [
		[0.017, 0.004, 0.0068],
		[0.03, -0.006, 0.0052],
	])
		blade(
			loose
				.clone()
				.addScaledVector(axis, along)
				.addScaledVector(new THREE.Vector3().crossVectors(up, axis), off)
				.setY(paving + 0.0055),
			axis,
			new THREE.Vector3().crossVectors(up, axis),
			size,
			{ heart: ghost, rim: ghost, light, sides: 6, width: 0.7 },
		)
	const plant = kit.finish('honesty')
	// The old name for it is moonwort, and after dark the paper discs earn it.
	nightGlow(plant.group.children[0], 0.6)
	return plant
}
