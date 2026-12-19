import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { heronHeadRadius } from './heron.js'
import { precisionZones } from './jars-sim.js'
import T from './jars-tune.js'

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

// A thin wash over the precision surfaces, depth tested against the court.
// Share the two shapes and their paint across every figure and retry.
function precisionPaint(own) {
	const sphere = own(new THREE.SphereGeometry(1, 32, 20))
	const cylinder = own(new THREE.CylinderGeometry(1, 1, 1, 48))
	// Only the side and top are precision hits, not the underside of the lip.
	cylinder.setDrawRange(0, cylinder.groups[2].start)
	function paint(rim) {
		return own(
			new THREE.ShaderMaterial({
				transparent: true,
				depthWrite: false,
				defines: { RIM: rim },
				vertexShader: /* glsl */ `
				varying vec3 local, n, eye;
				void main() {
					local = position;
					n = normalMatrix * normal;
					eye = -(modelViewMatrix * vec4(position, 1.)).xyz;
					// Clear the painted mouth without growing its silhouette.
					gl_Position = projectionMatrix * vec4(-eye * (1. - .013 / max(.1, eye.z)), 1.);
				}`,
				fragmentShader: /* glsl */ `
				varying vec3 local, n, eye;
				void main() {
					float face = abs(dot(normalize(n), normalize(eye)));
					float edge = 1. - smoothstep(.18, .53, face);
					#ifdef RIM
						float seam = max(.5 - abs(local.y), 1. - length(local.xz));
						edge = max(edge, 1. - smoothstep(.4, 1.6, seam / max(fwidth(seam), .0001)));
					#endif
					gl_FragColor = mix(vec4(.005,.88,.48,.53), vec4(.32,1.3,.91,.98), edge);
				}`,
			}),
		)
	}
	const wash = paint(false),
		rim = paint(true)
	return (parent, id) => {
		function add(shape, material) {
			const mesh = new THREE.Mesh(shape, material)
			mesh.layers.set(FORWARD_LAYER)
			mesh.renderOrder = 6
			parent.add(mesh)
			return mesh
		}
		if (id === 'heron') {
			const head = add(sphere, wash)
			head.scale.setScalar(heronHeadRadius)
			return (pose) => head.position.copy(pose.head)
		}
		if (id === 'puffer') {
			const lip = add(sphere, wash),
				body = add(sphere, wash)
			lip.scale.setScalar(precisionZones.lipRadius)
			return (pose) => {
				lip.position.set(0, pose.lipY, pose.lipZ)
				body.visible = pose.puff >= precisionZones.puff
				body.position.y = pose.center
				body.scale.setScalar(pose.radius)
			}
		}
		const profile = T.profiles[id]
		const radius = profile.at(-2)[0]
		const { rimLow, rimHigh } = precisionZones
		const band = add(cylinder, rim)
		band.position.y = profile.at(-1)[1] + (rimHigh + rimLow) / 2
		band.scale.set(radius, rimHigh - rimLow, radius)
		if (id === 'botijo') {
			const tip = add(sphere, wash)
			tip.position.copy(T.spout)
			tip.scale.setScalar(T.spout.radius)
		}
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
					bullseye: { value: false },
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
				uniform bool bullseye;
				varying vec2 p, toHit;
				void main() {
					float pixel = max(fwidth(p.y), .0005);
					float ring = abs(length(p)-.018)-.0018;
					vec2 q = abs(p-toHit);
					float star = (max(q.x, q.y) + 2.4 * min(q.x, q.y) - .015) / 2.6;
					float dotHit = bullseye ? star : length(q)-.009;
					float t = clamp(dot(p,toHit) / max(.000001, dot(toHit,toHit)), 0., 1.);
					float line = length(p-t*toHit)-.00095;
					float shape = min(dotHit, ring);
					if (length(p) > .018 && length(toHit) > .027) shape = min(shape, line);
					float fill = 1.-smoothstep(-.5*pixel, .5*pixel, shape);
					float alpha = 1.-smoothstep(.5*pixel, 1.5*pixel, shape);
					vec3 hitColor = bullseye ? vec3(.12,1.3,.77) : vec3(1.,.61,.062);
					vec3 color = dotHit < ring && dotHit < pixel ? hitColor : vec3(1.,.95,.8);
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
		highlight: precisionPaint(own),
		setMarks(marks) {
			const offset = 4 - marks.length
			for (let i = 0; i < 4; i++) {
				const fact = marks[i - offset]
				const shot = shots[i]
				shot.visible = !!fact
				if (!fact) continue
				shot.material.uniforms.aim.value.copy(fact.aim)
				shot.material.uniforms.hit.value.copy(fact)
				shot.material.uniforms.outward.value.copy(fact.normal)
				shot.material.uniforms.bullseye.value = fact.precision
				shot.renderOrder = 20 + i
				shot.material.uniforms.fade.value = [0.27, 0.4, 0.62, 1][i]
			}
		},
		reset() {
			for (const shot of shots) shot.visible = false
		},
	}
}
