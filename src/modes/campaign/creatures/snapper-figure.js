import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { hex } from '../../../core/style.js'
import { glowMaterial } from '../../../core/marks.js'
import { snapperSize } from './snapper.js'

const sides = [-1, 1]
const { sin, cos, PI } = Math
const { smoothstep: ease } = THREE.MathUtils

// Paint on the actual skin. Even at full profile there isn't a separate
// eyebrow, pupil or eyelid to stand off the face.
function bloom(light, face = false) {
	return new THREE.ShaderMaterial({
		defines: { FACE: face },
		uniforms: { sun: light, acting: { value: new THREE.Vector4() }, hurt: { value: false } },
		vertexColors: true,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetUnits: -2,
		vertexShader: /* glsl */ `
			varying vec3 dye, n, eye, p;
			void main() {
				vec4 mvPosition = modelViewMatrix * vec4(position,1.);
				eye = -mvPosition.xyz;
				dye = color;
				p = position;
				n = normalMatrix * normal;
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			varying vec3 dye,n,eye,p;
			uniform vec3 sun;
			uniform bool hurt;
			uniform vec4 acting; // blink, astonishment, glance, frown
			void main() {
				vec3 N=normalize(n), V=normalize(eye);
				float warm=smoothstep(-.4,.75,dot(N,sun));
				vec3 color=dye*mix(vec3(.64,.48,.54),vec3(1.,.98,.93),warm);
				float glint=smoothstep(.954,.967,dot(reflect(-V,N),sun));
				color+=glint*vec3(.16,.095,.06);
				float alpha=.92*smoothstep(.04,.31,dot(N,V));
				#ifdef FACE
					if (hurt) {
						float bruise=smoothstep(.04,.18,p.x+.32*p.y);
						color=mix(color,vec3(.36,.055,.15)*color.r,bruise);
					}
					float shock=acting.y;
					vec2 q=vec2(abs(p.x)-.245, p.y-.395-.31*(p.z-.496));
					float aa=clamp(fwidth(q.x)*.5,.002,.025);
					vec2 lid=q;
					lid.y/=(1.-.91*acting.x);
					float iris=length(lid)-.079-.03*shock;
					lid.x+=.009-sign(p.x)*acting.z*.044;
					float pupil=length(lid)-.059+.023*shock;
					float lift=.079+.089*shock-.021*acting.w;
					float brow=q.y-lift-q.x*(.31+.22*acting.w-.46*shock)+q.x*q.x*.92;
					float stroke=length(vec2(max(0.,abs(q.x)-.096),brow))-.03+.054*q.x;
					float mask=(1.-smoothstep(-aa,aa,min(iris,stroke)))*smoothstep(.29,.326,min(p.y,p.z));
					vec3 ink=vec3(.013,.032,.066);
					vec3 white=vec3(1.,.93,.77);
					color=mix(color,mix(ink,white,smoothstep(-aa,aa,min(min(pupil,stroke),-iris-.009))),mask);
					alpha=mix(alpha,1.,mask);
				#endif
				gl_FragColor=vec4(color,alpha);
			}`,
	})
}

// A sweep around the two leaf margins. Each wave is a lobe of the trap;
// the same curve beds the teeth all the way round to the corners.
const hinge = 0.52
function rim(a, top) {
	const c = cos(a),
		s = sin(a),
		front = ease(c, -0.7, 0.84)
	const fold = cos((top ? 8 : 7) * a + (top ? 0.45 : 1.6))
	const edge = 1 + 0.061 * fold + 0.028 * sin(3 * a)
	const y = 0.021 + front * (top ? 0.214 : 0.163) + (0.016 + 0.023 * front) * fold + 0.021 * s
	return { x: 0.647 * s * edge, z: 0.048 + 0.578 * c * edge, y: top ? y : -y }
}

