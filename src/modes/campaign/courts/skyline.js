import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { sandstone } from '../../../core/sandstone.js'
import { NOISE } from '../../../core/noise.js'
import { dark, lamp } from './night.js'

// How high the cloud sea lies for an eye this high. Fall off the World and it opens and sinks before
// you, down to its bed, where you can fly along it.
export const SEA_BED = -86
export const seaBelow = (y) =>
	THREE.MathUtils.lerp(SEA_BED, -14, THREE.MathUtils.smoothstep(y, -42, -9))

export const nightHorizon = '#c08fb4' // where the cloud sea meets the sky, before the night's grade

// The arch opens to the sky. Only the narrow slits have dark backs.
function greatGate() {
	const wall = new THREE.Shape()
	wall.moveTo(-36, -18)
	// Its crown is a row of upright slabs, each of its own height, with sky in the slots between.
	for (const [x, end, top, slot] of [
		[-32, -26, 88, 76],
		[-24.6, -18.6, 101, 74],
		[-17.4, -13, 94, 79],
		[-11.4, -4.4, 112, 80],
		[-3, 3.6, 119, 76],
		[5.4, 12, 108, 84],
		[13.4, 19, 114, 72],
		[20.6, 26, 99, 70],
		[27.4, 32, 90, 70],
	]) {
		const round = Math.min(3, (end - x) / 2)
		wall.lineTo(x, top - (x % 2 ? round : 0))
		if (x % 2) wall.absarc(x + round, top - round, round, Math.PI, Math.PI / 2, true)
		wall.lineTo(end, top)
		wall.lineTo(end, slot)
		if (end < 32) wall.lineTo(end + 1.4, slot)
	}
	wall.lineTo(34, -18)
	wall.lineTo(24, -18)
	wall.lineTo(24, 18)
	wall.absellipse(0, 18, 24, 45, 0, Math.PI, false)
	wall.lineTo(-24, -18)
	wall.closePath()
	for (const [x, y, w, h] of [
		[-23, 73, 3.4, 12],
		[-17, 77, 2.4, 8],
		[-22, 65, 1.4, 4],
		[-19, 65, 1.4, 4],
		[-12, 72, 1, 2],
		[-9, 87, 2, 6],
		[8, 77, 3, 10],
		[19, 46, 2.8, 11],
		[25, 55, 1.1, 3],
	]) {
		const slot = new THREE.Shape()
		slot.moveTo(x, y)
		slot.lineTo(x + w, y)
		slot.lineTo(x + w, y + h)
		slot.lineTo(x, y + h)
		slot.closePath()
		wall.holes.push(slot)
	}
	const vault = new THREE.ExtrudeGeometry(wall, {
		depth: 9,
		curveSegments: 22,
		bevelThickness: 0.26,
		bevelSize: 0.24,
		bevelSegments: 2,
	})
	const slits = new THREE.ShapeGeometry(wall.holes).toNonIndexed()
	return { vault: vault.translate(-30, 0, -45), slits: slits.translate(-30, 0, -45) }
}

