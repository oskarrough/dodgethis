import { Color, Vector3 } from 'three'
import { nightGlow } from './night.js'
import { plantKit } from './plant-kit.js'
import { east, radial, south, up } from './flower-forms.js'

// The window lights the sill but never the seam between the west wall and the
// paving below it. A few ghost pipes grow there without a trace of green.
export function addGhostPipes(uniforms) {
	const kit = plantKit(uniforms, 891)
	const { daylight, dome, blade, wire, random } = kit
	const wax = new Color('#fff7e7'),
		bone = new Color('#d5c7c9'),
		rust = new Color('#996365')
	const bruise = new Color('#68485d')
	const floor = -2
	function pipe(x, z, height, lean, angle) {
		const root = new Vector3(x, floor - 0.006, z)
		kit.stain(root.clone().setY(floor + 0.002), south, east, 0.103, 0.058, 0.32)
		const shoulder = root.clone().add(new Vector3(lean, height, 0.018))
		const out = new Vector3(Math.cos(angle), 0, Math.sin(angle))
		// Bend through a little less than a half-circle, tangent to the flower.
		const radius = 0.021 + height * 0.043
		const path = [root, root.clone().lerp(shoulder, 0.65)]
		for (let i = 0; i <= 7; i++) {
			const turn = ((Math.PI - Math.atan(0.52)) * i) / 7
			path.push(
				shoulder
					.clone()
					.addScaledVector(out, radius * (1 - Math.cos(turn)))
					.addScaledVector(up, radius * Math.sin(turn)),
			)
		}
		wire(path, 0.013, 0.0075, daylight(shoulder), bone)
		const neck = path.at(-1)
		// Papery scales clasp the stalk instead of leaves.
		for (let i = 0; i < height / 0.064; i++) {
			const dir = radial(up, i * 2.4)
			const at = root.clone().lerp(shoulder, (0.05 * i + 0.014) / height)
			const side = new Vector3().crossVectors(up, dir)
			blade(at, up.clone().addScaledVector(dir, 0.32).normalize(), side, 0.061, {
				heart: bone,
				rim: i ? wax : rust,
				width: 0.37,
				lift: -0.16,
				light: daylight(at),
				sides: 8,
			})
		}
		const face = out.clone().multiplyScalar(0.52).sub(up).normalize()
		for (let i = 0; i < 5; i++) {
			const dir = radial(face, i * Math.PI * 0.4)
			const axis = face
				.clone()
				.addScaledVector(dir, 0.32 + random() * 0.14)
				.normalize()
			blade(neck, axis, new Vector3().crossVectors(dir, face), 0.063, {
				heart: wax,
				rim: bone,
				light: daylight(neck),
				width: 0.57,
				lift: 0.2,
			})
		}
		const tip = neck.clone().addScaledVector(face, 0.052)
		const light = daylight(neck)
		wire([neck, tip], 0.007, 0.009, light, bone)
		dome(tip, face, 0.011, { top: bruise, foot: rust, light })
	}
	pipe(0.437, -5.23, 0.125, 0.032, 1.37)
	pipe(0.428, -5.47, 0.283, 0.012, 1.61)
	pipe(0.444, -5.51, 0.394, 0.048, 0.64)
	pipe(0.489, -5.515, 0.184, 0.071, 0.25)
	pipe(0.43, -5.595, 0.31, 0.082, -0.83)
	const plant = kit.finish('ghost-pipes')
	nightGlow(plant.group.children[0], 0.8)
	return plant
}
