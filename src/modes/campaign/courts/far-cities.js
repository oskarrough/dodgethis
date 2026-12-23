import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { dark, lamp } from './night.js'
import { nightHorizon, seaBelow } from './skyline.js'

// Other cities, far out over the cloud sea, that nobody has ever walked to. They keep their
// distance as you go, giving up only a little of it, so they shift behind the World the way far
// things do; and they stand in the sea, so they are still there when you fall beneath the islands.
const DRIFT = 0.12 // how much of your own walking a far city gives back, 0 to 1
const { cos, sin, PI } = Math

// Where each stands: bearing in degrees clockwise from north, metres off, size, and its towers.
const cities = [
	{ bearing: 24, away: 146, size: 1.4, towers: [2, 0, 3, 1, 4] },
	{ bearing: 72, away: 158, size: 1.01, towers: [4, 1, 2] },
	{ bearing: 112, away: 140, size: 1.48, towers: [1, 3, 0, 4, 2] },
	{ bearing: 172, away: 154, size: 1.12, towers: [0, 2, 1, 3] },
	{ bearing: 226, away: 148, size: 1.32, towers: [3, 4, 1, 0] },
	{ bearing: 286, away: 142, size: 1.46, towers: [4, 0, 2, 3, 1] },
	{ bearing: 331, away: 160, size: 0.98, towers: [1, 2, 4] },
]

function arc(x, y, rx, ry, a, b, n = 14) {
	return Array.from({ length: n + 1 }, (_, i) => {
		const t = a + ((b - a) * i) / n
		return [x + rx * cos(t), y + ry * sin(t)]
	})
}
const shaft = (x, low, high, half) => [
	[x - half, low],
	[x + half, low],
	...arc(x, high - half, half, half, 0, PI, 8),
]
// A great arch, cut up from the foot.
const mouth = (x, half, spring) => [
	[x + half, -4],
	...arc(x, spring, half, half * 1.25, 0, PI, 16),
	[x - half, -4],
]

// Five towers, in metres above the cloud. A part is a solid wall, `d` thick and set `z` forward;
// `lights` are the small windows somebody lights at dusk.
const towers = [
	{
		width: 23,
		parts: [
			{
				z: 0,
				d: 9,
				outline: [
					[-9.5, -4],
					[-7.6, 25],
					[-6.6, 25],
					[-5.8, 47],
					[-4.4, 47],
					[-4.2, 49.5],
					[1.6, 49.5],
					[1.8, 45],
					[3, 45],
					[3.6, 30],
					[5, -4],
				],
				holes: [shaft(-3, 24, 45, 0.55), shaft(-0.9, 24, 45, 0.55)],
			},
			{
				z: 3,
				d: 8,
				outline: [
					[-12, -4],
					[-10.4, 13],
					...arc(-5.4, 13, 5, 7, PI, PI / 2),
					[5.6, 20],
					[5.6, 27],
					[9.4, 27],
					[11.5, -4],
					...mouth(0.6, 4.6, 7.4),
				],
				holes: [],
			},
		],
		lights: [
			[-5.4, 15.5, 7.1],
			[7.4, 21, 7.1],
			[8.2, 11, 7.1],
			[1.6, 34, 4.6],
		],
	},
	{
		width: 19,
		parts: [
			{
				z: 0,
				d: 7,
				outline: [
					[-2.6, -4],
					[-1.8, 50],
					[-0.6, 52],
					[2.8, 49],
					[4.6, -4],
				],
				holes: [],
			},
			...[27.5, 31.5, 35.5, 39.5].map((y) => ({
				z: 1,
				d: 5,
				outline: [
					[2.4, y],
					[7.2, y],
					[7.2, y + 1],
					[2.4, y + 1],
				],
				holes: [],
			})),
			{
				z: 1,
				d: 1.3,
				outline: [
					[-9, 20],
					...arc(-4.6, 31, 4.4, 5.6, PI, PI / 3),
					...arc(-4.6, 31, 3.5, 4.7, PI / 3, PI),
					[-8.1, 20],
				],
				holes: [],
			},
			{
				z: 3,
				d: 9,
				outline: [
					[-11.5, -4],
					[-10, 21],
					[-5, 21],
					[-4.8, 24],
					[1, 24],
					[1, 18],
					...arc(5, 13, 4.6, 7.5, PI / 2, 0),
					[11, -4],
					...mouth(4.8, 2.6, 7),
				],
				holes: [],
			},
		],
		lights: [
			[0.4, 41, 3.6],
			[1.2, 30, 3.6],
			[-6.6, 13, 7.6],
			[-2, 18.5, 7.6],
		],
	},
	{
		width: 30,
		parts: [
			{
				z: 0,
				d: 8,
				outline: [
					[-15, -4],
					[-13.6, 23],
					[-7, 23],
					[-7, 28],
					[6, 28],
					[6, 25],
					[13.4, 25],
					[15, -4],
					...mouth(0, 9.4, 9),
				],
				holes: [],
			},
			{
				z: -1,
				d: 6,
				outline: [
					[8.2, 20],
					[8.6, 39],
					[11.8, 39],
					[12.4, 20],
				],
				holes: [shaft(10.3, 27, 36.5, 0.6)],
			},
		],
		lights: [
			[-10.6, 17, 4.1],
			[-11.4, 9, 4.1],
			[11.4, 13, 4.1],
			[2.4, 24, 4.1],
		],
	},
	{
		width: 15,
		parts: [
			{
				z: 0,
				d: 8,
				outline: [
					[-7.5, -4],
					[-5.8, 27],
					...arc(-0.8, 27, 5, 7, PI, PI / 2),
					[2.6, 34],
					[2.6, 38],
					[5, 38],
					[7.4, -4],
					...mouth(0, 2.7, 17),
				],
				holes: [],
			},
		],
		lights: [
			[4, 26, 4.1],
			[-4.2, 12, 4.1],
		],
	},
	{
		width: 17,
		parts: [
			{
				z: 0,
				d: 7,
				outline: [
					[-6, -4],
					[-4.6, 41],
					[-1.4, 41],
					[-1.2, 33],
					[0.2, 33],
					[0.3, 44],
					[2, 45.5],
					[3.6, 45.5],
					[5, -4],
				],
				holes: [],
			},
			{
				z: 3,
				d: 7,
				outline: [
					[-9, -4],
					[-8, 15],
					[-2.4, 15],
					[-2.4, 19],
					[5, 19],
					[5, 12],
					[7.6, 12],
					[8.6, -4],
					...mouth(-0.4, 2.8, 5.5),
				],
				holes: [],
			},
		],
		lights: [
			[-3, 30, 3.6],
			[2.4, 37, 3.6],
			[-5.4, 9, 6.6],
			[4.6, 14.5, 6.6],
		],
	},
]

