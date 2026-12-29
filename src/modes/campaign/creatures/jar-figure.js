import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { precisionZones } from '../sim.js'
import T from '../tune.js'
import { jarFace } from './jar-face.js'
import { tipOver } from './tip-over.js'

// A jar you can read from the floor: a faceted clay belly in three staves, a rolled lip, a dark mouth,
// and two small eyes under an ink brow on the side that faces you (+z). Tinaja is fat and low;
// Botijo is thin and tall, with the spout he spits from and a ring handle. `crack(k)` splits the
// staves outward and lays them down, from whole (0) to lying in pieces (1).
const STAVES = 3
const SIDES = 10

// The ink pass still draws the whole pot. Both firings share its light and
// leave the outside edge clear so the silhouette survives even the palest glaze.
function firing(id, light) {
	return new THREE.ShaderMaterial({
		defines: { BOTIJO: id === 'botijo' },
		uniforms: { uLightDir: light },
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetUnits: -1,
		vertexShader: /* glsl */ `
			varying vec3 p, n, eye;
			void main() {
				p = position;
				n = normalMatrix * normal;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
				eye = -mvPosition.xyz;
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 uLightDir;
			varying vec3 p, n, eye;
			void main() {
				vec3 N = normalize(n), V = normalize(eye);
				float sun = smoothstep(-.4,.85,dot(N,uLightDir));
				float inkEdge = smoothstep(.02,.3,dot(N,V));
				// The slip ran down the pot in slow lobes. The last of it gathered
				// above the wiped foot; a second pool sits in the turn of the neck.
				float run = sin(6. * p.x + 3. * p.z + p.y) + .42 * sin(13. * p.z - 10. * p.x);
				float height = p.y + .039 * run;
				#ifdef BOTIJO
					float cover = smoothstep(.16,.19,height);
					vec3 glaze = mix(vec3(.032,.086,.205), vec3(.225,.432,.615), sun);
					glaze *= .42 + .58 * smoothstep(.34,.74,height + .045 * run);
					glaze += vec3(.062,.09,.085) * smoothstep(.55,1.35,run) * smoothstep(.22,.62,height);
					float collar = 1.86;
				#else
					float cover = 1.;
					vec3 glaze = mix(vec3(.035,.123,.14), vec3(.185,.395,.395), sun);
					vec3 milk = vec3(.57,.81,.82) * (.79 + .21 * sun);
					glaze = mix(milk, glaze, smoothstep(.07,1.13,height));
					glaze = mix(vec3(.44,.31,.204), glaze, smoothstep(.075,.21,p.y + .018 * run));
					glaze += vec3(.15,.128,.071) * smoothstep(1.91,1.96,p.y);
					float collar = 1.57;
				#endif
				float pool = 1. - smoothstep(.005,.095,abs(p.y - collar + .012 * run));
				glaze *= 1. + .055 * run - .36 * pool;

				// A broad window in the glaze and a smaller light beside it. The
				// reflections bend a little where the potter's fingers turned the clay.
				vec3 ray = reflect(-V,N);
				ray.y += .017 * sin(48. * p.y + run);
				ray.x += .018 * sin(36. * p.x + 23. * p.z);
				vec3 d = abs(ray - uLightDir);
				float pane = max(d.x, max(d.y, d.z));
				float gleam = .24 * (1. - smoothstep(.09,.34,pane)) + .74 * (1. - smoothstep(.09,.16,pane));
				float spark = distance(ray, normalize(uLightDir + vec3(.48,-.17,.2)));
				gleam += .73 * (1. - smoothstep(.035,.094,spark));
				gl_FragColor = vec4(glaze + vec3(.94,.99,1.) * gleam, .91 * cover * inkEdge);
			}`,
	})
}

