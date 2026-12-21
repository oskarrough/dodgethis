import { Color, Vector3 } from 'three'
import { plantKit } from './plant-kit.js'
import { east, radial, south, sword, up } from './flower-forms.js'

// On the exposed span east of the Sluice even the short grass lies over
// towards High Bastion. Only the long stems clear the north parapet.
export function addHaresTail(uniforms) {
	const kit = plantKit(uniforms, 576)
	const { daylight, random, blade, wire } = kit
	const straw = new Color('#b69870'),
		olive = new Color('#817d50'),
		flax = new Color('#ddc987')
	const silk = new Color('#fff5df'),
		pearl = new Color('#e7d9d4'),
		husk = new Color('#d0a88b')

	function ear(at, axis, size) {
		const light = daylight(at)
		for (let i = 0; i < 5; i++) {
			const out = radial(axis, i * Math.PI * 0.4)
			const across = new Vector3().crossVectors(out, axis)
			blade(at, axis, across, size, {
				heart: i < 2 ? pearl : silk,
				rim: pearl,
				width: 0.52,
				lift: 0.32,
				light,
			})
			// Stray awns break the outline. Their tips all run with the wind.
			for (let j = 0; j < 4; j++) {
				const side = radial(axis, (i + j / 4) * Math.PI * 0.4)
				const t = random() * 0.82
				const foot = at
					.clone()
					.addScaledVector(axis, size * t)
					.addScaledVector(side, size * 0.11)
				const reach = size * (0.25 + 0.18 * random())
				const tip = foot
					.clone()
					.addScaledVector(axis, reach)
					.addScaledVector(side, size * (0.28 - 0.18 * t))
				const a = kit.point(foot, t < 0.3 ? husk : pearl, light)
				kit.point(foot.clone().addScaledVector(across, 0.007), pearl, light)
				kit.point(tip, silk, light)
				kit.triangle(a, a + 1, a + 2)
			}
		}
	}

	const deck = 3.6
	function tuft(x, z, scale, stems) {
		const root = new Vector3(x, deck, z)
		kit.stain(root.clone().setY(deck + 0.003), south, east, 0.072, 0.21 * scale, 0.29)
		for (let i = 0; i < 14; i++) {
			const reach = new Vector3(random() * 0.48 - 0.11, 0, random() * 0.25 - 0.055).multiplyScalar(
				scale,
			)
			const height = (0.32 + random() * 0.6) * scale
			sword(kit, root, reach, height, height * (0.3 + random() * 0.66), 0.018, olive, flax)
		}
		for (const [height, drift, spread] of stems) {
			const path = []
			for (let i = 0; i <= 5; i++) {
				const t = i / 5
				path.push(
					root.clone().add(new Vector3(drift * t * t, height * t * (1.36 - 0.36 * t), spread * t)),
				)
			}
			const tip = path.at(-1)
			wire(path, 0.0045, 0.0025, daylight(tip), straw)
			ear(tip, tip.clone().sub(path.at(-2)).normalize(), 0.096 + random() * 0.039)
		}
	}
	tuft(39.72, 68.575, 0.42, [[0.48, 0.16, 0.08]])
	tuft(40.31, 68.5, 1, [
		[0.82, 0.18, 0.08],
		[1.03, 0.35, -0.07],
		[0.61, 0.28, 0.16],
	])
	tuft(40.49, 68.617, 0.85, [
		[0.89, 0.44, 0.17],
		[0.69, 0.33, -0.14],
	])
	tuft(40.84, 68.53, 0.62, [[0.52, 0.34, 0.05]])
	kit.cast({
		at: new Vector3(0, deck, 68.4),
		normal: up,
		within: (p) => p.z > 68.49,
		reach: 0.37,
		strength: 0.17,
	})
	return kit.finish('hares-tail-grass')
}
