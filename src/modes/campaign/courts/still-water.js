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
// drawn on the surface itself, at the very spot your eye would have met it. It follows any pose,
// and breaks up when `uniforms.touched` says something has struck the water.

// The Baths' basin, in World metres. The water stands against the stone to the north and east and
// along the lip. Short of the bell, and in the gap at the lip's end, it has only worn paving to
// hold it and gives out where it likes, within half a metre either side of `west` and `south`.
export const bathsPool = {
	north: 25,
	east: -42,
	west: -48.7,
	south: 29.45,
	lip: { x: -50, z: 29.5, halfX: 6, halfZ: 0.25 },
}
export const bathsBell = { x: -50, z: 26.75 } // on the paving beyond the west shore
export const poolDepth = 0.045 // above the ground a creature stands on; the paving lies at 0.018

// What has touched the water: where, how many seconds ago, and how hard. The slots belong to a strike
// (1 breaks a likeness up altogether), the latest drop to fall, and the latest footfall.
const disturbance = /* glsl */ `
	uniform vec4 touched[3];

	// How far the surface leans, from rings running outwards and dying away behind their front.
	vec2 leanAt(vec2 at) {
		vec2 lean = vec2(0.);
		for (int i = 0; i < 3; i++) {
			vec4 s = touched[i];
			if (s.w <= 0. || s.z < 0.) continue;
			vec2 away = at - s.xy;
			float r = length(away), front = .1 + 1.3 * s.z;
			float train = (1. - smoothstep(front - .2, front, r)) * smoothstep(front - 1.5, front - .3, r);
			float height = s.w * exp(-1.5 * s.z) * train / (1. + .6 * r);
			lean += away / max(r, .05) * height * sin(17. * (r - front));
		}
		return lean;
	}`

const water = /* glsl */ `
	${disturbance}
	${NOISE}
	uniform float time, level;
	uniform vec4 pool; // west, north, east, south
	uniform vec4 lip; // its middle, and half its length and thickness
	uniform vec3 origin; // where the sun print's island lies in the World
	uniform sampler2D plate;
	uniform vec4 frame;
	uniform vec3 sun;
	${WATER_GLAZE}

	float stoneAt(vec2 at) {
		return min(min(pool.z - at.x, at.y - pool.y), length(max(abs(at - lip.xy) - lip.zw, 0.)));
	}

	// Metres in from where the water gives out on the open paving; below nothing is dry.
	float shoreAt(vec2 at) {
		vec2 p = at - pool.zw;
		float behind = max(0., lip.x + lip.z - at.x) * (at.y < lip.y ? 1.5 : -1.5);
		float shore = min(at.x - pool.x, pool.w - at.y + behind);
		// Three sizes of wear in the paving, and a little water creeping on along the stone.
		shore += .62 * (isleNoise(p * 1.1 + 40.) - .5) + .2 * (isleNoise(p * 3.7 + 9.) - .5);
		shore += .05 * (isleNoise(p * 11.) - .5);
		return shore + .2 * exp(-5. * max(0., stoneAt(at)));
	}

	vec4 stillWater(vec3 at) {
		float stone = stoneAt(at.xz), shore = shoreAt(at.xz);
		float direct = sunExposure(at - origin + vec3(0., .04, 0.));
		float n1 = isleNoise(at.xz * .9 + time * vec2(.05, .03));
		float n2 = isleNoise(at.xz * 2.6 + time * vec2(-.07, .04));
		float edgeDepth = 1. - smoothstep(.04, .5, stone);
		vec3 col = mix(shallowSun, deepSun, edgeDepth * .6 + (1. - n1) * .28);
		float shallows = 1. - smoothstep(0., .5, shore);
		col = mix(col, shallowSun * 1.12, .55 * shallows);
		col = mix(shadeCol, col, .26 + .74 * direct);

		// One or two slow, faint contours, where the Aqueduct has a current.
		vec3 foam = mix(vec3(.82, .89, .95), vec3(1., .98, .92), direct);
		float contour = (n1 * .72 + n2 * .28) * 1.8;
		float width = max(.02, 1.5 * fwidth(contour));
		float line = (1. - smoothstep(0., width, abs(fract(contour) - .5))) * .02 / width;
		col = mix(col, foam, line * smoothstep(.45, .75, n2) * .16);

		vec3 eye = normalize(cameraPosition - at);
		vec2 lean = leanAt(at.xz);
		col = mix(col, foam, .45 * smoothstep(.1, .5, length(lean)));
		vec3 ripple = normalize(vec3((n2 - .5) * .14 + .5 * lean.x, 1., (n1 - .5) * .16 + .5 * lean.y));
		float glint = pow(max(0., dot(ripple, normalize(normalize(sun) + eye))), 40.) * direct;
		col += vec3(1., .96, .86) * (.4 * glint + .1 * pow(1. - max(0., eye.y), 3.));

		// The same thin ink where water meets stone, and the same haze with distance.
		col = mix(col, ink, .72 * (1. - smoothstep(.02, .06, stone)));
		col = mix(col, vec3(.83, .59, .52), smoothstep(24., 72., distance(cameraPosition, at)) * .43);

		// It thins to nothing over the paving, with a fine bright brim and a damp margin beyond it.
		col += .1 * direct * smoothstep(0., .02, shore) * (1. - smoothstep(.02, .06, shore));
		float film = mix(.8, .9, edgeDepth) * smoothstep(-.01, .02, shore);
		film *= mix(.42, 1., smoothstep(0., .45, shore));
		float damp = .2 * smoothstep(-.12, -.02, shore);
		float cover = max(film, damp);
		return vec4(mix(vec3(.42, .37, .36), col, film / max(cover, 1e-3)), cover);
	}`

