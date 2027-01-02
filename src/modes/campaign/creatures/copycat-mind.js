import { standing } from './copycat-figure.js'
import { hopefulPose, impressions, slyPose, slyTime } from './copycat-impressions.js'
import * as P from './copycat-poses.js'
import { bump, clamp, ease, wrap } from './motion.js'
import T from '../tune.js'

// What the Copycat wants, which is to beat you across the flat bridge west of Level 3. It walks the
// south kerb, tumbles off at the sight of you, lines up at the near chequered banner and refuses to
// let an ordinary run win. It copies your jump a beat late and lands flat on its face; stop short and
// it skids past, teeters, tiptoes back facing the wrong way and stands beside you doing impressions.
// Outsmart its mimicry — bait a late faceplant or catch it off-guard when it tiptoes back, then sprint
// for the far banner — to win the rosette, and after that it plays catch with your ball.
//
// Nothing here touches the player or the World. It steps by `dt`, so a pause holds it still.

const { sin, cos, abs, atan2, hypot, min, max, sign, exp, floor, PI } = Math

const course = {
	x: -34.75, // its east end, at Level 3's west door
	length: 16.05,
	z: 76.5,
	y: 0.9,
	kerb: 78.23, // the middle of the south kerb
	kerbTop: 1.24,
}
export const bridge = course
const L = bridge.length

export const C = {
	notice: 12.8, // metres
	lose: 15.5,
	face: 0.75, // radians off your line of sight at which you would miss its fall
	close: 5, // metres: this near it can't wait for you to look
	settled: 30, // seconds on the kerb before the sight of you has it off again
	lateral: 1.15, // metres to the side of you
	margin: 0.4, // from the kerb to its middle
	line: 1.65, // both chequered lines are this far in from the ends
	lead: 2.15, // metres it keeps ahead of an ordinary run — winning by a nose
	accel: 14,
	top: 7.5, // m/s chasing flat out
	brake: 9,
	react: 0.18, // seconds from your stop to its own
	overshoot: 2.6, // metres past you that it comes to rest, at the least
	beside: 0.95, // metres ahead of you that it tiptoes back to stand
	stopped: 0.07, // seconds you must be still, and then moving forward again
	moving: 0.08,
	step: 0.36, // metres and seconds to a tiptoe step
	stepTime: 0.23,
	beam: 3.4, // metres from the finish at which it glances back cheekily (without slowing down)
	tempted: 1.6, // seconds you must stand near the finish before it sneaks over
	temptation: 4.2, // metres from the finish
	watched: 0.8, // radians off the middle of your view: you needn't turn to it, only have it there
	attend: 1.5, // seconds you must stand there looking at it before it performs
	encore: 2.6, // and from the end of one impression to the next
	breather: 6, // and once it has been through them all
	late: 0.34, // seconds behind your jump
	hop: 0.46, // seconds in the air
	hopHeight: 0.72,
	hopPace: 4.4, // carries forward through the dive-leap so it faceplants right in front of your eyes as you land
	splat: 0.72, // seconds face-down on the stone after landing wrong
	caught: 0.25, // seconds leaping in shock when you bolt while it faces the wrong way
	scramble: 0.44, // seconds feet churning after being caught off-guard
	recover: 0.24, // seconds scrambling up after a faceplant
	keep: 0.7, // seconds it holds your ball overhead before throwing it back
	hurry: 25, // times its kerb pace, or 5 m/s, back to your end while you can't see it
}

// Compatibility stub for Studio's bridge prop; no wall is built on the race deck.
export const ledge = {
	z: bridge.z,
	y: bridge.y - 20,
	wide: 0.01,
	ends: [0, 0.01],
	gaps: [],
	arch: [0, 0],
	opening: 0,
	line: C.line,
}

const finishLine = L - C.line
const canStart = ['lying', 'adore', 'mark', 'puff', 'won', 'lost', 'home']
const inRace = ['race', 'skid', 'scramble', 'mimic', 'act', 'tiptoe', 'teeter', 'tempt']
const DONE_HOLD = 5.5
const LOST_GRACE = 2.5

const mixPose = (from, to, k) => {
	const out = {}
	for (const key in to) {
		const a = from[key],
			b = to[key]
		out[key] = Array.isArray(b)
			? b.map((n, i) =>
					Array.isArray(n) ? n.map((m, j) => a[i][j] + (m - a[i][j]) * k) : a[i] + (n - a[i]) * k,
				)
			: a + (b - a) * k
	}
	return out
}

