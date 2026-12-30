import * as THREE from 'three'
import { makeStyleMaterial, styleId } from '../../core/stylepass.js'

// A ball from the kiln in the glove. The leather takes colour with each step, the smoke thickens and
// the fingers begin to hop. In the last half step the glove blinks: throw it now.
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

	function shake(pose, burn, dt) {
		time += dt
		const last = burn > LAST
		leather.uniforms.uStyleId.value =
			last && time % 0.2 < 0.12 ? alarm : leathers[Math.min(2, Math.floor(burn * 3 + 1e-6))]
		if (burn) {
			const jitter = 0.002 + 0.011 * burn * burn
			pose[0] += jitter * Math.sin(61 * time)
			pose[1] += jitter * Math.sin(47 * time + 1)
			pose[6] -= 0.22 * burn * (0.5 + 0.5 * Math.sin(19 * time)) // the fingers hop off it
			pose[7] += 0.35 * burn
		}
		hot += (burn - hot) * Math.min(1, 8 * dt)
		const count = burn ? Math.ceil(PUFFS * (0.2 + 0.8 * burn)) : 0
		for (const [i, puff] of puffs.entries()) {
			puff.age += dt * (0.9 + 0.7 * hot)
			if (puff.age >= 1) puff.age %= 1
			const k = puff.age
			puff.mesh.visible = i < count && burn > 0.02
			if (!puff.mesh.visible) continue
			const size = (0.008 + 0.017 * burn) * Math.sin(Math.PI * Math.min(1, k * 1.05 + 0.02))
			puff.mesh.scale.setScalar(Math.max(0.0001, size))
			puff.mesh.position.set(
				pose[0] + 0.05 * Math.sin(2.4 * i + 4 * k),
				pose[1] + 0.07 + 0.2 * k,
				pose[2] - 0.05 + 0.03 * Math.cos(3.1 * i),
			)
		}
	}
	return { shake }
}