// `light` is the island's sun print, `ground` the height a creature stands at in the pool, and
// `origin` the island's place in the World. Coordinates are the World's.
export function stillWater(light, time, { north, east, west, south, lip }, ground, origin) {
	const level = ground + poolDepth
	// The sheet runs a little under the stone, and out past the furthest the shore can wander.
	const wide = east - west + 0.85
	const deep = south - north + 0.75
	const x = east + 0.05 - wide / 2
	const z = north - 0.05 + deep / 2
	const uniforms = {
		time,
		level: { value: level },
		pool: { value: new THREE.Vector4(west, north, east, south) },
		lip: { value: new THREE.Vector4(lip.x, lip.z, lip.halfX, lip.halfZ) },
		origin: { value: new THREE.Vector3().copy(origin) },
		touched: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, -1, 0)) },
		plate: light.plate,
		frame: light.frame,
		sun: light.sun,
	}
	const geometry = new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2)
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
		bounds: new THREE.Sphere(new THREE.Vector3(x, level, z), Math.hypot(wide, deep) / 2),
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
			${disturbance}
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
				// Rings carry each piece of him off by the lean of the water it lies on.
				float rise = max(cameraPosition.y - level, 1e-3);
				vec2 lies = mix(cameraPosition.xz, under.xz, rise / (rise + max(height, 0.)));
				under.xz += leanAt(lies) * (.25 + .4 * max(height, 0.));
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
				float shore = shoreAt(at.xz);
				if (shore < 0. || stoneAt(at.xz) < 0.) discard;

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
				// A strike leaves scraps of him between the rings, and they join up as it dies away.
				vec4 blow = touched[0];
				if (blow.w > 0. && blow.z >= 0.) {
					float r = distance(at.xz, blow.xy);
					float broken = blow.w * exp(-.95 * blow.z) * smoothstep(0., .5, .3 + 2. * blow.z - r);
					float scrap = isleNoise(vec2(9. * r - 7. * blow.z, 3.) + at.xz * 4.);
					clear *= 1. - smoothstep(-.12, .12, broken * 1.25 - .2 - scrap);
				}
				col = mix(stillWater(at).rgb, col * vec3(.8, .93, .95), clear);
				gl_FragColor = vec4(col, smoothstep(0., .22, shore));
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
