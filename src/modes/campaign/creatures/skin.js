import * as THREE from 'three'
import { clamp } from './motion.js'

const { cos, sin, PI } = Math
export const SIDES = 16

// One skin over a row of cross-sections, each { x, y, z, w, up, down, tip }: half as wide as `w`, reaching `up`
// and `down` from its middle, and tipped back by `tip`. U runs round from the belly, V from tail to nose.
export function skin(sections, sides = SIDES) {
	const position = []
	const uv = []
	const index = []
	sections.forEach(({ x = 0, y, z, w, up, down = up, tip = 0 }, i) => {
		for (let k = 0; k <= sides; k++) {
			const a = (k / sides) * PI * 2
			const high = -cos(a) * (cos(a) > 0 ? down : up)
			position.push(x - sin(a) * w, y + high * cos(tip), z - high * sin(tip))
			uv.push(k / sides, i / (sections.length - 1))
		}
	})
	const row = sides + 1
	for (let i = 0; i < sections.length - 1; i++)
		for (let k = 0; k < sides; k++) {
			const a = i * row + k
			index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
		}
	// A flat end at the tail and another at the nose.
	for (const [at, turned] of [
		[0, false],
		[sections.length - 1, true],
	]) {
		const { x = 0, y, z } = sections[at]
		const middle = position.length / 3
		position.push(x, y, z)
		uv.push(0.5, at ? 1 : 0)
		for (let k = 0; k < sides; k++) {
			const a = at * row + k
			index.push(middle, ...(turned ? [a + 1, a] : [a, a + 1]))
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	geometry.setIndex(index)
	return smooth(geometry, sections.length, sides)
}

// The two edges that meet under the belly share one normal, or a seam of ink would run along it.
export function smooth(geometry, rows, sides = SIDES) {
	geometry.computeVertexNormals()
	const { normal } = geometry.attributes
	for (let i = 0; i < rows; i++) {
		const a = i * (sides + 1)
		const b = a + sides
		const n = [0, 1, 2].map((c) => normal.getComponent(a, c) + normal.getComponent(b, c))
		const long = Math.hypot(...n) || 1
		for (const at of [a, b]) normal.setXYZ(at, n[0] / long, n[1] / long, n[2] / long)
	}
	normal.needsUpdate = true
	return geometry
}

// Smooth curves through a few measured sections.
export function through(sections, count) {
	const keys = ['x', 'y', 'z', 'w', 'up', 'down', 'tip']
	const at = (i) => sections[clamp(i, 0, sections.length - 1)]
	const value = (s, key) => s[key] ?? (key === 'down' ? s.up : 0)
	return Array.from({ length: count }, (_, n) => {
		const u = (n / (count - 1)) * (sections.length - 1)
		const i = Math.min(sections.length - 2, Math.floor(u))
		const k = u - i
		return Object.fromEntries(
			keys.map((key) => {
				const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((j) => value(at(j), key))
				return [
					key,
					b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a))),
				]
			}),
		)
	})
}
