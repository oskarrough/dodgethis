import * as THREE from 'three'
import { paperDepth } from '../../../core/lens.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { REACH, SHEET, SUNSET, TILE } from './crayon-sky-sheet.js'
import { dark, moonlight } from './night.js'

// A trial, only at `&sky=crayon`: as the day goes, the World's sky is drawn over in crayon, stroke by
// stroke outward from the sunset, and the night takes it back from the far side. A worker draws it
// while you walk (crayon-sky-worker.js); here it is hung on the dome and brought in with the hours.
// `&sky=crayon-cities` draws the far cities in the same hand as well.
const asked = () => new URLSearchParams(location.search).get('sky')
const drawn = () =>
	['crayon', 'crayon-cities'].includes(asked()) && typeof OffscreenCanvas !== 'undefined'

const strokes = piece(TILE, THREE.RepeatWrapping)
const arrive = { value: 0 }
const leave = { value: 0 }
const tint = { value: moonlight.tint }

function piece(size, wrap = THREE.ClampToEdgeWrapping) {
	const texture = new THREE.DataTexture(null, size, size)
	texture.wrapS = texture.wrapT = wrap
	texture.magFilter = texture.minFilter = THREE.LinearFilter
	texture.needsUpdate = true
	return texture
}

// Night's grade tints the finished picture (night.js). The sticks are mixed to be seen as they are, so
// this gives them back what the grade will take.
const pigment = /* glsl */ `
	uniform vec3 tint;
	vec3 pigment(vec3 stick) { return pow(stick, vec3(2.2)) / tint; }`

// The far cities drawn in the same sticks, for their own shader (far-cities.js) to lay over its clay.
// The band they stand in is one long drawing, so the strokes run on from wall to wall, and each picks
// its stick by the light and the haze where it falls.
export const crayonStone = () =>
	drawn() && asked() === 'crayon-cities'
		? {
				uniforms: { strokes: { value: strokes }, arrive, leave, tint },
				glsl: /* glsl */ `${pigment}
					uniform sampler2D strokes;
					uniform float arrive, leave;
					vec3 stick(float tone) {
						vec3 c = mix(vec3(.14,.15,.44), vec3(.25,.2,.66), step(.14, tone)); // indigo, violet blue
						c = mix(c, vec3(.38,.28,.75), step(.28, tone)); // violet
						c = mix(c, vec3(.67,.45,.8), step(.44, tone)); // mauve
						c = mix(c, vec3(.86,.5,.62), step(.6, tone)); // rose dust
						c = mix(c, vec3(.98,.6,.46), step(.74, tone)); // coral
						return mix(c, vec3(1.,.77,.52), step(.89, tone)); // apricot
					}
					vec3 draw(vec3 clay, vec3 at, float sunlit, float haze) {
						vec2 p = vec2(atan(at.x, at.z) * 150., at.y) / 96.;
						float broad = texture2D(strokes, p).r;
						float fine = texture2D(strokes, p * vec2(-1.9, 1.9) + .37).r;
						float tone = mix(.3, .76, sunlit) + (broad - .5) * .4 + (fine - .5) * .24;
						vec3 drawn = pigment(stick(clamp(tone, 0., 1.)));
						// Fewer strokes reach down into the haze.
						float laid = smoothstep(-.06, .06, 1.02 - haze * .95 - broad * .45);
						float there = smoothstep(broad - .03, broad + .03, arrive * 1.06 - .03)
							* (1. - smoothstep(broad - .03, broad + .03, leave * 1.06 - .03));
						return mix(clay, drawn, laid * there * .62); // some clay shows through, so they stay far off
					}`,
			}
		: null

const facing = {
	transparent: false, // with the sky, before anything that is see-through: stars, far cities
	blending: THREE.CustomBlending, // SrcAlpha over what is there
	depthWrite: false,
}

