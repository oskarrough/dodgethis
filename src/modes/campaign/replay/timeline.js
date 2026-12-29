import { tune } from '../../../core/tune.js'
import { BREAK_HOLD } from '../creatures/blow.js'
import { walkerLists } from '../sim.js'
import { devicesBetween } from '../devices.js'
import T from '../tune.js'
import { findCloseShaves } from './close-shaves.js'

// Campaign replay: one bounded, event-pinned timeline that drives live marks,
// free backward and forward scrubbing and the end-of-round replay.

const EFFECT_WINDOW = 0.55
const BEAT_WINDOW = 5 // longer than any jar waits between a spit and its next warning
const SCRUB_EVENTS = new Set([
	'throw',
	'catch',
	'shatter',
	'crack',
	'pop',
	'spit',
	'knock',
	'pin',
	'arrive',
])

// Stone shows where a ball struck it, and both walls of a bank shot show it. A knock close behind
// another of the same ball's, in time and place, is a rattle and adds nothing. Every knock on stone
// counts here, marked or not: a long rattle keeps to its first mark, and the answer never depends on
// facts older than RATTLE, which may be gone.
const RATTLE = 0.25 // seconds
const RATTLE_REACH = 0.76 // metres, where two of the widest rings only just touch
export function marksStone(facts, i) {
	const f = facts[i]
	if (f.kind !== 'wall' || !f.normal) return false
	for (let j = i - 1; j >= 0 && facts[j].t > f.t - RATTLE; j--) {
		const g = facts[j]
		if (g.kind !== 'wall' || !g.normal || g.ball !== f.ball) continue
		if (Math.hypot(g.x - f.x, g.y - f.y, g.z - f.z) < RATTLE_REACH) return false
	}
	return true
}

function seeded(seed) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

function lerpAngle(a, b, k) {
	return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
}

function hermite(p0, v0, p1, v1, dt, u) {
	const u2 = u * u
	const u3 = u2 * u
	return (
		(2 * u3 - 3 * u2 + 1) * p0 +
		(u3 - 2 * u2 + u) * (v0 * dt) +
		(-2 * u3 + 3 * u2) * p1 +
		(u3 - u2) * (v1 * dt)
	)
}

