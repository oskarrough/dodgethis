import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'

// Draw on the clay itself, after its glaze. Ignore the coordinate perpendicular
// to the face and fade lines before they crowd together at grazing angles.
export function addMetreGrid(root, geometry) {
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
			varying vec3 p, n;
			void main() {
				p = position;
				n = normal;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			varying vec3 p, n;
			void main() {
				vec3 pixel = max(fwidth(p), vec3(.0001));
				vec3 dist = abs(fract(p + .5) - .5) / pixel;
				vec3 weight = (1. - smoothstep(.08, .27, pixel)) * (1. - smoothstep(.62, .9, abs(normalize(n))));
				vec3 lines = (1. - smoothstep(.02, 1.2, dist)) * weight;
				float line = max(lines.x, max(lines.y, lines.z));
				vec3 edges = (1. - smoothstep(.6, 1.85, dist)) * weight;
				float edge = max(edges.x, max(edges.y, edges.z));
				gl_FragColor = vec4(mix(vec3(.015,.07,.14), vec3(.74,.97,1.), line), .17*edge + .34*line);
			}`,
	})
	const grid = new THREE.Mesh(geometry, material)
	grid.layers.set(FORWARD_LAYER)
	grid.renderOrder = -4
	root.add(grid)
	return () => {
		grid.removeFromParent()
		material.dispose()
	}
}

// One small quad per shot. Both marks stay fixed in the world, but their line
// weights stay legible from either side of the causeway.
export function createShotMarks(root, own) {
	const quad = own(new THREE.PlaneGeometry())
	const shots = Array.from({ length: 4 }, () => {
		const material = own(
			new THREE.ShaderMaterial({
				transparent: true,
				depthWrite: false,
				uniforms: {
					aim: { value: new THREE.Vector3() },
					hit: { value: new THREE.Vector3() },
					outward: { value: new THREE.Vector3() },
					fade: { value: 1 },
				},
				vertexShader: /* glsl */ `
				uniform vec3 aim, hit, outward;
				varying vec2 p, toHit;
				void main() {
					vec3 a = (viewMatrix * vec4(aim, 1.)).xyz;
					vec3 b = (viewMatrix * vec4(hit, 1.)).xyz;
					if (max(a.z, b.z) > -.1) { gl_Position = vec4(2.,2.,2.,1.); return; }
					vec2 start = a.xy / -a.z;
					toHit = b.xy / -b.z - start;
					p = mix(min(toHit, vec2(0.))-.026, max(toHit, vec2(0.))+.026, uv);
					// Even the lower lip of a ring grazing the floor must clear the clay.
					float distanceAlongNormal = abs(dot(cameraPosition-hit, outward));
					float z = -max(a.z, b.z);
					float depth = max(.11, z*.96 / (1. + .026*z/max(.05,distanceAlongNormal)) - .15);
					gl_Position = projectionMatrix * vec4((start+p)*depth, -depth, 1.);
				}`,
				fragmentShader: /* glsl */ `
				uniform float fade;
				varying vec2 p, toHit;
				void main() {
					float pixel = max(fwidth(p.y), .0005);
					float ring = abs(length(p)-.018)-.0018;
					float dotHit = length(p-toHit)-.009;
					float t = clamp(dot(p,toHit) / max(.000001, dot(toHit,toHit)), 0., 1.);
					float line = length(p-t*toHit)-.00095;
					float shape = min(dotHit, ring);
					if (length(p) > .018 && length(toHit) > .027) shape = min(shape, line);
					float fill = 1.-smoothstep(-.5*pixel, .5*pixel, shape);
					float alpha = 1.-smoothstep(.5*pixel, 1.5*pixel, shape);
					vec3 color = dotHit < ring && dotHit < pixel ? vec3(1.,.61,.062) : vec3(1.,.95,.8);
					gl_FragColor = vec4(mix(vec3(.015,.045,.09), color, fill), alpha*fade);
				}`,
			}),
		)
		const mesh = new THREE.Mesh(quad, material)
		mesh.layers.set(FORWARD_LAYER)
		mesh.visible = mesh.frustumCulled = false
		root.add(mesh)
		return mesh
	})
	return {
		mark(fact) {
			const latest = shots.shift()
			latest.material.uniforms.aim.value.copy(fact.aim)
			latest.material.uniforms.hit.value.copy(fact)
			latest.material.uniforms.outward.value.copy(fact.normal)
			latest.visible = true
			shots.push(latest)
			shots.forEach((shot, i) => {
				shot.renderOrder = 20 + i
				shot.material.uniforms.fade.value = [0.27, 0.4, 0.62, 1][i]
			})
		},
		reset() {
			for (const shot of shots) shot.visible = false
		},
	}
}
