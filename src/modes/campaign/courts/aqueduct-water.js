import * as THREE from 'three'
import { worldLoop } from '../../../core/audio.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { NOISE } from '../../../core/noise.js'
import {
	AQUEDUCT_CHANNEL as CHANNEL,
	AQUEDUCT_TOWER as TOWER,
	CLOUD_Y,
	WATER_Y,
} from './aqueduct-current.js'

// The recordings have equal-power joins (80 ms and 150 ms) and sit at −28 dB RMS before the mix.
export function aqueductSounds(archipelago, signal) {
	const { offset } = archipelago.islands.find((island) => island.level === 2)
	const trickle = worldLoop('/sfx/kept/aqueduct.channel--trickle-001.ogg', signal)
	const fall = worldLoop('/sfx/kept/aqueduct.spill--waterfall-001.ogg', signal)
	const lip = new THREE.Vector3(CHANNEL.cx, CHANNEL.lipY, CHANNEL.lipZ)
	const spout = new THREE.Vector3(TOWER.cx, TOWER.lipY, TOWER.lipZ)
	const eye = new THREE.Vector3()
	const right = new THREE.Vector3()
	const source = new THREE.Vector3()

	function place(loop, level, reach) {
		const delta = source.sub(eye)
		const distance = delta.length()
		const near = 1 / (1 + (distance / reach) ** 2)
		const gain = level * near * (1 - THREE.MathUtils.smoothstep(distance, reach * 1.6, reach * 2.6))
		const pan = (0.8 * delta.dot(right)) / Math.max(distance, 1)
		const behind = Math.max(0, right.x * delta.z - right.z * delta.x) / Math.max(distance, 1)
		loop(gain, pan, (2400 + 12000 * near) * (1 - behind * 0.45))
	}

	return (camera) => {
		if (!camera) {
			trickle()
			fall()
			return
		}
		eye.copy(camera.eye).sub(offset)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		source.set(CHANNEL.cx, WATER_Y, THREE.MathUtils.clamp(eye.z, CHANNEL.lipZ, CHANNEL.sourceZ))
		place(trickle, 1, 4)

		// One roar for both curtains. Bias its bearing towards the nearer lip without a sudden switch.
		const a = eye.distanceToSquared(lip)
		const b = eye.distanceToSquared(spout)
		source.lerpVectors(lip, spout, a / (a + b))
		place(fall, 0.8, 26)
	}
}

// Build a flat rectangular water strip along Z. `uv.x` runs 0..1 across width,
// `uv.y` runs 0..length in metres along the flow direction, `aKind` tags source/apron/shelf.
function pushStrip(buf, { cx, width, y, zStart, zEnd, kind }) {
	const hx = width / 2
	const len = Math.abs(zEnd - zStart)
	const base = buf.positions.length / 3
	// Emit two triangles facing +Y regardless of flow direction.
	const verts = [
		[cx - hx, y, zStart, 0, 0],
		[cx + hx, y, zStart, 1, 0],
		[cx - hx, y, zEnd, 0, len],
		[cx + hx, y, zEnd, 1, len],
	]
	for (const [vx, vy, vz, u, v] of verts) {
		buf.positions.push(vx, vy, vz)
		buf.normals.push(0, 1, 0)
		buf.uvs.push(u, v)
		buf.kinds.push(kind, len)
	}
	if (zEnd < zStart) {
		buf.indices.push(base, base + 1, base + 3, base, base + 3, base + 2)
	} else {
		buf.indices.push(base, base + 3, base + 1, base, base + 2, base + 3)
	}
}

