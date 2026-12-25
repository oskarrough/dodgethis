import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { PALETTE } from '../../../core/style.js'
import { dark, lamp } from './night.js'
import { clayPalette } from './light.js'
import {
	bench,
	chair,
	drying,
	farBench,
	kiln,
	logs,
	nook,
	room,
	sill,
	table,
	toRoom,
} from './workshop.js'

// Daylight for one room. The clay's sun print would leave it in the shade of its own roof, so the
// workshop has its own coat: flat paint, lit by the big window, with the sun coming in through the
// leaves. After dark the two lamps take over.

export const KIND = {
	plain: 0,
	plaster: 1,
	concrete: 2,
	tile: 3,
	brick: 4,
	wood: 5,
	firebrick: 6,
	worn: 7, // chipped paint
	outdoors: 8, // this and the next two stand in the garden
	grass: 9,
	leaves: 10,
	ember: 11,
	eye: 12,
	spyhole: 13,
	coal: 14,
	bulb: 15,
	shade: 16,
	lacquer: 17,
}

// The shades hang from a looped cable. The first is over the wheel.
export const lamps = [
	[1.5, 2.1, -5.3],
	[-1.25, 2.3, -3.35],
]

// What stops the sun and darkens the floor: centre and half extents.
const box = (x0, x1, y0, y1, z0, z1) => [
	new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
	new THREE.Vector3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2),
]
const shades = [
	box(kiln.x0, kiln.x1, 0, kiln.top, kiln.front + 0.1, room.south),
	box(logs.x0, logs.x1, 0, logs.top, logs.front + 0.1, room.south),
	box(bench.x0 + 0.05, bench.x1, 0, bench.top - 0.04, room.north, bench.front - 0.05),
	box(table.x0, table.x1, 0, table.top - 0.04, table.z0 + 0.05, table.z1 - 0.05),
	box(farBench.x0, farBench.x1, 0, farBench.top - 0.04, farBench.z0, farBench.z1 - 0.05),
	box(drying.x0 + 0.05, room.x1, 0, 2.3, drying.z0, drying.z1),
	box(nook.x0, nook.x1, 0, nook.top - 0.04, nook.z0 + 0.05, nook.z1),
	box(chair.x - 0.18, chair.x + 0.18, 0.12, 0.38, chair.z - 0.18, chair.z + 0.18), // moves with it
]

const sunOut = (() => {
	const [x, y, z] = clayPalette.light.dir
	const from = toRoom({ x: sill.x + x, y: sill.y + y, z: sill.z + z })
	return new THREE.Vector3(from.x, from.y, from.z).normalize()
})()

const vec = (v) => `vec3(${v.map((n) => n.toFixed(4)).join(',')})`
const { window: big } = room

