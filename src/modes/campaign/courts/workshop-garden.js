import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { KIND } from './workshop-light.js'
import { dice, workbench } from './workshop-parts.js'
import { room } from './workshop.js'

const bark = '#8a6a5c'
const { y: ground } = room.garden
const glass = room.north - room.wall

const branch = [
	[2.7, ground, -9.9],
	[2.55, 0.9, -9.8],
	[2.1, 1.75, -9.6],
	[1.1, 2.3, -9.3],
	[-0.3, 2.6, -9.1],
	[-1.9, 2.95, -9],
]

// The woods behind the meadow: a painted cloth hung round the ledge. It has no pen line, and it is
// only there when you look through the big window, so from the terrace nobody sees the back of it.
export function hangWoods(root, { time, dark }) {
	const high = 40 // so that no tower shows over it, even with your nose to the glass
	const g = new THREE.CylinderGeometry(1, 1, high, 40, 1, true, Math.PI / 2, Math.PI)
	g.scale(3.68, 1, 8.6)
	g.translate(0, ground + high / 2, glass)
	const { x0, x1, low, top } = room.window
	const material = new THREE.ShaderMaterial({
		side: THREE.DoubleSide,
		uniforms: {
			time,
			dark,
			hole: { value: new THREE.Vector4(x0, x1, low, top) },
			eye: { value: new THREE.Vector3() },
		},
		vertexShader: /* glsl */ `
			varying vec3 p;
			void main() {
				p = position;
				gl_Position = projectionMatrix * (modelViewMatrix * vec4(position, 1.));
			}`,
		fragmentShader: /* glsl */ `
			uniform float time, dark;
			uniform vec4 hole;
			uniform vec3 eye;
			varying vec3 p;
			float hash(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
			float soft(vec2 q) {
				vec2 i = floor(q), f = fract(q);
				f = f * f * (3. - 2. * f);
				return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
			}
			// One line of trees: round crowns against whatever stands behind it.
			void trees(inout vec3 col, vec2 q, float top, float size, vec3 shade, vec3 lit) {
				float crowns = top + size * (1.5 * soft(vec2(q.x / size * .55, top)) + .45 * soft(vec2(q.x / size * 2.3, top + 4.)) + .14 * soft(q * 7. / size));
				float leaf = .6 * soft(q * 2.1 / size + top) + .4 * soft(q * 6.5 / size);
				vec3 tone = mix(shade, lit, step(.52, leaf + .1 * (q.y - top) / size));
				col = mix(col, tone, smoothstep(.02, -.02, q.y - crowns));
			}
			void main() {
				float wall = ${glass.toFixed(2)};
				if (eye.z < wall) discard;
				vec3 at = mix(eye, p, (eye.z - wall) / (eye.z - p.z));
				if (at.x < hole.x || at.x > hole.y || at.y < hole.z || at.y > hole.w) discard;
				float around = atan(p.x / 3.68, -(p.z - wall) / 8.6);
				vec2 q = vec2(around * 7., p.y);
				vec3 col = mix(vec3(.88, .74, .66), vec3(.52, .60, .80), smoothstep(1., 6., q.y));
				trees(col, q, 2.5, 1.1, vec3(.38, .50, .60), vec3(.43, .55, .62));
				trees(col, q + 9., 10.4, .9, vec3(.25, .39, .42), vec3(.33, .48, .44));
				trees(col, q + 21., 21.35, .6, vec3(.17, .30, .19), vec3(.34, .47, .17));
				col = mix(col, vec3(.40, .50, .15), smoothstep(.32, .0, q.y + .12 * soft(q * 5.)));
				col = mix(col, col * vec3(.13, .13, .26), dark);
				gl_FragColor = vec4(col, 1.);
			}`,
	})
	const cloth = new THREE.Mesh(g, material)
	cloth.layers.set(FORWARD_LAYER)
	cloth.renderOrder = -6
	cloth.onBeforeRender = (_, __, camera) => {
		cloth.worldToLocal(material.uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld))
		material.uniformsNeedUpdate = true
	}
	root.add(cloth)
	return {
		cloth,
		dispose() {
			g.dispose()
			material.dispose()
		},
	}
}

const leafShape = (() => {
	const leaf = new THREE.Shape()
	leaf.moveTo(0, 0)
	leaf.quadraticCurveTo(0.08, 0.05, 0.065, 0.12)
	leaf.quadraticCurveTo(0.04, 0.17, 0, 0.21)
	leaf.quadraticCurveTo(-0.04, 0.17, -0.065, 0.12)
	leaf.quadraticCurveTo(-0.08, 0.05, 0, 0)
	return leaf
})()

