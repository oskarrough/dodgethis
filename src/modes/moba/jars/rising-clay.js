import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'

// Bend a translucent skin, not the court. Only the torn edges and a little
// light and shade on the tilted paving paint over the existing stones.
const vertexShader = /* glsl */ `
	uniform float rise;
	varying vec2 p;
	void main() {
		p = position.xz;
		float bulge = max(0., 1.-dot(p,p));
		vec3 v = position;
		v.y += rise * bulge * (.29 + .052*sin(8.*p.x+3.*p.y));
		gl_Position = projectionMatrix * modelViewMatrix * vec4(v,1.);
	}`
const fragmentShader = /* glsl */ `
	uniform float age, rise;
	varying vec2 p;
	void main() {
		// Two scales of angular folds kink the same seam and all its forks.
		vec2 q = p + .28*(abs(fract(p.yx*1.9+.5)-.5)-.2);
		q += .09*(abs(fract((p.yx-p*.45)*5.7)-.5)-.2);
		float seam = q.y + .17*q.x;
		float d = abs(seam);
		d = min(d, max(-seam, abs(q.x+.52*q.y-.14)));
		d = min(d, max(seam, abs(q.x+.37-.65*q.y)));
		d = min(d, max(.34-seam, abs(q.x-.88*q.y+.34)));
		d = min(d, max(seam, abs(q.x+.45*q.y-.4)));

		float reach = length(p) + .21*q.y + .08*q.x;
		float tear = smoothstep(.5*reach-.05, .5*reach+.05, age);
		float heat = smoothstep(.2+.34*reach,.69+.13*reach,age);
		float edge = 1.-smoothstep(.73,.98,length(p)+.23*(q.x-p.x));
		float width = (.009+.029*heat)*edge;
		float aa = clamp(fwidth(d)*.55,.002,.048);
		float split = 1.-smoothstep(width-aa,width+aa,d);
		float core = 1.-smoothstep(width*.43-aa,width*.64+aa,d);
		vec3 amber = vec3(1.,.34,.026);
		vec3 clay = mix(vec3(.12,.038,.045), vec3(1.,.69,.2),core*heat);
		float leak = heat*(1.-smoothstep(0.,.135,d));
		float slope = rise*(.6*p.y-p.x);
		vec3 stone = mix(vec3(.14,.047,.05),vec3(1.,.84,.54),step(0.,slope));
		vec3 color = mix(mix(stone,amber,leak),clay,split);
		gl_FragColor = vec4(color, edge*tear*max(max(.45*abs(slope),.62*leak),split));
	}`

export function createRisingClay(root, zones, own, geometry, material) {
	if (!zones.length) return
	const skin = own(new THREE.PlaneGeometry(2, 2, 12, 12).rotateX(-Math.PI / 2))
	const patches = zones.map(({ x, y = 0, z, r }, i) => {
		const uniforms = { age: { value: 0 }, rise: { value: 0 } }
		const glaze = own(
			new THREE.ShaderMaterial({
				uniforms,
				vertexShader,
				fragmentShader,
				transparent: true,
				depthWrite: false,
			}),
		)
		const mesh = new THREE.Mesh(skin, glaze)
		mesh.layers.set(FORWARD_LAYER)
		mesh.position.set(x, y + 0.026, z)
		mesh.scale.set(r, 1, r)
		mesh.rotation.y = i * 2.4
		mesh.visible = false
		root.add(mesh)
		return { mesh, uniforms, due: Infinity }
	})

	// Keep the airborne pieces separate from the next warning, even when two
	// jars arrive a tenth of a second apart. Reuse the shatter mesh's clay.
	const landings = Array(zones.reduce((n, zone) => n + zone.count, 0)).fill(null)
	const chips = own(
		new THREE.InstancedMesh(geometry, material, 6 * zones.length + 9 * landings.length),
	)
	chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
	chips.frustumCulled = false
	chips.visible = false
	root.add(chips)
	const piece = new THREE.Object3D()
	function flake(x, y, z, a, size, spin) {
		piece.position.set(x, y, z)
		piece.rotation.set(spin, a, spin * 0.6)
		piece.scale.setScalar(size)
		piece.updateMatrix()
		chips.setMatrixAt(chips.count++, piece.matrix)
	}

	function draw(frame, knock) {
		chips.count = 0
		for (let i = 0; i < patches.length; i++) {
			const patch = patches[i]
			const { mesh, uniforms } = patch
			// A failed placement moves the deadline by .1. Hold the heave until arrival.
			patch.due = Math.min(patch.due, frame.zones[i])
			const age = 1 + frame.t - patch.due
			mesh.visible = !knock && age > 0 && Number.isFinite(frame.zones[i])
			if (!mesh.visible) continue
			uniforms.age.value = age
			uniforms.rise.value = THREE.MathUtils.smoothstep(age, 0.46, 0.86)
			const { x, y, z } = mesh.position
			for (let j = 0; j < 6; j++) {
				const lift = THREE.MathUtils.smoothstep(age, 0.34 + 0.06 * j, 0.83 + 0.01 * j)
				if (!lift) continue
				const a = j * 2.39 - mesh.rotation.y
				const r = mesh.scale.x * (0.29 + 0.18 * (j % 3))
				flake(
					x + r * Math.cos(a),
					y + lift * (0.33 + 0.095 * (j % 4)),
					z + r * Math.sin(a),
					a,
					lift * (0.67 + 0.18 * (j % 3)),
					lift * (j - 2.5) * 0.52,
				)
			}
		}
		for (let i = 0; i < landings.length; i++) {
			const hit = landings[i]
			if (!hit) continue
			const t = (frame.t - hit.t) / 0.36
			if (t >= 1) {
				landings[i] = null
				continue
			}
			for (let j = 0; j < 9; j++) {
				const a = j * 2.39 + hit.jar
				// Kick loose at different heights on the heel. The lip must match
				// the hit test from the very first frame, even on an instant spit.
				const r = 0.72 + 0.11 * (j % 4) + t * (0.68 + 0.23 * (j % 5))
				const h = (1 - t) * (0.13 + 0.09 * (j % 3) + t * (1.55 + 0.79 * (j % 3)))
				flake(
					hit.x + r * Math.cos(a),
					hit.y + h,
					hit.z + r * Math.sin(a),
					a,
					(1 - t * t) * (0.8 + 0.19 * (j % 3)),
					a + t * 6,
				)
			}
		}
		chips.visible = !knock && chips.count > 0
		if (chips.visible) chips.instanceMatrix.needsUpdate = true
	}
	return {
		draw,
		arrive(fact, zone) {
			patches[zone.index].due = Infinity
			landings[landings.indexOf(null)] = fact
		},
		reset() {
			for (const patch of patches) {
				patch.due = Infinity
				patch.mesh.visible = false
			}
			landings.fill(null)
			chips.visible = false
		},
	}
}
