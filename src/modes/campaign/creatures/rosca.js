import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'

// Rosca, a small lidded pot that stands in the east bay of High Bastion (level 9) on the walk. A
// rosca is a screw's thread, and to go past it is to be overwound. Its feet never move. Its lid is
// its head, and the head must look at you, so walk round it and it winds: the painted seam down its
// belly turns to a corkscrew, the rings sink and bulge, the ratchet ticks higher, and it starts to
// shake. Walk back the other way and it unwinds, tick by tick, and is grateful. Two and a half turns
// is all the thread it has. Past that the lid goes up spinning, comes down with a clack, and sits
// there dizzy a moment before it looks for you again. Leave it alone and it lets itself down slowly.
//
// Hook: `const rosca = roscaFigure(scene, archipelago, signal)`; push `rosca.solid` into the walk's
// collider; then `rosca(dt, player, camera)` each frame, with `camera` null and `dt` 0 while paused.

const LEVEL = 9
const AT = { x: 57.5, z: 53 } // world: the middle of the bay past the pier, clear of the jar's floor
const REST = -1.88 // the way its feet point: at the opening you come in by
const NEAR = 5 // it watches you this close
const LIMIT = 2.5 * Math.PI * 2 // all the thread it has
const DETENT = Math.PI / 6 // a tick every twelfth of a turn
const RINGS = [0.2, 0.235, 0.245, 0.225, 0.185] // the belly, foot to shoulder
const RING = 0.105 // the height of each
const FOOT = 0.07
const STRAIN = 0.3 // seconds it holds at the very end, before the lid goes
const LET_DOWN = 4.5 // rad/s it unwinds by itself once you have gone
const DIZZY = 1.5
const SHAKE = 0.4

const TICK = '/sfx/kept/tap--tick-004.ogg'
const TOCK = '/sfx/kept/tap--tick-005.ogg'
const CREAK = '/sfx/kept/warden.gnomon.arrival--slide-rock.ogg'
const POP = '/sfx/kept/camp--popup-popup-002.ogg'
const KNOCK = '/sfx/kept/loose.hit--impact-wood-medium-001.ogg'
const CLACK = '/sfx/kept/loose.hit--impact-wood-light-001.ogg'
const CLINK = '/sfx/kept/ball-hit--impact-glass-heavy-003.ogg'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (u) => {
	const k = THREE.MathUtils.clamp(u, 0, 1)
	return k * k * (3 - 2 * k)
}

// Three firings: shade and sun for each, the paler colour where glaze runs thin over an edge, and
// for the lid a painted line (its height, half-width and colour).
export const GLAZES = {
	petrol: { deep: [0.01, 0.07, 0.13], lit: [0.03, 0.21, 0.31], thin: [0.2, 0.5, 0.56] },
	jade: { deep: [0.1, 0.32, 0.29], lit: [0.4, 0.7, 0.56], thin: [0.72, 0.88, 0.74] },
	porcelain: {
		deep: [0.66, 0.56, 0.56],
		lit: [0.98, 0.93, 0.83],
		thin: [1, 0.97, 0.9],
		line: [0.04, 0.007, 0.05, 0.3, 0.38],
	},
}

export function firing({ deep, lit, thin, line = [0, -1, 0, 0, 0] }, light) {
	return new THREE.ShaderMaterial({
		uniforms: {
			uLightDir: light,
			uDeep: { value: new THREE.Vector3(...deep) },
			uLit: { value: new THREE.Vector3(...lit) },
			uThin: { value: new THREE.Vector3(...thin) },
			uLine: { value: new THREE.Vector2(line[0], line[1]) },
			uLineColor: { value: new THREE.Vector3(...line.slice(2)) },
		},
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetUnits: -1,
		vertexShader: /* glsl */ `
			attribute float aLow;
			attribute float aHigh;
			varying vec3 p, n, eye;
			varying float low, high;
			void main() {
				p = position;
				low = aLow;
				high = aHigh;
				n = normalMatrix * normal;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
				eye = -mvPosition.xyz;
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 uLightDir, uDeep, uLit, uThin, uLineColor;
			uniform vec2 uLine;
			varying vec3 p, n, eye;
			varying float low, high;
			void main() {
				vec3 N = normalize(n), V = normalize(eye);
				float round = atan(p.x, p.z);
				float sun = smoothstep(-.45, .85, dot(N, uLightDir));
				float gleam = dot(reflect(-V, N), uLightDir);
				float inkEdge = smoothstep(.02, .3, dot(N, V));
				// Dipped by hand: the glaze stops in a wavering line a little above the foot,
				// pools darker low down and breaks pale over the lip.
				float h = (p.y - low) / max(high - low, .001);
				float dip = .13 + .05 * sin(round * 3. + low * 40.) + .03 * sin(round * 7.);
				float cover = smoothstep(dip, dip + .05, h);
				vec3 c = mix(uDeep, uLit, sun) * (.78 + .22 * smoothstep(.1, .7, h));
				c = mix(c, mix(uThin * .62, uThin, sun), smoothstep(.8, .93, h) * .8);
				c = mix(c, uLineColor, step(abs(p.y - uLine.x), uLine.y));
				c += vec3(.6, .64, .62) * smoothstep(.93, .995, gleam);
				gl_FragColor = vec4(c, .93 * cover * inkEdge);
			}`,
	})
}

