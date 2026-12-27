import * as THREE from 'three'
import { onBus, worldLoop } from '../../core/audio.js'
import { NOISE } from '../../core/noise.js'
import { FORWARD_LAYER } from '../../core/stylepass.js'
import { SEA_BED, seaBelow } from './courts/skyline.js'
import { playSound } from './sound-uses.js'
import T from './tune.js'

// Walk off the World and you drop past the undersides of the islands into the clouds, where the
// wind catches you, and you fly. Speed is what you have: look down and you dive and gather it, look
// up and you spend it on height, and low along the clouds they tear into spray and give you more.
// Jump, and the wind throws you home, the higher the faster you were going.
// All that is for whoever has once called the wind with a jump, on any fall. Until then, and whenever you
// only slipped and do nothing or just keep walking, it catches you early and lifts you straight back.
// Only the lens falls. The player already stands on the ground the wind will bring you to, so
// nothing in the flight can be reached, set off or lost.
//
// Every time is in seconds, every length in metres.
export const SWOOP = {
	drop: 2.8, // from the edge until the wind catches you
	slip: 1.5, // but this soon, and straight home, if you only slipped
	meant: 0.5, // turn your head this far on the way down, in radians, and you meant to fall
	meantKey: 0.3, // or steer sideways this long
	back: 2.5, // how far from the edge it sets you down, where there is room
	idle: 6, // this long without steering and it takes you home; a key held still counts half
	deaf: 0.5, // a jump this soon after the edge or the catch was meant for the fall
	fallSpeed: 15,
	catchTime: 0.9, // the bend from falling to flying
	caught: 19, // how fast you come out of it
	slowest: 7,
	cruise: 14,
	fastest: 42,
	weight: 18, // what a dive gives you and a climb costs, in metres a second each second
	drag: 0.1, // how soon you lose what you have above a cruise
	recover: 0.7, // and win back what you lack
	stall: 11, // slower than this your nose sinks
	bank: 2.1, // how fast the sideways keys turn you, in radians a second
	tuck: 1.7, // how fast the forward and back keys tip you
	ceiling: -23.5, // below the lowest stone (-21.1), so there is nothing to hit
	skim: 5, // this near the clouds they start to carry you
	lift: 11, // speed won each second right down on them
	turnBack: 1.6, // how hard the catch swings you round to see the islands from beneath
	level: 0.2, // and how far up it tips your gaze
	range: 66, // past this the wind leans you back round
	homeSpeed: 24,
	throwSpeed: 58,
	slowThrow: 18, // up to this speed it only carries you home
	fastThrow: 38, // and from this it throws you as high as it can
	lookout: 58, // how high that is
	rideLimit: 45, // whoever carries you, you are home by then
	hint: 6, // how often the wind shows you which way it would take you
}

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const within = (o, x, z, margin) =>
	Math.abs(x - o.x) < o.halfX + margin && Math.abs(z - o.z) < o.halfZ + margin
const heading = (yaw, pitch, out) =>
	out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))

// A flat scrap of cloud with a hard, ragged edge: how far inside it you are, below nought outside.
// `eaten` wears it away from the edges in.
const RAGGED = /* glsl */ `${NOISE}
	float ragged(vec2 at, float seed, float eaten) {
		float r = length(at * vec2(1.0, 1.0 + 0.45 * at.x));
		return 0.66 - r + (isleFbm(at * vec2(1.5, 2.6) + seed) - 0.47) * 1.5 * (1.0 - r * 0.45) - eaten;
	}
	float cut(float d) { float w = max(fwidth(d), 0.004); return smoothstep(-w, w, d); }`

// Shreds of cloud that stay put while you rush past them. The painted cloud sea is too far off to
// show that you are moving.
function cloudShreds(scene, signal) {
	const COUNT = 90
	const BOX = 44
	const geometry = new THREE.InstancedBufferGeometry()
	geometry.setAttribute(
		'position',
		new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
	)
	geometry.setIndex([0, 1, 2, 0, 2, 3])
	const seeds = new Float32Array(COUNT * 4)
	for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
	geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
	geometry.instanceCount = COUNT
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: { uEye: { value: new THREE.Vector3() }, uShow: { value: 0 }, uSea: { value: 0 } },
		vertexShader: /* glsl */ `
			attribute vec4 seed;
			uniform vec3 uEye;
			uniform float uSea;
			varying vec2 vAt;
			varying float vSeed;
			varying float vFade;
			varying float vAbove;
			void main() {
				vec3 centre = uEye + (fract(seed.xyz - uEye / ${BOX}.0) - 0.5) * ${BOX}.0;
				float size = mix(0.7, 2.6, seed.w * seed.w);
				vec4 eye = viewMatrix * vec4(centre, 1.0);
				float away = length(eye.xyz);
				vFade = smoothstep(1.5, 5.0, away) * (1.0 - smoothstep(13.0, 21.0, away))
					* (1.0 - smoothstep(-13.0, -5.0, centre.y));
				vAt = position.xy;
				vSeed = seed.w * 40.0;
				eye.xy += position.xy * vec2(size * 1.9, size);
				// They sink into the sea softly; it would cut them flat.
				vAbove = centre.y + position.x * size * 1.9 * viewMatrix[1][0] + position.y * size * viewMatrix[1][1] - uSea;
				gl_Position = projectionMatrix * eye;
			}`,
		fragmentShader: /* glsl */ `${RAGGED}
			uniform float uShow;
			varying vec2 vAt;
			varying float vSeed;
			varying float vFade;
			varying float vAbove;
			void main() {
				float d = ragged(vAt, vSeed + 3.0, 0.7 * (1.0 - vFade));
				float ink = cut(d);
				if (ink < 0.01) discard;
				float lit = cut(d - 0.16 + vAt.y * 0.2);
				vec3 tone = mix(vec3(0.78, 0.77, 0.87), vec3(1.0, 0.95, 0.88), lit);
				gl_FragColor = vec4(tone, ink * min(1.0, vFade * 3.0) * uShow * 0.8 * smoothstep(0.0, 0.8, vAbove));
				#include <colorspace_fragment>
			}`,
	})
	const mesh = new THREE.Mesh(geometry, material)
	mesh.frustumCulled = false
	mesh.visible = false
	mesh.layers.set(FORWARD_LAYER)
	scene.add(mesh)
	signal.addEventListener('abort', () => (geometry.dispose(), material.dispose()), { once: true })
	return (eye, show) => {
		mesh.visible = show > 0
		if (!eye) return
		material.uniforms.uEye.value.copy(eye)
		material.uniforms.uShow.value = show
		material.uniforms.uSea.value = seaBelow(eye.y)
	}
}

