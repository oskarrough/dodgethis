import * as THREE from 'three'
import { FORWARD_LAYER } from '../../core/stylepass.js'

// Glaze is a dark, smooth pour with a bright rolled rim, and its shine slides along with you.
// Sand is pale and dull, combed into ridges that stand proud of the paving. Either can be told
// from the other, and from plain stone, by its brightness and its pattern alone.
const lift = 0.07 // metres: clear of the uneven paving, as the plates are

const common = /* glsl */ `
	uniform vec4 pool; // x, z, half width, half depth
	uniform float corner;
	varying vec3 at;
	float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
	float noise(vec2 p) {
		vec2 i = floor(p), f = fract(p);
		f = f * f * (3. - 2. * f);
		return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
			mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
	}
	// Metres inside the edge, as in floors.js.
	float insetAt(vec2 p) {
		vec2 d = abs(p - pool.xy) - pool.zw + corner;
		return corner - min(max(d.x, d.y), 0.) - length(max(d, 0.));
	}
	// Combs lean across the way and wander a little, like sand under shallow water.
	float combs(vec2 p) {
		return (p.y + .22 * p.x + .5 * noise(p * .9) + .16 * noise(p * 2.7)) * 1.9;
	}
	float ridge(vec2 p) {
		float t = fract(combs(p));
		return t < .7 ? t / .7 : (1. - t) / .3;
	}`

const vertex = /* glsl */ `
	${common}
	void main() {
		at = (modelMatrix * vec4(position, 1.)).xyz;
		#ifdef SAND
			at.y += smoothstep(0., .5, insetAt(at.xz)) * (.02 + .045 * ridge(at.xz));
		#endif
		gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
	}`

const glazeLook = /* glsl */ `
	${common}
	uniform vec3 sun;
	void main() {
		float edge = insetAt(at.xz) + .05 * (noise(at.xz * 2.3) - .5);
		float px = fwidth(edge);
		vec3 eye = normalize(cameraPosition - at);
		// The pour is level but for a slow swell, and rolls over at its rim.
		vec2 swell = vec2(noise(at.xz * .7), noise(at.zx * .7 + 9.)) - .5;
		vec3 n = normalize(vec3(swell.x * .1, 1., swell.y * .1));
		vec3 glance = reflect(-eye, n);
		float graze = pow(1. - max(eye.y, 0.), 3.);
		vec3 deep = mix(vec3(.02, .19, .25), vec3(.05, .36, .4), noise(at.xz * .8 + 3.));
		vec3 sky = mix(vec3(1., .8, .66), vec3(.5, .47, .72), smoothstep(.05, .75, glance.y));
		vec3 col = mix(deep, sky, .16 + .5 * graze);
		// Printed bars of light that travel over the pour as the eye does.
		float across = glance.x * 5. + glance.z * 2.2 + swell.x * 1.5;
		float bar = abs(fract(across * .5) - .5);
		float soft = max(fwidth(across), .004);
		col = mix(col, vec3(.93, 1., .97), .62 * (1. - smoothstep(.07, .07 + soft, bar)));
		col = mix(col, vec3(.93, 1., .97), .45 * (1. - smoothstep(.012, .012 + soft, abs(bar - .13))));
		col += vec3(1., .95, .85) * .8 * pow(max(dot(glance, normalize(sun)), 0.), 60.);
		// A fat bright bead, inked on the outside.
		float bead = smoothstep(.05, .05 + px, edge) * (1. - smoothstep(.15, .15 + px, edge));
		col = mix(col, vec3(.8, 1., .93), bead);
		col = mix(vec3(.06, .16, .22), col, smoothstep(.025, .025 + px, edge));
		gl_FragColor = vec4(col, smoothstep(-px, 0., edge));
	}`

const sandLook = /* glsl */ `
	${common}
	void main() {
		float edge = insetAt(at.xz) + .2 * (noise(at.xz * 3.1) - .5) + .06 * (noise(at.xz * 11.) - .5);
		float px = fwidth(edge);
		float t = fract(combs(at.xz));
		float far = smoothstep(.12, .45, fwidth(combs(at.xz)));
		vec3 col = mix(vec3(.93, .79, .53), vec3(1., .94, .74), t / .7);
		// The steep side of each comb lies in its own shade.
		float lee = smoothstep(.68, .72, t);
		col = mix(col, vec3(.66, .47, .36), lee * (1. - .7 * far));
		float grain = hash(floor(at.xz * 46.));
		float near = 1. - smoothstep(2.5, 7., distance(cameraPosition, at));
		col *= 1. - .22 * step(.86, grain) * near;
		col = mix(vec3(.45, .29, .25), col, smoothstep(.03, .03 + px, edge));
		// Loose grains thrown past the edge.
		float spill = step(.8, hash(floor(at.xz * 30.) + 7.)) * smoothstep(-.28, 0., edge);
		float cover = max(smoothstep(-px, 0., edge), .85 * spill * near);
		gl_FragColor = vec4(col, cover);
	}`

export function createFloorsView(parent, keep, floors, light) {
	const sun = new THREE.Vector3().fromArray(light?.toArray?.() ?? light ?? [-0.78, 1, 0.29])
	for (const { kind, x, y = 0, z, halfX, halfZ, round = 0 } of floors) {
		const sand = kind === 'sand'
		const wide = 2 * halfX + 0.6,
			deep = 2 * halfZ + 0.6
		const cut = (metres) => (sand ? Math.ceil(metres / 0.1) : 1)
		const geometry = keep(
			new THREE.PlaneGeometry(wide, deep, cut(wide), cut(deep)).rotateX(-Math.PI / 2),
		)
		const material = keep(
			new THREE.ShaderMaterial({
				defines: sand ? { SAND: 1 } : {},
				uniforms: {
					pool: { value: new THREE.Vector4(x, z, halfX, halfZ) },
					corner: { value: round },
					sun: { value: sun },
				},
				transparent: true,
				depthWrite: false,
				vertexShader: vertex,
				fragmentShader: sand ? sandLook : glazeLook,
			}),
		)
		const mesh = new THREE.Mesh(geometry, material)
		mesh.name = `floor-${kind}`
		mesh.position.set(x, y + lift, z)
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = -3.2 // over the floor print and its decals, under every shadow
		parent.add(mesh)
	}
}
