import * as THREE from 'three'
import { blip, noise, playSample } from '../../../core/audio.js'
import { along, head, length, tower } from '../courts/lasagna-coil.js'
import { CATCH, lasagnaCatch, surveyStone } from '../courts/lasagna-catch.js'
import { STRAY, sky, skyAt, underfoot } from '../courts/lasagna-sky.js'
import { crownPost } from '../courts/lasagna-tower.js'
import { byBalcony } from '../courts/nido-door.js'
import { night } from '../courts/night.js'
import { lasagnaFigure } from './lasagna-figure.js'
import { lasagnaTickle } from './lasagna-tickle.js'
import { yourBall } from './your-throw.js'

// Lasagna is older than the tower she sleeps round, and her back is its stair (courts/lasagna-tower.js).
// She breathes once every six or seven seconds. Step onto her or touch her with the ball and one eye
// opens a crack, finds you, and shuts again; at the tail, where you can't see her face, the tip lifts
// instead. By her head on the roof her crown hangs on a post. Knock it off with the ball and it lands
// on her nape, where the roof can see it: her head swings round towards you, both eyes open, the smile
// widens and her breath glows. Knock it again and it flies home.
//
// One stair halfway up is ticklish, and her laugh carries you on up her back (lasagna-tickle.js).
//
// At nightfall she creeps up her own coils and off the roof to swim round the World (the way is
// courts/lasagna-sky.js), lap upon lap until the night wanes, then comes home over the Yard and winds
// herself on again. She never leaves while you are on her, on the roof, or in the air beside her.
//
// Fall off the World while she is out and she leaves her round to catch you on her neck and carry you
// home (courts/lasagna-catch.js). Where stone hangs over the edge, or if she is late, the wind has you.
//
// She only ever draws. What you stand on is stone laid along the same line: it never moves, but it
// is gone while she is, and no piece of it comes back in the place where you are standing.
//
// Hook: `const lasagna = lasagnaAsleep(scene, sun, signal, solids)`, `solids` being her own stones, with the World's own scenery as `scene`
// so that her tower is never left bare during a Challenge, then `lasagna(dt, player, camera, balls, swoop)`
// each frame, with `camera` null and `dt` 0 while the walk is paused. `lasagna.asleep()` draws her in
// bed for a Challenge, which is fought by day.

const D = {
	breath: 6.5, // seconds to a breath
	crack: 0.3, // how far an eye opens for a footstep, of 1
	look: 2.6, // seconds it stays open
	near: 7.5, // metres from her head at which she looks at you once
	wide: 0.62, // both eyes, when she is crowned
	proud: 5.5, // seconds of that
	turn: 1.1, // radians she turns her head, at most, to look round at you: more would sweep the roof
	preen: 0.09, // radians she sways it as she does
	reach: 0.95, // metres from the crown's middle that count as knocking it
	flight: 0.95, // seconds the crown is in the air
	arc: 1.5, // metres it rises on the way
	skin: 0.55, // metres off her skin at which the ball has touched her
	rest: 1.2, // seconds before the ball can wake her again
	heard: 26, // metres at which her breath has faded out
	aloft: 60, // the same in the sky
	dark: 0.8, // how much of night wakes her, and sends her home once there is less
	rouse: 4, // seconds from then, or from your stepping off, until she goes
	cruise: 8, // m/s
	greeting: 2, // m/s as she passes a visitor on the balcony
	stroke: 2.4, // metres from the walker’s feet, allowing a lean over the rail
	late: 15, // m/s once the night wanes
	gather: 1.3, // m/s gained each second
	settle: 0.32, // of the metres left, her speed as she winds on again
	gazing: 0.5, // how far her eyes open in the sky
}
const CHIME = '/sfx/kept/warden.espejo.arrival--glass-light-003.ogg'
const { clamp, damp, smoothstep } = THREE.MathUtils

