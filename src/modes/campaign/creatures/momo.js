import * as THREE from 'three'
import { onBus, worldLoop } from '../../../core/audio.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { createTraveller } from '../../../core/traveller/figure.js'
import { canKit } from '../graffiti.js'
import { createOutfit } from '../outfit.js'
import { playSound } from '../sound-uses.js'
import T from '../tune.js'
import { pose as jarPose } from './jar-pipe-acting.js'
import { momoFigure } from './momo-figure.js'
import { bump, clamp, ease, easeOver } from './motion.js'
import './momo.css'

// Momo, an old pack beast asleep in a doorway of the Level 10 terrace, round the pier from the jar.
// Look at him and he opens an eye, lifts his head and yawns. Stand and watch him do it and you catch it: your
// eyelids sink. For a while afterwards a jar you look at catches it from you. Stand through three of his yawns
// and you are asleep on the paving, seen from outside, for ten seconds, while he has a look at you. Any
// press, or a push of the mouse, wakes you, and does nothing else. The lens only ever changes places behind shut lids.
// He won't send you off again until you have walked away and come back.
//
// Hook: `const momo = momoAt(scene, signal, { jars, clear })`; push `momo.solids` into the walk's collider;
// `momo(dt, sim, { busy, can })` each frame, with `dt` 0 while paused; `momo.away()` when the walk is
// left, for flight, an editor or a fight. While `momo.asleep` the walk takes no input: `momo.rouse()` hears that
// there was some, and says whether this was what woke you: true once a nap, and what comes after is new. `momo.lens(camera)` gives the lens to draw with, and `momo.tell(fact)` hears what balls hit.

const AT = { x: 28.2, y: 1.8, z: 49, face: Math.PI }
const HEAD = { x: AT.x, y: AT.y + 0.5, z: AT.z - 1.3 }
const NOTICES = 6.5 // metres
const CATCHING = 5 // near enough to catch it from him
const LEFT = 8 // far enough off to count as gone
const STILL = 0.3 // m/s: any faster and you are only passing
const YAWN = { shut: 2.35, over: 4.1 }
const PAUSE = 1.3 // seconds between two yawns while you look on
const FORGETS = 12 // seconds unwatched until he starts his count again
const CARRIES = 10 // seconds for which you can give it to somebody else
const SNOOZE = 10
const FALL = 1.1 // your lids go down for good
const WAKE = { gently: { shut: 0.55, open: 0.9 }, quickly: { shut: 0.14, open: 0.35 } }
const JOG = 60 // pixels of mouse that wake you
const { hypot, sin, cos, PI } = Math

// How far his jaw is down, and his head up, so many seconds into a yawn.
const gapeAt = (t) =>
	ease((t - 0.45) / 1.1) * (1 - ease((t - YAWN.shut) / 0.42)) +
	0.1 * bump((t - 2.95) / 0.28) +
	0.07 * bump((t - 3.3) / 0.26)
const liftAt = (t) => easeOver(t, 0, 0.85) * (1 - easeOver(t, 3.05, 1))

// A jar has no mouth to yawn with, so she tries not to. Up she draws, eyes screwed shut and handles stretched,
// holds it, and lets it out all at once.
function stifled(age, { home, you }) {
	const p = jarPose(home)
	const looks = easeOver(age, 0, 0.25)
	const draws = easeOver(age, 0.35, 1.1) * (1 - easeOver(age, 2.15, 0.3))
	const after = easeOver(age, 2.3, 0.3)
	return Object.assign(p, {
		yaw: looks < 1 || age < 3.2 ? you : home,
		over: you,
		lean: -0.17 * draws + 0.07 * after,
		open: age < 0.35 ? 1.7 : 1 - 0.86 * Math.max(draws, bump((age - 2.5) / 0.9)),
		brow: 0.15 * draws,
		droop: -0.75 * draws + 0.3 * after,
		swell: 0.1 * draws,
		squash: -0.13 * draws + 0.16 * bump((age - 2.2) / 0.5),
		rattle: draws > 0.95 ? 0.12 * sin(age * 50) : 0,
	})
}
stifled.time = 3.9