function raise() {
	const walls = []
	const windows = []
	const sun = new THREE.Vector3(-0.78, 0.6, 0.41).normalize()
	const normal = new THREE.Vector3()
	const place = new THREE.Matrix4()
	let lit = 0
	for (const [c, { bearing, away, size, towers: order }] of cities.entries()) {
		const span = order.reduce((sum, t) => sum + towers[t].width * 0.86, 0) * size
		let across = -span / 2
		for (const [i, t] of order.entries()) {
			const { width, parts, lights } = towers[t]
			across += width * 0.43 * size
			const angle = (bearing * PI) / 180 + Math.atan2(across, away)
			// Every other tower stands a step back, and none faces you quite squarely.
			const reach = away + (i % 2) * 9
			const tall = size * (0.86 + 0.24 * ((c * 0.37 + i * 0.618) % 1))
			place
				.makeRotationY(-angle + 0.36 * sin(c * 2.1 + i * 1.7))
				.scale(new THREE.Vector3((c + i) % 2 ? size : -size, tall, size))
				.setPosition(sin(angle) * reach, 0, -cos(angle) * reach)
			across += width * 0.43 * size
			const mirrored = place.determinant() < 0
			for (const { outline, holes, d, z } of parts) {
				const path = (points) => points.map(([x, y]) => new THREE.Vector2(x, y))
				const shape = new THREE.Shape(path(outline))
				shape.holes = holes.map((hole) => new THREE.Path(path(hole)))
				const wall = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false })
					.translate(0, 0, z - d / 2)
					.applyMatrix4(place)
				const { position, normal: normals } = wall.attributes
				if (mirrored)
					for (const { array, itemSize } of Object.values(wall.attributes))
						for (let v = 0; v < array.length; v += itemSize * 3)
							for (let k = 0; k < itemSize; k++)
								[array[v + k], array[v + itemSize + k]] = [array[v + itemSize + k], array[v + k]]
				const light = new Float32Array(position.count)
				for (let v = 0; v < position.count; v++)
					light[v] = normal.fromBufferAttribute(normals, v).normalize().dot(sun)
				wall.setAttribute('light', new THREE.BufferAttribute(light, 1))
				wall.deleteAttribute('uv')
				wall.deleteAttribute('normal')
				walls.push(wall)
			}
			for (const [x, y, z] of lights) {
				const window = new THREE.PlaneGeometry(1.1, 2.3)
					.toNonIndexed()
					.translate(x, y, z)
					.applyMatrix4(place)
				const when = 0.42 + 0.5 * ((lit++ * 0.618) % 1)
				window.setAttribute('when', new THREE.Float32BufferAttribute(Array(6).fill(when), 1))
				window.deleteAttribute('uv')
				window.deleteAttribute('normal')
				windows.push(window)
			}
		}
	}
	const made = [mergeGeometries(walls), mergeGeometries(windows)]
	for (const part of [...walls, ...windows]) part.dispose()
	return made
}