export function lasagnaAsleep(scene, sun, signal, solids = [], stonework = []) {
	const figure = lasagnaFigure(sun)
	scene.add(figure.root)
	signal.addEventListener('abort', () => figure.dispose(), { once: true })

	const post = {
		at: new THREE.Vector3(crownPost.x, crownPost.top, crownPost.z),
		tip: 0,
		yaw: 0,
		roll: 0,
	}
	const brow = figure.crownRest
	const crown = { position: post.at.clone(), tip: 0, yaw: 0, roll: 0 }
	let from = post,
		to = post,
		flown = 1

	const face = figure.face(new THREE.Vector3())
	// Her journey: metres crept from her bed, how fast, and where she turned for home.
	let crept = 0,
		pace = 0,
		home = Infinity,
		roused = 0
	const left = () => (home === Infinity ? Infinity : home + sky.home - crept)
	const stones = solids.map((o) => ({ o, x: o.x, gone: false }))
	let missing = 0
	const AWAY = 1e5
	function lift() {
		for (const s of stones) {
			s.gone = true
			s.o.x = s.x + AWAY
		}
		missing = stones.length
	}
	function lay(p) {
		for (const s of stones) {
			if (!s.gone) continue
			const { o, x } = s
			if (
				p &&
				Math.abs(p.x - x) < o.halfX + 0.6 &&
				Math.abs(p.z - o.z) < o.halfZ + 0.6 &&
				p.y < o.height &&
				p.y + 2 > o.bottom
			)
				continue
			o.x = x
			s.gone = false
			missing--
		}
	}
	const turned = new THREE.Quaternion()
	// Off her round, `hunt` leads her. It is made once she has first left, a little in each frame.
	let survey = null,
		hunt = null,
		stray = false,
		since = 0,
		seen = 0,
		asked = false
	function prepare() {
		if (hunt || !crept) return
		survey ??= surveyStone(stonework)
		const until = performance.now() + 1.5
		while (performance.now() < until) {
			const { value, done } = survey.next()
			if (done) return (hunt = lasagnaCatch(value))
		}
	}
	const seat = along(length - CATCH.neck).deep + 1.25 // your eyes over the line under her
	function board(swoop) {
		const { eye, over } = swoop.flight
		const off = eye
			.clone()
			.sub(right.set(...hunt.neck))
			.setY(eye.y - hunt.neck[1] - seat)
		let on = 0
		let was = hunt.neck
		const carried = swoop.carry((dt, lens, velocity) => {
			const there = hunt.bear(dt)
			const at = hunt.neck
			on += dt
			const k = 1 - smoothstep(on, 0, CATCH.board)
			lens.set(at[0] + off.x * k, at[1] + seat + off.y * k, at[2] + off.z * k)
			velocity.set(at[0] - was[0], at[1] - was[1], at[2] - was[2]).divideScalar(Math.max(dt, 1e-4))
			was = at
			return there
		})
		if (carried) hunt.carry(over)
		return carried
	}
	// True while she is off her round.
	function fetch(dt, camera, swoop) {
		prepare()
		const flight = swoop?.flight
		if (!flight) asked = false
		else if (!asked && flight.phase === 'drop') {
			asked = true
			const out = crept > length && home === Infinity && night.value > D.dark
			if (hunt && flight.over && (stray ? night.value > D.dark : out))
				if (stray ? hunt.again(flight.eye) : hunt.start(crept, flight.eye)) {
					stray = true
					since = seen = 0
					tongueAt = t
				}
		}
		if (!stray) return false
		since += dt
		const { stage } = hunt
		if (stage === 'dive' || stage === 'close') {
			const falling = flight?.phase === 'drop' || flight?.phase === 'fly'
			if (!falling || since > CATCH.patience) {
				swoop?.await(null)
				hunt.leave()
			} else {
				const [x, y, z] = hunt.behind(0)
				if (camera && flight.phase === 'fly') {
					const to = right.set(x, y, z).sub(flight.eye)
					const away = to.length()
					const before = to.applyQuaternion(turned.copy(camera.quaternion).invert()).z / -away
					if (before > 0.8 && away > 9 && away < 60) seen += dt
				}
				const ready = seen > CATCH.seen || (flight.phase === 'fly' && flight.age > CATCH.unseen)
				const under = hunt.come(dt, flight.eye, flight.velocity, ready)
				swoop.await({ x, y, z })
				if (under && board(swoop)) {
					proudUntil = t + 60
					return 'caught'
				}
			}
		} else if (stage === 'carry') {
			if (flight?.phase !== 'carried') {
				proudUntil = t + 2
				hunt.leave()
			}
		} else {
			const on = hunt.rejoin(dt)
			if (on !== undefined) {
				crept = on
				pace = D.cruise
				stray = false
			}
		}
		return true
	}
	const right = new THREE.Vector3()
	const lids = [0, 0]
	const gaze = { x: 0, y: 0 }
	let t = 0
	let lookUntil = -1,
		proudUntil = -1,
		stirred = -10,
		flickAt = -10,
		tongueAt = -10
	let smile = 0,
		warmth = 0
	let on = false,
		close = false
	let exhaled = 0
	let eyeSide = 0
	const tickle = lasagnaTickle()
	let turn = 0,
		pitch = 0, // how many times she has gone up in this laugh
		toward = 0 // how far her head has turned, and how far she means to

	// Where along her a point touches her skin, or -1.
	function touching(p, slack) {
		if (Math.hypot(p.x - face.x, p.y - face.y, p.z - face.z) < 3.1) return length
		const out = Math.hypot(p.x - tower.x, p.z - tower.z)
		if (!crept && (out > 12 || p.y < tower.court - 0.5)) return -1
		for (let s = 0; s <= length; s += crept ? 1.2 : 0.6) {
			const { deep, wide } = along(s)
			const [x, belly, z] = stray ? hunt.behind(length - s) : skyAt(s + crept, home)
			if (p.y > belly + deep + slack + 0.4 || p.y < belly - slack) continue
			if (Math.hypot(p.x - x, p.z - z) < wide + slack) return s
		}
		return -1
	}

	function stir(s, player) {
		stirred = t
		lookUntil = t + D.look
		// The eye on your side, or whichever you'd see first from the roof.
		const [hx, hz] = [Math.sin(brow.yaw), Math.cos(brow.yaw)]
		const side = player ? (player.x - face.x) * -hz + (player.z - face.z) * hx : 1
		eyeSide = side > 0 ? 0 : 1
		if (crept) tongueAt = t
		if (s < 30) flickAt = t
	}

	// Radians from the way she lies to you, unless you are standing on her head.
	function lookRound(p) {
		if (Math.hypot(p.x - face.x, p.z - face.z) < 3.6 && p.y > face.y) return 0
		const to = Math.atan2(p.x - head.x, p.z - head.z) - Math.atan2(head.dx, head.dz)
		const a = Math.atan2(Math.sin(to), Math.cos(to))
		// From behind her she comes round by the open side of the roof, past the crown's post.
		return a > 2.2 ? -D.turn : clamp(a, -D.turn, D.turn)
	}

	const spatial = (at, camera, gain, heard = D.heard) => {
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const dx = at.x - camera.eye.x,
			dy = at.y - camera.eye.y,
			dz = at.z - camera.eye.z
		const d = Math.hypot(dx, dy, dz)
		return {
			gain: d > heard ? 0 : (gain * (1 - d / heard)) / (1 + (d / 6) ** 2),
			pan: (0.8 * (dx * right.x + dz * right.z)) / Math.max(1, d),
		}
	}

	function journey(dt, player) {
		if (!crept) {
			if (missing) lay(player)
			const clear = player?.grounded && !on && !underfoot(player)
			roused = night.value > D.dark && clear && !missing ? roused + dt : 0
			if (roused < D.rouse) return
			lift()
			pace = 0
		}
		if (home === Infinity && night.value < D.dark) {
			// The next time she comes to the turning, with her nose still short of it.
			const nose = crept + length + 2
			const laps = Math.max(0, Math.ceil((nose - sky.enter - sky.turning) / sky.lap))
			home = sky.enter + sky.turning + laps * sky.lap
		}
		const greeting =
			player && byBalcony(player) && Math.hypot(player.x - face.x, player.z - face.z) < 10
		const want = Math.min(
			home === Infinity ? (greeting ? D.greeting : D.cruise) : D.late,
			0.7 + left() * D.settle,
		)
		pace = Math.min(want, pace + D.gather * dt)
		crept += pace * dt
		// Laps already flown are forgotten once her tail is out of them.
		if (crept > sky.enter + sky.lap) {
			crept -= sky.lap
			home -= sky.lap
		}
		if (left() > 0) return
		crept = pace = roused = 0
		home = Infinity
		lay(player)
	}

	// Her voice is low and warm; a laugh goes up a little with every bounce.
	function giggle(dt, player, camera, balls) {
		tickle.step(dt, player, balls, !crept && !stray)
		if (!tickle.event) return
		if (tickle.event === 'laugh') {
			// Awake and smiling for as long as it lasts, with her head where it lies.
			proudUntil = Math.max(proudUntil, t + 4)
			toward = 0
			flickAt = t
			pitch = 0
		}
		if (!camera || !player) return
		const at = spatial(player, camera, tickle.event === 'chuckle' ? 0.16 : 0.3)
		const base = 196 * 1.19 ** (tickle.event === 'chuckle' ? 0 : pitch++)
		for (const i of tickle.event === 'chuckle' ? [0, 1] : [0, 1, 2])
			blip({
				freq: base * (1 + 0.09 * i),
				slideTo: base * 0.8,
				dur: 0.13,
				delay: 0.12 * i,
				type: 'triangle',
				spatial: at,
			})
	}

	const air = () => (stray ? 1 : smoothstep(Math.min(crept, left()), 0, 16))

	function step(dt, player, camera, balls, swoop) {
		const fetched = fetch(dt, camera, swoop)
		if (!fetched) journey(dt, player)
		const lift = 0.05 * (0.5 + 0.5 * Math.sin((t / D.breath) * 2 * Math.PI))
		const showing = t < proudUntil && !crept && !stray
		const sway = D.preen * Math.sin(4.5 * t)
		turn = damp(turn, showing ? toward + sway : 0, 3, dt)
		if (!showing && Math.abs(turn) < 1e-3) turn = 0
		figure.carry(crept, home, air(), lift, stray ? hunt.behind : undefined, turn)
		if (fetched === 'caught' && camera)
			playSample(CHIME, { rate: 0.8, spatial: spatial(camera.eye, camera, 0.6) })
		figure.face(face)
		const ball = balls && yourBall(balls)
		if (ball && flown >= 1 && !crept) {
			const c = crown.position
			if (Math.hypot(ball.x - c.x, ball.y - c.y - 0.4, ball.z - c.z) < D.reach) {
				from = to
				to = to === post ? brow : post
				flown = 0
				if (camera) playSample(CHIME, { rate: 1.1, spatial: spatial(c, camera, 0.7) })
			}
		}
		if (ball && t - stirred > D.rest) {
			const s = touching(ball, D.skin)
			if (s >= 0) {
				stir(s, player)
				if (player && byBalcony(player)) proudUntil = t + D.look
			}
		}
		if (player) {
			if (crept && !stray && byBalcony(player) && t - stirred > D.rest) {
				const reached = touching(player, D.stroke)
				if (reached >= 0) {
					stir(reached, player)
					proudUntil = t + D.look
				}
			}
			const s = player.grounded && !crept ? touching(player, 0.1) : -1
			if (player.grounded) {
				if (s >= 0 && !on) stir(s, player)
				on = s >= 0
			}
			const d = Math.hypot(player.x - face.x, player.y + 0.6 - face.y, player.z - face.z)
			if (!crept && d < D.near && !close && player.y > tower.roof - 1) {
				close = true
				stir(length, player)
				tongueAt = t + 0.8
			} else if (d > D.near + 5) close = false
			// In her own frame: across, and up.
			const dx = player.x - face.x,
				dz = player.z - face.z
			gaze.x = damp(
				gaze.x,
				clamp((dx * Math.sin(brow.yaw) + dz * Math.cos(brow.yaw)) / 3, -1, 1),
				5,
				dt,
			)
			gaze.y = damp(gaze.y, clamp((player.y + 0.9 - face.y) / 2, -1, 1), 5, dt)
		}

		if (flown < 1) {
			flown = Math.min(1, flown + dt / D.flight)
			if (flown === 1 && to === brow) {
				proudUntil = t + D.proud
				toward = player ? lookRound(player) : 0
				tongueAt = t + 2.4
				if (camera) {
					const at = spatial(face, camera, 0.24)
					blip({ freq: 98, slideTo: 131, dur: 0.9, gain: 1, type: 'triangle', spatial: at })
				}
			}
		}
		const proud = t < proudUntil
		for (const i of [0, 1]) {
			const open = proud
				? D.wide
				: crept
					? D.gazing * air()
					: t < lookUntil && i === eyeSide
						? D.crack
						: 0
			lids[i] = damp(lids[i], open, open > lids[i] ? 5 : 2.6, dt)
			if (!open && lids[i] < 0.02) lids[i] = 0
		}
		smile = damp(smile, proud ? 1 : 0.5 * air(), 3, dt)
		warmth = damp(warmth, Math.max(proud ? 1 : 0, air()), 2, dt)

		const breaths = Math.floor(t / D.breath - 0.25)
		if (breaths > exhaled) {
			exhaled = breaths
			if (camera) {
				const at = spatial(face, camera, 0.5, crept ? D.aloft : D.heard)
				if (at.gain > 0.002)
					noise({ from: 420, to: 130, dur: 2.6, attack: 0.9, gain: 1, q: 0.6, spatial: at })
			}
		}
	}

	function draw() {
		const k = smoothstep(flown, 0, 1)
		crown.position.lerpVectors(from.at, to.at, k)
		crown.position.y += D.arc * 4 * flown * (1 - flown)
		crown.tip = from.tip + (to.tip - from.tip + 2 * Math.PI) * k
		crown.yaw = from.yaw + (to.yaw - from.yaw) * k
		crown.roll = from.roll + (to.roll - from.roll) * k
		const flick = (t - flickAt) / 1.3
		const tongue = (t - tongueAt) / 0.9
		figure.draw({
			t,
			breath: (t / D.breath) * 2 * Math.PI,
			lids,
			gaze,
			smile,
			warmth,
			tongue: tongue > 0 && tongue < 1 ? Math.sin(Math.PI * tongue) : 0,
			flick: flick > 0 && flick < 1 ? 0.45 * Math.sin(Math.PI * flick) ** 2 : 0,
			crown,
			crept: stray ? STRAY : crept,
			home: stray ? Infinity : home,
			left: left(),
			tickle,
		})
	}

	draw()
	const update = (dt, player, camera, balls, swoop) => {
		if (!dt) return
		const d = Math.min(dt, 1 / 20)
		t += d
		step(d, player, camera, balls, swoop)
		giggle(d, player, camera, balls)
		draw()
		return tickle.turn
	}
	update.state = () => ({
		lids: [...lids],
		crowned: to === brow && flown === 1,
		smile,
		on,
		crept,
		left: left(),
		missing,
		stage: stray ? hunt.stage : null,
		face,
		laughs: tickle.laughs,
		riding: tickle.riding(),
	})
	// While the traveller was inside Nido she swam on round the World.
	// Bring the very next bend up to the balcony, never interrupting a rescue.
	update.visit = () => {
		if (stray || night.value <= D.dark || home !== Infinity) return
		if (!crept) lift()
		crept = sky.enter + sky.lap - 30 - length
		pace = D.cruise
		figure.carry(crept, home, air(), 0)
		figure.face(face)
		draw()
	}
	update.asleep = () => {
		const [was, turned, strayed] = [crept, home, stray]
		crept = 0
		stray = false
		home = Infinity
		figure.carry(0, home, 0, 0)
		lids.fill(0)
		draw()
		crept = was
		home = turned
		stray = strayed
	}
	return update
}