// The upper leaf has a pronounced midrib, the lower one is a shallow scoop.
// Turn both inside out at the lip, from burnt red in the throat to apricot.
function blade(top) {
	const points = [],
		colors = [],
		faces = []
	const rings = top
		? [
				[0, 0.17, '#42132d'],
				[0.61, 0.14, '#74203a'],
				[0.9, 0.015, '#bc3a32'],
				[0.985, -0.015, '#ffb35a'],
				[1, 0.021, '#ff9329'],
				[0.93, 0.106, '#ed5c1e'],
				[0.82, 0.24, '#fa781d'],
				[0.62, 0.39, '#ff9830'],
				[0.37, 0.526, '#ffb444'],
				[0.16, 0.612, '#d95129'],
				[0, 0.585, '#af3b22'],
			]
		: [
				[0, 0.19, '#47172d'],
				[0.62, 0.128, '#932539'],
				[0.87, 0.024, '#cb4733'],
				[0.982, -0.019, '#ffbe77'],
				[1, 0.023, '#ff8b21'],
				[0.88, 0.128, '#ed6120'],
				[0.62, 0.254, '#ff9953'],
				[0.3, 0.383, '#ffbc7b'],
				[0, 0.432, '#ffca90'],
			]
	const count = 48
	for (const [r, h, hex] of rings) {
		const start = points.length / 3,
			tint = new THREE.Color(hex)
		for (let i = 0; i < count; i++) {
			const a = (2 * PI * i) / count
			const lip = rim(a, top)
			const ridge = cos(a * 3 + 0.4) * 0.042 * sin(PI * r)
			const y = lip.y * r + (top ? 1 : -1) * (h + ridge)
			points.push(lip.x * r, y, lip.z * r - (top ? 0.09 : 0.015) * (1 - r))
			colors.push(tint.r, tint.g, tint.b)
			if (start) {
				const j = start + i,
					k = start + ((i + 1) % count)
				faces.push(j - count, k - count, j, j, k - count, k)
			}
		}
	}
	const geo = new THREE.BufferGeometry()
	geo.setIndex(top ? faces : faces.reverse())
	geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
	geo.computeVertexNormals()
	return geo
}

function teeth(top, lost = []) {
	// The two broad front teeth close between smaller, offset ones below.
	const angles = top
		? [-1.53, -1.23, -0.94, -0.6, -0.2, 0.22, 0.59, 0.9, 1.2, 1.56]
		: [-1.39, -1.07, -0.74, -0.37, 0.025, 0.42, 0.8, 1.14, 1.45]
	return mergeGeometries(
		angles
			.map((a, i) => {
				const { x, y, z } = rim(a, top)
				const size = 1 - (0.45 * Math.abs(a)) / 1.6
				const w = (top ? 0.247 : 0.216) * size
				const h = Math.abs(y) + 0.026 + 0.03 * sin(i * 2.7)
				const g = new RoundedBoxGeometry(w, h, 0.116, 1, 0.028)
				const p = g.attributes.position
				for (let j = 0; j < p.count; j++) {
					const tip = 0.5 - ((top ? 1 : -1) * p.getY(j)) / h
					p.setX(j, p.getX(j) * (1 - tip * (0.43 - 0.29 * size)))
				}
				return g
					.rotateZ(0.123 * sin(i * 2 + 0.3))
					.rotateY(a)
					.translate(0.943 * x, y + (top ? 1 : -1) * (0.055 - h / 2), 0.966 * z)
			})
			.filter((_, i) => !lost.includes(i)),
	)
}

// A short, concave fold across the back, not a solid core. Its upper and
// lower edges travel with the palate so light can get between the teeth.
function throat(painted, parent, dark) {
	const web = new THREE.PlaneGeometry(1, 1, 16, 2)
	const { position: p } = web.attributes
	const colors = []
	for (let j = 0; j < p.count; j++) {
		const tone = Math.abs(p.getX(j))
		colors.push(0.052 + 0.27 * tone * tone, 0.006, 0.02 + 0.022 * tone)
	}
	web.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
	p.setUsage(THREE.DynamicDrawUsage)
	const fold = painted(parent, web, dark)
	fold.frustumCulled = fold.children[0].frustumCulled = false
	const v = new THREE.Vector3()
	return (crown, chin) => {
		for (let i = 0; i <= 16; i++) {
			const x = (i - 8) / 8,
				z = -0.36 + 0.56 * x * x
			v.set(x * 0.498, 0.242, z).applyMatrix4(crown.matrix)
			p.setXYZ(i, v.x, v.y, v.z)
			p.setXYZ(i + 17, x * 0.495, 0, z - 0.045)
			v.set(x * 0.498, -0.216, z).applyMatrix4(chin.matrix)
			p.setXYZ(i + 34, v.x, v.y, v.z)
		}
		web.computeVertexNormals()
		p.needsUpdate = true
	}
}