export function addCrayonSky(sky, sunDisc, own) {
	if (!drawn()) return null
	const sheet = own(piece(SHEET))
	const halo = own(piece(TILE))
	const dome = new THREE.Mesh(
		sky.geometry,
		own(
			new THREE.ShaderMaterial({
				...facing,
				side: THREE.BackSide,
				uniforms: {
					sheet: { value: sheet },
					strokes: { value: strokes },
					arrive,
					leave,
					tint,
					sunset: {
						value: new THREE.Vector3().setFromSphericalCoords(
							1,
							THREE.MathUtils.degToRad(90 - SUNSET.up),
							SUNSET.heading,
						),
					},
				},
				vertexShader: /* glsl */ `
					varying vec3 at;
					void main() {
						at = position;
						gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
					}`,
				fragmentShader: /* glsl */ `${pigment}
					uniform sampler2D sheet, strokes;
					uniform float arrive, leave;
					uniform vec3 sunset;
					varying vec3 at;
					void main() {
						vec3 p = normalize(at);
						float up = degrees(asin(clamp(p.y, -1., 1.)));
						vec2 round = normalize(p.xz + 1e-6) * (90. - up) / ${REACH.toFixed(1)};
						float turn = texture2D(strokes, round * 3.).r;
						float far = acos(clamp(dot(p, sunset), -1., 1.)) / 3.1416;
						float come = .45 * turn + .55 * far;
						float go = .45 * turn + .55 * (1. - far);
						float there = smoothstep(come - .02, come + .02, arrive * 1.05 - .025)
							* (1. - smoothstep(go - .02, go + .02, leave * 1.05 - .025));
						// The last strokes run out into the haze over the cloud sea.
						there *= smoothstep(-.4, .4, up - turn * 5. + 1.);
						if (there <= 0.) discard;
						gl_FragColor = vec4(pigment(texture2D(sheet, round * .5 + .5).rgb), there);
					}`,
			}),
		),
	)
	const size = sunDisc.geometry.parameters.radius * SUNSET.halo * 2
	const glow = new THREE.Mesh(
		own(new THREE.PlaneGeometry(size, size)),
		own(
			new THREE.ShaderMaterial({
				...facing,
				uniforms: { halo: { value: halo }, shine: { value: 0 }, tint },
				vertexShader: /* glsl */ `
					varying vec2 at;
					void main() {
						at = uv;
						gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
					}`,
				fragmentShader: /* glsl */ `${pigment}
					uniform sampler2D halo;
					uniform float shine;
					varying vec2 at;
					void main() {
						vec4 mark = texture2D(halo, at);
						gl_FragColor = vec4(pigment(mark.rgb), mark.a * shine);
					}`,
			}),
		),
	)
	for (const [mesh, order] of [
		[dome, -9.9],
		[glow, -8.9],
	]) {
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = order
		mesh.frustumCulled = false
		mesh.visible = false
	}
	dome.name = 'crayon-sky'
	glow.name = 'crayon-sun'
	glow.position.z = 0.1
	sky.add(dome)
	sunDisc.add(glow)

	const onto = { sheet, sky: sheet, halo, strokes }
	const pieces = []
	const corner = new THREE.Vector2()
	let whole = false
	let since = 0 // when the last piece went up
	const hand = new Worker(new URL('./crayon-sky-worker.js', import.meta.url), { type: 'module' })
	hand.onmessage = ({ data }) => pieces.push(data)
	hand.onerror = ({ message }) => console.warn('The crayon sky was not drawn:', message)

	return {
		draw(renderer) {
			const next = pieces.shift()
			if (next?.done) {
				whole = true
				since = performance.now()
				dome.userData.drawnIn = next.done
			} else if (next) {
				// One piece a frame, so the card never has to take the whole sky at once.
				const from = new THREE.DataTexture(next.data, TILE, TILE)
				renderer.copyTextureToTexture(from, onto[next.name], null, corner.set(next.x, next.y))
				from.dispose()
			}
			const { smoothstep } = THREE.MathUtils
			const k = dark.value
			// Drawn late, it still comes in stroke by stroke.
			const ready = whole ? smoothstep(performance.now() - since, 0, 2500) : 0
			arrive.value = Math.min(ready, smoothstep(k, 0.05, 0.31))
			leave.value = smoothstep(k, 0.7, 0.96)
			dome.visible = arrive.value > 0 && leave.value < 1
			paperDepth.value = !dome.visible ? 2 : asked() === 'crayon-cities' ? 0.99995 : 0.999999
			// The painted glow stays when the sun has gone under.
			glow.material.uniforms.shine.value = arrive.value * (1 - smoothstep(k, 0.4, 0.58))
			glow.visible = glow.material.uniforms.shine.value > 0
		},
		dispose() {
			hand.terminate()
			paperDepth.value = 2
		},
	}
}