// Pull the right two facets of Botijo's shoulder out to the spout. Starting on
// the existing rings with their own tangents keeps the glaze continuous at the root.
function pullSpout(surface, body, frame) {
	const stride = body.length
	const low = body.findIndex((p) => p.y >= 1.56)
	const high = body.findIndex((p) => p.y >= 1.9)
	const middle = (Math.floor(surface.parameters.segments) - 1) * stride
	const edge = [middle + low]
	for (let i = low; i <= high; i++) edge.push(middle + stride + i)
	edge.push(middle + high)
	for (let i = high; i >= low; i--) edge.push(middle - stride + i)
	const index = Array.from(surface.index.array)
	for (const column of [middle, middle - stride]) {
		const first = column - column / stride + low
		index.splice(first * 6, (high - low) * 6)
	}
	const { position, normal } = surface.attributes
	const points = Array.from(position.array)
	const centre = new THREE.Vector3().fromBufferAttribute(
		position,
		middle + Math.floor((high + low) / 2),
	)
	const paths = edge.map((j, i) => {
		const a = new THREE.Vector3().fromBufferAttribute(position, j)
		const n = new THREE.Vector3().fromBufferAttribute(normal, j)
		const b = centre.clone().sub(a).projectOnPlane(n).multiplyScalar(0.38).add(a)
		const angle = (i * 2 * Math.PI) / edge.length
		const at = (r, y) =>
			new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r).applyMatrix4(frame)
		return new THREE.CubicBezierCurve3(
			a,
			b,
			at(T.spout.radius + 0.016, -0.19),
			at(T.spout.radius, -0.014),
		)
	})
	let previous = edge
	for (let step = 1; step <= 7; step++) {
		const ring = paths.map((path) => points.push(...path.getPoint(step / 7).toArray()) / 3 - 1)
		for (let i = 0; i < ring.length; i++) {
			const j = (i + 1) % ring.length
			index.push(previous[i], previous[j], ring[i], ring[i], previous[j], ring[j])
		}
		previous = ring
	}
	surface.setIndex(index)
	surface.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	surface.setAttribute(
		'uv',
		new THREE.BufferAttribute(new Float32Array((points.length / 3) * 2), 2),
	)
	surface.deleteAttribute('normal')
	surface.computeVertexNormals()
	// Keep the turned normals everywhere but the newly drawn clay.
	surface.attributes.normal.array.set(normal.array)
	return edge.length
}

// Draw once per shape. Each split is a taper cut into the same chip, with a
// narrow broken edge on the light side. The print goes on the actual front stave.
const prints = new Map()
function chipPrint(id) {
	if (prints.has(id)) return prints.get(id)
	const canvas = document.createElement('canvas')
	canvas.width = 512
	canvas.height = 384
	const g = canvas.getContext('2d')
	g.scale(2, 2)
	const tall = id === 'botijo'
	const cuts = new Path2D(
		tall
			? `
		M108 86 L92 67 96 53 73 32 101 50 99 64 118 79 Z
		M113 83 L145 71 153 54 174 51 185 31 177 54 156 58 150 76 114 91 Z
		M150 71 L174 79 188 73 175 82 146 75 Z
		M111 83 L133 111 124 126 152 151 146 172 147 153 116 127 125 112 102 89 Z
		M112 87 L85 98 77 113 48 122 73 110 81 94 109 79 Z`
			: `
		M150 90 L125 69 102 72 84 54 59 59 84 49 105 65 127 61 155 79 Z
		M107 67 L110 47 97 25 114 45 112 68 Z
		M150 90 L165 63 177 61 188 35 181 65 170 69 156 94 Z
		M151 83 L176 101 198 96 215 111 197 101 175 109 150 94 Z
		M154 86 L137 117 141 132 112 152 107 176 108 148 134 130 129 116 145 84 Z
		M135 119 L107 111 85 120 69 113 85 116 107 106 136 114 Z`,
	)
	function paint(color, path) {
		g.fillStyle = color
		g.fill(typeof path === 'string' ? new Path2D(path) : path)
	}
	g.translate(-1.6, 2)
	paint('#f3d9ac', cuts)
	g.translate(1.6, -2)
	paint('#19283c', cuts)
	if (tall) g.translate(111, 84)
	else {
		g.translate(151, 87)
		g.scale(0.79, 1.15)
	}
	paint('#ffedce', 'M-19 -3 L-12 -15 -3 -12 7 -18 18 -8 16 1 19 7 6 19 -8 14 -16 15 Z')
	paint('#743e39', 'M-18 -4 L-12 -15 -3 -12 7 -18 17 -8 13 3 6 14 -6 11 -14 13 Z')
	paint('#d48654', 'M-14 -1 L-7 -8 5 -11 14 -6 11 5 5 14 -7 11 Z')
	paint('#f1b878', 'M-14 -1 L-5 4 5 14 -7 11 Z')
	paint('#1c2737', 'M-11 -3 L-2 -8 10 -5 5 2 -2 6 Z')
	paint('#ffe3b6', 'M-25 -5 l-7 -5 4 10 Z M18 13 l8 1 -7 5 Z M1 -21 l5 -7 -8 4 Z')
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	const material = new THREE.MeshBasicMaterial({
		map,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetUnits: -1,
	})
	const print = { material, users: 0 }
	prints.set(id, print)
	return print
}

