import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { pigment } from './architecture-view.js'

// His throne must be short enough to sit on. He has requisitioned
// two more, one for each of the courtiers he has yet to acquire.
export function coronation(boxes, { wall }) {
	for (const seat of boxes) wall(seat, 'jade', { cap: 'porcelain', relief: fringe })
}

function fringe(parts, { x, z, halfX, halfZ, height }) {
	const braid = new RoundedBoxGeometry(2 * halfX, 0.13, 2 * halfZ, 1, 0.032)
	parts.push(pigment(braid.translate(x, height - 0.265, z), '#e59a58'))
	for (let i = 0; i < halfX * 6; i++) {
		const tassel = new THREE.OctahedronGeometry(1).scale(0.13, 0.2, 0.041)
		parts.push(
			pigment(
				tassel.translate(x - halfX + (i + 0.5) / 3, 0.72, z + halfZ - 0.042),
				i % 2 ? '#efb875' : '#fffbed',
			),
		)
	}
}

// Fired into the flags, including the little row of lozenges at the hem.
export const runner = {
	paint: /* glsl */ `
		if (lipHeight < -1.5) {
			float side = abs(p.x + 6.);
			float edge = max(side, abs(p.z) - 6.1);
			float aa = max(.008, fwidth(edge));
			float cloth = 1. - smoothstep(1.86-aa, 1.86+aa,edge);
			float trim = min(abs(edge-1.77), abs(edge-1.38));
			float diamonds = abs(edge-1.57) + abs(mod(p.z+.23,.46)-.23);
			float braid = 1. - smoothstep(.026-aa, .026+aa, min(trim,diamonds-.05));
			col *= mix(vec3(1.),mix(vec3(.67,.14,.23),vec3(1.,.72,.47),braid),cloth);
		}
	`,
}

// The great crowns copy the little one. The streamers all fly east.
export function royalStandards(place) {
	const cream = '#fffbed'
	const wine = '#a13f52'
	for (const [x, z, h] of [
		[-33, -60, 26],
		[31, -62, 21],
		[-50, 70, 26],
		[62, 52, 22],
	]) {
		const column = (top, foot, y, height, color) =>
			place(new THREE.CylinderGeometry(top, foot, height, 16), color, x, y + height / 2, z)
		column(4.2, 7.8, -18, h + 18, cream)
		column(5.3, 4.2, h - 4, 2.8, '#3d817c')
		column(5.5, 5.5, h - 1.2, 1.2, cream)
		for (let i = 0; i < 7; i++) {
			const a = (i * Math.PI * 2) / 7
			const point = new THREE.ConeGeometry(2.15, 5, 6).rotateZ(-0.3).translate(4.15, 0, 0)
			place(point, cream, x, h + 1.75, z, a)
			place(new THREE.IcosahedronGeometry(0.86, 1).translate(4.89, 0, 0), wine, x, h + 4.2, z, a)
		}
		column(0.18, 0.35, h - 0.8, 12, wine)
		place(new THREE.IcosahedronGeometry(0.88, 1), cream, x, h + 11.5, z)
		for (let i = 0; i < 2; i++) {
			const ribbon = new THREE.PlaneGeometry(1, 1, 24, 1)
			const pos = ribbon.attributes.position
			for (let j = 0; j < pos.count; j++) {
				const t = pos.getX(j) + 0.5
				const wave = 6 * t + x
				pos.setXYZ(
					j,
					(16 - i * 3) * t,
					pos.getY(j) * (1 - t * 0.88) * (2.6 - i) + Math.sin(wave) * 1.25 * t,
					Math.sin(wave * 1.6) * 1.5 * t,
				)
			}
			if (z > 0) ribbon.rotateX(Math.PI)
			ribbon.computeVertexNormals()
			place(ribbon, i ? cream : wine, x, h + 9.4 - 2.2 * i, z)
		}
	}
}