// A folded plum leaf. The two planes meet at a light ridge and taper back
// to the same point, so the tuft still has weight when seen edge on.
function leaf() {
	const blade = new THREE.LatheGeometry(
		[
			[0, 0],
			[0.045, 0.074],
			[0.17, 0.23],
			[0.151, 0.36],
			[0.076, 0.465],
			[0, 0.55],
		].map(([r, y]) => new THREE.Vector2(r, y)),
		6,
	)
	const p = blade.attributes.position,
		colors = []
	const dark = new THREE.Color('#492439'),
		plum = new THREE.Color('#b75274')
	const tint = dark.clone()
	for (let i = 0; i < p.count; i++) {
		const x = p.getX(i),
			y = p.getY(i),
			z = p.getZ(i)
		p.setXYZ(i, x, y, z * 0.36 - y * y * 0.85)
		tint.copy(dark).lerp(plum, ease(y, 0.05, 0.54) * (0.62 + 0.38 * Number(x > 0)))
		colors.push(tint.r, tint.g, tint.b)
	}
	blade.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
	blade.computeVertexNormals()
	return blade
}

// Two folded legs, with the shins and six curling toes swept into one skin.
function roots(runner, painted, orange) {
	const apron = new THREE.SphereGeometry(1, 20, 14)
	const colors = [],
		tint = new THREE.Color(),
		high = new THREE.Color('#ffcf83')
	const vertices = apron.attributes.position
	for (let i = 0; i < vertices.count; i++) {
		tint.set('#ec893c').lerp(high, ease(vertices.getY(i), -0.86, 0.9))
		colors.push(tint.r, tint.g, tint.b)
	}
	apron.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
	const belly = painted(runner, apron, orange)
	const steps = 8,
		facets = 7,
		count = 8 * (steps + 1) * facets
	const skin = new THREE.BufferGeometry()
	const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
		THREE.DynamicDrawUsage,
	)
	const normals = positions.clone()
	const faces = []
	for (let i = 0; i < count; i += facets) {
		if (i % ((steps + 1) * facets) === 0) continue
		for (let j = 0; j < facets; j++) {
			const a = i + j,
				b = i + ((j + 1) % facets)
			faces.push(a - facets, b - facets, a, a, b - facets, b)
		}
	}
	skin.setIndex(faces)
	skin.setAttribute('position', positions)
	skin.setAttribute('normal', normals)
	const dye = new Float32Array(count * 3)
	const toe = new THREE.Color('#6e2632')
	for (let i = 0; i < count; i++) {
		const ring = Math.floor(i / facets) % (4 * (steps + 1))
		const t = ring <= steps ? (0.72 * ring) / steps : 0.72 + (0.28 * (ring % (steps + 1))) / steps
		tint
			.set('#f58624')
			.lerp(toe, t)
			.toArray(dye, 3 * i)
	}
	skin.setAttribute('color', new THREE.BufferAttribute(dye, 3))
	const legs = painted(runner, skin, orange)
	legs.frustumCulled = legs.children[0].frustumCulled = false
	const vec = () => new THREE.Vector3()
	const path = Array.from({ length: steps + 1 }, vec)
	const widths = [0.125, 0.14, 0.126, 0.115, 0.094, 0.078, 0.084, 0.07, 0.074]
	const tangent = vec(),
		across = vec(),
		front = vec(),
		n = vec(),
		axis = vec()
	const ankle = vec()
	function sweep(which, angle, stem) {
		axis.set(cos(angle), 0, -sin(angle))
		for (let i = 0; i <= steps; i++) {
			const t = i / steps,
				p = path[i]
			tangent.subVectors(path[Math.min(steps, i + 1)], path[Math.max(0, i - 1)]).normalize()
			front.crossVectors(tangent, axis).normalize()
			across.crossVectors(front, tangent)
			const r = stem ? widths[i] : 0.074 * (1 - t * t) + 0.002
			for (let j = 0; j < facets; j++) {
				const a = (2 * PI * j) / facets
				n.copy(across).multiplyScalar(cos(a)).addScaledVector(front, sin(a))
				const k = (which * (steps + 1) + i) * facets + j
				positions.setXYZ(k, p.x + n.x * r, p.y + n.y * r, p.z + n.z * r)
				normals.setXYZ(k, n.x, n.y, n.z)
			}
		}
	}
	return (fruit, joint, stride, run, coil, chomp, slide, trip, gape) => {
		const hip = fruit.position
		// Keep the belly inside the round target, even on the way up. It flattens as he lands.
		const bottom = Math.max(0.06, hip.y - 0.64)
		const top = path[0].set(0, -0.25 - 0.06 * gape, 0.24).applyMatrix4(joint).y
		const depth = (top - bottom) / 2
		belly.visible = depth > 0.04
		belly.position.set(0, bottom + depth, -0.02)
		belly.scale.set(0.44, Math.max(0.04, depth), 0.39)
		for (const [i, s] of sides.entries()) {
			const swing = s * sin(stride) * run
			const tuck = Math.abs(swing) * (0.5 - 0.45 * s * cos(stride))
			const x = s * (0.46 + 0.07 * coil + 0.12 * slide - 0.07 * tuck)
			const z = 0.13 + 0.06 * s - 0.46 * swing + 0.28 * s * chomp + 0.4 * slide - 0.25 * trip
			const y = 0.08 + 0.33 * tuck + 0.15 * chomp + 0.28 * trip
			ankle.set(x, y, z)
			// The knee comes forward beside the belly, the heel folds back behind it.
			// Both hang from the underside of his chin, clear of an open mouth, and the lower he sits
			// the wider his knees go.
			path[0].set(s * 0.34, -0.22 - 0.2 * gape, -0.2).applyMatrix4(joint)
			path[0].x /= TRIM
			path[0].z /= TRIM
			const height = Math.max(0.25, path[0].y + 0.22 - y)
			const low = 1 - ease(height, 0.4, 0.8)
			path[3].set(
				s * (0.63 + 0.07 * coil + 0.26 * low),
				y + height * (0.43 - 0.16 * low),
				0.17 + z * 0.36,
			)
			path[6].set(s * 0.46, y + height * 0.16, z - 0.32)
			path[8].copy(ankle)
			for (const j of [0, 3]) {
				path[j + 1].lerpVectors(path[j], path[j + 3], 0.45)
				path[j + 2].lerpVectors(path[j], path[j + 3], 0.81)
			}
			path[7].lerpVectors(path[6], ankle, 0.52)
			path[3].lerp(path[2], 0.12).lerp(path[4], 0.08)
			path[6].lerp(path[5], 0.15).lerp(path[7], 0.1)
			sweep(i * 4, 0, true)
			// The trailing foot folds almost shut. Throw it out in front, then
			// unroll the three ends in succession and spread them over the stone.
			for (let j = -1; j <= 1; j++) {
				const fold = ease(tuck, 0.08 + 0.08 * j, 0.74 + 0.09 * j)
				const a = j * (0.81 - 0.48 * fold) + 0.13 * s + 0.18 * s * slide
				const length = (j === 0 ? 0.32 : 0.27) / steps
				const pitch = -0.39 - 0.35 * swing + 0.63 * slide + 0.34 * s * chomp
				path[0].copy(ankle)
				for (let k = 1; k <= steps; k++) {
					const u = k / steps
					const curl = pitch + u * (0.5 - 2.67 * fold + 0.66 * slide) + 0.31 * u ** 4
					const d = length * cos(curl),
						p = path[k - 1]
					path[k].set(
						p.x + sin(a) * d,
						Math.max(0.08 - 0.055 * u * u, p.y + length * sin(curl)),
						p.z + cos(a) * d,
					)
				}
				sweep(i * 4 + 2 + j, a, false)
			}
		}
		positions.needsUpdate = normals.needsUpdate = true
	}
}

