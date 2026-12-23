import { blip, onBus, playSample } from '../../../core/audio.js'
import T from '../tune.js'
import { mirrorGlassFor } from './mirror-glass.js'

// Espejo's trick on the dormant Mirrors glass: a direct throw into either unlit arch is swallowed
// by the quicksilver, swells inside the glass for one readable beat, and comes back as the same
// ball — aimed where you stood when the glass committed, slow enough to sidestep or catch.
// When the crossing's portal is active, the tear sits ahead of the glass and takes the ball first.

const FLOOR_Y = 0.002 // matches mirror-pair.js paving top
const HOLD = 0.65 // real seconds the glass holds the ball before throwing it back
const LOCK = 0.48 // seconds into the hold when the reflection commits its aim
const CATCH_WAVE = 0.42 // seconds for the catch ripple to cross the pane
const RECOIL_WAVE = 0.34 // seconds for the exit ripple to fade after release
const RECALL_WAVE = 0.24 // seconds for the glass to settle when a ball is called home
const WINK = 1.65 // real seconds from the first glints to the silver settling
const RETURN_SPEED = 10 // m/s across the terrace, giving time to sidestep or catch
const PUSH_GROUND = 4.6 // m/s shove if an undodged, uncaught return hits you
const PUSH_AIR = 2.6
const FACING = 0.5 // cosine: a return from within 60 degrees of your gaze makes the glove flinch
const AUDIO_REACH = 36 // metres; matches sounds.js BALL_REACH

const GLASS_CATCH = '/sfx/kept/warden.espejo.arrival--glass-light-003.ogg'
const GLASS_HEAVY = '/sfx/kept/warden.espejo.fall--glass-heavy-003.ogg'
const THROW_SFX = '/sfx/kept/loose.shot--game-player-hit-throw-002.ogg'
const BONK_SFX = '/sfx/kept/loose.hit--impact-wood-medium-001.ogg'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

function spatialAt(at, player) {
	if (!player) return { pan: 0, gain: 1 }
	const dx = at.x - player.x
	const dy = at.y - (player.y + T.eye)
	const dz = at.z - player.z
	const distance = Math.hypot(dx, dy, dz)
	const gain = (1 - Math.min(1, distance / AUDIO_REACH)) ** 2
	if (gain < 0.003) return null
	const right = dx * Math.cos(player.yaw ?? 0) - dz * Math.sin(player.yaw ?? 0)
	return { pan: clamp((1.15 * right) / Math.max(distance, 1), -0.9, 0.9), gain }
}

function playCue(kind, at, player) {
	const spatial = spatialAt(at, player)
	if (!spatial) return
	onBus('world', () => {
		if (kind === 'catch') {
			playSample(GLASS_CATCH, { spatial, gain: 0.65, rate: 1.05, rateJitter: 0.03 })
			blip({ spatial, freq: 620, slideTo: 940, dur: 0.14, gain: 0.08 })
		} else if (kind === 'lock') {
			blip({ spatial, freq: 1320, slideTo: 1520, dur: 0.06, gain: 0.09 })
		} else if (kind === 'send') {
			playSample(GLASS_CATCH, { spatial, gain: 0.72, rate: 1.45, rateJitter: 0.03 })
			playSample(THROW_SFX, { spatial, gain: 0.65, rate: 1.12, rateJitter: 0.04 })
		} else if (kind === 'recall') {
			blip({ spatial, freq: 820, slideTo: 480, dur: 0.09, gain: 0.07 })
		} else if (kind === 'bonk') {
			playSample(BONK_SFX, { spatial, gain: 0.85, rate: 0.86, rateJitter: 0.04 })
			playSample(GLASS_HEAVY, { spatial, gain: 0.34, rate: 1.35, rateJitter: 0.04 })
		}
	})
}

function archEdge(arch, y, z) {
	const dz = z - arch.z
	const above = Math.max(0, y - arch.spring)
	return Math.min(y - FLOOR_Y, arch.radius - Math.hypot(dz, above))
}

