import * as THREE from 'three'
import { onBus } from '../../../core/audio.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import {
	beds,
	buildBurrow,
	buildCrown,
	buildDoor,
	buildEyes,
	burrows,
	chimney,
	DOOR,
} from '../courts/stick-burrows.js'
import { playSound } from '../sound-uses.js'
import T from '../tune.js'
import { bump, clamp, ease, easeOver, wrap } from './motion.js'
import { BELLY, owlFigure, STICK, stickFigure } from './stick-owl-figure.js'
import { still, throwOf, yourBall } from './your-throw.js'

// The stick owl, a rare visitor. He has found a splendid stick and wants to take it home, and it is far
// wider than his door. He measures it up, charges, strikes both doorposts and lands on his bottom. Then he
// puts it down, trots in and out to show you that he fits, picks it up and tries again. He will never work
// it out. Throw your ball at him or the stick and it breaks: the short piece goes in at the door, and
// the long one lands beside it, takes root and flowers, and stands there for good.
//
// He comes unannounced, after some minutes of play (`FIRST`, then `LATER` or `SOON`), to whichever of his
// three houses you are near, and only while you can't see it. Leave him and he is gone once you
// are out of sight. He has no collider, waits if you stand in his way, and never holds your ball.
//
// When he isn't about, all three doors are shut, and he is behind whichever you walk up to, with a stick as
// much too long for the house as it is for the door. He lifts the flap and looks up, and the end of it
// lurches out of the chimney; then he looks at your ball, at you, and lets the flap drop. From the side he
// looks out of the chimney beside it. The stick stays up and stirs while you are near. Come back and he is
// crosser, and after that he lets you be for a while. While he is out with his
// stick the flap only swings on the dark. Walk into a door and it rattles, and at the house where you last
// helped him to bed two cross eyes glare out.
//
// Throw the ball at his house, whichever it is, and the stick flies out of the chimney and he comes out at
// the door after it, and carries on as on any other visit. If you are standing on his doorstep he stops in
// the doorway and looks up at you until you make room. A ball that only trickles against the wall gets a
// cross look. Once you have helped him he is asleep, with no stick, and can't be called for a while.
//
// Hook: `const owl = stickOwl(scene, signal, saved, { now, clear, keep })`; `owl.ball(sim, dt)` after each step
// of the sim; `owl(dt, sim, taken)` each frame, `dt` 0 while paused; `owl.wait(dt)` during a Challenge; `owl.tell(fact)` for what your ball strikes; `owl.memory()` for the save;
// `owl.awaits(ball)` for others who catch.

const FIRST = [5, 11] // minutes played in a game, walks and Challenges alike, before he is first about
const LATER = [14, 28] // and between visits, once you have helped him
const SOON = [8, 16] // or if you left him to it
const NEAR = 45 // metres from a house at which he may turn up there
const APART = 13 // but no nearer to you than this
const ASIDE = 24 // if you haven't come this near, nor had him in sight,
const PATIENCE = 15 // for this many seconds, he tries whichever house is nearer you now
const KEEP = 20 // seconds of play between notes of his wait in the save, in case the tab is killed
const MET = 14 // metres within which seeing him counts
const LANE = 2.75 // from the threshold to where he starts his run
const SHORT = 1.65 // or from here, if you stand in the way
const ROOM = 1.5 // metres he leaves between you and his run
const POSTS = 0.36 // from the threshold to his middle when the stick strikes
const SAT = 1.35 // where he comes to rest
const INSIDE = -0.55
const FLIGHT = 0.95 // seconds the long piece is in the air
const GROWS = 4.5
const PEEP = [0.45, 2.3] // seconds after a knock that the eyes come to the flap, and go
const CALL = 6 // metres from a house within which he looks out at you
const REST = 40 // seconds he lets you be after the second look, or takes to forget the first
// When the eyes come, look up at the stick, look at your ball, look back at you, and go.
const BUSY = { come: 0.05, up: 0.55, ball: 1.6, back: 2.3, go: 3.1 }
const SLEEPY = { come: 0.15, ball: 1.35, back: 2.25, go: 2.9 }
const CROSS = { come: 0.05, up: 0.4, ball: 1.05, back: 1.65, go: 2.2 }
const THROWN = 6 // m/s into the wall, from which your ball is a knock and brings him out
const FUMES = 0.75 // seconds from then until the stick flies
const POKES = 1.24 // how high the middle of the stick stands with its end out of the chimney
const SHOWS = 12 // metres from the house within which it does
const STEP = 0.12 // from the threshold to where he stops if you are on his doorstep
const SLEEPS = 300 // seconds after you helped him that he won't be called
const ANSWER = 2.8 // and until the door is still again

// What he does, in order, and for how long. Everything he does at a moment follows from the act and `u`.
const round = [
	['measure', 1.15],
	['charge', 0.6],
	['tumble', 0.5],
	['dizzy', 1.25],
	['ask', 1.9],
	['drop', 0.55],
	['enter', 0.75],
	['within', 0.45],
	['exit', 0.65],
	['show', 1.1],
	['pick', 0.55],
	['back', 0.95],
]
const coming = [
	['toss', 1.15],
	['peer', 0.7],
	['exit', 0.65],
] // then `round`, from where he picks up his stick
const PICKS = round.findIndex(([what]) => what === 'pick')
const SHOW = round.findIndex(([what]) => what === 'show')
const ending = [
	['gasp', 1.25],
	['regard', 1.2],
	['idea', 0.75],
	['home', 0.9],
	['stow', 0.8],
	['thank', 2.6],
	['bed', 0.7],
]
const { PI, abs, hypot, sin, cos, atan2, exp, floor, min, max, random } = Math
const between = ([a, b]) => 60 * (a + (b - a) * random())
const whole = (n) => (Number.isInteger(n) ? clamp(n, 0, beds.length) : 0)

