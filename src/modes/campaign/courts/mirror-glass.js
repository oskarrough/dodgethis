import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { clayPalette } from './light.js'

const panesByRoot = new WeakMap()

export function mirrorGlassFor(root) {
	return panesByRoot.get(root) ?? []
}

// Take one impression of the stone and sky looking out from each recess. No walkers,
// no portals and no further camera passes while the player moves about the terrace.
export function addMirrorGlass(root, stone, sky, renderer, own) {
	const mirrors = [...stone.keys()].find((island) => island.mirrorArches)
	if (!mirrors) return
	const [, wash] = stone.get(mirrors)
	const { weather } = wash.material.uniforms
	const world = new THREE.Scene()
	const clay = new THREE.MeshLambertMaterial({ vertexColors: true })
	const sun = new THREE.DirectionalLight('#fff0d9', 3)
	sun.position.fromArray(clayPalette.light.dir)
	const dome = sky.clone(false)
	dome.layers.set(0)
	world.add(dome, sun, new THREE.AmbientLight('#c7bedf', 1.65))
	for (const [island, [ink]] of stone) {
		const mesh = new THREE.Mesh(ink.geometry, clay)
		mesh.position.copy(island.offset)
		world.add(mesh)
	}

	// Clip past the arch itself, even at the steepest angle of approach.
	const camera = new THREE.PerspectiveCamera(120, 1, 0.81, 200)
	const scale = camera.projectionMatrix.elements[0]
	const previous = renderer.getRenderTarget()
	const panes = []
	try {
		for (const arch of mirrors.mirrorArches) {
			const side = Math.sign(arch.x)
			const [, , radius, spring] = arch.openings[0]
			const centre = (spring + radius) / 2
			camera.position.set(arch.x - side * (arch.d / 2 - 0.012), centre, arch.z)
			camera.rotation.y = (-side * Math.PI) / 2
			dome.position.copy(camera.position)
			const print = own(new THREE.WebGLRenderTarget(768, 768))
			renderer.setRenderTarget(print)
			renderer.clear()
			renderer.render(world, camera)

			const material = own(quicksilver(print.texture, weather, radius, centre, scale))
			const pane = new THREE.Mesh(own(new THREE.PlaneGeometry(radius * 2, centre * 2)), material)
			pane.position.copy(camera.position)
			pane.rotation.y = -camera.rotation.y
			pane.layers.set(FORWARD_LAYER)
			root.add(pane)
			panes.push({
				side,
				z: arch.z,
				centre,
				setEcho(mode, y = centre, z = arch.z, hold = 0, wave = 0, wink = 0) {
					const u = material.uniforms
					u.echoMode.value = mode
					u.echoPos.value.set(-side * (z - arch.z), y - centre)
					u.echoHold.value = hold
					u.echoWave.value = wave
					u.wink.value = wink
				},
			})
		}
	} finally {
		renderer.setRenderTarget(previous)
		clay.dispose()
	}
	panesByRoot.set(root, panes)
	own({ dispose: () => panesByRoot.delete(root) })
}

