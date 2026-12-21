import { Color, Vector3 } from 'three'
import { plantKit } from './plant-kit.js'
import { east, radial, up } from './flower-forms.js'

// The west jamb of the Orchard stair, where the bridge kerb meets the ivory.
// A runner comes out from under the second tread and twines round the corner.
export function addMorningGlory(uniforms) {
	const kit = plantKit(uniforms, 1517)
	const { point, triangle, daylight, wire, random, blade } = kit
	const vine = new Color('#697744'),
		leaf = new Color('#608160'),
		vein = new Color('#afbf81')
	const rose = new Color('#c76b8b'),
		blush = new Color('#ffb6bc'),
		milk = new Color('#fff1d9')

	// Five pale seams run out from the throat to the points of the trumpet.
	function trumpet(node, face, size) {
		const base = node.clone().addScaledVector(face, 0.076)
		const light = daylight(base)
		wire([node, base], 0.003, 0.005, light, vine)
		const centre = point(base, rose, light * 0.6)
		for (const [radius, rise, tint] of [
			[0.21, 0.7, milk],
			[0.53, 0.98, rose],
			[1, 1.07, blush],
		]) {
			for (let i = 0; i < 20; i++) {
				const dir = radial(face, (i * Math.PI) / 10 + radius * 0.25)
				const seam = i % 4 === 0
				const at = base.clone().addScaledVector(face, size * (rise + (seam ? -0.08 : 0)))
				const p = point(
					at.addScaledVector(dir, size * radius * (seam ? 1.08 : 1)),
					seam ? milk : tint,
					light,
				)
				const next = i === 19 ? p - 19 : p + 1
				if (radius < 0.3) triangle(centre, p, next)
				else {
					triangle(p - 20, p, next)
					triangle(p - 20, next, next - 20)
				}
			}
		}
		wire([base, base.clone().addScaledVector(face, size * 0.91)], 0.004, 0.002, light, milk)
	}

	function runner(path) {
		for (let i = 1; i < path.length; i++) {
			const node = path[i]
			const light = daylight(node)
			wire([path[i - 1], node], 0.005, 0.004, light, vine)
			const face = new Vector3(0.13, 0.34 + random() * 0.56, -1).normalize()
			const side = new Vector3().crossVectors(up, face).normalize()
			const dir = side
				.clone()
				.multiplyScalar(i % 2 ? 0.64 : -0.93)
				.addScaledVector(face, 0.69)
			const foot = node.clone().addScaledVector(dir, 0.043).addScaledVector(face, 0.059)
			wire([node, foot], 0.0028, 0.002, light, vine)
			// The notch at the foot and the long drip tip give each leaf its heart shape.
			const axis = dir.addScaledVector(up, -1.4).normalize()
			const across = new Vector3().crossVectors(face, axis).normalize()
			const size = (0.09 + random() * 0.063) * (i === path.length - 1 ? 0.63 : 1)
			const middle = foot.clone().addScaledVector(axis, size * 0.35)
			const centre = point(middle.clone().addScaledVector(face, -0.012), vein, light)
			for (const hand of [-1, 1]) {
				let last = point(foot, leaf, light)
				for (const [x, y] of [
					[0.2, -0.17],
					[0.45, -0.1],
					[0.54, 0.16],
					[0.44, 0.5],
					[0.14, 0.8],
					[0, 1.1],
				]) {
					const p = foot
						.clone()
						.addScaledVector(axis, y * size)
						.addScaledVector(across, x * hand * size)
					const next = point(p, leaf, light * (0.83 + hand * 0.18))
					triangle(centre, last, next)
					last = next
				}
			}
		}
	}

	// The street wall leaves only three centimetres west of the jamb. Climb
	// the north face instead, winding one side shoot into the mouth of the arch.
	const stem = [
		new Vector3(-21.52, 0.31, 18.59),
		new Vector3(-21.48, 0.46, 18.65),
		new Vector3(-21.53, 0.62, 18.66),
		new Vector3(-21.49, 0.82, 18.661),
		new Vector3(-21.46, 0.98, 18.648),
		new Vector3(-21.475, 1.15, 18.631),
		new Vector3(-21.53, 1.33, 18.658),
		new Vector3(-21.46, 1.51, 18.65),
		new Vector3(-21.48, 1.69, 18.65),
		new Vector3(-21.41, 1.8, 18.59),
	]
	runner(stem)
	const trail = [
		stem[3],
		new Vector3(-21.4, 0.92, 18.68),
		new Vector3(-21.38, 0.83, 18.76),
		new Vector3(-21.33, 0.65, 18.78),
	]
	runner(trail)
	trumpet(trail[1], new Vector3(0.02, 0.22, -1).normalize(), 0.079)
	trumpet(stem[5], new Vector3(-0.26, 0.05, -1).normalize(), 0.092)
	trumpet(stem[7], new Vector3(0.16, -0.12, -1).normalize(), 0.064)
	const tip = stem.at(-1)
	blade(tip, new Vector3(0.36, 0.85, -0.38).normalize(), east, 0.09, {
		heart: rose,
		rim: blush,
		light: daylight(tip),
		width: 0.24,
		lift: 0.09,
	})
	// A little contact shade on the narrow flat between the jamb's bevels.
	for (const node of stem.slice(1, -1)) {
		kit.stain(new Vector3(-21.505, node.y, 18.668), up, east, 0.138, 0.04, 0.18)
	}
	return kit.finish('morning-glory')
}