// Flat sides, and each vertex told how low and high its piece runs, for the glaze line.
export function faceted(geometry) {
	const flat = geometry.toNonIndexed()
	geometry.dispose()
	flat.computeVertexNormals()
	flat.computeBoundingBox()
	const { min, max } = flat.boundingBox
	const n = flat.attributes.position.count
	flat.setAttribute('aLow', new THREE.BufferAttribute(new Float32Array(n).fill(min.y), 1))
	flat.setAttribute('aHigh', new THREE.BufferAttribute(new Float32Array(n).fill(max.y), 1))
	return flat
}

export function roscaFigure(scene, archipelago, signal) {
	const floorY = archipelago.islands.find((i) => i.level === LEVEL).offset.y
	const bodyTop = FOOT + RINGS.length * RING

	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat = false) =>
		(materials[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const part = (geometry, role, parent, x = 0, y = 0, z = 0, flat = false) => {
		const mesh = new THREE.Mesh(own(geometry), material(role, flat))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	// The glaze lies over the biscuit as the jars' does: the ink pass still draws the clay beneath,
	// and the coat thins to nothing at the outline so the line survives it.
	const light = material('driftwood').uniforms.uLightDir
	const glazes = {}
	const glaze = (name) => (glazes[name] ??= own(firing(GLAZES[name], light)))
	const glazed = (geometry, name, parent, x = 0, y = 0, z = 0, biscuit = 'driftwood') => {
		const mesh = part(geometry, biscuit, parent, x, y, z)
		const coat = new THREE.Mesh(geometry, glaze(name))
		coat.layers.set(FORWARD_LAYER)
		mesh.add(coat)
		return mesh
	}
	// A turned profile with eight flat sides, each side catching the sun by itself.
	const thrown = (profile) =>
		faceted(
			new THREE.LatheGeometry(
				profile.map(([r, y]) => new THREE.Vector2(r, y)),
				8,
			),
		)

	const root = new THREE.Group()
	root.name = 'rosca'
	root.position.set(AT.x, floorY, AT.z)
	root.rotation.y = REST
	scene.add(root)

	// Planted: an unglazed foot ring and two flat clogs with a brass strap each, which never move.
	part(
		thrown([
			[0, 0],
			[0.21, 0],
			[0.225, 0.02],
			[0.2, FOOT],
			[0, FOOT],
		]),
		'driftwood',
		root,
	)
	for (const side of [-1, 1]) {
		part(new THREE.BoxGeometry(0.1, 0.05, 0.17), 'ink', root, side * 0.1, 0.025, 0.2)
		part(new THREE.BoxGeometry(0.108, 0.02, 0.035), 'ammoShaft', root, side * 0.1, 0.046, 0.21)
	}
	const shadow = part(new THREE.CircleGeometry(0.34, 16), 'courtShade', root, 0, 0.022, 0, true)
	shadow.rotation.x = -Math.PI / 2

	// The belly: five rings, each thrown by itself with a rolled lip and dipped by hand, so a line
	// of bare clay shows under every one. Petrol, with the two raised rings in jade. Each carries its
	// tile of the cream seam on the front and a stud behind, both unshaded so the winding reads in
	// the dark of the bay as well as in the sun.
	const rings = RINGS.map((r, i) => {
		const ring = new THREE.Group()
		const raised = i % 2 ? 1.07 : 1
		const top = (((RINGS[i + 1] ?? r * 0.8) + r) / 2) * raised
		const low = r * raised
		const h = RING / 2
		glazed(
			thrown([
				[0, -h],
				[low * 0.9, -h],
				[low, -h + 0.014],
				[(low + top) / 2 + 0.008, 0],
				[top, h - 0.022],
				[top + 0.007, h - 0.01],
				[top - 0.012, h],
				[0, h],
			]),
			i % 2 ? 'jade' : 'petrol',
			ring,
		)
		const out = (low + top) / 2 + 0.006
		part(new THREE.BoxGeometry(0.062, RING * 0.74, 0.02), 'ink', ring, 0, 0.004, out)
		part(new THREE.BoxGeometry(0.036, RING * 0.5, 0.03), 'yours', ring, 0, 0.004, out, true)
		part(new THREE.BoxGeometry(0.04, 0.04, 0.02), 'ink', ring, 0, 0.004, -out)
		part(new THREE.BoxGeometry(0.022, 0.022, 0.03), 'yours', ring, 0, 0.004, -out, true)
		root.add(ring)
		return ring
	})
	// The pawl on the shoulder, which the lid's ratchet runs under.
	part(
		new THREE.BoxGeometry(0.03, 0.03, 0.05),
		'ammoShaft',
		rings.at(-1),
		0,
		RING / 2 + 0.008,
		-0.14,
	)

	// The lid is the head, in warm porcelain with one painted petrol line: a brass ratchet of twelve
	// teeth under the rim (one for every tick), a dome, a jade bead on a brass collar, and
	// two ink eyes under one brow, which are all the face it has.
	const head = new THREE.Group()
	root.add(head)
	part(new THREE.CylinderGeometry(0.15, 0.15, 0.022, 12), 'ammoShaft', head, 0, 0.004, 0)
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * Math.PI * 2
		const tooth = part(
			new THREE.BoxGeometry(0.022, 0.022, 0.03),
			'ammoShaft',
			head,
			Math.sin(a) * 0.158,
			0.004,
			Math.cos(a) * 0.158,
		)
		tooth.rotation.y = a + 0.5
	}
	glazed(
		thrown([
			[0, 0.015],
			[0.185, 0.015],
			[0.208, 0.028],
			[0.208, 0.05],
			[0.185, 0.068],
			[0.165, 0.13],
			[0.105, 0.2],
			[0, 0.205],
		]),
		'porcelain',
		head,
		0,
		0,
		0,
		'cream',
	)
	part(new THREE.CylinderGeometry(0.04, 0.052, 0.03, 8), 'ammoShaft', head, 0, 0.218, 0)
	glazed(faceted(new THREE.OctahedronGeometry(0.042, 1)), 'jade', head, 0, 0.262, 0)
	const eyes = [-1, 1].map((side) => {
		const eye = part(
			new THREE.CylinderGeometry(0.029, 0.029, 0.03, 12).rotateX(Math.PI / 2),
			'ink',
			head,
			side * 0.072,
			0.12,
			0.16,
			true,
		)
		eye.rotation.x = -0.32
		part(new THREE.BoxGeometry(0.014, 0.014, 0.01), 'cream', eye, 0.009, 0.011, 0.014, true)
		return eye
	})
	const brow = part(new THREE.BoxGeometry(0.21, 0.024, 0.04), 'ink', head, 0, 0.176, 0.142, true)
	brow.rotation.x = -0.32

	// The ring of dust the lid leaves on the paving when it goes.
	const dust = part(
		new THREE.RingGeometry(0.88, 1, 40),
		'yours',
		scene,
		AT.x,
		floorY + 0.03,
		AT.z,
		true,
	)
	dust.rotation.x = -Math.PI / 2
	dust.visible = false

	// You walk round it, never through it. The lid in the air is nobody's obstacle.
	const solid = {
		x: AT.x,
		z: AT.z,
		halfX: 0.22,
		halfZ: 0.22,
		bottom: floorY,
		height: floorY + bodyTop + 0.2,
	}

	let mode = 'watching' // or straining, flying, dizzy, shaking
	let age = 0
	let t = 0
	let twist = 0 // the head's turn from its feet, in radians, all of it
	let sprung = 0 // the twist it had when the lid went, and which way
	let pops = 0 // in a row, each a little higher than the last
	let flight = 1
	let apex = 1
	let lastTick = 0
	let poppedAt = -10
	let attentive = false
	const heard = { gain: 0, pan: 0 }
	const eye = new THREE.Vector3()
	const right = new THREE.Vector3()

	function set(next) {
		mode = next
		age = 0
	}
	function sound(url, gain, rate, rateJitter = 0.03) {
		if (!heard.gain) return
		playSample(url, { rate, rateJitter, spatial: { gain: gain * heard.gain, pan: heard.pan } })
	}
	// One tick of the ratchet for every detent the head crosses: higher as it tightens, and a softer,
	// lower one on the way back down.
	function ratchet(before, after) {
		const crossed = Math.floor(after / DETENT) - Math.floor(before / DETENT)
		if (!crossed || t - lastTick < 0.03) return
		lastTick = t
		const k = Math.abs(after) / LIMIT
		const tighter = Math.abs(after) > Math.abs(before)
		if (tighter) {
			sound(TICK, 0.3 + 0.25 * k, 0.8 + 1.3 * k)
			const n = Math.floor(Math.abs(after) / DETENT)
			if (k > 0.6 && n % 3 === 0) sound(CREAK, 0.1 + 0.2 * (k - 0.6), 1.7 + 1.5 * k, 0.1)
		} else sound(TOCK, 0.22, 0.7 + 1.1 * k)
	}

	function step(dt, player) {
		t += dt
		age += dt
		const near = player && Math.abs(player.y - floorY) < 1.2
		const dx = near ? player.x - AT.x : 0
		const dz = near ? player.z - AT.z : 0
		attentive = near && Math.hypot(dx, dz) < NEAR
		const k = Math.abs(twist) / LIMIT

		if (mode === 'watching') {
			const before = twist
			if (attentive) {
				// Always the short way round to your face, from wherever the head is now, so every lap
				// you walk is a turn it keeps. Near the end the thread fights it and the head drags.
				const goal = twist + wrap(Math.atan2(dx, dz) - REST - twist)
				const rate = 14 - 8 * ease((k - 0.75) * 4)
				twist += (goal - twist) * (1 - Math.exp(-rate * dt))
			} else if (twist) {
				const down = Math.min(Math.abs(twist), LET_DOWN * dt)
				twist -= Math.sign(twist) * down
				if (!twist) pops = 0
			}
			ratchet(before, twist)
			if (Math.abs(twist) >= LIMIT) {
				twist = Math.sign(twist) * LIMIT
				set('straining')
				sound(CREAK, 0.4, 3.4, 0)
			}
		} else if (mode === 'straining') {
			if (age > STRAIN) {
				sprung = twist
				flight = 1.3 + 0.25 * Math.min(pops, 2)
				apex = 1.3 + 0.55 * Math.min(pops, 2)
				pops++
				poppedAt = t
				set('flying')
				sound(POP, 0.7, 0.85 + 0.08 * Math.min(pops, 3), 0)
				sound(KNOCK, 0.55, 1.5, 0)
			}
		} else if (mode === 'flying') {
			// The lid spins all its turns back out, and two more for the look of it, fastest at first.
			const u = Math.min(1, age / flight)
			const before = twist
			twist = (sprung + Math.sign(sprung) * Math.PI * 4) * (1 - u) ** 2
			const crossed = Math.floor(twist / (DETENT * 2)) !== Math.floor(before / (DETENT * 2))
			if (crossed && t - lastTick > 0.045) {
				lastTick = t
				sound(TOCK, 0.2 * (1 - u) + 0.05, 2.2 - 1.3 * u)
			}
			if (u >= 1) {
				twist = 0
				set('dizzy')
				sound(CLACK, 0.6, 1.25, 0)
				sound(CLINK, 0.16, 1.9, 0.05)
			}
		} else if (mode === 'dizzy') {
			// Back on, not quite straight, the world still going round.
			twist = Math.sin(age * 5.2) * 0.55 * (1 - age / DIZZY)
			if (age > DIZZY) set('shaking')
		} else if (mode === 'shaking') {
			twist = Math.sin(age * 44) * 0.22 * (1 - age / SHAKE)
			if (age > SHAKE) {
				twist = 0
				set('watching')
				sound(TICK, 0.3, 1)
			}
		}
	}

	function pose() {
		const k = Math.min(1, Math.abs(twist) / LIMIT)
		// What the belly shows: its own twist, and how hard it is pressed (below zero, stretched).
		let belly = twist
		let press = k
		let shiver = k ** 3 * 0.012
		let lift = 0
		let tilt = 0
		let rock = 0
		let wide = 1 + k * 1.1
		let uneven = 0
		if (mode === 'watching') {
			press = k + Math.sin(t * 2.1) * 0.02
			rock = attentive ? Math.sin(t * 0.8) * 0.05 * (1 - k) : 0
			tilt = -0.18 * k
		} else if (mode === 'straining') {
			const u = age / STRAIN
			press = 1 + 0.5 * ease(u * 1.6)
			shiver = 0.02
			tilt = -0.3
			wide = 2.6
		} else if (mode === 'flying') {
			// The belly springs free at once and rings like a struck spring; the lid is in the air.
			const u = Math.min(1, age / flight)
			belly = sprung * Math.exp(-10 * age) * Math.cos(26 * age)
			press = -0.9 * Math.exp(-4.5 * age) * Math.cos(17 * age)
			shiver = 0
			lift = 4 * apex * u * (1 - u)
			tilt = Math.sin(u * Math.PI) * 0.45
			rock = Math.sin(age * 13) * 0.16
			wide = 2.2
		} else if (mode === 'dizzy') {
			belly = 0
			press = 0.3 * Math.exp(-8 * age) * Math.cos(30 * age)
			shiver = 0
			rock = Math.sin(age * 38) * 0.3 * Math.exp(-5 * age) + Math.sin(age * 3.1) * 0.08
			tilt = 0.16
			wide = 1.2
			uneven = Math.sin(age * 9) * 0.6
		} else if (mode === 'shaking') {
			belly = 0
			press = 0
			shiver = 0
			wide = 0.3
		}

		root.position.x = AT.x + Math.sin(t * 85) * shiver
		root.position.z = AT.z + Math.cos(t * 71) * shiver
		const tall = 1 - 0.3 * press
		const wideBelly = 1 + 0.13 * press
		rings.forEach((ring, i) => {
			const u = (i + 1) / (rings.length + 1)
			// Narrowest where a wrung cloth is narrowest, and fattest there when it is only pressed.
			const waist = 1 + (wideBelly - 1) * (0.5 + Math.sin(u * Math.PI))
			ring.position.y = FOOT + (i + 0.5) * RING * tall
			ring.rotation.y = belly * u
			ring.scale.set(waist, tall, waist)
		})
		head.position.y = FOOT + rings.length * RING * tall - 0.005 + lift
		head.rotation.set(tilt, twist, rock, 'YXZ')
		const blink = mode === 'watching' && k < 0.3 && t % 4.1 < 0.12 ? 0.15 : 1
		eyes[0].scale.y = (wide + uneven) * blink
		eyes[1].scale.y = (wide - uneven) * blink
		brow.position.y = 0.176 + (wide - 1) * 0.022
		brow.rotation.z = uneven * 0.25

		const r = (t - poppedAt) / 0.8
		dust.visible = r >= 0 && r < 1
		if (dust.visible) dust.scale.setScalar(0.3 + ease(r) * (1.5 + 0.3 * Math.min(pops, 3)))
	}

	function listen(camera) {
		if (!camera) {
			heard.gain = 0
			return
		}
		eye.copy(camera.eye)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const dx = AT.x - eye.x,
			dz = AT.z - eye.z
		const d = Math.hypot(dx, dz, floorY + 0.5 - eye.y)
		heard.gain = d > 24 ? 0 : 1 / (1 + (d / 5) ** 2)
		heard.pan = (0.8 * (dx * right.x + dz * right.z)) / Math.max(d, 1)
	}

	signal.addEventListener(
		'abort',
		() => {
			scene.remove(root)
			scene.remove(dust)
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)

	pose()
	const update = (dt, player, camera) => {
		if (!dt) return
		listen(camera)
		step(Math.min(dt, 1 / 20), player)
		pose()
	}
	update.solid = solid
	update.state = () => ({ mode, twist, pops })
	return update
}
