import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { onBus } from '../../../core/audio.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { playSound } from '../sound-uses.js'
import { night } from '../courts/night.js'
import { figureParts } from './figure-parts.js'
import { skin } from './skin.js'
import { lens, mochueloFigure } from './mochuelo.js'
import { bump, clamp, ease, wrap } from './motion.js'

// Rosca, a small lidded pot that stands in the east bay of High Bastion (level 9) on the walk. A
// rosca is a screw's thread, and to go past it is to be overwound. Its feet never move. Its lid is
// its head, and the head must look at you, so walk round it and it winds: the two pale stripes down its
// belly turn to a corkscrew, the rings sink and bulge, the ratchet climbs, its face reddens and it
// starts to shake. Walk back the other way and it unwinds, tick by tick, and is grateful. Three
// quarters of the way round is all the thread it has. Past that the lid goes up spinning and lets in the daylight on the
// mochuelo asleep inside, who comes out to see who it was, tells you, and pulls the lid shut again. Then
// Rosca sits there dizzy a moment before it looks for you. Leave it alone and it lets itself down slowly.
//
// Inside the lid somebody has painted a moon. Wind Rosca up by night and the mochuelo is awake, and has
// been hoping for company: it flutters about your head a while before it goes home and pulls the lid to.
//
// Throw a ball at its head and the head goes once right round, which brings it back to your face with the
// stripes wrung. It thinks about that, whirls back the way it came and is dizzy. A ball on the belly turns
// it a third as far. It keeps the thread you had already given it, and a ball alone never pops the lid.
//
// Knock on the lid, though, and a moment after Rosca has come to rest somebody knocks back, twice, from
// inside. Rosca heard nothing. The ceiling is very interesting.
//
// `busy` is true when the mochuelo should go home, as for a Challenge.

const LEVEL = 9
const REST = -1.88 // the way its feet point: at the opening you come in by
const NEAR = 5 // it watches you this close
const WRUNG = 1.5 * Math.PI * 2 // all the thread its belly has
// The belly turns twice as far as the head. Walk sideways round it and you drift outwards, and in this bay
// you meet the pier within a lap, so three quarters of one has to be enough.
const GEAR = 2
const LIMIT = WRUNG / GEAR // as far as the head goes
const DETENT = Math.PI / 6 // a tick every twelfth of a turn
const RINGS = [0.2, 0.235, 0.245, 0.225, 0.185] // the belly, foot to shoulder
const RING = 0.105 // the height of each
const FOOT = 0.07
const STRAIN = 0.65 // seconds it holds at the very end, before the lid goes
const LET_DOWN = 4.5 // rad/s it unwinds by itself once you have gone
const DIZZY = 1.5
const SHAKE = 0.4
// Struck by a ball, in seconds from the blow.
const WHIRLED = 0.3 // round it has gone
const THINKS = 0.75 // and only now lets go
const BACK = 1.25
const STEADY = 2.5
// And answered from inside, in seconds from when it is steady.
const KNOCKS = [0.7, 0.96]
const KNOCK = 0.17 // the lid is up this long
const INNOCENT = 1.5 // it looks anywhere but down
const FORGOTTEN = 2.7
// The mochuelo's morning, in seconds from the pop.
const OUT = 0.12 // it starts up out of the pot
const HOVER = 0.75 // it is up, and cannot see a thing
const LANDS = 0.95 // the lid comes down on the back of the rim and stays there, open
const TURNS = 1.65 // it has found you
const TELLS = 1.95 // and says so
const DIVES = 3.15
const PULLS = 3.75 // a last look over the rim, and down comes the lid
const SHUT = 4.05
// And its night. It is out this long, unless you leave or the morning comes.
const GREETS = 1.9 // from the pop until it is off round your head
const ABROAD = 15
const LAP = 5 // seconds to go once round you, most of them before your face
const REACH = 1.15 // how far off it keeps
const FOLLOWS = 11 // it goes no further from the pot than this
const AJAR = 1.15 // how far back the open lid leans
const RIM = 0.25 // from the middle of the lid to its hinge
const BEAT = 0.17 // seconds to a wingbeat, as in the recording
const BIG = 1.28 // the head against the body: it is most of what you see from up there

const plain = { open: 1, pupil: 1, x: 0, y: 0, lift: 0, slope: 0, odd: 0, red: 0 }
const asleep = { ...plain, open: 0.32, y: -0.5, lift: -0.35 }

// Three firings: shade and sun for each, the paler colour where glaze runs thin over an edge, and
// for the lid a painted line (its height, half-width and colour).
const GLAZES = {
	petrol: { deep: [0.01, 0.07, 0.13], lit: [0.03, 0.21, 0.31], thin: [0.2, 0.5, 0.56] },
	jade: { deep: [0.1, 0.32, 0.29], lit: [0.4, 0.7, 0.56], thin: [0.72, 0.88, 0.74] },
	dusk: { deep: [0.05, 0.07, 0.2], lit: [0.17, 0.24, 0.48], thin: [0.45, 0.5, 0.78] },
	porcelain: {
		deep: [0.66, 0.56, 0.56],
		lit: [0.98, 0.93, 0.83],
		thin: [1, 0.97, 0.9],
		line: [0.061, 0.005, 0.05, 0.3, 0.38],
	},
}

