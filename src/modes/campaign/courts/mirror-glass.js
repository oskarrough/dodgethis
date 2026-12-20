import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { clayPalette } from './light.js'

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

			const pane = new THREE.Mesh(
				own(new THREE.PlaneGeometry(radius * 2, centre * 2)),
				own(quicksilver(print.texture, weather, radius, centre, scale)),
			)
			pane.position.copy(camera.position)
			pane.rotation.y = -camera.rotation.y
			pane.layers.set(FORWARD_LAYER)
			root.add(pane)
		}
	} finally {
		renderer.setRenderTarget(previous)
		clay.dispose()
	}
}

function quicksilver(print, weather, radius, centre, scale) {
	return new THREE.ShaderMaterial({
		uniforms: {
			print: { value: print },
			weather,
			scale: { value: scale },
			radius: { value: radius },
			centre: { value: centre },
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
			varying vec2 p;
			varying vec3 sight;
			void main() {
				vec2 arch = vec2(p.x, max(0., p.y - centre + radius));
				float edge = min(centre + p.y, radius - length(arch));
				if (edge < 0.) discard;

				// Project the reflected ray onto the orchard and stair, roughly ten metres out.
				// Old silver runs a little in the glass, especially by the leaded rim.
				vec2 ray = sight.xy / max(.01, -sight.z);
				float ripple = texture(weather, vec3(p * vec2(.13,.25), .3)).r - .5;
				float tarnish = texture(weather, vec3(p * 1.2, .7)).r;
				vec2 slope = (ray + p / 10. + vec2(.027, .009) * ripple) * scale;
				vec3 image = texture2D(print, .5 + vec2(-.5,.5) * slope).rgb;
				float silver = dot(image, vec3(.3,.55,.15));
				vec3 col = mix(vec3(.032,.042,.09), vec3(.54,.75,.77), silver) + image * .14;
				col = mix(col, vec3(.44,.55,.66), smoothstep(.63,1.,length(slope)));

				// A pair of slanting catches of light follows the eye, not the reflected stones.
				float cut = p.x - .52 * p.y + ray.x * .55 + ripple * .025;
				float shine = .24 * (1. - smoothstep(.09,.12,abs(cut+.63)))
					+ .36 * (1. - smoothstep(.011,.022,abs(cut+.43)))
					+ .11 * (1. - smoothstep(.16,.24,abs(cut-.94)));
				col = mix(col, vec3(.86,.95,1.), shine);
				col *= .43 + .57 * smoothstep(.02,.16,edge + tarnish * .036);
				col += vec3(.47,.67,.65) * (1. - smoothstep(.005,.012,abs(edge-.038))) * (.35+tarnish);
				gl_FragColor = vec4(col, 1.);
			}`,
	})
}
