import { Vector3 } from 'three'

export const up = new Vector3(0, 1, 0)
export const east = new Vector3(1, 0, 0)
export const south = new Vector3(0, 0, 1)

// A direction in the plane of a flower, measured round its throat.
export function radial(face, angle) {
	return new Vector3()
		.crossVectors(face, Math.abs(face.x) < 0.9 ? east : south)
		.normalize()
		.applyAxisAngle(face, angle)
}

// A folded blade. The tips of the swords still point up; the grass turns right over.
export function sword(kit, foot, reach, height, droop, width, colour, rib) {
	const across = reach.clone().normalize()
	const fold = new Vector3().crossVectors(up, across)
	for (let i = 0; i <= 5; i++) {
		const t = i / 5
		const at = foot
			.clone()
			.addScaledVector(reach, t * (0.25 + 0.75 * t))
			.addScaledVector(up, height * t - droop * t * t)
		const light = kit.daylight(at) * (0.55 + 0.5 * t)
		const w = width * (1 - t ** 3) * 0.5
		if (i === 2 || i === 4) kit.caster(at, w * 1.7)
		if (i === 5) {
			const tip = kit.point(at, rib, light)
			kit.triangle(tip - 3, tip - 2, tip)
			kit.triangle(tip - 2, tip - 1, tip)
			break
		}
		const a = kit.point(at.clone().addScaledVector(across, -w), colour, light)
		kit.point(at.clone().addScaledVector(fold, w * 0.38), rib, light)
		kit.point(at.clone().addScaledVector(across, w), colour, light * 0.65)
		if (i)
			for (const k of [a, a + 1]) {
				kit.triangle(k - 3, k, k + 1)
				kit.triangle(k + 1, k - 2, k - 3)
			}
	}
}