// Everything Tinaja can do with herself.
function countenance({ pot, look, handles, foot }) {
	function act(pose) {
		const { lean, toward, spin, squash = 0, jump = 0, hands } = pose
		tipOver(pot, foot, lean, toward, spin)
		pot.position.y += jump
		pot.scale.set(1 + 0.7 * squash, 1 - squash, 1 + 0.7 * squash)
		look(pose)
		handles.forEach(({ side, handle, socket }, i) => {
			const { lift, droop } = hands[i]
			handle.position.copy(socket)
			handle.position.y += lift
			handle.rotation.z = -side * droop
		})
	}
	act(rested)
	return act
}
const still = { lift: 0, droop: 0 }
const rested = { lean: 0, toward: 0, spin: 0, hands: [still, still] }

// The split runs out from wherever the ball landed. Each stave wears its own copy of the
// print, unrolled round the pot from that spot, so a split can cross from one to the next.
function fractureOn(staves, material, owned, { belly, faceY, body, chip }) {
	const sheets = staves.map((stave) => {
		const { position, normal } = stave.geometry.attributes
		const geometry = new THREE.BufferGeometry()
		geometry.setIndex(stave.geometry.index)
		geometry.setAttribute('position', position)
		geometry.setAttribute('normal', normal)
		geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(position.count * 2), 2))
		owned.push(geometry)
		const sheet = new THREE.Mesh(geometry, material)
		sheet.layers.set(FORWARD_LAYER)
		sheet.renderOrder = 1
		sheet.visible = false
		stave.add(sheet)
		return { geometry, sheet, middle: stave.userData.angle }
	})
	const near = (a) => Math.atan2(Math.sin(a), Math.cos(a))
	let drawn = null
	function wound(turn = 0.18, rise = faceY * chip[1], size = 1) {
		const key = `${turn} ${rise} ${size}`
		if (key === drawn) return
		drawn = key
		const i = body.findIndex((p) => p.y > rise)
		const reach = Math.max(0.4, body[i < 0 ? body.length - 1 : i].x)
		for (const { geometry, middle } of sheets) {
			const { position, uv } = geometry.attributes
			const away = near(middle - turn)
			for (let j = 0; j < position.count; j++) {
				const a = away + near(Math.atan2(position.getX(j), position.getZ(j)) - middle)
				uv.setXY(
					j,
					chip[0] + (a * reach) / (2 * belly * size),
					chip[1] + (position.getY(j) - rise) / (faceY * size),
				)
			}
			uv.needsUpdate = true
		}
	}
	wound()
	return {
		wound,
		get visible() {
			return sheets[0].sheet.visible
		},
		set visible(on) {
			for (const { sheet } of sheets) sheet.visible = on
		},
	}
}

// A stave turns over its own foot and comes to rest on the floor, never through it. The one the
// ball struck is driven in, and lies face up among the wreck; the others are thrown open.
const hinge = new THREE.Vector3()
function layDown(stave, body, k, push) {
	const a = stave.userData.angle
	const out = { x: Math.sin(a), z: Math.cos(a) }
	const away = push ? out.x * push.x + out.z * push.z : 0
	const fall = k * (away < -0.6 ? -1.45 : 1.4)
	const foot = body[1].x
	let low = 0
	for (const p of body) low = Math.min(low, p.y * Math.cos(fall) - (p.x - foot) * Math.sin(fall))
	const reach = foot - foot * Math.cos(fall) + k * (0.35 + 0.35 * away)
	const drive = push ? 0.4 * k : 0
	stave.position.set(
		out.x * reach + drive * (push?.x ?? 0),
		foot * Math.sin(fall) - low,
		out.z * reach + drive * (push?.z ?? 0),
	)
	stave.quaternion.setFromAxisAngle(hinge.set(out.z, 0, -out.x), fall)
}

