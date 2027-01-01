import * as THREE from 'three'
import { makeStyleMaterial, styleId } from '../../core/stylepass.js'

// A ball from the kiln in the glove. The leather takes colour with each step, the smoke thickens and
// the fingers begin to hop. In the last half step the glove blinks: throw it now.
// `shake` is the live glove. `show` draws any recorded instant from its time alone, so a replay can
// run backwards: in the glove's own eyes, or on the figure, whose smoke hangs in `root`.
const leathers = ['cream', 'skimmerSail', 'portalSpicy'].map(styleId)
const alarm = styleId('teamB')
const LAST = 0.83 // share of the burn after which it blinks
const PUFFS = 7

export function createScorch(root, palm, own) {
	let leather
	palm.traverse((o) => (leather ??= o.material))
	const smoke = own(makeStyleMaterial('cream', { flat: true }))
	const shape = own(new THREE.IcosahedronGeometry(1, 1))
	const puffs = Array.from({ length: PUFFS }, (_, i) => {
		const mesh = new THREE.Mesh(shape, smoke)
		mesh.visible = false
		root.add(mesh)
		return { mesh, age: i / PUFFS }
	})
	let time = 0
	let hot = 0

	function colour(burn, t) {
		const last = burn > LAST
		leather.uniforms.uStyleId.value =
			last && t % 0.2 < 0.12 ? alarm : leathers[Math.min(2, Math.floor(burn * 3 + 1e-6))]
	}
	function smoulder(pose, burn) {
		const count = burn ? Math.ceil(PUFFS * (0.2 + 0.8 * burn)) : 0
		for (const [i, { mesh, age: k }] of puffs.entries()) {
			mesh.visible = i < count && burn > 0.02
			if (!mesh.visible) continue
			const size = (0.008 + 0.017 * burn) * Math.sin(Math.PI * Math.min(1, k * 1.05 + 0.02))
			mesh.scale.setScalar(Math.max(0.0001, size))
			mesh.position.set(
				pose[0] + 0.05 * Math.sin(2.4 * i + 4 * k),
				pose[1] + 0.07 + 0.2 * k,
				pose[2] - 0.05 + 0.03 * Math.cos(3.1 * i),
			)
		}
	}
	function show(pose, burn, t) {
		colour(burn, t)
		for (const [i, puff] of puffs.entries()) puff.age = (1.3 * t + i / PUFFS) % 1
		smoulder(pose, burn)
	}

	function shake(pose, burn, dt) {
		time += dt
		colour(burn, time)
		if (burn) {
			const jitter = 0.002 + 0.011 * burn * burn
			pose[0] += jitter * Math.sin(61 * time)
			pose[1] += jitter * Math.sin(47 * time + 1)
			pose[6] -= 0.22 * burn * (0.5 + 0.5 * Math.sin(19 * time)) // the fingers hop off it
			pose[7] += 0.35 * burn
		}
		hot += (burn - hot) * Math.min(1, 8 * dt)
		for (const puff of puffs) {
			puff.age += dt * (0.9 + 0.7 * hot)
			if (puff.age >= 1) puff.age %= 1
		}
		smoulder(pose, burn)
	}
	return { shake, show }
}