// `repertoire()` is whom it can do, the latest win first (copycat-impressions.js).
// While `minded()` it stays on its kerb for anyone who is not on its bridge.
// `friend()` says whether you have beaten it and it plays catch with your ball.
export function copycatMind(
	repertoire = () => [],
	minded = () => false,
	friend = () => false,
	bridge = course,
) {
	// u runs from Level 3's door to the west landing. `dir` is +1 for a race that way.
	let u, z, y, v, yaw, dir, side
	let mode, age, pose, stride, steps
	let hop, hopDue, wasGrounded, stillFor, forwardFor, idleFor, awayFor, kerbFor, visits
	let last, finish, bopped, caughtFrom, scrambleCaught, fooled, heard
	let act, known, done, held, watchedFor, patience, wobble, dropped
	let timer, playerOnBridge
	const cues = []

	const cue = (kind) => cues.push(kind)
	function enter(next) {
		mode = next
		age = 0
		if (next !== 'race' && next !== 'skid' && next !== 'mimic') hop = null
		if (next !== 'scramble') scrambleCaught = false
	}
	function clearTimer() {
		timer = { phase: 'idle', elapsed: 0, time: null, won: false, hold: 0, lostGrace: 0 }
	}
	function reset() {
		u = C.line
		z = bridge.kerb
		y = bridge.kerbTop
		v = stride = steps = 0
		dir = 1
		side = 1
		yaw = -PI / 2
		pose = standing
		hop = hopDue = last = finish = bopped = caughtFrom = null
		scrambleCaught = false
		wasGrounded = true
		stillFor = forwardFor = idleFor = awayFor = kerbFor = visits = fooled = heard = 0
		act = held = null
		known = ''
		done = watchedFor = 0
		patience = C.attend
		wobble = 1
		dropped = Infinity
		playerOnBridge = false
		cues.length = 0
		clearTimer()
		enter('kerb')
	}

	// Along the bridge: 0 at the near end, L at the far end.
	const along = (n) => (dir > 0 ? n : L - n)
	const setAlong = (a) => (u = dir > 0 ? a : L - a)
	const heading = () => (-dir * PI) / 2
	// The far landing is 4.4 m deep, and Level 3's floor is clear a little way in at its door.
	const skidLimit = finishLine - 0.5
	const rest = () => (dir > 0 ? L + 2 : L + 2.1)

	function sees(p, d) {
		if (d > C.lose || abs(p.y - bridge.y) > 2.2) return false
		// From inside Level 3 it has only the doorway to look through.
		const door = bridge.x + 0.25
		const x = bridge.x - u
		if (p.x < door || x > door) return true
		const cross = p.z + ((z - p.z) * (p.x - door)) / (p.x - x)
		return abs(cross - bridge.z) < 1.65
	}

	// Whether you are looking at it, and not merely past it.
	function eyed(p) {
		const dx = bridge.x - u - p.x,
			dy = y + 0.45 - p.y - T.eye,
			dz = z - p.z
		const pitch = p.pitch ?? 0
		const ahead = cos(pitch) * (-sin(p.yaw) * dx - cos(p.yaw) * dz) + sin(pitch) * dy
		return ahead > cos(C.watched) * hypot(dx, dy, dz)
	}
	// The next of them, or null. A new win goes to the front.
	function nextAct() {
		const acts = repertoire()
		if (acts.join() !== known) {
			known = acts.join()
			done = 0
		}
		return acts.length ? acts[done % acts.length] : null
	}

	// `unseen()` says whether its whole kerb is out of your sight. While `busy` you are accepting a Challenge.
	function step(dt, p, unseen = () => false, busy = false) {
		if (!(dt > 0)) return
		const footfalls = floor(stride)
		dt = min(dt, 1 / 30) // as the walk itself does
		age += dt
		const pu = bridge.x - p.x
		// On a return visit you may wake on the west landing, the bridge already in sight.
		if (!last && pu > L / 2) {
			u = L - C.line
			dir = -1
			yaw = PI / 2
		}
		const x = bridge.x - u
		const d = hypot(p.x - x, p.z - z)
		// How you are moving, by where you have been. A portal or a fall is no running.
		const jumpCut = !last || hypot(p.x - last.x, p.z - last.z) > 2
		const prevPu = jumpCut ? pu : bridge.x - last.x
		const pv = jumpCut ? 0 : (last.x - p.x) / dt
		const pw = jumpCut ? 0 : (p.z - last.z) / dt
		last = { x: p.x, z: p.z }
		const speed = hypot(pv, pw)
		// A stop in mid-air isn't one until you are down.
		stillFor = p.grounded && speed < 0.7 ? stillFor + dt : 0
		forwardFor = pv * dir > 1.0 ? forwardFor + dt : 0
		idleFor = speed < 0.7 && p.grounded ? idleFor + dt : 0
		const jumped = wasGrounded && !p.grounded && p.vy > 4
		wasGrounded = p.grounded
		const threw = held !== null && held !== undefined && p.held === null
		held = p.held
		watchedFor = !busy && !threw && idleFor > 0 && eyed(p) ? watchedFor + dt : 0

		const seen = sees(p, d)
		const onBridge =
			abs(p.z - bridge.z) < 1.8 && abs(p.y - bridge.y) < 2 && pu > -1.3 && pu < L + 1.3
		playerOnBridge = onBridge
		awayFor = seen ? 0 : awayFor + dt
		const bearing = atan2(p.x - x, p.z - z)
		const look = clamp(wrap(bearing - yaw), -2.5, 2.5)
		const you = () => along(pu)
		const me = () => along(u)
		const prevMe = me()

		// It keeps to whichever side of you has the room, and only changes over well in front.
		const off = p.z - bridge.z
		if (side * off > 0.45 && (abs(me() - you()) > 1.2 || !onBridge)) side = -side
		const lane = () =>
			clamp(p.z + side * C.lateral, bridge.z - 1.6 + C.margin, bridge.z + 1.6 - C.margin)

		let target = standing
		let blend = 20
		let turn = 12
		let want = yaw

		const drift = (to, rate) => (z += clamp(to - z, -rate * dt, rate * dt))
		const trot = (toU, toZ, pace) => {
			const du = toU - u,
				dz = toZ - z,
				far = hypot(du, dz)
			if (far < 0.05) return true
			const go = min(far, pace * dt)
			u += (du / far) * go
			z += (dz / far) * go
			stride += go / 0.3
			want = atan2(-du, dz)
			target = P.runPose(stride, pace, clamp(wrap(bearing - want), -2.5, 2.5))
			return far - go < 0.05
		}
		const racing = inRace.includes(mode)
		let catCrossed = false

		// Only from the near line. Turning back halfway is not a win at the other end.
		const nearEnd = pu > L / 2 ? -1 : 1
		const approach = min(pu, L - pu)
		const setsOff =
			onBridge && !busy && pv * nearEnd > 1 && approach > -0.6 && approach < C.line + 1.4
		switch (mode) {
			case 'kerb': {
				kerbFor += dt
				// It keeps to the end you would come from, and runs there while you can't see it.
				const mid = nearEnd > 0 ? C.line : finishLine
				const far = abs(u - mid) > 1.2
				const facing = abs(wrap(yaw + PI / 2)) < PI / 2 ? 1 : -1 // +1 walks west
				const goal = far ? sign(mid - u) : abs(u - mid) > 0.5 ? sign(mid - u) : facing
				want = (-goal * PI) / 2
				turn = 5
				const pace = far && unseen() ? C.hurry : 1
				if (pace > 1) yaw = want
				if (abs(wrap(want - yaw)) < 0.5) {
					steps += (dt * pace) / P.kerbStep
					u += (goal * P.kerbStride * pace * dt) / P.kerbStep
				}
				z = bridge.kerb
				y = bridge.kerbTop
				target = P.kerbPose(steps * P.kerbStep)
				const ahead = atan2(-(x - p.x), -(z - p.z))
				const watched = abs(wrap(ahead - p.yaw)) < C.face
				const fresh = !visits || kerbFor > C.settled || d < 6
				if (
					seen &&
					fresh &&
					(onBridge || !minded()) &&
					((d < C.notice && watched) || d < C.close)
				) {
					visits++
					dir = nearEnd
					enter('spot')
					cue('spot')
				}
				break
			}
			case 'spot':
				target = P.spotPose(age, look)
				blend = 34
				if (age > (setsOff ? 0.16 : 0.32)) enter('fall')
				break
			case 'fall': {
				// Always inwards, on to the bridge.
				const k = clamp(age / 0.4)
				z = bridge.kerb + (bridge.z + 0.95 - bridge.kerb) * ease(k)
				y = bridge.y + (bridge.kerbTop - bridge.y) * (1 - k * k) + 0.12 * bump(k)
				target = P.fallPose(age, look, inward())
				blend = 30
				if (k === 1) {
					y = bridge.y
					cue('thump')
					enter('lying')
				}
				break
			}
			case 'lying':
				target = P.lyingPose(age, look, inward())
				if (age > 0.25) {
					side = 1
					enter('adore')
				}
				break
			case 'adore':
				want = bearing
				target = P.adorePose(age, look)
				if (age > 0.45) enter('mark')
				break
			case 'mark': {
				dir = nearEnd
				// Come up on your right, clear of the glove, if there is room.
				if (abs(off) < 0.4) side = -dir
				const lineU = dir > 0 ? C.line : finishLine
				// With you in the way, it goes round by whichever side of you has the room.
				const way = sign(lineU - u)
				const ahead = (pu - u) * way
				const blocked = ahead > -0.9 && ahead < 2 && (lineU - pu) * way > -0.9
				const round = clamp(p.z + (off > 0 ? -1.2 : 1.2), bridge.z - 1.3, bridge.z + 1.3)
				const across = blocked && ahead > 0 && abs(round - z) > 0.2
				if (blocked && abs(lineU - u) > 0.3) trot(across ? u : lineU, round, 2.6)
				else if (trot(lineU, lane(), 2.6)) {
					// Before your first win it practises being you, running furiously on the spot.
					if (!friend() && d < 9) {
						want = bearing
						stride += (dt * speed) / 0.48
						target =
							speed > 0.7
								? P.runPose(stride, speed, look)
								: P.mimicPose(age, look, p.pitch ?? 0, false)
					} else {
						want = heading()
						target = P.markPose(age, look)
					}
				}
				if (awayFor > 1.5 || (age > 25 && d > 6)) enter('home')
				break
			}
			case 'scramble': {
				// Caught off-guard facing the wrong way, or picking itself up after a faceplant.
				want = heading()
				turn = scrambleCaught ? 11 : 18
				stride += dt * 16
				if (scrambleCaught) {
					v = age < C.caught ? 0 : min(1.4, v + 4 * dt)
					if (age > C.caught) setAlong(min(skidLimit, me() + v * dt))
					target = age < C.caught ? P.caughtPose(age, look) : P.scramblePose(stride, look)
					blend = 34
					if (age > C.caught + C.scramble) enter('race')
				} else {
					v = me() - you() > 1.6 ? 0 : min(2.6, v + 10 * dt)
					if (age > 0.08) setAlong(min(skidLimit, me() + v * dt))
					target = age < 0.08 ? P.caughtPose(age, look) : P.scramblePose(stride, look)
					blend = 34
					if (age > C.recover) enter('race')
				}
				break
			}
			case 'race': {
				want = heading()
				const lead = me() - you()
				const near = finishLine - me()
				const cheeky = near < C.beam && lead > 0 && lead < 4.5
				const now = max(0, pv * dir)
				heard += (now - heard) * (1 - exp(-dt * (now < heard ? 2.5 : 24)))
				if (hop) {
					// Committed to its clumsy copy-jump and faceplant: slows in mid-air, stops dead on its chin.
					if (!hop.down) {
						const airPace = max(C.hopPace, min(hop.pace ?? C.hopPace, 5.6))
						v += clamp(airPace - v, -10 * dt, 4 * dt)
						setAlong(min(finishLine, me() + v * dt))
					} else {
						v = max(0, v - 9 * dt)
						setAlong(min(finishLine - 0.05, me() + v * dt))
					}
					drift(lane(), 1.4)
				} else {
					// It can copy a dash, but on foot it can only chase at C.top.
					if (fooled > 0) fooled = max(0, fooled - dt)
					const surging = fooled <= 0 && p.dash > 0 && now > T.speed + 1.5
					const cap = surging ? max(C.top, now + 2) : C.top
					const acc = surging ? 180 : C.accel
					const eager = (surging ? now : heard) + 2.8 * (C.lead + 0.25 * sin(me() * 0.9) - lead)
					const pace = clamp(eager, lead > 3.6 ? 0 : 1.4, cap)
					v += clamp(pace - v, -14 * dt, acc * dt)
					setAlong(min(finishLine, me() + v * dt))
					drift(lane(), 2.4)
					stride += (v * dt) / 0.36
					target = cheeky ? P.beamPose(stride, v, look) : P.runPose(stride, v, 0)
				}
				if (me() >= finishLine && !hop?.down) catCrossed = true
				else if (!hop && (stillFor > C.stopped || pv * dir < -1)) enter('skid')
				break
			}
			case 'skid': {
				// Off you stop. It hears of it late, and it was going rather fast.
				want = heading()
				const past = me() - you()
				const room = skidLimit - me()
				const stopping = (v * v) / (2 * C.brake)
				const braking =
					(age > C.react || past > 3.8) && (past + stopping >= C.overshoot || room < stopping + 0.3)
				if (braking) v = max(0, v - max(C.brake, (v * v) / (2 * max(room, 0.05))) * dt)
				else v = min(C.top, v + C.accel * dt)
				setAlong(min(skidLimit, me() + v * dt))
				drift(lane(), 2.4)
				stride += (v * dt) / 0.36
				target = braking ? P.brakePose(age, look) : P.runPose(stride, v, 0)
				if (forwardFor > C.moving) resume()
				else if (v === 0 && age > C.react && !hop) {
					enter('teeter')
					cue('skid')
				}
				break
			}
			case 'teeter':
				target = P.teeterPose(age)
				blend = 40
				if (forwardFor > C.moving) resume(true)
				else if (age > P.teeterTime + 0.15) {
					steps = 0
					enter('tiptoe')
				}
				break
			case 'tiptoe': {
				const toU = clampAlong(you() + C.beside)
				const du = toU - u,
					dz = lane() - z,
					far = hypot(du, dz)
				want = atan2(-du, dz)
				turn = 9
				const before = floor(steps)
				// It turns round on the spot first, on its toes.
				if (abs(wrap(want - yaw)) < 0.6 || far < 0.5) {
					steps += dt / C.stepTime
					// Each step goes out quickly and is thought about.
					const part = steps % 1
					const pace = (C.step / C.stepTime) * 1.5 * bump(part)
					const go = min(far, pace * dt)
					if (far > 1e-4) {
						u += (du / far) * go
						z += (dz / far) * go
					}
				}
				if (floor(steps) !== before) cue('tiptoe')
				target = P.tiptoePose(steps, clamp(wrap(bearing - yaw), -1.2, 1.2))
				blend = 26
				if (forwardFor > C.moving) resume(true)
				else if (far < 0.06) enter('mimic')
				break
			}
			case 'mimic': {
				want = p.yaw + PI
				turn = 7
				const peep = age % 2.4 > 1.2 && age % 2.4 < 1.75
				if (hopDue === null && !hop) target = P.mimicPose(age, look, p.pitch ?? 0, peep)
				const near = finishLine - me()
				if (forwardFor > C.moving) resume(true)
				else if (near < C.temptation && min(age, idleFor) > C.tempted && !hop && hopDue === null) {
					steps = 0
					enter('tempt')
				} else if (!hop && abs(clampAlong(you() + C.beside) - u) > 1.1) enter('tiptoe')
				else if (near >= C.temptation && !hop && hopDue === null && !jumped) {
					if (min(age, watchedFor) > patience && nextAct()) perform()
				}
				break
			}
			case 'act': {
				// Facing you, for once.
				want = bearing
				turn = 9
				const { cues: noises, time } = impressions[act]
				const t = age - slyTime
				blend = 30
				if (t < 0) target = slyPose(age, look)
				else if (t < time) {
					target = impressions[act].pose(t, wobble)
					target.look += look
					for (const [at, kind] of noises) if (t >= at && t - dt < at) cue(kind)
				} else {
					target = hopefulPose(t - time, look)
					blend = 14
				}
				if (forwardFor > C.moving) resume(true)
				else if (jumped || threw || busy) {
					patience = C.attend
					enter('mimic')
				} else if (abs(clampAlong(you() + C.beside) - u) > 1.1) enter('tiptoe')
				else if (t > time + C.encore) {
					done++
					wobble = -wobble
					// Between times it is you again.
					const acts = known.split(',').length
					patience = done % acts ? C.attend : C.breather
					if (done % acts && watchedFor > 0) perform()
					else enter('mimic')
				}
				break
			}
			case 'tempt': {
				// You aren't using the finish.
				want = heading()
				turn = 8
				if (age > 0.5) {
					steps += dt / (C.stepTime * 1.5)
					const pace = (C.step / C.stepTime) * bump(steps % 1)
					setAlong(me() + pace * dt)
				}
				target = P.tiptoePose(steps, look)
				target.gaze = [0, 0.1]
				target.open = 1.2
				if (forwardFor > C.moving) resume(true)
				else if (me() >= finishLine) catCrossed = true
				break
			}
			case 'won':
			case 'lost': {
				const wonIt = mode === 'won'
				// It runs itself out on the far side before it can take it in.
				const stop = wonIt ? finishLine + 0.6 : rest()
				const goal = dir > 0 ? stop : L - stop
				const place = bridge.z - dir
				if (finish.at === null) {
					if (trot(goal, place, finish.pace)) {
						finish.at = age
						if (wonIt) cue('joy')
					}
					if (wonIt) Object.assign(target, { open: 1.4, brow: 1, arms: [2.7, 2.7], lean: 0 })
					break
				}
				const since = age - finish.at
				if (wonIt) {
					// Once round for joy, then to you.
					want = since < 0.95 ? heading() + 6.6 * since : bearing
					turn = 16
					target = P.wonPose(since, look)
				} else {
					// Thinking itself unwatched, it sits side-on and goes over your steps.
					const { steps } = finish
					want = since < 1.15 ? bearing : bearing + PI * (steps ? 0.3 : 0.8)
					turn = 9
					target = P.lostPose(since, look)
					if (steps) {
						const latest = P.practiceEnds - P.practiceKick - steps.at(-1).at
						if (finish.sat && (eyed(p) || since > latest)) finish.start ??= since + 0.12
						target = P.practicePose(since, look, steps, finish.start ?? Infinity)
					}
					if (since > P.lostSits && !finish.sat) {
						finish.sat = true
						cue('thump')
					}
				}
				blend = 26
				if (since > (wonIt ? P.wonTime : P.lostTime)) enter('puff')
				break
			}
			case 'puff':
				want = bearing
				turn = 6
				target = P.puffPose(age, look)
				if (age > P.puffTime) enter('mark')
				break
			case 'home': {
				if (age < 1.6) {
					// It watches you out of sight.
					want = bearing
					target = P.adorePose(4 + age, look)
					target.y = 0
					break
				}
				const toU = clamp(u, 1.2, L - 1.2)
				if (trot(toU, bridge.z + 1.15, 1.7)) enter('climb')
				else if (seen && d < 6) enter('mark')
				break
			}
			case 'climb': {
				want = pu > L / 2 ? PI / 2 : -PI / 2
				const k = clamp(age / 0.55)
				z = bridge.z + 1.15 + (bridge.kerb - bridge.z - 1.15) * ease(k)
				y = bridge.y + (bridge.kerbTop - bridge.y) * ease(k * 1.6) + 0.16 * bump(k)
				target = P.hopPose(k * 0.5, 0)
				if (k === 1) {
					kerbFor = 0
					enter('kerb')
				}
				break
			}
			// Yours, for as long as it takes to look at it, then thrown back.
			case 'catch':
				want = bearing
				y = caughtFrom === 'kerb' ? bridge.kerbTop : bridge.y
				target = P.wonPose(min(age, 0.24), look)
				blend = 30
				if (age > C.keep) {
					cue('throw')
					enter('threw')
				}
				break
			case 'threw':
				want = bearing
				y = caughtFrom === 'kerb' ? bridge.kerbTop : bridge.y
				target = { ...P.hopPose(clamp(age / 0.35), look), arms: [0.9, 0.9] }
				blend = 34
				if (age > 0.35) {
					const back = caughtFrom === 'kerb' ? 'kerb' : onBridge && stillFor ? 'mimic' : 'mark'
					caughtFrom = null
					enter(back)
				}
				break
			case 'bopped': {
				if (bopped.from === 'kerb') {
					const k = clamp(age / 0.4)
					z = bridge.kerb + (bridge.z + 0.95 - bridge.kerb) * ease(k)
					y = bridge.y + (bridge.kerbTop - bridge.y) * (1 - k * k)
				} else y = bridge.y
				const push = 2.4 * exp(-age * 7)
				u += bopped.u * push * dt
				if (bopped.from !== 'kerb')
					z = clamp(z + bopped.z * push * dt, bridge.z - 1.3, bridge.z + 1.3)
				yaw += bopped.way * 26 * (1 - ease((age - 0.35) / 0.5)) * dt
				want = age > 1.35 ? bearing : yaw
				target = P.boppedPose(age, look)
				blend = 30
				if (age > 0.8 && !bopped.sat) {
					bopped.sat = true
					cue('thump')
				}
				if (age > P.boppedTime) enter(onBridge && stillFor && bopped.racing ? 'mimic' : 'mark')
				break
			}
		}

		// The stopwatch and the photo finish: both line crossings are interpolated, and a pause is safe.
		let prevYou = along(prevPu)
		let curYou = along(pu)
		const fracCross = (line, a, b) => clamp((line - a) / max(1e-6, b - a), 0, 1)

		if (racing) {
			if (jumpCut || busy || !onBridge || (curYou < C.line - 0.5 && pv * dir < -0.5)) {
				v = 0
				enter('mark')
				clearTimer()
			} else {
				if (timer.phase === 'armed') {
					if (prevYou < C.line && curYou >= C.line) {
						timer.phase = 'running'
						timer.elapsed = (1 - fracCross(C.line, prevYou, curYou)) * dt
						cue('tick')
					} else if (curYou >= C.line && prevYou >= C.line) {
						timer.phase = 'running'
						timer.elapsed = 0
					}
				} else if (timer.phase === 'running') {
					timer.elapsed += dt
				}

				const youCrossed = curYou >= finishLine
				if (youCrossed && catCrossed) {
					// Same-frame finish: whoever's interpolated crossing fraction is earlier genuinely won.
					const youFrac = fracCross(finishLine, prevYou, curYou)
					const catFrac = fracCross(finishLine, prevMe, me())
					const youFirst = youFrac < catFrac
					if (timer.phase === 'running') {
						timer.time = max(0.001, timer.elapsed - dt + youFrac * dt)
						timer.phase = 'done'
						timer.won = youFirst
						timer.hold = 0
						cue('tick')
					}
					if (youFirst) lose()
					else win()
				} else if (youCrossed) {
					const youFrac = fracCross(finishLine, prevYou, curYou)
					if (timer.phase === 'running') {
						timer.time = max(0.001, timer.elapsed - dt + youFrac * dt)
						timer.phase = 'done'
						timer.won = true
						timer.hold = 0
						cue('tick')
					}
					lose()
				} else if (catCrossed) {
					if (timer.phase === 'running') timer.lostGrace = LOST_GRACE
					else if (timer.phase === 'armed') clearTimer()
					win()
				}
			}
		} else if (setsOff && canStart.includes(mode)) {
			const ready = mode === 'mark' && nearEnd === dir
			v = heard = fooled = 0
			if (abs(off) < 0.4) side = -nearEnd
			dir = nearEnd
			finish = null
			enter(ready ? 'race' : 'scramble')
			prevYou = along(prevPu)
			curYou = along(pu)
			timer = { phase: 'armed', elapsed: 0, time: null, won: false, hold: 0, lostGrace: 0 }
			if (!jumpCut && prevYou < C.line && curYou >= C.line) {
				timer.phase = 'running'
				timer.elapsed = (1 - fracCross(C.line, prevYou, curYou)) * dt
				cue('tick')
			} else if (curYou >= C.line && curYou < C.line + 1.4) {
				timer.phase = 'running'
				timer.elapsed = 0
			}
		} else {
			if (awayFor > 3 && ['adore', 'puff'].includes(mode)) enter('home')
			// After Copycat beats you, keep timing briefly so crossing right behind him still shows your real time.
			if (timer.phase === 'running') {
				if (mode === 'won' && onBridge && !jumpCut && !busy && timer.lostGrace > 0) {
					timer.elapsed += dt
					timer.lostGrace -= dt
					if (prevYou < finishLine && curYou >= finishLine) {
						const youFrac = fracCross(finishLine, prevYou, curYou)
						timer.time = max(0.001, timer.elapsed - dt + youFrac * dt)
						timer.phase = 'done'
						timer.won = false
						timer.hold = 0
						cue('tick')
					}
				} else clearTimer()
			} else if (timer.phase === 'armed') {
				clearTimer()
			} else if (timer.phase === 'done') {
				timer.hold += dt
				if (timer.hold > DONE_HOLD || jumpCut || busy || d > 18) clearTimer()
			}
		}

		// Your jump, a beat late.
		const copies =
			mode === 'race' || mode === 'mimic' || mode === 'scramble' || (mode === 'mark' && d < 9)
		if (jumped && hopDue === null && !hop && copies) hopDue = C.late
		if (hopDue !== null) {
			hopDue -= dt
			if (!copies && mode !== 'skid') hopDue = null
			else if (hopDue <= 0) {
				hopDue = null
				hop = { age: 0, down: false, standing: mode === 'mimic' || mode === 'mark', pace: v * 0.92 }
				cue('hop')
			}
		}
		let lift = 0
		if (hop) {
			hop.age += dt
			const k = hop.age / C.hop
			if (k < 1) {
				lift = C.hopHeight * 4 * k * (1 - k)
				target = P.hopPose(k, 0)
				blend = 30
			} else {
				if (!hop.down) {
					hop.down = true
					fooled = 3
					v = min(v, 1.4)
					cue('thump')
					if (!hop.standing) cue('skid')
				}
				target = P.splatPose(hop.age - C.hop)
				blend = 45
				if (hop.age > C.hop + C.splat) {
					const wasStanding = hop.standing
					hop = null
					if (mode === 'mimic') age = 0
					else if (!wasStanding) {
						v = 0
						enter('scramble')
					}
				}
			}
		}

		if (
			mode !== 'kerb' &&
			mode !== 'spot' &&
			mode !== 'fall' &&
			mode !== 'climb' &&
			caughtFrom !== 'kerb'
		)
			giveWay(p, pv, dt)
		if (mode !== 'bopped') {
			const swing = wrap(want - yaw)
			yaw = wrap(yaw + swing * (1 - exp(-turn * dt)))
		}
		if (floor(stride) !== footfalls) cue('step')
		const drawn = { ...target, y: target.y + lift }
		// It may be halfway to the floor as somebody else when you set off, so it gets up quickly, not at once.
		dropped = mode === 'act' ? 0 : dropped + dt
		if (mode !== 'act' && dropped < 0.25) blend = min(blend, 11)
		pose = mixPose(pose, drawn, 1 - exp(-blend * dt))

		function perform() {
			act = nextAct()
			enter('act')
		}
		function inward() {
			// Which way is over, seen from its own front: always towards the middle of the bridge.
			return cos(yaw - PI / 2) > 0 ? -1 : 1
		}
		function clampAlong(a) {
			const kept = clamp(a, -1, skidLimit)
			return dir > 0 ? kept : L - kept
		}
		function resume(caught = false) {
			if (hop) {
				// Already committed to a copy-jump or splat; let the race carry on while it finishes landing.
				mode = 'race'
				age = 0
				return
			}
			if (mode === 'skid' && v > 1.5 && !caught) {
				enter('race')
				return
			}
			v = 0
			enter('scramble')
			scrambleCaught = caught
			if (caught) {
				fooled = 3
				cue('spot')
			}
		}
		function win() {
			finish = { at: null, pace: max(3.6, v), sat: false }
			v = 0
			enter('won')
		}
		function lose() {
			finish = { at: null, pace: max(3.6, v), sat: false }
			v = 0
			enter('lost')
		}
	}

	// It is never in your way: come close and it is somewhere else.
	function giveWay(p, pv, dt) {
		const dx = bridge.x - p.x - u,
			dz = p.z - z
		const d = hypot(dx, dz)
		// The faster you come at it, the sooner it moves over.
		const room = T.radius + 0.4 + 0.13 * max(0, -pv * sign(dx || 1))
		if (d >= room || abs(p.y - bridge.y) > 1.4) return
		// Between you and a kerb there may be no room for it, and then it goes round the other way.
		const wide = Math.sqrt(max(0, room * room - dx * dx))
		const to = (way) => clamp(p.z + way * wide, bridge.z - 1.3, bridge.z + 1.3)
		const way = -sign(dz || -side)
		const toZ = abs(to(way) - p.z) > T.radius + 0.25 ? to(way) : to(-way)
		z += clamp(toZ - z, -7 * dt, 7 * dt)
		if (hypot(dx, p.z - z) < T.radius + 0.3) u = clamp(u - sign(dx || -dir) * 4 * dt, -5, L + 3.85)
	}

	// Your ball, from the way it was going. Returns true if it caught it.
	function bop(vx, vz = 0) {
		if (['bopped', 'catch', 'threw', 'fall', 'lying', 'climb'].includes(mode)) return false
		const from = ['kerb', 'spot'].includes(mode) ? 'kerb' : 'floor'
		v = 0
		hop = hopDue = null
		clearTimer()
		if (friend()) {
			caughtFrom = from
			enter('catch')
			cue('hop')
			return true
		}
		const speed = hypot(vx, vz) || 1
		bopped = {
			from,
			racing: inRace.includes(mode),
			u: -vx / speed,
			z: vz / speed,
			way: vx * cos(yaw) > 0 ? 1 : -1,
			sat: false,
		}
		enter('bopped')
		cue('bop')
		return false
	}

	// How you ran as you beat it: as many of your last steps as it has time to go over. It glances at
	// you this once, and if your eyes are on it, it will only sulk.
	function study(steps, p) {
		if (!steps || mode !== 'lost' || eyed(p)) return
		const first = steps.find(({ at }) => steps.at(-1).at - at < 1)
		finish.steps = steps
			.filter(({ at }) => at >= first.at)
			.map(({ left, at }) => ({ left, at: at - first.at }))
	}

	reset()
	return {
		step,
		study,
		bop,
		reset,
		cues,
		get x() {
			return bridge.x - u
		},
		get y() {
			return y
		},
		get z() {
			return z
		},
		get yaw() {
			return yaw
		},
		get mode() {
			return mode
		},
		get pose() {
			return pose
		},
		get act() {
			return mode === 'act' ? act : null
		},
		get dir() {
			return dir
		},
		get u() {
			return u
		},
		get speed() {
			return v
		},
		// Include the last strides after Copycat crosses first, until your watch stops.
		runDirection(p) {
			const pu = bridge.x - p.x
			const near = min(pu, L - pu)
			if (abs(p.z - bridge.z) >= 1.6 || abs(p.y - bridge.y) >= 2 || near < -4.4) return 0
			if (this.racing || timer.phase === 'running') return dir
			// Let runners turn on the landing and take their first steps back to the banner.
			if (near >= C.line + 1.4 || !canStart.includes(mode)) return 0
			return pu < L / 2 ? 1 : -1
		},
		get racing() {
			return inRace.includes(mode) && playerOnBridge
		},
		get timer() {
			return {
				phase: timer.phase,
				elapsed: timer.elapsed,
				time: timer.time,
				won: timer.won,
				atFinish: timer.phase === 'done' && playerOnBridge,
				fading: timer.phase === 'done' && timer.hold > DONE_HOLD - 0.5,
			}
		},
	}
}