// Cloud torn loose: spray off the sea where you skim it, and soft wisps the wind draws upwards.
// Each stays where it was thrown and goes its own way, so in a turn you see the furrow you cut.
function tornCloud(scene, signal) {
	const COUNT = 480
	const geometry = new THREE.InstancedBufferGeometry()
	geometry.setAttribute(
		'position',
		new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
	)
	geometry.setIndex([0, 1, 2, 0, 2, 3])
	const from = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(-99), 4)
	const going = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4)
	const shape = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4)
	const all = { from, going, shape }
	for (const name in all) geometry.setAttribute(name, all[name].setUsage(THREE.DynamicDrawUsage))
	geometry.instanceCount = COUNT
	const material = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: { uNow: { value: 0 }, uSea: { value: 0 } },
		vertexShader: /* glsl */ `
			attribute vec4 from; // where, and when
			attribute vec4 going; // how fast, and how heavy
			attribute vec4 shape; // width, height, life, and which scrap it is; a wisp is nought
			uniform float uNow, uSea;
			varying vec2 vAt;
			varying float vFade, vAbove, vWorn, vScrap;
			void main() {
				float age = uNow - from.w, k = age / max(shape.z, 0.01);
				vec3 centre = from.xyz + going.xyz * age;
				centre.y -= 0.5 * going.w * age * age;
				vec4 eye = viewMatrix * vec4(centre, 1.0);
				vec2 off = position.xy * shape.xy * (0.6 + 0.9 * k);
				vScrap = shape.w;
				vWorn = smoothstep(0.35, 1.0, k) * 0.75 + 0.6 * (1.0 - smoothstep(0.0, 0.1, k));
				if (vScrap > 0.0) {
					// Close before your eyes it wears to threads, or one scrap would hide the whole flight.
					float near = 1.0 - smoothstep(3.0, 9.0, -eye.z);
					vWorn += 0.8 * near * (1.0 - smoothstep(1.6, 3.4, length(eye.xy)));
					vWorn += 0.8 * (1.0 - smoothstep(1.2, 3.0, length(eye.xyz)));
					// It trails out along the way it is flying, as torn stuff does.
					vec2 way = (viewMatrix * vec4(going.xyz - vec3(0.0, going.w * age * 0.6, 0.0), 0.0)).xy;
					way = normalize(way + vec2(0.001, 0.0));
					off = off.x * way + off.y * vec2(-way.y, way.x);
				}
				eye.xy += off;
				vAt = position.xy;
				vAbove = centre.y + off.x * viewMatrix[1][0] + off.y * viewMatrix[1][1] - uSea;
				vFade = step(0.0, age) * step(k, 1.0) * smoothstep(0.0, 0.12, k) * (1.0 - k)
					* smoothstep(0.6, 2.5, -eye.z);
				gl_Position = vFade > 0.0 ? projectionMatrix * eye : vec4(2.0, 2.0, 2.0, 1.0);
			}`,
		fragmentShader: /* glsl */ `${RAGGED}
			varying vec2 vAt;
			varying float vFade, vAbove, vWorn, vScrap;
			void main() {
				if (vScrap > 0.0) {
					float d = ragged(vAt, vScrap, vWorn);
					float ink = cut(d) * cut(vAbove);
					if (ink < 0.01) discard;
					// Two flat tones, as if cut from paper: lit, and a shaded underside.
					float lit = cut(d - 0.13 + vAt.y * 0.12);
					gl_FragColor = vec4(mix(vec3(0.74, 0.76, 0.87), vec3(1.0, 0.97, 0.91), lit), ink * 0.96);
					#include <colorspace_fragment>
					return;
				}
				float body = 1.0 - smoothstep(0.25, 1.0, length(vAt));
				vec3 tone = mix(vec3(0.80, 0.80, 0.90), vec3(1.0, 0.97, 0.91), smoothstep(-0.5, 0.4, vAt.y));
				gl_FragColor = vec4(tone, body * vFade * 0.85 * smoothstep(-0.2, 0.7, vAbove));
				#include <colorspace_fragment>
			}`,
	})
	const mesh = new THREE.Mesh(geometry, material)
	mesh.frustumCulled = false
	mesh.visible = false
	mesh.layers.set(FORWARD_LAYER)
	scene.add(mesh)
	signal.addEventListener('abort', () => (geometry.dispose(), material.dispose()), { once: true })
	let next = 0
	let now = 0
	return {
		tear(x, y, z, vx, vy, vz, { weight = 0, wide = 1, tall = 1, life = 1, scrap = 0 }) {
			from.setXYZW(next, x, y, z, now)
			going.setXYZW(next, vx, vy, vz, weight)
			shape.setXYZW(next, wide, tall, life, scrap)
			next = (next + 1) % COUNT
			for (const name in all) all[name].needsUpdate = true
		},
		step(dt, sea) {
			now += dt
			mesh.visible = true
			material.uniforms.uNow.value = now
			material.uniforms.uSea.value = sea
		},
		clear() {
			mesh.visible = false
			for (let i = 0; i < COUNT; i++) from.setW(i, -99)
			from.needsUpdate = true
		},
	}
}

