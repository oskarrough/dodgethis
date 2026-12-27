import * as THREE from 'three'
import { makeStyleMaterial, styleId } from '../stylepass.js'

// Lay the hide out flat across the palm so the seam follows the cut edge,
// not the triangles of the pad. Each stitch bites a little way into the welt.
const saddleStitch = {
	glsl: /* glsl */ `
float printId(vec2 p) {
	float a = atan(p.y, p.x);
	float r = length(p) + .014*sin(5.*a) + .008*sin(11.*a);
	float loop = 18.*a/6.283185 + .07*sin(7.*a);
	float thread = abs(fract(loop + (r-.7)*1.6) - .5);
	if (fwidth(r) < .055 && thread < .3 && abs(r-.71) < .046-.08*thread)
		return ${styleId('driftwood')}.0;
	if (r > .8) return ${styleId('sand')}.0;
	return uStyleId;
}`,
}

// The traveller wears the same glove in both cameras. The rig reflects this
// drawing for the left hand; the fingers read the same eleven pose channels.
export function createGlove(own, patch) {
	const palm = new THREE.Group()
	const leather = own(makeStyleMaterial('cream'))
	const lining = patch ?? own(makeStyleMaterial('yours', { print: saddleStitch }))
	function part(parent, geometry, material, x = 0, y = 0, z = 0) {
		const mesh = new THREE.Mesh(own(geometry), material)
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}

	// A warm palm patch, a rolled cuff and three round-ended glove fingers.
	const oval = (x, y, z) => new THREE.IcosahedronGeometry(1, 1).scale(x, y, z)
	part(palm, oval(0.103, 0.044, 0.103), patch ?? leather)
	part(
		palm,
		new THREE.CylinderGeometry(0.069, 0.062, 0.048, 10).rotateX(Math.PI / 2),
		leather,
		0,
		-0.003,
		0.083,
	)
	const pad = oval(1, 1, 1)
	const { position, uv } = pad.attributes
	for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), position.getZ(i))
	part(palm, pad.scale(0.084, 0.023, 0.075), lining, 0, 0.021, -0.003)
	// Taper only at the seam where the padded fingertip rounds off.
	const widths = [1.27, 1.21, 1.16, 1.1, 1.05, 0.99]
	const ring = Array.from(
		{ length: 8 },
		(_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)),
	)
	const triangles = []
	for (let i = 1; i < ring.length - 1; i++) triangles.push(0, i, i + 1)
	for (let i = 0; i < widths.length - 1; i++) {
		for (let j = 0; j < ring.length; j++) {
			const a = i * ring.length + j,
				b = i * ring.length + ((j + 1) % ring.length)
			triangles.push(a, a + ring.length, b, b, a + ring.length, b + ring.length)
		}
	}
	function skin(parent, material, count, indices) {
		const geometry = new THREE.BufferGeometry()
		const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
			THREE.DynamicDrawUsage,
		)
		geometry.setAttribute('position', positions)
		geometry.setIndex(indices)
		part(parent, geometry, material).frustumCulled = false
		return {
			positions,
			update() {
				positions.needsUpdate = true
				geometry.computeVertexNormals()
			},
		}
	}
	function digit(x, y, z, length, radius) {
		const base = new THREE.Group()
		base.position.set(x, y, z)
		palm.add(base)
		const stalk = skin(base, leather, widths.length * ring.length, triangles)
		const tip = part(base, oval(radius, radius * 0.8, radius), leather)
		function bend(angle) {
			const arc = length / angle
			for (let i = 0; i < widths.length; i++) {
				const theta = (angle * i) / (widths.length - 1)
				const c = Math.cos(theta),
					s = Math.sin(theta)
				const cy = arc * (1 - c),
					cz = -arc * s
				const r = radius * widths[i]
				for (let j = 0; j < ring.length; j++) {
					const h = ring[j].y * r * 0.79
					stalk.positions.setXYZ(i * ring.length + j, ring[j].x * r, cy + h * c, cz + h * s)
				}
				if (i === widths.length - 1) tip.position.set(0, cy, cz)
			}
			tip.rotation.x = angle
			stalk.update()
		}
		return { base, bend }
	}
	const fingers = [
		digit(-0.06, 0, -0.036, 0.119, 0.024),
		digit(0, 0, -0.054, 0.155, 0.026),
		digit(0.06, 0, -0.04, 0.132, 0.025),
	]
	const thumb = digit(0.064, 0.01, 0.034, 0.128, 0.028)

	function flex(p, relax = 0) {
		const fan = p[7],
			oppose = p[8]
		for (let i = 0; i < fingers.length; i++) {
			const side = i - 1
			const curl = p[6] + (i === 0 ? 0 : p[8 + i]) - relax
			const splay = 0.12 + fan * 0.54 - curl * 0.24
			fingers[i].base.rotation.set(curl * 0.83, -side * splay, side * curl * 0.12, 'ZXY')
			fingers[i].bend(0.28 + curl * 2.69 + (2 - i) * 0.052)
		}
		thumb.base.rotation.set(0.24 + oppose * 1.16, -1.08 - oppose * 0.86, 0, 'YXZ')
		thumb.bend(0.37 + oppose * 2.13)
	}
	return { palm, flex }
}