// `turned` is how deep the potter's fingers left their spiral in the wall.
export function firing({ deep, lit, thin, line = [0, -1, 0, 0, 0], turned = 0 }, light) {
	return new THREE.ShaderMaterial({
		uniforms: {
			uLightDir: light,
			uDeep: { value: new THREE.Vector3(...deep) },
			uLit: { value: new THREE.Vector3(...lit) },
			uThin: { value: new THREE.Vector3(...thin) },
			uTurned: { value: turned },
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
			varying vec3 p, n, up, eye;
			varying float low, high;
			void main() {
				p = position;
				up = normalMatrix * vec3(0., 1., 0.);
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
			uniform float uTurned;
			varying vec3 p, n, up, eye;
			varying float low, high;
			void main() {
				vec3 N = normalize(n), V = normalize(eye);
				float round = atan(p.x, p.z);
				float inkEdge = smoothstep(.02, .3, dot(N, V));
				// From far off a turn is smaller than a pixel, and then it is left out.
				float near = 1. - smoothstep(.5, 1.6, 150. * fwidth(p.y));
				N = normalize(N + uTurned * near * cos(150. * p.y + round) * up);
				float sun = smoothstep(-.45, .85, dot(N, uLightDir));
				float gleam = dot(reflect(-V, N), uLightDir);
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

// Each vertex is told how low and high its piece runs, for the glaze line.
export function fired(geometry) {
	geometry.computeBoundingBox()
	const { min, max } = geometry.boundingBox
	const n = geometry.attributes.position.count
	geometry.setAttribute('aLow', new THREE.BufferAttribute(new Float32Array(n).fill(min.y), 1))
	geometry.setAttribute('aHigh', new THREE.BufferAttribute(new Float32Array(n).fill(max.y), 1))
	return geometry
}

// The parts of a figure fired in Rosca's glazes.
export function glazedParts() {
	const { own, material, part, dispose } = figureParts()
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
	// Keep each profile point: the winding stripes follow the very same sections.
	const thrown = (profile, sides = 28) =>
		fired(
			new THREE.LatheGeometry(
				profile.map(([r, y]) => new THREE.Vector2(r, y)),
				sides,
			),
		)
	return { own, part, glaze, glazed, thrown, dispose }
}

export function roscaFigure(scene, archipelago, signal, east = 0) {
	const AT = { x: 57.5 + east, z: 53 } // the middle of the bay past the pier
	const floorY = archipelago.islands.find((i) => i.level === LEVEL).offset.y
	const bodyTop = FOOT + RINGS.length * RING

	const { part, glaze, glazed, thrown, dispose } = glazedParts()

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
	const merge = (parts) => {
		const whole = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
		for (const g of parts) g.dispose()
		return whole
	}
	part(
		merge(
			[-1, 1].map((side) =>
				skin(
					[
						{ z: -0.085, y: 0, w: 0.036, up: 0.02 },
						{ z: -0.04, y: 0, w: 0.048, up: 0.025 },
						{ z: 0.036, y: 0, w: 0.051, up: 0.025 },
						{ z: 0.07, y: -0.002, w: 0.043, up: 0.023 },
						{ z: 0.085, y: 0, w: 0.023, up: 0.015 },
					],
					10,
				).translate(side * 0.1, 0.025, 0.2),
			),
		),
		'ink',
		root,
	)
	part(
		merge(
			[-1, 1].map((side) =>
				new THREE.BoxGeometry(0.108, 0.02, 0.035).translate(side * 0.1, 0.046, 0.21),
			),
		),
		'ammoShaft',
		root,
	)
	const shadow = part(new THREE.CircleGeometry(0.34, 16), 'courtShade', root, 0, 0.022, 0, true)
	shadow.rotation.x = -Math.PI / 2

	// The belly: five rings, each thrown by itself with a rolled lip and dipped by hand, so a line
	// of bare clay shows under every one. Petrol, with the two raised rings in jade.
	const h = RING / 2
	const rings = RINGS.map((r, i) => {
		const ring = new THREE.Group()
		const raised = i % 2 ? 1.07 : 1
		const top = (((RINGS[i + 1] ?? r * 0.8) + r) / 2) * raised
		const low = r * raised
		const side = [
			[low, -h + 0.014],
			[(3 * low + top) / 4 + 0.006, -0.02],
			[(low + top) / 2 + 0.008, 0],
			[(low + 3 * top) / 4 + 0.004, 0.019],
			[top, h - 0.022],
			[top + 0.007, h - 0.01],
			[top + 0.004, h - 0.004],
			[top - 0.012, h],
		]
		glazed(thrown([[0, -h], [low * 0.9, -h], ...side, [0, h]]), i % 2 ? 'jade' : 'petrol', ring)
		root.add(ring)
		return { ring, side }
	})
	// Two pale stripes, front and back, painted from foot to shoulder and unshaded so that they read in
	// any light. They lie on the clay however it is wrung: straight when it is easy, a corkscrew when not.
	const ACROSS = [-1, -0.67, -0.33, 0, 0.33, 0.67, 1]
	const rows = rings.flatMap(({ side }, i) => side.map(([r, y]) => ({ i, r, y })))
	const stripes = [0, Math.PI].flatMap((from) =>
		[
			['ink', 0.052, 0.006],
			['yours', 0.034, 0.013],
		].map(([role, half, out]) => {
			const geometry = new THREE.BufferGeometry()
			const count = rows.length * ACROSS.length
			geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
			geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
			const index = []
			for (let row = 0; row < rows.length - 1; row++)
				for (let k = 0; k < ACROSS.length - 1; k++) {
					const i = row * ACROSS.length + k
					const j = i + ACROSS.length
					index.push(i, i + 1, j + 1, i, j + 1, j)
				}
			geometry.setIndex(index)
			const mesh = part(geometry, role, root, 0, 0, 0, true)
			mesh.frustumCulled = false
			return { geometry, from, half, out }
		}),
	)
	function paint(belly, tall) {
		// A stripe lying nearly flat would thin to a thread, so it widens as it winds.
		const wide = Math.min(2.8, Math.hypot(1, (belly * 0.22) / (rings.length * RING * tall)))
		for (const { geometry, from, half, out } of stripes) {
			const { position, normal } = geometry.attributes
			rows.forEach(({ i, r, y }, row) => {
				const { ring } = rings[i]
				const u = (ring.position.y + y * tall - FOOT) / (rings.length * RING * tall)
				const middle = from + belly * u
				ACROSS.forEach((side, k) => {
					const a = middle + (side * half * wide) / r
					const reach = (r + out) * ring.scale.x
					const at = row * ACROSS.length + k
					position.setXYZ(
						at,
						ring.position.x + Math.sin(a) * reach,
						ring.position.y + y * tall,
						ring.position.z + Math.cos(a) * reach,
					)
					normal.setXYZ(at, Math.sin(a), 0, Math.cos(a))
				})
			})
			position.needsUpdate = normal.needsUpdate = true
		}
	}

	// The lid is the head, in warm porcelain with one painted petrol line: a brass ratchet of twelve
	// teeth under the rim (one for every tick), a dome, a jade bead on a brass collar, and a face made
	// of two round eyes and the heavy brow over each.
	const head = new THREE.Group()
	head.scale.setScalar(BIG)
	root.add(head)
	const ratchetParts = [new THREE.CylinderGeometry(0.15, 0.15, 0.022, 12).translate(0, 0.004, 0)]
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * Math.PI * 2
		ratchetParts.push(
			new THREE.BoxGeometry(0.022, 0.022, 0.03)
				.rotateY(a + 0.5)
				.translate(Math.sin(a) * 0.158, 0.004, Math.cos(a) * 0.158),
		)
	}
	part(merge(ratchetParts), 'ammoShaft', head)
	glazed(
		thrown([
			[0, 0.015],
			[0.185, 0.015],
			[0.202, 0.019],
			[0.208, 0.028],
			[0.208, 0.05],
			[0.203, 0.059],
			[0.19, 0.068],
			[0.188, 0.104],
			[0.18, 0.15],
			[0.166, 0.19],
			[0.145, 0.219],
			[0.12, 0.235],
			[0.078, 0.243],
			[0, 0.245],
		]),
		'porcelain',
		head,
		0,
		0,
		0,
		'cream',
	)
	part(
		thrown(
			[
				[0, -0.015],
				[0.05, -0.015],
				[0.052, -0.007],
				[0.041, 0.001],
				[0.039, 0.014],
				[0, 0.015],
			],
			16,
		),
		'ammoShaft',
		head,
		0,
		0.255,
		0,
	)
	glazed(fired(new THREE.SphereGeometry(0.042, 16, 10)), 'jade', head, 0, 0.299, 0)
	// The hint: a crescent and three stars on the inside, where you see them only with the lid thrown back.
	const inside = part(new THREE.CircleGeometry(0.146, 24), 'ink', head, 0, -0.009, 0, true)
	inside.rotation.x = Math.PI / 2
	const crescent = new THREE.Shape()
	crescent.absarc(0, 0, 0.098, 0.75, Math.PI * 2 - 0.75, false)
	crescent.absarc(0.058, 0, 0.0684, Math.PI * 2 - 1.36, 1.36, true)
	part(new THREE.ShapeGeometry(crescent, 14), 'yours', inside, -0.012, 0, 0.003, true)
	for (const [x, y, r] of [
		[0.07, 0.045, 0.013],
		[0.048, -0.012, 0.009],
		[0.085, -0.045, 0.01],
	])
		part(new THREE.CircleGeometry(r, 5), 'yours', inside, x, y, 0.003, true)

	const eyes = [-1, 1].map((side) => {
		const eye = new THREE.Group()
		eye.position.set(side * 0.078, 0.142, 0.172)
		eye.rotation.set(-0.16, side * 0.2, 0)
		head.add(eye)
		part(lens(0.07, 0.03), 'ink', eye, 0, 0, 0, true)
		part(lens(0.056, 0.012), 'cream', eye, 0, 0, 0.015, true)
		const pupil = part(lens(0.03, 0.01), 'ink', eye, 0, 0, 0.022, true)
		part(lens(0.01, 0.006), 'cream', pupil, 0.011, 0.012, 0.006, true)
		const brow = part(
			skin(
				[
					{ z: -0.064, y: -0.005, w: 0.013, up: 0.012 },
					{ z: -0.046, y: 0, w: 0.023, up: 0.018 },
					{ z: 0, y: 0.004, w: 0.024, up: 0.017 },
					{ z: 0.042, y: 0, w: 0.02, up: 0.016 },
					{ z: 0.067, y: -0.008, w: 0.006, up: 0.006 },
				],
				10,
			).rotateY((side * Math.PI) / 2),
			'ink',
			head,
			0,
			0,
			0.18,
			true,
		)
		brow.rotation.order = 'YXZ'
		return { side, eye, pupil, brow }
	})
	// It goes red in the face, as anyone would.
	const porcelain = glaze('porcelain').uniforms
	const { deep, lit, thin } = GLAZES.porcelain
	const flushed = { deep: [0.62, 0.2, 0.16], lit: [0.98, 0.46, 0.32], thin: [1, 0.66, 0.5] }
	function blush(k) {
		const mix = (uniform, from, to) => uniform.value.set(...from.map((n, i) => n + (to[i] - n) * k))
		mix(porcelain.uDeep, deep, flushed.deep)
		mix(porcelain.uLit, lit, flushed.lit)
		mix(porcelain.uThin, thin, flushed.thin)
	}

	const owl = mochueloFigure({ part, glazed, thrown, fired })
	owl.root.visible = false
	root.add(owl.root)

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
		height: floorY + bodyTop + 0.3,
	}

	let mode, age, t
	let friend // it is night, and the mochuelo is glad of you
	let homing // seconds since it turned for home
	const flight = new THREE.Vector3() // where it flies, from Rosca's feet
	const toward = new THREE.Vector3()
	const you = { x: 0, y: 0, z: 0, yaw: 0 }
	let twist // the head's turn from its feet, in radians, all of it
	let lag // how far behind you it still is
	let sprung // the twist it had when the lid went, and which way
	let pops // in a row, each a little higher than the last
	let apex
	let aim // where you are, from its feet
	let propped // and where you were when the lid landed
	let ducked // 1 while somebody stands on the pot, and nothing comes out under them
	let lastTick, poppedAt
	let attentive, noticed // when it last caught sight of you
	let eased // 1 when you are letting it unwind, and for a moment after
	let sighed
	let blow // the last ball that struck it: how long ago, how far it turns the head, and from where
	let answer // seconds since it was steady after a ball on the lid, until the knock is lived down
	let spin // how far that has the head round just now, on top of `twist`
	let face
	const heard = { gain: 0, pan: 0 }
	const eye = new THREE.Vector3()
	const right = new THREE.Vector3()
	const from = new THREE.Vector3()

	function start() {
		mode = 'watching' // or straining, popped, abroad, dizzy, shaking
		friend = false
		homing = blow = answer = null
		spin = 0
		age = t = twist = lag = sprung = pops = eased = aim = propped = ducked = 0
		apex = 1
		lastTick = poppedAt = noticed = -10
		attentive = sighed = false
		face = { ...asleep }
	}
	function set(next) {
		mode = next
		age = 0
	}
	function sound(what, gain, rate, rateJitter = 0.03) {
		if (!heard.gain) return
		const spatial = { gain: gain * heard.gain, pan: heard.pan }
		// On the World's bus, so that the music makes way for it.
		onBus('world', () => playSound(`rosca.${what}`, { rate, rateJitter, spatial }))
	}
	// One tick of the ratchet for every detent the head crosses: higher as it tightens, and a softer,
	// lower one on the way back down.
	function ratchet(before, after) {
		const crossed = Math.floor(after / DETENT) - Math.floor(before / DETENT)
		if (!crossed || t - lastTick < 0.03) return
		lastTick = t
		const k = Math.abs(twist * GEAR + spin) / WRUNG
		const tighter = Math.abs(after) > Math.abs(before)
		if (tighter) {
			sound('tick', 0.5 + 0.35 * k, 0.9 + 1.5 * k, 0)
			const n = Math.floor(Math.abs(after) / DETENT)
			if (k > 0.3 && n % 3 === 0) sound('creak', 0.3 + 0.4 * k, 0.75 + 0.6 * k, 0.04)
		} else sound('tick', 0.28, 0.7 + 1.1 * k, 0)
	}

	function tell(fact) {
		if (fact.kind !== 'wall' && fact.kind !== 'bounce') return
		if (mode !== 'watching' || !(fact.speed > 2) || (blow && blow.age < WHIRLED)) return
		const { x, y, z } = fact
		const beside = Math.max(
			Math.abs(x - solid.x) - solid.halfX,
			Math.abs(z - solid.z) - solid.halfZ,
		)
		if (beside > 0.01 || y < solid.bottom + 0.1 || y > solid.height + 0.01) return
		const lid = y > floorY + bodyTop - 0.06
		const far = lid ? Math.PI * 2 : (Math.PI * 2) / 3
		// The way it is wound already, unless there isn't the thread for it.
		const way = twist < 0 ? -1 : 1
		const to = Math.abs(twist) * GEAR + far < WRUNG ? way * far : -way * far
		blow = { age: 0, from: spin, to, lid }
		answer = null
		sound('clink', 0.8, 1.1)
		sound('creak', 0.6, 1.2)
	}
	function reel(dt) {
		if (!blow) return
		blow.age += dt
		const { age: a, from, to } = blow
		if (a < WHIRLED) spin = from + (to - from) * (1 - (1 - a / WHIRLED) ** 2)
		else if (a < BACK) spin = to * (1 - ease((a - THINKS) / (BACK - THINKS)))
		else if (a < STEADY) {
			const left = 1 - (a - BACK) / (STEADY - BACK)
			spin = -Math.sign(to) * Math.sin((a - BACK) * 7.5) * 0.6 * left
		} else {
			spin = 0
			if (blow.lid) answer = 0
			blow = null
		}
	}
	// Nobody can lift a lid that is screwed down or stood upon.
	const loose = () => (1 - ease((Math.abs(twist) / LIMIT - 0.5) / 0.15)) * (1 - ducked)
	function knock(dt) {
		if (answer === null) return
		const before = answer
		answer += dt
		for (const at of KNOCKS)
			if (before < at && answer >= at && loose() > 0.5) sound('tick', 0.8, 0.8, 0)
		if (answer > FORGOTTEN) answer = null
	}

	function step(dt, player, busy) {
		t += dt
		age += dt
		const near = player && Math.abs(player.y - floorY) < 0.75
		const dx = near ? player.x - AT.x : 0
		const dz = near ? player.z - AT.z : 0
		const saw = attentive
		attentive = near && Math.hypot(dx, dz) < NEAR
		if (attentive && !saw) noticed = t
		if (attentive) aim = wrap(Math.atan2(dx, dz) - REST)
		const above =
			player &&
			player.y > floorY + 0.35 &&
			player.y < floorY + 3 &&
			Math.hypot(player.x - AT.x, player.z - AT.z) < 0.7
		ducked += ((above ? 1 : 0) - ducked) * (1 - Math.exp(-14 * dt))
		const k = Math.abs(twist) / LIMIT
		let easing = 0

		if (!blow) spin *= Math.exp(-12 * dt)
		if (mode === 'watching') {
			const before = twist
			const shown = twist + spin
			reel(dt)
			if (busy) answer = null
			else knock(dt)
			lag = 0
			if (attentive) {
				// Always the short way round to your face, from wherever the head is now, so every lap
				// you walk is a turn it keeps. Near the end the thread fights it and the head drags.
				lag = wrap(Math.atan2(dx, dz) - REST - twist)
				const rate = 16 - 6 * ease((k - 0.6) * 2.5)
				twist += lag * (1 - Math.exp(-rate * dt))
			} else if (twist) {
				const down = Math.min(Math.abs(twist), LET_DOWN * dt)
				twist -= Math.sign(twist) * down
				if (!twist) pops = 0
			}
			const slack = (Math.abs(before) - Math.abs(twist)) / dt
			easing = slack > 0.6 && k > 0.08 ? 1 : 0
			if (easing && k > 0.25 && !sighed && eased > 0.5) {
				sighed = true
				sound('sigh', 1, 1, 0)
			}
			if (slack < -0.6) sighed = false
			ratchet(shown, twist + spin)
			if (Math.abs(twist) >= LIMIT) {
				twist = Math.sign(twist) * LIMIT
				blow = answer = null // it has worse to think about
				set('straining')
				sound('strain', 1, 1, 0)
			}
		} else if (mode === 'straining') {
			// Still trying to keep its eyes on you, with nothing left to do it with.
			if (attentive) {
				lag = wrap(aim - twist)
				const most = LIMIT + 1.2
				twist = clamp(twist + lag * (1 - Math.exp(-6 * dt)), -most, most)
			}
			// With somebody standing on the lid it can only hold on.
			if (age > STRAIN && ducked < 0.1) {
				sprung = twist
				apex = 0.95 + 0.25 * Math.min(pops, 2)
				pops++
				poppedAt = t
				friend = night.value > 0.6 && !busy
				set('popped')
				sound('pop', 1.3, 0.95 + 0.08 * Math.min(pops, 3), 0)
			}
		} else if (mode === 'popped') {
			const past = (moment) => age >= moment && age - dt < moment
			if (age < LANDS) {
				// The lid spins all its turns back out, and more for the look of it, fastest at first,
				// and comes down facing you.
				const u = age / LANDS
				const before = twist
				const spun = sprung + Math.sign(sprung) * Math.PI * 4
				propped = aim
				twist =
					propped + (spun - wrap(spun - propped) + wrap(sprung - propped) - propped) * (1 - u) ** 2
				const crossed = Math.floor(twist / (DETENT * 2)) !== Math.floor(before / (DETENT * 2))
				if (crossed && t - lastTick > 0.045) {
					lastTick = t
					sound('tick', 0.3 * (1 - u) + 0.1, 2.2 - 1.3 * u)
				}
			} else {
				// The lid keeps to the far side of the mochuelo however you walk about.
				propped += wrap(aim - propped) * (1 - Math.exp(-7 * dt)) * (age < PULLS ? 1 : 0)
				twist = propped
			}
			if (past(OUT)) sound('flutter', 0.8, 1, 0)
			if (past(LANDS)) sound('shut', 0.7, 1.25, 0)
			if (past(TURNS - 0.1)) sound('flutter', 0.55, 1.05, 0)
			if (past(friend ? HOVER : TELLS)) sound(friend ? 'delighted' : 'offended', 1.1, 1, 0.02)
			if (friend && age >= GREETS && age < DIVES) {
				homing = null
				flight.copy(owl.root.position)
				set('abroad')
			}
			if (past(PULLS)) sound('creak', 0.5, 0.8, 0)
			if (age >= SHUT) {
				propped = twist = wrap(propped) // however far you walked meanwhile, it starts afresh
				set('dizzy')
				poppedAt = t
				sound('shut', 1, 0.95, 0)
				sound('clink', 0.35, 1.9, 0.05)
			}
		} else if (mode === 'abroad') {
			twist = propped
			if (player) {
				const { x, y, z, yaw } = player
				Object.assign(you, { x, y, z, yaw })
			}
			const off = Math.hypot(you.x - AT.x, you.z - AT.z)
			const leave = busy || night.value < 0.4 || off > FOLLOWS || Math.abs(you.y - floorY) > 4
			if (homing === null && (age > ABROAD || leave)) {
				homing = 0
				sound('delighted', 0.7, 0.88, 0.02)
			}
			if (homing === null) circle()
			else {
				homing += dt
				toward.set(Math.sin(aim) * 0.07, bodyTop + 0.46, Math.cos(aim) * 0.07)
				// Over your head, not through it.
				toward.y += Math.min(0.8, 0.6 * Math.hypot(flight.x - toward.x, flight.z - toward.z))
			}
			flight.lerp(toward, 1 - Math.exp(-(homing === null ? 4 : 2.5 + 5 * homing) * dt))
			if (Math.floor(age / 1.4) !== Math.floor((age - dt) / 1.4)) sound('flutter', 0.4, 1)
			if (homing === null && Math.floor(age / LAP) !== Math.floor((age - dt) / LAP))
				sound('delighted', 0.6, 1.08, 0.05)
			// Home, and in it goes, as soon as nobody is standing on the pot.
			if (homing > 0.4 && ducked < 0.1 && flight.distanceTo(toward) < 0.03) {
				friend = false
				mode = 'popped'
				age = DIVES
			}
		} else if (mode === 'dizzy') {
			// Shut, not quite straight, the world still going round.
			twist = propped + Math.sin(age * 5.2) * 0.55 * (1 - age / DIZZY)
			if (age > DIZZY) set('shaking')
		} else if (mode === 'shaking') {
			twist = propped + Math.sin(age * 44) * 0.22 * (1 - age / SHAKE)
			if (age > SHAKE) {
				twist = propped
				set('watching')
				sound('tick', 0.5, 1)
			}
		}
		eased += (easing - eased) * (1 - Math.exp(-(easing ? 9 : 1.6) * dt))

		const want = expression()
		const quick = 1 - Math.exp(-(mode === 'popped' ? 30 : 13) * dt)
		for (const key in face) face[key] += (want[key] - face[key]) * quick
	}

	// Round your head it goes, quick behind you and slow before your face.
	function circle() {
		const u = (age / LAP) * Math.PI * 2
		const a = you.yaw + Math.PI + u - 0.75 * Math.sin(u)
		const far = REACH + 0.2 * Math.sin(age * 1.3)
		const x = you.x + Math.sin(a) * far - AT.x
		const z = you.z + Math.cos(a) * far - AT.z
		const c = Math.cos(REST)
		const s = Math.sin(REST)
		const high = you.y - floorY + 0.92 + 0.16 * Math.sin(age * 2.3)
		toward.set(x * c - z * s, high, x * s + z * c)
	}

	// How it takes all this. `open` is the eyes, `pupil` their size, `x` and `y` where they look, `lift` and
	// `slope` the brows (slope up in the middle for worry, down for effort), `odd` one of each.
	function expression() {
		const k = Math.min(1, Math.abs(twist * GEAR + spin) / WRUNG)
		if (blow) {
			const swim = blow.age * 9
			const dizzy = ease((blow.age - THINKS) / 0.2) * (1 - ease((blow.age - STEADY + 0.4) / 0.4))
			const shock = 1 - ease((blow.age - THINKS) / 0.3)
			return {
				...plain,
				open: 1 + 0.3 * shock,
				pupil: 0.85 - 0.4 * shock,
				x: Math.cos(swim) * dizzy,
				y: Math.sin(swim) * dizzy,
				lift: 0.3 + 0.7 * shock,
				slope: 0.35,
				odd: 0.7 * dizzy,
				red: 0.5 * k,
			}
		}
		if (mode === 'straining') {
			const shut = ease(age / 0.18)
			return {
				...plain,
				open: 1 - 0.45 * shut,
				pupil: 0.6,
				x: clamp(lag, -1, 1),
				lift: -0.5,
				slope: -0.55,
				red: 1,
			}
		}
		if (mode === 'popped' || mode === 'abroad') {
			// On its back it has an excellent view of who has been living in there.
			const up = mode === 'popped' && age < LANDS ? 0 : 1
			return {
				...plain,
				open: 1.25,
				pupil: 0.45 + 0.3 * up,
				y: -0.8 * up,
				lift: 1,
				slope: 0.3,
				red: 0.4 * (1 - up),
			}
		}
		if (mode === 'dizzy') {
			const swim = age * 9
			const still = 1 - ease((age - DIZZY * 0.6) / (DIZZY * 0.4))
			return {
				...plain,
				open: 0.95,
				pupil: 0.8,
				x: Math.cos(swim) * still,
				y: Math.sin(swim) * still,
				lift: 0.3,
				slope: 0.35 * still,
				odd: 0.7 * still,
			}
		}
		if (mode === 'shaking') return { ...plain, open: 0.12, lift: -0.4 }
		if (!attentive && k < 0.05 && !(answer >= KNOCKS[0])) return asleep
		// Curious at first, with one brow up. Then worried, and more so at every step.
		const worry = ease((k - 0.12) / 0.45)
		const curious = {
			open: 1 + 0.28 * worry,
			pupil: 1.15 - 0.55 * worry,
			x: clamp(lag * 1.6, -1, 1),
			y: 0.5 * (1 - worry),
			lift: 0.25 + 0.6 * worry,
			slope: 0.6 * worry,
			odd: 0.8 * (1 - worry),
			red: ease((k - 0.2) / 0.8) * 0.9,
		}
		// Let go again: eyes shut, brows up, and the colour going out of it.
		const glad = eased * (1 - ease((k - 0.9) / 0.1))
		const relieved = { ...plain, open: 0.16, lift: 0.7, slope: 0.28, red: curious.red * 0.5 }
		const mix = (from, to, k) =>
			Object.fromEntries(Object.entries(from).map(([key, n]) => [key, n + (to[key] - n) * k]))
		const shown = mix(curious, relieved, glad)
		if (answer === null || answer < KNOCKS[0]) return shown
		// Its eyes go to its own lid before it can stop them, and then a long way off.
		const caught = { ...plain, open: 1.3, pupil: 0.5, y: -1.3, lift: 1, slope: 0.5 }
		const innocent = { ...plain, open: 0.8, pupil: 0.9, x: 1.1, y: 1.1, lift: 1.1, slope: 0.15 }
		const act = { ...(answer < INNOCENT ? caught : innocent), red: shown.red }
		return mix(shown, act, loose() * (1 - ease((answer - FORGOTTEN + 0.3) / 0.3)))
	}

	// The mochuelo's part: up out of the dark, dazzled, then you, then the look, then back to bed.
	function wake(top) {
		if (mode === 'abroad') {
			owl.root.visible = true
			owl.root.position.copy(flight)
			const x = you.x - AT.x
			const z = you.z - AT.z
			const c = Math.cos(REST)
			const s = Math.sin(REST)
			// Its eyes are on you all the way round, and it leans into the turn.
			const facing = Math.atan2(x * c - z * s - flight.x, x * s + z * c - flight.z)
			const joy = bump((age % LAP) / 0.6)
			owl.root.rotation.set(-0.1, facing, 0.3 * Math.sin(age * 2.1) + 0.5 * joy, 'YXZ')
			owl.root.scale.setScalar(1.35)
			owl.draw({
				open: 1.12,
				pupil: 1.25,
				heavy: 0,
				cross: 0,
				x: 0,
				y: 0.1,
				spread: 1,
				beat: age / BEAT,
				puff: joy,
			})
			return
		}
		const out = mode === 'popped' && age > OUT
		owl.root.visible = out
		if (!out) return
		const up = ease((age - OUT) / (HOVER - OUT)) * (1 - ducked)
		const down = ease((age - DIVES) / 0.28)
		// The last look: its eyes come back over the rim, and go down as the lid does.
		const peek =
			ease((age - DIVES - 0.2) / 0.12) * (1 - ease((age - PULLS) / (SHUT - PULLS - 0.05)))
		const high = -0.2 + 0.66 * up * (1 - down) + 0.3 * peek * (1 - ducked)
		const airy = up * (1 - down)
		const found = friend ? 1 : ease((age - TURNS) / 0.22) // it has turned to you
		const told = friend ? 0 : ease((age - TELLS + 0.05) / 0.12)
		// It bobs up at the first word and shakes its feathers at the second.
		const huff = bump((age - (friend ? HOVER : TELLS)) / 0.5)
		const shaken = friend ? 0 : bump((age - TELLS - 0.45) / 0.45)
		const lost = Math.sin((age - HOVER) * 5.5) * 0.75 * (1 - found)
		owl.root.position.set(
			Math.sin(aim) * 0.07 * airy,
			top + high + 0.05 * huff + 0.012 * Math.sin(t * 6) * airy,
			Math.cos(aim) * 0.07 * airy,
		)
		owl.root.rotation.set(
			0.16 * told - 0.22 * (1 - found) * airy + 0.7 * bump(down),
			aim + lost + shaken * Math.sin(age * 55) * 0.16,
			(1 - found) * Math.sin(age * 8) * 0.12 * airy,
			'YXZ',
		)
		owl.root.scale.setScalar(0.75 + 0.6 * airy + 0.2 * peek)
		// Two hard blinks, eyes wide at the sight of you, and then the lids come down, flat.
		const squint = 0.14 + 0.12 * Math.max(0, Math.sin((age - HOVER) * 9))
		const wide = friend ? 1 : ease((age - TURNS - 0.05) / 0.12)
		owl.draw({
			open: squint + (1.08 - squint) * wide,
			pupil: friend ? 1.25 : 0.55 + 0.35 * told,
			heavy: 0.95 * told,
			cross: 0.3 * told,
			x: 0,
			y: -0.45 * told,
			// Wings out in the air. At the last it reaches up with both and takes hold of the lid.
			spread: Math.max(airy * ease((age - OUT - 0.18) / 0.2), 0.75 * peek),
			beat: down < 1 ? (age - OUT) / BEAT : 0.25,
			puff: huff + 0.5 * told,
		})
	}

	function pose() {
		const turned = twist + spin
		const wrung = twist * GEAR + spin
		const k = Math.min(1, Math.abs(wrung) / WRUNG)
		// What the belly shows: its own twist, and how hard it is pressed (below zero, stretched).
		let belly = wrung
		let press = k
		let shiver = ease((k - 0.35) / 0.65) * 0.02
		let lift = 0
		let tilt = -0.1
		let rock = 0
		let ajar = 0
		if (mode === 'watching') {
			// Up it comes at the sight of you.
			const perk = bump((t - noticed) / 0.45)
			press = k + Math.sin(t * 2.1) * 0.03 - 0.3 * perk * (1 - k)
			rock = attentive ? (0.09 + Math.sin(t * 0.8) * 0.05) * (1 - k) : 0
			tilt = -0.1 - 0.12 * k - 0.1 * eased
			if (blow) {
				// The lid hops as it is struck, and rolls about once it is home.
				lift = 0.13 * bump(blow.age / WHIRLED)
				press += 0.35 * Math.exp(-9 * blow.age) * Math.cos(28 * blow.age)
				if (blow.age > THINKS)
					rock +=
						Math.sin((blow.age - THINKS) * 9) * 0.2 * (1 - (blow.age - THINKS) / (STEADY - THINKS))
			}
			if (answer !== null) {
				const up = KNOCKS.reduce((sum, at) => sum + bump((answer - at) / KNOCK), 0) * loose()
				lift += 0.075 * up
				tilt -= 0.16 * up
			}
		} else if (mode === 'straining') {
			press = 1 + 0.3 * ease(age / STRAIN) + 0.05 * Math.sin(age * 60)
			shiver = 0.02 + 0.025 * ease(age / STRAIN)
			tilt = -0.2
		} else if (mode === 'abroad') {
			belly = shiver = 0
			press = -0.04 + 0.04 * Math.sin(age * 2.1)
			ajar = AJAR * (1 - ducked)
			tilt = 0
		} else if (mode === 'popped') {
			// The belly springs free at once and rings like a struck spring; the lid is in the air.
			const u = Math.min(1, age / LANDS)
			belly = sprung * GEAR * Math.exp(-7 * age) * Math.cos(20 * age)
			press = Math.exp(-4.5 * age) * (1.3 * Math.exp(-30 * age) - 0.75 * Math.sin(17 * age))
			if (age > LANDS) press += 0.2 * Math.exp(-9 * (age - LANDS)) * Math.cos(30 * (age - LANDS))
			shiver = 0
			const shut = Math.max(ease((age - PULLS) / (SHUT - PULLS)) ** 2, ducked)
			ajar = AJAR * ease((u - 0.55) / 0.45) * (1 - shut)
			lift = 4 * apex * u * (1 - u)
			tilt = Math.sin(u * Math.PI) * 0.3 * (1 - u)
			rock = Math.sin(age * 13) * 0.16 * (1 - u)
			// It settles on the hinge with a small bounce.
			if (age > LANDS)
				ajar -=
					0.3 * Math.exp(-7 * (age - LANDS)) * Math.abs(Math.sin(14 * (age - LANDS))) * (1 - shut)
		} else if (mode === 'dizzy') {
			belly = propped * GEAR * ease(age / 0.8)
			press = 0.45 * Math.exp(-8 * age) * Math.cos(30 * age)
			shiver = 0
			rock =
				Math.sin(age * 38) * 0.3 * Math.exp(-5 * age) + Math.sin(age * 5) * 0.14 * (1 - age / DIZZY)
			tilt = 0.1
		} else if (mode === 'shaking') {
			belly = propped * GEAR
			press = shiver = 0
		}

		// The feet are planted, so it shakes from the ankles up.
		const sway = { x: Math.sin(t * 85) * shiver, z: Math.cos(t * 71) * shiver }
		const tall = 1 - 0.4 * press
		const wideBelly = 1 + 0.2 * press
		rings.forEach(({ ring }, i) => {
			const u = (i + 1) / (rings.length + 1)
			// Narrowest where a wrung cloth is narrowest, and fattest there when it is only pressed.
			const waist = 1 + (wideBelly - 1) * (0.5 + Math.sin(u * Math.PI))
			ring.position.set(sway.x * u, FOOT + (i + 0.5) * RING * tall, sway.z * u)
			ring.rotation.y = belly * u
			ring.scale.set(waist, tall, waist)
		})
		paint(belly, tall)
		const top = FOOT + rings.length * RING * tall - 0.005
		// Open, it hangs back from the hinge like the lid of a chest, away from you.
		const back = RIM * (1 - Math.cos(ajar))
		head.position.set(
			sway.x - Math.sin(turned) * back,
			top + RIM * Math.sin(ajar) + lift,
			sway.z - Math.cos(turned) * back,
		)
		head.rotation.set(tilt * (ajar ? 1 - ajar / AJAR : 1) - ajar, turned, rock, 'YXZ')
		wake(top)

		const blink =
			mode === 'watching' && !blow && answer === null && k < 0.3 && t % 4.1 < 0.12 ? 0.1 : 1
		for (const { side, eye, pupil, brow } of eyes) {
			const open = Math.max(0.1, (face.open + 0.25 * face.odd * side) * blink)
			const big = 0.85 + 0.15 * Math.max(1, open)
			eye.scale.set(big, Math.min(open, 1.3), 1)
			pupil.scale.set(face.pupil, face.pupil / Math.max(0.6, Math.min(1, open)), 1)
			pupil.position.x = face.x * 0.024
			pupil.position.y = face.y * 0.018
			const raise = face.lift + face.odd * side * 0.8
			brow.position.set(
				side * 0.078,
				0.142 + 0.068 * Math.min(1, open) + 0.012 + raise * 0.022,
				0.178,
			)
			brow.rotation.set(-0.2, side * 0.2, -side * face.slope)
		}
		blush(clamp(face.red))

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
		if (mode === 'abroad') owl.root.getWorldPosition(from)
		else from.set(AT.x, floorY + 0.5, AT.z)
		const dx = from.x - eye.x,
			dz = from.z - eye.z
		const d = Math.hypot(dx, dz, from.y - eye.y)
		heard.gain = d > 24 ? 0 : 1 / (1 + (d / 5) ** 2)
		heard.pan = (0.8 * (dx * right.x + dz * right.z)) / Math.max(d, 1)
	}

	signal.addEventListener(
		'abort',
		() => {
			scene.remove(root)
			scene.remove(dust)
			dispose()
		},
		{ once: true },
	)

	start()
	pose()
	const update = (dt, player, camera, busy = false) => {
		if (!dt) return
		listen(camera)
		step(Math.min(dt, 1 / 20), player, busy)
		pose()
	}
	update.solid = solid
	update.tell = tell
	update.dust = dust
	update.reset = () => {
		start()
		pose()
	}
	update.state = () => ({ mode, twist, spin, pops, face })
	return update
}
