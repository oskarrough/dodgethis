import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial, sceneDepth } from '../../core/stylepass.js'
import { sandstone } from '../../core/sandstone.js'
import { socket } from './devices.js'
import T from './tune.js'

function dressPiers(layout, keep, boxes) {
	const lip = keep(makeStyleMaterial('sand'))
	const band = keep(makeStyleMaterial('terracotta'))
	for (const pillar of boxes.filter((box) => box.id?.startsWith('pier'))) {
		for (const [y, h, width, material] of [
			[0.11, 0.22, 1.49, lip],
			[0.33, 0.22, 1.35, band],
			[0.48, 0.08, 1.38, lip],
			// The two narrow courses above the base catch the lamp as it goes past.
			[0.69, 0.13, 1.3, band],
			[0.84, 0.045, 1.29, lip],
			[2.62, 0.08, 1.31, lip],
			[2.83, 0.34, 1.34, band],
			[3.15, 0.3, 1.57, lip],
		]) {
			const stone = new THREE.Mesh(keep(sandstone(width, h, width)), material)
			stone.position.set(pillar.x, y, pillar.z)
			layout.add(stone)
		}
	}
}

// Two passes for the whole volley: tint the print, then lay the reflection on top.
// The nearest lamp wins at each fragment, so crossing shots never turn the paving white.
export function addLantern(layout, keep, room) {
	if (room) dressPiers(layout, keep, room.boxes)
	const seat = room?.placed.find((d) => d.device === 'socket')
	const lamps = Array.from({ length: room ? 1 : 16 }, () => new THREE.Vector4())
	const count = { value: 0 }
	const hand = new THREE.Vector3()
	const pane = keep(new THREE.PlaneGeometry(2, 2))
	for (const reflection of [false, true]) {
		const material = keep(
			new THREE.ShaderMaterial({
				uniforms: { ...sceneDepth, lamps: { value: lamps }, count },
				defines: { LAMPS: lamps.length, REFLECTION: reflection, ROOM: !!room },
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
				uniform vec4 lamps[LAMPS];
				uniform int count;
				void main() {
					vec2 uv = gl_FragCoord.xy / vec2(textureSize(tSceneDepth, 0));
					float depth = texelFetch(tSceneDepth, ivec2(gl_FragCoord.xy), 0).x;
					vec4 world = uFromClip * vec4(vec3(uv, depth) * 2. - 1., 1.);
					vec3 p = world.xyz / world.w;
					float nearest = 1e8;
					vec4 source = vec4(0.);
					for (int i = 0; i < LAMPS; ++i) {
						if (i >= count) break;
						vec3 delta = p - lamps[i].xyz;
						float d2 = dot(delta, delta);
						if (d2 < nearest) {
							nearest = d2;
							source = lamps[i];
						}
					}
					vec3 lamp = source.xyz;
					float radius = source.w;
					float d = sqrt(nearest);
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
						glint *= count > 0 ? 1. - smoothstep(.025,.06,abs(p.y)) : 0.;
						vec3 gold = vec3(1.,.44,.095) * (.024 * pool + .085 * hot + .43 * glint + .65 * wick);
						gl_FragColor = vec4(dusk * (1.-pool) + gold, 1.);
					#else
						#ifdef ROOM
							vec3 cold = vec3(.018,.035,.092) * (1.-.98*smoothstep(7.5,9.,distance(p,cameraPosition)));
						#else
							// The far bank must still show who is about to throw.
							vec3 cold = vec3(.105,.155,.31);
						#endif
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
	return ({ held, balls, devices }, glove, drawn) => {
		count.value = 0
		if (held !== null) {
			// The glove holds a miniature ball in eye space.
			glove.getWorldPosition(hand)
			lamps[count.value++].set(
				hand.x,
				hand.y,
				hand.z,
				T.heldRadius * glove.matrixWorld.getMaxScaleOnAxis(),
			)
		} else if (seat && devices?.sockets[0]) {
			lamps[count.value++].set(seat.x, socket.y, seat.z, T.ballRadius)
		}
		for (const [id, x, y, z] of balls) {
			if (count.value === lamps.length) break
			// A throw leaves the drawn glove a little below its flight path.
			const p = !room && drawn.get(id)?.mesh.position
			if (p) lamps[count.value++].set(p.x, p.y, p.z, T.ballRadius)
			else lamps[count.value++].set(x, y, z, T.ballRadius)
		}
	}
}