function city(gateOnly) {
	const parts = []
	const sun = new THREE.Vector3(-0.78, 1, 0.41).normalize()
	const normal = new THREE.Vector3()
	// Fire the sun and shade into the clay once; only the veil of air changes on the climb.
	function paint(geometry, shadow, light, haze) {
		const { position, normal: normals } = geometry.attributes
		const pigment = []
		const dark = new THREE.Color(shadow),
			pale = new THREE.Color(light),
			tint = new THREE.Color()
		for (let i = 0; i < position.count; i++) {
			const facing = normal.fromBufferAttribute(normals, i).dot(sun)
			tint.copy(dark).lerp(pale, THREE.MathUtils.smoothstep(facing, -0.26, 0.53))
			pigment.push(tint.r, tint.g, tint.b, haze)
		}
		geometry.setAttribute('pigment', new THREE.Float32BufferAttribute(pigment, 4))
		geometry.deleteAttribute('uv')
		parts.push(geometry)
	}
	// Who lights them nobody has seen. Each has its own moment in the dusk, so they come on one by one.
	const windows = []
	let lit = 0
	function lamplit(geometry) {
		const flat = geometry.index ? geometry.toNonIndexed() : geometry
		if (flat !== geometry) geometry.dispose()
		const when = 0.42 + 0.5 * ((lit++ * 0.618) % 1)
		const { count } = flat.attributes.position
		flat.setAttribute('when', new THREE.Float32BufferAttribute(Array(count).fill(when), 1))
		flat.deleteAttribute('uv')
		flat.deleteAttribute('normal')
		windows.push(flat)
	}
	const { vault, slits } = greatGate()
	for (const [x, y, w, h] of [
		[-22, 65, 1.4, 4],
		[8, 77, 3, 10],
		[25, 55, 1.1, 3],
	])
		lamplit(new THREE.PlaneGeometry(w, h).translate(x + w / 2 - 30, y + h / 2, -35.6))
	paint(vault, '#252932', '#fff4d8', 0.18)
	paint(slits, '#101722', '#101722', 0.024)
	paint(sandstone(68, 0.8, 3).translate(-30, 64, -36), '#83796b', '#fff6db', 0.26)
	paint(sandstone(3, 108, 6).translate(-61, 36, -36), '#857c6d', '#fff6db', 0.26)
	paint(sandstone(6, 95, 8).translate(-1, 29, -36), '#857c6d', '#fff6db', 0.26)

	// Beyond the gate, only the stepped shoulders and open belfries survive the haze.
	function tower(x, z, width, top, opening) {
		const outline = new THREE.Shape()
		outline.moveTo(-0.64, -18)
		outline.lineTo(-0.58, top * 0.55)
		outline.lineTo(-0.28, top * 0.55)
		outline.lineTo(-0.25, top)
		outline.lineTo(0.39, top)
		outline.lineTo(0.39, top * 0.82)
		outline.lineTo(0.51, top * 0.82)
		outline.lineTo(0.65, -18)
		outline.closePath()
		if (opening) {
			const arch = new THREE.Path()
			arch.moveTo(-0.12, top * 0.63)
			arch.lineTo(0.26, top * 0.63)
			arch.absellipse(0.07, top * 0.84, 0.19, top * 0.09, 0, Math.PI, false)
			arch.closePath()
			outline.holes.push(arch)
		}
		const depth = width * 0.54
		const shape = new THREE.ExtrudeGeometry(outline, {
			depth,
			bevelEnabled: false,
			curveSegments: 6,
		})
		const facing = Math.atan2(-x, -z) + 0.26
		shape
			.scale(width, 1, 1)
			.translate(0, 0, -depth / 2)
			.rotateY(facing)
			.translate(x, 0, z)
		for (const [across, up] of [
			[-0.36, 0.42],
			[0.2, 0.5],
			[0.34, 0.28],
		])
			lamplit(
				new THREE.PlaneGeometry(0.5, 1.3)
					.translate(across * width, top * up, depth / 2 + 0.05)
					.rotateY(facing)
					.translate(x, 0, z),
			)
		paint(shape, '#665268', '#d69c79', 1)
	}
	// The World has whole cities out there instead (far-cities.js).
	if (!gateOnly) {
		tower(34, -83, 16, 29, false)
		tower(56, -65, 14, 51, true)
		tower(65, -52, 9, 23, false)
		tower(78, -8, 18, 17, false)
		tower(92, 48, 17, 38, true)
		tower(8, 91, 23, 30, true)
		tower(-14, 101, 12, 15, false)
		tower(-72, 57, 14, 34, false)
		tower(-85, 2, 16, 24, true)
	}
	const geometry = mergeGeometries(parts)
	const lights = mergeGeometries(windows)
	for (const part of [...parts, ...windows]) part.dispose()
	return { city: geometry, lights }
}