// Precompute a broken clay jar's 34 shards into exact piecewise-parabolic bounce segments.
// Evaluating any shard at arbitrary `t` (forward, reverse or frozen at 1/32x) is O(1) arithmetic.
function solveShardBurst(fact, spec, seed, architecture, count, chips = false) {
	const rand = seeded(
		(seed ^ Math.imul((fact.jar ?? 0) + 1, 0x9e3779b1) ^ Math.round(fact.t * 10000)) >>> 0,
	)
	const size = spec?.scale ?? 1
	const height = spec?.mouth ?? 1.8 // already in world metres
	const shards = []
	const h = 1 / 120
	for (let i = 0; i < count; i++) {
		const material = i % 5 === 0 ? 1 : 0
		const a = rand() * Math.PI * 2
		const out = 2.5 + rand() * 5
		let x0 = fact.x + Math.cos(a) * 0.5 * size
		let y0 = (fact.y ?? 0) + (0.15 + rand() * 0.8) * height
		let z0 = fact.z + Math.sin(a) * 0.5 * size
		const scale = (0.6 + rand() * 1.4) * size * (chips ? 0.42 : 1)
		let vx = Math.cos(a) * out
		let vy = 2 + rand() * 6
		let vz = Math.sin(a) * out
		if (chips) {
			// A few flakes jump back off the spot the ball struck.
			x0 = fact.x
			y0 = fact.y
			z0 = fact.z
			vx = vx * 0.3 - fact.push.x * 2.6
			vy *= 0.55
			vz = vz * 0.3 - fact.push.z * 2.6
		} else if (fact.push) {
			// The ball goes on through: what it struck is driven out of the far side.
			const drive = 1.5 + rand() * 4.5
			vx = vx * 0.55 + fact.push.x * drive
			vz = vz * 0.55 + fact.push.z * drive
		}
		let sx = rand() * 14 - 7
		let sy = rand() * 14 - 7
		let sz = rand() * 14 - 7
		let rx0 = 0,
			ry0 = 0,
			rz0 = 0
		let t0 = 0
		const segments = []
		let rest = null
		for (let step = 1; step <= 360; step++) {
			const age = step * h
			const tau = age - t0
			const x = x0 + vx * tau
			const z = z0 + vz * tau
			const y = y0 + vy * tau - 8 * tau * tau
			const vyNow = vy - 16 * tau
			const floorY = architecture ? architecture.floor(x, y - vyNow * h, z) : 0
			const landing = Number.isFinite(floorY) ? floorY + 0.04 : -Infinity
			if (y < landing && vyNow <= 0) {
				const rx = rx0 + sx * tau
				const ry = ry0 + sy * tau
				const rz = rz0 + sz * tau
				segments.push({ t0, t1: age, x0, y0, z0, vx, vy, vz, rx0, ry0, rz0, sx, sy, sz })
				if (vyNow < -2) {
					t0 = age
					x0 = x
					y0 = landing
					z0 = z
					vy = vyNow * -0.3
					vx *= 0.5
					vz *= 0.5
					rx0 = rx
					ry0 = ry
					rz0 = rz
					sx *= 0.4
					sy *= 0.4
					sz *= 0.4
				} else {
					rest = { t: age, x, y: landing, z, ry, rx, rz }
					break
				}
			} else if (y < -40) {
				segments.push({ t0, t1: age, x0, y0, z0, vx, vy, vz, rx0, ry0, rz0, sx, sy, sz })
				rest = { t: age, x, y, z, ry: ry0 + sy * tau, rx: 0, rz: 0, hidden: true }
				break
			}
		}
		if (!rest) {
			const age = 3
			const tau = age - t0
			segments.push({ t0, t1: age, x0, y0, z0, vx, vy, vz, rx0, ry0, rz0, sx, sy, sz })
			rest = {
				t: age,
				x: x0 + vx * tau,
				y: Math.max(0.04, y0 + vy * tau - 8 * tau * tau),
				z: z0 + vz * tau,
				ry: ry0 + sy * tau,
				rx: 0,
				rz: 0,
			}
		}
		shards.push({ material, scale, segments, rest })
	}
	return { t: fact.t, jar: fact.jar, shards }
}

export function shardPoseAt(shard, age, out) {
	const { segments, rest } = shard
	if (age >= rest.t) {
		if (rest.hidden) return false
		// Ease the final tip onto the flagstone over 35 ms so micro-scrubbing never snaps flat.
		const settle = Math.min(1, (age - rest.t) / 0.035)
		const keep = 1 - settle * settle * (3 - 2 * settle)
		out.x = rest.x
		out.y = rest.y
		out.z = rest.z
		out.rx = rest.rx * keep
		out.ry = rest.ry
		out.rz = rest.rz * keep
		out.scale = shard.scale
		out.material = shard.material
		return true
	}
	let seg = segments[0]
	for (let i = 0; i < segments.length; i++) {
		if (age <= segments[i].t1 || i === segments.length - 1) {
			seg = segments[i]
			break
		}
	}
	const tau = Math.max(0, age - seg.t0)
	out.x = seg.x0 + seg.vx * tau
	out.y = seg.y0 + seg.vy * tau - 8 * tau * tau
	out.z = seg.z0 + seg.vz * tau
	out.rx = seg.rx0 + seg.sx * tau
	out.ry = seg.ry0 + seg.sy * tau
	out.rz = seg.rz0 + seg.sz * tau
	out.scale = shard.scale
	out.material = shard.material
	return out.y > -38
}

