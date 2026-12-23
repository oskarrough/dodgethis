import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'

// Tinaja's tea bowl: thin, wide and round, on a small bare foot. The celadon lies over it inside and
// out, pools where the side turns under, and draws back at the rim to a pale line of its own clay.
// It is empty. She throws it about.

const TALL = 0.22
const WIDE = 0.2 // to the rim
const FOOT = 0.074
const FOOT_TALL = 0.042
const TURN = 1.16 // radians the side bends through, from flat under the bowl to steep at the rim
const ROUND = 96

const OUTSIDE = 0
const INSIDE = 1
const CLAY = 2

function thrown() {
	const rows = [] // radius, height, which clay or glaze, and how far up the side
	const row = (r, y, side, up = 0) => rows.push({ r, y, side, up })
	const bend = (k) => Math.sin(k * TURN) / Math.sin(TURN)
	const climb = (k) => (1 - Math.cos(k * TURN)) / (1 - Math.cos(TURN))
	row(0, 0.018, CLAY)
	row(FOOT - 0.016, 0.018, CLAY)
	row(FOOT - 0.012, 0.001, CLAY)
	row(FOOT - 0.001, 0.001, CLAY)
	row(FOOT, 0.006, CLAY)
	row(FOOT - 0.004, FOOT_TALL, CLAY)
	for (let i = 0; i <= 22; i++) {
		const k = i / 22
		row(
			FOOT - 0.004 + (WIDE - FOOT + 0.004) * bend(k),
			FOOT_TALL + (TALL - 0.004 - FOOT_TALL) * climb(k),
			OUTSIDE,
			k,
		)
	}
	row(WIDE - 0.0015, TALL - 0.0005, OUTSIDE, 1.02)
	row(WIDE - 0.0055, TALL, INSIDE, 1.02)
	for (let i = 22; i >= 0; i--) {
		const k = i / 22
		row((WIDE - 0.009) * bend(k), 0.05 + (TALL - 0.004 - 0.05) * climb(k), INSIDE, k)
	}
	const geometry = new THREE.LatheGeometry(
		rows.map(({ r, y }) => new THREE.Vector2(r, y - TALL / 2)),
		ROUND,
	)
	const { position } = geometry.attributes
	const side = new Float32Array(position.count)
	const up = new Float32Array(position.count)
	for (let i = 0; i < position.count; i++) {
		const at = rows[i % rows.length]
		side[i] = at.side
		up[i] = at.up
		// Off the wheel by hand: hardly out of true, and most at the rim.
		const a = Math.atan2(position.getX(i), position.getZ(i))
		const lean = at.up * at.up
		const out = 1 + 0.014 * lean * Math.sin(2 * a + 0.6)
		position.setXYZ(
			i,
			position.getX(i) * out,
			position.getY(i) + lean * (0.0035 * Math.sin(a + 1.1) + 0.0018 * Math.sin(3 * a)),
			position.getZ(i) * out,
		)
	}
	geometry.setAttribute('side', new THREE.BufferAttribute(side, 1))
	geometry.setAttribute('up', new THREE.BufferAttribute(up, 1))
	return geometry
}