export function addSkyline(root, { gateOnly = false, distant = false } = {}) {
	const mist = { value: new THREE.Color('#becdd8') }
	const { city: towers, lights } = city(gateOnly)
	const stone = new THREE.Mesh(
		towers,
		new THREE.ShaderMaterial({
			uniforms: { mist },
			transparent: distant,
			vertexShader: /* glsl */ `
				attribute vec4 pigment;
				varying vec4 clay;
				varying vec3 at;
				void main() {
					clay = pigment;
					at = position;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
				}`,
			fragmentShader: /* glsl */ `
				uniform vec3 mist;
				varying vec4 clay;
				varying vec3 at;
				void main() {
					float air = smoothstep(20., 136., distance(cameraPosition.xz, at.xz)) * clay.a;
					float alpha = ${distant ? '1. - smoothstep(13., 49., cameraPosition.z)' : '1.'};
					float fog = smoothstep(-7., 15., -at.y);
					gl_FragColor = vec4(mix(clay.rgb, mist, air + (1.-air)*fog), alpha);
				}`,
		}),
	)
	// The sea's middle keeps straight below the eye, where a level gaze divides its depth by
	// nothing. A software renderer then draws every triangle that meets there over the whole
	// view, so the rings keep those triangles short and out of sight beneath the feet.
	const seaMaterial = (crayon) =>
		new THREE.ShaderMaterial({
			uniforms: {
				mist,
				dark,
				horizon: { value: new THREE.Color('#f7d2a6') },
				nightfall: { value: new THREE.Color(nightHorizon) },
				...crayon?.uniforms,
			},
			vertexShader: /* glsl */ `
				varying vec2 at;${crayon ? 'varying float below;' : ''}
				void main() {
					at = (modelMatrix * vec4(position, 1.)).xz;
					${crayon ? 'below = modelMatrix[3].y;' : ''}
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
				}`,
			fragmentShader: /* glsl */ `${NOISE}${crayon ? `${crayon.glsl} varying float below;` : ''}
				uniform vec3 mist, horizon, nightfall;
				uniform float dark;
				varying vec2 at;
				void main() {
					vec2 p = at * vec2(.035, .066);
					float bank = isleFbm(p);
					float light = bank - isleFbm(p + vec2(-.12, .06));
					float d = distance(cameraPosition.xz, at);
					// Down on its bed you see how torn it is.
					float near = smoothstep(-28., -48., cameraPosition.y) * (1. - smoothstep(14., 60., d));
					if (near > 0.) {
						float torn = isleFbm(at * vec2(.21, .3)) - .5;
						bank += torn * .7 * near;
						light += torn * .3 * near;
					}
					vec3 cloud = mix(mist*.51, mist, smoothstep(.22, .62, bank));
					cloud = mix(cloud, vec3(.98, .94, .87), smoothstep(.0, .15, light)*.55);
					cloud = mix(cloud, mist, smoothstep(26., 95., d));
					gl_FragColor = vec4(mix(cloud, mix(horizon, nightfall, dark), smoothstep(78., 128., d)), 1.);
					${
						crayon
							? `vec4 low = drift(normalize(vec3(at.x, below, at.y) - cameraPosition), gl_FragColor.rgb);
					gl_FragColor.rgb = mix(gl_FragColor.rgb, low.rgb, low.a);`
							: ''
					}
				}`,
		})
	const plain = seaMaterial()
	const sea = new THREE.Mesh(new THREE.RingGeometry(0, 170, 64, 17).rotateX(-Math.PI / 2), plain)
	const windows = new THREE.Mesh(
		lights,
		new THREE.ShaderMaterial({
			uniforms: { dark, lamp },
			vertexShader: /* glsl */ `
				uniform float dark;
				attribute float when;
				void main() {
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
					if (dark < when) gl_Position = vec4(2., 2., 2., 1.);
				}`,
			fragmentShader: /* glsl */ `
				uniform float lamp;
				void main() { gl_FragColor = vec4(vec3(1., .5, .13) * lamp, 1.); }`,
			side: THREE.DoubleSide,
		}),
	)
	windows.name = 'city-lights'
	windows.visible = false
	sea.position.y = -14
	stone.name = 'ivory-gate-and-city'
	sea.name = 'cloud-sea'
	for (const mesh of [stone, sea, windows]) {
		mesh.layers.set(FORWARD_LAYER)
		root.add(mesh)
	}
	const clear = () => {
		for (const mesh of [stone, sea, windows]) {
			mesh.removeFromParent()
			mesh.geometry.dispose()
			mesh.material.dispose()
		}
	}
	// Only dusk needs the extra strokes where sky meets cloud. Keep the ordinary shader for daylight.
	clear.paint = (crayon) => {
		if (sea.material !== plain) sea.material.dispose()
		sea.material = crayon ? seaMaterial(crayon) : plain
	}
	clear.follow = (pos) => {
		sea.position.x = pos.x
		sea.position.z = pos.z
		// Fall off the World and the clouds sink before you, so there is always a sea to swoop over.
		sea.position.y = seaBelow(pos.y)
		stone.visible = !distant || pos.z < 49
		windows.visible = dark.value > 0 && (!distant || pos.z < 23)
	}
	return clear
}
