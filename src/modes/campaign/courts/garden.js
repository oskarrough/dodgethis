import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'

const offset = (p, angle, reach, rise) =>
	new THREE.Vector3(p.x + Math.cos(angle) * reach, p.y + rise, p.z + Math.sin(angle) * reach)

// Read daylight from the very same sun plate that shades the arches (light.js).
function daylight({ plate, sun }, p) {
	const { data, width } = plate.value.image
	const x = Math.floor(((p.x - p.y * sun.value.x + 32) * width) / 80)
	const z = Math.floor(((p.z - p.y * sun.value.z + 40) * width) / 80)
	return x < 0 || x >= width || z < 0 || z >= width || data[x + z * width] < p.y + 0.1
}

// Sample seams, not square metres. On the flights only the last handspan of a tread can root.
function ledges(forms, random, plant) {
	for (const form of forms) {
		const { feet, w, d, x, z, bevel } = form
		if (form.outline || form.radius || form.clay === 'slate' || isKerb(form)) continue
		const alongZ = feet ? form.side : d > w
		const span = feet ? feet.at(-1)[0] * 2 : Math.max(w, d)
		const depth = feet ? d : Math.min(w, d)
		const top = feet ? feet.at(-1)[1] : form.top
		const at = (u, v, y) => new THREE.Vector3(x + (alongZ ? v : u), y, z + (alongZ ? u : v))
		const across = alongZ ? 0 : Math.PI / 2
		for (const sign of [-1, 1]) {
			const out = across + (sign < 0 ? Math.PI : 0)
			if (form.clay === 'sand') {
				const seam = at(sign * (span / 2 - 0.13), 0, top)
				if (Math.sin(seam.x + seam.z * 1.4 + top) > 0.44)
					plant(seam, out + ((alongZ ? 1 : -1) * Math.PI) / 2, 0.14)
				continue
			}
			// The splayed feet catch runoff on both sides of the entry, even under the vault.
			if (feet && feet[0][1] === 0) {
				const jamb = (feet[0][0] + form.openings[0][2]) / 2
				for (const u of [-jamb, jamb]) {
					// Leave the inkcaps room on the inside of the left reveal.
					if (x === 0 && form.clay === 'oxide' && u < 0 && sign > 0) continue
					plant(at(u, sign * (depth / 2 + 0.04), 0), out, 0.51)
				}
			}
			if (alongZ && depth < 0.5 && sign === Math.sign(x)) continue
			const n = feet ? 1 : Math.ceil(span / 5)
			for (let i = 0; i < n; i++) {
				const u = ((i + 0.24 + random() * 0.52) / n - 0.5) * span
				const point = at(u, sign * (depth / 2 - bevel), top)
				const radius = feet ? 0.66 : top < 1 ? 0.34 : 0.28
				plant(point, out, Math.min(radius, (span / 2 - Math.abs(u)) * 0.52))
			}
		}
	}
}

// A little relief in the nap, but no needle silhouettes at eye level.
function mossMesh(clumps, light) {
	const geometry = new THREE.IcosahedronGeometry(1, 2)
	const material = new THREE.ShaderMaterial({
		side: THREE.DoubleSide,
		uniforms: { sun: light.sun, weather: light.weather },
		vertexShader: /* glsl */ `
			uniform vec3 sun;
			uniform highp sampler3D weather;
			varying vec3 p;
			varying float nap;
			void main() {
				vec3 at = (instanceMatrix * vec4(position,1.)).xyz;
				float tuft = textureLod(weather, at.yzx*(13.7/32.), 0.).r;
				p = (instanceMatrix * vec4(position * (.84 + .3*tuft), 1.)).xyz;
				mat3 m = mat3(instanceMatrix);
				vec3 n = normalize(m * (position / vec3(dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2]))));
				nap = (.45 + n.y*.22 + dot(n, normalize(sun))*.16) * instanceColor.r;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
			}`,
		fragmentShader: /* glsl */ `
			uniform highp sampler3D weather;
			varying vec3 p;
			varying float nap;
			void main() {
				float d = distance(p, cameraPosition);
				// The same tufts continue through the wall stains and into the raised pile.
				vec3 q = p/32.;
				float wool = texture(weather, q.yzx*13.7).r-.5;
				float threads = texture(weather, q*vec3(57.,23.,57.)).r-.5;
				float flecks = texture(weather, q.zxy*106.).r-.5;
				float v = nap + wool*.32 + threads*.36 + flecks*.31;
				vec3 col = mix(vec3(.046,.056,.021), vec3(.164,.19,.058), smoothstep(.06,.68,v));
				col = mix(col, vec3(.34,.35,.15), smoothstep(.63,1.12,v));
				gl_FragColor = vec4(mix(col,vec3(.83,.59,.52),smoothstep(25.,72.,d)*.4),1.);
			}`,
	})
	const mesh = new THREE.InstancedMesh(geometry, material, clumps.length)
	mesh.name = 'cushion-moss'
	const tone = new THREE.Color()
	clumps.forEach(({ matrix, value }, i) => {
		mesh.setMatrixAt(i, matrix)
		mesh.setColorAt(i, tone.setScalar(value))
	})
	mesh.layers.set(FORWARD_LAYER)
	return mesh
}