export function jarFigure(id) {
	const root = new THREE.Group()
	// Whoever holds the figure poses `root`. Her own acting happens inside it.
	const pot = new THREE.Group()
	root.add(pot)
	const owned = []
	const material = (role, flat = false) => {
		const m = makeStyleMaterial(role, { flat })
		owned.push(m)
		return m
	}
	const botijo = id === 'botijo'
	const clay = material(id === 'tinaja' ? 'seaTeal' : 'terracotta')
	const coat = firing(id, clay.uniforms.uLightDir)
	owned.push(coat)
	const ink = material('ink', true)
	const eye = material('cream', true)
	const gaze = material('eye', true)
	const hole = material('hole', true)
	const add = (geometry, mat, parent = pot) => {
		owned.push(geometry)
		const mesh = new THREE.Mesh(geometry, mat)
		parent.add(mesh)
		return mesh
	}
	function glazed(geometry, parent) {
		const piece = add(geometry, clay, parent)
		const glaze = new THREE.Mesh(geometry, coat)
		glaze.layers.set(FORWARD_LAYER)
		piece.add(glaze)
		return piece
	}
	const profile = T.profiles[id].map(([r, y]) => new THREE.Vector2(r, y))
	// Tuck in the belly, not the foot, rim or spout. His precision targets and the
	// mouth he throws from stay put, with under 4 cm of grace on a grazing hit at rest.
	if (botijo) for (const point of profile) if (point.y > 0.15 && point.y < 1.78) point.x *= 0.945
	const top = profile.at(-1).y
	const belly = Math.max(...profile.map((p) => p.x))
	const body = profile.slice(0, -2)
	const lipR = profile.at(-2).x
	const segments = Math.ceil(SIDES / STAVES)
	if (botijo) {
		add(new THREE.CylinderGeometry(lipR, lipR * 0.95, 0.19, SIDES), eye).position.y = top - 0.075
		add(new THREE.CircleGeometry(lipR * 0.78, SIDES).rotateX(-Math.PI / 2), hole).position.y =
			top + 0.03
	} else {
		// Roll each stave back into the throat, inside the same cylinder used by
		// jarHit and the practice wash. No separate collar across the break lines.
		const low = top + precisionZones.rimLow
		const high = top + precisionZones.rimHigh
		const inside = lipR * 0.78
		body.push(
			new THREE.Vector2(lipR - 0.055, low),
			new THREE.Vector2(lipR - 0.016, low + 0.016),
			new THREE.Vector2(lipR, low + 0.055),
			new THREE.Vector2(lipR, high - 0.055),
			new THREE.Vector2(lipR - 0.016, high - 0.016),
			new THREE.Vector2(lipR - 0.055, high),
			new THREE.Vector2(inside + 0.04, high),
			new THREE.Vector2(inside + 0.01, high - 0.013),
			new THREE.Vector2(inside, high - 0.04),
		)
		const throat = [body.at(-1), new THREE.Vector2(inside - 0.06, low), new THREE.Vector2(0, low)]
		add(new THREE.LatheGeometry(throat, segments * STAVES, -Math.PI / STAVES), hole)
	}
	const staves = []
	for (let i = 0; i < STAVES; i++) {
		const span = (Math.PI * 2) / STAVES
		const start = i * span - span / 2 // the first stave is centred on the face, so no seam crosses it
		const surface = new THREE.LatheGeometry(body, segments, start, span)
		const stave = glazed(surface)
		stave.userData.angle = start + span / 2
		staves.push(stave)
	}
	// The face and its fracture ride on the front stave as it falls.
	const front = staves[0]
	const faceY = botijo ? 1.45 : 1.12
	let act
	const look = jarFace(front, {
		body,
		first: -Math.PI / STAVES,
		facet: front.geometry.parameters.phiLength / segments,
		y: faceY - 0.02,
		size: botijo ? 0.78 : 1,
		add,
		ink,
		eye: gaze,
	})
	if (botijo) {
		// Roll the pale lip back into a hollow throat at the original aim point.
		const { x, y, z, radius: r, tilt } = T.spout
		const frame = new THREE.Matrix4()
			.makeRotationFromEuler(new THREE.Euler(...tilt))
			.setPosition(x, y, z)
		const sides = pullSpout(front.geometry, body, frame)
		const turn = (points) =>
			new THREE.LatheGeometry(
				points.map(([radius, h]) => new THREE.Vector2(radius, h)),
				sides,
			).applyMatrix4(frame)
		add(
			turn([
				[r, -0.014],
				[r, 0],
				[r - 0.009, 0.011],
				[r - 0.026, 0.011],
				[r - 0.036, 0],
			]),
			eye,
			front,
		)
		add(
			turn([
				[r - 0.036, 0],
				[r - 0.044, -0.075],
				[r - 0.068, -0.19],
				[0, -0.19],
			]),
			hole,
			front,
		)
		// A bail sits in two shoulder lugs, clear of the cream mouth and the spout. It turns about the
		// end on the far side from the spout, and the other end can spring out.
		const socket = { x: 0.58, y: 1.714 }
		const wire = new THREE.CatmullRomCurve3(
			[
				[-socket.x, socket.y],
				[-0.59, 1.85],
				[-0.67, 2.01],
				[-0.59, 2.35],
				[-0.34, 2.54],
				[0, 2.61],
				[0.34, 2.54],
				[0.59, 2.35],
				[0.67, 2.01],
				[0.59, 1.85],
				[socket.x, socket.y],
			].map(([x, y]) => new THREE.Vector3(x + socket.x, y - socket.y, 0)),
		)
		const copper = makeStyleMaterial('terracotta', {
			flat: true,
			print: {
				glsl: /* glsl */ `
					float printId(vec2 uv) {
						vec3 n = normalize(vNormalV);
						if (reflect(-uLightDir, n).z > .79) return ${styleId('cream')}.0;
						if (dot(n, uLightDir) > .3) return ${styleId('skimmerSail')}.0;
						return ${styleId('skimmerVein')}.0;
					}`,
			},
		})
		owned.push(copper)
		const bail = add(new THREE.TubeGeometry(wire, 40, 0.026, 8), copper)
		bail.position.set(-socket.x, socket.y, -0.1)
		bail.rotation.order = 'YXZ'
		act = (pose) => {
			tipOver(pot, body[1].x, pose.lean, pose.toward)
			look(pose)
			pot.scale.set(1 - 0.4 * pose.stretch, 1 + pose.stretch, 1 - 0.4 * pose.stretch)
			// Drawn back a little, the loose end passes behind the mouth. Then the end in the lug slides
			// out along it, or the hoop would hang through his shoulder.
			const over = THREE.MathUtils.smoothstep(pose.bail, 1.2, 2.2)
			bail.rotation.set(0, 0.3 * pose.loose * (1 - over), pose.bail)
			bail.position.x = -socket.x - 0.1 * over
		}
		for (const side of [-1, 1]) {
			add(new THREE.CylinderGeometry(0.085, 0.12, 0.27, 7), clay).position.set(
				socket.x * side,
				1.685,
				-0.1,
			)
			add(new THREE.CircleGeometry(0.043, 8), ink).position.set(
				(socket.x + 0.02) * side,
				socket.y,
				0.003,
			)
		}
	} else {
		// A little stepped Heltborg house on each lug. Keep the walls shallow
		// enough to see through the angled slits from either side.
		const ivory = material('cream')
		const handles = [-1, 1].map((side) => {
			const stave = staves[side < 0 ? 2 : 1]
			// Each lug is loose where it meets the belly.
			const handle = new THREE.Group()
			const socket = new THREE.Vector3(1.1 * side, 0.84, 0)
			handle.position.copy(socket)
			stave.add(handle)
			const lug = new THREE.Group()
			lug.position.copy(socket).negate()
			handle.add(lug)
			glazed(
				new THREE.CylinderGeometry(0.206, 0.084, 0.51, 8)
					.rotateZ(-0.25 * side)
					.translate(1.15 * side, 1.06, 0),
				lug,
			)
			const house = new THREE.Group()
			house.position.set(1.21 * side, 1.285, 0)
			house.rotation.y = side * -0.28
			house.scale.x = side
			lug.add(house)
			const h = side < 0 ? 0.45 : 0.37
			const facade = new THREE.Shape()
			facade
				.moveTo(-0.155, 0)
				.lineTo(0.155, 0)
				.lineTo(0.155, 0.235)
				.lineTo(0.045, 0.235)
				.lineTo(0.045, h)
				.lineTo(-0.155, h)
				.closePath()
			for (const [x, top] of [
				[-0.102, h - 0.045],
				[0.046, 0.194],
			]) {
				const slit = new THREE.Path()
				slit
					.moveTo(x, 0.043)
					.lineTo(x, top)
					.lineTo(x + 0.069, top)
					.lineTo(x + 0.069, 0.043)
					.closePath()
				facade.holes.push(slit)
			}
			const walls = new THREE.ExtrudeGeometry(facade, { depth: 0.1, bevelEnabled: false })
			add(walls.translate(0, 0, -0.05), ivory, house)
			return { side, handle, socket }
		})
		act = countenance({ pot, look, handles, foot: body[1].x })
	}
	const print = chipPrint(id)
	print.users++
	const fracture = fractureOn(staves, print.material, owned, {
		belly,
		faceY,
		body,
		chip: botijo ? [0.434, 0.5625] : [0.59, 0.547],
	})
	const loose = pot.children.filter((c) => !staves.includes(c))
	return {
		root,
		fracture,
		wound: fracture.wound,
		mouth: top,
		act, // takes a pose from this jar's own entry in `jarActs`
		// `push` is the way the ball drove, in the pot's own turned space.
		crack(k, push) {
			for (const stave of staves) layDown(stave, body, k, push)
			for (const part of loose) part.visible = k === 0
		},
		dispose() {
			root.removeFromParent()
			if (--print.users === 0) {
				print.material.map.dispose()
				print.material.dispose()
				prints.delete(id)
			}
			for (const thing of owned) thing.dispose()
		},
	}
}