// Build a continuous curved-lip + parabolic-fall curtain into the cloud sea.
// `dirZ` is -1 for north spill, +1 for south spill. `uv.x` is 0..1 across width,
// `uv.y` is arc metres from lip crest, `aFall` carries (t 0..1 down the fall, crest 0..1).
function pushCurtain(buf, { cx, width, footWidth, lipY, lipZ, lipR, throwZ, dirZ }) {
	const cols = 6
	const lipSteps = 6
	const fallSteps = 16
	const startZ = lipZ - dirZ * 0.04
	const startY = lipY + WATER_Y
	const centerY = startY - lipR
	const drop = Math.max(1, centerY - CLOUD_Y)

	const rows = []
	let arc = 0
	let prevY = startY
	let prevZ = startZ

	for (let i = 0; i <= lipSteps; i++) {
		const a = (i / lipSteps) * (Math.PI / 2)
		const y = centerY + Math.cos(a) * lipR
		const z = startZ + dirZ * Math.sin(a) * lipR
		if (i > 0) arc += Math.hypot(y - prevY, z - prevZ)
		prevY = y
		prevZ = z
		rows.push({
			y,
			z,
			ny: Math.cos(a),
			nz: dirZ * Math.sin(a),
			halfW: width / 2,
			bow: 0.03 * Math.sin(a),
			arc,
			fallT: 0,
			crest: 1 - i / lipSteps,
		})
	}

	const fallStartZ = startZ + dirZ * lipR
	for (let i = 1; i <= fallSteps; i++) {
		const t = i / fallSteps
		const y = centerY - drop * t
		const z = fallStartZ + dirZ * throwZ * t ** 0.72
		arc += Math.hypot(y - prevY, z - prevZ)
		prevY = y
		prevZ = z
		const dZdt = dirZ * throwZ * 0.72 * Math.max(0.05, t) ** -0.28
		const tangLen = Math.hypot(-drop, dZdt)
		// Outward normal perpendicular to tangent (0, -drop, dZdt).
		const ny = Math.abs(dZdt) / tangLen
		const nz = (dirZ * drop) / tangLen
		rows.push({
			y,
			z,
			ny,
			nz,
			halfW: width / 2 + ((footWidth - width) / 2) * t,
			bow: 0.03 + 0.1 * t,
			arc,
			fallT: t,
			crest: 0,
		})
	}

	const base = buf.positions.length / 3
	const stride = cols + 1
	for (const r of rows) {
		for (let c = 0; c <= cols; c++) {
			const u = c / cols
			const s = u * 2 - 1 // -1..+1 across width
			const x = cx + s * r.halfW
			const z = r.z + dirZ * r.bow * (1 - s * s)
			const nx = s * 0.24
			const inv = 1 / Math.hypot(nx, r.ny, r.nz)
			buf.positions.push(x, r.y, z)
			buf.normals.push(nx * inv, r.ny * inv, r.nz * inv)
			buf.uvs.push(u, r.arc)
			buf.falls.push(r.fallT, r.crest)
		}
	}

	for (let r = 0; r < rows.length - 1; r++) {
		for (let c = 0; c < cols; c++) {
			const a = base + r * stride + c
			const b = a + 1
			const d = a + stride
			const e = d + 1
			buf.indices.push(a, d, b, b, d, e)
		}
	}
}

// Build a crossed pair of soft horizontal-ish mist cards where a waterfall meets the clouds.
function pushMist(buf, { x, y, z, rx, ry }) {
	for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
		const ca = Math.cos(angle)
		const sa = Math.sin(angle)
		const base = buf.positions.length / 3
		const corners = [
			[-rx, -ry, 0, 0],
			[rx, -ry, 1, 0],
			[-rx, ry, 0, 1],
			[rx, ry, 1, 1],
		]
		for (const [lx, ly, u, v] of corners) {
			buf.positions.push(x + lx * ca, y + ly, z + lx * sa)
			buf.uvs.push(u, v)
		}
		buf.indices.push(base, base + 1, base + 3, base, base + 3, base + 2)
	}
}

function makeBuffer({ positions, normals, uvs, kinds, falls, indices }) {
	const g = new THREE.BufferGeometry()
	g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
	if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
	if (kinds) g.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 2))
	if (falls) g.setAttribute('aFall', new THREE.Float32BufferAttribute(falls, 2))
	g.setIndex(indices)
	return g
}