export function stickOwl(scene, signal, saved, { now = false, clear, keep }) {
	const owned = []
	const materials = {}
	const part = (geometry, role, parent, x = 0, y = 0, z = 0, flat = false) => {
		const skin = (materials[role + flat] ??= makeStyleMaterial(role, { flat }))
		const mesh = new THREE.Mesh(geometry, skin)
		owned.push(geometry)
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	const houses = burrows.map((spot, i) => {
		const root = new THREE.Group()
		root.name = `stick-burrow-${spot.name}`
		root.position.set(spot.x, spot.y, spot.z)
		root.rotation.y = spot.face
		scene.add(root)
		buildBurrow(part, root)
		return {
			...spot,
			root,
			count: whole(saved?.sticks?.[i]),
			rooted: [],
			door: buildDoor(part, root),
			shut: 1,
			knock: Infinity, // seconds since it was last knocked at
			leant: false,
			jolt: Infinity, // since you walked into it while he was looking out
			peek: Infinity, // since he began to look out
			how: null, // BUSY, SLEEPY, CROSS, or null for nobody in
			top: false, // out of the chimney
			since: Infinity, // since your ball called him out
			thrown: null, // the last throw that struck it
			mood: null, // how he looks out after a knock: 'cross', 'glare', 'sleepy', or null for not at all
			calls: 0,
			rest: 0,
			called: false,
			turned: Infinity, // how near you came, once you have called, and how far you went after
		}
	})
	const eyes = buildEyes(part)
	const crown = buildCrown(part)
	// Where he is asleep when he isn't about. Older saves only know where his sticks are.
	let abed = houses[saved?.home]?.count ? houses[saved.home] : houses.find((h) => h.count)
	// A stick in its bed, from the piece that landed there or out of the save.
	function plant(house, i, grown) {
		const stick = stickFigure(part)
		stick.short.visible = false
		stick.root.position.set(beds[i].x, -0.08, beds[i].z)
		stick.root.rotation.z = PI / 2 + beds[i].lean
		stick.long.position.x = 0
		stick.grow(grown)
		house.root.add(stick.root)
		house.rooted[i] = stick
		return stick
	}
	for (const house of houses) for (let i = 0; i < house.count; i++) plant(house, i, 1)

	const figure = owlFigure(part)
	const stick = stickFigure(part)
	stick.grow(0)
	const pose = {
		sit: 0,
		bow: 0,
		tip: 0,
		lean: 0,
		sway: 0,
		run: 0,
		stride: 0,
		open: 1,
		pupil: 1,
		heavy: 0,
		cross: 0,
		x: 0,
		y: 0,
		spread: 0,
		beat: 0,
		puff: 0,
	}

	let house = null // where he is, or null
	let due = Number.isFinite(saved?.due) ? clamp(saved.due, 0, 60 * LATER[1]) : between(FIRST)
	if (now) due = 0
	let force = now
	let acts, act, u, t, clock, seen, met, helped, blocked, touched
	let yaw, along, side, hop
	let flying = null // the long piece in the air
	let growing = null // and once it has landed
	let unseenFor = 0
	let unkept = 0
	let player = null
	let balls = []
	let called = false // out because you knocked
	let sleeps = 0
	let nag = 0
	let poking = null // the house whose chimney the stick stands in
	let raised = 0
	let aside = 0
	let lane = LANE
	let stirring = 0

	const eye = new THREE.Vector3()
	const probe = new THREE.Vector3()
	const heldAt = new THREE.Vector3()
	const heldTurn = new THREE.Quaternion()
	const floorTurn = new THREE.Quaternion()
	const upright = new THREE.Quaternion()
	const euler = new THREE.Euler()
	const inverse = new THREE.Matrix4()
	const matrix = new THREE.Matrix4()
	const size = new THREE.Vector3()
	const you = { along: 0, side: 0, far: 0, dx: 0, dz: 0, yaw: 0 }

	// A place before the door in the World: `a` metres out from the threshold, `s` to the side.
	const place = (h, a, s, up, to) => {
		const z = DOOR + a
		return to.set(
			h.x + s * cos(h.face) + z * sin(h.face),
			h.y + up,
			h.z - s * sin(h.face) + z * cos(h.face),
		)
	}

	const say = (what, how) => house && sayAt(house, what, how)
	function sayAt(h, what, how = {}) {
		if (!player) return
		const { carry = 6, ...rest } = how
		const dx = h.x - player.x
		const dz = h.z - player.z
		const d = max(hypot(dx, dz, h.y - player.y), 1)
		const right = dx * cos(player.yaw) - dz * sin(player.yaw)
		const spatial = { gain: 1 / (1 + (d / carry) ** 2), pan: clamp((0.9 * right) / d, -0.85, 0.85) }
		onBus('world', () => playSound(`stickOwl.${what}`, { rateJitter: 0.05, ...rest, spatial }))
	}

	// Whether any of a house and the ground before it is in your sight. The cone is wider than a screen.
	function inSight(h, p, wide = 0.2) {
		for (const [a, up] of [
			[0, 1.4],
			[SAT, 0.6],
			[LANE, 0.8],
		]) {
			place(h, a, 0, up, probe)
			const dx = probe.x - p.x
			const dz = probe.z - p.z
			if (-dx * sin(p.yaw) - dz * cos(p.yaw) > wide * hypot(dx, dz) && clear(eye, probe))
				return true
		}
		return false
	}

	const start = (list, i = 0) => {
		acts = list
		act = i
		u = 0
	}
	function arrive(h, knocked = false) {
		house = h
		called = knocked
		for (const each of houses) each.since = Infinity
		poking = h
		raised = 0
		duck(h)
		h.shut = knocked ? 1 : 0
		h.knock = Infinity
		h.door.draw(h.shut, 0, 0)
		h.root.add(figure.root)
		start(knocked ? coming : round, 0)
		seen = clock = unseenFor = side = hop = t = 0
		met = helped = blocked = false
		flying = null
		// The ball that fetched him doesn't break it too.
		const b = knocked && yourBall(balls)
		touched = b ? throwOf(b) : null
		lane = LANE
		along = knocked ? INSIDE : LANE
		yaw = knocked ? 0 : PI
		wholeStick(h)
		figure.root.visible = true
	}
	function wholeStick(h) {
		h.root.add(stick.root)
		stick.long.position.set(-STICK.snap, 0, 0)
		stick.long.rotation.set(0, 0, 0)
		stick.short.position.set(-STICK.snap, 0, 0)
		stick.short.visible = stick.long.visible = true
		stick.bend(0)
	}
	const memory = () => ({
		due,
		sticks: houses.map((h) => h.count),
		home: houses.indexOf(abed),
	})
	function leave() {
		if (!house) return
		if (met && !helped) due = between(SOON)
		if (helped) sleeps = SLEEPS
		if (acts === ending) say('shut')
		else house.shut = 1
		figure.root.removeFromParent()
		stick.root.removeFromParent()
		house.door.draw(house.shut, 0, 0)
		house = null
		if (met) keep(memory(), false)
	}

	const name = () => acts[act][0]
	const part01 = () => clamp(u / acts[act][1])
	const carrying = () => acts === round && !['enter', 'within', 'exit', 'show'].includes(name())

	// Broken. The long piece goes up end over end and comes down in the next free bed, or the chimney.
	function snap() {
		helped = true
		met = true
		const free = house.count
		abed = house
		stick.long.updateWorldMatrix(true, false)
		house.root.updateWorldMatrix(true, false)
		inverse.copy(house.root.matrixWorld).invert()
		matrix.multiplyMatrices(inverse, stick.long.matrixWorld)
		flying = {
			age: 0,
			bed: free,
			from: new THREE.Vector3(),
			turn: new THREE.Quaternion(),
			home: house,
		}
		matrix.decompose(flying.from, flying.turn, size)
		// It is his for good from the moment it breaks, whatever you do next.
		house.count = min(house.count + 1, beds.length)
		due = between(LATER)
		keep(memory(), true)
		start(ending)
		say('snap', { carry: 12 })
		say('ask', { rate: 1.9, delay: 0.12 })
	}

	const segment = (ball, x, y, z, reach, dt) => {
		const v = hypot(ball.vx, ball.vy, ball.vz)
		const px = ball.x - x
		const py = ball.y - y
		const pz = ball.z - z
		const back = v ? clamp((px * ball.vx + py * ball.vy + pz * ball.vz) / v ** 2, 0, dt) : 0
		return (
			hypot(px - ball.vx * back, py - ball.vy * back, pz - ball.vz * back) < reach + T.ballRadius
		)
	}
	function ball(sim, dt) {
		if (!house || acts === ending || name() === 'toss') return
		const b = yourBall(sim.balls)
		if (!b || still(touched, b) || hypot(b.vx, b.vy, b.vz) < 1.5) return
		if (hypot(b.x - house.x, b.z - house.z) > 5) return
		let struck = false
		stick.root.updateWorldMatrix(true, false)
		for (let s = -0.8; s <= 0.8 && !struck; s += 0.32) {
			probe.set(s, 0, 0).applyMatrix4(stick.root.matrixWorld)
			struck = segment(b, probe.x, probe.y, probe.z, 0.24, dt)
		}
		if (!struck && along > 0) {
			place(house, along, side, BELLY + hop, probe)
			struck = segment(b, probe.x, probe.y, probe.z, 0.36, dt)
			// Without his stick he is only bumped, and shows you which of the two is the trouble.
			if (struck && !carrying()) {
				touched = throwOf(b)
				soften(b, sim)
				say('ask', { rate: 1.6 })
				if (acts === round) start(round, SHOW)
				return
			}
		}
		if (!struck) return
		touched = throwOf(b)
		soften(b, sim)
		snap()
	}
	function soften(b, sim) {
		Object.assign(b, {
			vx: -0.18 * b.vx,
			vz: -0.18 * b.vz,
			vy: 3,
			gravity: T.ballGravity,
			bounced: true,
			turnedAt: sim.t,
		})
	}

	// You, at a shut door.
	function lean(h) {
		if (h.knock > PEEP[1]) {
			h.knock = 0
			h.mood = h === abed ? 'glare' : null
		}
		h.jolt = 0
		sayAt(h, 'knock', { rate: 0.85 })
	}
	// Your ball, anywhere on a house. A throw counts once, however often it bounces there.
	function hit(h, speed) {
		if (h === house || h.since < Infinity) return
		const b = yourBall(balls)
		if (still(h.thrown, b)) return
		h.thrown = b ? throwOf(b) : null
		// He hurries home from another house if you can't see him go.
		if (house && acts === round && !inSight(house, player)) {
			met = called = false
			leave()
		}
		const { out, off } = before(h, player)
		h.top = abs(off) > 1.6 * (out - DOOR)
		h.mood = house ? null : sleeps > 0 ? 'sleepy' : 'cross'
		const comes = h.mood === 'cross' && speed > THROWN
		if (comes) {
			h.since = 0
			pokeAt(h)
		}
		const looking = h.peek < Infinity || (h.knock > PEEP[0] && h.knock < PEEP[1])
		if (h.peek < Infinity) duck(h)
		h.knock = looking && h.mood ? PEEP[0] : 0
		if (h.knock) lookOut(h)
		h.jolt = 0
		sayAt(h, 'knock', comes ? { rate: 0.8, carry: 14 } : {})
	}
	function lookOut(h) {
		crown.draw(0, 0)
		if (h.top) h.root.add(crown.root)
		;(h.top ? crown : h.door).seat(eyes.root)
		eyes.root.scale.y = 1
		sayAt(h, 'peep', h.mood === 'sleepy' ? { carry: 4 } : { carry: h.since < Infinity ? 12 : 6 })
	}
	// After a knock: how far the flap is up, with him behind it or up the chimney.
	function answer(h, was, k, p) {
		const [from] = PEEP
		const comes = h.since < Infinity
		const to = comes ? Infinity : PEEP[1]
		if (was < from && k >= from) lookOut(h)
		const up = easeOver(k, from - 0.01, 0.16) * (1 - easeOver(k, to, 0.12))
		const { out, off } = before(h, p)
		if (h.mood === 'glare') eyes.glare()
		else {
			const x = h.top ? 0 : clamp(off / max(out - DOOR, 0.4), -1, 1)
			const lid = h.mood === 'sleepy' ? 0.55 + 0.4 * easeOver(k, 1.1, 0.9) : comes ? 0 : 0.35
			const shake = comes ? 0.25 * sin(k * 45) : 0
			eyes.look(x + shake, h.top ? -0.3 : 0.35, { cross: h.mood !== 'sleepy', lid })
		}
		eyes.root.visible = up > 0
		// One slow blink.
		eyes.root.scale.y = h.mood === 'glare' && k > 1.45 && k < 1.6 ? 0.1 : 1
		if (!h.top) return up
		crown.draw(up, atan2(off - chimney.x, out - chimney.z))
		return 0
	}
	function pokeAt(h) {
		if (poking !== h) raised = 0
		poking = h
	}
	// The end of his stick at the chimney, from when he first looks up at it until you go or he comes.
	function poke(dt, p, taken) {
		if (house || !poking) return
		const h = poking
		const comes = h.since < Infinity
		const near = hypot(h.x - p.x, h.z - p.z, h.y - p.y) < SHOWS
		const due = raised > 0 || !(h.peek < (h.how?.up ?? 0))
		const up = !taken && !(sleeps > 0) && (comes || (near && due))
		if (up && !raised) {
			wholeStick(h)
			sayAt(h, 'bonk', { carry: 3 })
		}
		raised = clamp(raised + (up ? dt / 0.28 : -dt / 0.5))
		if (!raised) {
			stick.root.removeFromParent()
			return
		}
		// Now and then he heaves at it again.
		stirring += dt
		const k = stirring % 3.4
		const heave = comes ? 1 : bump(k / 0.4)
		const stir = comes ? 1 : exp(-k * 2.2)
		const { out, off } = before(h, p)
		const way = atan2(off - chimney.x, out - chimney.z)
		// It leans aside to make room for his head.
		aside += ((h.top && !comes ? 1 : 0) - aside) * (1 - exp(-10 * dt))
		stick.root.position.set(
			chimney.x + 0.17 * aside * cos(way),
			0.35 + (POKES - 0.35) * ease(raised) + 0.12 * heave,
			chimney.z - 0.17 * aside * sin(way),
		)
		stick.root.rotation.set(
			0,
			way * aside,
			PI / 2 - 0.12 * aside + 0.09 * stir * sin(stirring * 29),
		)
	}
	// Your throw has struck his house, and out he comes.
	function answerThrow(h, dt, taken) {
		if (h.since === Infinity) return
		h.since += dt
		if (taken || (house && h !== house)) {
			h.since = Infinity
			if (!house) duck(h)
		} else if (h.since >= FUMES) arrive(h, true)
	}
	function duck(h) {
		h.peek = Infinity
		eyes.root.visible = false
		crown.draw(0, 0)
	}
	// You walk up to a shut door, or back to it.
	function call(h, p, dt, taken) {
		if ((h.rest = max(0, h.rest - dt)) === 0) h.calls = 0
		const dx = h.x - p.x
		const dz = h.z - p.z
		const d = hypot(dx, dz)
		if (h.called) {
			h.turned = min(h.turned, d)
			if (d < h.turned + 2) return
			h.called = false
			h.turned = d
		}
		h.turned = max(h.turned, d)
		if (d > CALL || d > h.turned - 0.6 || abs(p.y - h.y) > 1) return
		if (taken || force || h === house || h.shut < 1 || h.knock < ANSWER + 1 || h.peek < Infinity)
			return
		if (-dx * sin(p.yaw) - dz * cos(p.yaw) < 0.8 * d) return
		if (!clear(eye, probe.set(h.x, h.y + 1.5, h.z))) return
		h.called = true
		h.turned = d
		const { out, off } = before(h, p)
		h.top = abs(off) > 1.6 * (out - DOOR)
		if (house) {
			h.how = null
			if (!h.top) h.peek = 0
			return
		}
		if (h.calls > 1 || h.since < Infinity) return
		const asleep = sleeps > 0
		h.how = h.calls++ ? CROSS : asleep ? SLEEPY : BUSY
		h.rest = REST
		h.peek = 0
		if (!asleep) pokeAt(h)
	}
	// How far the flap is up as he looks out at you, or as it swings with nobody there.
	function peek(h, p, dt) {
		const was = h.peek
		const k = (h.peek += dt)
		const { how } = h
		if (!how) {
			if (was < 1.3 && k >= 1.3) sayAt(h, 'shut', { rate: 1.3, carry: 3 })
			if (k > 1.9) h.peek = Infinity
			return 0.42 * bump(k / 1.3) + 0.14 * bump((k - 1.3) / 0.6)
		}
		const cross = how === CROSS
		if (was < how.come && k >= how.come) {
			if (h.top) h.root.add(crown.root)
			;(h.top ? crown : h.door).seat(eyes.root)
			sayAt(h, 'peep', cross ? {} : { carry: 4 })
		}
		if (was < how.go && k >= how.go) {
			sayAt(h, 'shut', { rate: 1.2, carry: cross ? 6 : 3 })
			if (cross && !h.top) h.jolt = 0
		}
		const up = easeOver(k, how.come, cross ? 0.14 : 0.4) * (1 - easeOver(k, how.go, 0.13))
		if (k > how.go + 0.13) {
			duck(h)
			return 0
		}
		const { out, off } = before(h, p)
		const ball =
			p.held === null ? 0 : easeOver(k, how.ball, 0.15) * (1 - easeOver(k, how.back, 0.15))
		const x = h.top ? 0 : clamp(off / max(out - DOOR, 0.4), -1, 1)
		const y = h.top ? -0.3 : 0.45
		const blink = k > how.back + 0.2 && k < how.back + 0.32
		const stuck = h === poking && how.up && !(sleeps > 0)
		const lifts = stuck ? easeOver(k, how.up, 0.15) * (1 - easeOver(k, how.ball, 0.15)) : 0
		const nods =
			how !== SLEEPY
				? 0.2 * (1 - lifts)
				: 0.95 - 0.55 * easeOver(k, how.come + 0.2, 0.5) + 0.35 * easeOver(k, how.go - 0.3, 0.3)
		eyes.look(x + ball * (-0.9 - x) + lifts * (0.5 - x), y + ball * (-0.95 - y) + lifts * (1 - y), {
			cross,
			lid: blink ? 1 : nods,
		})
		eyes.root.scale.y = 1
		eyes.root.visible = up > 0
		if (!h.top) return up
		crown.draw(up, atan2(off - chimney.x, out - chimney.z))
		return 0
	}
	function tell(fact) {
		if (fact.kind !== 'wall' || !player) return
		for (const h of houses) {
			const { out, off } = before(h, fact)
			if (max(abs(out), abs(off)) < 0.85 && fact.y > h.y && fact.y < h.y + 1.5) hit(h, fact.speed)
		}
	}
	// How far out from the middle of a house, and how far off to the side.
	const before = (h, { x, z }) => ({
		out: (x - h.x) * sin(h.face) + (z - h.z) * cos(h.face),
		off: (x - h.x) * cos(h.face) - (z - h.z) * sin(h.face),
	})
	function drawDoors(dt, p, taken) {
		poke(dt, p, taken)
		for (const h of houses) {
			answerThrow(h, dt, taken)
			call(h, p, dt, taken)
			if (h !== house) {
				const { out, off } = before(h, p)
				const leans = out > 0 && out < 1.1 && abs(off) < 0.4 && abs(p.y - h.y) < 0.5
				if (leans && !h.leant) {
					// He doesn't stop looking for that.
					if (h.peek < Infinity) {
						h.jolt = 0
						sayAt(h, 'knock', { rate: 0.85 })
					} else lean(h)
				}
				if (leans || out > 1.5 || abs(off) > 1) h.leant = leans
			}
			const was = h.knock
			const open = h === house && name() !== 'toss'
			if (
				h.shut === (open ? 0 : 1) &&
				min(was, h.jolt, h.peek) > ANSWER + 1 &&
				h.since === Infinity
			)
				continue
			h.shut = clamp(h.shut + (open ? -dt / 0.14 : dt / 0.22))
			h.knock += dt
			const k = h.knock
			const j = (h.jolt += dt)
			const hard = h.since < Infinity ? 3 : 1
			const jump = j < ANSWER ? (0.16 + 0.08 * hard) * abs(sin(j * 19)) * exp((-j * 4) / hard) : 0
			// The flap claps slower than the door, on nothing but the dark.
			let lift = k < ANSWER ? 0.75 * abs(sin(k * 9.5)) * exp(-k * 2.6) : 0
			if (h.peek < Infinity) lift = max(lift, peek(h, p, dt))
			else if (h.mood && !house) lift = max(lift, answer(h, was, k, p))
			h.door.draw(h.shut, jump, lift)
		}
	}

	// The sounds and turns that fall between one act and the next.
	function next() {
		act++
		u = 0
		if (act >= acts.length) {
			if (acts === ending) return leave()
			if (acts === coming) {
				start(round, PICKS)
				return
			}
			act = 0
		}
		const what = name()
		if (what === 'back') lane = abs(you.side) < 1.2 ? clamp(you.along - ROOM, SHORT, LANE) : LANE
		if (what === 'exit' && acts === coming) round.from = along
		if (what === 'peer') {
			say('bonk', { rate: 1.3 })
			say('ask', { rate: 1.3, carry: 12 })
		}
		if (what === 'tumble') say('bonk', { carry: 14 })
		if (what === 'dizzy') say('sit')
		if (what === 'ask') say('ask')
		if (what === 'show') say('glad', { rate: 0.85 })
		if (what === 'idea') say('glad', { rate: 0.9 })
		if (what === 'thank') say('glad')
	}

	function step(dt, p) {
		const what = name()
		// Stand in his way and he waits, looking up at you.
		blocked =
			(what === 'measure' || what === 'peer') &&
			abs(you.side) < 0.9 &&
			you.along > -0.6 &&
			you.along < (what === 'peer' ? SAT + 0.9 : lane + 0.7)
		if (!blocked || u < 0.3) u += dt
		// You are on his doorstep, or have your back to him.
		nag = blocked && called && (what === 'peer' || !inSight(house, p, 0.7)) ? nag + dt : 0
		if (nag > 3) {
			nag = 0
			say('ask')
		}
		if (u >= acts[act][1]) next()
		if (!house) return
		seen = you.far < MET && inSight(house, p, 0.7) ? seen + dt : seen
		if (seen > 1.5) met = true
	}

	function draw(dt) {
		const what = name()
		const k = part01()
		const soft = 1 - exp(-12 * dt)
		const toYou = wrap(atan2(you.side - side, you.along - along))
		const close = you.far < 12
		const want = {
			sit: 0,
			bow: 0,
			lean: 0,
			sway: 0,
			run: 0,
			open: 1,
			pupil: 1,
			heavy: 0.12,
			cross: 0,
			x: 0,
			y: 0,
			spread: 0,
			puff: 0,
		}
		let facing = PI
		let pace = 0
		let tip = 0
		let bend = 0
		let laid = 0 // the stick: 0 in his beak, 1 on the floor
		let droop = 0
		const wasAlong = along
		hop = side = 0
		if (what === 'measure') {
			along = lane
			want.bow = 0.12 + 0.1 * ease(k)
			want.sway = 0.09 * sin(u * 17) * ease(k * 2)
			want.heavy = 0.55
			want.cross = 0.35
			if (blocked) {
				facing = close ? toYou : PI
				Object.assign(want, { bow: 0, sway: 0, heavy: 0, cross: 0, open: 1.15, y: 0.9 })
			}
		} else if (what === 'charge') {
			along = lane + (POSTS - lane) * k ** 1.6
			Object.assign(want, { lean: 0.9, run: 1, heavy: 0.6, cross: 0.45, spread: 0.35 })
			pace = 26
		} else if (what === 'tumble') {
			// The stick stops dead, and he goes on into it, then back over his own tail.
			const back = ease(clamp((k - 0.16) / 0.84))
			along = POSTS + (SAT - POSTS) * back
			hop = 0.34 * bump(back)
			tip = 0.55 * bump(back)
			bend = 0.5 * bump(k / 0.42)
			Object.assign(want, { open: 1.25, pupil: 0.55, heavy: 0, spread: 0.9, sit: k > 0.5 ? 1 : 0 })
		} else if (what === 'dizzy') {
			along = SAT
			Object.assign(want, {
				sit: 1,
				heavy: 0.35,
				x: cos(u * 11),
				y: sin(u * 11),
				sway: 0.16 * sin(u * 8) * (1 - k),
				pupil: 0.75,
			})
			bend = 0.09 * sin(u * 42) * (1 - k) ** 3
			droop = 0.25 * (1 - ease(k * 3 - 2))
		} else if (what === 'ask') {
			// He turns to you with it, end to end, and has no idea.
			along = SAT
			facing = close ? toYou : PI
			const first = k < 0.45
			Object.assign(want, {
				x: k > 0.82 ? 0 : first ? -1 : 1,
				y: k > 0.82 ? 0.8 : -0.1,
				sway: k > 0.82 ? 0 : first ? 0.2 : -0.2,
				cross: -0.4,
				heavy: 0.25,
				pupil: 1.15,
			})
			droop = 0.12
		} else if (what === 'drop' || what === 'pick') {
			along = SAT
			const down = what === 'drop' ? ease(k * 1.8) : 1 - ease(k * 1.8 - 0.8)
			want.bow = down
			laid = what === 'drop' ? ease(k * 1.8 - 0.8) : 1 - ease(k * 1.8)
			if (what === 'drop' && k > 0.6) want.bow = 0
			if (what === 'pick') want.bow = k < 0.6 ? 1 : 0
		} else if (what === 'enter' || what === 'exit') {
			const into = what === 'enter'
			const from = round.from ?? INSIDE
			along = into ? SAT + (INSIDE - SAT) * k : from + (SAT - from) * k
			facing = into ? PI : 0
			// Over the stick on the way.
			hop = 0.2 * bump((along - 0.55) / 0.8)
			Object.assign(want, { run: 1, spread: into ? 0 : 0.5, heavy: 0 })
			pace = 21
			laid = 1
		} else if (what === 'within') {
			along = INSIDE
			facing = 0
			laid = 1
		} else if (what === 'show') {
			along = SAT
			facing = close ? toYou : 0
			hop = 0.2 * abs(sin(k * PI * 3))
			Object.assign(want, { spread: 1, heavy: 0, open: 1.15, y: 0.5 })
			laid = 1
		} else if (what === 'back') {
			along = SAT + (lane - SAT) * ease(k)
			want.run = 0.7
			pace = -17
			want.heavy = 0.35
		} else if (what === 'toss') {
			along = INSIDE
			facing = 0
		} else if (what === 'peer') {
			along = INSIDE + (STEP - INSIDE) * easeOver(u, 0, 0.25)
			facing = close ? toYou : 0
			hop = 0.12 * abs(sin(min(u, 0.6) * PI * 3.4))
			Object.assign(want, { heavy: 0.3, cross: 0.4, open: 1.1, y: 0.8, spread: u < 0.6 ? 0.4 : 0 })
			laid = 1
		} else if (what === 'gasp') {
			hop = 0.4 * bump(k / 0.4)
			facing = close ? toYou : 0
			Object.assign(want, {
				open: 1.3,
				pupil: 0.5,
				heavy: 0,
				spread: k < 0.5 ? 1 : 0.3,
				y: k < 0.65 ? 0.9 : 0,
			})
		} else if (what === 'regard') {
			// The piece by the door, then the piece in his beak.
			const bed = beds[min(flying?.bed ?? growing?.bed ?? 0, beds.length - 1)]
			facing = k < 0.55 ? atan2(bed.x - side, bed.z - DOOR - along) : close ? toYou : 0
			Object.assign(want, {
				heavy: 0.4,
				cross: -0.4,
				y: k < 0.55 ? 0.3 : -0.9,
				sway: k < 0.55 ? 0.12 : 0,
			})
		} else if (what === 'idea') {
			hop = 0.24 * bump(k / 0.6)
			Object.assign(want, { open: 1.25, heavy: 0, spread: 0.7 })
		} else if (what === 'home') {
			// From wherever it broke.
			ending.from ??= along
			along = ending.from + (INSIDE - ending.from) * ease(k)
			Object.assign(want, { run: 1, lean: 0.4, heavy: 0 })
			pace = 22
		} else if (what === 'stow') along = INSIDE
		else if (what === 'thank') {
			// Out again without it, up and down on his own doorstep.
			along = INSIDE + (0.45 - INSIDE) * easeOver(u, 0, 0.4)
			facing = close ? toYou : 0
			hop = u > 0.4 ? 0.26 * abs(sin((u - 0.4) * 7.2)) * (1 - ease(k * 4 - 3)) : 0
			Object.assign(want, {
				spread: 1,
				heavy: k > 0.75 ? 0.75 : 0,
				cross: -0.25,
				open: 1.1,
				y: 0.7,
				run: u < 0.4 ? 1 : 0,
			})
			pace = 20
		} else if (what === 'bed') {
			along = 0.45 + (INSIDE - 0.45) * ease(k)
			want.run = 1
			pace = 18
		}
		if (what !== 'home') ending.from = null
		if (what !== 'exit') round.from = null
		if (facing === 0 && along < 0.1 && wasAlong < 0.1) yaw = 0 // he turns round where nobody sees
		yaw += wrap(facing - yaw) * (1 - exp(-(what === 'charge' ? 30 : 13) * dt))
		for (const key in want) pose[key] += (want[key] - pose[key]) * soft
		pose.tip = tip
		const before = floor(pose.stride / PI)
		pose.stride += pace * dt
		if (pace && floor(pose.stride / PI) !== before && along > -0.1) say('step', { carry: 4 })
		pose.beat = t * (what === 'thank' || what === 'show' ? 4 : 2.5)
		// He blinks, but never at the best moment.
		if (what !== 'gasp' && t % 3.4 < 0.12) pose.open = 0.08
		figure.root.position.set(side, hop, DOOR + along)
		figure.root.rotation.y = yaw
		figure.draw(pose)

		drawStick(laid, bend, droop)
	}

	function drawStick(laid, bend, droop) {
		const gone = name() === 'stow' || name() === 'thank' || name() === 'bed'
		stick.short.visible = !gone
		stick.long.visible = acts !== ending
		if (gone) return
		if (name() === 'toss') return tossStick(part01())
		figure.root.updateMatrix()
		figure.root.updateMatrixWorld(true)
		inverse.copy(house.root.matrixWorld).invert()
		matrix.multiplyMatrices(inverse, figure.beak.matrixWorld)
		matrix.decompose(heldAt, heldTurn, size)
		// It lies on the ground just before his feet, where he let it go.
		floorTurn.setFromEuler(euler.set(0, PI, 0))
		stick.root.position.copy(heldAt).lerp(probe.set(0, 0.04, DOOR + SAT - 0.42), laid)
		stick.root.quaternion.copy(heldTurn).slerp(floorTurn, laid)
		stick.bend(bend)
		stick.short.rotation.z = droop
		stick.long.rotation.z = -droop
		if (acts === ending) {
			// He shifts his grip to the middle of what is left.
			const k = act > 0 ? 1 : ease(u / 0.35)
			stick.short.position.x = -STICK.snap + k * (STICK.half + STICK.snap) * 0.26 + k * 0.24
			stick.short.rotation.set(0, 0, 0)
		}
	}

	// Up out of the chimney, end over end, and flat on the ground before his door.
	function tossStick(k) {
		const { root } = stick
		const q = clamp((k - 0.16) / 0.84)
		root.position.set(chimney.x, POKES + 0.12 + 1.1 * clamp(k / 0.16), chimney.z)
		root.position.lerp(probe.set(0, 0.04, DOOR + SAT - 0.42), q)
		root.position.y += 4 * 0.9 * q * (1 - q)
		floorTurn.setFromEuler(euler.set(0, PI, 0))
		root.quaternion.setFromEuler(euler.set(0, 0, PI / 2)).slerp(floorTurn, ease(q))
		root.rotateZ((1 - q) * 4 * PI)
	}

	function drawFlight(dt) {
		if (flying) {
			flying.age += dt
			const { from, turn, bed, home } = flying
			const k = clamp(flying.age / FLIGHT)
			const down = bed < beds.length ? beds[bed] : null
			const to = down
				? probe.set(down.x, -0.08, down.z)
				: probe.set(chimney.x, chimney.y, chimney.z)
			flying.piece ??= loosePiece(home)
			const piece = flying.piece.root
			piece.position.lerpVectors(from, to, k)
			piece.position.y += 4 * 1.5 * k * (1 - k)
			upright.setFromEuler(euler.set(0, 0, PI / 2 + (down?.lean ?? 0)))
			piece.quaternion.copy(turn).slerp(upright, ease(k))
			piece.rotateZ((1 - k) * 2 * PI * 2 * (k > 0 ? 1 : 0))
			if (k < 1) return
			say('root')
			if (down) {
				piece.quaternion.copy(upright)
				home.rooted[bed] = flying.piece
				growing = { stick: flying.piece, age: 0, bed, bloom: 0 }
			} else growing = { stick: flying.piece, age: 0, bed, sink: true }
			flying = null
		} else if (growing) {
			growing.age += dt
			const { stick: piece, age } = growing
			if (growing.sink) {
				piece.root.position.y = chimney.y - 1.4 * ease(age / 0.9)
				if (age < 0.9) return
				piece.root.removeFromParent()
				growing = null
				return
			}
			// It quivers where it struck, and then thinks better of it.
			piece.root.rotation.x = 0.12 * sin(age * 38) * exp(-age * 5)
			const k = clamp((age - 0.7) / GROWS)
			piece.grow(k)
			const blooms = [0.55, 0.67, 0.79].filter((at) => k > at).length
			if (blooms > growing.bloom) {
				growing.bloom = blooms
				say('flower', { rate: 1 + 0.25 * (blooms - 1), carry: 8 })
			}
			if (k === 1) growing = null
		}
	}
	function loosePiece(h) {
		const piece = stickFigure(part)
		piece.short.visible = false
		piece.long.position.x = 0
		piece.grow(0)
		h.root.add(piece.root)
		return piece
	}

	function findHouse(p) {
		const near = houses
			.map((h) => ({ h, d: hypot(h.x - p.x, h.z - p.z, 2 * (h.y - p.y)) }))
			.sort((a, b) => a.d - b.d)
		if (force) return near[0].h
		return near.find(({ h, d }) => d > APART && d < NEAR && !inSight(h, p))?.h
	}

	function measureYou(p) {
		you.dx = house.x - p.x
		you.dz = house.z - p.z
		you.yaw = p.yaw
		you.far = hypot(you.dx, you.dz, house.y - p.y)
		const { face } = house
		you.along = -(you.dx * sin(face) + you.dz * cos(face)) - DOOR
		you.side = -(you.dx * cos(face) - you.dz * sin(face))
	}

	// His wait goes on through a Challenge, though he never comes out in one.
	function wait(dt) {
		if (house || due === 0) return
		due = max(0, due - dt)
		if ((unkept += dt) < KEEP && due > 0) return
		unkept = 0
		keep(memory(), false)
	}

	const owl = (dt, sim, taken) => {
		if (!(dt > 0)) return
		dt = min(dt, 1 / 15)
		const p = (player = sim.player)
		balls = sim.balls
		sleeps = max(0, sleeps - dt)
		eye.set(p.x, p.y + T.eye, p.z)
		drawDoors(dt, p, taken)
		if (!house) {
			drawFlight(dt)
			wait(dt)
			if (
				due > 0 ||
				taken ||
				houses.some((h) => h.peek < Infinity || h.since < Infinity) ||
				(clock = (clock ?? 0) + dt) < 0.5
			)
				return
			clock = 0
			const h = findHouse(p)
			if (!h) return
			force = false
			arrive(h)
		}
		t += dt
		measureYou(p)
		step(dt, p)
		if (!house) return
		draw(dt)
		drawFlight(dt)
		// He slips away while you are not looking: once you have met him, or if you never came by.
		if (acts !== round || you.far < (met ? 18 : ASIDE) || inSight(house, p)) unseenFor = 0
		else if ((unseenFor += dt) > (met ? 3 : PATIENCE)) leave()
	}
	// Whether a ball in the air is on its way to one of his houses, so that nobody else snaps it up.
	owl.awaits = (b) => {
		const v = hypot(b.vx, b.vz)
		if (v < 1) return false
		return houses.some((h) => {
			const dx = h.x - b.x
			const dz = h.z - b.z
			const time = (dx * b.vx + dz * b.vz) / v ** 2
			if (time < 0 || time > 1.5 || abs(dx * b.vz - dz * b.vx) / v > 0.95) return false
			const y = b.y + b.vy * time - 0.5 * (b.gravity ?? 0) * time ** 2
			return y < h.y + 1.7 && b.y > h.y - 1
		})
	}
	owl.wait = wait
	owl.ball = ball
	owl.tell = tell
	owl.memory = memory
	// Whether you are watching him, for the Heron who would otherwise come between you.
	owl.watched = () => !!house && !!player && you.far < 9 && inSight(house, player, 0.6)
	owl.reset = leave
	owl.state = () => ({
		due,
		at: house?.name ?? null,
		act: house && name(),
		met,
		helped,
		blocked,
		called,
		sleeps,
		poking: raised > 0 ? poking.name : null,
		eyes: eyes.root.visible,
		you: { ...you },
		sticks: memory().sticks,
	})
	signal.addEventListener(
		'abort',
		() => {
			for (const o of [...owned, ...Object.values(materials)]) o.dispose()
		},
		{ once: true },
	)
	return owl
}
