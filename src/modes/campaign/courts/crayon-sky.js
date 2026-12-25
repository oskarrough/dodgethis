import * as THREE from 'three'
import { paperDepth } from '../../../core/lens.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { REACH, SHEET, SUNSET, TILE } from './crayon-sky-sheet.js'
import { dark, moonlight, night } from './night.js'
import { nightHorizon } from './skyline.js'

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

const sunset = {
	value: new THREE.Vector3().setFromSphericalCoords(
		1,
		THREE.MathUtils.degToRad(90 - SUNSET.up),
		SUNSET.heading,
	),
}

// Under the clouds the same hand goes on into the haze, in flat strokes that thin out on the way down.
// They are only the haze's own colour, warmed or cooled, so they keep its hour. The dome and the cloud
// sea both draw them by the direction you look in, and the strokes run on from one to the other.
const drift = /* glsl */ `
	uniform sampler2D strokes;
	uniform float arrive, leave;
	uniform vec3 sunset;
	float upOf(vec3 p) { return degrees(asin(clamp(p.y, -1., 1.))); }
	// Whether the hours have brought the stroke of this turn here yet, and not taken it back.
	float present(vec3 p, float turn) {
		float far = acos(clamp(dot(p, sunset), -1., 1.)) / 3.1416;
		float come = .45 * turn + .55 * far;
		float go = .45 * turn + .55 * (1. - far);
		return smoothstep(come - .02, come + .02, arrive * 1.05 - .025)
			* (1. - smoothstep(go - .02, go + .02, leave * 1.05 - .025));
	}
	vec4 drift(vec3 p, vec3 haze) {
		float up = upOf(p);
		if (arrive <= 0. || leave >= 1. || up > 7. || up < -12.) return vec4(haze, 0.);
		vec2 at = vec2(up / 19., atan(p.x, p.z) / 6.283185 * 5.);
		float turn = texture2D(strokes, at).r;
		float stick = texture2D(strokes, at * vec2(1.4, 2.) + .37).r;
		vec3 tone = mix(vec3(.8, .7, 1.02), vec3(1., .78, .84), step(.36, stick)); // lilac, rose
		tone = mix(tone, vec3(1.05, .9, .8), step(.52, stick)); // peach
		tone = mix(tone, vec3(1.1, 1.06, .98), step(.7, stick)); // cream
		float deep = smoothstep(3., -12., up);
		float laid = smoothstep(deep - .06, deep + .06, .12 + turn * .95)
			* (1. - smoothstep(-.05, .05, smoothstep(0., 7., up) - turn));
		return vec4(haze * tone, laid * (1. - .8 * deep) * present(p, turn));
	}`

const facing = {
	transparent: false, // with the sky, before anything that is see-through: stars, far cities
	blending: THREE.CustomBlending, // SrcAlpha over what is there
	depthWrite: false,
}

// Let the first turn into dusk start the drawing. By full night even the sheet has gone away.
export function addCrayonSky(sky, sunDisc, renderer, paintSea) {
	if (
		typeof OffscreenCanvas === 'undefined' ||
		typeof Worker === 'undefined' ||
		renderer.capabilities.maxTextureSize < SHEET
	)
		return null
	let drawing
	let failed = false
	function dispose() {
		drawing?.dispose()
		drawing = null
	}
	function fallback({ message }) {
		console.warn('The crayon sky was not drawn:', message)
		failed = true
		dispose()
	}
	return {
		draw() {
			if (night.mark <= 3 || night.mark >= 9 || night.value >= 0.96) {
				if (drawing) dispose()
				return
			}
			if (failed || !dark.value) return // A Challenge borrows daylight and pauses the drawing.
			try {
				if (!drawing) {
					if (dark.value <= 0.05 || night.mark >= 6) return
					const hand = new Worker(new URL('./crayon-sky-worker.js', import.meta.url), {
						type: 'module',
					})
					hand.onerror = fallback
					drawing = drawDusk(sky, sunDisc, hand, paintSea)
				}
				drawing.draw(renderer)
			} catch (error) {
				fallback(error)
			}
		},
		hide: () => drawing?.hide(),
		dispose,
	}
}

function drawDusk(sky, sunDisc, hand, paintSea) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const strokes = own(piece(TILE, THREE.RepeatWrapping))
	const arrive = { value: 0 }
	const leave = { value: 0 }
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
					sunset,
					dark,
					horizon: { value: new THREE.Color('#f7d2a6') },
					nightfall: { value: new THREE.Color(nightHorizon) },
				},
				vertexShader: /* glsl */ `
					varying vec3 at;
					void main() {
						at = position;
						gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
					}`,
				fragmentShader: /* glsl */ `${pigment}${drift}
					uniform sampler2D sheet;
					uniform float dark;
					uniform vec3 horizon, nightfall;
					varying vec3 at;
					void main() {
						vec3 p = normalize(at);
						float up = upOf(p);
						vec2 round = normalize(p.xz + 1e-6) * (90. - up) / ${REACH.toFixed(1)};
						float turn = texture2D(strokes, round * 3.).r;
						vec3 haze = mix(horizon, nightfall, dark);
						// The clouds stand with their feet in the haze.
						float veil = .75 * (1. - smoothstep(-1., 8., up));
						vec3 sky = mix(pigment(texture2D(sheet, round * .5 + .5).rgb), haze, veil);
						float there = present(p, turn) * smoothstep(-.8, .8, up - turn * 5. + 1.);
						vec4 low = drift(p, haze);
						float all = low.a + there * (1. - low.a);
						if (all <= 0.) discard;
						gl_FragColor = vec4(mix(sky * there, low.rgb, low.a) / all, all);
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

	const onto = { sky: sheet, halo, strokes }
	const pieces = []
	const corner = new THREE.Vector2()
	let whole = false
	let since = 0 // when the last piece went up
	hand.onmessage = ({ data }) => pieces.push(data)

	function show(visible) {
		if (dome.visible === visible) return
		dome.visible = visible
		paperDepth.value = visible ? 0.999999 : 2
		paintSea(
			visible
				? { uniforms: { strokes: { value: strokes }, arrive, leave, sunset }, glsl: drift }
				: null,
		)
	}
	function hide() {
		show(false)
		glow.visible = false
	}

	return {
		hide,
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
			show(arrive.value > 0 && leave.value < 1)
			// The painted glow stays when the sun has gone under.
			glow.material.uniforms.shine.value =
				arrive.value * (1 - leave.value) * (1 - smoothstep(k, 0.4, 0.58))
			glow.visible = glow.material.uniforms.shine.value > 0
		},
		dispose() {
			hand.terminate()
			hide()
			dome.removeFromParent()
			glow.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
