import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
import { glowMaterial } from '../../../core/marks.js'
import { FORWARD_LAYER, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { onSlab } from '../courts/doorkeeper-lodge.js'
import T from '../tune.js'
import { jarFace } from './jar-face.js'
import { lampSpark } from './lamp-spark.js'
import { bump, clamp, ease, easeOver, wrap } from './motion.js'
import { stairPennants } from './stair-pennants.js'

// A small open-mouthed pot who keeps the door of the lodge past the west bridge
// (courts/doorkeeper-lodge.js). He stands on the slab that opens it, frets at the shut door, and is far too
// light. He tries as soon as you come near: he heaves, he comes down with all his weight, the door sinks a hand's width, trembles and
// slams back up, and he is crushed. Then he hopes again.
//
// He hops and waves at whoever comes along the bridge, and the door rattles as he lands. Stand beside him and the door goes down, and
// he jumps for joy as long as you stay. Step off and it shuts at once: he leaps on the slab with all his might, it
// gives a little and throws him back, and he looks to your ball. Run at the gate instead and it knocks you back a
// step as it shuts, and he leaps over your head, lands before your nose, looks at your ball and opens his mouth
// wide (`MEET`). The second time he comes and the ball is still in your hand, he helps himself to it (`helpsHimself`).
// Otherwise he hops home round you and waits there. A throw he catches out there takes him straight
// back to the slab. A ball in the belly rocks him, and the door
// jumps with the blow, which gives him an idea. A ball at the shut door sets him hopping on the slab for
// your attention, and the door gives a little each time he lands: it is him you want. (One try of his own gives him the same.) From then on he
// looks at the ball in your hand, then up at his own open mouth, and stretches. Throw it in and he
// swallows it, sits down hard, and the door goes down and stays. He gives the ball back, and holds
// the door for you ever after, beaming. He will never know.
//
// Behind the door a little one stirs while you are in the room: he bumps his head on the shelf, his lamp
// sways and chimes, and the shutter drops for a while. He looks at your ball and up at the lamp, and
// then he is shut in again. Only a lamp you have lit is ever gold, and it stays so. A ball at a shutter sets the one behind it off at once,
// and one thrown in at the open window he catches and knocks up against his own lamp (`KNOCKS`).
//
// With all three little ones awake there is nothing more to do in their room. They look past you at the
// door, jump down and hop out by you on either side, and the biggest waits in the doorway until you come.
// He calls you from out there, and they wait for you on the stairs.
// The last bell sends a spark past your head to the door (lamp-spark.js), since they leave behind your back.
// A lamp in the bells' gold burns at the head of them from then on, and none of the three sleeps again.
//
// Hook: `const keeper = doorkeeper(scene, lodgeSpots, signal, { solved, onSolved, woken, onWoken })`; push
// `keeper.solid` into the walk's collider; give `keeper.weights(player)` to the sim; `keeper.ball(sim)`
// after each step of it; `keeper.tell(fact)`; `keeper.shake(devices, door)` on the frame's devices
// before they are drawn; then `keeper(dt, sim, camera)` each frame, with `camera` null and `dt` 0
// while paused; `keeper.reset()` on a restart.

const TALL = 0.82
const HALF = 0.22 // half his footprint, for the collider
const FAR = 36 // metres: he hops and waves at whoever comes along the bridge
const HAIL = 2.6 // seconds from one wave to the next
const CALLS = 4 // times he calls you out of the room aloud; after that he only waves
const CALL = 14 // metres his knocking carries at half strength; all else fades from 4
// Seconds from the last bell until each little one jumps down, the biggest last.
const AWAY = [1.3, 2.6, 1.9]
const PACE = 3.3 // m/s, and a hop for every STRIDE metres
const STRIDE = 0.72
const COME = 2.9 // metres from the one waiting outside the door at which he goes on
const CLEAR = 0.7 // metres the little ones keep from you on their way out
const NEAR = 15 // metres: he only performs for company
const TRY = { rest: 1.7, heave: 0.75, strain: 1.15, crushed: 2.9 } // seconds of each act
const DIP = 0.13 // how far down the door goes for him, of the whole way
const LOOK = { hops: 3, each: 0.5 } // when a ball hits his door: how often he jumps, and for how long
// You have stepped off: he gapes at the closing door, is in the air until `land`, and holds it until `slip`.
const LEFT = { gape: 0.4, land: 0.95, slip: 1.75, end: 2.1, dip: 0.34 }
const STAMP = 4.5 // seconds between his visits to whoever stands at the shut door
// Seconds of a visit: the leap, until he shows you his mouth, until he takes the ball from your hand himself (from
// his second visit on), until he goes home; metres he leaps up, the seconds you take to stagger back, and how near
// you must be for him to take it.
const MEET = { leap: 0.55, shows: 1, takes: 1.8, home: 4.2, high: 1.75, stagger: 0.35, reach: 2.2 }
const KNOCKS = { catch: 0.14, up: 0.6, hit: 0.95 } // seconds from a sleeper's catch to his lamp
const STIR = { first: 0.7, bonk: 0.4, up: 1.1, out: 3, long: 6, rest: 1.4 } // seconds of a sleeper's try at his lamp
const STIRS = [1, 0, 2] // whose turn it is, the one straight ahead first
const SNAP = 0.16 // to tip forward and catch a throw that would have hit him in the face
const GULP = 0.42 // from the catch to the bottom
const KEEP = 1.7 // and how long he holds on to it before it comes back up
const SKIN = { body: 'terracotta', band: 'cream' }

const HOP = '/sfx/kept/jar.arrive--a-big-hollow-clay-jar-hops-down-and-sets-001.ogg'
const STRAIN = '/sfx/kept/rosca.strain--clay-003.ogg'
const GRIND = '/sfx/kept/warden.gnomon.arrival--slide-rock.ogg'
const SLAM = '/sfx/kept/loose.hit--impact-wood-medium-001.ogg'
const SIGH = '/sfx/kept/creature.windup--loud-quick-hoarse-breath-sucked-in-throu-002.ogg'
const KNOCK = '/sfx/kept/rosca.pop--ceramic-lid-003.ogg'
const CORK = '/sfx/kept/creature.shot--punchy-hollow-bottle-cork-pop-with-a-sho-001.ogg'
const BELL = '/sfx/kept/ball-hit--impact-bell-heavy-004.ogg'
const CHEER = '/sfx/kept/rosca.delighted--owl-001.ogg'

// Everything a mood does to him. `mouth` runs from a sulk (-1) to a beam (1).
const moods = {
	proud: {
		bow: 0,
		brow: 0.02,
		bend: 0.1,
		open: 1,
		cheek: 0.2,
		mouth: 0.5,
		arms: 0.1,
		lean: -0.1,
		tall: 1.03,
	},
	fretting: {
		brow: 0.05,
		bend: 0.6,
		open: 1.5,
		cheek: 0,
		mouth: -0.45,
		arms: -0.35,
		lean: 0.08,
		tall: 0.95,
	},
	strain: {
		brow: -0.03,
		bend: -0.35,
		open: 0.6,
		cheek: 0,
		mouth: -0.35,
		arms: -0.35,
		lean: 0.06,
		tall: 0.93,
	},
	crushed: {
		brow: 0.03,
		bend: 0.65,
		open: 1.7,
		cheek: 0,
		mouth: -1,
		arms: -0.75,
		lean: 0.24,
		tall: 0.88,
	},
	cross: {
		brow: -0.03,
		bend: -0.55,
		open: 0.9,
		cheek: 0,
		mouth: -0.7,
		arms: -0.6,
		lean: 0.05,
		tall: 0.96,
	},
	gulping: {
		brow: 0.1,
		bend: 0,
		open: 2,
		cheek: 0,
		mouth: 0.2,
		arms: 0.9,
		lean: 1,
		tall: 0.92,
	},
	hailing: {
		brow: 0.08,
		bend: 0.1,
		open: 1.7,
		cheek: 0,
		mouth: 0.8,
		arms: 1.1,
		lean: 0,
		tall: 1.1,
	},
	offering: {
		brow: 0.1,
		bend: 0.5,
		open: 2,
		cheek: 0,
		mouth: 0.4,
		arms: 1.35,
		lean: 0.3,
		tall: 1.2,
	},
	asking: {
		brow: 0.07,
		bend: 0.4,
		open: 1.9,
		cheek: 0,
		mouth: 0.25,
		arms: 0.75,
		lean: 0.4,
		tall: 1,
	},
	// So near, only a deep bow shows you the inside of his mouth.
	gaping: {
		brow: 0.1,
		bend: 0.5,
		open: 2,
		cheek: 0,
		mouth: 0.4,
		arms: 1.35,
		lean: 0.52,
		tall: 1.04,
	},
	startled: {
		brow: 0.1,
		bend: 0,
		open: 2,
		cheek: 0,
		mouth: -0.2,
		arms: 0.9,
		lean: 0,
		tall: 1.05,
	},
	beaming: {
		brow: 0.06,
		bend: 0,
		open: 1.2,
		cheek: 0.72,
		mouth: 1,
		arms: 1,
		lean: -0.12,
		tall: 1.06,
	},
}

function buildPot(owned) {
	const materials = {}
	const material = (role, flat = false) =>
		(materials[role + flat] ??= (() => {
			const m = makeStyleMaterial(role, { flat })
			owned.push(m)
			return m
		})())
	const add = (geometry, m, parent) => {
		owned.push(geometry)
		const mesh = new THREE.Mesh(geometry, m)
		parent.add(mesh)
		return mesh
	}
	const root = new THREE.Group()
	const body = new THREE.Group() // leans and squashes about his foot
	root.add(body)
	const p = (r, y) => new THREE.Vector2(r, y)
	const profile = [
		p(0.15, 0),
		p(0.17, 0.05),
		p(0.255, 0.18),
		p(0.29, 0.32),
		p(0.28, 0.45),
		p(0.225, 0.58),
		p(0.185, 0.66),
		p(0.2, 0.73),
		p(0.25, 0.8),
		p(0.25, TALL),
		p(0.215, TALL),
		p(0.165, 0.72),
	]
	const sides = 14
	const facet = (2 * Math.PI) / sides
	add(new THREE.LatheGeometry(profile, sides, -facet / 2), material(SKIN.body), body)
	// Two painted bands: one at the foot, one round the lip that shows the way in.
	const band = (r, y, thick) =>
		add(
			new THREE.TorusGeometry(r, thick, 6, 28).rotateX(Math.PI / 2).translate(0, y, 0),
			material(SKIN.band),
			body,
		)
	band(0.236, TALL - 0.012, 0.03)
	band(0.215, 0.115, 0.018)
	const dark = add(
		new THREE.CircleGeometry(0.18, 24).rotateX(-Math.PI / 2),
		material('hole', true),
		body,
	)
	dark.position.y = 0.73

	// His handles are his arms: a loop hinged at each shoulder.
	const arms = [-1, 1].map((side) => {
		const hinge = new THREE.Group()
		hinge.position.set(side * 0.235, 0.5, 0)
		body.add(hinge)
		const arm = add(
			new THREE.TorusGeometry(0.095, 0.032, 8, 18, Math.PI * 1.25),
			material(SKIN.body),
			hinge,
		)
		arm.position.x = side * 0.085
		arm.rotation.z = side > 0 ? -Math.PI * 0.625 : Math.PI * 0.375
		return { side, hinge }
	})

	const look = jarFace(body, {
		body: profile.slice(0, 7),
		first: -facet / 2,
		facet,
		y: 0.45,
		size: 0.4,
		add,
		ink: material('ink', true),
		eye: material('eye', true),
	})
	// One stroke under the eyes, bent up or down as he feels.
	const stroke = new THREE.PlaneGeometry(1, 1, 12, 1)
	const mouth = add(stroke, material('ink', true), body)
	mouth.frustumCulled = false
	function smile(k) {
		const { position, normal } = stroke.attributes
		for (let i = 0; i <= 12; i++) {
			const u = (2 * i) / 12 - 1
			const wide = 0.085 + 0.03 * Math.abs(k)
			const at = 0.31 + 0.062 * k * (u * u - 0.5)
			const thick = 0.012 + 0.02 * Math.max(0, k) * (1 - u * u)
			const a = (u * wide) / 0.29
			for (let j = 0; j < 2; j++) {
				const n = j * 13 + i
				position.setXYZ(
					n,
					Math.sin(a) * 0.312,
					at + (j ? -thick : thick * 0.6),
					Math.cos(a) * 0.312,
				)
				normal.setXYZ(n, Math.sin(a), 0, Math.cos(a))
			}
		}
		position.needsUpdate = normal.needsUpdate = true
	}
	return {
		root,
		body,
		arms,
		look,
		smile,
		pose: { ...moods.proud, turn: 0, x: 0, y: 0 },
	}
}

// Ease every part of a figure towards a mood and set it.
function wear(pot, mood, k, { x = 0, y = 0, blink = 0 } = {}) {
	const { pose } = pot
	for (const part in moods.proud) pose[part] += ((mood[part] ?? 0) - pose[part]) * k
	pose.x += (x - pose.x) * k
	pose.y += (y - pose.y) * k
	pot.look({
		bow: 0,
		brow: pose.brow,
		bend: pose.bend,
		open: pose.open * (1 - 0.9 * blink),
		cheek: pose.cheek,
		pupil: 1,
		x: pose.x,
		y: pose.y,
	})
	pot.smile(pose.mouth)
	for (const { side, hinge } of pot.arms) hinge.rotation.z = side * 0.85 * pose.arms
	pot.body.rotation.set(pose.lean, 0, 0)
	const wide = 1 / Math.sqrt(pose.tall)
	pot.body.scale.set(wide, pose.tall, wide)
}

// The lamp at the head of the stairs: cold glass until all three are up, then their gold.
function stairLamp(owned) {
	const root = new THREE.Group()
	const own = (o) => (owned.push(o), o)
	const globe = own(new THREE.SphereGeometry(0.33, 20, 14))
	const cold = new THREE.Mesh(globe, own(makeStyleMaterial('seaTeal')))
	// Painted over the finished frame, or the sun it stands in bleaches the gold to cream.
	const gold = new THREE.Mesh(globe, own(new THREE.MeshBasicMaterial({ color: '#ffc02e' })))
	const halo = new THREE.Mesh(globe, own(glowMaterial('#ffb52e', 0.4)))
	for (const m of [gold, halo]) m.layers.set(FORWARD_LAYER)
	glows(halo, '#c97a10')
	root.add(cold, gold, halo)
	return {
		root,
		burn(on, t = 0) {
			cold.visible = !on
			gold.visible = halo.visible = on
			halo.scale.setScalar(1.45 + 0.12 * Math.sin(t * 2.4))
		},
	}
}

export function doorkeeper(
	scene,
	spots,
	signal,
	{ solved: open = false, onSolved = () => {}, woken = false, onWoken = () => {} } = {},
) {
	const { keeper: home, gate, slab, meet } = spots
	const at = { ...home } // where he is now
	const owned = []
	const pot = buildPot(owned)
	pot.root.name = 'doorkeeper'
	scene.add(pot.root)
	const little = spots.little.map((spot, i) => {
		const one = buildPot(owned)
		one.root.scale.setScalar([0.56, 0.66, 0.5][i])
		const { x, y, z } = woken ? spots.queue[i] : spot
		one.root.position.set(x, y, z)
		one.root.rotation.y = Math.PI / 2
		scene.add(one.root)
		// `way` is his road out of the room and `gone` how far along it he is, in metres.
		return { ...one, up: woken, age: 9, i, way: null, gone: 0, out: woken }
	})
	const lamp = stairLamp(owned)
	lamp.root.position.set(spots.lamp.x, spots.lamp.y, spots.lamp.z)
	scene.add(lamp.root)
	lamp.burn(woken)
	const pennants = stairPennants(scene, spots.pennants, owned)
	const spark = lampSpark(
		scene,
		{
			...spots.spark,
			lamp: spots.lamp,
			within: spots.within,
			turn: { x: spots.stairs.x, y: at.y + 1.75, z: 75 },
			foot: { x: spots.below.x, y: -0.6, z: 65 },
		},
		owned,
	)

	const solid = {
		x: at.x,
		z: at.z,
		halfX: HALF,
		halfZ: HALF,
		bottom: at.y,
		height: at.y + TALL,
	}
	const outward = Math.PI / 2 // facing the bridge
	const toGate = Math.atan2(gate.x - at.x, gate.z - at.z)
	let solved = open
	let act,
		t,
		age,
		fails,
		asking,
		blow,
		begged,
		refused,
		swallowed,
		spat,
		helped,
		cheer,
		yaw,
		stood,
		met,
		stamped,
		visits,
		stir,
		knocks,
		trip,
		lift,
		push,
		dip
	function reset() {
		solved ||= open
		act = 'rest'
		t = age = fails = dip = 0
		asking = helped = stood = met = false
		stamped = STAMP
		visits = 0
		stir = null // which sleeper is trying, and for how long
		blow = cheer = begged = 9
		swallowed = null // the ball in him, for how long, and where he caught it
		refused = null // the ball that last bounced off him
		spat = null
		solid.ballsPass = false
		yaw = outward
		Object.assign(at, home)
		knocks = null // the ball a sleeper has caught, for how long, and where
		trip = null // his way from one place to another: points, metres a second or one leap
		push = null // where you stood when the gate knocked you back
		lift = 0
		settle(null)
	}
	const isHome = () => at.x === home.x && at.z === home.z
	// His stone, wherever he stands. Before the gate it is deeper, to keep your eyes far enough from him to
	// see him whole. In the air he has none, nor where you stand yourself.
	function settle(player) {
		const out = !isHome()
		const near = out ? meet.line - 0.45 : at.x + HALF
		const far = out ? gate.x + 0.16 : at.x - HALF
		solid.x = (near + far) / 2
		solid.halfX = (near - far) / 2
		solid.z = at.z
		const clear =
			!player ||
			Math.abs(player.x - solid.x) >= solid.halfX + T.radius ||
			Math.abs(player.z - solid.z) >= HALF + T.radius ||
			player.y >= at.y + TALL
		const there = !trip && clear && !yields(player) && (!out || act === 'meet')
		solid.bottom = there ? at.y : -90
		solid.height = there ? at.y + TALL : -89
	}
	// With his door open he is nobody's hindrance: he steps out of the road of whoever comes close.
	function yields(player) {
		if (!solved || !player || !isHome() || player.y >= at.y + TALL || player.y < at.y - 0.3)
			return false
		return Math.hypot(player.x - at.x, player.z - at.z) < 1.15
	}
	let sidestep = 0
	function giveWay(dt, player) {
		const side = player.z > at.z + 0.1 ? -1 : 1
		const room = Math.min(78.35, player.z + side * 0.85) - at.z
		const to = yields(player) ? (side > 0 ? Math.max(0, room) : Math.min(0, room)) : 0
		sidestep += (to - sidestep) * (1 - Math.exp(-dt * 14))
	}
	function leap(to) {
		trip = { points: [{ x: at.x, z: at.z }, to], leap: true, age: 0 }
	}
	// Round whoever stands before the gate, on the side with more room.
	function hopHome(player) {
		const lane = meet.lanes[player.z > gate.z + 0.4 ? 0 : 1]
		trip = {
			points: [{ x: at.x, z: at.z }, { x: meet.turn, z: lane }, { x: home.x - 0.7, z: lane }, home],
			age: 0,
		}
	}
	function travel(dt) {
		if (!trip) return
		trip.age += dt
		const { points } = trip
		if (trip.leap) {
			const k = clamp(trip.age / MEET.leap)
			at.x = points[0].x + (points[1].x - points[0].x) * k
			at.z = points[0].z + (points[1].z - points[0].z) * k
			lift = MEET.high * 4 * k * (1 - k)
			if (k < 1) return
		} else {
			const gone = trip.age * PACE * 1.25
			let left = gone
			let n = 0
			const leg = (n) => Math.hypot(points[n + 1].x - points[n].x, points[n + 1].z - points[n].z)
			while (n < points.length - 1 && left > leg(n)) left -= leg(n++)
			if (n < points.length - 1) {
				const k = left / leg(n)
				at.x = points[n].x + (points[n + 1].x - points[n].x) * k
				at.z = points[n].z + (points[n + 1].z - points[n].z) * k
				lift = 0.26 * Math.abs(Math.sin((Math.PI * gone) / STRIDE))
				return
			}
		}
		const end = points[points.length - 1]
		at.x = end.x
		at.z = end.z
		lift = 0
		trip = null
		sound(HOP, 0.6, 1.4, CALL)
	}
	// Once you have run at the gate.
	function visit(player) {
		asking = true
		visits++
		stamped = 0
		push = { x: player.x, age: 0 }
		play('meet')
		// In front of you, and a little to the side your hand is not.
		leap({ x: meet.x, z: clamp(player.z - 0.15, meet.z - 0.55, meet.z + 0.55) })
		sound(STRAIN, 0.4, 1.3, CALL)
	}
	reset()
	let you = null // the player, for facts that come without him
	let clock = 0 // the sim's own, which the bells swing by
	let family = 0 // seconds since all three were up, while they are

	const ear = { far: Infinity, pan: 0 }
	const eye = new THREE.Vector3()
	const right = new THREE.Vector3()
	function listen(camera) {
		if (!camera) return (ear.far = Infinity)
		eye.copy(camera.eye)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const dx = at.x - eye.x,
			dz = at.z - eye.z
		const d = Math.hypot(dx, dz, at.y + 0.5 - eye.y)
		ear.far = d
		ear.pan = (0.8 * (dx * right.x + dz * right.z)) / Math.max(d, 1)
	}
	function sound(url, gain, rate, carry = 4) {
		if (ear.far < FAR)
			playSample(url, {
				rate,
				rateJitter: 0.05,
				spatial: { gain: gain / (1 + (ear.far / carry) ** 2), pan: ear.pan },
			})
	}
	const play = (next) => {
		act = next
		t = 0
	}

	function solve() {
		if (solved) return
		solved = true
		cheer = 0
		onSolved()
	}

	// The gate knocks you back from its foot, so that he has room to land and you to see him.
	function stagger(player) {
		if (act !== 'meet' || !push || solved) return
		if (Math.abs(player.z - meet.z) > meet.half || player.x < gate.x || player.y > at.y + 1.2)
			return
		const line = push.x + (meet.line - push.x) * easeOver(push.age, 0, MEET.stagger)
		if (player.x < line) player.x = Math.min(line, meet.line)
	}

	// You have seen his open mouth before, and still the ball is in your hand. He takes it out of your glove.
	function helpsHimself(sim) {
		const { player } = sim
		if (act !== 'meet' || trip || isHome() || solved || swallowed || helped) return
		if (visits < 2) return
		if (t < MEET.takes || player.held === null || !player.grounded) return
		const dx = player.x - at.x
		const dz = player.z - at.z
		if (Math.hypot(dx, dz) > MEET.reach) return
		const b = sim.balls.find((o) => o.id === player.held)
		if (!b) return
		const from = sim.hand()
		player.held = null
		Object.assign(b, from, { owner: 'you', releasedAt: sim.t, bounced: true, rest: 0, gone: false })
		swallowed = { id: b.id, age: 0, from }
		sound(KNOCK, 0.6, 0.8)
		solve()
	}

	const ajar = (i) => stir?.i === i && stir.age > STIR.bonk && stir.age < stir.out + 0.1
	// A ball in at a sleeper's open window: he holds it a moment, then knocks it up at his lamp from below.
	function windows(sim) {
		if (knocks) {
			const b = sim.balls.find((o) => o.id === knocks.id && o.owner === 'you')
			const spot = spots.little[knocks.i]
			const { bell } = spots
			const { age: since, from } = knocks
			if (!b || little[knocks.i].up) return (knocks = null)
			const lips = { x: spots.spark.wall + 0.16, y: spot.y + 0.45 }
			const before = bell.x + bell.before
			const caught = easeOver(since, 0, KNOCKS.catch)
			const k = easeOver(since, KNOCKS.up, KNOCKS.hit - KNOCKS.up)
			b.x = from.x + (lips.x - from.x) * caught + (before - lips.x) * Math.min(1, 2 * k)
			b.y = from.y + (lips.y - from.y) * caught + (bell.y - lips.y) * k
			b.z = from.z + (spot.z - from.z) * caught
			Object.assign(b, { vx: 0, vy: 0, vz: 0, gravity: 0, rest: 0, bounced: true })
			if (since < KNOCKS.hit) return
			// The last hand's breadth it flies by itself, and rings the bell as any throw does.
			Object.assign(b, { vx: -6, vy: 0.4, gravity: T.ballGravity })
			b.rung?.clear()
			knocks = null
			return
		}
		const { shutters, spark: mark } = spots
		for (const b of sim.balls) {
			if (b.owner !== 'you' || b.bounced || b.x > mark.wall + 0.45 || b.x < mark.wall) continue
			const i = spots.little.findIndex((s) => Math.abs(b.z - s.z) < shutters.half)
			if (i < 0 || !ajar(i) || little[i].up) continue
			if (b.y < spots.little[i].y - 0.1 || b.y > shutters.top) continue
			knocks = { id: b.id, i, age: 0, from: { x: b.x, y: b.y, z: b.z } }
			stir.age = STIR.up
			sound(KNOCK, 0.6, 1.5, CALL)
			return
		}
	}

	// After each step of the sim. A ball at his lips goes in; once he has had the idea he leans out
	// for any ball thrown his way.
	function ball(sim) {
		stagger(sim.player)
		windows(sim)
		helpsHimself(sim)
		if (swallowed) {
			const b = sim.balls.find((o) => o.id === swallowed.id && o.owner === 'you')
			if (!b) swallowed = null // called home out of his belly
			else if (swallowed.age < KEEP) {
				// From wherever he caught it to his lips, then down.
				const { age: since, from } = swallowed
				const k = easeOver(since, 0, SNAP)
				const down = easeOver(since, SNAP, GULP - SNAP)
				// His lips tip with him, and the ball goes down along the way he leans.
				const depth = 0.86 - 0.5 * down
				const out = depth * Math.sin(pot.pose.lean)
				b.x = from.x + (at.x + out * Math.sin(yaw) - from.x) * k
				b.y = from.y + (at.y + depth * Math.cos(pot.pose.lean) - from.y) * k
				b.z = from.z + (at.z + out * Math.cos(yaw) - from.z) * k
				Object.assign(b, { vx: 0, vy: 0, vz: 0, gravity: 0, rest: 0 })
			} else {
				// Up and over to you, slow enough to catch.
				const { x, y, z } = sim.player
				const time = 0.85
				const from = at.y + TALL + 0.15
				Object.assign(b, {
					x: at.x,
					y: from,
					z: at.z,
					gravity: T.ballGravity,
					rest: 0,
					bounced: true,
				})
				b.vx = clamp((x - at.x) / time, -7, 7)
				b.vz = clamp((z - at.z) / time, -7, 7)
				b.vy = clamp((y + 0.9 - from) / time + (T.ballGravity * time) / 2, 2, 7)
				spat = b.id
				swallowed = null
				cheer = 0
				sound(CORK, 0.7, 1.25)
			}
		}
		if (spat !== null) {
			const b = sim.balls.find((o) => o.id === spat && o.owner === 'you')
			if (!b || Math.hypot(b.x - at.x, b.z - at.z) > 0.6 || b.y > at.y + TALL + 0.5) spat = null
		}
		if (!sim.balls.some((b) => b.id === refused)) refused = null
		if (!solved && !swallowed)
			for (const b of sim.balls) {
				if (b.owner !== 'you') continue
				const far = Math.hypot(b.x - at.x, b.z - at.z)
				const up = b.y - at.y
				const lips = far < 0.34 && up > TALL - 0.08 && up < TALL + 0.4
				// Once he has begun to try he tips forward for any throw at his front, high or low, but
				// not for one that has just bounced off him.
				const out = act === 'meet' || !isHome()
				const front = (b.x - at.x) * Math.sin(yaw) + (b.z - at.z) * Math.cos(yaw) > 0
				const lean =
					asking && front && b.id !== refused && far < 0.8 && up > 0.15 && up < TALL + 0.5
				const near = out && !b.bounced && far < 0.8 && up > -0.1 && up < TALL + lift + 0.5
				if (!lips && !lean && !near) continue
				swallowed = { id: b.id, age: 0, from: { x: b.x, y: b.y, z: b.z } }
				sound(KNOCK, 0.6, 0.8)
				solve()
				break
			}
		solid.ballsPass = swallowed !== null || spat !== null || !isHome()
	}

	function tell(fact) {
		if (fact.kind !== 'wall' && fact.kind !== 'bounce') return
		if (fact.x < spots.spark.wall + 0.3) {
			const { shutters } = spots
			const i = spots.little.findIndex((s) => Math.abs(fact.z - s.z) < shutters.half)
			if (i >= 0 && fact.y < shutters.top && !little[i].up) stir = { i, age: 0, out: STIR.long }
		}
		const atDoor =
			Math.abs(fact.x - gate.x) < 0.3 &&
			Math.abs(fact.z - gate.z) < 0.95 &&
			fact.y < gate.y + gate.height
		if (fact.kind === 'wall' && atDoor && !solved && !swallowed && !helped) {
			if (act === 'meet') return
			if (you && you.x < home.x) return visit(you)
			begged = 0
			asking = true
			play('rest')
			return
		}
		const reach = HALF + 0.02
		if (Math.abs(fact.x - at.x) > reach || Math.abs(fact.z - at.z) > reach) return
		if (fact.y < at.y + 0.02 || fact.y > at.y + TALL + 0.02) return
		blow = 0
		refused = fact.ball
		asking = true
		sound(KNOCK, 0.6, 1.3)
	}

	// Whoever stands on his head is on the slab as well.
	function weights(player) {
		const list = []
		const heavy = solved && (!swallowed || (swallowed.age > GULP && isHome()))
		const ridden = onSlab(player) && player.grounded && Math.abs(player.y - at.y - TALL) < 0.1
		if (heavy || ridden) list.push({ ...slab, r: 0.1 })
		return list
	}

	// While you are in the room the sleepers take turns, until their lamps burn.
	function stirring(dt, player) {
		if (stir && little[stir.i].up) stir = null
		if (!stir) {
			const i = STIRS.find((i) => !little[i].up)
			if (i === undefined || !spots.within(player)) return
			stir = { i, age: -STIR.first, out: STIR.out }
		}
		const { age: was } = stir
		if (knocks) knocks.age += dt
		else stir.age += dt
		const passed = (when) => was < when && stir.age >= when
		if (passed(0) || passed(STIR.bonk / 2)) sound(KNOCK, 0.5, 1.5, CALL)
		if (passed(STIR.bonk)) sound(BELL, 0.5, 1.25, CALL)
		if (passed(stir.out)) sound(SLAM, 0.3, 1.5, CALL)
		if (stir.age > stir.out + STIR.rest) stir = null
	}

	function step(dt, sim) {
		const { player } = sim
		you = player
		t += dt
		if (push) push.age += dt
		travel(dt)
		settle(player)
		giveWay(dt, player)
		age += dt
		const hopped = Math.floor(begged / LOOK.each)
		begged += dt
		if (Math.floor(begged / LOOK.each) > hopped && hopped < LOOK.hops) {
			sound(HOP, 0.5, 1.5, CALL)
			sound(SLAM, 0.35, 1.1, CALL)
		}
		blow += dt
		cheer += dt
		if (swallowed) swallowed.age += dt
		const away = Math.hypot(player.x - at.x, player.z - at.z)
		if (spots.within(player)) solve()
		const all = little.every((one) => one.up)
		const before = family
		family = all ? family + dt : 0
		if (all && !woken) {
			woken = true
			onWoken()
			const last = little.reduce((a, b) => (b.age < a.age ? b : a))
			spark.go({ ...spots.spark.bell, z: spots.little[last.i].z })
		}
		lamp.burn(woken, age)
		pennants.flutter(age)
		stirring(dt, player)
		const call = Math.floor((family - 1.2) / HAIL)
		if (all && call > Math.floor((before - 1.2) / HAIL) && call < CALLS && spots.within(player)) {
			sound(CHEER, 0.6, 1.2, CALL)
			sound(HOP, 0.4, 1.4, CALL)
		}
		const free = Math.hypot(player.x - home.x, player.z - home.z) > 0.75
		if (solved) {
			// Down with the ball, and straight back to the slab with it.
			if (!isHome() && !trip && (!swallowed || swallowed.age > GULP) && (free || swallowed))
				leap(home)
			return
		}
		const beside = onSlab(player) && player.y < at.y + TALL + 0.2 && player.y > at.y - 0.1
		if (beside !== helped) {
			helped = beside
			if (helped) {
				cheer = 0
				sound(CHEER, 0.4, 1.35)
			} else {
				asking = true
				sound(SIGH, 0.3, 1.4)
				// Whoever makes for the gate has him at his back.
				if (player.x < slab.x && -Math.sin(player.yaw) < -0.3) visit(player)
				else play('left')
			}
		}
		if (act === 'meet') {
			// Your weight on the slab, or you have gone: home he goes.
			const over = helped || t > MEET.home || away > 7
			if (isHome() && !trip) play('rest')
			else if (over && !trip && free) hopHome(player)
			return
		}
		if (helped) return
		// As far off as he pushes you back.
		const atDoor = player.x < meet.line + 0.4 && Math.abs(player.z - gate.z) < 1.6
		// Come back to the shut door and he doesn't let you wait again.
		stamped = atDoor ? stamped + dt : visits ? STAMP - 1 : Math.min(stamped, STAMP - 0.4)
		if (stamped > STAMP && act !== 'left') return visit(player)
		if (act === 'left') {
			const passed = (when) => t >= when && t - dt < when
			if (passed(LEFT.gape)) sound(STRAIN, 0.4, 1.3)
			if (passed(LEFT.land)) {
				sound(HOP, 0.6, 1.4, CALL)
				sound(GRIND, 0.4, 1.8)
			}
			if (passed(LEFT.slip)) sound(SLAM, 0.6, 0.8, CALL)
			if (t > LEFT.end) play('rest')
			return
		}
		if (!met && away < 9) {
			met = true
			if (act === 'rest') t = Math.max(t, TRY.rest)
		}
		if (act === 'rest') {
			if (away > NEAR) {
				t = 0
				// One knock of the door for each landing.
				const beat = age % HAIL
				const landed = [0.5, 1, 1.5].some((at) => beat >= at && beat - dt < at)
				if (away < FAR && landed) sound(SLAM, 0.6, 1.1, CALL)
			} else if (t > TRY.rest + (asking ? 3.5 : 0)) {
				play('heave')
				asking = true
				stood = false
				sound(STRAIN, 0.4, 1.3)
			}
		} else if (act === 'heave' && t > TRY.heave) {
			play('strain')
			sound(HOP, 0.5, 1.5)
			sound(GRIND, 0.35, 1.8)
		} else if (act === 'strain' && t > TRY.strain) {
			play('crushed')
			fails++
			sound(SLAM, 0.6, 0.7)
		} else if (act === 'crushed') {
			if (!stood && t > 0.5) {
				stood = true
				sound(SIGH, 0.3, 1.4)
			}
			if (t > TRY.crushed) play('rest')
		}
	}

	// His road out, by the wall that you are not at.
	function wayOut({ i }, player) {
		const { down, walls, turn, door, side } = spots.exit
		const from = spots.little[i]
		const middle = (walls[0] + walls[1]) / 2
		const s = i === 1 ? (player.z > middle ? 0 : 1) : i / 2
		const z = gate.z + (s ? side : -side)
		return [
			from,
			{ x: down, z: from.z },
			{ x: turn, z: walls[s] },
			...door.map((x) => ({ x, z })),
			...spots.lane,
			spots.queue[i],
		]
	}
	const HALT = 4 // the point of that road, before the door, where the biggest waits for you
	function hopOut(one, dt, player) {
		const { way, i } = one
		const legs = way.slice(1).map((p, n) => Math.hypot(p.x - way[n].x, p.z - way[n].z))
		const spot = (gone) => {
			let n = 0
			while (n < legs.length && gone > legs[n]) gone -= legs[n++]
			if (n === legs.length) return null
			const k = gone / legs[n]
			const [a, b] = [way[n], way[n + 1]]
			return { a, b, k, n, x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
		}
		const far = (p) => Math.hypot(p.x - player.x, p.z - player.z)
		const halt = legs.slice(0, HALT).reduce((a, b) => a + b)
		const here = spot(one.gone) ?? way[way.length - 1]
		const calls = i === 1 && one.gone >= halt && one.gone < halt + 0.1
		// With you behind him he keeps well ahead. In his way, or in the door, he waits for you to go by.
		const hurry = one.gone > halt && far(here) < 4 ? 2.2 : 1
		const next = spot(one.gone + hurry * PACE * dt)
		const meets = next && far(next) < CLEAR && far(next) < far(here)
		const waits = meets || (calls && far(here) > COME && spots.within(player))
		if (!waits) one.gone += hurry * PACE * dt
		const now = waits ? here : next
		if (!now) {
			one.out = true
			one.age = 9
			return
		}
		const { a, b, k, n, x, z } = now
		const { floor } = spots.exit
		const fall = n ? 0 : (spots.little[i].y - floor) * (1 - k * k) + 0.25 * bump(k)
		const hop = waits
			? 0.22 * Math.abs(Math.sin(age * 7))
			: n
				? 0.24 * Math.abs(Math.sin((Math.PI * one.gone) / STRIDE))
				: 0
		one.root.position.set(x, (n ? spots.ramp(z) : floor) + fall + hop, z)
		const want = waits ? Math.atan2(player.x - x, player.z - z) : Math.atan2(b.x - a.x, b.z - a.z)
		one.root.rotation.y += wrap(want - one.root.rotation.y) * (1 - Math.exp(-dt * 12))
		wear(one, moods.hailing, 1 - Math.exp(-dt * 11), { y: waits ? 0.8 : 0 })
		const beat = Math.sin(age * 16)
		for (const { side, hinge } of one.arms) hinge.rotation.z += side * 0.4 * beat
	}
	// On the stairs: at you, then down the way on, and they hop at it.
	function queue(one, k0, dt, player) {
		const spot = spots.queue[one.i]
		const k = k0
		const beat = (age + 0.12 * one.i) % HAIL
		const above = player.y > spot.y - 0.3
		const shows = above && beat < 1.5
		const aim = shows ? (spot.y < at.y ? spots.below : spots.stairs) : player
		const want = Math.atan2(aim.x - spot.x, aim.z - spot.z)
		one.root.rotation.y += wrap(want - one.root.rotation.y) * k
		wear(one, shows ? moods.hailing : moods.beaming, k, {
			y: above ? 0.5 : -0.6,
		})
		if (shows) one.body.rotation.x += 0.3
		const hop = shows ? 0.2 * Math.abs(Math.sin((beat / 0.5) * Math.PI)) : 0
		one.root.position.set(spot.x, spot.y + hop, spot.z)
	}

	// He bumps his head, his lamp sways, and he looks from your ball to it for as long as he can see you.
	function tryLamp(one, k, player) {
		const spot = spots.little[one.i]
		const s = stir.age
		const sees = s > STIR.bonk && s < stir.out + 0.2
		const points = s > STIR.up
		const turn = clamp(wrap(Math.atan2(player.x - spot.x, player.z - spot.z) - outward), -0.8, 0.8)
		one.root.rotation.y += (outward + turn - one.root.rotation.y) * k
		const mine = knocks?.i === one.i ? knocks.age : -1
		const mood =
			mine >= 0
				? mine < KNOCKS.up
					? moods.beaming
					: moods.hailing
				: !sees
					? moods.crushed
					: points
						? moods.offering
						: moods.startled
		wear(one, { ...mood, lean: points && sees ? -0.15 : 0 }, k, {
			y: sees && points ? 1 : 0,
		})
		const bonk = s > 0 ? 0.13 * bump(s / (STIR.bonk * 1.5)) : 0
		const hops =
			mine >= 0
				? 0.2 * bump((mine - KNOCKS.up + 0.1) / 0.35)
				: sees && points
					? 0.08 * Math.abs(Math.sin((s - STIR.up) * 8))
					: 0
		one.root.position.y = spot.y + bonk + hops
	}

	function draw(dt, sim) {
		clock = sim.t
		const { player } = sim
		const k = 1 - Math.exp(-dt * (swallowed ? 26 : 11))
		const holding = player.held !== null
		const dx = player.x - at.x,
			dz = player.z - at.z
		const toYou = Math.atan2(dx, dz)
		const close = Math.hypot(dx, dz) < 9
		const far = Math.hypot(dx, dz) > NEAR && Math.hypot(dx, dz) < FAR
		// He minds the door over his shoulder, so you never lose his face.
		const askance = toYou + clamp(wrap(toGate - toYou), -0.95, 0.95)
		let mood = asking || close ? moods.fretting : moods.proud
		let want = close ? toYou : outward
		let hop = 0
		let shiver = 0
		let wave = 0
		let y = 0
		dip = 0
		if (swallowed) {
			mood =
				swallowed.age < SNAP + 0.06
					? moods.gulping
					: swallowed.age < GULP + 0.12
						? moods.startled
						: moods.beaming
			hop = 0.12 * bump(swallowed.age / GULP)
		} else if (helped && !solved) {
			// The door, you, the door: did you see that?
			mood = moods.beaming
			hop = 0.24 * Math.abs(Math.sin((cheer / 0.5) * Math.PI))
			if (cheer % 2 < 1) want = askance
		} else if (solved) {
			mood = moods.beaming
			hop = cheer < 1.5 ? 0.17 * Math.abs(Math.sin((cheer / 0.5) * Math.PI)) : 0
		} else if (act === 'meet') {
			want = toYou
			if (trip) {
				mood = t < MEET.leap ? moods.startled : moods.hailing
				if (!trip.leap) {
					const next = trip.points.find((p) => p.x > at.x + 0.05) ?? home
					want = Math.atan2(next.x - at.x, next.z - at.z)
				}
			} else {
				// Your ball, then his own open mouth, up where you are looking.
				const offer = t > MEET.shows
				mood = offer ? moods.gaping : moods.asking
				hop = offer
					? 0.16 * Math.abs(Math.sin((t - MEET.shows) * 5))
					: 0.25 * bump((t - MEET.leap) / 0.4)
				y = offer ? 1 : 0.25
			}
		} else if (begged < LOOK.hops * LOOK.each + 0.2) {
			mood = moods.hailing
			want = toYou
			const leap = Math.abs(Math.sin((begged / LOOK.each) * Math.PI))
			hop = begged < LOOK.hops * LOOK.each ? 0.55 * leap : 0
			if (begged > LOOK.each * 0.7) dip = 2 * DIP * (1 - leap) ** 2
			wave = Math.sin(age * 16)
		} else if (act === 'left') {
			want = askance
			mood = t < LEFT.gape || t > LEFT.slip ? moods.startled : moods.strain
			hop = 0.95 * bump((t - LEFT.gape) / (LEFT.land - LEFT.gape))
			if (t > LEFT.land && t < LEFT.slip + 0.12) {
				shiver = 0.016
				dip = LEFT.dip * ease((t - LEFT.land) / 0.1) * (1 + 0.1 * Math.sin(t * 47))
				dip *= clamp((LEFT.slip + 0.12 - t) / 0.12)
			}
		} else if (act === 'heave') {
			want = askance
			mood = t < 0.3 ? moods.strain : moods.startled
			hop = 0.34 * bump((t - 0.3) / (TRY.heave - 0.3))
		} else if (act === 'strain') {
			want = askance
			mood = moods.strain
			shiver = 0.012
			dip = DIP * ease(t / 0.18) * (1 + 0.14 * Math.sin(t * 47))
			if (t > TRY.strain - 0.1) dip *= clamp((TRY.strain - t) / 0.1)
		} else if (act === 'crushed') {
			mood = moods.crushed
			want = t < 1 ? askance : toYou
			y = t < 1.9 ? -0.8 : 0.5 // his feet first, then you
		} else if (asking && close && holding) {
			// Your ball, then his own mouth, and up on his toes for it.
			const offer = t % 2.4 > 0.8
			mood = offer ? moods.offering : moods.asking
			hop = offer ? 0.07 * Math.abs(Math.sin(t * 7)) : 0
			y = offer ? 1 : 0.25
		} else if (act === 'rest' && far) {
			const beat = age % HAIL
			if (beat < 1.5) {
				mood = moods.hailing
				const leap = Math.abs(Math.sin((beat / 0.5) * Math.PI))
				hop = 1.35 * leap
				if (beat > 0.4) dip = 1.6 * DIP * (1 - leap) ** 2
				wave = Math.sin(age * 16)
			}
			want = toYou
		}
		// A blow rocks him, and the slab under him: the door jumps with it.
		let rock = 0
		if (blow < 1.6 && !swallowed) mood = blow < 0.4 ? moods.startled : moods.cross
		if (blow < 0.8) {
			const left = 1 - blow / 0.8
			rock = 0.3 * left * left * Math.sin(blow * 21)
			if (!solved) dip = Math.max(dip, 0.42 * bump(blow / 0.6))
		}
		// The whole family is up: he waves you out of the room, then turns to show you the stairs.
		const { stairs } = spots
		const inside = spots.within(player)
		const calling = family > 1.2 && !swallowed && inside
		const showing = family > 1.2 && !swallowed && !inside && close && player.y > at.y - 0.3
		if (calling) {
			const beat = (family - 1.2) % HAIL
			if (beat < 1.5) {
				mood = moods.hailing
				hop = 0.6 * Math.abs(Math.sin((beat / 0.5) * Math.PI))
				wave = Math.sin(age * 16)
			}
		}
		if (showing) want = Math.atan2(stairs.x - at.x, stairs.z - at.z) + 0.6
		const beat = age % 4.3
		wear(pot, mood, k, { y, blink: bump((beat - 4) / 0.22) })
		for (const { side, hinge } of pot.arms) hinge.rotation.z += side * 0.55 * wave
		yaw += wrap(want - yaw) * (1 - Math.exp(-dt * 7))
		pot.root.rotation.set(0, yaw, rock)
		pot.root.position.set(
			at.x + shiver * Math.sin(age * 71),
			at.y + (!isHome() ? 0 : solved || helped ? 0.02 : 0.07) + hop + lift,
			at.z + sidestep,
		)
		// Once the door is his he holds it: the arm on that side stays out towards it.
		if (showing) {
			for (const arm of pot.arms) arm.hinge.rotation.z = arm.side * (arm.side > 0 ? 1.05 : -0.25)
		} else if (solved && !swallowed && !calling && cheer > 1.5) {
			const side = Math.sin(toGate - yaw) > 0 ? 1 : -1
			for (const arm of pot.arms)
				arm.hinge.rotation.z = arm.side * (arm.side === side ? 1.05 : -0.25)
		}

		const state = sim.deviceState()
		for (const one of little) {
			const up = !!state.targets[spots.bells + one.i]
			if (up !== one.up) {
				one.up = up
				one.age = 0
				if (up) {
					cheer = 0
					sound(CHEER, 0.3, 1.7 + 0.15 * one.i)
				}
			}
			one.age += dt
			if (one.out) {
				queue(one, k, dt, player)
				continue
			}
			if (!one.way && up && family > AWAY[one.i]) {
				one.way = wayOut(one, player)
				sound(HOP, 0.35, 1.6 + 0.15 * one.i, CALL)
			}
			if (one.way) {
				hopOut(one, dt, player)
				continue
			}
			if (stir?.i === one.i && !up) {
				tryLamp(one, k, player)
				continue
			}
			const asleep = {
				...moods.crushed,
				open: 0.05,
				mouth: 0.2,
				brow: 0,
				bend: 0,
			}
			const since = one.age - 0.3
			// Then past you, all together, at the door.
			const toFather = family > 0.8
			const spot = spots.little[one.i]
			const aim = toFather ? at : player
			const turn = up
				? clamp(wrap(Math.atan2(aim.x - spot.x, aim.z - spot.z) - outward), -0.8, 0.8)
				: 0
			one.root.rotation.y += (outward + turn - one.root.rotation.y) * k
			const awake = since < 0.5 ? moods.startled : toFather ? moods.hailing : moods.beaming
			wear(one, up ? awake : asleep, k, { y: up && toFather ? 0.8 : 0 })
			const jump = up && since > 0.5 ? 0.07 * Math.abs(Math.sin((since + one.i * 0.13) * 6)) : 0
			one.root.position.y = spot.y + jump * (since < 3 ? 1 : 0.25)
		}
	}

	signal.addEventListener(
		'abort',
		() => {
			for (const { root } of [pot, lamp, pennants, spark, ...little]) root.removeFromParent()
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)

	const update = (dt, sim, camera = null, met = false) => {
		if (!dt) return
		listen(camera)
		const small = Math.min(dt, 1 / 20)
		step(small, sim)
		draw(small, sim)
		spark(small, camera, sim.player, met)
	}
	return Object.assign(update, {
		solid,
		ball,
		tell,
		weights,
		reset,
		solved: () => solved,
		woken: () => woken,
		// Whoever has been up stays up in a new sim, his bell lit and his shutter down.
		wake(state, bed) {
			little.forEach((one, i) => {
				if (woken || one.up) state.targets[spots.bells + i] = state.doors[bed + i] = 1
			})
		},
		// The door gives a little under him. Only the drawing: its stone stays shut.
		shake(devices, door) {
			if (!devices) return
			if (dip > devices.doors[door]) devices.doors[door] = dip
			// His shutter stays down while the real one follows.
			little.forEach((one, i) => {
				if (one.up && one.age < 0.5) devices.doors[door + 1 + i] = 1
			})
			// The same for a sleeper's try: his lamp is not lit, and his shutter stops a ball as before.
			if (!stir || little[stir.i].up || stir.age < 0) return
			const s = stir.age
			const [bed, bell] = [door + 1 + stir.i, spots.bells + stir.i]
			const opens = 0.9 * ease((s - STIR.bonk) / 0.15) * (1 - ease((s - stir.out) / 0.2))
			const rattle = s < STIR.bonk ? 0.08 * Math.abs(Math.sin(s * 16)) : 0
			devices.doors[bed] = Math.max(devices.doors[bed], opens, rattle)
			// Never gold: a glow that goes out again looks like a lamp you had lit and lost.
			if (s > STIR.bonk) devices.calledAt[bell] = clock - (s - STIR.bonk)
		},
		state: () => ({
			solved,
			act,
			y: pot.root.position.y,
			fails,
			asking,
			helped,
			swallowed: !!swallowed,
		}),
	})
}