function clampInside(arch, y, z, margin) {
	const safeY = clamp(y, FLOOR_Y + margin, arch.spring + arch.radius - margin)
	const above = Math.max(0, safeY - arch.spring)
	const maxDz = Math.sqrt(Math.max(0, (arch.radius - margin) ** 2 - above * above))
	const safeZ = arch.z + clamp(z - arch.z, -maxDz, maxDz)
	return { y: safeY, z: safeZ }
}

function touchesPlayer(ball, player) {
	const cy = clamp(ball.y, player.y + 0.1, player.y + T.height)
	return Math.hypot(ball.x - player.x, ball.y - cy, ball.z - player.z) < T.radius + T.ballRadius
}

export function createMirrorEcho(archipelago, viewRoot) {
	const mirrors = archipelago.islands.find((island) => island.mirrorArches)
	const panes = mirrorGlassFor(viewRoot)
	const arches = (mirrors?.mirrorArches ?? []).map((arch) => {
		const side = Math.sign(arch.x)
		const [, , radius, spring] = arch.openings[0]
		const glassX = arch.x - side * (arch.d / 2)
		const frontX = arch.x + side * (arch.d / 2)
		return {
			side,
			z: arch.z,
			radius,
			spring,
			glassX,
			frontX,
			parkX: glassX + side * (T.ballRadius + 0.02),
			pane: panes.find((p) => p.side === side && Math.abs(p.z - arch.z) < 0.05) ?? null,
		}
	})

	const direct = new Set()
	const waves = new Map()
	let held = null
	let returning = null
	let wink = null
	let bonked = false // a return you were facing has just hit you, and the glove hasn't heard

	function clearPanes() {
		for (const arch of arches) arch.pane?.setEcho(0)
	}

	function parkBall(arch, ball, y, z) {
		ball.x = arch.parkX
		ball.y = y
		ball.z = z
		ball.vx = 0
		ball.vy = 0
		ball.vz = 0
		ball.gravity = 0
		ball.bounced = false
		ball.toss = false
		ball.rest = 0
	}

	function computeAim(arch, player) {
		const outDist = (player.x - arch.parkX) * arch.side
		if (outDist <= 0.35) {
			return { x: arch.parkX + arch.side * 4.5, y: 0.95, z: arch.z }
		}
		return { x: player.x, y: player.y + T.eye - 0.16, z: player.z }
	}

	function launchBall(entry, sim) {
		const { arch, ball, curY, curZ } = entry
		const target = entry.target ?? computeAim(arch, sim.player)
		const margin = T.ballRadius + 0.06
		let dx = target.x - arch.parkX
		if (dx * arch.side < 0.6) dx = arch.side * 0.6
		let dz = target.z - curZ
		const dy = target.y - curY

		// Keep the exit ray clear of the porcelain arch jambs at the front face.
		const s = (arch.frontX - arch.parkX) / dx
		if (s > 0 && s < 1) {
			const maxZ = arch.radius - margin
			const zFront = clamp(curZ + dz * s, arch.z - maxZ, arch.z + maxZ)
			dz = (zFront - curZ) / s
		}

		const horiz = Math.hypot(dx, dz)
		const time = clamp(horiz / RETURN_SPEED, 0.14, 1.35)
		const vx = dx / time
		const vz = dz / time
		let vy = dy / time + 0.5 * T.ballGravity * time

		// Keep the loft clear of the semicircular arch crown and paving lip at the front face.
		const tFront = (arch.frontX - arch.parkX) / vx
		if (tFront > 0 && tFront < time) {
			const zAtFront = curZ + vz * tFront
			const crown = Math.sqrt(Math.max(0, (arch.radius - margin) ** 2 - (zAtFront - arch.z) ** 2))
			const maxY = arch.spring + crown
			const minY = FLOOR_Y + margin
			const yAtFront = curY + vy * tFront - 0.5 * T.ballGravity * tFront * tFront
			if (yAtFront > maxY) vy -= (yAtFront - maxY) / tFront
			else if (yAtFront < minY) vy += (minY - yAtFront) / tFront
		}

		ball.x = arch.parkX
		ball.y = curY
		ball.z = curZ
		ball.vx = vx
		ball.vy = vy
		ball.vz = vz
		ball.owner = 'you'
		ball.bounced = true
		ball.toss = false
		ball.gravity = T.ballGravity
		ball.rest = 0
		ball.releasedAt = sim.t

		returning = { ball, arch, launchedAt: sim.t }
		waves.set(arch, { age: 0, duration: RECOIL_WAVE, mode: 2, y: curY, z: curZ })
		playCue('send', { x: arch.glassX, y: curY, z: curZ }, sim.player)
	}

	function bonkPlayer(ball, player) {
		const flat = Math.hypot(ball.vx, ball.vz) || 1
		const hx = ball.vx / flat
		const hz = ball.vz / flat
		bonked = hx * Math.sin(player.yaw) + hz * Math.cos(player.yaw) > FACING
		const push = player.grounded ? PUSH_GROUND : PUSH_AIR
		player.vx += hx * push
		player.vz += hz * push
		// Reverse the ball from its contact point without forcing it into nearby stone.
		ball.vx = -ball.vx * 0.32 + hz * 1.1
		ball.vz = -ball.vz * 0.32 - hx * 1.1
		ball.vy = Math.max(2.3, Math.abs(ball.vy) * 0.35 + 2.1)
		ball.rest = 0
		playCue('bonk', ball, player)
	}

	return {
		reset() {
			direct.clear()
			waves.clear()
			held = null
			returning = null
			wink = null
			bonked = false
			clearPanes()
		},

		// True once for each bonk you saw coming.
		takeBonk() {
			const was = bonked
			bonked = false
			return was
		},

		beforeSim(sim) {
			direct.clear()
			if (!arches.length) return
			if (sim.player.held !== null) direct.add(sim.player.held)
			for (const ball of sim.balls) {
				if (ball.gone || ball.owner !== 'you' || ball.bounced) continue
				if (held?.ball === ball) continue
				direct.add(ball.id)
			}
		},

		afterSim(sim, dt, portalActive) {
			if (!arches.length) return

			if (wink && (portalActive || sim.player.held !== wink.ball)) wink = null

			// If the crossing wakes while a ball sits in the glass, pop it safely back into play.
			if (held && portalActive) {
				const { arch, ball, curY, curZ } = held
				if (!ball.gone && ball.owner === 'you' && sim.balls.includes(ball)) {
					ball.x = arch.parkX
					ball.y = curY
					ball.z = curZ
					ball.vx = arch.side * 3.5
					ball.vy = 1.6
					ball.vz = 0
					ball.bounced = true
					ball.gravity = T.ballGravity
					ball.rest = 0
				}
				waves.set(arch, { age: 0, duration: RECALL_WAVE, mode: -1, y: curY, z: curZ })
				held = null
			}

			// Recall (or any external removal) clears the trapped ball immediately.
			if (held) {
				const { arch, ball, curY, curZ } = held
				if (ball.gone || ball.owner !== 'you' || !sim.balls.includes(ball)) {
					waves.set(arch, { age: 0, duration: RECALL_WAVE, mode: -1, y: curY, z: curZ })
					playCue('recall', { x: arch.glassX, y: curY, z: curZ }, sim.player)
					held = null
				}
			}

			// Catch a direct thrown ball striking a dormant pane from the front.
			if (!held && !portalActive && direct.size) {
				for (let i = sim.facts.length - 1; i >= 0; i--) {
					const fact = sim.facts[i]
					if (fact.kind !== 'wall' || !direct.has(fact.ball)) continue
					const ball = sim.balls.find((b) => b.id === fact.ball && b.owner === 'you' && !b.gone)
					if (!ball) continue
					const arch = arches.find(
						(a) =>
							Math.abs(fact.x - a.glassX) < 0.045 &&
							Math.sign(ball.vx) === a.side &&
							archEdge(a, fact.y, fact.z) >= 0.02,
					)
					if (!arch) continue
					sim.facts.splice(i, 1)
					const safe = clampInside(arch, fact.y, fact.z, T.ballRadius + 0.06)
					parkBall(arch, ball, safe.y, safe.z)
					held = {
						arch,
						ball,
						age: 0,
						hitY: safe.y,
						hitZ: safe.z,
						curY: safe.y,
						curZ: safe.z,
						target: computeAim(arch, sim.player),
						locked: false,
					}
					returning = null
					waves.delete(arch)
					playCue('catch', { x: arch.glassX, y: safe.y, z: safe.z }, sim.player)
					break
				}
			}

			// Hold the ball for one beat, track lightly until aim locks, then send it back.
			if (held && dt > 0) {
				const { arch, ball } = held
				held.age += dt
				if (held.age < LOCK) {
					const aim = computeAim(arch, sim.player)
					held.target = aim
					const wantY = held.hitY + clamp((aim.y - held.hitY) * 0.18, -0.25, 0.25)
					const wantZ = held.hitZ + clamp((aim.z - held.hitZ) * 0.22, -0.32, 0.32)
					const safe = clampInside(arch, wantY, wantZ, T.ballRadius + 0.08)
					const k = 1 - Math.exp(-dt * 8)
					held.curY += (safe.y - held.curY) * k
					held.curZ += (safe.z - held.curZ) * k
				} else if (!held.locked) {
					held.locked = true
					playCue('lock', { x: arch.glassX, y: held.curY, z: held.curZ }, sim.player)
				}
				parkBall(arch, ball, held.curY, held.curZ)
				if (held.age >= HOLD) {
					const launching = held
					held = null
					launchBall(launching, sim)
				}
			}

			// Track the returning ball until it is caught, recalled, bounces, or hits the player.
			if (returning) {
				const { arch, ball, launchedAt } = returning
				const struck = sim.facts.find(
					(f) =>
						f.ball === ball.id &&
						f.t >= launchedAt &&
						(f.kind === 'wall' ||
							f.kind === 'bounce' ||
							f.kind === 'strike' ||
							f.kind === 'socket' ||
							f.kind === 'catch'),
				)
				// A call puts a different ball in the glove. Even a soft deflection can turn
				// this one without leaving a mark on the stone.
				if (
					struck?.kind === 'catch' &&
					sim.player.held === ball.id &&
					!(ball.turnedAt > launchedAt) &&
					!portalActive
				) {
					wink = { arch, ball: ball.id, age: 0 }
				}
				if (ball.gone || ball.owner !== 'you' || !sim.balls.includes(ball) || struck) {
					returning = null
				} else if (dt > 0 && touchesPlayer(ball, sim.player)) {
					bonkPlayer(ball, sim.player)
					returning = null
				}
			}
		},

		// Hide the 3D sphere while the glass shader draws it submerged inside the pane.
		hideHeld(slice) {
			if (!held) return slice
			const id = held.ball.id
			return { ...slice, balls: slice.balls.filter((b) => b[0] !== id) }
		},

		draw(dt) {
			if (!arches.length) return
			if (wink) {
				wink.age += dt
				if (wink.age >= WINK) wink = null
			}
			for (const [arch, wave] of waves) {
				wave.age += dt
				if (wave.age >= wave.duration) waves.delete(arch)
			}
			for (const arch of arches) {
				if (!arch.pane) continue
				if (held?.arch === arch) {
					const holdU = clamp(held.age / HOLD, 0, 1)
					const waveU = clamp(held.age / CATCH_WAVE, 0, 1)
					arch.pane.setEcho(1, held.curY, held.curZ, holdU, waveU < 1 ? waveU : 0)
					continue
				}
				const wave = waves.get(arch)
				arch.pane.setEcho(
					wave?.mode ?? 0,
					wave?.y,
					wave?.z,
					0,
					wave ? wave.age / wave.duration : 0,
					wink?.arch === arch ? wink.age / WINK : 0,
				)
			}
		},
	}
}
