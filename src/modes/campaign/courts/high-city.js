import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { sandstone } from '../../../core/sandstone.js'
import { royalStandards } from './coronation.js'
import { clayColors } from './light.js'

const ivory = clayColors.porcelain
const lilac = '#cfb5ce'
const shadow = '#574465'
const rose = '#db9386'

// Looking north from each court. The watercourse gives way to the great gate
// in stages; the little three-light crown is the same one as on the aqueduct.
export function addHighCity(root, level, spawn, sun) {
	const parts = []
	function place(shape, color, x, y, z, turn = 0) {
		const g = shape.index ? shape.toNonIndexed() : shape
		g.rotateY(turn).translate(x, y, z)
		g.deleteAttribute('uv')
		const tint = new THREE.Color(color)
		const pigment = new Float32Array(g.attributes.position.count * 3)
		for (let i = 0; i < pigment.length; i += 3) tint.toArray(pigment, i)
		g.setAttribute('color', new THREE.BufferAttribute(pigment, 3))
		parts.push(g)
	}

	// A single open contour, even below the horizon. The gate's small lights
	// go right through the deep crown too, catching sun on their inner walls.
	function arcade(x, z, top, count, turn) {
		const gate = count === 1
		const span = gate ? top * 1.08 : 13
		const r = span * (gate ? 0.34 : 0.407)
		const half = (span * count) / 2
		const depth = gate ? 6 : 3
		const spring = gate ? top * 0.37 : top - 9
		const wall = new THREE.Shape()
		wall.moveTo(-half, -18)
		wall.lineTo(-half, top)
		if (gate) {
			wall.lineTo(half * 0.24, top)
			wall.lineTo(half * 0.24, top - 3.2)
			for (const dx of [-3, 0, 3]) {
				const slit = new THREE.Path()
				slit.moveTo(dx - 0.66, top - 7)
				slit.lineTo(dx + 0.66, top - 7)
				slit.absarc(dx, top - 2.9, 0.66, 0, Math.PI, false)
				slit.closePath()
				wall.holes.push(slit)
			}
		}
		wall.lineTo(half, gate ? top - 3.2 : top)
		wall.lineTo(half, -18)
		for (let i = 0; i < count; i++) {
			const cx = half - span * (i + 0.5)
			wall.lineTo(cx + r, -18)
			wall.absellipse(cx, spring, r, gate ? top * 0.36 : 7.3, 0, Math.PI, false)
			wall.lineTo(cx - r, -18)
		}
		wall.closePath()
		const arch = new THREE.ExtrudeGeometry(wall, {
			depth,
			bevelEnabled: false,
			curveSegments: gate ? 13 : 6,
		})
		place(arch.translate(0, 0, -depth / 2), gate ? ivory : rose, x, 0, z, turn)
		if (gate) {
			place(
				sandstone(3, top + 15, 8).translate(1.7 - half, 0, 0),
				ivory,
				x,
				(top - 15) / 2,
				z,
				turn,
			)
			const landing = half - 3
			place(sandstone(7, 0.7, 3).translate(landing, 0, 3.8), lilac, x, top - 7, z, turn)
			for (const dx of [-1.6, -0.5, 0.6]) {
				const door = new THREE.BoxGeometry(0.58, 2.25, 0.3).translate(landing + dx, 0, 3)
				place(door, shadow, x, top - 5.6, z, turn)
			}
		} else {
			place(sandstone(2 * half, 0.82, 4), clayColors.biscuit, x, top + 0.38, z, turn)
		}
	}

	// Throw the bell, lantern and needle on one profile. Two little landings
	// on opposite sides give a human scale to the great unbroken flank.
	function lantern(x, z, h, r) {
		const profile = [
			[1.48, -18],
			[1.18, 0.34 * h],
			[1, 0.55 * h],
			[0.92, 0.76 * h],
			[0.77, 0.85 * h],
			[0.53, 0.91 * h],
			[0.42, 0.91 * h],
			[0.42, 0.98 * h],
			[0.63, 0.98 * h],
			[0.63, h],
			[0.48, h + 1.3],
			[0.08, h + 3],
			[0.025, h + 8],
			[0, h + 11],
		].map(([width, y]) => new THREE.Vector2(width * r, y))
		place(new THREE.LatheGeometry(profile, 20), ivory, x, 0, z)
		for (const side of [-1, 1]) {
			const angle = side === 1 ? 1.08 : -0.56
			const floor = h * (side === 1 ? 0.57 : 0.69)
			const face = r * (side === 1 ? 0.99 : 0.95)
			for (const dx of [-0.87, 0.87]) {
				place(
					new THREE.BoxGeometry(0.78, 2.1, 0.55).translate(dx, 1.05, face),
					shadow,
					x,
					floor,
					z,
					angle,
				)
			}
			place(sandstone(4.5, 0.48, 2.9).translate(0, 0, face + 0.7), lilac, x, floor, z, angle)
			place(
				new THREE.BoxGeometry(4.5, 0.7, 0.25).translate(0, 0.52, face + 2),
				rose,
				x,
				floor,
				z,
				angle,
			)
		}
		for (const a of [-1.25, -0.55, 0.15, 0.85]) {
			place(
				new THREE.BoxGeometry(0.63, h * 0.066, 0.35).translate(0, 0, r * 0.42),
				shadow,
				x,
				h * 0.945,
				z,
				a,
			)
		}
	}

	function apricot(x, y, z, size) {
		place(
			new THREE.CylinderGeometry(0.13, 0.25, 2.8, 5).scale(size, size, size),
			shadow,
			x,
			y + 1.4 * size,
			z,
		)
		for (const [dx, dy, w] of [
			[-0.91, 2.45, 1.12],
			[0.92, 2.87, 1.23],
			[0, 3.65, 1.43],
		]) {
			const crown = new THREE.IcosahedronGeometry(w * size).scale(1, 1.13, 0.91)
			place(crown, dy > 3 ? '#ffb24c' : '#dc722d', x + dx * size, y + dy * size, z)
		}
	}

	// Stepped roofs rise away from the view. A few kiln domes and trees, not a row of battlements.
	function hillside(x, z, top, side) {
		for (const [i, rise] of [0, 5, 8, 15, 16].entries()) {
			const cx = x + side * 10 * i
			const cz = z + (i % 2) * 4 - i * 2
			const y = top + rise
			place(sandstone(10.3, y + 17, 10), i % 2 ? lilac : '#f7cbac', cx, (y - 17) / 2, cz)
			if (i === 1 || i === 4) {
				place(
					new THREE.SphereGeometry(3.85, 12, 5, 0, 2 * Math.PI, 0, Math.PI / 2),
					rose,
					cx,
					y,
					cz,
				)
				for (const dx of [-2.4, -1.2, 0])
					place(new THREE.BoxGeometry(0.51, 1.74, 0.35), shadow, cx + dx, y - 2.7, cz + 5)
			} else {
				apricot(cx - 1, y, cz + 2, i === 2 ? 1.36 : 0.94)
				if (i === 2) apricot(cx + 2.6, y, cz + 1, 0.74)
			}
		}
	}

	switch (level) {
		case 20:
			royalStandards(place)
			lantern(-50, -88, 34, 6)
			lantern(82, -84, 36, 6)
			arcade(76, -30, 21, 7, 1.7)
			arcade(-88, -3, 32, 6, 1.1)
			lantern(40, 83, 33, 6)
			arcade(-12, 72, 30, 1, 2.99)
			break
		case 3:
			lantern(-25, -84, 44, 7)
			arcade(17, -64, 21, 6, 0.37)
			hillside(19, -91, 25, 1)
			arcade(87, 16, 33, 5, 1.28)
			break
		case 4:
			arcade(-16, -86, 51, 1, 0.48)
			hillside(-38, -60, 15, -1)
			lantern(43, -81, 31, 5)
			arcade(74, 46, 26, 6, 0.94)
			break
		case 5:
			lantern(20, -62, 36, 7.3)
			arcade(-16, -51, 18, 5, -0.32)
			hillside(-29, -65, 21, -1)
			arcade(-80, 31, 39, 1, 1.84)
			break
		case 6:
			arcade(3, -60, 28, 5, 0.42)
			arcade(-37, -85, 35, 3, -0.08)
			lantern(4, -88, 48, 6)
			hillside(58, 12, 27, 1)
			break
		case 7:
			arcade(-34, -92, 59, 1, -0.28)
			arcade(33, -82, 20, 6, 0.31)
			hillside(13, -97, 21, 1)
			lantern(78, -21, 34, 5)
			break
		case 8:
			lantern(-20, -53, 33, 7.6)
			hillside(-30, -48, 16, -1)
			arcade(30, -74, 36, 4, 0.32)
			arcade(84, 24, 31, 5, 1.44)
			break
		case 9:
			// The lantern looks over the cross-wall through the narrow entry.
			lantern(-4, -57, 43, 6)
			lantern(-17, -65, 34, 4)
			hillside(-16, 72, 22, -1)
			arcade(34, -77, 46, 1, -0.35)
			break
		case 10:
			arcade(-5, -64, 46, 1, 0.23)
			lantern(-14, -94, 37, 4)
			arcade(-46, -68, 27, 4, -0.23)
			hillside(28, -61, 18, 1)
			lantern(73, 12, 39, 7)
			break
		case 12:
		case 23:
		case 28:
			hillside(-21, -64, 15, -1)
			lantern(-4, -93, 34, 4)
			arcade(27, -78, 20, 5, 0.31)
			lantern(-62, 16, 29, 6)
			hillside(9, 64, 19, 1)
			break
		case 13:
			arcade(-39, -57, 26, 7, 0.44)
			arcade(54, -90, 30, 8, 0.26)
			lantern(29, -85, 38, 5)
			lantern(2, -74, 34, 4.5)
			arcade(72, 15, 24, 8, 1.36)
			arcade(-37, 61, 29, 7, 0.71)
			lantern(17, 83, 34, 7)
			break
		case 14:
			// You start turned to the north-east, so the gate stands over that corner.
			arcade(58, -74, 50, 1, -0.62)
			arcade(8, -84, 24, 6, 0.12)
			lantern(31, -66, 33, 4.5)
			lantern(-46, -58, 36, 6)
			hillside(-34, 62, 20, -1)
			lantern(66, 40, 31, 6)
			break
		case 15:
			lantern(-22, -72, 41, 6)
			arcade(26, -82, 27, 7, 0.24)
			lantern(37, -62, 31, 4.5)
			hillside(-40, -66, 14, -1)
			arcade(78, 22, 28, 6, 1.3)
			lantern(14, 78, 34, 7)
			break
		case 31:
			lantern(-40, -74, 38, 6)
			arcade(28, -80, 30, 5, 0.3)
			hillside(-34, -58, 17, -1)
			lantern(16, -66, 30, 4.5)
			arcade(80, 10, 30, 6, 1.4)
			hillside(12, 70, 19, 1)
			break
		case 21:
			// Keep the sky over the stage clear for the company's jug on its cart.
			lantern(-38, -70, 37, 6)
			arcade(30, -76, 27, 6, -0.3)
			hillside(-52, -48, 15, -1)
			lantern(52, -50, 31, 5)
			arcade(-14, 84, 30, 6, 0.2)
			break
		case 22:
			arcade(-40, -74, 34, 5, 0.4)
			lantern(-22, -66, 40, 5.5)
			lantern(20, -84, 33, 6)
			hillside(34, -62, 14, 1)
			arcade(80, 20, 29, 6, 1.35)
			lantern(-70, 30, 32, 6)
			hillside(8, 70, 18, 1)
			break
		case 25:
			// The open sky lies to the east, past the heron. That is where the skyline stands.
			lantern(52, -19, 35, 5.5)
			arcade(66, -26, 25, 7, -1.15)
			hillside(8, -72, 16, 1)
			lantern(-34, -62, 40, 6)
			arcade(-60, 40, 28, 6, 0.9)
			lantern(24, 76, 33, 6)
			break
	}

	const geometry = mergeGeometries(parts)
	for (const g of parts) g.dispose()
	const material = new THREE.ShaderMaterial({
		vertexColors: true,
		uniforms: {
			sun: { value: new THREE.Vector3(...sun).normalize() },
			mist: { value: new THREE.Color(level === 13 ? '#dfccdd' : '#e6b5bf') },
		},
		vertexShader: /* glsl */ `
			uniform vec3 sun;
			varying vec3 clay, at;
			void main() {
				at = (modelMatrix * vec4(position,1.)).xyz;
				float face = smoothstep(-.62,.39,dot(sun,normal));
				vec3 shade = color * vec3(.39,.28,.54) + vec3(.026,.013,.043);
				clay = mix(shade, color * vec3(1.,.88,.75),face);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 mist;
			varying vec3 clay, at;
			void main() {
				float air = .075 + .66 * smoothstep(36.,122.,distance(at.xz,cameraPosition.xz));
				float cloud = 1.-smoothstep(-15.,23.,at.y);
				gl_FragColor = vec4(mix(clay,mist,mix(air,1.,cloud)),1.);
			}`,
	})
	const city = new THREE.Mesh(geometry, material)
	city.name = 'heltborg-approach'
	city.position.set(spawn.x, 0, spawn.z)
	city.layers.set(FORWARD_LAYER)
	root.add(city)
	return () => {
		city.removeFromParent()
		geometry.dispose()
		material.dispose()
	}
}