// Keep the coping clear. A colony starts in the joint with the paving and
// follows a damp seam up the inner face; only the oldest reach the rolled lip.
const isKerb = (f) => f.low < 0 && f.top > 0 && f.top < 1 && f.d > 20
function seam({ x, z, w, top }, random, cushion) {
	const side = Math.sign(x)
	const inside = x - (side * w) / 2
	const sites = x < 0 ? [-8.1, 4.3] : [-1.6, -9.4]
	for (const [i, centre] of sites.entries()) {
		const along = z + centre
		const at = (dx, y, dz) => new THREE.Vector3(inside + side * dx, y, along + dz)
		const length = 0.27 + random() * 0.23
		cushion(at(-0.03, -0.014, 0), 0.16, 0.074, length)
		cushion(at(0.016, 0.047, 0.07), 0.079, 0.13, length * 0.73)
		for (const s of [-1, 1]) {
			const tail = length * s * (s < 0 ? 1.25 : 0.89)
			cushion(at(-0.022, -0.007, tail), 0.068, 0.037, 0.19)
			cushion(at(0.009, 0.029, tail + s * 0.18), 0.026, 0.061, 0.079)
		}
		if (i === 0 && w < 0.5) {
			cushion(at(0.019, 0.206, 0.11), 0.066, 0.139, 0.142)
			cushion(at(0.044, top - 0.058, 0.16), 0.085, 0.083, 0.19)
			cushion(at(0.104, top - 0.008, 0.23), 0.064, 0.033, 0.122)
		}
	}
}