export function createTimeline({ seed = 1, architecture = null, zonesCount = 0 } = {}) {
	let frames = []
	let frameHead = 0
	let facts = []
	let factCursor = 0
	const jarInfo = new Map()
	let realised = null // she sees whom she has been helping, and that lasts
	const zoneWindows = Array.from({ length: zonesCount }, () => [])
	let knockRecord = null
	let closeShaves = [] // found once, when a winning replay begins

	let markers = null
	let marks = []
	let lastLand = -Infinity

	const frameCount = () => frames.length - frameHead
	const frameAtIndex = (i) => frames[frameHead + i]
	function ingestFact(fact, specs) {
		if (fact.kind === 'land') lastLand = fact.t
		if (fact.kind === 'realise') realised = fact
		if (fact.kind === 'mark') {
			marks = [...marks.slice(-3), fact]
		} else if (fact.kind === 'crack') {
			const info = jarInfo.get(fact.jar) ?? { crackedAt: fact.t, brokeAt: Infinity, burst: null }
			info.crackedAt = Math.min(info.crackedAt, fact.t)
			if (fact.push && specs?.[fact.jar]?.id !== 'puffer') {
				info.crack = fact
				const count = Math.round(2 + 6 * fact.square)
				info.chips = solveShardBurst(fact, specs?.[fact.jar], seed, architecture, count, true)
			}
			jarInfo.set(fact.jar, info)
		} else if (fact.kind === 'shatter') {
			const spec = specs?.[fact.jar]
			const info = jarInfo.get(fact.jar) ?? {
				crackedAt: Infinity,
				brokeAt: fact.t,
				burst: null,
			}
			info.brokeAt = fact.t
			info.break = fact
			if (spec?.id !== 'puffer') info.burst = solveShardBurst(fact, spec, seed, architecture, 34)
			jarInfo.set(fact.jar, info)
		} else if (fact.kind === 'arrive') {
			const zIndex = fact.zoneIndex
			if (zIndex !== undefined && zoneWindows[zIndex]) {
				const list = zoneWindows[zIndex]
				const open = list.at(-1)
				if (open && open.end === Infinity) open.end = fact.t
			}
		} else if (fact.kind === 'bounce' && knockRecord && fact.ball === knockRecord.ball) {
			if (knockRecord.bounceAt === null) knockRecord.bounceAt = fact.t
		}
	}

	function updateZoneWindows(zoneDeadlines) {
		for (let i = 0; i < zoneDeadlines.length; i++) {
			const due = zoneDeadlines[i]
			if (!Number.isFinite(due)) continue
			let list = zoneWindows[i]
			if (!list) list = zoneWindows[i] = []
			const last = list.at(-1)
			if (!last || last.end !== Infinity) list.push({ due, end: Infinity })
			else last.due = Math.min(last.due, due)
		}
	}

	function trim(sim) {
		const n = frameCount()
		if (!n) return
		const newest = frames.at(-1).t
		const minT = newest - T.time.horizon
		while (frameCount() > 2 && (frameCount() > T.time.maxFrames || frameAtIndex(1).t < minT)) {
			frameHead++
		}
		if (frameHead >= 1024) {
			frames = frames.slice(frameHead)
			frameHead = 0
		}
		const windowStart = frameAtIndex(0).t
		const removed = sim.trimFactsBefore(windowStart - EFFECT_WINDOW, T.time.maxFacts)
		factCursor -= removed
		return removed
	}

	// Keep one live edge, even if a long failed attempt slides past it. Completed
	// drawings, shard paths and facts are immutable; damage and arrivals are not.
	function checkpoint() {
		const edge = frames.at(-1)
		edge.pinned = true
		const prefix = frames.slice(frameHead)
		const events = facts.slice()
		const known = realised
		const damage = Array.from(jarInfo, ([i, info]) => [i, { ...info }])
		const windows = structuredClone(zoneWindows)
		return function rewind() {
			frames = prefix.slice()
			frameHead = 0
			// The simulation owns this array. Even a click at the same time as
			// the landing belongs to the discarded attempt.
			facts.splice(0, facts.length, ...events)
			factCursor = facts.length
			realised = known
			jarInfo.clear()
			for (const [i, info] of damage) jarInfo.set(i, { ...info })
			zoneWindows.splice(0, zoneWindows.length, ...structuredClone(windows))
			marks = edge.marks
			lastLand = edge.lastLand
			markers = knockRecord = null
			closeShaves = []
		}
	}

	function recordKnock(fact, meta) {
		knockRecord = {
			t: fact.t,
			ball: fact.ball,
			meta,
			bounceAt: null,
		}
	}

	// Keep an exact live edge even between samples. A new drawing can replace the
	// previous edge, never a contact, an arrival or a hand in motion.
	function captureSample(sim, { bob, scale, showArc, hand }) {
		facts = sim.facts
		const fresh = factCursor < facts.length
		while (factCursor < facts.length) ingestFact(facts[factCursor++], sim.jars)
		markers = null
		const raw = sim.frame()
		updateZoneWindows(raw.zones)
		let prev = frames.at(-1)
		const same = prev && prev.t === raw.t
		const pinned = fresh || hand.animating() || (same && prev.pinned)
		if (same || (prev && !prev.pinned)) {
			frames.pop()
			prev = frames.at(-1)
		}
		const dt = prev ? raw.t - prev.t : 0
		const chaseYaw = prev ? lerpAngle(prev.chaseYaw, raw.p[3], 1 - Math.exp(-3 * dt)) : raw.p[3]
		const frame = {
			...raw,
			kept: sim.kept,
			bob,
			scale,
			chaseYaw,
			lastLand,
			marks,
			grounded: sim.player.grounded,
			jumping: sim.player.jumping,
			velocity: { vx: sim.player.vx, vy: sim.player.vy, vz: sim.player.vz },
			pinned:
				pinned ||
				!prev ||
				dt >= T.time.sampleStep ||
				Math.abs(raw.p[3] - prev.p[3]) > 0.004 ||
				Math.abs(raw.p[4] - prev.p[4]) > 0.004,
			catchable: sim.catchable(bob)?.id ?? null,
			arc: !sim.over && showArc ? sim.arc() : [],
			sight: sim.sight?.() ?? null,
		}
		frames.push(frame)
		return trim(sim)
	}

	function recordHand(hand, bob) {
		const latest = frames.at(-1)
		latest.hand = hand.capture(bob)
	}

	// Binary search the last frame with `frame.t <= t`.
	function lowerFrame(t) {
		let lo = 0,
			hi = frameCount() - 1
		if (hi <= 0 || t <= frameAtIndex(0).t) return 0
		if (t >= frameAtIndex(hi).t) return hi
		while (hi - lo > 1) {
			const mid = (lo + hi) >> 1
			if (frameAtIndex(mid).t <= t) lo = mid
			else hi = mid
		}
		return lo
	}

	// Binary search the first fact with `fact.t >= t`.
	function firstFactFrom(t) {
		let lo = 0,
			hi = facts.length
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (facts[mid].t < t) lo = mid + 1
			else hi = mid
		}
		return lo
	}

	function interpolateHand(a, b, k) {
		if (!a && !b) return null
		if (!a || !b || !k) return a ?? b
		const out = new Float32Array(19)
		for (let i = 0; i < 11; i++) out[i] = a[i] + (b[i] - a[i]) * k
		const aBall = a[11] > 1e-4,
			bBall = b[11] > 1e-4
		if (aBall && bBall) {
			for (let i = 11; i <= 14; i++) out[i] = a[i] + (b[i] - a[i]) * k
		} else {
			for (let i = 11; i <= 14; i++) out[i] = a[i]
		}
		out[15] = a[15] > 1e-4 || b[15] > 1e-4 ? a[15] + (b[15] - a[15]) * k : 0
		out[16] = a[16] > 1e-4 || b[16] > 1e-4 ? a[16] + (b[16] - a[16]) * k : 0
		out[17] = a[17] + (b[17] - a[17]) * k
		out[18] = a[18] + (b[18] - a[18]) * k
		return out
	}

	// A dash begins between two samples, so count its age from whichever sample saw it.
	function dashAt(t, a, b) {
		for (const frame of [b, a]) {
			const age = frame.dash ? frame.dash.age + t - frame.t : -1
			if (age >= 0) return { ...frame.dash, age }
		}
		return null
	}

	function zoneDueAt(zoneIndex, t, fallback) {
		const list = zoneWindows[zoneIndex]
		if (!list?.length) return fallback
		for (let i = 0; i < list.length; i++) {
			const w = list[i]
			if (t < w.end) return Number.isFinite(fallback) ? w.due : fallback
		}
		return Infinity
	}

	function knockAt(t, liveKnock = null) {
		if (liveKnock && t === frames.at(-1)?.t) return liveKnock
		if (!knockRecord || t < knockRecord.t) return null
		const elapsed = t - knockRecord.t
		const age = elapsed < 1e-4 ? T.impact * 0.5 : T.impact + elapsed
		const bounce =
			knockRecord.bounceAt !== null && t >= knockRecord.bounceAt
				? T.impact + (knockRecord.bounceAt - knockRecord.t)
				: null
		return {
			...knockRecord.meta,
			age,
			bounce,
		}
	}

	// Closed-form FOV spring kick and deterministic band-limited impact tremor at `t`.
	function cameraImpulseAt(t) {
		const from = firstFactFrom(t - 0.45)
		const total = facts.length
		let fovKick = 0
		let sx = 0,
			sy = 0,
			sz = 0
		const w = Math.sqrt(170)
		for (let i = from; i < total; i++) {
			const f = facts[i]
			if (f.t > t) break
			const tau = t - f.t
			if (f.kind === 'throw' && tau < 0.42) {
				// Matches core/render.js kickFov(0.35) critical spring x(tau) = A * (1 + w*tau) * e^(-w*tau).
				fovKick += 0.35 * tune.camera.fovKick * (1 + w * tau) * Math.exp(-w * tau)
			} else if (tune.output.shake && (f.kind === 'shatter' || f.kind === 'knock') && tau < 0.36) {
				const amp = (f.kind === 'knock' ? 0.6 : f.precision ? 0.55 : 0.42) * 0.16
				const env = amp * Math.exp(-11 * tau) * Math.min(1, tau / 0.008)
				const phase = (f.jar ?? 1) * 2.17 + f.t * 19
				sx += env * Math.sin(103 * tau + phase)
				sy += env * Math.cos(137 * tau + phase * 1.7)
				sz += env * Math.sin(119 * tau + phase * 2.3)
			}
		}
		return { fovKick, shakeX: sx, shakeY: sy, shakeZ: sz }
	}

	function activeEffectsAt(t) {
		const from = firstFactFrom(t - EFFECT_WINDOW)
		const total = facts.length
		const active = []
		const landings = []
		for (let i = from; i < total; i++) {
			const f = facts[i]
			if (f.t > t) break
			const age = t - f.t
			if (f.kind === 'arrive' && age < 0.36) landings.push({ fact: f, progress: age / 0.36 })
			if (
				f.kind === 'crack' ||
				f.kind === 'shatter' ||
				f.kind === 'pop' ||
				f.kind === 'dizzied' ||
				f.kind === 'catch' ||
				f.kind === 'knock' ||
				f.kind === 'spent' ||
				(f.kind === 'bounce' && f.hard) ||
				f.kind === 'land' ||
				f.kind === 'pin' ||
				f.kind === 'dash' ||
				marksStone(facts, i)
			) {
				active.push({ fact: f, age })
			}
		}
		return { active, landings }
	}

	function playerActionAt(t) {
		const from = firstFactFrom(t - 0.45)
		const total = facts.length
		let latest = null
		// A catch goes on settling through the body after a quick throw or dash.
		let caught = null
		for (let i = from; i < total; i++) {
			const f = facts[i]
			if (f.t > t) break
			if (f.kind === 'catch') caught = { age: t - f.t, relativeVelocity: f.relativeVelocity }
			if (f.kind === 'throw' || f.kind === 'catch' || f.kind === 'grab' || f.kind === 'dash')
				latest = { kind: f.kind, age: t - f.t, toss: f.toss }
		}
		return latest && { ...latest, caught }
	}

	// Each jar's latest spit and what became of it, read back from the facts so far.
	function beatsAt(t) {
		const beats = new Map()
		const thrower = new Map()
		for (let i = firstFactFrom(t - BEAT_WINDOW); i < facts.length; i++) {
			const f = facts[i]
			if (f.t > t) break
			if (f.kind === 'spit') {
				beats.set(f.jar, { spitAt: f.t, next: f.next, ball: f.ball })
				thrower.set(f.ball, f.jar)
				continue
			}
			const beat = beats.get(
				f.jar ?? thrower.get(f.kind === 'pop' ? (f.incoming ?? f.ball) : f.ball),
			)
			if (!beat) continue
			if (f.kind === 'miss') Object.assign(beat, { missAt: f.t, side: f.side, missed: f })
			else if (f.kind === 'catch') beat.catchAt = f.t
			else if (f.kind === 'throw' && beat.catchAt !== undefined) beat.throwAt ??= f.t
			else if (f.kind === 'pop') beat.popAt = f.t
			else if (f.kind === 'crack') beat.crackAt = f.t
			else if (f.kind === 'knock') beat.hitAt = f.t
		}
		return beats
	}

	// The last ball each jar swallowed, for as long as it takes to go down.
	function gulpsAt(t) {
		const gulps = new Map()
		for (let i = firstFactFrom(t - 0.6); i < facts.length && facts[i].t <= t; i++)
			if (facts[i].kind === 'gulp') gulps.set(facts[i].jar, facts[i].t)
		return gulps
	}

	// The last bell she rang by mistake, while she still minds, or the ball that has just made her head spin.
	function vexedAt(t) {
		let last
		for (let i = firstFactFrom(t - 2); i < facts.length && facts[i].t <= t; i++)
			if (facts[i].kind === 'vexed' || facts[i].kind === 'dizzied') last = facts[i]
		return last
	}

	function shardsAt(t) {
		const bursts = []
		for (const info of jarInfo.values()) {
			if (info.chips && t >= info.crackedAt)
				bursts.push({ burst: info.chips, age: t - info.crackedAt })
			const age = t - info.brokeAt - BREAK_HOLD
			if (info.burst && age >= 0) bursts.push({ burst: info.burst, age })
		}
		return bursts
	}

	function frameFraction(t, start, span) {
		return span > 1e-7 ? Math.max(0, Math.min(1, (t - start) / span)) : 0
	}

	// The scarf samples a trail of poses without reconstructing the whole court.
	function playerAt(t, out) {
		const i = lowerFrame(t)
		const a = frameAtIndex(i)
		const b = frameAtIndex(i + 1) ?? a
		const k = frameFraction(t, a.t, b.t - a.t)
		out.x = a.p[0] + (b.p[0] - a.p[0]) * k
		out.y = a.p[1] + (b.p[1] - a.p[1]) * k
		out.z = a.p[2] + (b.p[2] - a.p[2]) * k
		out.yaw = lerpAngle(a.p[3], b.p[3], k)
		return out
	}

	function at(requestedT, { liveKnock = null, tail = 0 } = {}) {
		const n = frameCount()
		if (!n) return null
		const start = frameAtIndex(0).t
		const end = frameAtIndex(n - 1).t
		const t = Math.max(start, Math.min(end + tail, requestedT))
		const i = lowerFrame(t)
		const a = frameAtIndex(i)
		const b = i + 1 < n ? frameAtIndex(i + 1) : a
		const span = b.t - a.t
		const k = frameFraction(t, a.t, span)
		const mix = (x, y) => x + (y - x) * k

		const p = [
			mix(a.p[0], b.p[0]),
			mix(a.p[1], b.p[1]),
			mix(a.p[2], b.p[2]),
			lerpAngle(a.p[3], b.p[3], k),
			mix(a.p[4], b.p[4]),
		]
		const bob = mix(a.bob ?? 0, b.bob ?? 0)
		const scale = mix(a.scale ?? 1, b.scale ?? 1)
		const held = a.held

		function glideWeight(from, to) {
			const weight = {}
			for (const key in from) weight[key] = mix(from[key], to[key])
			weight.face = lerpAngle(from.face, to.face, k)
			return weight
		}
		// The left sample owns discrete state until the instant of the next event.
		function actors(from, to) {
			return from?.map((actor, i) => {
				const next = to[i]
				return {
					...actor,
					x: mix(actor.x, next.x),
					z: mix(actor.z, next.z),
					yaw: lerpAngle(actor.yaw, next.yaw, k),
					stride: mix(actor.stride, next.stride),
					...(actor.weight && { weight: glideWeight(actor.weight, next.weight) }),
				}
			})
		}
		// A creature glides between samples by whichever of these its state has.
		function glide(from, to) {
			const pose = { ...from }
			for (const key of ['x', 'y', 'z', 'pitch', 'bank'])
				if (key in from) pose[key] = mix(from[key], to[key])
			if ('yaw' in from) pose.yaw = lerpAngle(from.yaw, to.yaw, k)
			return pose
		}
		const beats = beatsAt(t)
		const gulps = gulpsAt(t)
		const vexed = vexedAt(t)
		const jars = a.jars.map((ja, idx) => {
			// A sentry changes floors on arrival. Don't draw him flying through the stone.
			const jb = b.jars[idx]?.[7] === ja[7] ? b.jars[idx] : ja
			const info = jarInfo.get(idx)
			const brokeAt = info?.brokeAt ?? Infinity
			const crackedAt = info?.crackedAt ?? Infinity
			const alive = t < brokeAt ? 1 : 0
			const cracked = t >= crackedAt
			return [
				alive,
				ja[1] * jb[1] > 0 ? mix(ja[1], jb[1]) : ja[1],
				lerpAngle(ja[2], jb[2], k),
				mix(ja[3], jb[3]),
				mix(ja[4], jb[4]),
				mix(ja[5], jb[5]),
				cracked,
				ja[7],
				brokeAt,
				beats.get(idx),
				alive ? (cracked ? info.crack : undefined) : info.break,
				realised?.jar === idx && realised.t <= t ? realised : undefined,
				gulps.get(idx),
				mix(ja[8], jb[8]),
				vexed?.jar === idx ? vexed : undefined,
			]
		})

		// Balls: Hermite spline across [a, b], or exact parabolic continuation up to contact.
		const balls = []
		for (const ball of a.balls) {
			const id = ball[0]
			if (!span) {
				balls.push(ball)
				continue
			}
			const next = b.balls.find((nb) => nb[0] === id && nb[10] === ball[10] && nb[8] === ball[8])
			if (next && span > 1e-7) {
				balls.push([
					id,
					hermite(ball[1], ball[5], next[1], next[5], span, k),
					hermite(ball[2], ball[6], next[2], next[6], span, k),
					hermite(ball[3], ball[7], next[3], next[7], span, k),
					ball[4],
					mix(ball[5], next[5]),
					mix(ball[6], next[6]),
					mix(ball[7], next[7]),
					ball[8] ?? 0,
					ball[9] ?? T.ballGravity,
					ball[10],
					next[11] <= t ? next[11] : ball[11],
				])
			} else if (!next && span > 1e-7) {
				const tau = t - a.t
				const g = ball[8] ? T.ballGravity : (ball[9] ?? T.ballGravity)
				balls.push([
					id,
					ball[1] + ball[5] * tau,
					ball[2] + ball[6] * tau - 0.5 * g * tau * tau,
					ball[3] + ball[7] * tau,
					ball[4],
					ball[5],
					ball[6] - g * tau,
					ball[7],
					ball[8] ?? 0,
					g,
					ball[10],
					ball[11],
				])
			} else {
				balls.push(ball)
			}
		}

		const zones = (a.zones ?? []).map((fallback, zIdx) => zoneDueAt(zIdx, t, fallback))
		const { active, landings } = activeEffectsAt(t)

		return {
			t,
			p,
			at,
			playerAt,
			closeShaves,
			velocity: {
				vx: mix(a.velocity.vx, b.velocity.vx),
				vy: mix(a.velocity.vy, b.velocity.vy),
				vz: mix(a.velocity.vz, b.velocity.vz),
			},
			chaseYaw: lerpAngle(a.chaseYaw, b.chaseYaw, k),
			landAge: t - a.lastLand,
			grounded: a.grounded,
			jumping: a.jumping,
			dash: dashAt(t, a, b),
			arc: a.arc,
			sight: a.sight,
			catchable: a.catchable,
			bob,
			scale,
			held,
			toothIds: a.toothIds,
			zones,
			jars,
			...walkerLists((list) => actors(a[list], b[list])),
			...Object.fromEntries(a.kept.map((name) => [name, glide(a[name], b[name])])),
			...(a.coats && { coats: a.coats }),
			...(a.mouthfuls && { mouthfuls: a.mouthfuls }),
			balls,
			hand: interpolateHand(a.hand, b.hand, k),
			knock: knockAt(t, liveKnock),
			impulse: cameraImpulseAt(t),
			effects: active,
			landings,
			shards: shardsAt(t),
			marks: a.marks,
			devices: devicesBetween(a.devices, b.devices, k),
			playerAction: playerActionAt(t),
		}
	}

	function timelineMarkers() {
		markers ??= facts.filter((f) => f.t >= frameAtIndex(0).t && SCRUB_EVENTS.has(f.kind))
		return markers
	}

	function nearestMarker(t, direction = 0) {
		const markers = timelineMarkers()
		if (!markers.length) return null
		if (direction < 0) {
			for (let i = markers.length - 1; i >= 0; i--) if (markers[i].t < t - 1e-5) return markers[i]
			return null
		}
		if (direction > 0) {
			for (let i = 0; i < markers.length; i++) if (markers[i].t > t + 1e-5) return markers[i]
			return null
		}
		let best = null,
			bestGap = Infinity
		for (const m of markers) {
			if (m.kind === 'spit' || m.kind === 'crack') continue
			const gap = Math.abs(m.t - t)
			if (gap < bestGap) {
				bestGap = gap
				best = m
			}
		}
		return best
	}

	function eventsBetween(t0, t1) {
		const lo = Math.min(t0, t1)
		const hi = Math.max(t0, t1)
		if (hi - lo < 1e-6) return []
		return timelineMarkers().filter((m) => m.t > lo && m.t <= hi)
	}

	return {
		get start() {
			return frameCount() ? frameAtIndex(0).t : 0
		},
		get end() {
			return frameCount() ? frameAtIndex(frameCount() - 1).t : 0
		},
		get duration() {
			return this.end - this.start
		},
		get length() {
			return frameCount()
		},
		checkpoint,
		recordKnock,
		recallCloseShaves(until, clear) {
			closeShaves = findCloseShaves(frames.slice(frameHead), facts, until, clear)
		},
		captureSample,
		at,
		recordHand,
		forEachSpeed(visit) {
			for (let i = frameHead; i < frames.length; i++) visit(frames[i].t, frames[i].scale)
		},
		timelineMarkers,
		nearestMarker,
		eventsBetween,
	}
}
