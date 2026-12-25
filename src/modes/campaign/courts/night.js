import * as THREE from 'three'
import { FORWARD_LAYER, glows } from '../../../core/stylepass.js'

// Carry the sun half a lap round Gnomon's dial and night falls over the whole World; half a lap
// more and it is morning. The shadow's twelve marks are the hours: full day up to the third, dusk
// showing from the fourth, night from the sixth to the ninth, and noon again on the long mark.

// Read this from anywhere: 0 by day, 1 by night, eased between. Always 0 outside the World. It
// keeps the World's hour while a Challenge runs, though the Challenge itself is fought by day.
export const night = { value: 0, mark: 0 }

// How dark the picture is, as a uniform: `night`, or 0 for a Challenge. Lamps and skies read this.
export const dark = { value: 0 }

const LAP = Math.PI * 2
const EASE = 1.6 // per second

// The same light falls twice. Read the dial itself to tell dusk from dawn, even after a quick turn.
const markAt = (turned) => ((turned / LAP) * 12) % 12
function nightAt(mark) {
	return THREE.MathUtils.clamp(Math.min(mark - 3, 12 - mark) / 3, 0, 1)
}

// How many times brighter than its colour a lamp is printed, as a uniform: 1 by day. The grade
// below knows the number, so whatever is printed this bright comes through night untouched.
const LAMP = 5
export const lamp = { value: 1 }

const tints = { dusk: new THREE.Color(1.02, 0.7, 0.78), night: new THREE.Color(0.4, 0.39, 0.62) }
const day = new THREE.Color(1, 1, 1)

// Day for night, as the old film crews did it: one grade over the finished picture (stylepass.js),
// so clay, plants, water and creatures all darken together and nothing needs painting twice.
export const moonlight = {
	amount: 0,
	tint: new THREE.Color(1, 1, 1),
	shade: new THREE.Color('#2b2350'),
	light: new THREE.Color('#c2bff5'),
	lamp: 1,
	lamps: ['ammo', 'eye'], // the Ball, the gold of levers and the jars' eyes
}

function print(value) {
	dark.value = value
	moonlight.amount = value
	moonlight.lamp = lamp.value = 1 + (LAMP - 1) * value
	const { tint } = moonlight
	if (value < 0.5) tint.lerpColors(day, tints.dusk, value * 2)
	else tint.lerpColors(tints.dusk, tints.night, value * 2 - 1)
}

export function createNight(slowSun) {
	night.mark = markAt(slowSun.turned)
	night.value = nightAt(night.mark)
	print(night.value)
	return {
		step(dt) {
			night.mark = markAt(slowSun.turned)
			const to = nightAt(night.mark)
			const left = to - night.value
			night.value = Math.abs(left) < 0.001 ? to : to - left * Math.exp(-EASE * dt)
			print(night.value)
		},
		// A Challenge brings its own daylight.
		challenge: () => print(0),
		dispose() {
			night.value = 0
			night.mark = 0
			print(0)
		},
	}
}

// A lamp that keeps its colour through the grade.
export function nightLamp(material) {
	const color = material.color.clone()
	return () => material.color.copy(color).multiplyScalar(lamp.value)
}

// A plant that gives off a little light of its own after dark, `share` of a lamp's.
export function nightGlow(mesh, share) {
	mesh.onBeforeRender = () => mesh.material.color.setScalar(1 + (lamp.value - 1) * share)
	return mesh
}

// The moon rises where the sun went down, a little lower, so you meet it without craning. Stars
// come out behind it.
const RADIUS = 155
const heading = Math.atan2(-0.78, 0.29)
const SUN_UP = Math.atan2(1, Math.hypot(0.78, 0.29))
const MOON_UP = 0.56
const SET = -0.16

