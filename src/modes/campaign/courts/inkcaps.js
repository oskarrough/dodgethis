import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { nightGlow } from './night.js'

// A tuft grows out of one wet seam. The stalks share a narrow foot, then curl
// apart under their bells. Alternate high and low ribs make the paper-thin pleats.
export function addInkCaps(root, forms, { sun, plate }, wetSeam) {
	const positions = [],
		colors = [],
		indices = []
	const ivory = new THREE.Color('#fff6ed'),
		honey = new THREE.Color('#ecbe8b')
	const stem = new THREE.Color('#e6ded1'),
		gills = new THREE.Color('#9d8077')
	let seed = 907
	const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
	function point(x, y, z, tint, light) {
		positions.push(x, y, z)
		colors.push(tint.r * light, tint.g * light, tint.b * light)
	}
	function stitch(sides) {
		const end = positions.length / 3 - sides
		for (let i = 0; i < sides; i++) {
			const a = end + i,
				b = end + ((i + 1) % sides)
			indices.push(a - sides, a, b, b, b - sides, a - sides)
		}
	}

	function tuft(x, y, z, count, size, stalks) {
		const { data, width } = plate.value.image
		const u = Math.floor(((x - y * sun.value.x + 32) * width) / 80)
		const v = Math.floor(((z - y * sun.value.z + 40) * width) / 80)
		const light = data[u + v * width] < y + 0.1 ? 1 : 0.69
		const phase = random() * Math.PI * 2
		for (let i = 0; i < count; i++) {
			const start = positions.length
			const a = i * 2.4 + phase + random() * 0.13
			const dx = Math.cos(a) * Math.sqrt(i) * size * 0.08
			const dz = Math.sin(a) * Math.sqrt(i) * size * 0.065
			const h = (0.32 - (0.2 * i) / count + random() * 0.14) * size
			const r = (0.035 + random() * 0.033) * size
			const curl = (random() - 0.5) * size * 0.105
			// Run each stalk from just below the clay to inside the cap.
			for (let j = 0; j <= 4; j++) {
				const t = j / 4,
					reach = 0.51 + 0.49 * Math.sin((t * Math.PI) / 2)
				const bend = curl * Math.sin(t * Math.PI)
				const w = r * (0.17 - t * 0.07)
				for (let k = 0; k < 5; k++) {
					const angle = k * Math.PI * 0.4
					point(
						x + dx * reach + bend + w * Math.cos(angle),
						y + (h - 0.33 * r) * t - 0.012 * (1 - t),
						z + dz * reach + w * Math.sin(angle),
						stem,
						light * (0.16 + 0.47 * Math.sin(t * 2.6) - 0.12 * Math.cos(angle)),
					)
				}
				if (j) stitch(5)
			}

			const sides = r > 0.045 ? 32 : 22
			const crown = ivory.clone().lerp(honey, 0.25 + 0.75 * random())
			const drop = 1 + random() * 0.42
			// Round crown, flared and slightly torn hem, then fold back under to the stem.
			for (const [radius, fall, tint] of [
				[0, 0, crown],
				[0.46, 0.13, crown],
				[0.75, 0.48, ivory],
				[1, 1, ivory],
				[0, 0.7, gills],
			]) {
				for (let k = 0; k < sides; k++) {
					const angle = a + (k * Math.PI * 2) / sides
					const fold = (k % 2) * radius
					const lip = radius * r * (1 - 0.09 * fold)
					const tilt = Math.sin(angle - a) * 0.24 + Math.cos(3 * angle) * 0.08
					const shade = 0.96 - radius * 0.16 * Math.cos(angle) - 0.36 * fold
					point(
						x + dx + lip * Math.cos(angle),
						y + h - fall * drop * r + tilt * lip,
						z + dz + lip * Math.sin(angle),
						tint,
						shade * light,
					)
				}
				if (fall) stitch(sides)
			}
			stalks?.push({ start, end: positions.length, x: x + dx, z: z + dz })
		}
	}

	// The shaded left reveal of the inner gate, then two small echoes on the climb.
	let seam
	const stalks = wetSeam && []
	for (const form of forms) {
		const { x, z, d, clay, openings, feet } = form
		const front = z + d / 2
		if (openings && x === 0 && clay === 'oxide') {
			const left = x - openings[0][2],
				floor = feet[0][1]
			// The middle pier upstairs has the same red arch. Only the gate spills ink.
			const foot = [left + 0.08, floor, front + 0.39]
			const wet = floor === 0 ? stalks : null
			if (wet) seam = foot
			tuft(...foot, 31, 1.07, wet)
			tuft(left + 0.43, floor, front + 0.23, 12, 0.73, wet)
			tuft(left - 0.32, floor, front + 0.68, 8, 0.67, wet)
			tuft(left + 0.25, floor, front + 0.83, 4, 0.45, wet)
		} else if (openings && x === 0 && z === -6) {
			tuft(x + openings[0][2] + 0.34, feet[0][1], front + 0.18, 12, 0.78)
		} else if (clay === 'porcelain' && x === 5.25) {
			tuft(x, form.low, front + 0.16, 8, 0.67)
		}
	}

	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
	geometry.setIndex(indices)
	if (seam && wetSeam) wetSeam(...seam, rustle(geometry.attributes.position, stalks, seam[1]))
	const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
	const colony = new THREE.Mesh(geometry, material)
	colony.name = 'pleated-inkcaps'
	nightGlow(colony, 0.7)
	colony.layers.set(FORWARD_LAYER)
	root.add(colony)
	return () => {
		colony.removeFromParent()
		geometry.dispose()
		material.dispose()
	}
}

// A ripple runs from the blow to the little bells at the outskirts. Shear each
// stalk in its own direction, from the untouched foot to the swinging crown.
function rustle(position, stalks, floor) {
	const rest = position.array.slice()
	let hit, start
	function settle() {
		if (!hit) return
		position.array.set(rest)
		position.needsUpdate = true
		hit = null
	}
	return {
		settle,
		shake({ x, z }, force) {
			hit = { x, z, force }
			start = null
		},
		draw(t) {
			if (!hit || hit.last === t) return
			hit.last = t
			start ??= t
			if (t - start >= 0.5) return settle()
			for (const { start: first, end, x, z } of stalks) {
				const dx = x - hit.x,
					dz = z - hit.z
				const d = Math.hypot(dx, dz)
				const age = Math.max(0, t - start - 0.09 * d)
				const swing = (hit.force * Math.sin(32 * age) * Math.exp(-10 * age)) / Math.max(0.06, d)
				for (let i = first; i < end; i += 3) {
					const bend = swing * Math.max(0, rest[i + 1] - floor)
					position.array[i] = rest[i] + dx * bend
					position.array[i + 2] = rest[i + 2] + dz * bend
				}
			}
			position.needsUpdate = true
		},
	}
}
