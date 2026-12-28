import * as THREE from 'three'
import { onBus, playSample, worldLoop } from '../../core/audio.js'
import { PALETTE } from '../../core/style.js'
import { night } from './courts/night.js'
import { FORWARD_LAYER, makeStyleMaterial, sceneDepth } from '../../core/stylepass.js'

// Three cans of paint, taken from the shelf under Altamesa's mural and carried wherever you walk.
// Turn the wheel (or press Q, or the can button under a thumb) and the ball in your hand gives way to
// the red can, then the green, then the violet, then the ball again. With a can out, hold the button
// and it paints the stone you look at: wall, bridge, paving or step, within a few paces. A right-click
// takes back the last line. Hold the right button instead and the little sprayer on the can throws a
// jet of water, which washes your paint off wherever it lands and nothing else.
// The paint is printed on the stone that is already drawn, so it lies on the wall and nowhere else:
// never in the air past a corner, never through a wall, and never on a creature, a door or the ball.
// A can rattles as it comes out, and again if you shake it: a few quick turns of the wrist, to and fro.
// Each line has a fine overspray about it. On a wall, a long line or a can held too long in one place
// lets a short run of paint down the stone; a floor holds its paint where it fell.
// It tints the stone and cannot cover it, so whatever was drawn there first still shows. Nothing is
// kept in the save, and at most a few thousand dabs are remembered; the oldest go first.

// Each can's cap by palette role, what its paint does to the red, green and blue of the stone, and
// the colour of its own `body`, which shows where the stone is too dark to be tinted.
export const PAINTS = [
	{ role: 'gabanBand', tint: [1.05, 0.3, 0.26], body: [0.95, 0.22, 0.18] },
	{ role: 'seaTeal', tint: [0.42, 1.05, 0.95], body: [0.2, 0.92, 0.7] },
	{ role: 'enamelDusk', tint: [0.62, 0.45, 1.05], body: [0.62, 0.46, 1] },
]
// Dabs of one colour lie no nearer than `apart` of their radius, and no more than `coats` of the others
// lie on one spot.
const SPRAY = { far: 6, near: 0.05, spread: 0.02, most: 4000, shed: 250, apart: 0.45, coats: 2 }
// A run starts after `every` metres of line on a wall (the first figure, or the second at most), or
// after `pool` seconds in one place, falls `long` metres at the most and takes `fall` seconds over it.
const DRIP = { every: [0.9, 2.2], pool: 0.7, long: [0.07, 0.24], wide: 0.2, fall: 1.9 }
// Flecks thrown clear as the paint starts: so many, within so many radii of the first dab.
const FLECKS = { count: 4, within: 2.6 }
// Turns of the wrist faster than `quick` radians a second that reverse `turns` times within `within`
// seconds are a shake of the can, and nothing else is.
const SHAKE = { quick: 2.4, turns: 3, within: 0.6, lasts: 0.45 }
const WASH = { far: 7, wide: 0.24, tap: 0.22 } // a shorter press than `tap` seconds is an undo
const BODY = 0.55 // how much of a paint's own colour it lends to dark stone
const SKIN = 0.06 // metres either side of the painted face that still take the paint

// One can, a metre in radius, to be scaled to the shelf or to the hand. The blue stud is its sprayer.
export function canKit(own) {
	const tin = own(makeStyleMaterial('cream'))
	const nozzle = own(makeStyleMaterial('ink', { flat: true }))
	const water = own(makeStyleMaterial('teamA'))
	const caps = PAINTS.map(({ role }) => own(makeStyleMaterial(role)))
	const shapes = [
		[own(new THREE.CylinderGeometry(1, 1, 3, 14).translate(0, 1.5, 0)), () => tin],
		[own(new THREE.CylinderGeometry(1.03, 1.03, 0.9, 14).translate(0, 1.55, 0)), (i) => caps[i]],
		[own(new THREE.CylinderGeometry(0.62, 0.98, 0.55, 14).translate(0, 3.27, 0)), (i) => caps[i]],
		[own(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 8).translate(0, 3.69, 0)), () => nozzle],
		[own(new THREE.SphereGeometry(0.34, 10, 8).translate(0.86, 2.6, 0)), () => water],
	]
	return (colour) => {
		const group = new THREE.Group()
		for (const [shape, material] of shapes) group.add(new THREE.Mesh(shape, material(colour)))
		return group
	}
}

