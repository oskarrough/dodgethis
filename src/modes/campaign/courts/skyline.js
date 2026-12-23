import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { sandstone } from '../../../core/sandstone.js'
import { NOISE } from '../../../core/noise.js'

// The arch opens to the sky. Only the narrow slits have dark backs.
function greatGate() {
	const wall = new THREE.Shape()
	wall.moveTo(-36, -18)
	wall.lineTo(-32, 93)
	wall.lineTo(-10, 93)
	wall.lineTo(-10, 105)
	wall.lineTo(32, 105)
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
		[-5, 87, 2, 6],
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

function city(omitSouth = false) {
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
	const { vault, slits } = greatGate()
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
		shape
			.scale(width, 1, 1)
			.translate(0, 0, -depth / 2)
			.rotateY(Math.atan2(-x, -z) + 0.26)
			.translate(x, 0, z)
		paint(shape, '#665268', '#d69c79', 1)
	}
	tower(34, -83, 16, 29, false)
	tower(56, -65, 14, 51, true)
	tower(65, -52, 9, 23, false)
	tower(78, -8, 18, 17, false)
	if (!omitSouth) {
		tower(92, 48, 17, 38, true)
		tower(8, 91, 23, 30, true)
		tower(-14, 101, 12, 15, false)
		tower(-72, 57, 14, 34, false)
	}
	tower(-85, 2, 16, 24, true)
	const geometry = mergeGeometries(parts)
	for (const part of parts) part.dispose()
	return geometry
}

export function addSkyline(root, { omitSouth = false } = {}) {
	const mist = { value: new THREE.Color('#becdd8') }
	const stone = new THREE.Mesh(
		city(omitSouth),
		new THREE.ShaderMaterial({
			uniforms: { mist },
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
					float fog = smoothstep(-7., 15., -at.y);
					gl_FragColor = vec4(mix(clay.rgb, mist, air + (1.-air)*fog), 1.);
				}`,
		}),
	)
	// The sea's middle keeps straight below the eye, where a level gaze divides its depth by
	// nothing. A software renderer then draws every triangle that meets there over the whole
	// view, so the rings keep those triangles short and out of sight beneath the feet.
	const sea = new THREE.Mesh(
		new THREE.RingGeometry(0, 170, 64, 17).rotateX(-Math.PI / 2),
		new THREE.ShaderMaterial({
			uniforms: { mist, horizon: { value: new THREE.Color('#f7d2a6') } },
			vertexShader: /* glsl */ `
				varying vec2 at;
				void main() {
					at = (modelMatrix * vec4(position, 1.)).xz;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
				}`,
			fragmentShader: /* glsl */ `${NOISE}
				uniform vec3 mist, horizon;
				varying vec2 at;
				void main() {
					vec2 p = at * vec2(.035, .066);
					float bank = isleFbm(p);
					float light = bank - isleFbm(p + vec2(-.12, .06));
					vec3 cloud = mix(mist*.51, mist, smoothstep(.22, .62, bank));
					cloud = mix(cloud, vec3(.98, .94, .87), smoothstep(.0, .15, light)*.55);
					float d = distance(cameraPosition.xz, at);
					cloud = mix(cloud, mist, smoothstep(26., 95., d));
					gl_FragColor = vec4(mix(cloud, horizon, smoothstep(78., 128., d)), 1.);
				}`,
		}),
	)
	sea.position.y = -14
	stone.name = 'ivory-gate-and-city'
	sea.name = 'cloud-sea'
	for (const mesh of [stone, sea]) {
		mesh.layers.set(FORWARD_LAYER)
		root.add(mesh)
	}
	const clear = () => {
		for (const mesh of [stone, sea]) {
			mesh.removeFromParent()
			mesh.geometry.dispose()
			mesh.material.dispose()
		}
	}
	clear.follow = (pos) => {
		sea.position.x = pos.x
		sea.position.z = pos.z
	}
	return clear
}
