import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial, sceneDepth } from '../../core/stylepass.js'
import { sandstone } from '../../core/sandstone.js'
import { socket } from './devices.js'
import T from './tune.js'

// The same ink and glaze the room had in daylight, seen now by the light of one ball.
// First tint the print, then lay the reflection on top. Both read the stone's actual depth.
export function addLantern(layout, keep, placed, boxes) {
	const seat = placed.find((d) => d.device === 'socket')
	const lip = keep(makeStyleMaterial('sand'))
	const band = keep(makeStyleMaterial('seaTeal'))
	for (const pillar of boxes.filter((box) => box.id?.startsWith('pier'))) {
		for (const [y, h, width, material] of [
			[0.11, 0.22, 1.49, lip],
			[0.33, 0.22, 1.35, band],
			[0.48, 0.08, 1.38, lip],
			[2.62, 0.08, 1.31, lip],
			[2.83, 0.34, 1.34, band],
			[3.15, 0.3, 1.57, lip],
		]) {
			const stone = new THREE.Mesh(keep(sandstone(width, h, width)), material)
			stone.position.set(pillar.x, y, pillar.z)
			layout.add(stone)
		}
	}
	const lamp = new THREE.Vector3()
	const radius = { value: T.ballRadius }
	const pane = keep(new THREE.PlaneGeometry(2, 2))
	for (const reflection of [false, true]) {
		const material = keep(
			new THREE.ShaderMaterial({
				uniforms: { ...sceneDepth, radius, lamp: { value: lamp } },
				defines: reflection ? { REFLECTION: 1 } : {},
				transparent: true,
				depthTest: false,
				depthWrite: false,
				blending: THREE.CustomBlending,
				blendSrc: reflection ? THREE.OneFactor : THREE.DstColorFactor,
				blendDst: reflection ? THREE.OneFactor : THREE.ZeroFactor,
				blendSrcAlpha: THREE.ZeroFactor,
				blendDstAlpha: THREE.OneFactor,
				vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 0., 1.); }`,
				fragmentShader: /* glsl */ `
				uniform highp sampler2D tSceneDepth;
				uniform mat4 uFromClip;
				uniform vec3 lamp;
				uniform float radius;
				void main() {
					vec2 uv = gl_FragCoord.xy / vec2(textureSize(tSceneDepth, 0));
					float depth = texelFetch(tSceneDepth, ivec2(gl_FragCoord.xy), 0).x;
					vec4 world = uFromClip * vec4(vec3(uv, depth) * 2. - 1., 1.);
					vec3 p = world.xyz / world.w;
					float d = distance(p, lamp);
					float pool = 1. - smoothstep(.35, 6.85, d);
					float hot = exp(-.72 * d * d);
					float wick = 1. - smoothstep(1.01,1.14,d / max(.001, radius));
					#ifdef REFLECTION
						// The far wall catches just enough blue to see the bird against it.
						float haze = smoothstep(7., 13., distance(p, cameraPosition));
						vec3 dusk = mix(vec3(.004,.007,.024), vec3(.022,.042,.118), haze);
						// On the glazed tiles the reflected ball stretches towards the eye.
						vec3 ray = normalize(p - cameraPosition);
						vec3 mirror = normalize(lamp * vec3(1.,-1.,1.) - cameraPosition);
						vec3 offset = (ray - mirror) * vec3(1.,.28,1.);
						float glint = exp(-300. * dot(offset,offset));
						glint *= 1. - smoothstep(.025,.06,abs(p.y));
						vec3 gold = vec3(1.,.44,.095) * (.024 * pool + .085 * hot + .43 * glint + .65 * wick);
						gl_FragColor = vec4(dusk * (1.-pool) + gold, 1.);
					#else
						vec3 cold = vec3(.018,.035,.092) * (1.-.98*smoothstep(7.5,9.,distance(p,cameraPosition)));
						vec3 warm = vec3(1.34,.83,.49) - vec3(.72,.5,.32) * hot;
						warm += vec3(1.15,1.38,.9) * wick;
						gl_FragColor = vec4(mix(cold,warm,pool*pool),1.);
					#endif
				}`,
			}),
		)
		const mesh = new THREE.Mesh(pane, material)
		mesh.layers.set(FORWARD_LAYER)
		mesh.frustumCulled = false
		mesh.renderOrder = reflection ? 101 : 100
		layout.add(mesh)
	}
	return ({ held, balls, devices }, glove) => {
		// The glove holds a miniature ball in eye space.
		radius.value = T.ballRadius
		if (held !== null) {
			glove.getWorldPosition(lamp)
			radius.value = T.heldRadius * glove.matrixWorld.getMaxScaleOnAxis()
		} else if (devices.sockets[0]) lamp.set(seat.x, socket.y, seat.z)
		else if (balls.length) lamp.fromArray(balls[0], 1)
	}
}
