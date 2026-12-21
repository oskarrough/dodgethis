import * as THREE from 'three'
import { places } from './regions.js'
import { plantKit } from './plant-kit.js'

// Aeoniums on Altamesa's lower gallery. A crack across the west sill, under the side arch
// that lets the low sun in, has let a clump of them take hold. The rosettes sit low and
// crowd one another out of the seam, their fleshy sage leaves edged in wine and their
// outer leaves lying down on the warm clay. From the old one in the middle a single thin
// stalk has risen, carrying a loose spray of pale star flowers.
const floor = places.altamesa.floor
const sill = { x0: 64.02, x1: 64.34, z0: 76.9, z1: 82.3, top: floor + 0.45 } // gallery() in altamesa.js
const crack = { x: (sill.x0 + sill.x1) / 2, z: 81.55 }

export function addAeonium(uniforms) {
	const kit = plantKit(uniforms, 8821)
	const { daylight, wire, blade, dome, stain, random } = kit
	const sage = new THREE.Color('#a3b98f'),
		pale = new THREE.Color('#c4d2a8'),
		wine = new THREE.Color('#7b3046'),
		stalk = new THREE.Color('#b4c08f'),
		petal = new THREE.Color('#f3ebc4'),
		petalTip = new THREE.Color('#fbf6de'),
		eye = new THREE.Color('#e2c066')
	const up = new THREE.Vector3(0, 1, 0)
	const alongZ = new THREE.Vector3(0, 0, 1),
		alongX = new THREE.Vector3(1, 0, 0)
	const at = (dx, dz) => new THREE.Vector3(crack.x + dx, sill.top, crack.z + dz)

	// One low rosette. Its crown sits just high enough that the outer leaves come down to
	// the clay; the stem is a stub hidden beneath them. Leaves spiral at the golden angle,
	// cupped at the heart and open at the rim. `lean` tips it out from the clump.
	function rosette(foot, count, size, lean) {
		const crown = foot
			.clone()
			.add(new THREE.Vector3(lean.x * size * 0.35, size * 0.24, lean.z * size * 0.35))
		wire([foot.clone().setY(foot.y - 0.01), foot, crown], size * 0.2, size * 0.17, 0.75, sage)
		stain(foot.clone().setY(sill.top + 0.003), alongZ, alongX, size * 0.75, size * 0.7, 0.42)
		const axisUp = up.clone().addScaledVector(lean, 0.9).normalize()
		const east = new THREE.Vector3().crossVectors(axisUp, alongZ).normalize()
		const north = new THREE.Vector3().crossVectors(axisUp, east)
		const phase = random() * Math.PI * 2
		for (let i = count - 1; i >= 0; i--) {
			const t = i / (count - 1) // 0 at the heart, 1 at the outside
			const angle = phase + i * 2.39996
			const out = east
				.clone()
				.multiplyScalar(Math.cos(angle))
				.addScaledVector(north, Math.sin(angle))
			const rise = 1.2 - 1.5 * t ** 0.75
			const axis = out
				.clone()
				.multiplyScalar(Math.cos(rise))
				.addScaledVector(axisUp, Math.sin(rise))
				.normalize()
			const across = new THREE.Vector3().crossVectors(axisUp, out).normalize()
			const length = size * (0.35 + 0.65 * Math.sqrt(t)) * (0.9 + random() * 0.2)
			const base = crown.clone().addScaledVector(out, size * 0.06 * t)
			blade(base, axis, across, length, {
				heart: t < 0.3 ? pale : sage,
				rim: wine,
				light: daylight(base.clone().addScaledVector(axis, length * 0.5)),
				lift: 0.16,
				band: 0.16 + 0.1 * t,
				width: 0.6,
				sides: 12,
			})
		}
		return crown
	}

	// The clump: the old rosette in the seam, its offsets pressed round it, each tipped
	// outward as they push each other aside.
	const shade = at(0, 0).setY(sill.top + 0.002)
	stain(shade, alongZ, alongX, 0.2, 0.15, 0.35)
	const heart = rosette(at(0, 0), 30, 0.068, new THREE.Vector3(-0.08, 0, 0.04))
	for (const [dx, dz, count, size] of [
		[0.06, 0.075, 20, 0.05],
		[-0.055, 0.065, 18, 0.046],
		[0.05, -0.08, 20, 0.05],
		[-0.06, -0.06, 16, 0.04],
		[0.01, 0.14, 12, 0.032],
		[-0.01, -0.145, 11, 0.03],
	]) {
		const lean = new THREE.Vector3(dx, 0, dz).normalize().multiplyScalar(0.55)
		rosette(at(dx, dz), count, size, lean)
	}

	// The flower stalk: up out of the heart, leaning a little to the sun, then a loose
	// spray of short branches, each tipped with a few six-pointed stars.
	const lean = new THREE.Vector3(-0.35, 0, 0.12)
	const path = []
	for (let j = 0; j <= 6; j++) {
		const t = j / 6
		path.push(
			heart.clone().add(new THREE.Vector3(lean.x * 0.12 * t * t, 0.21 * t, lean.z * 0.12 * t * t)),
		)
	}
	const lit = daylight(path.at(-1))
	wire(path, 0.0024, 0.0014, lit, stalk)
	// A few small leaves clasp the stalk on its way up.
	for (const j of [1, 2]) {
		const angle = j * 2.2
		const axis = new THREE.Vector3(Math.cos(angle), 0.6, Math.sin(angle)).normalize()
		const across = new THREE.Vector3().crossVectors(up, axis).normalize()
		blade(path[j], axis, across, 0.016, { heart: sage, rim: sage, light: lit, width: 0.5 })
	}
	function star(centre, facing) {
		const a0 = new THREE.Vector3().crossVectors(facing, alongZ).normalize()
		const b0 = new THREE.Vector3().crossVectors(facing, a0)
		const light = daylight(centre)
		for (let k = 0; k < 6; k++) {
			const angle = (k * Math.PI) / 3 + random() * 0.2
			const axis = a0
				.clone()
				.multiplyScalar(Math.cos(angle))
				.addScaledVector(b0, Math.sin(angle))
				.addScaledVector(facing, 0.12)
				.normalize()
			const across = new THREE.Vector3().crossVectors(facing, axis).normalize()
			blade(centre, axis, across, 0.0085, {
				heart: petal,
				rim: petalTip,
				light,
				width: 0.36,
				sides: 6,
			})
		}
		dome(centre, facing, 0.0022, { top: eye, foot: eye, light, squash: 1 })
	}
	for (let b = 0; b < 7; b++) {
		const from = path[3 + Math.min(3, Math.floor(b / 2))]
		const angle = b * 2.39996 + 0.4
		const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
		const reach = 0.03 + random() * 0.018
		const tip = from
			.clone()
			.addScaledVector(out, reach)
			.add(new THREE.Vector3(0, 0.012 + random() * 0.02, 0))
		const mid = from
			.clone()
			.lerp(tip, 0.5)
			.add(new THREE.Vector3(0, 0.008, 0))
		wire([from, mid, tip], 0.0013, 0.0009, lit, stalk)
		const facing = out.clone().multiplyScalar(0.6).add(up).normalize()
		star(tip, facing)
		if (b % 2 === 0) star(mid.clone().addScaledVector(out, 0.004), facing)
	}
	star(
		path
			.at(-1)
			.clone()
			.add(new THREE.Vector3(0, 0.004, 0)),
		up,
	)

	// Shadows on the sill's top and the gallery floor, both lit through the arch.
	kit.cast({
		at: new THREE.Vector3(0, sill.top, 0),
		normal: up,
		within: (p) => p.x > sill.x0 && p.x < sill.x1 && p.z > sill.z0 && p.z < sill.z1,
		reach: 0.3,
	})
	kit.cast({
		at: new THREE.Vector3(0, floor, 0),
		normal: up,
		within: (p) => p.x > sill.x1 && p.x < 67 && p.z > 76.1 && p.z < 82.8,
		reach: 0.75,
	})
	return kit.finish('aeonium-family')
}