export function addAqueductWater(root, light, time) {
	const group = new THREE.Group()
	group.name = 'aqueduct-water'
	root.add(group)

	const owned = []
	const own = (thing) => (owned.push(thing), thing)

	// 1. Horizontal flowing surfaces: continuous deck celadon channel through north weir notch + tower spout shelf.
	const surfBuf = { positions: [], normals: [], uvs: [], kinds: [], indices: [] }
	// kind 0: main deck channel (south flush intake grate -> open north kerb weir -> deck lip)
	pushStrip(surfBuf, {
		cx: CHANNEL.cx,
		width: CHANNEL.width,
		y: WATER_Y,
		zStart: CHANNEL.sourceZ,
		zEnd: CHANNEL.lipZ + 0.04,
		kind: 0,
	})
	// kind 2: ivory water tower shelf issuing south out of the arch to the projecting lip
	pushStrip(surfBuf, {
		cx: TOWER.cx,
		width: TOWER.width,
		y: TOWER.lipY + WATER_Y,
		zStart: TOWER.backZ,
		zEnd: TOWER.lipZ - 0.04,
		kind: 2,
	})

	const surfGeo = own(makeBuffer(surfBuf))
	const surfMat = own(
		new THREE.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			polygonOffset: true,
			polygonOffsetFactor: -1,
			polygonOffsetUnits: -1,
			uniforms: {
				uTime: time,
				plate: light.plate,
				frame: light.frame,
				sun: light.sun,
			},
			vertexShader: /* glsl */ `
				attribute vec2 aKind;
				varying vec3 vLocal, vWorld;
				varying vec2 vUv, vKind;
				void main() {
					vLocal = position;
					vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
					vUv = uv;
					vKind = aKind;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}`,
			fragmentShader: /* glsl */ `
				${NOISE}
				uniform float uTime;
				uniform sampler2D plate;
				uniform vec4 frame;
				uniform vec3 sun;
				varying vec3 vLocal, vWorld;
				varying vec2 vUv, vKind;

				float sunExposure(vec3 point) {
					vec2 uv = (point.xz - sun.xz * point.y - frame.xy) / frame.z;
					if (any(greaterThan(abs(uv - 0.5), vec2(0.5)))) return 1.0;
					vec2 xy = uv * frame.w - 0.5;
					vec2 cell = (floor(xy) + 0.5) / frame.w;
					vec2 d = vec2(1.0 / frame.w, 0.0);
					vec4 h = vec4(
						texture2D(plate, cell).r,
						texture2D(plate, cell + d.xy).r,
						texture2D(plate, cell + d.yx).r,
						texture2D(plate, cell + d.xx).r
					);
					vec4 lit = step(h, vec4(point.y + 0.05));
					vec2 f = fract(xy);
					vec4 w = vec4(1.0 - f.x, f.x, 1.0 - f.x, f.x) * vec4(1.0 - f.y, 1.0 - f.y, f.y, f.y);
					return dot(lit, w);
				}

				void main() {
					float u = vUv.x;
					float dist = vUv.y;
					float len = vKind.y;
					float kind = vKind.x;
					float bankDist = min(u, 1.0 - u);
					float s = u * 2.0 - 1.0; // -1..+1 across channel

					// Real sun-plate shadow from L2's gate, kerbs and water tower arch.
					float direct = sunExposure(vLocal + vec3(0.0, 0.04, 0.0));

					// Laminar current profile: faster in the middle, dragging slightly at the stone banks.
					float speed = kind < 0.5 ? 2.25 : 2.85;
					float lag = 0.58 * s * s;
					float flow = dist - lag - uTime * speed;

					// Crisp directional streamlines and slender chevron ripples (Moebius white-over-enamel).
					float n1 = isleNoise(vec2(u * 10.5, flow * 0.42));
					float n2 = isleNoise(vec2(u * 20.0 + 3.1, (dist - 0.35 * s * s - uTime * (speed * 1.15)) * 0.82));
					float chev = 0.5 + 0.5 * sin(flow * 5.2 + n1 * 1.6);
					float bankMask = smoothstep(0.035, 0.14, bankDist);
					float rib = smoothstep(0.66, 0.86, n1 * 0.52 + chev * 0.48) * bankMask;
					float thread = smoothstep(0.76, 0.91, n2) * smoothstep(0.42, 0.72, n1) * bankMask;
					// Faint submerged tile joints gliding beneath the shallow rill.
					float tile = 1.0 - smoothstep(0.015, 0.055, abs(fract(dist * 0.64) - 0.5));

					// Palette: richer glazed celadon-teal in sun, cool jade-lilac in gate shadow, navy ink banks.
					vec3 shallowSun = vec3(0.39, 0.72, 0.70);
					vec3 deepSun = vec3(0.20, 0.50, 0.53);
					vec3 shadeCol = vec3(0.20, 0.33, 0.45);
					vec3 foamCol = mix(vec3(0.82, 0.89, 0.95), vec3(1.0, 0.98, 0.92), direct);
					vec3 ink = vec3(0.11, 0.17, 0.27);

					float edgeDepth = 1.0 - smoothstep(0.02, 0.26, bankDist);
					vec3 base = mix(shallowSun, deepSun, edgeDepth * 0.78 + (1.0 - n1) * 0.18);
					base *= 1.0 - tile * 0.06;
					vec3 col = mix(shadeCol, base, 0.26 + 0.74 * direct);

					// Crisp directional white current lines and fine cream threads.
					col = mix(col, foamCol, rib * 0.38 + thread * 0.44);

					// Broken sunlit specular shimmer on ripples.
					vec3 eye = normalize(cameraPosition - vWorld);
					vec3 sunDir = normalize(sun);
					vec3 ripN = normalize(vec3((n2 - 0.5) * 0.24, 1.0, (n1 - 0.5) * 0.28));
					vec3 halfV = normalize(sunDir + eye);
					float glint = pow(max(0.0, dot(ripN, halfV)), 28.0) * direct;
					float skySheen = pow(1.0 - max(0.0, eye.y), 3.0) * 0.12;
					col += vec3(1.0, 0.96, 0.86) * (glint * 0.68 + skySheen * (0.35 + 0.65 * direct));

					// Foam surges near outflow lips (north scupper, outer lip, tower spout).
					float exitZone = smoothstep(len - 0.85, len, dist);
					float exitFoam = exitZone * (0.32 + 0.44 * n2) * smoothstep(0.02, 0.12, bankDist);
					if (kind > 0.5 && kind < 1.5) exitFoam = max(exitFoam, (0.30 + 0.38 * n1) * bankMask);
					if (kind > 1.5) exitFoam = max(exitFoam, smoothstep(len - 0.45, len, dist) * 0.48 * bankMask);
					col = mix(col, foamCol, clamp(exitFoam, 0.0, 0.78));

					float alpha = mix(0.80, 0.93, edgeDepth * 0.55 + rib * 0.3 + exitFoam * 0.4);

					// Main deck channel south head: flush recessed conduit grate + upwelling foam collar.
					if (kind < 0.5) {
						float inGrate = 1.0 - smoothstep(0.32, 0.40, dist);
						float bars = smoothstep(0.35, 0.55, abs(fract(u * 5.0) - 0.5) * 2.0);
						float crossBar = smoothstep(0.14, 0.19, abs(dist - 0.19));
						float grateSlot = inGrate * bars * crossBar;
						vec3 slotDark = vec3(0.10, 0.15, 0.23);
						col = mix(col, slotDark, grateSlot * 0.88);
						// Crisp navy rim framing the conduit head.
						float headFrame = (1.0 - smoothstep(0.0, 0.045, dist)) +
							(1.0 - smoothstep(0.0, 0.035, abs(dist - 0.36)));
						col = mix(col, ink, clamp(headFrame, 0.0, 1.0) * 0.65);
						// Bright upwelling white collar just north of the grate as current starts.
						float well = exp(-pow((dist - 0.52) / 0.24, 2.0)) * (0.5 + 0.5 * n2);
						col = mix(col, foamCol, well * 0.58 * smoothstep(0.03, 0.14, bankDist));
						alpha = max(alpha, inGrate * 0.94);
					} else if (kind > 1.5) {
						// Tower shelf back throat tucked inside the shaded arch.
						float backShade = 1.0 - smoothstep(0.0, 0.45, dist);
						col = mix(col, shadeCol * 0.72, backShade * 0.55);
					}

					// Crisp thin navy ink line where water meets the celadon stone banks.
					float bankLine = (1.0 - smoothstep(0.008, 0.030, bankDist)) * smoothstep(0.0, 0.008, bankDist);
					col = mix(col, ink, bankLine * 0.72);
					alpha *= smoothstep(0.0, 0.015, bankDist);

					// Match light.js distance haze so water settles into the archipelago air.
					float d = distance(cameraPosition, vWorld);
					float haze = smoothstep(24.0, 72.0, d) * 0.43;
					col = mix(col, vec3(0.83, 0.59, 0.52), haze);

					gl_FragColor = vec4(col, alpha);
				}`,
		}),
	)
	const surfMesh = new THREE.Mesh(surfGeo, surfMat)
	surfMesh.name = 'aqueduct-channel-surface'
	surfMesh.layers.set(FORWARD_LAYER)
	surfMesh.renderOrder = 2
	group.add(surfMesh)

	// 2. Curved crests and broad soft waterfall curtains plunging into the cloud sea.
	const fallBuf = { positions: [], normals: [], uvs: [], falls: [], indices: [] }
	// L2 north deck channel spill
	pushCurtain(fallBuf, {
		cx: CHANNEL.cx,
		width: CHANNEL.width,
		footWidth: CHANNEL.footWidth,
		lipY: CHANNEL.lipY,
		lipZ: CHANNEL.lipZ,
		lipR: CHANNEL.lipR,
		throwZ: CHANNEL.throwZ,
		dirZ: -1,
	})
	// Ivory water tower projecting spout spill (visible from Level 1 through both gates)
	pushCurtain(fallBuf, {
		cx: TOWER.cx,
		width: TOWER.width,
		footWidth: TOWER.footWidth,
		lipY: TOWER.lipY,
		lipZ: TOWER.lipZ,
		lipR: TOWER.lipR,
		throwZ: TOWER.throwZ,
		dirZ: 1,
	})

	const fallGeo = own(makeBuffer(fallBuf))
	const fallMat = own(
		new THREE.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide,
			uniforms: {
				uTime: time,
				sun: light.sun,
			},
			vertexShader: /* glsl */ `
				attribute vec2 aFall;
				varying vec3 vWorld, vNormal;
				varying vec2 vUv, vFall;
				void main() {
					vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
					vNormal = normalize(mat3(modelMatrix) * normal);
					vUv = uv;
					vFall = aFall;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}`,
			fragmentShader: /* glsl */ `
				${NOISE}
				uniform float uTime;
				uniform vec3 sun;
				varying vec3 vWorld, vNormal;
				varying vec2 vUv, vFall;

				void main() {
					float u = vUv.x;
					float arc = vUv.y;
					float fallT = vFall.x;
					float crest = vFall.y;

					// Gentle swaying curtain folds and accelerating downward foam streaks.
					float fold = u + sin(arc * 0.85 - uTime * 3.8) * 0.03 * fallT;
					float streak = isleNoise(vec2(fold * 8.5, (arc - uTime * 6.4) * 0.24));
					float fine = isleNoise(vec2(fold * 18.0 + 4.3, (arc - uTime * 8.2) * 0.42));
					float ribbon = smoothstep(0.26, 0.76, streak * 0.62 + fine * 0.38);

					// Sunlit cream-white curtain over celadon core and cool lilac shade (look.md + overthrow-water).
					vec3 n = gl_FrontFacing ? vNormal : -vNormal;
					float lit = smoothstep(-0.35, 0.72, dot(normalize(n), normalize(sun)));
					vec3 waterCream = vec3(1.0, 0.98, 0.93);
					vec3 waterCeladon = vec3(0.56, 0.82, 0.81);
					vec3 waterLilac = vec3(0.68, 0.74, 0.87);

					// Carry a hint of the channel's celadon over the lip before aerating into cream & lilac veil.
					float coreTint = (1.0 - smoothstep(0.0, 0.22, fallT)) * (1.0 - crest * 0.55);
					vec3 shade = mix(waterLilac, waterCeladon, 0.35 + coreTint * 0.55);
					vec3 body = mix(shade, waterCream, (0.38 + 0.62 * ribbon) * (0.62 + 0.38 * lit));
					vec3 col = mix(body, waterCream, crest * (0.62 + 0.32 * lit) + smoothstep(0.70, 0.95, fine) * 0.30);

					// Soft horizontal veil edges that break slightly into spray near the foot.
					float edgeBreak = 0.14 + 0.08 * fallT * (1.0 - streak);
					float sideMask = smoothstep(0.0, edgeBreak, u) * smoothstep(1.0, 1.0 - edgeBreak, u);
					float footFade = 1.0 - smoothstep(0.64, 1.0, fallT);
					float density = mix(0.68, 0.96, ribbon * 0.45 + crest * 0.55);
					float alpha = sideMask * footFade * density;

					// Match skyline's low cloud mist and light.js's distance haze.
					float lowMist = smoothstep(-7.0, -14.0, vWorld.y);
					col = mix(col, vec3(0.84, 0.87, 0.91), lowMist * 0.65);
					float d = distance(cameraPosition, vWorld);
					col = mix(col, vec3(0.83, 0.59, 0.52), smoothstep(24.0, 78.0, d) * 0.38);

					gl_FragColor = vec4(col, alpha);
				}`,
		}),
	)
	const fallMesh = new THREE.Mesh(fallGeo, fallMat)
	fallMesh.name = 'aqueduct-waterfalls'
	fallMesh.layers.set(FORWARD_LAYER)
	fallMesh.renderOrder = 3
	group.add(fallMesh)

	// 4. Soft billowing mist plumes where each waterfall meets the cloud sea.
	const mistBuf = { positions: [], uvs: [], indices: [] }
	pushMist(mistBuf, {
		x: CHANNEL.cx,
		y: CLOUD_Y + 1.05,
		z: CHANNEL.lipZ - CHANNEL.lipR - CHANNEL.throwZ * 0.92,
		rx: 2.5,
		ry: 1.5,
	})
	pushMist(mistBuf, {
		x: TOWER.cx,
		y: CLOUD_Y + 1.15,
		z: TOWER.lipZ + TOWER.lipR + TOWER.throwZ * 0.92,
		rx: 2.9,
		ry: 1.75,
	})
	const mistGeo = own(makeBuffer(mistBuf))
	const mistMat = own(
		new THREE.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide,
			uniforms: { uTime: time },
			vertexShader: /* glsl */ `
				varying vec2 vUv;
				varying vec3 vWorld;
				void main() {
					vUv = uv;
					vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}`,
			fragmentShader: /* glsl */ `
				${NOISE}
				uniform float uTime;
				varying vec2 vUv;
				varying vec3 vWorld;
				void main() {
					vec2 p = (vUv - 0.5) * 2.0;
					float radial = 1.0 - smoothstep(0.15, 1.0, length(p));
					float billow = isleFbm(vUv * 4.2 + vec2(uTime * 0.14, -uTime * 0.32));
					float alpha = radial * smoothstep(0.22, 0.78, billow) * 0.62;
					vec3 col = mix(vec3(0.79, 0.84, 0.89), vec3(0.98, 0.96, 0.92), smoothstep(0.35, 0.8, billow));
					float d = distance(cameraPosition, vWorld);
					col = mix(col, vec3(0.83, 0.59, 0.52), smoothstep(32.0, 96.0, d) * 0.35);
					gl_FragColor = vec4(col, alpha);
				}`,
		}),
	)
	const mistMesh = new THREE.Mesh(mistGeo, mistMat)
	mistMesh.name = 'aqueduct-fall-mist'
	mistMesh.layers.set(FORWARD_LAYER)
	mistMesh.renderOrder = 3
	group.add(mistMesh)

	return () => {
		group.removeFromParent()
		for (const thing of owned) thing.dispose()
	}
}
