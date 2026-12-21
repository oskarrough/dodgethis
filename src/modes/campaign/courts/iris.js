import { Color, Vector3 } from 'three'
import { plantKit } from './plant-kit.js'
import { east, radial, south, sword, up } from './flower-forms.js'

// A rhizome follows the foot of the glazed lip at the Baths, just east of the
// sinking gate. Each year's growth adds another flat fan, at a different angle.
export function addIris(uniforms) {
	const kit = plantKit(uniforms, 251)
	const { daylight, blade, wire, random } = kit
	const jade = new Color('#487668'),
		edge = new Color('#acc89c'),
		stalk = new Color('#7f9b72')
	const violet = new Color('#674784'),
		iris = new Color('#9873bd'),
		lilac = new Color('#e1cdf6')
	const ivory = new Color('#fff1da'),
		beard = new Color('#efb869')

	function bloom(at, phase, r) {
		const light = daylight(at)
		for (let i = 0; i < 3; i++) {
			// Standards curl inwards above the flower.
			const out = radial(up, phase + (i * 2 * Math.PI) / 3)
			const across = new Vector3().crossVectors(up, out)
			const rise = up.clone().addScaledVector(out, 0.16).normalize()
			blade(at, rise, across, r * (0.92 + random() * 0.18), {
				heart: iris,
				rim: lilac,
				width: 0.69,
				lift: -0.33,
				light,
				lobe: 0.07,
				sides: 14,
			})

			// Between them, the three falls turn down over a knee. A fine ochre
			// beard runs along the white tongue and out onto the hanging petal.
			const run = out.negate().addScaledVector(up, 0.15).normalize()
			const knee = at.clone().addScaledVector(run, r * 0.64)
			const hang = run.clone().addScaledVector(up, -1.68).normalize()
			wire([at, knee], 0.007, 0.009, light, iris)
			blade(knee, hang, across, r * 0.82, {
				heart: iris,
				rim: violet,
				width: 0.97,
				light,
				lift: -0.21,
				sides: 14,
				lobe: 0.055,
			})
			blade(at, run, across, r * 0.84, { heart: ivory, rim: iris, width: 0.46, lift: -0.12, light })
			const peak = knee.clone().addScaledVector(up, r * 0.09)
			wire(
				[
					at,
					at.clone().lerp(peak, 0.6).addScaledVector(up, 0.009),
					peak,
					knee.clone().addScaledVector(run, r * 0.17),
				],
				0.003,
				0.0045,
				light,
				beard,
			)
		}
	}

	const paving = 0.018
	function fan(x, z, angle, scale, height, lean, phase) {
		const foot = new Vector3(x, paving, z)
		kit.stain(foot.clone().setY(paving + 0.002), south, east, scale * 0.096, scale * 0.215, 0.32)
		for (let i = -3; i <= 3; i++) {
			const sweep = angle + random() * 0.22
			const reach = new Vector3(
				Math.cos(sweep) * i * 0.093,
				0,
				Math.sin(sweep) * i * 0.093 + 0.078,
			).multiplyScalar(scale)
			const h = (0.79 - 0.08 * Math.abs(i) + random() * 0.12) * scale
			sword(kit, foot, reach, h, (i * i * scale) / 50, 0.051 * scale, jade, edge)
		}
		if (!height) return
		const top = foot.clone().add(new Vector3(lean, height, 0.13))
		const fork = foot
			.clone()
			.lerp(top, 0.72)
			.addScaledVector(east, -lean * 0.47)
		wire([foot, fork, top], 0.012, 0.0065, daylight(fork), stalk)
		bloom(top, phase, 0.117 * scale)

		const bud = fork.clone().add(new Vector3(-lean * 0.78, 0.137, 0.054))
		const axis = new Vector3(-lean, 0.42, 0).normalize()
		wire([fork, bud], 0.007, 0.005, daylight(bud), stalk)
		for (const sign of [-1, 1]) {
			const side = new Vector3(0, 0, sign)
			blade(bud, axis, side, 0.12, {
				heart: violet,
				rim: iris,
				width: 0.3,
				lift: 0.14,
				light: daylight(bud),
			})
			blade(bud, axis, side, 0.083, {
				heart: jade,
				rim: edge,
				width: 0.42,
				lift: 0.24,
				light: daylight(bud),
			})
		}
	}
	fan(-11.22, -22.03, 0.13, 0.64)
	fan(-11.01, -22.13, -0.39, 1, 0.98, -0.155, 0.45)
	fan(-10.68, -22.11, 0.41, 0.9, 0.72, 0.13, -0.94)
	fan(-10.38, -22.18, 0.12, 0.68)
	fan(-9.73, -22.07, -0.55, 0.39)
	// The wall's belly is inset 25 mm between foot and cap.
	kit.cast({
		at: new Vector3(0, 0, -22.275),
		normal: south,
		within: (p) => p.y > 0.3 && p.y < 1.18,
		reach: 0.35,
		strength: 0.21,
	})
	return kit.finish('wild-iris')
}
