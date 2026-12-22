import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { NOISE } from '../../../core/noise.js'
import { PALETTE } from '../../../core/style.js'
import { WATER_GLAZE } from './aqueduct-water.js'
import { clayPalette } from './light.js'

// A sheet of shallow water that has stopped going anywhere, in the Aqueduct's own glaze. It is
// drawn and nothing more: feet and balls still meet the paving beneath it.
//
// `reflectIn` lays a creature's likeness on it without drawing the scene again. Each mesh gets a
// twin that shares its geometry and place. The twin is turned upside down under the surface, then
// drawn on the surface itself, at the very spot your eye would have met it. It follows any pose.

// The Baths' basin, in World metres: the clear paving between the bell and the east wall.
export const bathsPool = { x: -45.6, z: 27.15, halfX: 3.4, halfZ: 1.95 }
export const poolDepth = 0.045 // above the ground a creature stands on; the paving lies at 0.018

const water = /* glsl */ `
	${NOISE}
	uniform float time, level;
	uniform vec4 pool; // west, north, east, south
	uniform vec3 origin; // where the sun print's island lies in the World
	uniform sampler2D plate;
	uniform vec4 frame;
	uniform vec3 sun;
	${WATER_GLAZE}

	float bankAt(vec2 at) {
		vec2 rim = min(at - pool.xy, pool.zw - at);
		return min(rim.x, rim.y);
	}

	vec4 stillWater(vec3 at) {
		float bank = bankAt(at.xz);
		float direct = sunExposure(at - origin + vec3(0., .04, 0.));
		float n1 = isleNoise(at.xz * .9 + time * vec2(.05, .03));
		float n2 = isleNoise(at.xz * 2.6 + time * vec2(-.07, .04));
		float edgeDepth = 1. - smoothstep(.04, .6, bank);
		vec3 col = mix(shallowSun, deepSun, edgeDepth * .6 + (1. - n1) * .28);
		col = mix(shadeCol, col, .26 + .74 * direct);

		// A few slow, thin contours, where the Aqueduct has a current.
		vec3 foam = mix(vec3(.82, .89, .95), vec3(1., .98, .92), direct);
		float contour = (n1 * .72 + n2 * .28) * 5.;
		float width = max(.05, 1.5 * fwidth(contour));
		float line = (1. - smoothstep(0., width, abs(fract(contour) - .5))) * .05 / width;
		col = mix(col, foam, line * smoothstep(.38, .7, n2) * .34);

		vec3 eye = normalize(cameraPosition - at);
		vec3 ripple = normalize(vec3((n2 - .5) * .14, 1., (n1 - .5) * .16));
		float glint = pow(max(0., dot(ripple, normalize(normalize(sun) + eye))), 40.) * direct;
		col += vec3(1., .96, .86) * (.4 * glint + .1 * pow(1. - max(0., eye.y), 3.));

		// The same thin ink where water meets stone, and the same haze with distance.
		col = mix(col, ink, .72 * (1. - smoothstep(.02, .06, bank)));
		col = mix(col, vec3(.83, .59, .52), smoothstep(24., 72., distance(cameraPosition, at)) * .43);
		return vec4(col, mix(.8, .9, edgeDepth) * smoothstep(0., .03, bank));
	}`