export function addNightSky(sky, sunDisc, own) {
	const place = (disc, up) => {
		disc.position.set(
			Math.sin(heading) * Math.cos(up),
			Math.sin(up),
			Math.cos(heading) * Math.cos(up),
		)
		disc.position.multiplyScalar(RADIUS)
		disc.lookAt(sky.getWorldPosition(new THREE.Vector3()))
	}
	const moon = new THREE.Mesh(
		own(new THREE.CircleGeometry(12, 64)),
		own(
			new THREE.ShaderMaterial({
				uniforms: { lamp },
				depthWrite: false,
				vertexShader: /* glsl */ `
					varying vec2 at;
					void main() {
						at = uv * 2. - 1.;
						gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
					}`,
				// Two inks: a pale face, and seas laid on it as flat round stains.
				fragmentShader: /* glsl */ `
					uniform float lamp;
					varying vec2 at;
					float stain(vec2 c, float r) { return 1. - smoothstep(r - .02, r + .02, length(at - c)); }
					void main() {
						float seas = max(max(stain(vec2(-.32,.3),.3), stain(vec2(.02,.42),.2)),
							max(stain(vec2(-.42,-.12),.21), max(stain(vec2(.36,-.3),.16), stain(vec2(.5,.16),.09))));
						vec3 face = mix(vec3(.84,.79,.98), vec3(.5,.43,.72), seas * .8);
						gl_FragColor = vec4(face * lamp, 1.);
					}`,
			}),
		),
	)
	moon.layers.set(FORWARD_LAYER)
	moon.renderOrder = -9
	glows(moon, '#241f48')

	const count = 300
	const at = new Float32Array(count * 3)
	const kind = new Float32Array(count * 2)
	let seed = 71
	const random = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
		return seed / 2 ** 32
	}
	for (let i = 0; i < count; i++) {
		const y = 0.07 + 0.93 * random()
		const a = random() * LAP
		const r = Math.sqrt(1 - y * y)
		at.set([Math.sin(a) * r * 170, y * 170, Math.cos(a) * r * 170], i * 3)
		kind.set([random() ** 5, random()], i * 2)
	}
	const field = own(new THREE.BufferGeometry())
	field.setAttribute('position', new THREE.BufferAttribute(at, 3))
	field.setAttribute('kind', new THREE.BufferAttribute(kind, 2))
	const stars = new THREE.Points(
		field,
		own(
			new THREE.ShaderMaterial({
				uniforms: { dark, tall: { value: 900 } },
				transparent: true,
				depthWrite: false,
				vertexShader: /* glsl */ `
					uniform float dark, tall;
					attribute vec2 kind;
					varying vec3 ink;
					varying float seen;
					void main() {
						gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
						gl_PointSize = (4. + 9. * kind.x) * tall / 900.;
						ink = mix(vec3(1.,.86,.72), vec3(.86,.86,1.), step(.25, kind.y)) * ${LAMP.toFixed(1)};
						// The bright ones first; the last come out as night is full.
						seen = smoothstep(.5, .75, dark - .22 * (1. - kind.x)) * (.5 + .5 * kind.x);
					}`,
				fragmentShader: /* glsl */ `
					varying vec3 ink;
					varying float seen;
					void main() {
						vec2 p = abs(gl_PointCoord * 2. - 1.);
						// A four-pointed prick of light, cut like the rest of the print.
						float cut = 1. - smoothstep(.6, 1., sqrt(p.x) + sqrt(p.y));
						float heart = 1. - smoothstep(.1, .55, length(p));
						gl_FragColor = vec4(ink, max(cut, heart) * seen);
					}`,
			}),
		),
	)
	stars.layers.set(FORWARD_LAYER)
	stars.renderOrder = -9.5
	stars.frustumCulled = false
	stars.onBeforeRender = (renderer) => {
		const target = renderer.getRenderTarget()
		stars.material.uniforms.tall.value = target ? target.height : 900
	}
	sky.add(moon, stars)

	let drawn = -1
	return {
		draw() {
			const k = dark.value
			if (k === drawn) return
			drawn = k
			const { smoothstep, lerp } = THREE.MathUtils
			place(sunDisc, lerp(SUN_UP, SET, smoothstep(k, 0, 0.62)))
			place(moon, lerp(SET, MOON_UP, smoothstep(k, 0.5, 1)))
			sunDisc.visible = k < 0.62
			moon.visible = k > 0.5
			stars.visible = k > 0.5
		},
		dispose: () => moon.clear(),
	}
}