// Whatever stands in the World is nearer than any far city, however far across it you look.
// So the cities take the last sliver of depth, keeping their own order inside it.
const behindEverything = /* glsl */ `
	vec4 behind(vec4 at) {
		at.z = at.w * (.99996 + 3e-5 * clamp((at.w - 100.) / 100., 0., 1.));
		return at;
	}`

// `crayon` lays strokes over the clay (crayon-sky.js, a trial).
export function addFarCities(root, crayon) {
	const [stone, lights] = raise()
	const climb = { value: 0 } // metres your eye stands above the World's paving
	const walls = new THREE.Mesh(
		stone,
		new THREE.ShaderMaterial({
			transparent: true, // only for the order: after the stars, which it hides
			uniforms: {
				dark,
				climb,
				horizon: { value: new THREE.Color('#f7d2a6') },
				nightfall: { value: new THREE.Color(nightHorizon) },
				shade: { value: new THREE.Color('#8a6c9b') },
				clay: { value: new THREE.Color('#e39a76') },
				dusk: { value: new THREE.Color('#5f4580') },
				...crayon?.uniforms,
			},
			vertexShader: /* glsl */ `${behindEverything}
				attribute float light;
				varying float facing, high;
				varying vec3 at;
				void main() {
					at = position;
					facing = light;
					high = position.y;
					gl_Position = behind(projectionMatrix * modelViewMatrix * vec4(position, 1.));
				}`,
			fragmentShader: /* glsl */ `${crayon?.glsl ?? ''}
				uniform float dark, climb;
				uniform vec3 horizon, nightfall, shade, clay, dusk;
				varying float facing, high;
				varying vec3 at;
				void main() {
					float sunlit = smoothstep(-.1, .55, facing);
					vec3 day = mix(shade, clay, sunlit);
					vec3 night = dusk * (.86 + .2 * sunlit);
					// The haze is deepest at the foot, where the cloud sea meets the sky, and from high
					// up, where you would see that foot, it reaches farther up the walls.
					float haze = mix(1., .16, smoothstep(3., 30. + .8 * climb, high));
					gl_FragColor = vec4(mix(mix(day, night, dark), mix(horizon, nightfall, dark), haze), 1.);
					${crayon ? 'gl_FragColor.rgb = draw(gl_FragColor.rgb, at, sunlit, haze);' : ''}
				}`,
		}),
	)
	const windows = new THREE.Mesh(
		lights,
		new THREE.ShaderMaterial({
			transparent: true,
			uniforms: { dark, lamp },
			vertexShader: /* glsl */ `${behindEverything}
				uniform float dark;
				attribute float when;
				void main() {
					gl_Position = behind(projectionMatrix * modelViewMatrix * vec4(position, 1.));
					gl_Position.z -= 1e-6 * gl_Position.w;
					if (dark < when) gl_Position = vec4(2., 2., 2., 1.);
				}`,
			fragmentShader: /* glsl */ `
				uniform float lamp;
				void main() { gl_FragColor = vec4(vec3(1., .5, .13) * lamp, 1.); }`,
			side: THREE.DoubleSide,
		}),
	)
	walls.name = 'far-cities'
	windows.name = 'far-city-lights'
	walls.renderOrder = -8
	windows.renderOrder = -7
	windows.visible = false
	for (const mesh of [walls, windows]) {
		mesh.layers.set(FORWARD_LAYER)
		mesh.frustumCulled = false
		root.add(mesh)
	}
	return {
		follow(eye) {
			for (const mesh of [walls, windows])
				mesh.position.set(eye.x * (1 - DRIFT), seaBelow(eye.y), eye.z * (1 - DRIFT))
			climb.value = Math.max(0, eye.y - 4)
			windows.visible = dark.value > 0
		},
		dispose() {
			for (const mesh of [walls, windows]) {
				mesh.removeFromParent()
				mesh.geometry.dispose()
				mesh.material.dispose()
			}
		},
	}
}