const vertexShader = /* glsl */ `
	attribute vec3 centre;
	attribute vec4 facing;
	attribute float ink;
	attribute vec2 run;
	varying vec2 vRun;
	varying vec3 vCentre;
	varying vec4 vFacing;
	varying float vInk;
	void main() {
		vCentre = centre;
		vFacing = facing;
		vInk = ink;
		vRun = run;
		// Room for the overspray round a dab, or for the whole fall of a run.
		float reach = max(facing.w * 1.75, run.x + facing.w);
		gl_Position = projectionMatrix * viewMatrix * vec4(centre + position * reach, 1.);
	}`
// Read the depth already drawn and tint only what lies on the painted face, as a ball's chalk mark does.
const fragmentShader = /* glsl */ `
	uniform highp sampler2D tSceneDepth;
	uniform mat4 uFromClip;
	uniform vec3 tints[${PAINTS.length}];
	varying vec3 vCentre;
	varying vec4 vFacing;
	varying float vInk;
	varying vec2 vRun;
	uniform float now;
	uniform float lift;
	void main() {
		vec2 uv = gl_FragCoord.xy / vec2(textureSize(tSceneDepth, 0));
		float depth = texelFetch(tSceneDepth, ivec2(gl_FragCoord.xy), 0).x;
		vec4 world = uFromClip * vec4(vec3(uv, depth) * 2. - 1., 1.);
		vec3 p = world.xyz / world.w - vCentre;
		float proud = dot(p, vFacing.xyz);
		if (abs(proud) > ${SKIN.toFixed(2)}) discard;
		vec3 on = p - proud * vFacing.xyz;
		float a;
		if (vRun.x > 0.) {
			// A run: quick at first, then slower, narrowing as it goes and ending in a bead.
			float fallen = clamp((now - vRun.y) / ${DRIP.fall.toFixed(2)}, 0., 1.);
			float reach = vRun.x * (1. - (1. - fallen) * (1. - fallen));
			float down = clamp(-on.y, 0., reach);
			float along = reach > 0. ? down / reach : 0.;
			float wide = vFacing.w * (mix(1., .5, along) + .55 * smoothstep(.82, 1., along));
			a = .5 * (1. - smoothstep(.55 * wide, wide, length(on + vec3(0., down, 0.))));
		} else {
			float d = length(on) / vFacing.w;
			float mist = fract(sin(dot(floor((p + vCentre) * 140.), vec3(12.99, 78.23, 37.72))) * 43758.5);
			a = .5 * (1. - smoothstep(.42, 1., d + .22 * mist * d));
			// The overspray: fine flecks that thin out with distance from the line.
			float fleck = fract(sin(dot(floor((p + vCentre) * 105.), vec3(41.3, 17.9, 63.1))) * 24634.6);
			a = max(a, .26 * step(.935 + .05 * smoothstep(.9, 1.7, d), fleck) * (1. - smoothstep(1.2, 1.7, d)));
		}
		if (a < .004) discard;
		vec3 tint = tints[int(vInk + .5)];
		gl_FragColor = lift > 0. ? vec4(a * lift * tint, 0.) : vec4(a * tint, a);
	}`