function quicksilver(print, weather, radius, centre, scale) {
	return new THREE.ShaderMaterial({
		uniforms: {
			print: { value: print },
			weather,
			scale: { value: scale },
			radius: { value: radius },
			centre: { value: centre },
			echoPos: { value: new THREE.Vector2(0, 0) },
			echoHold: { value: 0 },
			echoWave: { value: 0 },
			echoMode: { value: 0 },
			wink: { value: 0 },
		},
		vertexShader: /* glsl */ `
			varying vec2 p;
			varying vec3 sight;
			void main() {
				p = position.xy;
				vec3 world = (modelMatrix * vec4(position, 1.)).xyz;
				sight = (world - cameraPosition) * mat3(modelMatrix);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
			}`,
		fragmentShader: /* glsl */ `
			uniform sampler2D print;
			uniform highp sampler3D weather;
			uniform float radius, centre, scale;
			uniform vec2 echoPos;
			uniform float echoHold, echoWave, echoMode, wink;
			varying vec2 p;
			varying vec3 sight;
			void main() {
				vec2 arch = vec2(p.x, max(0., p.y - centre + radius));
				float edge = min(centre + p.y, radius - length(arch));
				if (edge < 0.) discard;

				vec2 toEcho = p - echoPos;
				float echoDist = length(toEcho);
				vec2 echoDir = echoDist > 1e-4 ? toEcho / echoDist : vec2(0., 1.);
				float holdU = clamp(echoHold, 0., 1.);
				float waveU = clamp(echoWave, 0., 1.);
				float waveR = mix(.06, echoMode > 1.5 ? 1.55 : 1.15, waveU);
				float waveD = (echoDist - waveR) / .085;
				float waveBand = exp(-waveD * waveD) * (1. - waveU) * step(.001, waveU);
				float holding = step(.5, echoMode) * step(echoMode, 1.5);
				float bulge = holding * exp(-echoDist * 3.6) * (.018 + .042 * smoothstep(.2, 1., holdU));
				vec2 distort = echoDir * (waveBand * .065 - bulge);

				// Project the reflected ray onto the orchard and stair, roughly ten metres out.
				// Old silver runs a little in the glass, especially by the leaded rim.
				vec2 ray = sight.xy / max(.01, -sight.z);
				float ripple = texture(weather, vec3(p * vec2(.13,.25), .3)).r - .5;
				float tarnish = texture(weather, vec3(p * 1.2, .7)).r;
				// Three sheets of silvered glass, each tilted a little differently. The
				// lead stays put as the orchard slips from one sheet to the next.
				float low = p.y + centre - .895 - .30 * p.x + .042 * p.x * p.x + .019 * ripple;
				float high = p.x - .066 - .46 * (p.y + centre - .91) + .026 * ripple;
				float base = step(low, 0.);
				float right = (1. - base) * step(0., high);
				vec2 tilt = vec2(.03, -.003) + right * vec2(.052, .044) + base * vec2(.115, .024);
				vec2 slope = (ray + p / 10. + tilt + vec2(.027, .009) * ripple + distort) * scale;
				vec3 image = texture2D(print, .5 + vec2(-.5,.5) * slope).rgb;
				float silver = dot(image, vec3(.3,.55,.15));
				vec3 col = mix(vec3(.046,.048,.077), vec3(.55,.599,.591), silver) + image * .105;
				col = mix(col, vec3(.41,.44,.53), smoothstep(.63,1.,length(slope)));
				col += right * vec3(.052,-.015,.063);

				// Old silver blooms around the edges. A thin bright cut runs along
				// just one side of the lead, all the way to the foot of the arch.
				float grain = tarnish + .86 * texture(weather, vec3(p * 4., .1)).r - .93;
				float bloom = 1. - smoothstep(.0,.41,edge + .112 * grain);
				col = mix(col, vec3(.88,.64,.34), .34 * bloom * smoothstep(.16,.68,grain + .21));
				col *= 1. + (.095 + .32 * bloom) * grain;
				col *= .33 + .67 * smoothstep(.037,.095,edge);
				float joint = low > abs(high) ? high : low;
				float pixel = max(.0025, length(fwidth(p)) * .45);
				float line = min(abs(joint), abs(edge - .038));
				float catchLight = min(abs(joint - .006), abs(edge - .044));
				float lead = 1. - smoothstep(.009 - pixel,.009 + pixel,line);
				float gleam = 1. - smoothstep(.005 - pixel,.005 + pixel,catchLight);
				col *= 1. - .82 * lead * min(1., .009 / pixel);
				col += vec3(.94,.83,.68) * (1.04 + .45 * grain) * gleam * min(1., .005 / pixel);

				// Quicksilver ripple glint on catch, return or recall.
				col = mix(col, vec3(.89, .96, 1.), waveBand * (echoMode > 1.5 ? .72 : .48));

				// Two glints just behind the silver. They glance up from the glove,
				// follow the walker, then run back into the slant of the light.
				if (wink > 0.) {
					float melt = smoothstep(.76, 1., wink);
					float glint = smoothstep(0., .09, wink) * (1. - melt);
					vec2 q = p + .12 * clamp(ray, -.6, .6);
					q.y += .10 + ripple * .024 + .08 * melt;
					float rightEye = step(0., q.x);
					float squeeze = rightEye * (smoothstep(.46, .52, wink) - smoothstep(.62, .70, wink));
					float opening = smoothstep(.09, .23, wink) * (1. - squeeze) * (1. - melt);
					q.x -= mix(-.245, .245, rightEye);
					float bow = 1. - q.x * q.x / (.15 * .15);
					q.y -= .042 * squeeze * bow + .22 * q.x * (1. - glint);
					float lid = abs(q.y) - bow * (.014 + .077 * opening);

					vec2 gaze = mix(vec2(.037, -.045), -.08 * clamp(ray, -.65, .65), smoothstep(.23, .33, wink));
					float pupil = 1. - smoothstep(.042, .056, length(q - gaze));
					vec3 ink = vec3(.032,.042,.09);
					vec3 light = mix(col, vec3(.89,.96,1.), .82);
					col = mix(col, ink, glint * .76 * (1. - smoothstep(.003,.018,lid)));
					col = mix(col, mix(light, ink, pupil * opening), glint * (1. - smoothstep(-.006,.006,lid)));
				}

				// Trapped Ball visible inside the glass: sinks briefly, swells back toward the pane,
				// and flashes warm cream-gold with a contracting ring as it commits to return.
				if (holding > .5) {
					float swell = smoothstep(.16, .94, holdU);
					float commit = smoothstep(.72, .96, holdU);
					float orbR = mix(.105, .205, swell) + .018 * sin(holdU * 3.14159) * (1. - swell);
					float halo = exp(-echoDist * 3.4) * (.22 + .52 * swell);
					col = mix(col, vec3(.98, .91, .70), halo * (.42 + .35 * commit));

					float gatherR = mix(.72, orbR + .028, smoothstep(.08, .94, holdU));
					float gather = (1. - smoothstep(.008, .034, abs(echoDist - gatherR)))
						* smoothstep(.05, .22, holdU);
					col = mix(
						col,
						mix(vec3(.82, .95, .98), vec3(1., .95, .74), commit),
						gather * (.58 + .35 * commit)
					);

					float ink = 1. - smoothstep(orbR + .004, orbR + .028, echoDist);
					float core = 1. - smoothstep(orbR - .014, orbR + .004, echoDist);
					float sheen = 1. - smoothstep(0., orbR * .65, length(toEcho - vec2(-.035, .045)));
					vec3 orbCol = mix(vec3(.72, .81, .78), vec3(1., .89, .54), .35 + .65 * swell);
					orbCol = mix(orbCol, vec3(1., .99, .92), sheen * .45 + commit * .52);
					col = mix(col, vec3(.086, .137, .227), ink * (.45 + .45 * swell));
					col = mix(col, orbCol, core * (.72 + .28 * swell));

					float rimPulse = (1. - smoothstep(.005, .022, abs(edge - .038))) * (.25 + .75 * commit);
					col += vec3(.82, .88, .74) * rimPulse * .42;
				}
				gl_FragColor = vec4(col, 1.);
			}`,
	})
}