// His weight (snapper-weight.js), for one who has none.
const light = {
	go: 1,
	stepping: 0,
	twist: 0,
	bank: 0,
	pitch: 0,
	back: 0,
	sink: 0,
	squash: 0,
	gape: 0,
	glare: 0,
}

// What he does with himself outside a fight, on top of the pose, all of it optional in `whip`: `turn` and
// `dip` point the whole head, in radians, `gape` holds the jaws that far open, `heels` digs the feet in
// ahead of him, `pull` draws him out by the teeth and `scowl` is only the brows.
const KNOCKED = [4, 5, 3, 6, 2, 7, 1, 8] // his upper teeth, in the order the walls have them
const idle = { turn: 0, dip: 0, gape: null, heels: 0, pull: 0, scowl: 0 }

// The World uses the pose of his jaws to carry your ball. Trim the figure
// around the front teeth, without moving that grip or the tips of his toes off the ground.
const SIZE = 0.9 * snapperSize,
	REACH = 1.15 / SIZE - 0.877,
	TRIM = 0.91,
	GRIP = new THREE.Vector3(0, 0.02, 0.6)

export function snapperFigure(index = 0) {
	const root = new THREE.Group(),
		runner = new THREE.Group(),
		fruit = new THREE.Group(),
		head = new THREE.Group(),
		legs = new THREE.Group()
	root.add(runner)
	runner.add(fruit, legs)
	legs.scale.set(TRIM, 1, TRIM)
	fruit.add(head)
	head.scale.setScalar(TRIM)
	head.position.copy(GRIP).multiplyScalar(1 - TRIM)
	const resources = new Set()
	function add(parent, geo, material) {
		resources.add(geo)
		resources.add(material)
		const mesh = new THREE.Mesh(geo, material)
		parent.add(mesh)
		return mesh
	}
	const orange = makeStyleMaterial('portalSpicy'),
		dark = makeStyleMaterial('hole', { flat: true, side: THREE.DoubleSide })
	const ivory = makeStyleMaterial('cream'),
		ink = makeStyleMaterial('ink', { flat: true })
	const wash = bloom(orange.uniforms.uLightDir),
		face = bloom(orange.uniforms.uLightDir, true)
	function painted(parent, geo, mat, paint = wash) {
		const piece = add(parent, geo, mat)
		add(piece, geo, paint).layers.set(FORWARD_LAYER)
		return piece
	}
	const shadow = add(
		root,
		new THREE.CircleGeometry(1, 20).rotateX(-PI / 2),
		glowMaterial(hex('ink'), 0.29),
	)
	shadow.layers.set(FORWARD_LAYER)
	shadow.position.y = 0.024
	let whole, gapped, bare
	// The way he is about to come (`shadows`), as his shadow running ahead of him.
	const path = add(
		root,
		new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5),
		glowMaterial(hex('ink'), 0.34),
	)
	path.layers.set(FORWARD_LAYER)
	path.position.set(0, 0.02, 0.3)
	path.visible = false
	const poorer = [] // his upper row with one tooth gone, then two and so on
	const [crown, chin] = [true, false].map((top) => {
		const jaw = new THREE.Group()
		head.add(jaw)
		painted(jaw, blade(top), orange, top ? face : wash)
		const row = add(jaw, teeth(top), ivory)
		// The first blow that does not finish him costs him his two front teeth, so that he is
		// plainly the same Snapper, hurt, and not yet beaten.
		if (top) {
			whole = row
			gapped = add(jaw, teeth(true, [4, 5]), ivory)
			gapped.visible = false
			// Beaten at the wall, he has lost five.
			bare = add(jaw, teeth(true, [2, 3, 4, 5, 6]), ivory)
			bare.visible = false
		}
		return jaw
	})
	const open = throat(painted, head, dark)
	const sprout = leaf()
	const leaves = sides.map((s) => {
		const leaf = painted(crown, sprout, ink)
		leaf.position.set(0.03 * s, 0.527, -0.091)
		leaf.scale.setScalar(s === 1 ? 0.79 : 1)
		return leaf
	})
	const hingeBud = add(head, new THREE.SphereGeometry(1, 12, 8), makeStyleMaterial('leafDeep'))
	hingeBud.scale.set(0.286, 0.162, 0.126)
	hingeBud.position.set(0, 0, -hinge)
	const tongue = add(
		chin,
		new THREE.SphereGeometry(1, 16, 10).scale(0.142, 0.066, 0.235).translate(0, 0, 0.18),
		makeStyleMaterial('terracotta'),
	)
	tongue.position.set(-0.094, -0.166, 0.164)
	const step = roots(legs, painted, orange)
	head.updateMatrix()
	const joint = new THREE.Matrix4() // of his chin, where his legs hang
	function pivot(jaw, a) {
		jaw.rotation.x = a
		jaw.position.set(0, -hinge * sin(a), hinge * (cos(a) - 1))
		jaw.updateMatrix()
	}
	const phase = index * 2.39
	let gummy = false
	return {
		root,
		// His front teeth are gone for good.
		gums(on) {
			gummy = on
		},
		// The world place between his front teeth, as last drawn.
		bite(at) {
			fruit.updateWorldMatrix(true, false)
			return at.copy(GRIP).applyMatrix4(fruit.matrixWorld)
		},
		draw(pose, t) {
			const {
				stride,
				center,
				coil,
				chomp,
				skid,
				hurt = false,
				deathAge,
				dizzy = -1,
				rouse = 0,
				spied = -1,
				lane,
				aim = 0,
				lost = 0,
				agape = 0,
				weight = light,
			} = pose
			let { whip } = pose
			// Dropped back from the wall, he sits and sways until he comes to.
			const sat = ease(dizzy, 0.36, 0.72) * (1 - rouse)
			// Then he sees his tooth in your glove. He stops dead, sits up with his leaves on end and his
			// mouth shut over the gap, and looks at it. Only then does his jaw drop.
			const seen = spied < 0 ? 0 : sat * ease(spied, -0.01, 0.06) * (1 - ease(spied, 1, 1.3))
			const sunk = seen * ease(spied, 0.42, 0.54)
			if (dizzy >= 0) {
				const sway = sat * sin(5.2 * dizzy) * (1 - seen)
				whip = {
					x: 0.5 * sway,
					z: 1,
					bend: 0.5 * sat * (1 - seen) - 0.16 * (seen - sunk) + 0.3 * sunk,
					late: 0.12 * sway,
					askew: 0.3 * sway,
					wince: 1 - ease(dizzy, 0.3, 0.42),
					daze: sat,
					gape: 0.5 * sat * (1 - seen) + chomp * 0.1 + 0.9 * sunk,
					turn: 0.12 * sway - 0.28 * seen,
					dip: 0.1 * seen,
				}
			}
			const age = deathAge ?? 0
			const { turn, dip, gape: held, heels, pull, scowl } = whip ? { ...idle, ...whip } : idle
			runner.visible = age < 0.64
			shadow.visible = age < 0.49
			if (!runner.visible) return
			// The first body blow plucks one leaf and bruises the skin beneath it.
			leaves[1].visible = !hurt
			path.visible = !!lane && lane.dark > 0
			path.rotation.y = aim
			if (path.visible) path.scale.set(1.15 * lane.dark, 1, Math.max(0.1, lane.length * lane.dark))
			const gone = Math.min(lost, KNOCKED.length)
			bare.visible = gummy
			whole.visible = !hurt && !gummy && !gone
			gapped.visible = hurt && !gummy && !gone
			if (gone && !poorer[gone])
				poorer[gone] = add(crown, teeth(true, KNOCKED.slice(0, gone)), ivory)
			for (const [i, row] of poorer.entries()) if (row) row.visible = !gummy && i === gone
			face.uniforms.hurt.value = hurt
			// A plucked fruit folds, rebounds once and tumbles out of the court.
			const u = age / 0.64,
				out = ease(u, 0.1, 1),
				pop = sin(PI * ease(u, 0, 0.74))
			runner.position.set(0, 1.95 * pop + out, -2.6 * out - 0.5 * sat)
			runner.rotation.set(-out * PI * 1.6, sat * (pose.turn ?? 0), out * 0.75)
			runner.scale.setScalar(SIZE * (1 - out))
			const stop = skid > 0 ? 1 - ease(skid, 0.35, 0.55) : 0
			const slide = Math.max(stop * ease(skid, 0.01, 0.15), heels)
			const clack = stop * sin(PI * ease(skid, 0.018, 0.12))
			const free = (1 - coil) * (1 - chomp) * (1 - stop) * (1 - heels)
			const run = free * Math.max(weight.go, 0.55 * weight.stepping)
			const hop = Math.abs(sin(stride)) * run
			const lean = cos(stride) * run
			// A bad landing carries the chin nearly to the flags. Pick by the instant
			// the skid started, not by the number of frames since it happened.
			const stumble = sin((t - age - skid) * 3.1 + phase) > 0.12 ? 1 : 0.24
			const trip = stumble * stop * sin(PI * ease(skid, 0.04, 0.325)) ** 2
			const lick =
				ease(sin(t * 5.7 + phase), 0.62, 1) * run + stop * sin(PI * ease(skid, 0.17, 0.43))
			const gape = Math.min(
				1,
				held ??
					(0.046 + 0.157 * hop) * run +
						0.28 * coil +
						0.55 * agape +
						chomp +
						pop * 0.4 +
						0.22 * lick +
						weight.gape,
			)
			const squeeze = 0.12 * coil + 0.17 * clack + 0.07 * (1 - hop) * run + weight.squash
			// Stretch around the rear hinge. At full gape the tooth tips travel
			// 1.15 m past the feet, just as on the swept bite sphere.
			fruit.position.set(0.05 * lean, (center - 0.28 * trip) / SIZE, 0.088 * coil + REACH * chomp)
			fruit.rotation.set(0.84 * trip - 0.18 * slide, 0.034 * lean, -0.114 * lean + 0.13 * slide)
			fruit.scale.set(1 + 0.55 * squeeze, 1 - squeeze, 1 + 0.446 * chomp)
			fruit.position.y -= weight.sink / SIZE
			fruit.position.z += weight.back / SIZE
			fruit.rotation.x += weight.pitch
			fruit.rotation.y += weight.twist
			fruit.rotation.z += weight.bank
			if (whip) {
				const { x, z, bend, askew } = whip
				const squat = bend > 0 ? bend : 0.6 * bend
				fruit.position.x += 0.3 * x * bend + 0.12 * askew
				fruit.position.y -= 0.3 * squat
				fruit.position.z += 0.3 * z * bend
				fruit.rotation.x += 0.75 * z * bend
				fruit.rotation.z -= 0.75 * x * bend + 0.65 * askew
				fruit.scale.x *= 1 + 0.32 * squat
				fruit.scale.y *= 1 - 0.36 * squat
				fruit.rotation.x += dip
				fruit.rotation.y += turn
				fruit.position.z += 0.16 * pull
				fruit.scale.z *= 1 + 0.3 * pull
			}
			fruit.updateMatrix()
			pivot(crown, -0.319 * gape + weight.glare)
			pivot(chin, 0.361 * gape + 0.6 * weight.glare)
			open(crown, chin)
			joint.copy(chin.matrix).premultiply(head.matrix).premultiply(fruit.matrix)
			step(fruit, joint, stride, run, coil, chomp, slide, trip, gape)
			shadow.scale
				.set(0.61, 1, 0.55)
				.multiplyScalar(SIZE * TRIM * (1 - 0.22 * hop) * (1 - ease(age, 0.04, 0.49)))
			const blink = ease(sin(t * 2.7 + phase), 0.993, 1) * run * (1 - seen)
			const shock = stop * ease(skid, 0.057, 0.118)
			face.uniforms.acting.value.set(
				Math.max(blink, clack, 0.92 * trip, whip?.wince ?? 0),
				Math.max(shock, whip?.daze ?? 0),
				shock * ease(skid, 0.18, 0.26) - 1.4 * seen,
				Math.max(coil, scowl),
			)
			tongue.rotation.set(-0.31 * gape - 0.31 * lick, -0.18 + 0.25 * lick, 0)
			tongue.scale.z = 0.53 + 0.48 * gape + 0.64 * lick
			for (const [i, s] of sides.entries()) {
				const lag = Math.max(0, skid - 0.03 - 0.044 * i)
				const flap = stop * sin(32 * lag) * Math.exp(-lag * 5)
				leaves[i].rotation.set(
					0.18 -
						0.9 * weight.pitch -
						0.47 * chomp +
						0.25 * sin(2 * stride - 0.72 * i) * run +
						1.32 * flap -
						0.66 * trip,
					0.28 * s,
					-s * (0.55 + 0.21 * i + 0.43 * coil + 0.32 * flap + 0.65 * pop),
				)
				if (whip) {
					leaves[i].rotation.x -= 1.5 * whip.z * whip.late
					leaves[i].rotation.z += 1.5 * whip.x * whip.late + s * 1.1 * whip.late + 0.9 * whip.askew
				}
				// On end while he stares, then flat out to either side.
				leaves[i].rotation.x -= 0.15 * seen
				leaves[i].rotation.z += s * (0.55 * (seen - sunk) - 0.75 * sunk)
			}
		},
		dispose() {
			root.removeFromParent()
			for (const thing of resources) thing.dispose()
		},
	}
}
