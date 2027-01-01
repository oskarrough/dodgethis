import * as THREE from 'three'
import { makeStyleMaterial, styleId } from '../../core/stylepass.js'

const { sin, PI } = Math
const PIP_LIT = styleId('teamB')
const PIP_DIM = styleId('ink')

// Pocket Puffer: a small, proud Puffer riding in the player's glove (docs/ideas.md #2).
// Spits three balls, growing thinner with each click. Once flat he draws a fresh breath ONLY while
// you move, puffing back up to three. Driven purely from `slice.puffer` so replays match live play.
export function createPocketPuffer(root, own) {
	const group = new THREE.Group()
	group.visible = false
	root.add(group)

	const honey = own(makeStyleMaterial('pufferHoney'))
	const bellyMat = own(makeStyleMaterial('cream'))
	const ink = own(makeStyleMaterial('ink'))
	const lipMat = own(makeStyleMaterial('teamB'))

	const body = new THREE.Group()
	group.add(body)

	const sphere = new THREE.Mesh(own(new THREE.SphereGeometry(0.088, 16, 12)), honey)
	body.add(sphere)

	const belly = new THREE.Mesh(own(new THREE.SphereGeometry(0.076, 14, 10)), bellyMat)
	belly.position.set(0, -0.022, -0.014)
	body.add(belly)

	// Proud forward spout lips facing the target (-Z in eye space)
	const lip = new THREE.Mesh(own(new THREE.TorusGeometry(0.026, 0.011, 8, 14)), lipMat)
	lip.position.set(0, 0.008, -0.086)
	body.add(lip)

	// Two bright eyes perched high on his brow
	for (const side of [-1, 1]) {
		const eye = new THREE.Mesh(own(new THREE.SphereGeometry(0.016, 8, 6)), bellyMat)
		eye.position.set(side * 0.044, 0.046, -0.062)
		body.add(eye)
		const pupil = new THREE.Mesh(own(new THREE.SphereGeometry(0.008, 8, 6)), ink)
		pupil.position.set(side * 0.046, 0.048, -0.074)
		body.add(pupil)
	}

	// Crown of tiny blunt prickles
	const thornGeo = own(new THREE.ConeGeometry(0.012, 0.028, 6))
	for (const [x, y, z, rx, rz] of [
		[0, 0.092, 0.01, 0.1, 0],
		[-0.045, 0.08, 0.02, 0.15, 0.45],
		[0.045, 0.08, 0.02, 0.15, -0.45],
		[0, 0.074, 0.062, -0.6, 0],
	]) {
		const spike = new THREE.Mesh(thornGeo, honey)
		spike.position.set(x, y, z)
		spike.rotation.set(rx, 0, rz)
		body.add(spike)
	}

	// Three crisp diegetic shot pips hovering cleanly along his back so ammo reads in peripheral vision.
	const pipGeo = own(new THREE.SphereGeometry(0.014, 10, 8))
	const pips = [-1, 0, 1].map((slot) => {
		const mat = own(makeStyleMaterial('teamB'))
		const mesh = new THREE.Mesh(pipGeo, mat)
		mesh.position.set(slot * 0.036, 0.118, 0.01)
		group.add(mesh)
		return { mesh, mat }
	})

	function show(palm, seat, state, t) {
		group.visible = !!state
		if (!state) return
		group.position.copy(seat).applyQuaternion(palm.quaternion).add(palm.position)
		group.quaternion.copy(palm.quaternion)
		group.scale.setScalar(1.22)

		const { ammo = 3, max = 3, breath = 1, reloading = false, spitAt = -Infinity } = state
		const fullness = reloading ? 0.24 + 0.76 * breath : 0.24 + (0.76 * ammo) / max
		const spitAge = Math.max(0, t - spitAt)
		const recoil = spitAge < 0.16 ? sin((spitAge / 0.16) * PI) : 0
		const heave = reloading ? 0.05 * sin(t * 14) : 0.025 * sin(t * 4.2)

		// Deflates unmistakably with each shot (3 -> 2 -> 1 -> flat pancake) and stretches on spit!
		const sx = (0.55 + 0.45 * fullness) * (1 - 0.16 * recoil) + heave
		const sy = (0.28 + 0.72 * fullness) * (1 - 0.12 * recoil) + heave * 0.8
		const sz = (0.72 + 0.28 * fullness) * (1 + 0.34 * recoil)
		body.scale.set(sx, sy, sz)
		body.position.set(0, -0.045 * (1 - fullness), 0.025 * recoil)

		pips.forEach(({ mesh, mat }, i) => {
			const filled = reloading ? breath >= (i + 1) / max : i < ammo
			mat.uniforms.uStyleId.value = filled ? PIP_LIT : PIP_DIM
			const pulse = reloading && !filled && breath > i / max ? 0.7 + 0.35 * sin(t * 16) : 1
			mesh.scale.setScalar((filled ? 1.15 : 0.55) * pulse)
		})
	}

	return { show }
}