export function momoAt(scene, signal, { jars, clear }) {
	const figure = momoFigure(scene, AT)
	const solids = [
		{ x: AT.x, z: AT.z - 0.5, halfX: 0.6, halfZ: 0.5, bottom: AT.y, height: AT.y + 0.93 },
		{ x: AT.x, z: AT.z - 1.37, halfX: 0.56, halfZ: 0.37, bottom: AT.y, height: AT.y + 0.46 },
		...[-0.97, 0.97].map((x) => ({
			x: AT.x + x,
			z: AT.z - 0.2,
			halfX: 0.16,
			halfZ: 0.2,
			bottom: AT.y,
			height: AT.y + 1.89,
		})),
		{ x: AT.x, z: AT.z - 0.23, halfX: 1.18, halfZ: 0.23, bottom: AT.y + 1.69, height: AT.y + 1.89 },
	]

	const layer = document.createElement('div')
	layer.className = 'momo-lids'
	layer.hidden = true
	layer.append(document.createElement('i'), document.createElement('i'))
	document.body.append(layer)
	const [upper, lower] = layer.children
	let drawn = 0
	function lids(shut) {
		if (shut === drawn) return
		drawn = shut
		layer.hidden = shut <= 0
		upper.style.translate = `0 ${86 * shut}%`
		lower.style.translate = `0 ${-58 * shut}%`
	}

	// You, asleep. Built the first time it is wanted.
	let sleeper = null
	function makeSleeper() {
		const owned = []
		const own = (thing) => (owned.push(thing), thing)
		const rig = createTraveller(own, { size: 0.85, outfit: createOutfit(own) })
		const coat = rig.body.parent
		const eyes = []
		coat.traverse((o) => o.isMesh && o.position.z < -0.44 && eyes.push(o))
		for (const eye of eyes) eye.scale.y = 0.16
		const limbs = coat.parent.children.filter((o) => o !== coat && o !== rig.wrist)
		const ball = new THREE.Mesh(
			own(new THREE.IcosahedronGeometry(T.heldRadius, 2)),
			own(makeStyleMaterial('ammo')),
		)
		const can = canKit(own)
		const cans = [0, 1, 2].map((colour) => can(colour))
		for (const thing of [ball, ...cans]) {
			thing.position.set(0, T.heldRadius / 0.85 + 0.065, -0.039)
			rig.wrist.add(thing)
		}
		ball.scale.setScalar(1 / 0.85)
		for (const one of cans) one.scale.setScalar(T.heldRadius * 0.75)
		scene.add(rig.root)
		return {
			root: rig.root,
			draw(t, player, held) {
				const { x, y, z, yaw } = player
				const down = 0.2
				rig.root.position.set(x, y - down, z)
				rig.root.rotation.y = yaw
				ball.visible = held === 'ball'
				cans.forEach((one, i) => (one.visible = held === i))
				// Down goes her head, further and further, and up again with a start.
				const nod = (t % 4.6) / 4.6
				const sunk = ease(nod / 0.8) * (1 - ease((nod - 0.88) / 0.07))
				const breath = sin(t * 1.9)
				rig.pose(0, {
					land: 0.35 + 0.12 * breath,
					pitch: 0.1 - 0.75 * sunk,
					lean: 0.06 - 0.12 * sunk,
					roll: 0.05 * sin(t * 0.7) + 0.05 * sunk,
					lift: -0.27, // the glove lies open in her lap
					pull: 0.06,
					fistLift: -0.05,
					grip: held === null ? 0 : 1,
					trail: { p: [x, y - down, z, yaw], floor: down },
				})
				// She sits with her legs out before her: boot, then leg, on either side.
				for (const [i, s] of [
					[0, -1],
					[2, 1],
				]) {
					const [boot, leg] = [limbs[i], limbs[i + 1]]
					boot.position.set(s * 0.17, down / 0.85 + 0.13, -0.5)
					boot.rotation.set(1.15, -s * 0.3, 0)
					leg.position.set(s * 0.15, down / 0.85 + 0.09, -0.34)
					leg.rotation.x = PI / 2
				}
			},
			dispose() {
				rig.root.removeFromParent()
				for (const thing of owned) thing.dispose()
			},
		}
	}

	let t = 0
	let yawn, wait, noticed, unseen, count, share, spent, carrying
	let nap // { kind: 'droop' | 'fall' | 'asleep' | 'wake', age, ... }
	let outside = false // the lens is out of your head
	let struck = Infinity // seconds since a ball hit him
	let turn = 0
	let aside = 1 // which cheek he yawns over
	let given = null // { jar, age }: who has caught it from you, and how far on she is
	let jogged = 0
	const his = [1, 1]
	const lensEye = new THREE.Vector3()
	const lensTo = new THREE.Vector3()
	const lensQuat = new THREE.Quaternion()
	const lensTurn = new THREE.Matrix4()
	const up = new THREE.Vector3(0, 1, 0)

	function start() {
		yawn = null
		wait = 0
		noticed = count = carrying = 0
		unseen = Infinity
		share = { seen: 0, all: 0 }
		spent = false
		given = null
		nap = null
		outside = false
		jogged = 0
		lids(0)
		if (sleeper) sleeper.root.visible = false
	}

	// Heard from where you stand, whichever place you see it from.
	function heard(at, player) {
		const dx = at.x - player.x
		const dz = at.z - player.z
		const d = hypot(dx, dz)
		const right = dx * cos(player.yaw) - dz * sin(player.yaw)
		return {
			gain: d > 16 ? 0 : 1 / (1 + (d / 5) ** 2),
			pan: clamp((0.8 * right) / Math.max(d, 1), -0.8, 0.8),
		}
	}
	function voice(id, at, player) {
		const spatial = heard(at, player)
		if (spatial.gain) onBus('world', () => playSound(id, { spatial, rateJitter: 0.04 }))
	}
	// His breath is one loop swelling and sinking, so the music never dips for it.
	const breath = worldLoop('/sfx/kept/you.wind--rushing-loop-003.ogg', signal)
	function breathe(player) {
		const { gain, pan } = heard(HEAD, player)
		const slow = 0.1 * Math.max(0, sin(t * 1.5))
		const gape = yawn === null || yawn > 2.9 ? 0 : gapeAt(yawn)
		const level = Math.max(yawn === null ? slow : 0, 0.3 * gape)
		breath(gain * level, pan, 420 + 900 * gape)
	}

	function looksAt(player, at, y, within) {
		const dx = at.x - player.x
		const dy = y - player.y - T.eye
		const dz = at.z - player.z
		const c = cos(player.pitch)
		const ahead = -dx * sin(player.yaw) * c + dy * sin(player.pitch) - dz * cos(player.yaw) * c
		if (ahead < within * hypot(dx, dy, dz)) return false
		return clear({ x: player.x, y: player.y + T.eye, z: player.z }, { x: at.x, y, z: at.z })
	}

	function stepMomo(dt, player, able) {
		const d = hypot(player.x - HEAD.x, player.z - HEAD.z)
		const level = Math.abs(player.y - AT.y) < 0.6
		const seen = d < NOTICES && level && looksAt(player, HEAD, HEAD.y, 0.86)
		// Standing safe and still before him with your eyes on him, now.
		const rapt = seen && able && d < CATCHING && hypot(player.vx, player.vz) < STILL
		struck += dt
		carrying -= dt
		if (d > LEFT) {
			spent = false
			count = 0
		}
		unseen = seen ? 0 : unseen + dt
		if (unseen > FORGETS) count = 0
		noticed = unseen < 1.5 ? noticed + dt : 0
		if (nap?.kind === 'fall' && !rapt) stir()
		if (nap?.kind === 'droop' && !able) wake(WAKE.quickly)
		if (nap?.kind === 'asleep') return

		if (yawn === null) {
			wait -= dt
			// With nobody looking he yawns now and then all the same.
			if (wait <= 0 && (noticed > 1.1 || (!seen && wait < -9))) {
				yawn = 0
				aside = turn > 0 ? -1 : 1
				share = { seen: 0, all: 0 }
			}
			return
		}
		const before = yawn
		yawn += dt
		const past = (at) => before < at && yawn >= at
		if (past(1.5)) voice('momo.yawn', HEAD, player)
		if (past(YAWN.shut + 0.36)) voice('momo.smack', HEAD, player)
		if (yawn > 0.5 && yawn < YAWN.shut) {
			share.all += dt
			if (rapt) share.seen += dt
		}
		if (past(YAWN.shut) && rapt && share.seen > 0.65 * share.all && !nap) {
			if (!spent) count++
			carrying = CARRIES
			nap =
				count >= 3
					? { kind: 'fall', age: 0, from: stance(player) }
					: { kind: 'droop', age: 0, deep: count === 2 ? 0.93 : 0.72 }
		}
		if (yawn > YAWN.over) {
			yawn = null
			wait = PAUSE
		}
	}

	const stance = ({ x, z, yaw, pitch, held }) => ({ x, z, yaw, pitch, held })
	const stirred = (a, b) =>
		hypot(a.x - b.x, a.z - b.z) > 0.12 ||
		Math.abs(a.yaw - b.yaw) + Math.abs(a.pitch - b.pitch) > 0.12 ||
		a.held !== b.held

	function giveAway(player) {
		if (carrying <= 0 || nap) return
		for (const jar of jars()) {
			if (jar.playing || hypot(jar.x - player.x, jar.z - player.z) > 10) continue
			if (!looksAt(player, jar, (jar.ground + jar.lip) / 2, 0.93)) continue
			carrying = 0
			jar.play(stifled, {})
			given = { jar, age: 0 }
			return
		}
	}

	// Her sounds go by what she is seen doing, so they stop when she is called away to a Challenge.
	function hearJar(player, able) {
		if (!given) return
		const { jar, age } = given
		if (!able || jar.playing?.act !== stifled) return (given = null)
		given.age = jar.playing.age
		if (age < 0.5 && given.age >= 0.5) voice('jar.stifle', jar, player)
		if (age < 2.2 && given.age >= 2.2) voice('jar.sigh', jar, player)
	}

	// Disturbed on the way down: he has to begin nearly all over again.
	function stir() {
		count = 1
		wake(WAKE.quickly)
	}
	function wake(how) {
		nap = { kind: 'wake', age: 0, how, from: drawn }
	}

	// Before your face and to the right of it, clear of the glove, or wherever else there is room.
	function placeLens(sim) {
		const { x, y, z } = sim.player
		const mid = { x: x + (HEAD.x - x) * 0.3, z: z + (HEAD.z - z) * 0.3 }
		const along = Math.atan2(HEAD.x - x, HEAD.z - z)
		const back = 2.5 + 0.4 * hypot(HEAD.x - x, HEAD.z - z)
		lensTo.set(mid.x, y + 0.5, mid.z)
		let most = -1
		for (const off of [-0.85, -1.1, 0.85, 1.1, -1.4, 1.4, -1.8, 1.8, -2.4, 2.4, PI]) {
			const to = new THREE.Vector3(
				mid.x + sin(along + off) * back,
				y + 1.05,
				mid.z + cos(along + off) * back,
			)
			const reach = sim.cameraReach(lensTo, to)
			if (reach <= most + 0.05) continue
			most = reach
			lensEye.lerpVectors(lensTo, to, Math.max(0.2, reach - 0.03))
		}
	}

	function stepNap(dt, sim) {
		if (!nap) return lids(0)
		const { player } = sim
		nap.age += dt
		const { kind, age } = nap
		if (kind === 'droop') {
			// Down, nearly up, down once more, and away.
			const shut = nap.deep * Math.max(bump(age / 0.9), 0.75 * bump((age - 0.75) / 0.7))
			if (age > 1.45) nap = null
			lids(shut)
		} else if (kind === 'fall') {
			if (stirred(nap.from, player)) return stir()
			lids(
				age < 0.45
					? 0.7 * ease(age / 0.45)
					: 0.7 - 0.25 * bump((age - 0.45) / 0.4) + 0.3 * ease((age - 0.65) / 0.45),
			)
			if (age < FALL) return
			nap = { kind: 'asleep', age: 0 }
			jogged = 0
			outside = true
			yawn = null
			placeLens(sim)
			sleeper ??= makeSleeper()
			sleeper.root.visible = true
		} else if (kind === 'asleep') {
			lids(1 - ease((age - 0.25) / 0.8))
			if (age > SNOOZE) wake(WAKE.gently)
		} else {
			const { shut, open } = nap.how
			if (outside) {
				lids(nap.from + (1 - nap.from) * ease(age / shut))
				if (age < shut) return
				// Back behind your own eyes while they are still closed.
				outside = false
				sleeper.root.visible = false
				spent = true
				count = 0
				wait = 5
				nap.age = 0
				nap.from = 1
			} else {
				lids(nap.from * (1 - ease(age / open)))
				if (age > open) nap = null
			}
		}
	}

	function draw(dt, player) {
		const dx = player.x - AT.x
		const dz = AT.z - 0.9 - player.z
		// From where he lies, facing north, your side is the other way about.
		const toward = clamp(Math.atan2(-dx, dz), -0.55, 0.55)
		const age = yawn ?? -1
		const gape = yawn === null ? 0 : gapeAt(yawn)
		let lift = yawn === null ? 0 : liftAt(yawn)
		let open = noticed > 0.35 && yawn === null ? 0.6 : 0 // one eye, to see who it is
		let both = 0
		let laid = gape
		// Once you are asleep he can have a proper look at you.
		const asleep = nap?.kind === 'asleep' ? nap.age : -1
		if (asleep > 0) {
			const looks = ease((asleep - 2.6) / 0.9) * (1 - ease((asleep - 7.4) / 1.1))
			lift = 0.85 * looks
			both = 0.95 * looks
			open = 0
			laid = -0.25 * looks
		} else if (yawn !== null) both = 0.5 * bump(age / 0.8) + 0.45 * bump((age - 2.8) / 0.9)
		if (struck < 2.2) open = 1 - ease((struck - 1.6) / 0.5)
		const near = 1 - Math.exp(-dt * 7)
		// A yawn goes politely to one side, where you see all of it.
		const over =
			yawn === null ? 0 : 0.62 * aside * easeOver(yawn, 0.2, 0.9) * (1 - easeOver(yawn, 2.9, 0.9))
		turn += (toward * Math.max(lift, 0.25 * open) + over - turn) * near
		;[Math.max(open, both), both].forEach((want, i) => {
			his[i] += (1 - want - his[i]) * (1 - Math.exp(-dt * 11))
		})
		const flick =
			bump((noticed - 0.15) / 0.3) +
			bump(((t + 1.7) % 7.3) / 0.22) +
			bump((struck - 0.05) / 0.3) +
			bump((asleep - 4.4) / 0.28)
		figure.pose({
			lift: lift + 0.12 * bump(struck / 0.5),
			gape,
			turn,
			lids: his,
			ears: laid,
			flick,
			breath: sin(t * 1.5) + 1.6 * gape,
			curl: ease((gape - 0.55) / 0.4),
			shake: gape > 0.93 ? 0.012 * sin(t * 46) : 0,
		})
	}

	signal.addEventListener(
		'abort',
		() => {
			figure.dispose()
			sleeper?.dispose()
			layer.remove()
		},
		{ once: true },
	)

	start()
	draw(1, { x: 0, z: 0 })

	// `able` is an ordinary walk with your feet on the floor. `can` is the paint can in your hand, or null.
	const momo = (dt, sim, { busy = false, can = null } = {}) => {
		if (!dt) return breath(0)
		const step = Math.min(dt, 1 / 20)
		const { player } = sim
		const able = !busy && player.grounded && Math.abs(player.y - AT.y) < 0.3
		t += step
		if (outside && !able) momo.away()
		stepMomo(step, player, able)
		breathe(player)
		hearJar(player, !busy)
		if (able) giveAway(player)
		stepNap(step, sim)
		if (outside) sleeper.draw(t, player, can ?? (player.held === null ? null : 'ball'))
		if (hypot(player.x - AT.x, player.z - AT.z) < 45) draw(step, player)
	}
	momo.solids = solids
	Object.defineProperty(momo, 'asleep', { get: () => outside })
	momo.rouse = (pixels = Infinity) => {
		if (!outside || nap.heard) return false
		jogged += pixels
		if (jogged <= JOG) return false
		if (nap.kind === 'asleep') wake(WAKE.quickly)
		return (nap.heard = true)
	}
	momo.lens = (camera) => {
		if (!outside) return camera
		lensQuat.setFromRotationMatrix(lensTurn.lookAt(lensEye, lensTo, up))
		return {
			...camera,
			mode: 'momo',
			lockedPov: false,
			showHand: false,
			eye: lensEye,
			target: lensTo,
			quaternion: lensQuat,
			fov: 50,
			roll: 0,
		}
	}
	momo.tell = (fact) => {
		if (fact.kind !== 'wall' && fact.kind !== 'bounce') return
		const hit = solids
			.slice(0, 2)
			.some(
				(o) =>
					Math.abs(fact.x - o.x) < o.halfX + 0.02 &&
					Math.abs(fact.z - o.z) < o.halfZ + 0.02 &&
					fact.y > o.bottom + 0.05 &&
					fact.y < o.height + 0.02,
			)
		if (hit) struck = 0
	}
	// Whatever takes you out of the walk opens your eyes at once.
	momo.away = () => {
		breath(0)
		given = null
		nap = null
		outside = false
		count = 0
		lids(0)
		if (sleeper) sleeper.root.visible = false
	}
	momo.reset = start
	momo.state = () => ({
		yawn,
		count,
		carrying,
		nap: nap?.kind ?? null,
		age: nap?.age,
		outside,
		spent,
		lids: drawn,
	})
	return momo
}