export function addGarden(root, biome, forms, light, time) {
	let seed = 319
	const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
	const clumps = []
	function cushion(p, w, h, d) {
		const tilt = Math.min(w, h, d) / Math.max(w, h, d)
		const matrix = new THREE.Matrix4().makeRotationFromEuler(
			new THREE.Euler((random() - 0.5) * tilt, (random() - 0.5) * tilt, (random() - 0.5) * tilt),
		)
		matrix.scale(new THREE.Vector3(w, h, d)).setPosition(p)
		clumps.push({ matrix, value: (daylight(light, p) ? 1 : 0.79) + random() * 0.14 })
	}
	if (biome !== 'dry') {
		for (const form of forms) if (isKerb(form)) seam(form, random, cushion)
	}
	const positions = [],
		colors = [],
		buds = [],
		indices = []
	const base = new THREE.Color('#4d5431')
	const leaf = new THREE.Color('#787f4c')
	const tip = new THREE.Color('#a5a970')
	const sage = new THREE.Color('#93956d')
	const blush = new THREE.Color('#dda581')
	const straw = new THREE.Color('#e6c690')
	let lightness = 1
	function vertex(p, color, value, bud = p, start = -2) {
		const i = positions.length / 3
		positions.push(p.x, p.y, p.z)
		colors.push(
			color.r * value * lightness,
			color.g * value * lightness,
			color.b * value * lightness,
		)
		buds.push(bud.x, bud.y, bud.z, start)
		return i
	}
	function quad(a, b, c, d) {
		indices.push(a, b, c, c, b, d)
	}
	// A pinched midrib: one face catches the light, the other stays dark.
	function blade(p, angle, length, rise, width, end, start) {
		const point = offset(p, angle, length, rise)
		const mid = offset(p, angle, length * 0.47, rise * 0.52 + width * 0.5)
		for (const s of [-1, 1]) {
			const edge = offset(mid, angle + Math.PI / 2, s * width, -width * 0.58)
			const shade = 0.91 + s * 0.09
			quad(
				vertex(p, base, 1),
				vertex(mid, leaf, shade, p, start),
				vertex(edge, leaf, shade * 0.78, p, start),
				vertex(point, end, shade, p, start),
			)
		}
	}
	function frond(p, angle, r, trail) {
		let a = p
		const start = random() < 0.32 ? random() * 1.5 : -4
		for (let i = 1; i <= 8; i++) {
			const t = i / 8
			const b = offset(
				p,
				angle + 0.32 * Math.sin(i),
				r * (trail ? 0.58 : 1.3) * t,
				r * (trail ? -3.4 * t * t : t * (2.8 - 1.95 * t)),
			)
			const side = angle + Math.PI / 2
			const c = offset(a, side, r * 0.05, 0),
				d = offset(b, side, r * 0.05, 0)
			quad(
				vertex(a, leaf, 0.62),
				vertex(b, leaf, 0.62),
				vertex(c, leaf, 0.62),
				vertex(d, leaf, 0.62),
			)
			const size = (1.3 - t) * r
			for (const s of [-1, 1])
				blade(
					b,
					angle + s * 1.1,
					size * 0.43,
					size * (trail ? -0.3 : 0.14),
					size * 0.1,
					tip,
					start + t,
				)
			a = b
		}
	}
	// Bow a ribbon out of the rosette and round it over at the last two sections.
	function ribbon(p, angle, reach, height, width, tint, side = angle + Math.PI / 2) {
		let a = offset(p, side, -width * 0.3, 0),
			b = offset(p, side, width * 0.3, 0)
		let shade = 0.52
		for (const [t, spread] of [
			[0.35, 0.84],
			[0.7, 1],
			[0.91, 0.74],
			[0.99, 0.3],
		]) {
			const mid = offset(p, angle, reach * t * t, height * t + reach * t * (1 - t))
			const c = offset(mid, side, -width * spread, 0),
				d = offset(mid, side, width * spread, 0)
			const light = 0.52 + t * 0.43
			quad(
				vertex(a, tint, shade),
				vertex(b, tint, shade),
				vertex(c, tint, light),
				vertex(d, tint, light),
			)
			a = c
			b = d
			shade = light
		}
		return a.lerp(b, 0.5)
	}
	function desert(p, angle, r) {
		// A daughter buds beside the mother. Outer leaves flatten as younger spears rise.
		const phase = random() * Math.PI
		for (const scale of [1, 0.42 + random() * 0.25]) {
			const foot = offset(p, angle + Math.PI / 2, (1 - scale) * 1.8 * r, 0)
			for (let i = 0; i < 9; i++) {
				const f = i / 9
				ribbon(
					foot,
					angle + phase + i * 2.4,
					r * scale * (1 - f),
					r * scale * (0.3 + f),
					r * scale * 0.23,
					i === 8 ? blush : sage,
				)
			}
		}
		for (let i = 0; i < 9; i++) {
			const foot = offset(p, angle + Math.PI / 2, r * (random() - 0.8) * 1.65, 0)
			ribbon(
				foot,
				angle + random() * 1.8 - 0.9,
				r * (0.24 + random() * 0.55),
				r * (0.67 + random() * 0.9),
				r * 0.078,
				straw,
			)
		}
	}
	ledges(forms, random, (p, angle, size) => {
		const sun = daylight(light, p)
		const moisture = (sun ? 0.1 : 0.7) + 0.3 * Math.max(0, 1 - p.y / 16)
		lightness = sun ? 1 : 0.81
		// Bare clay between the small sun gardens. Keep the two old comparison links.
		if (sun && biome !== 'moss') {
			if (random() < (biome === 'dry' ? 0.4 : 0.18))
				desert(p, angle, size * 0.5 * (1.4 - moisture * 0.64 + random() * 0.22))
			if (biome === 'dry' || random() > 0.25) return
		}
		if (biome === 'dry' || random() > 0.37 + moisture * 0.54) return
		const r = size * (0.69 + moisture * 0.51 + random() * 0.22)
		const across = Math.abs(Math.cos(angle)) > 0.5
		cushion(
			offset(p, angle, 0, -r * 0.09),
			r * (across ? 0.84 : 1.38),
			r * 0.34,
			r * (across ? 1.38 : 0.84),
		)
		if (random() > 0.46) return
		frond(p, angle + random() - 0.5, r, false)
		if (size > 0.4 && p.y > 1) {
			for (const s of [-1, 1]) {
				if (random() > moisture + 0.42) continue
				frond(
					offset(p, angle + s * 0.8, r * 0.58, 0),
					angle + s * random() * 0.55,
					r * (0.55 + random()),
					true,
				)
			}
		}
	})
	// The kiln has been cold long enough for a lily to lean out of its mouth.
	// It leans out of the first placed kiln that still faces the way it was built.
	const kiln = forms.find((f) => f.piece === 'kiln' && f.turn === 0 && f.feet)
	if (kiln && biome !== 'dry') {
		const [, floor, radius] = kiln.openings[0]
		const foot = new THREE.Vector3(kiln.x - kiln.d / 2 + 0.1, floor, kiln.z + radius - 0.09)
		cushion(foot, 0.2, 0.052, 0.11)
		lightness = daylight(light, foot) ? 1 : 0.81
		ribbon(foot, 3.05, 0.42, 0.11, 0.065, sage)
		ribbon(foot, 3.92, 0.33, 0.21, 0.061, leaf)
		ribbon(foot, 4.86, 0.2, 0.34, 0.045, tip)
		ribbon(foot, 3.24, 0.16, 0.38, 0.036, leaf)
		// Cross two strips so the stalk never disappears edge-on.
		const cup = ribbon(foot, 3.6, 0.27, 0.46, 0.015, sage)
		ribbon(foot, 3.6, 0.27, 0.46, 0.015, leaf, 3.6)
		const ivory = new THREE.Color('#fff6ed')
		// The outer petals have fallen open on the sunward side.
		for (let i = 0; i < 6; i++) {
			const angle = i * (Math.PI / 3) + 0.16
			const rise = 0.102 + 0.065 * Math.cos(angle)
			if (i % 2) ribbon(cup, angle, 0.14, rise, 0.056, ivory)
			else ribbon(cup, angle, 0.094, rise + 0.038, 0.049, blush)
		}
		for (const angle of [1.8, 3.3, 4.5]) ribbon(cup, angle, 0.044, 0.126, 0.009, straw)
	}
	const moss = clumps.length ? mossMesh(clumps, light) : null
	if (moss) root.add(moss)
	const geometry = new THREE.BufferGeometry()
	geometry.setIndex(indices)
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
	geometry.setAttribute('bud', new THREE.Float32BufferAttribute(buds, 4))
	const material = new THREE.ShaderMaterial({
		uniforms: { time },
		vertexColors: true,
		side: THREE.DoubleSide,
		vertexShader: /* glsl */ `
			attribute vec4 bud;
			uniform float time;
			varying vec3 tint;
			void main() {
				vec3 p = mix(bud.xyz, position, smoothstep(bud.w, bud.w+0.65, time));
				tint = mix(color, vec3(.83,.59,.52), .43*smoothstep(24.,72.,distance(p,cameraPosition)));
				gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
			}`,
		fragmentShader: 'varying vec3 tint; void main(){ gl_FragColor=vec4(tint,1.); }',
	})
	const garden = new THREE.Mesh(geometry, material)
	garden.layers.set(FORWARD_LAYER)
	root.add(garden)
	return () => {
		if (moss) {
			moss.removeFromParent()
			moss.dispose()
			moss.geometry.dispose()
			moss.material.dispose()
		}
		garden.removeFromParent()
		geometry.dispose()
		material.dispose()
	}
}
