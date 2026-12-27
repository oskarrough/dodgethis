import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../stylepass.js'
import { PALETTE } from '../style.js'

const steps = 28
const wheat = '#fff0c9' // the diamonds
const { smoothstep, clamp } = THREE.MathUtils
const rippleTime = 0.75 // seconds for a tug to run down a tail and die away

// How hard a tug bends the cloth at `u`, from the knot at 0 to the hem at 1.
function ripple(age, u) {
	if (age <= 0 || age >= rippleTime) return 0
	const crest = u - 1.5 * age
	const strength = smoothstep(age, 0, 0.06) * (1 - smoothstep(age, 0.2, rippleTime))
	return smoothstep(u, 0, 0.12) * strength * Math.cos(12 * crest) * Math.exp(-25 * crest * crest)
}

// Vermilion belongs to this cloth, not the team-red palette. Print a dark
// selvedge on both faces and a lighter fold where the fabric turns into sun.
export function dye(light, ribbon, banded = false) {
	return new THREE.ShaderMaterial({
		side: THREE.DoubleSide,
		uniforms: {
			light,
			ink: { value: new THREE.Color(PALETTE.ink) },
			cream: { value: new THREE.Color(wheat) },
			sun: { value: new THREE.Color('#ff612f') },
			red: { value: new THREE.Color('#e23a1c') },
			shade: { value: new THREE.Color('#96233a') },
		},
		vertexShader: /* glsl */ `
			varying vec3 n;
			varying vec2 cloth;
			void main() {
				n = normalMatrix * normal;
				cloth = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 light, ink, cream, sun, red, shade;
			varying vec3 n;
			varying vec2 cloth;
			void main() {
				vec3 face = normalize(n) * (gl_FrontFacing ? 1. : -1.);
				float d = dot(face, light);
				vec3 color = d > .38 ? sun : d < -.26 ? shade : red;
				${
					banded
						? `// Broad cream diamonds down the middle, each with an ink outline.
				float saddle = abs(fract(cloth.y * 7.) - .5) + abs(cloth.x - .5) * .34;
				float soft = fwidth(saddle);
				color = mix(color, ink, 1. - smoothstep(.27, .27 + soft, saddle));
				color = mix(color, d < -.26 ? cream * .72 : cream, 1. - smoothstep(.19, .19 + soft, saddle));
				#ifdef SCARF_TAIL
				// Sun catches the raised selvedge. The weft wears pale there first.
				float rim = min(cloth.x, 1.-cloth.x);
				float pick = cloth.y*157. + .4*rim;
				float weave = 1.-smoothstep(.2,.52,fwidth(pick));
				float nap = weave*sin(pick*6.283);
				float lip = 1.-smoothstep(.075,.12,rim + .012*nap);
				color = mix(color, shade, .52*lip);
				color = mix(color, cream, lip*(.14+.06*nap) + .013*nap);
				// A pressed fold runs out from the knot through the diamonds.
				float fold = cloth.x-.49+.045*sin(cloth.y*18.);
				color *= .84 + .16*smoothstep(-.01,.04,fold) + .12*abs(fold);
				#endif`
						: ''
				}
				float edge = ${ribbon ? 'min(min(cloth.x, 1.-cloth.x), (1.-cloth.y)*12.)' : 'abs(face.z)'};
				float line = clamp(fwidth(edge), .015, .18);
				gl_FragColor = vec4(mix(ink, color, smoothstep(0.,line * 1.45,edge)),1.);
			}`,
	})
}

function sew(parent, geometry, material) {
	const mesh = new THREE.Mesh(geometry, material)
	mesh.layers.set(FORWARD_LAYER)
	parent.add(mesh)
	return mesh
}

// A blunt, sleepy snake's head of the same wool: round snout, two big eyes and a little forked
// tongue. It looks along +Z, crown up. Only campaign/creatures/scarf-snake.js wears it.
export function snakeHead(own, wool) {
	const head = new THREE.Group()
	const paint = (color) => own(new THREE.MeshBasicMaterial({ color }))
	const bead = (parent, geometry, material, x, y, z) => {
		const mesh = sew(parent, own(geometry), material)
		mesh.position.set(x, y, z)
		return mesh
	}
	const round = (geometry) => {
		geometry.deleteAttribute('normal')
		geometry.deleteAttribute('uv')
		const whole = mergeVertices(geometry)
		geometry.dispose()
		whole.computeVertexNormals()
		return whole
	}
	const detail = 6
	const skull = new THREE.IcosahedronGeometry(1, detail)
	const { position } = skull.attributes
	for (let i = 0; i < position.count; i++) {
		const z = position.getZ(i)
		position.setX(i, position.getX(i) * (z > 0 ? 1 - 0.28 * z * z : 1))
	}
	bead(head, round(skull.scale(0.15, 0.09, 0.19)), wool, 0, 0.02, 0.12)
	const white = paint(wheat),
		ink = paint(PALETTE.ink)
	const eyes = [-1, 1].map((s) => {
		const rim = bead(head, new THREE.IcosahedronGeometry(0.056, detail), ink, s * 0.09, 0.09, 0.148)
		const eye = bead(head, new THREE.IcosahedronGeometry(0.05, detail), white, s * 0.093, 0.1, 0.15)
		const pupil = bead(
			eye,
			new THREE.IcosahedronGeometry(0.031, detail),
			ink,
			s * 0.007,
			0.026,
			0.02,
		)
		// A heavy lid from behind keeps the look mild.
		const lid = bead(
			head,
			round(new THREE.IcosahedronGeometry(0.061, detail)),
			wool,
			s * 0.088,
			0.093,
			0.122,
		)
		return { rim, eye, pupil, lid }
	})
	const fork = new THREE.Shape()
	fork.moveTo(-0.012, 0)
	for (const [x, y] of [
		[-0.012, 0.07],
		[-0.045, 0.125],
		[0, 0.092],
		[0.045, 0.125],
		[0.012, 0.07],
		[0.012, 0],
	])
		fork.lineTo(x, y)
	const lick = paint('#96233a')
	lick.side = THREE.DoubleSide
	const tongue = bead(head, new THREE.ShapeGeometry(fork).rotateX(Math.PI / 2), lick, 0, 0.005, 0.3)
	return { head, eyes, tongue, ink }
}

// `part` draws the resting tails aside, so they frame the back instead of covering it, and `trim`
// shortens them. Behind a run they stream as they always did.
export function createScarf(root, coat, own, light, { part = 0, trim = 1, banded = false } = {}) {
	const wool = own(dye(light, false))
	const silk = own(dye(light, true, banded))
	silk.defines.SCARF_TAIL = 1
	const cloth = (parent, geometry, material) => sew(parent, own(geometry), material)
	const wrap = cloth(coat, new THREE.TorusGeometry(0.302, 0.077, 7, 18).rotateX(Math.PI / 2), wool)
	wrap.position.y = 0.205
	wrap.rotation.z = -0.084
	const knot = cloth(coat, new THREE.IcosahedronGeometry(0.104, 1), wool)
	knot.position.set(-0.063, 0.213, 0.341)
	knot.scale.set(1.34, 0.86, 0.93)
	const history = Array.from({ length: steps + 1 }, () => ({}))
	const start = new THREE.Vector3(),
		point = new THREE.Vector3(),
		tangent = new THREE.Vector3()
	const across = new THREE.Vector3(),
		normal = new THREE.Vector3(),
		edge = new THREE.Vector3()
	const up = new THREE.Vector3(0, 1, 0)

	function tail(side, length, width) {
		const geometry = new THREE.BufferGeometry()
		const pos = new THREE.BufferAttribute(new Float32Array(9 * (steps + 1)), 3).setUsage(
			THREE.DynamicDrawUsage,
		)
		const uv = [],
			indices = []
		for (let i = 0; i <= steps; i++) {
			for (let j = 0; j < 3; j++) {
				uv.push(j / 2, i / steps)
				if (i === steps || j === 2) continue
				const a = i * 3 + j
				indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
			}
		}
		geometry.setIndex(indices)
		geometry.setAttribute('position', pos)
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
		cloth(root, geometry, silk).frustumCulled = false
		const step = length / steps
		return (t, [x, y, z, yaw], float, floor, walls, tugs) => {
			const c = Math.cos(yaw),
				s = Math.sin(yaw)
			point.copy(start)
			point.x += side * 0.044
			tangent.set(side * 0.24, 0.12, 1).normalize()
			for (let i = 0; i <= steps; i++) {
				const u = i / steps
				// Cloth further down the tail follows an older bearing. Use a short
				// chord of the recorded path so a turn propagates as a wave, not a kink.
				const a = history[Math.max(0, i - 3)],
					b = history[i]
				const dx = b.x - a.x,
					dz = b.z - a.z
				const travel = Math.hypot(dx, dz)
				const wind = smoothstep(travel, 0, 0.39)
				const turn = b.yaw - yaw
				const lift = Math.max(float, wind, smoothstep(Math.abs(b.y - a.y), 0, 0.45))
				const wave = t * 7.3 - u * 9.5 + side * 0.84
				const aside = part * (1 - lift) * (1 - smoothstep(u, 0.2, 0.6))
				const fan = side * (0.25 + 0.16 * Math.sin(u * 5.7) + aside)
				const drag = 1.45 / Math.max(0.47, travel)
				const bend = Math.sin(turn) * 0.81 + Math.sin(wave) * (0.05 + 0.29 * lift)
				const fall = (1 - lift) * smoothstep(u, 0, 0.33)
				const pitch = clamp((b.y - a.y) * 1.75, -0.87, 0.88) * (1 - float) + float * 0.13
				const flap = Math.sin(wave + 1.4) * (0.055 + 0.33 * lift)
				edge.set(
					fan + bend + (dx * c - dz * s) * drag,
					pitch + flap - fall * 1.52,
					0.78 * Math.cos(turn) + (dx * s + dz * c) * drag,
				)
				for (const tug of tugs) {
					if (tug.side !== side) continue
					const bent = ripple(t - tug.at, u)
					edge.x += bent * (tug.x * c - tug.z * s)
					edge.y += bent * tug.y
					edge.z += bent * (tug.x * s + tug.z * c)
				}
				// Let a reversal peel the fabric around the shoulders, never through them.
				if (edge.z < 0 && point.z < 0.6 && Math.abs(point.x) < 0.51) {
					edge.x += side * (0.6 - point.z) * 2
					edge.z = Math.max(edge.z, 0.44 - point.z)
				}
				tangent.lerp(edge.normalize(), 0.42).normalize()
				if (tangent.y < 0 && point.y < floor + 0.19) {
					tangent.y *= smoothstep(point.y - floor, 0.04, 0.19)
					tangent.normalize()
				}
				if (i) point.addScaledVector(tangent, step)
				point.y = Math.max(point.y, floor + 0.042)
				// Slide along nearby slabs. All constraints act on this drawing only.
				for (const wall of walls) {
					if (y + point.y > wall.height || y + point.y < (wall.bottom ?? 0)) continue
					const wx = x + point.x * c + point.z * s - wall.x,
						wz = z - point.x * s + point.z * c - wall.z
					const px = wall.halfX + width - Math.abs(wx),
						pz = wall.halfZ + width - Math.abs(wz)
					if (px <= 0 || pz <= 0) continue
					const tx = px < pz ? Math.sign(wx) * px : 0,
						tz = px < pz ? 0 : Math.sign(wz) * pz
					point.x += tx * c - tz * s
					point.z += tx * s + tz * c
				}
				across.crossVectors(up, tangent).normalize()
				across.applyAxisAngle(tangent, side * 0.33 + Math.sin(wave * 0.66) * 0.59)
				normal.crossVectors(tangent, across)
				const half = width * (0.55 + 0.45 * smoothstep(u, 0, 0.13) - 0.25 * smoothstep(u, 0.82, 1))
				for (let j = -1; j <= 1; j++) {
					edge.copy(point).addScaledVector(across, j * half)
					if (!j) edge.addScaledVector(normal, 0.016)
					if (i === steps) edge.addScaledVector(tangent, j * side * 0.052)
					pos.setXYZ(3 * i + j + 1, edge.x, Math.max(floor + 0.014, edge.y), edge.z)
				}
			}
			pos.needsUpdate = true
			geometry.computeVertexNormals()
		}
	}
	const long = tail(-1, 2.52 * trim, 0.094),
		short = tail(1, 1.96 * trim, 0.082)
	const nearby = []
	// Each tug pulls one tail (`side` -1 or 1) from time `at`, along a world-space x, y, z.
	return (t, { p = [0, 0, 0, 0], playerAt, float = 0, floor = 0, walls = [], tugs = [] }) => {
		const [x, y, z, yaw] = p
		coat.parent.updateMatrix()
		start.copy(knot.position).applyMatrix4(coat.matrix).applyMatrix4(coat.parent.matrix)
		for (let i = 0; i <= steps; i++) {
			if (playerAt) playerAt(t - (0.84 * i) / steps, history[i])
			else Object.assign(history[i], { x, y, z, yaw })
		}
		nearby.length = 0
		for (const o of walls)
			if (
				Math.abs(o.x - x) < o.halfX + 3 &&
				Math.abs(o.z - z) < o.halfZ + 3 &&
				o.height > y - 2 &&
				(o.bottom ?? 0) < y + 3
			)
				nearby.push(o)
		long(t, p, float, floor, nearby, tugs)
		short(t, p, float, floor, nearby, tugs)
	}
}