// `light` is the island's sun print, `ground` the height a creature stands at in the pool, and
// `origin` the island's place in the World. Coordinates are the World's.
export function stillWater(light, time, { x, z, halfX, halfZ }, ground, origin) {
	const level = ground + poolDepth
	const uniforms = {
		time,
		level: { value: level },
		pool: { value: new THREE.Vector4(x - halfX, z - halfZ, x + halfX, z + halfZ) },
		origin: { value: new THREE.Vector3().copy(origin) },
		plate: light.plate,
		frame: light.frame,
		sun: light.sun,
	}
	const geometry = new THREE.PlaneGeometry(2 * halfX, 2 * halfZ).rotateX(-Math.PI / 2)
	const material = new THREE.ShaderMaterial({
		uniforms,
		transparent: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
			varying vec3 at;
			void main() {
				at = (modelMatrix * vec4(position, 1.)).xyz;
				gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
			}`,
		fragmentShader: /* glsl */ `
			${water}
			varying vec3 at;
			void main() { gl_FragColor = stillWater(at); }`,
	})
	const mesh = new THREE.Mesh(geometry, material)
	mesh.name = 'still-water'
	mesh.position.set(x, level, z).sub(origin)
	mesh.layers.set(FORWARD_LAYER)
	mesh.renderOrder = 2
	return {
		mesh,
		uniforms,
		bounds: new THREE.Sphere(new THREE.Vector3(x, level, z), Math.hypot(halfX, halfZ)),
		dispose() {
			mesh.removeFromParent()
			geometry.dispose()
			material.dispose()
		},
	}
}

const pigments = Object.values(PALETTE).map((color) => new THREE.Color(color))
const { sun: sunTint, shade: shadeTint, bandMix } = clayPalette.light

function likeness(uniforms, source) {
	return new THREE.ShaderMaterial({
		uniforms: {
			...uniforms,
			pigments: { value: pigments },
			sunTint: { value: new THREE.Color(sunTint) },
			shadeTint: { value: new THREE.Color(shadeTint) },
			bandMix: { value: new THREE.Vector2(...bandMix) },
			role: source.uniforms.uStyleId,
			plain: source.uniforms.uFlat,
		},
		// Opaque, but drawn after the water it lies on. Its depth sorts beak from breast.
		transparent: true,
		depthWrite: true,
		side: THREE.BackSide, // upside down, every face winds the other way
		vertexShader: /* glsl */ `
			uniform float level, time, role, plain;
			varying vec3 under, n;
			varying vec2 style;
			void main() {
				vec4 p = vec4(position, 1.);
				vec3 normalL = normal;
				style = vec2(role, plain);
				#ifdef USE_INSTANCING
					p = instanceMatrix * p;
					normalL = mat3(instanceMatrix) * normalL;
				#endif
				#ifdef USE_INSTANCING_COLOR
					style = vec2(instanceColor.r * 255., instanceColor.g);
				#endif
				n = (vec4(normalMatrix * normalL, 0.) * viewMatrix).xyz;
				under = (modelMatrix * p).xyz;
				float height = under.y - level;
				under.y = level - height;
				// Still water is never quite still. What stands highest wavers most.
				under.x += .012 * height * sin(7. * height + 1.1 * time);
				under.z += .009 * height * sin(5.3 * height - .9 * time);
				gl_Position = projectionMatrix * viewMatrix * vec4(under, 1.);
				// Keep where it falls on the screen, but take the depth of the surface there, a
				// hair nearer for whatever lies nearer. 1 / distance stays flat across a triangle.
				float over = max(cameraPosition.y - level, 1e-3);
				gl_Position.z += projectionMatrix[3][2] * (height / over + .015);
			}`,
		fragmentShader: /* glsl */ `
			${water}
			uniform vec3 pigments[${pigments.length}];
			uniform vec3 sunTint, shadeTint;
			uniform vec2 bandMix;
			varying vec3 under, n;
			varying vec2 style;
			void main() {
				float over = cameraPosition.y - level;
				if (over <= 0. || under.y > level) discard;
				vec3 at = mix(cameraPosition, under, over / (cameraPosition.y - under.y));
				float bank = bankAt(at.xz);
				if (bank < 0.) discard;

				// The style pass's three flat bands, by the light on the creature itself.
				vec3 col = pigments[int(style.x + .5)];
				if (style.y < .5) {
					vec3 N = normalize(n);
					float shade = .5 + .5 * dot(N, normalize(sun));
					float band = shade > .66 ? 1. : shade > .38 ? .5 : 0.;
					col = mix(col, sunTint, band * bandMix.x);
					col = mix(col, shadeTint, (1. - band) * bandMix.y);
					float turned = abs(dot(N * vec3(1., -1., 1.), normalize(cameraPosition - under)));
					col = mix(ink, col, smoothstep(.14, .3, turned));
				}
				float clear = mix(.8, .6, clamp((level - under.y) / 2.2, 0., 1.));
				clear *= smoothstep(.02, .14, bank);
				gl_FragColor = vec4(mix(stillWater(at).rgb, col * vec3(.8, .93, .95), clear), 1.);
			}`,
	})
}

const inverse = new THREE.Matrix4()

// A twin is found where its likeness lies, not where its creature stands: with no water in view,
// it is not drawn, whichever camera is looking.
function lieIn(twin, bounds) {
	twin.boundingSphere = new THREE.Sphere()
	twin.updateMatrixWorld = function (force) {
		THREE.Object3D.prototype.updateMatrixWorld.call(this, force)
		const { boundingSphere: sphere, matrixWorld } = this
		sphere.center.copy(bounds.center).applyMatrix4(inverse.copy(matrixWorld).invert())
		sphere.radius = bounds.radius / (matrixWorld.getMaxScaleOnAxis() || 1)
	}
}

// Call once the figure is built. Returns what clears it away again.
export function reflectIn({ uniforms, bounds }, figure) {
	const meshes = []
	figure.traverse((o) => o.isMesh && o.material.uniforms?.uStyleId && meshes.push(o))
	const materials = new Map()
	const twins = meshes.map((mesh) => {
		const { geometry, material: source } = mesh
		if (!materials.has(source)) materials.set(source, likeness(uniforms, source))
		const material = materials.get(source)
		let twin
		if (mesh.isInstancedMesh) {
			twin = new THREE.InstancedMesh(geometry, material, mesh.count)
			twin.instanceMatrix = mesh.instanceMatrix
			twin.instanceColor = mesh.instanceColor
		} else twin = new THREE.Mesh(geometry, material)
		lieIn(twin, bounds)
		twin.layers.set(FORWARD_LAYER)
		twin.renderOrder = 3
		mesh.add(twin)
		return twin
	})
	return () => {
		for (const twin of twins) {
			twin.removeFromParent()
			twin.dispose?.()
		}
		for (const material of materials.values()) material.dispose()
	}
}
