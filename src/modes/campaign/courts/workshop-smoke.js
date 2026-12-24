import * as THREE from 'three'
import { FORWARD_LAYER, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { PALETTE } from '../../../core/style.js'
import { room } from './workshop.js'

// The kiln is always kept in, so there is always a thread of smoke. From Level 8's door the tower
// hides the chimney, and the only open sky is some way west of it; so the wind carries the smoke
// that way, over the path you walk, and its thin end leads you back to the pot it came from. After
// dark the fire lights it from below. Feed the fire and fat round puffs go straight up besides.
const top = [1.9, room.ceiling + 1.4, -1.1]
const thread = 72
const crossing = 34 // seconds from the pot to nothing
const burst = 12
const life = 5

export function chimneySmoke(parent, { dark, lamp }) {
	const root = new THREE.Group()
	parent.add(root)
	const count = thread + burst
	const shape = new THREE.IcosahedronGeometry(1, 2)
	const warm = new THREE.InstancedBufferAttribute(new Float32Array(count), 1)
	shape.setAttribute('warm', warm)
	const paper = makeStyleMaterial('cream', { flat: true })
	const cream = new THREE.Color(PALETTE.cream)
	const tint = new THREE.ShaderMaterial({
		uniforms: { dark, lamp },
		transparent: true,
		depthWrite: false,
		blending: THREE.CustomBlending,
		blendSrc: THREE.DstColorFactor,
		blendDst: THREE.ZeroFactor,
		vertexShader: /* glsl */ `
			attribute float warm;
			varying float heat, up;
			void main() {
				heat = warm;
				up = normal.y;
				gl_Position = projectionMatrix * (modelViewMatrix * (instanceMatrix * vec4(position, 1.)));
			}`,
		fragmentShader: /* glsl */ `
			uniform float dark, lamp;
			varying float heat, up;
			void main() {
				vec3 day = mix(vec3(.8, .72, .82), vec3(1.), smoothstep(-.25, -.15, up));
				// Lit from below: warm under each puff, moonlit on top.
				float lit = step(up, 1.7 * heat - .75);
				vec3 night = mix(day, vec3(1.15, .56, .24) * (.45 + .55 * heat) * lamp, lit);
				gl_FragColor = vec4(mix(day, night, dark) / ${`vec3(${cream.toArray().map((n) => n.toFixed(4))})`}, 1.);
			}`,
	})
	const ink = new THREE.InstancedMesh(shape, paper, count)
	const wash = new THREE.InstancedMesh(shape, tint, count)
	wash.instanceMatrix = ink.instanceMatrix
	wash.layers.set(FORWARD_LAYER)
	wash.renderOrder = -5
	ink.frustumCulled = wash.frustumCulled = false
	root.add(ink, wash)

	// The mouth of the pot, red from the fire below.
	const mouth = new THREE.Mesh(
		new THREE.CircleGeometry(0.34, 16).rotateX(-Math.PI / 2),
		new THREE.MeshBasicMaterial(),
	)
	const halo = new THREE.MeshBasicMaterial({ color: 0, depthWrite: false })
	mouth.position.set(top[0], top[1] + 0.02, top[2])
	mouth.layers.set(FORWARD_LAYER)
	glows(mouth, '#ff8a30', { material: halo })
	root.add(mouth)

	const puffs = Array.from({ length: burst }, () => life)
	const at = new THREE.Matrix4()
	let next = 0
	let wait = 0
	const set = (i, x, y, z, s, heat) => {
		at.makeScale(s, s * 0.8, s).setPosition(top[0] + x, top[1] + y, top[2] + z)
		ink.setMatrixAt(i, at)
		warm.array[i] = heat
	}
	return {
		root,
		draw(t, dt, heat) {
			for (let i = 0; i < thread; i++) {
				const k = (t / crossing + i / thread) % 1
				const odd = Math.sin(i * 12.9)
				const stray = Math.sin(i * 7.7)
				// Up out of the pot, then over with the wind (+z here is west), curling as it goes.
				const over = 19 * k ** 1.35
				const curl = Math.sin(k * 11 - t * 0.12)
				// It leaves the pot in breaths, so it swells and thins along its length.
				const breath = 0.8 + 0.35 * Math.sin(i * 0.87) + 0.25 * odd
				const s = (0.26 + 1.1 * k ** 0.8) * breath * Math.min(1, k * 40, (1 - k) * 4)
				const loose = 0.12 + 0.75 * k
				set(
					i,
					0.9 * k * curl + loose * stray,
					14 * k ** 0.75 + 0.9 * k * curl + loose * 0.7 * odd,
					over + loose * 0.5 * Math.sin(i * 4.1),
					Math.max(s, 0),
					1 - 0.55 * k,
				)
			}
			wait -= dt
			if (heat > 0.12 && wait <= 0) {
				puffs[next] = 0
				next = (next + 1) % burst
				wait = 0.42 + 0.5 * (1 - heat)
			}
			for (let i = 0; i < burst; i++) {
				puffs[i] += dt
				const k = Math.min(1, puffs[i] / life)
				const odd = Math.sin(i * 7.3)
				const s = (0.9 + 0.25 * odd) * (0.45 + 1.3 * Math.min(1, k * 2)) * (1 - k ** 3)
				set(thread + i, odd * 0.9 * k, 11 * k - 2 * k * k, 1.6 * k * k, s, 1 - 0.4 * k)
			}
			ink.instanceMatrix.needsUpdate = warm.needsUpdate = true
			const fire = 0.55 + 0.05 * Math.sin(t * 4.3) + 0.4 * heat
			halo.color.set('#ff8a30').multiplyScalar(fire * Math.max(dark.value, heat * 0.5))
			mouth.material.color.set('#3a2230').lerp(new THREE.Color('#ff8a30'), dark.value * fire)
			mouth.material.color.multiplyScalar(lamp.value)
		},
		dispose() {
			mouth.clear()
			mouth.geometry.dispose()
			mouth.material.dispose()
			halo.dispose()
			ink.dispose()
			wash.dispose()
			shape.dispose()
			paper.dispose()
			tint.dispose()
		},
	}
}
