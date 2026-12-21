import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'

// What every small wild plant in the World is built from: wires for stems, flat blades for
// leaves, petals and seed discs, squashed domes for moss and soil, and the soft shadows the
// blades throw onto the stone they grow from. Light is baked into the colours once, from the
// island's own sun print, as the inkcaps do; nothing moves and nothing is relit.
const up = new THREE.Vector3(0, 1, 0)
const shadowTint = new THREE.Color('#2a1f3a')

export function plantKit({ sun, plate, frame }, seed) {
	const positions = [],
		colors = [],
		indices = []
	const dark = { positions: [], colors: [], indices: [] }
	const casters = []
	const toSun = sun.value.clone().normalize()
	const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
	const { data, width } = plate.value.image
	const { x: fx, y: fz, z: span } = frame.value

	// The shadow test from inkcaps.js, in this island's own print: 1 in sun, 0.66 in shade.
	function daylight(p) {
		const u = Math.floor(((p.x - p.y * sun.value.x - fx) * width) / span)
		const v = Math.floor(((p.z - p.y * sun.value.z - fz) * width) / span)
		if (u < 0 || v < 0 || u >= width || v >= width) return 1
		return data[u + v * width] < p.y + 0.06 ? 1 : 0.66
	}

	function point(p, tint, light) {
		positions.push(p.x, p.y, p.z)
		colors.push(tint.r * light, tint.g * light, tint.b * light)
		return positions.length / 3 - 1
	}

	// A wire of three sides through the given points, tapering from one radius to the other.
	function wire(path, from, to, light, tint) {
		for (let j = 0; j < path.length; j++) {
			const p = path[j]
			const t = path[Math.min(j + 1, path.length - 1)]
				.clone()
				.sub(path[Math.max(j - 1, 0)])
				.normalize()
			const a = new THREE.Vector3().crossVectors(t, Math.abs(t.y) > 0.98 ? toSun : up).normalize()
			const b = new THREE.Vector3().crossVectors(a, t)
			const r = from + ((to - from) * j) / (path.length - 1)
			for (let k = 0; k < 3; k++) {
				const angle = (k * Math.PI * 2) / 3
				const q = p
					.clone()
					.addScaledVector(a, r * Math.cos(angle))
					.addScaledVector(b, r * Math.sin(angle))
				point(q, tint, light * (0.8 + 0.35 * Math.sin(angle)))
			}
			if (j) {
				const end = positions.length / 3 - 3
				for (let k = 0; k < 3; k++) {
					const a0 = end + k,
						b0 = end + ((k + 1) % 3)
					indices.push(a0 - 3, a0, b0, b0, b0 - 3, a0 - 3)
				}
			}
		}
	}

	// A flat blade fanned out from its foot: `axis` points from the foot to the tip, `along`
	// across it, so a spread of PI/2 makes a half disc and PI a whole one. `lift` raises the
	// middle of the blade off the plane for a fleshy or cupped leaf. Each blade remembers its
	// middle and size, to throw a shadow later. `width` narrows it, `band` edges it in the rim colour.
	function blade(
		foot,
		axis,
		along,
		r,
		{ heart, rim, light, spread = Math.PI, sides = 10, lift = 0, lobe = 0, band = 0, width = 1 },
	) {
		const normal = new THREE.Vector3().crossVectors(axis, along).normalize()
		const facing = 0.72 + 0.4 * Math.abs(normal.dot(toSun))
		const middle = foot.clone().addScaledVector(axis, r * 0.45)
		const centre = point(middle.clone().addScaledVector(normal, lift * r), heart, light * facing)
		const ring = (scale, tint) => {
			const first = positions.length / 3
			for (let k = 0; k <= sides; k++) {
				const angle = -spread + (2 * spread * k) / sides
				const reach = r * scale * (k % 2 ? 1 - lobe : 1)
				// An ellipse round the middle, pinched toward the foot.
				const dir = axis
					.clone()
					.multiplyScalar(Math.cos(angle) * 0.55)
					.addScaledVector(along, Math.sin(angle) * 0.5 * width)
				const q = middle.clone().addScaledVector(dir, reach * (Math.cos(angle) > 0 ? 1 : 0.85))
				point(q.addScaledVector(normal, lift * r * (1 - scale) * 0.6), tint, light * facing)
			}
			return first
		}
		// A band gives the blade a crisp coloured margin instead of a wash from middle to edge.
		const inner = band ? ring(1 - band, heart) : -1
		const outer = ring(1, rim)
		for (let k = 0; k < sides; k++) {
			if (band) {
				indices.push(centre, inner + k, inner + k + 1)
				indices.push(inner + k, outer + k, outer + k + 1, outer + k + 1, inner + k + 1, inner + k)
			} else indices.push(centre, outer + k, outer + k + 1)
		}
		caster(middle, r * 0.5)
	}

	// A custom leaf or flower can throw the same soft shadow as a blade.
	function caster(at, r) {
		casters.push({ at, r })
	}

	// One squashed dome on a surface: moss, soil or a fleshy knot. `normal` points out of it.
	function dome(at, normal, r, { top, foot, light, squash = 0.75 }) {
		const a0 = new THREE.Vector3().crossVectors(normal, Math.abs(normal.y) > 0.9 ? toSun : up)
		a0.normalize()
		const b0 = new THREE.Vector3().crossVectors(normal, a0)
		const base = positions.length / 3
		const rings = 3,
			sides = 7
		point(at.clone().addScaledVector(normal, r * squash), top, light * 1.05)
		for (let j = 1; j <= rings; j++) {
			const a = (j / rings) * (Math.PI / 2)
			for (let k = 0; k < sides; k++) {
				const b = (k / sides) * Math.PI * 2
				const s = Math.sin(a) * r * (0.85 + random() * 0.3)
				point(
					at
						.clone()
						.addScaledVector(a0, s * Math.cos(b))
						.addScaledVector(b0, s * Math.sin(b) * 0.8)
						.addScaledVector(normal, Math.cos(a) * r * squash - 0.002),
					top.clone().lerp(foot, j / rings),
					light * (0.88 + 0.2 * Math.sin(b)),
				)
			}
			for (let k = 0; k < sides; k++) {
				const k1 = (k + 1) % sides
				const ring = base + 1 + (j - 1) * sides
				if (j === 1) indices.push(base, ring + k, ring + k1)
				else
					indices.push(
						ring - sides + k,
						ring + k,
						ring + k1,
						ring + k1,
						ring - sides + k1,
						ring - sides + k,
					)
			}
		}
	}

	// Throw each blade's shadow down the sun onto one face of stone, where that face is lit.
	// `within` keeps the shadow on the face; `reach` is how far a blade may stand off it.
	function cast({ at, normal, within, reach = 0.5, strength = 0.3 }) {
		const offset = at.dot(normal)
		const slant = toSun.dot(normal)
		if (slant < 0.05) return
		const stretch = Math.min(2.4, 1 / slant)
		const run = toSun.clone().addScaledVector(normal, -slant).normalize()
		const across = new THREE.Vector3().crossVectors(normal, run)
		for (const { at: p, r } of casters) {
			const height = p.dot(normal) - offset
			if (height < -0.01 || height > reach) continue
			const spot = p
				.clone()
				.addScaledVector(toSun, -height / slant)
				.addScaledVector(normal, 0.003)
			if (!within(spot) || daylight(spot.clone().addScaledVector(normal, 0.05)) < 1) continue
			const alpha = strength * (1 - (0.5 * height) / reach)
			stain(spot, run, across, r * 1.15 * stretch, r * 1.15, alpha)
		}
	}

	// A soft dark patch on the stone, darkest in the middle and gone at its edge: a shadow,
	// or the damp grit where a stem goes into its crack. `a` runs along `run`, `b` across it.
	function stain(at, run, across, a, b, alpha) {
		const first = dark.positions.length / 3
		dark.positions.push(at.x, at.y, at.z)
		dark.colors.push(shadowTint.r, shadowTint.g, shadowTint.b, alpha)
		for (let k = 0; k < 8; k++) {
			const angle = (k * Math.PI) / 4
			const q = at
				.clone()
				.addScaledVector(run, Math.cos(angle) * a)
				.addScaledVector(across, Math.sin(angle) * b)
			dark.positions.push(q.x, q.y, q.z)
			dark.colors.push(shadowTint.r, shadowTint.g, shadowTint.b, 0)
			dark.indices.push(first, first + 1 + k, first + 1 + ((k + 1) % 8))
		}
	}

	// Gather everything into one group: the plant, and its shadows if it cast any.
	function finish(name) {
		const group = new THREE.Group()
		group.name = name
		const owned = []
		const mesh = (part, colorSize, material) => {
			const geometry = new THREE.BufferGeometry()
			geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3))
			geometry.setAttribute('color', new THREE.Float32BufferAttribute(part.colors, colorSize))
			geometry.setIndex(part.indices)
			const m = new THREE.Mesh(geometry, material)
			m.layers.set(FORWARD_LAYER)
			group.add(m)
			owned.push(geometry, material)
			return m
		}
		mesh(
			{ positions, colors, indices },
			3,
			new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
		).name = name
		if (dark.indices.length)
			mesh(
				dark,
				4,
				new THREE.MeshBasicMaterial({
					vertexColors: true,
					transparent: true,
					depthWrite: false,
					polygonOffset: true,
					polygonOffsetFactor: -2,
				}),
			).name = `${name}-shadow`
		return {
			group,
			dispose() {
				group.removeFromParent()
				for (const thing of owned) thing.dispose()
			},
		}
	}

	const triangle = (a, b, c) => indices.push(a, b, c)
	return {
		random,
		daylight,
		point,
		triangle,
		wire,
		blade,
		dome,
		caster,
		cast,
		stain,
		finish,
		toSun,
	}
}