// Make this before anything that moves joins the stonework: what is there now is the still ground.
// `known` is whether you have called the wind in an earlier walk.
export function cloudSwoop(scene, architecture, fallY, signal, known = false) {
	const still = [...architecture.stonework]
	const middle = { x: 0, z: 0 }
	for (const o of still) {
		middle.x += o.x / still.length
		middle.z += o.z / still.length
	}
	const shreds = cloudShreds(scene, signal)
	const torn = tornCloud(scene, signal)
	const wind = worldLoop('/sfx/kept/you.wind--rushing-loop-003.ogg', signal)
	const play = (id, how) => onBus('world', () => playSound(id, how))

	const eye = new THREE.Vector3()
	const velocity = new THREE.Vector3()
	const want = new THREE.Vector3()
	const step = new THREE.Vector3()
	let phase = null // 'drop' | 'fly' | 'carried' | 'home'
	let age = 0
	let speed = 0
	let roll = 0
	let tip = 0
	let fov = 74
	let steered = false
	let quiet = 0 // since you last steered
	let turn = 0 // how hard the keys bank you now
	let nod = 0 // and tip you
	let skimming = 0
	let rising = 0
	let spray = 0
	let hint = 0
	let heldAtCatch = null
	let astray = false // fell at a wrong turn, so no flight this time
	let knows = known // you have called the wind yourself
	let yours = false // and had before this fall began, so it is yours to fly
	let slipped = null // how you looked and leaned as you went over, until you show you meant to fall
	let edge = null // where you went over
	let column = null // the open air you drop down and are carried up
	let roof = Infinity // the first stone above it
	let haven = null // broad, still ground you last stood on
	let landing = null
	let path = null
	let looked = null
	let asked = -Infinity
	let awaited = null // where someone is who comes to fetch you
	let rider = null // who carries you

	const stillFloor = (x, y, z) => {
		// Altamesa's own ground is no block of stone, but you stand on it all the same.
		let ground = y >= 0 && architecture.onFloor({ x, z }) ? 0 : -Infinity
		for (const o of still)
			if (o.height <= y && o.height > ground && within(o, x, z, 0)) ground = o.height
		return ground
	}
	const level = (x, y, z) => Math.abs(stillFloor(x, y + 0.5, z) - y) < 0.5
	// Leaning on a wall is not being in it, so allow 5 cm.
	const walled = (x, y, z) =>
		still.some(
			(o) => o.height > y + 0.6 && (o.bottom ?? 0) < y + 1 && within(o, x, z, T.radius - 0.05),
		)

	// Remember ground with room all round it. A lip, a ferry or a closing door is none.
	function stand(p) {
		if (haven && Math.hypot(p.x - haven.x, p.z - haven.z) < 0.4 && Math.abs(p.y - haven.y) < 0.4)
			return
		if (asked !== -Infinity && Math.hypot(p.x - asked.x, p.z - asked.z) < 0.15) return
		asked = { x: p.x, z: p.z }
		if (roomy(p.x, p.y, p.z)) haven = { x: p.x, y: p.y, z: p.z }
	}
	function roomy(x, y, z) {
		if (Math.abs(stillFloor(x, y + 0.05, z) - y) > 0.06) return false
		for (let i = 0; i < 8; i++) {
			const a = (i * Math.PI) / 4
			if (!level(x + Math.sin(a) * 0.8, y, z + Math.cos(a) * 0.8)) return false
		}
		return true
	}

	// A few steps back from the edge you went over, as far as the ground stays broad and flat.
	function stepBack(at) {
		const far = Math.hypot(edge.x - at.x, edge.z - at.z)
		if (far < 0.05) return at
		let back = at
		for (let d = 0.25; d <= SWOOP.back; d += 0.25) {
			const x = at.x - ((edge.x - at.x) / far) * d
			const z = at.z - ((edge.z - at.z) / far) * d
			if (!roomy(x, at.y, z) || stops(x, at.y, z)) break
			back = { x, y: at.y, z }
		}
		return back
	}

	// On a wall top or a narrow bridge nowhere is broad: the spot with most ground about it will do.
	function middleOf(at) {
		let best = null
		for (let i = 0; i < 16; i++) {
			const a = (i * Math.PI) / 8
			for (let r = 0; r <= 2; r += 0.25) {
				const x = at.x + Math.sin(a) * r
				const z = at.z + Math.cos(a) * r
				if (!level(x, at.y, z) || walled(x, at.y, z)) break
				// Against a kerb your feet have no room, though your eyes do.
				if (stops(x, at.y, z)) continue
				let room = 0
				for (let j = 0; j < 8; j++)
					for (const d of [0.25, 0.5, 0.75])
						if (
							level(x + Math.sin((j * Math.PI) / 4) * d, at.y, z + Math.cos((j * Math.PI) / 4) * d)
						)
							room++
				if (!best || room > best.room)
					best = { x, y: Math.max(stillFloor(x, at.y + 0.5, z), at.y - 0.5), z, room }
			}
		}
		return best?.room >= 5 ? { x: best.x, y: best.y, z: best.z } : null
	}

	const stops = (x, y, z) =>
		still.some(
			(o) => o.height > y + 0.26 && (o.bottom ?? 0) < y + 1 && within(o, x, z, T.radius - 0.02),
		)

	// Whichever way has the most ground before it, so a key still held does not walk you off again, and
	// of those the one nearest to the way you were going.
	function wayOn(at, going) {
		let best = null
		for (let i = 0; i < 16; i++) {
			const yaw = going + (i * Math.PI) / 8
			let run = 0
			let { x, y, z } = at
			const dx = -Math.sin(yaw) * 0.25
			const dz = -Math.cos(yaw) * 0.25
			while (run < 6) {
				// As your feet do: a kerb or a wall stops you, and you slide along it.
				if (!stops(x + dx, y, z + dz)) {
					x += dx
					z += dz
				} else if (!stops(x + dx, y, z)) x += dx
				else if (!stops(x, y, z + dz)) z += dz
				if (!level(x, y, z)) break
				y = stillFloor(x, y + 0.5, z)
				run += 0.25
			}
			const score = run + 1.5 * Math.cos(yaw - going)
			if (!best || score > best.score) best = { yaw, score }
		}
		return wrap(best.yaw)
	}

	// Give the player time to stop over the paving, even if they are headed past it.
	function nothingBelow(p, move, yaw) {
		if (architecture.floor(p.x, p.y, p.z) > fallY) return false
		const s = Math.sin(yaw)
		const c = Math.cos(yaw)
		const ways = [
			[p.vx, p.vz],
			[(move.x * c + move.z * s) * T.speed, (move.z * c - move.x * s) * T.speed],
		]
		return ways.every(([vx, vz]) => {
			let previousBottom = p.y
			for (let t = 0; t < 2; t += 0.06) {
				const y = p.y + p.vy * t - 0.5 * T.gravity * t * t
				// From Lasagna's head you can drop more than a metre between samples and miss the bridge.
				const top = Math.max(previousBottom, y + 0.3)
				const bottom = Math.max(fallY, y - 0.7)
				if (architecture.floor(p.x + vx * t, top, p.z + vz * t) > bottom) return false
				if (y < fallY) return true
				previousBottom = bottom
			}
			return true
		})
	}

	function openColumn(p) {
		const cx = p.x + p.vx * 0.35
		const cz = p.z + p.vz * 0.35
		const blocks = (x, z) =>
			architecture.onFloor({ x, z }) ||
			still.some(
				(o) => o.height > SWOOP.ceiling && (o.bottom ?? 0) < p.y + 4 && within(o, x, z, 0.7),
			)
		for (let ring = 0; ring < 14; ring++)
			for (let i = 0; i < (ring ? ring * 6 : 1); i++) {
				const a = (i / (ring * 6 || 1)) * Math.PI * 2
				const x = cx + Math.sin(a) * ring * 0.5
				const z = cz + Math.cos(a) * ring * 0.5
				if (!blocks(x, z)) return { x, z }
			}
		return { x: p.x, z: p.z }
	}

	// Forward and back are only a child trying to walk; looking about or a new sideways key is steering.
	function meansIt(dt, move, yaw, pitch) {
		slipped ??= { yaw, pitch, aside: move.x, steering: 0 }
		if (astray || !yours) return false
		const aside = Math.abs(move.x) > 0.5 && move.x * slipped.aside <= 0
		if (!aside && Math.abs(move.x) < 0.3) slipped.aside = 0
		slipped.steering += aside ? dt : 0
		return (
			slipped.steering > SWOOP.meantKey ||
			Math.hypot(wrap(yaw - slipped.yaw), pitch - slipped.pitch) > SWOOP.meant
		)
	}

	// Bend into the open column, ride it up past the edge, then come down on the ground. With speed to
	// spare it throws you on up the column, and you see the whole World before you sink back.
	function goHome(yaw, pitch) {
		phase = 'home'
		age = 0
		const over = Math.max(edge.y, landing.y) + T.eye + 2
		const flung = smoothstep(speed, SWOOP.slowThrow, SWOOP.fastThrow)
		const apex = Math.min(lerp(over, Math.max(SWOOP.lookout, over + 20), flung), roof - 3)
		const high = apex > over + 8
		const top = high ? over + 1.5 : over
		const low = clamp(eye.y, SWOOP.ceiling - 6, Math.max(SWOOP.ceiling, eye.y))
		const away = Math.hypot(eye.x - column.x, eye.z - column.z)
		const pace = high ? lerp(SWOOP.homeSpeed, SWOOP.throwSpeed, flung) : SWOOP.homeSpeed
		const legs = []
		const at = eye.clone()
		// As fast as you truly move: under the islands the thick air has already stopped your climb, and
		// a bend begun any quicker would carry you up into the stone.
		const going = velocity.clone().setY(rising)
		const leg = (to, leaving, time) => {
			legs.push({ from: at.clone(), out: going.clone(), to, leaving, time })
			at.copy(to)
			going.copy(leaving)
		}
		// Always bend first, even from inside the column: only straight up is there no stone.
		leg(
			new THREE.Vector3(column.x, low, column.z),
			new THREE.Vector3(0, pace, 0),
			clamp((away + 6) / Math.max(pace, speed), 0.8, 2.4),
		)
		const onward = (vy) =>
			new THREE.Vector3((landing.x - column.x) * 0.4, vy, (landing.z - column.z) * 0.4)
		if (high) {
			leg(
				new THREE.Vector3(column.x, apex, column.z),
				new THREE.Vector3(),
				((apex - at.y) / pace) * 1.8,
			)
			const sink = apex - top
			leg(new THREE.Vector3(column.x, top, column.z), onward(-5), 1 + sink / 19)
		} else
			leg(
				new THREE.Vector3(column.x, top, column.z),
				onward(4),
				Math.max(0.5, ((top - at.y) / pace) * 1.15),
			)
		const down = new THREE.Vector3(landing.x, landing.y + T.eye, landing.z)
		const last = clamp(at.distanceTo(down) / 9, 0.75, 2.2)
		leg(down, new THREE.Vector3(0, -2.5, 0), last)
		const total = legs.reduce((sum, l) => sum + l.time, 0)
		const inward = Math.atan2(column.x - middle.x, column.z - middle.z)
		path = { legs, total, last, high, inward, yaw, pitch, aside: 0, up: 0 }
		looked = { yaw, pitch }
		play('you.gust', { gain: 1 })
	}

	// Where the wind turns your head on the way: over the World from the top, then the way you will
	// stand. You may look about as you please until it sets you down.
	function gaze(yaw, pitch) {
		const { total, last, high } = path
		path.aside += wrap(yaw - looked.yaw)
		path.up += pitch - looked.pitch
		const back = high
			? smoothstep(age, total - last - 1.3, total - 0.15)
			: smoothstep(age / total, 0, 0.8)
		let toYaw = path.yaw
		let toPitch = path.pitch
		if (high) {
			const apexAt = total - last - path.legs.at(-2).time
			toYaw += wrap(path.inward - toYaw) * smoothstep(age, 0, apexAt * 0.6)
			toPitch = lerp(toPitch, 0.35, smoothstep(age, 0, apexAt * 0.4))
			toPitch = lerp(toPitch, -0.5, smoothstep(age, apexAt * 0.4, apexAt))
		}
		looked.yaw = toYaw + wrap(landing.yaw - toYaw) * back + path.aside * (1 - back)
		looked.pitch = clamp(lerp(toPitch, landing.pitch, back) + path.up * (1 - back), -1.35, 1.3)
	}

	// Low over the clouds you cut a furrow. It opens a little way ahead, so you see it tear: two wings
	// flung up and out as you pass between them, and a ragged lip left lying along either side.
	function plough(dt, yaw) {
		const quick = smoothstep(speed, SWOOP.cruise, SWOOP.fastest)
		spray += skimming * dt * lerp(22, 190, quick)
		const s = Math.sin(yaw)
		const c = Math.cos(yaw)
		while (spray >= 1) {
			spray--
			const side = Math.random() < 0.5 ? -1 : 1
			const lip = Math.random() < 0.22
			const ahead = 5 + speed * (0.12 + Math.random() * 0.2)
			const out = side * (lip ? 1.8 + Math.random() * 1.2 : 0.9 + Math.random() * 0.8)
			const fling = side * (lip ? 0.7 : lerp(2.5, 9, quick) * (0.5 + Math.random() * 0.7))
			const size = lerp(0.3, 0.85, quick) * (0.45 + Math.random() ** 2 * 0.9)
			torn.tear(
				eye.x - s * ahead + c * out,
				SEA_BED + 0.1,
				eye.z - c * ahead - s * out,
				c * fling - s * speed * 0.12,
				lip ? 0.35 : lerp(2.6, 8.5, quick) * (0.45 + Math.random() * 0.75),
				-s * fling - c * speed * 0.12,
				{
					weight: lip ? 0.1 : 9,
					wide: size * (lip ? 2.2 : 1.9),
					tall: size * (lip ? 0.6 : 0.65),
					life: lip ? 3 + Math.random() : 0.9 + Math.random() * 0.8,
					scrap: 1 + Math.random() * 60,
				},
			)
		}
	}

	// From someone's back down to the ground: over the open column and in, or from straight above it.
	// Where stone stands in the last leg of both, that leg is the one every fall ends with. False if
	// there is no clear way even to that.
	function setDown(yaw, pitch) {
		const solid = [...still, ...architecture.base]
		const over = Math.max(edge.y, landing.y) + T.eye + 2
		const start = eye.clone()
		const top = new THREE.Vector3(column.x, over, column.z)
		const down = new THREE.Vector3(landing.x, landing.y + T.eye, landing.z)
		const roofless = (to) => {
			let high = Math.max(start.y, over)
			for (let k = 0; k <= 1; k += 0.05) {
				const [x, z] = [lerp(start.x, to.x, k), lerp(start.z, to.z, k)]
				for (const o of solid) if (within(o, x, z, 1.5)) high = Math.max(high, o.height)
			}
			return [start.clone().setY(high + 2), to.clone().setY(high + 2)]
		}
		const blocked = () =>
			solid.some(
				(o) =>
					eye.y - 0.3 < o.height && eye.y + 0.3 > (o.bottom ?? 0) && within(o, eye.x, eye.z, 0.3),
			)
		const direct = [top]
		const above = [...roofless(top), top]
		const upright = roofless(down)
		for (const [stops, moving, whole] of [
			[direct, true, true],
			[direct, false, true],
			[above, false, true],
			[upright, false, true],
			[direct, false, false],
			[above, false, false],
		]) {
			const legs = []
			let from = start
			let out = moving ? velocity.clone() : new THREE.Vector3()
			const leg = (to, leaving, time) => {
				legs.push({ from, out, to, leaving, time })
				from = to
				out = leaving
			}
			for (const to of stops)
				leg(
					to,
					to === top
						? new THREE.Vector3((down.x - top.x) * 0.4, -1, (down.z - top.z) * 0.4)
						: new THREE.Vector3(),
					Math.max(0.7, from.distanceTo(to) / 11),
				)
			const last = clamp(from.distanceTo(down) / 9, 0.75, 4)
			leg(down, new THREE.Vector3(0, -2.5, 0), last)
			const total = legs.reduce((sum, l) => sum + l.time, 0)
			path = { legs, total, last, high: false, yaw, pitch, aside: 0, up: 0 }
			let clear = true
			for (let t = 0; clear && t < total - (whole ? 0.15 : last); t += 0.04) {
				ride(t)
				clear = !blocked()
			}
			eye.copy(start)
			if (!clear) continue
			phase = 'home'
			age = 0
			rider = null
			looked = { yaw, pitch }
			return true
		}
		return false
	}

	// Now and then wisps stream upwards before you: that is the way home.
	function beckonUp(yaw) {
		for (let i = 0; i < 26; i++) {
			const a = yaw + (Math.random() - 0.5) * 1.5
			const ahead = 9 + Math.random() * 15
			torn.tear(
				eye.x + velocity.x * 0.5 - Math.sin(a) * ahead,
				Math.max(SEA_BED, eye.y - 12) + Math.random() * 9,
				eye.z + velocity.z * 0.5 - Math.cos(a) * ahead,
				velocity.x * 0.45,
				15 + Math.random() * 12,
				velocity.z * 0.45,
				{
					wide: 0.12 + Math.random() * 0.16,
					tall: 1.8 + Math.random() * 2.4,
					life: 1.1 + Math.random() * 0.7,
				},
			)
		}
		play('you.gust', { gain: 0.22, rate: 1.3 })
	}

	function ride(t = age) {
		let leg = path.legs[0]
		for (const next of path.legs) {
			leg = next
			if (t <= leg.time || leg === path.legs.at(-1)) break
			t -= leg.time
		}
		const k = clamp(t / leg.time, 0, 1)
		const k2 = k * k
		const k3 = k2 * k
		eye
			.copy(leg.from)
			.multiplyScalar(2 * k3 - 3 * k2 + 1)
			.addScaledVector(leg.out, (k3 - 2 * k2 + k) * leg.time)
			.addScaledVector(leg.to, 3 * k2 - 2 * k3)
			.addScaledVector(leg.leaving, (k3 - k2) * leg.time)
		eye.y = Math.max(eye.y, SEA_BED + 1)
	}

	return {
		get active() {
			return phase !== null
		},
		get ground() {
			return landing
		},
		get knows() {
			return knows
		},
		stand,
		// Your fall, for whoever would come and fetch you: `over` is the open air to let you down
		// through, or null where stone hangs above it. Only to be read.
		get flight() {
			if (!phase) return null
			const y = Math.max(edge.y, landing.y) + T.eye + 5
			return { phase, age, eye, velocity, over: roof < Infinity ? null : { ...column, y } }
		},
		// Someone is on the way, and is at `at` now; null once they are not. Until then the wind does
		// not take you home by itself, and turns you to see them come.
		await(at) {
			awaited = at
		},
		// They have you. `carrier(dt, eye, velocity)` moves the lens each frame, and returns true where
		// you are to be let down.
		carry(carrier) {
			if (phase !== 'fly') return false
			phase = 'carried'
			age = 0
			awaited = null
			rider = carrier
			looked = { yaw: null, pitch: 0, way: null, free: false }
			return true
		},
		// Over the edge for good? Then says where the wind will put you down.
		falls(p, move, yaw, lastSafe) {
			if (phase || p.grounded || p.vy >= 0) return null
			if (p.y > lastSafe.y - 0.6 && p.y > fallY) return null
			if (p.y > fallY && !nothingBelow(p, move, yaw)) return null
			edge = { x: p.x, y: Math.max(p.y, lastSafe.y), z: p.z }
			// The snake takes her stair with her at night, and a haven on it is no ground any more.
			if (haven && !level(haven.x, haven.y, haven.z)) haven = null
			const near = haven && Math.hypot(haven.x - lastSafe.x, haven.z - lastSafe.z) < 8
			// A ledge too narrow to be a haven still beats a far one, or you would land lost.
			const { x, y, z } = lastSafe
			const ledge = level(x, y, z) && !walled(x, y, z) && { x, y: stillFloor(x, y + 0.5, z), z }
			const at = (near && haven) || middleOf(lastSafe) || ledge || haven || lastSafe
			const spot = stepBack(at)
			return { ...spot, yaw: wayOn(spot, lastSafe.yaw), pitch: 0 }
		},
		// `lost` is for a fall at a wrong turn: straight home, however you look about on the way down.
		begin(p, ground, lost = false) {
			landing = ground
			astray = lost
			yours = knows
			column = openColumn(p)
			roof = Infinity
			for (const o of still)
				if ((o.bottom ?? 0) >= p.y + 4 && within(o, column.x, column.z, 0.7))
					roof = Math.min(roof, o.bottom)
			phase = 'drop'
			age = roll = tip = quiet = turn = nod = skimming = spray = rising = 0
			hint = SWOOP.hint - 2.5
			steered = false
			looked = awaited = rider = slipped = null
			edge.meant = edge.letGo = false
			fov = 74
			eye.set(p.x, p.y + T.eye, p.z)
			velocity.set(p.vx, Math.max(p.vy, -SWOOP.fallSpeed), p.vz)
			// You go over the way you were travelling: face first, or watching the edge leave above you.
			const v = Math.hypot(p.vx, p.vz)
			const facing = v > 0.3 ? (-p.vx * Math.sin(p.yaw) - p.vz * Math.cos(p.yaw)) / v : 1
			edge.tip = facing > 0 ? -1.05 * facing : -0.6 * facing
			play('you.fall', { gain: 1 })
		},
		cancel() {
			phase = awaited = rider = null
			shreds(null, 0)
			torn.clear()
			wind(0)
		},
		hush: () => wind(0),
		// Returns where you look now, and `down` once your feet are on the ground.
		step(dt, { move, jump, yaw, pitch }) {
			age += dt
			let down = false
			// Carried up among the islands there is stone in the wind's way, so there you stay on.
			const free = phase === 'fly' || (phase === 'carried' && eye.y < SWOOP.ceiling)
			if (free && jump && age > SWOOP.deaf) {
				rider = null
				knows = true
				goHome(yaw, pitch)
			}
			// The first time, you may call it as you drop, or as it starts to lift you: the next fall is yours.
			const lifting = phase === 'home' && path.slip && age < path.legs[0].time
			const called = !knows && jump && (lifting || (phase === 'drop' && age > SWOOP.deaf))
			if (called) knows = true

			if (phase === 'drop') {
				velocity.y = Math.max(-SWOOP.fallSpeed, velocity.y - 0.8 * T.gravity * dt)
				velocity.x = damp(velocity.x, 0, 2.2, dt)
				velocity.z = damp(velocity.z, 0, 2.2, dt)
				eye.addScaledVector(velocity, dt)
				const drift = smoothstep(age, 0, 0.5)
				eye.x = damp(eye.x, column.x, 7 * drift, dt)
				eye.z = damp(eye.z, column.z, 7 * drift, dt)
				// Let go of on the way up, you tip over again gently.
				const nose = edge.tip * smoothstep(age, 0, 0.6)
				tip = edge.letGo ? damp(tip, nose, 4, dt) : nose
				roll = 0.14 * Math.sin(age * 1.7) * smoothstep(age, 0, 0.8)
				fov = 74 + 12 * smoothstep(age, 0, 1.2)
				edge.meant ||= meansIt(dt, move, yaw, pitch)
				// The clouds must have closed over the last stone before you can go sideways.
				if (age >= SWOOP.drop && eye.y < SWOOP.ceiling) {
					phase = 'fly'
					age = 0
					speed = SWOOP.caught
					rising = velocity.y
					heldAtCatch = { ...move }
					looked = { yaw, pitch, turned: 0, move: { ...move } }
					play('you.caught', { gain: 1 })
				} else if ((called || age >= SWOOP.slip) && !edge.meant && !awaited) {
					speed = SWOOP.slowest
					rising = velocity.y
					goHome(yaw, pitch)
					path.slip = true
				}
			} else if (phase === 'fly') {
				const turned = Math.abs(wrap(yaw - looked.yaw)) + Math.abs(pitch - looked.pitch)
				looked.turned += turned
				// A key held since the edge is not steering, until it is let go; a new one is.
				// Each way lets go by itself, or trading forward for sideways would pull your nose up.
				for (const way of ['x', 'z']) {
					const was = heldAtCatch[way]
					heldAtCatch[way] = Math.sign(was) * clamp(move[way] * Math.sign(was), 0, Math.abs(was))
				}
				const aside = move.x - heldAtCatch.x
				const ahead = move.z - heldAtCatch.z
				const holding = Math.hypot(aside, ahead) > 0.3
				if (looked.turned > 0.2 || holding) steered = true
				// A child who only leans on a key must get home as well.
				const changed = Math.hypot(move.x - looked.move.x, move.z - looked.move.z) > 0.1
				if (changed) looked.move = { ...move }
				quiet = turned > 0.004 || (changed && holding) ? 0 : quiet + dt * (holding ? 0.5 : 1)
				turn = damp(turn, aside, 10, dt)
				nod = damp(nod, ahead, 10, dt)
				yaw -= turn * SWOOP.bank * dt
				pitch = clamp(pitch + nod * SWOOP.tuck * dt, -1.35, 1.3)
				// Out of speed your nose sinks; down on the clouds it comes level.
				const height = eye.y - SEA_BED
				const spent = 1 - smoothstep(speed, SWOOP.slowest, SWOOP.stall)
				if (pitch > -0.35) pitch -= Math.min(1.5 * spent * dt, pitch + 0.35)
				if (pitch < 0) pitch *= Math.exp(-5 * (1 - smoothstep(height, 1.5, 4.5)) * dt)
				if (!steered) {
					// Most edges face the open sky. The wind swings you round to where there is something to see.
					const seen =
						awaited && Math.hypot(awaited.x - eye.x, awaited.z - eye.z) > 9 ? awaited : null
					const to = seen ?? middle
					const inward = Math.atan2(eye.x - to.x, eye.z - to.z)
					const swing = smoothstep(age, 0, 0.6) * dt
					if (seen || !awaited) yaw += clamp(wrap(inward - yaw), -1, 1) * SWOOP.turnBack * swing
					pitch += (SWOOP.level - pitch) * 2.2 * swing
				}
				const out = Math.hypot(eye.x - column.x, eye.z - column.z)
				const homeward = Math.atan2(eye.x - column.x, eye.z - column.z)
				const lean = smoothstep(out, SWOOP.range * 0.7, SWOOP.range * 1.2)
				yaw += wrap(homeward - yaw) * Math.min(1, 1.8 * lean * dt)
				const turning = wrap(yaw - looked.yaw) / Math.max(dt, 1e-4)
				looked.yaw = yaw
				looked.pitch = pitch

				tip = damp(tip, 0, 3.2, dt)
				// What you truly sink or climb is what you win or pay: the thick air at either end is no trick.
				if (age > SWOOP.catchTime) speed -= (rising / Math.max(speed, 1)) * SWOOP.weight * dt
				skimming = damp(skimming, 1 - smoothstep(height, 2, SWOOP.skim), 6, dt)
				speed += SWOOP.lift * skimming * dt
				speed = damp(speed, SWOOP.cruise, speed > SWOOP.cruise ? SWOOP.drag : SWOOP.recover, dt)
				speed = clamp(speed, SWOOP.slowest, SWOOP.fastest)
				heading(yaw, pitch, want).multiplyScalar(speed)
				// The bend out of the fall is slow, the flying after it quick.
				const grip = lerp(1.6, 10, smoothstep(age, 0, SWOOP.catchTime))
				velocity.lerp(want, 1 - Math.exp(-grip * dt))
				step.copy(velocity).multiplyScalar(dt)
				// Up under the islands, and down on the clouds, the air grows thick.
				if (step.y > 0) step.y *= smoothstep(SWOOP.ceiling - eye.y, 0, 6)
				else step.y *= smoothstep(height, 1.2, 6)
				rising = step.y / Math.max(dt, 1e-4)
				eye.add(step)
				plough(dt, yaw)
				hint += dt
				if (hint > SWOOP.hint) {
					hint = 0
					beckonUp(yaw)
				}
				roll = damp(roll, clamp(turning * 0.42, -1, 1), 7, dt)
				fov = damp(fov, 74 + 26 * smoothstep(speed, SWOOP.cruise, SWOOP.fastest), 4, dt)
				// Someone who does not know about the jump is only out here because they were to be fetched.
				if ((quiet >= SWOOP.idle || !yours) && !awaited) goHome(yaw, pitch)
			} else if (phase === 'carried') {
				const there = rider(dt, eye, velocity)
				speed = velocity.length()
				rising = velocity.y
				// You sit facing the way you are borne and turn with it, but may look where you please.
				const way = Math.atan2(-velocity.x, -velocity.z)
				if (looked.way !== null) {
					if (Math.abs(wrap(yaw - looked.yaw)) + Math.abs(pitch - looked.pitch) > 0.01)
						looked.free = true
					yaw += wrap(way - looked.way)
					if (!looked.free) {
						yaw += wrap(way - yaw) * (1 - Math.exp(-2 * dt))
						pitch = damp(pitch, -0.12, 2, dt)
					}
				}
				looked.way = way
				looked.yaw = yaw
				looked.pitch = pitch
				tip = damp(tip, 0, 4, dt)
				roll = damp(roll, 0, 4, dt)
				fov = damp(fov, 80, 3, dt)
				if (there || age > SWOOP.rideLimit) {
					if (eye.y < SWOOP.ceiling) {
						rider = null
						goHome(yaw, pitch)
					} else if (!setDown(yaw, pitch) && age > SWOOP.rideLimit) down = true
				}
			} else {
				const was = step.copy(eye)
				ride()
				gaze(yaw, pitch)
				;({ yaw, pitch } = looked)
				// Dive or steer before the wind has you on the way up, and it lets you go again.
				if (path.slip && age < path.legs[0].time) {
					if (meansIt(dt, move, slipped.yaw + path.aside, slipped.pitch + path.up)) {
						velocity.copy(eye).sub(was).divideScalar(Math.max(dt, 1e-4))
						velocity.y = Math.min(velocity.y, 0)
						phase = 'drop'
						age = SWOOP.slip
						edge.meant = edge.letGo = true
					}
				}
				tip = damp(tip, 0, 4, dt)
				roll = damp(roll, 0, 4, dt)
				fov = damp(fov, 74, 3, dt)
				if (age >= path.total) down = true
			}

			const rush = phase === 'drop' ? smoothstep(age, 0.1, 2) : 1
			const settling = phase === 'home' ? 1 - smoothstep(age / path.total, 0.6, 1) : 1
			const pace = phase === 'fly' ? smoothstep(speed, 6, SWOOP.fastest) + 0.2 * skimming : 0.5
			wind(0.55 * rush * settling * (0.55 + 0.7 * pace), 0, 1100 + 7000 * pace)
			shreds(eye, 1)
			torn.step(dt, seaBelow(eye.y))
			if (down) play('you.land', { gain: 1 })
			return { yaw, pitch, down }
		},
		view(yaw, pitch) {
			return { eye, yaw, pitch: clamp(pitch + tip, -1.4, 1.4), roll, fov }
		},
	}
}
