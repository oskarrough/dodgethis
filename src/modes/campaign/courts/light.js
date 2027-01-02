import * as THREE from 'three'

export const clayColors = {
	porcelain: '#fffbed',
	celadon: '#b6d6c9',
	biscuit: '#efa565',
	oxide: '#c66948',
	umber: '#97504a',
	sand: '#ffd69a',
	slate: '#a5b6b5',
	indigo: '#555287',
	lagoon: '#459eaa',
	jade: '#367a75',
	sienna: '#bc4834',
}
const sun = new THREE.Vector3(-0.78, 1, 0.29)
export const clayPalette = {
	courtShade: '#654358',
	light: { dir: sun.toArray(), sun: '#ffead2', shade: '#271c37', bandMix: [0.23, 0.48] },
}

// Print one sun plate at construction. Project each triangle down the light onto
// the paving, keeping the height of the highest clay above each dot. No render loop.
// The approach courts need only a small, local print; Heltborg's garden
// and inkcaps still sample its original 80 m plate.
const towerPrint = { n: 1536, width: 80, x: -32, z: -40, sun }
function sunPlate(geometry, { n, width, x, z, sun, pin }) {
	const scale = n / width
	const heights = new Float32Array(n * n).fill(-40)
	const arr = geometry.attributes.position.array
	const sunX = sun.x
	const sunZ = sun.z
	const pinX = pin ? pin.box.x : 0
	const pinZ = pin ? pin.box.y : 0
	const pinR = pin ? pin.box.z + 1e-4 : 0
	const maxIdx = n - 1
	// A pin with a slow sun casts its own shadow (slow-sun.js), so it stays out of the print.
	for (let i = 0, len = arr.length; i < len; i += 9) {
		const px0 = arr[i],
			py0 = arr[i + 1],
			pz0 = arr[i + 2]
		const px1 = arr[i + 3],
			py1 = arr[i + 4],
			pz1 = arr[i + 5]
		const px2 = arr[i + 6],
			py2 = arr[i + 7],
			pz2 = arr[i + 8]
		if (
			pin &&
			Math.abs(px0 - pinX) < pinR &&
			Math.abs(pz0 - pinZ) < pinR &&
			Math.abs(px1 - pinX) < pinR &&
			Math.abs(pz1 - pinZ) < pinR &&
			Math.abs(px2 - pinX) < pinR &&
			Math.abs(pz2 - pinZ) < pinR
		)
			continue
		const ax = (px0 - py0 * sunX - x) * scale - 0.5
		const az = (pz0 - py0 * sunZ - z) * scale - 0.5
		const bx = (px1 - py1 * sunX - x) * scale - 0.5
		const bz = (pz1 - py1 * sunZ - z) * scale - 0.5
		const cx = (px2 - py2 * sunX - x) * scale - 0.5
		const cz = (pz2 - py2 * sunZ - z) * scale - 0.5
		const bax = bx - ax
		const baz = bz - az
		const cax = cx - ax
		const caz = cz - az
		const det = bax * caz - baz * cax
		if (det > -1e-6 && det < 1e-6) continue
		const minX = ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx
		const maxX = ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx
		const x0 = minX > 0 ? Math.ceil(minX) : 0
		const x1 = maxX < maxIdx ? Math.floor(maxX) : maxIdx
		if (x0 > x1) continue
		const minZ = az < bz ? (az < cz ? az : cz) : bz < cz ? bz : cz
		const maxZ = az > bz ? (az > cz ? az : cz) : bz > cz ? bz : cz
		const z0 = minZ > 0 ? Math.ceil(minZ) : 0
		const z1 = maxZ < maxIdx ? Math.floor(maxZ) : maxIdx
		if (z0 > z1) continue
		const invDet = 1 / det
		const duDx = caz * invDet
		const dvDx = -baz * invDet
		const dya = py1 - py0
		const dyb = py2 - py0
		const dx0 = x0 - ax
		for (let gz = z0; gz <= z1; gz++) {
			const dz = gz - az
			let u = (dx0 * caz - dz * cax) * invDet
			let v = (dz * bax - dx0 * baz) * invDet
			let k = gz * n + x0
			for (let gx = x0; gx <= x1; gx++, u += duDx, v += dvDx, k++) {
				if (u >= 0 && v >= 0 && u + v <= 1) {
					const h = py0 + dya * u + dyb * v
					if (h > heights[k]) heights[k] = h
				}
			}
		}
	}
	const plate = new THREE.DataTexture(heights, n, n, THREE.RedFormat, THREE.FloatType)
	plate.needsUpdate = true
	return plate
}

