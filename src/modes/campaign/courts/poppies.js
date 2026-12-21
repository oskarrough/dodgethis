import { Color, Vector3 } from 'three'
import { plantKit } from './plant-kit.js'
import { east, radial, south, up } from './flower-forms.js'

// The right reveal of Potter's gate. One crack runs back along the oxide jamb,
// then turns the corner into the sun. The tallest poppy stands clear of the kiln.
export function addPoppies(uniforms) {
	const kit = plantKit(uniforms, 211)
	const { blade, wire, dome, daylight, random } = kit
	const stalk = new Color('#778152'),
		sage = new Color('#aeb882'),
		shadow = new Color('#496455')
	const peach = new Color('#ffb183'),
		paper = new Color('#ffdab0'),
		coral = new Color('#e27657')
	const eye = new Color('#382c45'),
		pollen = new Color('#e8bc83')

	function flower(at, face, size, cup) {
		const light = daylight(at)
		// Two broad, crinkled outer petals hold a second pair at right angles.
		const phase = random() * Math.PI
		for (let i = 0; i < 4; i++) {
			const out = radial(face, phase + (i * Math.PI) / 2 + random() * 0.13)
			const axis = out
				.clone()
				.addScaledVector(face, cup + (i % 2) * 0.3)
				.normalize()
			const across = new Vector3().crossVectors(face, out)
			blade(at, axis, across, size * (0.94 + random() * 0.14), {
				heart: i % 2 ? peach : coral,
				rim: i % 2 ? paper : peach,
				light,
				width: 1.46,
				lift: -0.16,
				lobe: 0.09,
				sides: 18,
			})
		}
		dome(at, face, size * 0.3, { top: eye, foot: eye, light, squash: 0.6 })
		const crown = at.clone().addScaledVector(face, size * 0.16)
		dome(crown, face, size * 0.105, { top: sage, foot: stalk, light })
		for (let i = 0; i < 14; i++) {
			const out = radial(face, i * 0.449)
			const tip = crown
				.clone()
				.addScaledVector(out, size * (0.22 + random() * 0.09))
				.addScaledVector(face, size * 0.1)
			wire([at, tip], 0.0016, 0.001, light, eye)
			wire([tip, tip.clone().addScaledVector(out, 0.005)], 0.002, 0.0014, light, pollen)
		}
	}

	// The stems straighten only when the flower opens. In bud, the two halves of
	// the green case hang upside down with a slip of colour between them.
	function bud(top, out) {
		const neck = top.clone().addScaledVector(out, 0.061).addScaledVector(up, 0.012)
		const hook = neck.clone().addScaledVector(out, 0.012).addScaledVector(up, -0.033)
		const light = daylight(neck)
		wire(
			[top, top.clone().addScaledVector(up, 0.032).addScaledVector(out, 0.032), neck, hook],
			0.0037,
			0.0025,
			light,
			stalk,
		)
		const down = out.clone().multiplyScalar(0.25).sub(up).normalize()
		for (const a of [0, Math.PI]) {
			blade(hook, down, radial(down, a), 0.057, {
				heart: sage,
				rim: stalk,
				lift: 0.26,
				width: 0.57,
				light,
			})
		}
		dome(hook.clone().addScaledVector(down, 0.052), down, 0.008, { top: peach, foot: coral, light })
	}

	function shoot(x, z, dx, height, dz, size, cup) {
		const foot = new Vector3(x, 0, z)
		const top = new Vector3(x + dx, height, z + dz)
		const knee = foot.clone().lerp(top, 0.39).addScaledVector(east, -0.045)
		const bend = top
			.clone()
			.addScaledVector(up, -height * 0.24)
			.addScaledVector(south, -dz * 0.35)
		wire([foot, knee, bend, top], 0.0055, 0.0036, daylight(knee), stalk)
		if (size) flower(top, new Vector3(-0.65, 0.74, 0.38 + dz * 2).normalize(), size, cup)
		else bud(top, new Vector3(dx, 0, dz).normalize())

		kit.stain(foot.clone().setY(0.003), south, east, 0.14, 0.063, 0.52)
		for (let i = 0; i < 6; i++) {
			const at = foot.clone().lerp(knee, i < 4 ? 0.05 : 0.5 + 0.31 * (i - 4))
			const axis = new Vector3(
				-random(),
				0.22 + random() * 0.5,
				(i % 2 ? 1 : -1) * random(),
			).normalize()
			const across = new Vector3().crossVectors(up, axis).normalize()
			blade(at, axis, across, 0.095 + random() * 0.09, {
				heart: shadow,
				rim: sage,
				light: daylight(at),
				width: 0.39,
				sides: 16,
				lobe: 0.39,
				lift: 0.08,
			})
		}
	}

	shoot(-2.24, -2.34, -0.13, 0.42, -0.08, 0.07, 0.87)
	shoot(-2.24, -1.84, -0.16, 0.84, -0.04, 0.105, 0.46)
	shoot(-2.26, -1.79, -0.27, 0.57, -0.17)
	shoot(-2.24, -1.48, -0.08, 0.64, 0.16, 0.09, 0.24)
	shoot(-2.13, -1.2, -0.06, 0.39, 0.09)
	kit.cast({
		at: new Vector3(-2.15, 0, 0),
		normal: east.clone().negate(),
		within: (p) => p.y > 0.19 && p.z > -2.45 && p.z < -1.45,
		strength: 0.19,
	})
	kit.cast({ at: new Vector3(), normal: up, within: (p) => p.x < -2.24, reach: 0.23 })
	return kit.finish('apricot-poppies')
}