// The tree outside the glass, with one branch reaching across.
export function plantTree({ put, bent }) {
	const roll = dice(7)
	const greens = ['#a8c065', '#c3d470', '#8fb058']
	bent(branch, 0.06, bark, KIND.outdoors, 36, 7)
	bent([branch[2], [2.35, 2.6, -9.5], [2.2, 3.7, -9.4]], 0.045, bark, KIND.outdoors, 12, 6)
	bent([branch[4], [-0.8, 2.3, -9], [-1.15, 1.7, -8.95]], 0.022, bark, KIND.outdoors, 12, 5)
	const spray = (x, y, z, wide, high, count) => {
		for (let i = 0; i < count; i++) {
			const g = new THREE.ShapeGeometry(leafShape, 3)
			const size = roll(0.9, 1.5)
			g.scale(size, size, 1)
			const at = [x + roll(-wide, wide), y + roll(-high, high), z + roll(-0.1, 0.25)]
			put(g, greens[Math.floor(roll(0, 3))], KIND.outdoors, at, [
				roll(-0.6, 0.3),
				roll(-0.5, 0.5),
				roll(1.6, 4.7),
			])
		}
	}
	spray(-1.75, 2.9, -9, 0.6, 0.65, 95)
	spray(-1.25, 1.9, -8.95, 0.4, 0.5, 50)
	spray(-0.4, 3.1, -9.1, 0.8, 0.35, 70)
	spray(0.9, 3.45, -9.2, 0.7, 0.3, 40)
	spray(2.3, 3.5, -9.4, 0.5, 0.45, 45)
}

// A climber that has come round the corner from the meadow and hangs over the small side window.
export function plantClimber({ put, bent }) {
	const roll = dice(23)
	const greens = ['#a8c065', '#c3d470', '#8fb058']
	const { z0, z1, top } = room.side
	const x = room.x0 - room.wall - 0.07
	bent(
		[
			[x + 0.1, ground, glass - 0.15],
			[x, 0.7, glass + 0.1],
			[x, 1.9, z0 - 0.5],
			[x, top + 0.15, z0 + 0.1],
			[x, top + 0.2, z1 + 0.5],
		],
		0.028,
		bark,
		KIND.outdoors,
		30,
		6,
	)
	for (let i = 0; i < 9; i++) {
		const z = z0 - 0.1 + i * 0.2
		const long = i % 3 === 1 ? roll(0.9, 1.15) : roll(0.35, 0.75)
		bent(
			[
				[x, top + 0.2, z],
				[x - 0.07, top - long / 2, z + roll(-0.08, 0.08)],
				[x - 0.04, top - long, z + roll(-0.12, 0.12)],
			],
			0.009,
			bark,
			KIND.outdoors,
			8,
			4,
		)
		for (let y = top + 0.25; y > top - long; y -= 0.055) {
			const g = new THREE.ShapeGeometry(leafShape, 3)
			const size = roll(0.7, 1.15)
			g.scale(size, size, 1)
			put(
				g,
				greens[Math.floor(roll(0, 3))],
				KIND.outdoors,
				[x - roll(0.02, 0.14), y, z + roll(-0.13, 0.13)],
				[roll(-0.4, 0.4), Math.PI / 2 + roll(-0.5, 0.5), roll(2, 4.3)],
			)
		}
	}
}

// A small dark bird, feet at the origin, facing +x.
export function birdShape() {
	const { put, finish } = workbench()
	const blue = '#4a5478'
	const { outdoors } = KIND
	const body = new THREE.IcosahedronGeometry(0.075, 2)
	body.scale(1.35, 0.95, 0.9)
	put(body, blue, outdoors, [0, 0.09, 0], [0, 0, 0.45])
	put(new THREE.IcosahedronGeometry(0.05, 2), blue, outdoors, [0.08, 0.165, 0])
	put(
		new THREE.ConeGeometry(0.013, 0.045, 5),
		'#d99a4e',
		outdoors,
		[0.142, 0.163, 0],
		[0, 0, -Math.PI / 2],
	)
	put(
		new THREE.BoxGeometry(0.15, 0.014, 0.045),
		'#39405f',
		outdoors,
		[-0.14, 0.04, 0],
		[0, 0, 0.45],
	)
	return finish()
}

// Where the two sit on the bare middle of the branch, and which way each looks.
export const perches = [
	[0.52, 0.3],
	[0.6, 2.7],
].map(([along, turn]) => {
	const curve = new THREE.CatmullRomCurve3(branch.map((p) => new THREE.Vector3(...p)))
	const { x, y, z } = curve.getPointAt(along)
	return { at: [x, y + 0.05, z], turn }
})
