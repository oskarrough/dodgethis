import * as THREE from 'three'
import { FORWARD_LAYER, glows } from '../../../core/stylepass.js'

// Somebody is home. One of the three small windows high on the Aqueduct's ivory water tower
// keeps a lamp burning, straight ahead of a new traveller in Potter's Yard. No way into the
// room behind it has been cut yet. Local to the Aqueduct, on the tower's own opening.
const light = {
	x: -2.25,
	sill: 9.9,
	half: 0.29,
	spring: 11.8,
	rise: 0.32,
	// The tower is cut through; its faces stand here.
	front: -8.125,
	back: -10.675,
}

// Now and then something passes between the lamp and the window. One pass in every `every`
// seconds, at a moment nobody can count on, and gone in `lasts`.
const passing = { every: 37, lasts: 1.8 }

function arch(grow = 0) {
	const half = light.half + grow
	const shape = new THREE.Shape()
	shape.moveTo(light.x - half, light.sill - grow)
	shape.lineTo(light.x + half, light.sill - grow)
	shape.lineTo(light.x + half, light.spring)
	shape.absellipse(light.x, light.spring, half, light.rise + grow, 0, Math.PI, false)
	shape.closePath()
	return new THREE.ShapeGeometry(shape, 12)
}

// Lamp low in the room, so the pane is warmest at the sill. The same shadow dims the pane
// and its bloom.
function lamplight(time, high, low) {
	const material = new THREE.MeshBasicMaterial()
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, {
			time,
			high: { value: new THREE.Color(high) },
			low: { value: new THREE.Color(low) },
		})
		shader.vertexShader = `varying vec2 vPane;\n${shader.vertexShader}`.replace(
			'#include <begin_vertex>',
			`#include <begin_vertex>
			vPane = position.xy - vec2(${light.x.toFixed(3)}, ${light.sill.toFixed(3)});`,
		)
		shader.fragmentShader =
			`uniform float time; uniform vec3 high; uniform vec3 low; varying vec2 vPane;\n${shader.fragmentShader}`.replace(
				'#include <color_fragment>',
				`diffuseColor.rgb = mix(low, high, smoothstep(0.1, 2.1, vPane.y));
				float turn = floor(time / ${passing.every.toFixed(1)});
				float when = fract(sin(turn * 91.7 + 4.2) * 437.5) * ${(passing.every - passing.lasts).toFixed(1)};
				float walk = (time - turn * ${passing.every.toFixed(1)} - when) / ${passing.lasts.toFixed(1)};
				if (walk > 0.0 && walk < 1.0) {
					float way = mod(turn, 2.0) < 1.0 ? walk : 1.0 - walk;
					float at = mix(-0.7, 0.7, way);
					float body = (1.0 - smoothstep(0.14, 0.32, abs(vPane.x - at)))
						* (1.0 - smoothstep(1.2, 1.7, vPane.y));
					diffuseColor.rgb *= mix(vec3(1.0), vec3(0.3, 0.16, 0.22), body);
				}`,
			)
	}
	material.customProgramCacheKey = () => 'lit-window'
	return material
}

function warmth() {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		vertexShader: `varying vec2 vAt;
			void main() {
				vAt = uv * 2.0 - 1.0;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}`,
		// Clear of the opening itself, so the pane and its bars stay crisp.
		fragmentShader: `varying vec2 vAt;
			void main() {
				float fade = max(0.0, 1.0 - length(vAt));
				float open = smoothstep(0.0, 0.08, max(abs(vAt.x) - 0.3, abs(vAt.y) - 0.6));
				gl_FragColor = vec4(1.0, 0.55, 0.16, fade * open * 0.75);
				#include <colorspace_fragment>
			}`,
	})
}

export function addLitWindow(group, time) {
	const root = new THREE.Group()
	root.name = 'lit-window'
	group.add(root)
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	function add(geometry, material, z) {
		const mesh = new THREE.Mesh(own(geometry), material)
		mesh.layers.set(FORWARD_LAYER)
		mesh.position.z = z
		root.add(mesh)
		return mesh
	}

	// The pane sits back in its reveal, so the stone still frames it from close by.
	const inset = light.front - 0.4
	const pane = add(arch(0.04), own(lamplight(time, '#ffa126', '#ffd45e')), inset)
	glows(pane, '#e8892a', {
		material: own(lamplight(time, '#e27a18', '#ffb23c')),
	})

	const wood = own(new THREE.MeshBasicMaterial({ color: '#4a3550' }))
	const bar = (w, h, x, y) =>
		add(new THREE.BoxGeometry(w, h, 0.05).translate(x, y, 0), wood, inset + 0.04)
	bar(
		0.045,
		light.spring + light.rise - light.sill,
		light.x,
		(light.sill + light.spring + light.rise) / 2,
	)
	bar(2 * light.half, 0.045, light.x, light.sill + 0.85)
	bar(2 * light.half, 0.045, light.x, light.spring)
	bar(2 * light.half + 0.06, 0.09, light.x, light.sill + 0.04)

	// The lamp warms the stone about the window, which is what carries across the Yard.
	const spill = add(new THREE.PlaneGeometry(1.9, 3.8), own(warmth()), light.front + 0.02)
	spill.position.x = light.x
	spill.position.y = (light.sill + light.spring + light.rise) / 2

	// From behind, a closed shutter: the room is not to be peeped through.
	const shutter = own(new THREE.MeshBasicMaterial({ color: '#8b7590', side: THREE.BackSide }))
	add(arch(0.03), shutter, light.back + 0.12)

	return {
		root,
		dispose() {
			pane.clear()
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
