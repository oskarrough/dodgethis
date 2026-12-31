import * as THREE from 'three'
import { FORWARD_LAYER, sceneDepth } from '../../core/stylepass.js'

// Where a ball struck stone: a thin chalk ring and a breath of dust, printed on the wall itself.
// Each mark is a small box round the contact. It reads the depth already drawn and paints only stone
// within reach, so it folds over a corner, follows a round pillar and never shows through cover.
const LIFE = 0.25
const SOFT = 2, // m/s into the stone, the least that is heard at all
	HARD = 20
const REACH = 0.5 // half the box, clear of the widest ring and its dust

const vertexShader = /* glsl */ `
	void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
const fragmentShader = /* glsl */ `
	uniform highp sampler2D tSceneDepth;
	uniform mat4 uFromClip;
	uniform vec3 contact, facing;
	uniform float age, reach, ink;
	void main() {
		vec2 uv = gl_FragCoord.xy / vec2(textureSize(tSceneDepth, 0));
		float depth = texelFetch(tSceneDepth, ivec2(gl_FragCoord.xy), 0).x;
		vec4 world = uFromClip * vec4(vec3(uv, depth) * 2. - 1., 1.);
		vec3 p = world.xyz / world.w - contact;
		// The ball, the floor and anyone near stand out in front of the stone. Leave them clean.
		float proud = dot(p, facing);
		float d = length(p);
		float soft = clamp(fwidth(d), .004, .03);
		if (proud > .07 || d > ${REACH.toFixed(2)}) discard;

		if (ink > 0.) {
			// A torn edge and two flecks thrown clear. Turn them a little with each blow.
			float a = dot(contact, vec3(7., 13., 5.));
			vec3 across = facing.y > .9 ? vec3(1., 0., 0.) : vec3(facing.z, 0., -facing.x);
			vec3 flick = across * cos(a) + cross(facing, across) * sin(a);
			float edge = .155 + .023 * sin(43. * dot(p, flick)) + .014 * sin(71. * p.y + a);
			float blot = min(d - edge, length(p - .224 * flick) - .032);
			blot = min(blot, length(p + .203 * flick) - .018);
			gl_FragColor = vec4(.009, .026, .052, ink * (1. - smoothstep(-soft, soft, blot)));
			return;
		}

		float spread = 1. - pow(1. - age, 3.);
		float fade = 1. - age * age;
		float r = reach * mix(.45, 1., spread);
		float thick = reach * mix(.17, .05, age);
		float ring = 1. - smoothstep(thick - soft, thick + soft, abs(d - r));
		// A dry shadow just outside keeps the chalk legible on sunlit cream.
		float shade = 1. - smoothstep(0., thick + 2. * soft, abs(d - r - 1.6 * thick));
		float grain = .7 + .3 * sin(p.x * 61. + p.z * 47. + 3. * sin(p.y * 53.));
		float dust = .34 * grain * (1. - smoothstep(.2 * r, 1.15 * r, d)) * (1. - age);
		float chalk = max(.9 * ring * fade, dust);
		float dark = .38 * shade * fade * (1. - ring);
		float alpha = chalk + dark * (1. - chalk);
		if (alpha < .004) discard;
		gl_FragColor = vec4(mix(vec3(.13,.07,.06), vec3(1.,.93,.79), chalk / alpha), alpha);
	}`

export function createStoneMarks(parent, own) {
	const box = own(new THREE.BoxGeometry(2 * REACH, 2 * REACH, 2 * REACH))
	const marks = []
	function markAt(index) {
		if (marks[index]) return marks[index]
		const uniforms = {
			...sceneDepth,
			contact: { value: new THREE.Vector3() },
			facing: { value: new THREE.Vector3() },
			age: { value: 0 },
			reach: { value: 0 },
			ink: { value: 0 },
		}
		// The far faces are drawn without a depth test, so an eye inside the box still sees the mark.
		const material = own(
			new THREE.ShaderMaterial({
				uniforms,
				vertexShader,
				fragmentShader,
				side: THREE.BackSide,
				transparent: true,
				depthTest: false,
				depthWrite: false,
			}),
		)
		const mesh = new THREE.Mesh(box, material)
		mesh.layers.set(FORWARD_LAYER)
		parent.add(mesh)
		return (marks[index] = { mesh, uniforms })
	}

	function draw(effects, devices) {
		let used = 0
		for (const { fact, age, ink = 0 } of effects) {
			if ((!ink && fact.kind !== 'wall') || age >= LIFE) continue
			const { x, z, normal, speed, door } = fact
			let y = fact.y
			if (door) {
				// The mark belongs to the shutter and goes down or up with it.
				const lift = devices?.doors[door.index] ?? door.lift
				if (lift >= 1) continue
				y -= (lift - door.lift) * door.travel
			}
			const { mesh, uniforms } = markAt(used++)
			mesh.visible = true
			mesh.position.set(x, y, z)
			mesh.updateWorldMatrix(true, false)
			uniforms.contact.value.setFromMatrixPosition(mesh.matrixWorld)
			if (normal) uniforms.facing.value.copy(normal)
			else uniforms.facing.value.set(0, 1, 0)
			uniforms.age.value = age / LIFE
			uniforms.ink.value = ink
			const force = Math.min(1, Math.max(0, (speed - SOFT) / (HARD - SOFT)))
			uniforms.reach.value = 0.17 + 0.21 * force
		}
		for (let i = used; i < marks.length; i++) marks[i].mesh.visible = false
	}
	return { draw }
}