export function roomLight(time) {
	const shared = {
		time,
		dark,
		lamp,
		embers: { value: 0 },
		sunOut: { value: sunOut },
		boxAt: { value: shades.map(([at]) => at) },
		boxHalf: { value: shades.map(([, half]) => half) },
	}
	const cream = new THREE.Color(PALETTE.cream)
	const lamplight = new THREE.Color('#faf9ee')
	const coat = () =>
		new THREE.ShaderMaterial({
			uniforms: { ...shared, place: { value: new THREE.Matrix4() } },
			vertexColors: true,
			transparent: true,
			depthWrite: false,
			// Tint the inked white underneath, so every pen line stays.
			blending: THREE.CustomBlending,
			blendSrc: THREE.DstColorFactor,
			blendDst: THREE.ZeroFactor,
			vertexShader: /* glsl */ `
				attribute float kind;
				uniform mat4 place;
				varying vec3 tint, p, n, wp;
				varying float vKind;
				varying vec2 brush;
				void main() {
					tint = color;
					vKind = kind;
					brush = vec2(position.x, position.y + position.z);
					p = (place * vec4(position, 1.)).xyz;
					n = mat3(place) * normal;
					wp = (modelMatrix * vec4(position, 1.)).xyz;
					gl_Position = projectionMatrix * (modelViewMatrix * vec4(position, 1.));
				}`,
			fragmentShader: /* glsl */ `
				#define BOXES ${shades.length}
				uniform float time, dark, lamp, embers;
				uniform vec3 sunOut, boxAt[BOXES], boxHalf[BOXES];
				varying vec3 tint, p, n, wp;
				varying float vKind;
				varying vec2 brush;
				float hash(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
				float soft(vec2 q) {
					vec2 i = floor(q), f = fract(q);
					f = f * f * (3. - 2. * f);
					return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
				}
				// The night's grade (night.js, stylepass.js) reprints all but the brightest lamps in moonlight.
				// Lift what the lamps reach over that mark, so the paint keeps its colour. Ink and iron stay dark.
				// It cannot print dimmer than that mark, so away from a lamp the colour deepens instead.
				vec3 lamplit(vec3 c, float pool) {
					float m = max(c.r, max(c.g, c.b));
					vec3 hue = pow(c / max(m, .001), vec3(.8 + .45 * (1. - pool)));
					return mix(c, hue * (.42 + .16 * smoothstep(.03, .3, m) + .4 * pool * smoothstep(.05, .6, m)), smoothstep(.02, .07, m)) * lamp;
				}
				bool is(float k) { return abs(vKind - k) < .5; }
				// Through the leaves outside: ragged patches, stirring a little.
				float gaps(vec2 q) {
					q += .035 * vec2(sin(time * .9 + q.y * 3.), cos(time * .7 + q.x * 4.));
					float leaf = .62 * soft(q * 3.1 + 7.) + .38 * soft(q * 9.3 + q.yx * 2.);
					return smoothstep(.5, .54, leaf);
				}
				// Morning sun through the big window: low enough to cross the floor.
				float sunIn(vec3 at) {
					const vec3 s = vec3(.27, .47, -1.);
					float t = (at.z - ${room.north.toFixed(2)}) / -s.z;
					if (t < 0.) return 0.;
					vec2 q = at.xy + s.xy * t;
					vec2 lo = smoothstep(vec2(0.), vec2(.03), q - vec2(${big.x0.toFixed(2)}, ${big.low.toFixed(2)}));
					vec2 hi = smoothstep(vec2(0.), vec2(.03), vec2(${big.x1.toFixed(2)}, ${big.top.toFixed(2)}) - q);
					float open = lo.x * lo.y * hi.x * hi.y;
					if (open <= 0.) return 0.;
					for (int i = 0; i < BOXES; i++) {
						vec3 a = (boxAt[i] - boxHalf[i] - at) / s, b = (boxAt[i] + boxHalf[i] - at) / s;
						vec3 near = min(a, b), far = max(a, b);
						float enter = max(near.x, max(near.y, near.z)), leave = min(far.x, min(far.y, far.z));
						if (leave > max(enter, .03)) return 0.;
					}
					return open * gaps(q);
				}
				float contact(vec3 at) {
					float shade = 1.;
					for (int i = 0; i < BOXES; i++)
						shade = min(shade, smoothstep(-.05, .3, length(max(abs(at - boxAt[i]) - boxHalf[i], 0.))));
					return shade;
				}
				vec2 face(vec3 N) {
					vec3 a = abs(N);
					return a.y > max(a.x, a.z) ? p.xz : a.x > a.z ? p.zy : p.xy;
				}
				// Laid one by one: no two bricks quite level, or quite the same red.
				vec3 bricks(vec2 q, vec2 size, vec3 clay, float spread) {
					q.y += .008 * sin(q.x * 5. + 2.);
					float course = floor(q.y / size.y);
					q.x += size.x * (.5 * mod(course, 2.) + .12 * hash(vec2(course, 4.)));
					vec2 id = vec2(floor(q.x / size.x), course);
					vec2 at = fract(q / size) * size;
					vec2 joint = .006 + .006 * vec2(hash(id + 3.), hash(id + 8.));
					vec2 gap = min(at, size - at) - joint;
					float fine = max(.004, length(fwidth(q)));
					float laid = smoothstep(-fine * .5, fine, min(gap.x, gap.y));
					float far = smoothstep(.02, .06, fine);
					float pick = hash(id + 17.);
					vec3 c = clay * (1. + spread * (pick - .55));
					c = mix(c, clay * vec3(.62, .52, .62), step(.88, hash(id + 31.)) * min(1., spread * 2.));
					c *= .94 + .12 * soft(q * 34.);
					return mix(mix(clay * .55, c, laid), clay * .92, far);
				}
				void main() {
					vec3 N = normalize(n);
					if (!gl_FrontFacing) N = -N;
					vec3 clay = tint, col;
					vec2 q = face(N);
					bool out_ = vKind > 7.5 && vKind < 10.5;
					float grain = soft(q * 60.);
					if (is(1.)) {
						clay *= .975 + .05 * soft(q * 1.7) + .025 * (grain - .5);
						float chip = smoothstep(.80, .82, soft(q * 5.3) * .75 + soft(q * 19.) * .25);
						clay = mix(clay, clay * vec3(.86, .82, .8), chip);
					} else if (is(2.)) {
						float worn = soft(q * 1.3) * .6 + soft(q * 5.1) * .28 + soft(q * 17.) * .12;
						clay = mix(clay, clay * vec3(1.32, 1.2, 1.08), .75 * smoothstep(.61, .64, worn));
						clay = mix(clay, clay * .86, smoothstep(.40, .37, worn));
						clay *= .97 + .06 * grain;
					} else if (is(3.)) {
						vec2 edge = abs(fract((q + vec2(.2, .1)) / vec2(1.7, 1.2)) - .5) * vec2(1.7, 1.2);
						float line = min(.85 - edge.x, .6 - edge.y), fine = max(.006, length(fwidth(q)));
						clay *= mix(.74, 1., smoothstep(0., fine, line));
						clay *= 1. - .13 * step(.72, hash(floor(q * 46.))) * (1. - smoothstep(.004, .02, fine));
					} else if (is(4.)) {
						clay = bricks(q, vec2(.21, .078), clay, .42);
						if (N.z < -.5) {
							// Smoke has been getting out over the arch for years.
							float soot = smoothstep(.62, .1, length((p.xy - vec2(1.87, 2.5)) * vec2(.85, 1.9)) + .3 * soft(q * 7.));
							soot = max(soot, smoothstep(.5, .15, length((p.xy - vec2(1.87, .7)) * vec2(.8, 3.4)) + .25 * soft(q * 9.)));
							clay = mix(clay, vec3(.035, .022, .035), .82 * soot);
						}
					} else if (is(6.)) clay = bricks(q, vec2(.27, .105), clay, .16);
					else if (is(5.)) {
						vec3 a = abs(N);
						float along = soft(q * vec2(3., 44.)) * .5 + soft(q * vec2(44., 3.)) * .5;
						clay *= .93 + .13 * along;
					} else if (is(7.)) {
						float chip = soft(q * 21.) * .65 + soft(q * 57.) * .35;
						clay = mix(clay, vec3(.72, .55, .48), smoothstep(.71, .73, chip));
					} else if (is(17.)) {
						// The strokes turn with the chair, with a little light caught in the lacquer.
						float stroke = soft(brush * vec2(7., 42.));
						float sheen = 1. - smoothstep(.01, .09, abs(brush.x + .12 - .12 * brush.y));
						clay *= .94 + .12 * stroke;
						clay += vec3(.08, .022, .015) * sheen * (.5 + stroke);
					}

					if (out_) {
						vec3 L = normalize(sunOut);
						float lit = dot(N, L);
						// The house shades the first of its garden.
						float t = (p.z - ${(room.north - room.wall).toFixed(2)}) / -L.z;
						bool shaded = p.y + L.y * t < ${(room.ceiling + 0.3).toFixed(2)} && abs(p.x + L.x * t) < 3.95;
						float sun = shaded ? 0. : 1.;
						if (is(10.)) {
							float clump = soft(p.xy * 5.5 + p.z * 3.) * .6 + soft(p.zy * 13. + p.x * 5.) * .4;
							lit += 1.5 * (clump - .5);
							clay *= .8 + .35 * step(.55, clump);
						} else if (is(9.)) {
							float tuft = soft(p.xz * vec2(9., 4.)) * .6 + soft(p.xz * 27.) * .4;
							clay *= .88 + .2 * step(.52, tuft);
							clay = mix(clay, vec3(.95, .93, .8), step(.988, hash(floor(p.xz * 19.))));
							sun *= .55 + .45 * step(.44, soft(p.xz * 1.6 + 3.) * .7 + soft(p.xz * 6.) * .3);
						}
						float tone = sun * smoothstep(.0, .14, lit);
						col = clay * mix(vec3(.52, .56, .68), vec3(1.2, 1.12, .84), tone);
						// The leaves and the meadow go dark with the woods behind them.
						vec3 late = col * vec3(.3, .34, .5);
						col = mix(col, late, dark);
					} else {
						vec3 to = vec3(1.4, 1.5, ${room.north.toFixed(2)}) - p;
						float facing = dot(N, normalize(to));
						float open = .55 * smoothstep(-.3, .0, facing) + .45 * smoothstep(.3, .55, facing);
						vec3 shade = mix(vec3(.60, .52, .64), vec3(1.03, .98, .94), open);
						if (is(1.) || is(2.) || is(3.)) shade *= mix(vec3(.66, .62, .74), vec3(1.), contact(p));
						vec3 day = clay * shade;
						float sun = N.y > -.2 && dot(N, vec3(.27, .47, -1.)) > .05 ? sunIn(p + N * .012) : 0.;
						day = mix(day, clay * vec3(1.55, 1.36, 1.02) + vec3(.07, .045, .01), .85 * sun);
						// After dark: a pool of cream light under each shade, and the rest of the room by its bounce.
						float pool = .05;
						vec3 bulbs[2];
						bulbs[0] = ${vec(lamps[0])};
						bulbs[1] = ${vec(lamps[1])};
						for (int i = 0; i < 2; i++) {
							vec3 d = bulbs[i] - vec3(0., .04, 0.) - p;
							float r = length(d);
							float cone = smoothstep(-.25, .5, d.y / r);
							pool += (.12 + .88 * cone * smoothstep(-.1, .5, dot(N, d / r))) / (1. + .32 * r * r);
						}
						pool = floor(min(pool, 1.) * 9. + .5 * grain + .3) / 9.;
						vec3 fire = vec3(1.87, .34, -2.) - p;
						const vec3 light = ${vec(lamplight.toArray())};
						vec3 night = lamplit((is(16.) ? vec3(1.) : clay) * light * (.10 + 1.05 * pool), pool);
						if (is(15.)) night = light * lamp;
						col = mix(day, night, dark);
						if (is(12.)) col = mix(day, vec3(1.25, 1.05, .7) * lamp, dark);
						// Embers glow in patches that breathe; a spyhole is fire from edge to edge.
						float live = smoothstep(.36, .5, soft(p.xz * 15. + 3.) * .7 + soft(p.xz * 41.) * .3 + .06 * sin(time * 5. + p.x * 9.));
						if (is(11.)) col = mix(col, mix(vec3(.8, .13, .04), vec3(1.5, .62, .12), live) * lamp, embers);
						if (is(14.)) col = mix(clay, vec3(1.5, .7, .2) * lamp, dark);
						if (is(13.)) col = mix(col, vec3(1.5, .66, .14) * lamp, embers);
						col += clay * vec3(1.6, .42, .08) * embers * lamp * smoothstep(-.1, .5, dot(N, normalize(fire))) / (1. + 3. * dot(fire, fire));
					}
					float haze = smoothstep(24., 72., length(cameraPosition - wp)) * .43;
					col = mix(col, vec3(.83, .59, .52), haze);
					gl_FragColor = vec4(col / ${vec(cream.toArray())}, 1.);
				}`,
		})
	const page = makeStyleMaterial('cream', { flat: true })
	const still = coat()
	const owned = [page, still]
	return {
		shared,
		// The chair's shadow is the last of the shades.
		moveChair: (x, z) => Object.assign(shades.at(-1)[0], { x, z }),
		// One mesh for the pen, one for the paint. A moving piece brings its own matrix.
		add(group, geometry, moving = false) {
			const paint = moving ? coat() : still
			if (moving) owned.push(paint)
			const ink = new THREE.Mesh(geometry, page)
			const wash = new THREE.Mesh(geometry, paint)
			wash.layers.set(FORWARD_LAYER)
			wash.renderOrder = -5
			const piece = new THREE.Group()
			piece.add(ink, wash)
			group.add(piece)
			owned.push(geometry)
			return Object.assign(piece, {
				settle() {
					piece.updateMatrix()
					paint.uniforms.place.value.copy(piece.matrix)
				},
			})
		},
		dispose: () => owned.forEach((thing) => thing.dispose()),
	}
}