// One 32 KiB field through the clay: a patch can turn a corner or creep from a riser
// onto the next tread. Hardware filtering keeps the fine growth still in the distance.
// Shared across all clay materials so each island and Challenge avoids re-uploading a 3D texture.
let sharedWeather = null
function weatherField() {
	if (sharedWeather) return sharedWeather
	let seed = 319
	const data = new Uint8Array(32 ** 3)
	for (let i = 0; i < data.length; i++) {
		seed = Math.imul(seed, 1664525) + 1013904223
		data[i] = seed >>> 24
	}
	const field = new THREE.Data3DTexture(data, 32, 32, 32)
	field.format = THREE.RedFormat
	field.wrapS = field.wrapT = field.wrapR = THREE.RepeatWrapping
	field.magFilter = THREE.LinearFilter
	field.minFilter = THREE.LinearMipmapLinearFilter
	field.generateMipmaps = true
	field.needsUpdate = true
	sharedWeather = field
	return field
}

// Editable cover borrows the tower's clay grain, not its sun plate or garden.
// The style pass still supplies the court's light direction, depth and ink.
export function wallGlaze(uLightDir, kiln = false) {
	const field = weatherField()
	const material = new THREE.ShaderMaterial({
		vertexColors: kiln,
		uniforms: {
			uLightDir,
			weather: { value: field },
		},
		transparent: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
			uniform vec3 uLightDir;
			#ifdef USE_COLOR
			attribute float glazeTop;
			varying vec4 slip;
			#endif
			varying vec3 p;
			varying float light;
			void main() {
				p = position;
				#ifdef USE_COLOR
				slip = vec4(color, glazeTop);
				#endif
				light = smoothstep(-.54,.72,dot(normalMatrix * normal, uLightDir));
				gl_Position = projectionMatrix * (modelViewMatrix * vec4(position, 1.));
			}`,
		fragmentShader: /* glsl */ `
			uniform highp sampler3D weather;
			#ifdef USE_COLOR
			varying vec4 slip;
			#endif
			varying vec3 p;
			varying float light;
			void main() {
				vec3 q = p / 32.;
				float bed = texture(weather, q * vec3(2.7,1.3,2.7)).r;
				float fleck = texture(weather, q.zxy * 51.3 + .16 * bed).r;
				float pore = texture(weather, q * 134. + .18 * fleck).r;
				float iron = smoothstep(.77,.91,.83 * fleck + .17 * bed);
				#ifdef USE_COLOR
				vec3 clay = slip.rgb;
				float drop = slip.a - p.y;
				if (slip.a > 1.) {
					if (drop < .24 || p.y < .23) clay = vec3(.034,.191,.174);
					if (abs(drop - .24) < .035 || abs(p.y - .23) < .035) clay = vec3(1.,.96,.85);
				}
				vec3 col = clay * mix(vec3(.29,.25,.37), vec3(1.25,1.08,.96), light);
				col += vec3(.013,.012,.03);
				#else
				vec3 col = mix(vec3(.32,.23,.26), vec3(1.,.79,.56), light);
				#endif
				col *= .83 + .17 * smoothstep(0.,.46,p.y);
				col *= 1. + .10 * (bed-.5) + .21 * (pore-.5);
				col = mix(col, vec3(.22,.077,.025), .52 * iron);
				gl_FragColor = vec4(col, ${kiln ? 0.94 : 0.66});
			}`,
	})
	return material
}

export function glaze(geometry, print = towerPrint, surface) {
	const { x, z, width, n, sun, pin } = print
	const plate = sunPlate(geometry, print)
	// The far tap can fall a texel behind the wall, where the ray meets that same
	// wall higher up. Allow for that rise without shifting the cast shadow or the paving.
	const offset = 0.072
	const reach = Math.max(0, width / n - offset)
	const rise = (slope) => (slope ? Math.min(0.36, reach / Math.abs(slope)) : 0)
	const field = weatherField()
	const defines = print === towerPrint ? {} : { COURTYARD: 1 }
	if (pin) defines.PIN = 1
	// The paving sheet is flat. Where its height survived the sun print, the sun hit it.
	// Filtering this mask averages the light over a patch without softening the cast shadow.
	const paving = geometry.attributes.glazeTop.array.indexOf(-2)
	let sunlitPaving
	if (paving !== -1) {
		const y = geometry.attributes.position.getY(paving)
		const mask = new Uint8Array(n * n)
		for (let i = 0; i < mask.length; i++) if (plate.image.data[i] === y) mask[i] = 255
		sunlitPaving = new THREE.DataTexture(mask, n, n, THREE.RedFormat)
		sunlitPaving.generateMipmaps = true
		sunlitPaving.minFilter = THREE.LinearMipmapLinearFilter
		sunlitPaving.needsUpdate = true
		defines.PAVING_Y = y.toFixed(6)
	}
	const material = new THREE.ShaderMaterial({
		defines,
		uniforms: {
			...surface?.uniforms,
			plate: { value: plate },
			sunlitPaving: { value: sunlitPaving },
			frame: { value: new THREE.Vector4(x, z, width, n) },
			wallBias: { value: new THREE.Vector2(rise(sun.x), rise(sun.z)) },
			sun: { value: sun },
			...(pin && { pin: { value: pin.box }, pinSun: { value: pin.sun } }),
			weather: { value: field },
			rain: {
				value: new URLSearchParams(globalThis.location?.search).get('biome') === 'dry' ? 0 : 1,
			},
		},
		vertexColors: true,
		transparent: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
			attribute float glazeTop;
			varying float lipHeight;
			varying vec3 clay, p, wp, n;
			void main() {
				lipHeight = glazeTop;
				clay = color;
				p = position;
				wp = (modelMatrix * vec4(position, 1.0)).xyz;
				n = normal;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			${surface?.declarations ?? ''}uniform vec3 sun;
			uniform sampler2D plate, sunlitPaving;
			uniform vec4 frame;
			uniform vec2 wallBias;
			uniform highp sampler3D weather;
			uniform float rain;
			varying float lipHeight;
			varying vec3 clay, p, wp, n;
			vec2 exposure(vec3 point) {
				vec2 uv = (point.xz - sun.xz * point.y - frame.xy) / frame.z;
				#ifdef COURTYARD
				// The high crowns can project past the edge of a courtyard's small print.
				if (any(greaterThan(abs(uv - .5), vec2(.5)))) return vec2(1.,0.);
				#endif
				vec2 xy = uv * frame.w - 0.5;
				vec2 cell = (floor(xy) + 0.5) / frame.w;
				vec2 d = vec2(1./frame.w, 0.);
				vec4 heights = vec4(texture2D(plate, cell).r, texture2D(plate, cell+d.xy).r,
					texture2D(plate, cell+d.yx).r, texture2D(plate, cell+d.xx).r);
				float bias = max(.045, dot(abs(n.xz), wallBias));
				vec4 lit = step(heights, vec4(point.y + bias));
				// The same four taps distinguish an adjoining lip from a high cast shadow.
				vec4 seam = (1. - lit) * (1. - smoothstep(.10,.36,heights - point.y));
				vec2 f = fract(xy);
				vec4 w = vec4(1.-f.x,f.x,1.-f.x,f.x) * vec4(1.-f.y,1.-f.y,f.y,f.y);
				return vec2(dot(lit,w), dot(seam,w));
			}
			#ifdef PIN
			uniform vec4 pin;
			uniform vec3 pinSun;
			// How far inside the pin's shadow a point lies, in metres, softened as the print is.
			float pastPin(vec3 q, float soft) {
				vec2 d = q.xz - pin.xy;
				vec2 s = pinSun.xz + vec2(1e-5);
				float reach = length(s);
				float side = (pin.z * (abs(s.x) + abs(s.y)) - abs(d.x * s.y - d.y * s.x)) / reach;
				vec2 near = (-d - sign(s) * pin.z) / s;
				vec2 far = (-d + sign(s) * pin.z) / s;
				float tip = (pin.w - q.y - max(0., max(near.x, near.y))) * reach;
				float inside = min(side, min(tip, min(far.x, far.y) * reach));
				return 1. - smoothstep(-soft, soft, inside);
			}
			#endif
			float grit(vec3 q) {
				q = fract(floor(q) * vec3(0.1031,0.1030,0.0973));
				q += dot(q, q.yxz + 33.33);
				return fract((q.x + q.y) * q.z) - 0.5;
			}
			void main() {
				vec3 N = normalize(n);
				float distanceToEye = length(cameraPosition - wp);
				float light = max(0., dot(N, normalize(sun)));
				vec2 sunPlate = exposure(p + N * ${offset});
				float direct = sunPlate.x;
				#ifdef PIN
				if (all(lessThan(abs(p.xz - pin.xy), vec2(pin.z + .001)))) light = max(0., dot(N, normalize(pinSun)));
				// The walls' shade gives way over the dial, so every hour can be read. Gnomon's paving
				// ends 1.66 m out (altamesa.js); the pin stands in the same pool of light.
				direct = max(direct, 1. - smoothstep(1.64, 1.68, length(p.xz - pin.xy)));
				direct *= pastPin(p + N * .072, max(.02, .0012 * distanceToEye));
				#endif
				float sky = 0.37 + 0.31 * N.y + 0.29 * smoothstep(0., 15., p.y);
				float sunlight = pow(light,.55) * direct;
				bool glazed = lipHeight > 0.;

				// Long paths of runoff. Only the darkest seams carry the olive roots of the garden.
				vec3 q = p / 32.;
				float bed = texture(weather, q * vec3(.67,.46,.67)).r;
				float drip = texture(weather, q * vec3(5.4,.62,5.4) + .21).r;
				float tuft = texture(weather, q.yzx * 13.7).r;
				float fleck = texture(weather, q.zxy * 51.3).r;
				float growth = .57 * bed + .33 * drip + .10 * tuft;
				float tips = .62 * tuft + .38 * fleck;
				float closeUp = 1. - smoothstep(3.,11.,distanceToEye);
				float face = max(abs(N.x),max(abs(N.y),abs(N.z)));
				float rim = 1. - smoothstep(.78,.998,face);
				float up = max(0., N.y);
				float foot = (1. - up) * (1. - smoothstep(0.,1.45,p.y));
				float porcelain = smoothstep(.55,.88,clay.b);
				float tread = up * smoothstep(.35,.47,clay.g);
				float dry = direct * smoothstep(.04,.5,light);
				float soak = growth + .105 * foot + .04 * rim + .06 * sunPlate.y - .10 * dry - .12 * porcelain - .13 * tread;
				float damp = rain * smoothstep(.46,.69,soak);
				float moss = rain * smoothstep(.67,.81,soak);
				float width = .052 + .5 * length(fwidth(N));
				float pore = texture(weather, q * 134. + .18 * tuft).r;
				vec3 col;
				if (glazed) {
					// The dipping line follows each pot. Thin honey at the lip, deeper blue
					// where the glaze ran down and gathered just below it and under the arch.
					float drop = lipHeight - p.y;
					float lip = (1. - up) * (1. - smoothstep(.015,.095,drop));
					float bead = 1. - smoothstep(.015,.11,abs(drop - .09 - .17 * drip));
					float pool = .54 * bead + .32 * max(-N.y,0.) + .19 * drip;
					vec3 jade = mix(clay, vec3(.10,.33,.31), pool);
					float iron = closeUp * smoothstep(.80,.93,.74 * fleck + .26 * tuft);
					float amber = max(lip, .66 * rim) * smoothstep(.30,.73,.7 * drip + .3 * tuft);
					jade = mix(jade, vec3(.53,.235,.062), amber);
					jade = mix(jade, vec3(.083,.027,.01), iron);
					col = jade * mix(vec3(.48,.62,.68) * sky, vec3(1.12,1.,.93), sunlight);

					// A broad moving reflection broken by the thickness of the fired glaze.
					vec3 eye = normalize(cameraPosition - wp);
					vec3 coat = normalize(N + .08 * (vec3(bed,drip,tuft) - .5));
					vec3 bounce = reflect(-eye, coat);
					float glint = pow(max(0.,dot(bounce,normalize(sun))), 11.) * sunlight;
					float sheen = smoothstep(.05,.87,bounce.y) * (.05 + .13 * rim);
					col += vec3(1.,.95,.83) * (.62 * glint + sheen * sky) * (.55 + .85 * tips);
					col *= 1. - .25 * damp;
					moss *= lipHeight < 1. ? .08 : .56;
				} else {
					vec3 shadow = clay * vec3(.38,.29,.45) * sky + vec3(.01,.012,.034);
					vec3 honey = clay * vec3(1.34,1.14,.93) + vec3(.11,.055,.03);
					#ifdef PAVING_Y
					// Only shaded porcelain facing the nearby flags picks up their warmth.
					float height = p.y - PAVING_Y;
					float reach = smoothstep(0.,.24,height) * (1. - smoothstep(0.,2.25,height));
					float wall = porcelain * (1. - abs(N.y)) * (1. - dry) * reach;
					if (wall > 0.) {
						vec2 uv = (p.xz + 1.5 * N.xz - sun.xz * PAVING_Y - frame.xy) / frame.z;
						float paving = textureLod(sunlitPaving, uv, log2(2. * frame.w / frame.z)).r;
						shadow += vec3(.12,.047,.012) * paving * wall;
					}
					#endif
					col = mix(shadow, honey, sunlight);
					col *= 1. - damp * .35 * (1. - .72 * porcelain * (1. - foot) * (1. - rim));
					float lichen = smoothstep(.50,.70,tips) * damp;
					vec3 ochre = vec3(.58,.30,.075) * (.46 * sky + sunlight) + vec3(.01,.012,.02);
					col = mix(col, ochre, .23 * lichen + .38 * rim * drip);

					// Slip wears through at the 45-degree crest of a bevel, not at a silhouette.
					float slip = smoothstep(.52,.67,clay.g);
					float crest = (1. - smoothstep(0.,width,abs(face - .7071))) * .052 / width;
					float wear = crest * smoothstep(.20,.64,tips) * slip * closeUp;
					col *= 1. - wear * vec3(.12,.43,.58);
					col *= 1. - slip * sunPlate.y * vec3(.10,.17,.23);

					// Embedded grains in the pale clay. Filter the pores as they fall below a pixel.
					float mineral = smoothstep(.72,.88,.76 * fleck + .24 * tuft);
					float grog = mix(grit(p * 92.) * .05, (pore - .5) * .17 - .54 * mineral, slip);
					col *= 1. + grit(p * 4.) * .026 + grog * closeUp;
				}
				#ifdef COURTYARD
				// Paving gets shallow, staggered joints, without a mesh edge for the ink pass.
				if (lipHeight < -1.5) {
					vec2 uv = p.xz / vec2(2.35,1.56);
					uv.x += .5 * mod(floor(uv.y),2.);
					vec2 edge = abs(fract(uv + .5) - .5) * vec2(2.35,1.56);
					float footprint = max(.018, length(fwidth(p.xz)));
					float joint = (1. - smoothstep(.003,footprint,min(edge.x,edge.y))) * .018 / footprint;
					col *= 1. + .085 * grit(vec3(floor(uv),1.)) - .18 * joint;
				}
				#endif
				vec3 roots = mix(vec3(.046,.056,.021), vec3(.164,.19,.058), smoothstep(.28,.76,tips));
				col = mix(col, roots * (.27 + .38 * sky + .70 * sunlight), moss);
				${surface?.paint ?? ''}float haze = smoothstep(24.,72.,distanceToEye) * .43;
				col = mix(col, vec3(.83,.59,.52), haze);
				float coverage = glazed ? .95 : mix(.88,.76,direct * light);
				gl_FragColor = vec4(col, mix(coverage, .95, moss));
			}`,
	})
	material.addEventListener('dispose', () => {
		plate.dispose()
		sunlitPaving?.dispose()
	})
	return material
}