// `spared(point, stone)` names what must stay clean though it is solid: a creature and whatever it sits on.
export function worldGraffiti(
	scene,
	signal,
	{ architecture, extras = [], devices = () => [], spared = () => false },
) {
	const root = new THREE.Group()
	root.name = 'graffiti'
	const owned = []
	const own = (thing) => (owned.push(thing), thing)

	// Every dab is one small box round a point on the stone.
	const centre = new Float32Array(SPRAY.most * 3)
	const facing = new Float32Array(SPRAY.most * 4)
	const ink = new Float32Array(SPRAY.most)
	const line = new Int32Array(SPRAY.most) // which stroke each dab belongs to
	const run = new Float32Array(SPRAY.most * 2) // how far a run falls and when it began; 0 for a dab
	let count = 0
	let lines = 0
	const box = new THREE.BoxGeometry(2, 2, 2)
	const geometry = own(new THREE.InstancedBufferGeometry())
	geometry.index = box.index
	geometry.setAttribute('position', box.attributes.position)
	const instanced = {
		centre: new THREE.InstancedBufferAttribute(centre, 3),
		facing: new THREE.InstancedBufferAttribute(facing, 4),
		ink: new THREE.InstancedBufferAttribute(ink, 1),
		run: new THREE.InstancedBufferAttribute(run, 2),
	}
	for (const [name, attribute] of Object.entries(instanced)) {
		attribute.setUsage(THREE.DynamicDrawUsage)
		geometry.setAttribute(name, attribute)
	}
	geometry.instanceCount = 0
	const paint = new THREE.Mesh(
		geometry,
		own(
			new THREE.ShaderMaterial({
				uniforms: {
					...sceneDepth,
					tints: { value: PAINTS.map(({ tint }) => new THREE.Vector3(...tint)) },
					now: { value: 0 },
					lift: { value: 0 },
				},
				vertexShader,
				fragmentShader,
				// The far faces, without a depth test, so an eye inside a dab still sees it.
				side: THREE.BackSide,
				transparent: true,
				depthTest: false,
				depthWrite: false,
				// The stone times the tint where the paint lies, and the stone alone elsewhere.
				blending: THREE.CustomBlending,
				blendSrc: THREE.DstColorFactor,
				blendDst: THREE.OneMinusSrcAlphaFactor,
				blendSrcAlpha: THREE.ZeroFactor,
				blendDstAlpha: THREE.OneFactor,
			}),
		),
	)
	// A second coat over the same dabs lends the paint's own colour to dark stone and next to none to
	// pale: on the red rock a green line is green, and on the plaster the map's ink stays as dark as it was.
	const body = new THREE.Mesh(
		geometry,
		own(
			new THREE.ShaderMaterial({
				uniforms: {
					...sceneDepth,
					tints: { value: PAINTS.map((can) => new THREE.Vector3(...can.body)) },
					now: paint.material.uniforms.now,
					lift: { value: BODY },
				},
				vertexShader,
				fragmentShader,
				side: THREE.BackSide,
				transparent: true,
				depthTest: false,
				depthWrite: false,
				blending: THREE.CustomBlending,
				blendSrc: THREE.OneMinusDstColorFactor,
				blendDst: THREE.OneFactor,
				blendSrcAlpha: THREE.ZeroFactor,
				blendDstAlpha: THREE.OneFactor,
			}),
		),
	)
	for (const [order, mesh] of [paint, body].entries()) {
		mesh.layers.set(FORWARD_LAYER)
		mesh.frustumCulled = false
		mesh.renderOrder = 1 + order
		root.add(mesh)
	}
	function show() {
		geometry.instanceCount = count
		for (const attribute of Object.values(instanced)) attribute.needsUpdate = true
	}
	// Close the ranks over every dab that `gone` names.
	function strike(gone) {
		let kept = 0
		for (let i = 0; i < count; i++) {
			if (gone(i)) continue
			if (kept !== i) {
				centre.copyWithin(kept * 3, i * 3, i * 3 + 3)
				facing.copyWithin(kept * 4, i * 4, i * 4 + 4)
				ink[kept] = ink[i]
				line[kept] = line[i]
				run.copyWithin(kept * 2, i * 2, i * 2 + 2)
			}
			kept++
		}
		const struck = count - kept
		count = kept
		if (struck) show()
		return struck
	}
	// Paint laid on paint adds nothing after the first few coats: a can held still neither uses up the
	// dabs nor darkens the stone past its own colour, and the drawing beneath stays legible.
	function soaked(x, y, z, r, colour) {
		let coats = 0
		for (let i = count - 1; i >= 0; i--) {
			// Flecks and runs are too slight to count as a coat.
			if (run[i * 2] > 0 || facing[i * 4 + 3] < r * 0.5) continue
			const far = Math.hypot(centre[i * 3] - x, centre[i * 3 + 1] - y, centre[i * 3 + 2] - z)
			if (far < r * SPRAY.apart && (ink[i] === colour || ++coats >= SPRAY.coats)) return true
		}
		return false
	}
	function lay(x, y, z, n, r, colour, fall = 0) {
		if (count === SPRAY.most) strike((i) => i < SPRAY.shed)
		centre.set([x, y, z], count * 3)
		facing.set([n.x, n.y, n.z, r], count * 4)
		ink[count] = colour
		line[count] = lines
		run.set([fall, t], count * 2)
		count++
	}
	// True when the stone took it.
	function dab(x, y, z, n, r, colour) {
		if (soaked(x, y, z, r, colour)) return false
		lay(x, y, z, n, r, colour)
		return true
	}

	// The jet: a thin stream from the can to where it lands, and a ring of splash there.
	const wet = own(
		new THREE.MeshBasicMaterial({
			color: 0xd4eefc,
			transparent: true,
			opacity: 0.62,
			depthWrite: false,
		}),
	)
	const stream = new THREE.Mesh(
		own(new THREE.CylinderGeometry(0.026, 0.008, 1, 7, 6).translate(0, 0.5, 0)),
		wet,
	)
	const splash = new THREE.Mesh(own(new THREE.RingGeometry(0.6, 1, 20)), wet)
	const drops = Array.from({ length: 5 }, () => {
		const drop = new THREE.Mesh(stream.geometry, wet)
		drop.scale.set(0.5, 0.07, 0.5)
		return drop
	})
	for (const mesh of [stream, splash, ...drops]) {
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = 8
		mesh.visible = false
		root.add(mesh)
	}
	const rest = stream.geometry.attributes.position.clone()
	scene.add(root)

	// The nearest stone along the eye's line: where, which way it faces, and whether it may be painted.
	function cast({ x, y, z, yaw, pitch }, far) {
		const dx = -Math.sin(yaw) * Math.cos(pitch)
		const dy = Math.sin(pitch)
		const dz = -Math.cos(yaw) * Math.cos(pitch)
		const ex = x + dx * far,
			ez = z + dz * far
		let best = null
		const look = (o, fixture) => {
			if (o.ballsPass) return
			let t0 = 0,
				t1 = best ? best.t : far
			let axis = -1
			const slabs = [
				[x, dx, o.x - o.halfX, o.x + o.halfX],
				[y, dy, o.bottom ?? -Infinity, o.height],
				[z, dz, o.z - o.halfZ, o.z + o.halfZ],
			]
			for (let k = 0; k < 3; k++) {
				const [from, by, lo, hi] = slabs[k]
				if (Math.abs(by) < 1e-9) {
					if (from <= lo || from >= hi) return
					continue
				}
				let u = (lo - from) / by,
					v = (hi - from) / by
				if (u > v) [u, v] = [v, u]
				if (u > t0) {
					t0 = u
					axis = k
				}
				if (v < t1) t1 = v
				if (t0 > t1) return
			}
			// Standing inside a stone, there is no face of it to paint.
			if (axis < 0) return
			const n = new THREE.Vector3()
			n.setComponent(axis, -Math.sign([dx, dy, dz][axis]))
			best = { t: t0, n, o, stone: !fixture && !o.r && !o.turns }
		}
		const pool = architecture.near
			? architecture.near(Math.min(x, ex), Math.max(x, ex), Math.min(z, ez), Math.max(z, ez))
			: architecture.stonework
		for (let i = 0; i < pool.length; i++) look(pool[i], false)
		for (const o of architecture.base ?? []) look(o, false)
		for (const o of extras) look(o, false)
		for (const o of devices() ?? []) look(o, true)
		const t = best ? best.t : far
		const hit = { x: x + dx * t, y: y + dy * t, z: z + dz * t, t, n: best?.n ?? null, stone: false }
		hit.stone = !!best?.stone && !spared(hit, best.o)
		return hit
	}

	let carried = false // the cans are on your belt
	let hand = null // which can is out
	let spraying = null // { latched } while paint is coming out
	let last = null // where the paint last landed
	let water = null // seconds the right button has been down
	let t = 0
	let hands = null
	let swapped = -Infinity
	let shook = -Infinity // when the can last rattled
	const wrist = { yaw: 0, pitch: 0, way: 0, turns: [] }

	const sound = (url, gain, rate = 1) =>
		onBus('world', () => playSample(url, { gain, rate, rateJitter: 0.05 }))
	const rattle = () => sound('/sfx/kept/graffiti.shake--bead-001.ogg', 0.55, 0.92)
	const clink = () => sound('/sfx/kept/graffiti.clink--bead-001.ogg', 0.36, 0.86)

	// A valve opens and shuts much faster than the wash of a distant waterfall.
	const valve = { attack: 0.005, release: 0.004 }
	const hiss = worldLoop('/sfx/kept/graffiti.spray--aerosol-001.ogg', signal, valve)
	const jet = worldLoop('/sfx/kept/aqueduct.channel--trickle-001.ogg', signal, valve)
	let open = null
	function nozzle() {
		let flow = spraying ? hiss : null
		if (water !== null) flow = water >= WASH.tap ? jet : null
		if (open !== flow) {
			open?.()
			if (flow) sound('/sfx/kept/tap--click-in.ogg', 0.52, 1.2)
			else sound('/sfx/kept/tap--click-out.ogg', 0.85, 1.35)
			open = flow
		}
		// Keep asking while held: the first stroke can begin before its sample has decoded.
		if (flow) flow(flow === hiss ? 0.2 : 0.68)
	}
	function stop() {
		spraying = last = null
		nozzle()
	}
	function still() {
		water = null
		stop()
	}
	function hold(next) {
		if (next === hand) return
		still()
		hand = next
		wrist.turns.length = 0
		if (next === null) clink()
		else {
			shook = t
			rattle()
			hiss.warm()
		}
	}

	const between = ([a, b]) => a + Math.random() * (b - a)
	function spray(sight, dt) {
		const hit = cast(sight, SPRAY.far)
		if (!hit.n || !hit.stone) return void (last = null)
		const r = SPRAY.near + SPRAY.spread * hit.t
		const joined =
			last &&
			last.n.equals(hit.n) &&
			Math.hypot(hit.x - last.x, hit.y - last.y, hit.z - last.z) < 1.5
		const from = joined ? last : hit
		const far = Math.hypot(hit.x - from.x, hit.y - from.y, hit.z - from.z)
		const steps = Math.min(40, Math.max(1, Math.ceil(far / (r * 0.5))))
		let took = 0
		for (let k = 1; k <= steps; k++) {
			const s = k / steps
			took += dab(
				from.x + (hit.x - from.x) * s,
				from.y + (hit.y - from.y) * s,
				from.z + (hit.z - from.z) * s,
				hit.n,
				r,
				hand,
			)
		}
		// Two directions that lie in the face, for whatever is thrown about on it.
		const across = side.set(hit.n.z, 0, -hit.n.x)
		if (across.lengthSq() < 0.01) across.set(1, 0, 0)
		const upward = rise.crossVectors(hit.n, across.normalize())
		if (spraying.fresh && took) {
			// The first breath of a can throws a few flecks clear.
			spraying.fresh = false
			for (let i = 0; i < FLECKS.count; i++) {
				const a = Math.random() * Math.PI * 2
				const out = r * (1.2 + Math.random() * (FLECKS.within - 1.2))
				lay(
					hit.x + (across.x * Math.cos(a) + upward.x * Math.sin(a)) * out,
					hit.y + (across.y * Math.cos(a) + upward.y * Math.sin(a)) * out,
					hit.z + (across.z * Math.cos(a) + upward.z * Math.sin(a)) * out,
					hit.n,
					r * (0.1 + 0.16 * Math.random()),
					hand,
				)
			}
		}
		// Paint runs on a wall: after enough line, or once where the can dwells.
		if (Math.abs(hit.n.y) < 0.5) {
			const here = spraying.pool
			if (!here || Math.hypot(hit.x - here.x, hit.y - here.y, hit.z - here.z) > r)
				spraying.pool = { x: hit.x, y: hit.y, z: hit.z, age: 0, run: false }
			else here.age += dt
			spraying.owed -= took ? far : 0
			const pooled = spraying.pool.age > DRIP.pool && !spraying.pool.run
			if (spraying.owed <= 0 || pooled) {
				spraying.owed = between(DRIP.every)
				spraying.pool.run = true
				const aside = (Math.random() - 0.5) * r
				lay(
					hit.x + across.x * aside,
					hit.y - r * 0.4,
					hit.z + across.z * aside,
					hit.n,
					r * DRIP.wide * (0.7 + 0.6 * Math.random()),
					hand,
					between(DRIP.long) * (pooled ? 1.3 : 1),
				)
			}
		}
		last = hit
		show()
	}

	function undo() {
		stop()
		if (!count) return
		const newest = line[count - 1]
		strike((i) => line[i] === newest)
		sound('/sfx/kept/tap--click-soft.ogg', 0.8)
	}

	const up = new THREE.Vector3(0, 1, 0)
	const side = new THREE.Vector3()
	const rise = new THREE.Vector3()
	const toward = new THREE.Vector3()
	function wash(sight) {
		const hit = cast(sight, WASH.far)
		// From just below and to the left of the eye, where the glove holds the can.
		const fx = sight.x - 0.13 * Math.cos(sight.yaw) - 0.3 * Math.sin(sight.yaw)
		const fy = sight.y - 0.17
		const fz = sight.z + 0.13 * Math.sin(sight.yaw) - 0.3 * Math.cos(sight.yaw)
		toward.set(hit.x - fx, hit.y - fy, hit.z - fz)
		const reach = toward.length()
		stream.visible = true
		stream.position.set(fx, fy, fz)
		stream.quaternion.setFromUnitVectors(up, toward.normalize())
		stream.scale.set(1, reach, 1)
		// The stream wavers as water does.
		const p = stream.geometry.attributes.position
		for (let i = 0; i < p.count; i++) {
			const along = rest.getY(i)
			const sway = 0.02 * along * Math.sin(t * 31 - along * 9)
			p.setX(i, rest.getX(i) + sway)
			p.setZ(i, rest.getZ(i) + 0.6 * sway)
		}
		p.needsUpdate = true
		for (const [i, drop] of drops.entries()) {
			const along = (t * 2.3 + i / drops.length) % 1
			drop.visible = true
			drop.position.set(fx, fy, fz).addScaledVector(toward, along * reach)
			drop.quaternion.copy(stream.quaternion)
		}
		splash.visible = !!hit.n
		if (hit.n) {
			const beat = (t * 5) % 1
			splash.position.set(hit.x, hit.y, hit.z).addScaledVector(hit.n, 0.02)
			splash.quaternion.setFromUnitVectors(toward.set(0, 0, 1), hit.n)
			splash.scale.setScalar(0.05 + 0.16 * beat)
			// A run is washed anywhere along its fall.
			strike((i) => {
				const fallen = Math.min(Math.max(centre[i * 3 + 1] - hit.y, 0), run[i * 2])
				return (
					Math.hypot(
						centre[i * 3] - hit.x,
						centre[i * 3 + 1] - fallen - hit.y,
						centre[i * 3 + 2] - hit.z,
					) < WASH.wide
				)
			})
		}
	}

	signal.addEventListener(
		'abort',
		() => {
			root.removeFromParent()
			for (const group of hands ?? []) group.removeFromParent()
			for (const o of owned) o.dispose()
			box.dispose()
		},
		{ once: true },
	)

	return {
		// Whether the cans have left the shelf.
		get carried() {
			return carried
		},
		// The can that is out, or null with the ball in hand.
		get hand() {
			return hand
		},
		get dabs() {
			return count
		},
		// For the thumb's button: what the next turn of the wheel would bring out.
		get next() {
			if (!carried) return null
			const then = hand === null ? 0 : hand + 1
			return then < PAINTS.length ? PALETTE[PAINTS[then].role] : PALETTE.ammo
		},
		take(colour) {
			carried = true
			hold(colour)
		},
		putBack() {
			carried = false
			hold(null)
		},
		// The wheel, Q, or the thumb's can button: ball, red, green, violet and the ball again.
		swap(by = 1) {
			if (!carried || performance.now() - swapped < 140) return carried
			swapped = performance.now()
			const places = PAINTS.length + 1
			const at = hand === null ? 0 : hand + 1
			const to = (((at + Math.sign(by)) % places) + places) % places
			hold(to ? to - 1 : null)
			return true
		},
		// A click or a tap. True when a can answered it and no ball is to be thrown. A finger, having no
		// button to hold down, starts the paint with one tap and stops it with the next.
		press(button) {
			if (hand === null) return false
			if (spraying?.latched && !button) stop()
			else {
				stop()
				spraying = { latched: !button, fresh: true, owed: between(DRIP.every), pool: null }
				nozzle()
				lines++
			}
			return true
		},
		release() {
			if (spraying && !spraying.latched) stop()
		},
		// The right button, or the thumb's beckon. True when a can answered it.
		rinse() {
			if (hand === null) return false
			stop()
			water = 0
			jet.warm()
			return true
		},
		// Let go soon and it was only an undo.
		rinsed() {
			if (water !== null && water < WASH.tap) undo()
			water = null
			nozzle()
		},
		// A press that was called off: neither paint nor water, and no undo.
		still,
		// A live fight is fought on clean stone. The paint is there again afterwards.
		hide(on) {
			root.visible = !on
		},
		update(dt, sight, busy) {
			stream.visible = splash.visible = false
			for (const drop of drops) drop.visible = false
			if (!dt) return still()
			t += dt
			if (busy && hand !== null) hold(null)
			paint.material.uniforms.now.value = t
			body.material.uniforms.lift.value = BODY * (1 - 0.6 * night.value)
			if (hand === null) return
			// A shake is the eye thrown to and fro, quicker and oftener than anyone aims.
			const turned = Math.atan2(Math.sin(sight.yaw - wrist.yaw), Math.cos(sight.yaw - wrist.yaw))
			const tipped = sight.pitch - wrist.pitch
			wrist.yaw = sight.yaw
			wrist.pitch = sight.pitch
			const most = Math.abs(turned) > Math.abs(tipped) ? turned : tipped
			if (Math.abs(most) / dt > SHAKE.quick) {
				const way = Math.sign(most) * (most === turned ? 1 : 2)
				if (way === -wrist.way) wrist.turns.push(t)
				wrist.way = way
			}
			while (wrist.turns.length && wrist.turns[0] < t - SHAKE.within) wrist.turns.shift()
			if (
				wrist.turns.length >= SHAKE.turns &&
				t - shook > SHAKE.lasts &&
				!spraying &&
				water === null
			) {
				wrist.turns.length = 0
				shook = t
				rattle()
			}
			if (water !== null) {
				water += dt
				if (water >= WASH.tap) wash(sight)
			} else if (spraying) spray(sight, dt)
			nozzle()
		},
		// After the glove is drawn: the can stands in it where the ball would lie.
		dress(glove) {
			if (!hands) {
				const can = canKit(own)
				hands = PAINTS.map((_, i) => {
					const group = can(i)
					glove.ball.parent.add(group)
					return group
				})
			}
			for (const [i, group] of hands.entries()) {
				group.visible = i === hand
				if (!group.visible) continue
				const { ball } = glove
				if (!ball.geometry.boundingSphere) ball.geometry.computeBoundingSphere()
				const r = ball.geometry.boundingSphere.radius * ball.scale.x
				group.scale.setScalar(r * 0.62)
				group.position.copy(ball.position)
				group.position.y -= r * 0.75
				group.rotation.set(spraying || water !== null ? -0.5 : -0.18, 0.5, 0.1)
				// A rattle shows in the hand: up and down, twisting, and still again.
				const since = (t - shook) / SHAKE.lasts
				if (since >= 0 && since < 1) {
					const swing = Math.sin(since * Math.PI * 7) * (1 - since)
					group.position.y += r * 0.55 * swing
					group.rotation.z += 0.42 * swing
					group.rotation.x += 0.2 * swing
				}
				ball.visible = false
			}
		},
	}
}