const celadon = (light) =>
	new THREE.ShaderMaterial({
		uniforms: { uLightDir: light },
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetUnits: -1,
		vertexShader: /* glsl */ `
			attribute float side, up;
			varying vec3 p, n, eye;
			varying float vSide, vUp;
			void main() {
				p = position;
				vSide = side;
				vUp = up;
				n = normalMatrix * normal;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
				eye = -mvPosition.xyz;
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 uLightDir;
			varying vec3 p, n, eye;
			varying float vSide, vUp;

			vec2 scatter(vec2 c) {
				c.x = mod(c.x, 7.); // the net joins up where it meets itself
				return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453);
			}
			// How near the crack between two islands of glaze.
			float crack(vec2 q) {
				vec2 cell = floor(q), at = fract(q);
				vec2 first = vec2(0.);
				float best = 9.;
				for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
					vec2 g = vec2(x, y), d = g + scatter(cell + g) - at;
					if (dot(d, d) < best) { best = dot(d, d); first = d; }
				}
				float edge = 9.;
				for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
					vec2 g = vec2(x, y), d = g + scatter(cell + g) - at;
					if (dot(d - first, d - first) > .0001) edge = min(edge, dot((d + first) * .5, normalize(d - first)));
				}
				return edge;
			}
			float speck(vec3 at, float r) {
				float d = length(p - at);
				return 1. - smoothstep(r * .6, r, d);
			}
			// A tall window of two lights, soft at the sill.
			float window(vec3 R, vec3 L) {
				vec3 across = normalize(cross(vec3(0., 1., 0.), L)), above = cross(L, across);
				vec2 w = vec2(dot(R, across), dot(R, above));
				float pane = smoothstep(.04, .09, abs(w.x)) * (1. - smoothstep(.26, .34, abs(w.x)));
				return pane * smoothstep(-.6, -.2, w.y) * (1. - smoothstep(.42, .5, w.y)) * step(0., dot(R, L));
			}
			void main() {
				vec3 N = normalize(n), V = normalize(eye), L = normalize(uLightDir);
				float round = atan(p.x, p.z), sun = smoothstep(-.5, .9, dot(N, L));
				float inside = step(.5, vSide) * step(vSide, 1.5);
				float bare = smoothstep(1.4, 1.6, vSide);

				// Thick and blue-green low down, thin and milky up the side.
				float thin = smoothstep(.05, .95, vUp + .05 * sin(round * 3. + 1.) + .03 * sin(round * 8.));
				vec3 pool = mix(vec3(.27, .49, .48), vec3(.36, .62, .59), sun);
				vec3 milk = mix(vec3(.46, .66, .64), vec3(.62, .82, .76), sun);
				vec3 c = mix(pool, milk, thin);
				c = mix(c, c * vec3(.93, .98, .97), inside * (1. - thin));

				vec2 net = vec2(round / 6.2831853 * 7., vUp * 2.6 + vSide * 5.);
				float edge = crack(net), fine = max(fwidth(net.y), .004);
				float line = (1. - smoothstep(.012, .012 + fine * 1.5, edge)) * smoothstep(.12, .3, vUp);
				c = mix(c, vec3(.92, .98, .94), line * .15);

				// The clay shows through where the glaze runs off the rim.
				float lip = .972 + .012 * sin(round * 2. + .5) + .007 * sin(round * 7.);
				vec3 cream = mix(vec3(.84, .74, .62), vec3(.98, .91, .76), sun);
				c = mix(c, cream, smoothstep(lip - .03, lip + .008, vUp) * (1. - bare));

				float iron = max(speck(vec3(-.108, .012, -.096), .0085), speck(vec3(-.095, .002, -.093), .0045));
				iron = max(iron, max(speck(vec3(.05, -.02, -.112), .0038), speck(vec3(.075, .098, .178), .005)));
				iron = max(iron, speck(vec3(-.12, .035, .125), .0045));
				c = mix(c, vec3(.2, .17, .17), iron * .85);

				float shine = window(reflect(-V, N), L);
				float glance = pow(1. - max(dot(N, V), 0.), 3.);
				c = mix(c, vec3(.95, 1., .98), shine * .62 + glance * .18);

				vec3 clay = mix(vec3(.68, .43, .36), vec3(.93, .69, .57), sun);
				clay *= .97 + .05 * sin(round * 5. + p.y * 160.);
				c = mix(c, clay, bare);
				gl_FragColor = vec4(c, smoothstep(.0, .22, dot(N, V)));
			}`,
	})

// The middle of the bowl is the middle of the group. `owned` is what to dispose of.
export function teaBowl() {
	const geometry = thrown()
	const biscuit = makeStyleMaterial('cream', { flat: true })
	const glaze = celadon(makeStyleMaterial('cream').uniforms.uLightDir)
	const root = new THREE.Group()
	const coat = new THREE.Mesh(geometry, glaze)
	coat.layers.set(FORWARD_LAYER)
	root.add(new THREE.Mesh(geometry, biscuit), coat)
	return { root, owned: [geometry, biscuit, glaze] }
}
