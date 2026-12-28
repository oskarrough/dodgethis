import * as THREE from 'three'
import { blip, noise, onBus, playSample, sfx } from '../../core/audio.js'
import { catchForce } from './catch-force.js'
import { playSound } from './sound-uses.js'
import T from './tune.js'
import { roster } from './creatures/roster.js'

// The court's sounds come from the shipped library: the twins' own breaking glaze for a shattered jar,
// a wooden knock for a catch, the throw from the lane. Facts in, sounds out.
const kept = (name) => `/sfx/kept/${name}.ogg`
const BREAK = kept('warden.tinaja-botijo.fall--glass-heavy-004')
const ARRIVE = kept('warden.tinaja-botijo.arrival--glass-heavy-002')
const POP = kept('warden.espejo.arrival--glass-light-003')
const CATCH = kept('loose.hit--impact-wood-medium-001')
const THROW = kept('loose.shot--game-player-hit-throw-002')
const SPIT = kept('loose.hit--impact-wood-light-002')
const BELL = kept('ball-hit--impact-bell-heavy-004')
const TICK_A = kept('tap--tick-004')
const TICK_B = kept('tap--tick-005')
const CLICK_SOFT = kept('tap--click-soft')
const CLICK_IN = kept('tap--click-in')

// How hard a blow was, 0 to 1, from the speed along the surface normal (a throw is 26).
const force = (speed = 12) => Math.max(0, Math.min(1, speed / 24))

// Paving: a dry flat tick and a short stone thud. The first landing tells the most; the
// small bounces after it thin out and sink, so a rolling ball never machine-guns.
// A wall is wood-mid and hollow, with no floor thump under it.
// Where a blow lands for this listener: real 3D distance (ears at the eye), pan from the facing, and
// a gain that falls to true silence at BALL_REACH metres. Null when it is too far to hear.
const BALL_REACH = 36
const voices = new Map(Object.values(roster).map((creature) => [creature.voice, creature]))

function heard(fact, listener) {
	if (!listener || fact.x === undefined) return { pan: 0, gain: 1 }
	const dx = fact.x - listener.x
	const dy = (fact.y ?? 0) - ((listener.y ?? 0) + T.eye)
	const dz = fact.z - listener.z
	const distance = Math.hypot(dx, dy, dz)
	const gain = (1 - Math.min(1, distance / BALL_REACH)) ** 2
	if (gain < 0.003) return null
	const right = dx * Math.cos(listener.yaw ?? 0) - dz * Math.sin(listener.yaw ?? 0)
	return { pan: Math.max(-0.9, Math.min(0.9, (1.15 * right) / Math.max(distance, 1))), gain }
}

function contact(kind, fact, last, listener) {
	const f = force(fact.speed)
	const now = performance.now()
	const gap = now - last.at
	last.at = now
	const spatial = heard(fact, listener)
	if (!spatial) return
	if (kind === 'bounce') {
		if (fact.hard) {
			playSound('ball.bounce', {
				spatial,
				gain: (0.35 + 0.4 * f) / 0.75,
				rate: 0.94 + 0.12 * f,
				rateJitter: 0.04,
				force: f,
			})
		} else if (fact.speed >= 3.5 && gap > 140) {
			playSound('ball.bounce', {
				spatial,
				gain: (0.1 + 0.2 * f) / 0.75,
				rate: 1.12,
				rateJitter: 0.05,
				small: true,
			})
		}
		return
	}
	if (gap < 90) return
	playSound('ball.wall', {
		spatial,
		gain: (0.3 + 0.5 * f) / 0.8,
		rate: 0.92 + 0.1 * f,
		rateJitter: 0.05,
		force: f,
	})
}

// The kiln's pot: a damp, dull pat while the clay is soft, a small porcelain ring once it is fired.
function clayPot(fact, listener) {
	const spatial = heard(fact, listener)
	if (!spatial) return
	const f = force(fact.speed)
	if (fact.fired)
		return playSample(POP, { spatial, gain: 0.15 + 0.3 * f, rate: 1.9, rateJitter: 0.04 })
	playSample(CATCH, { spatial, gain: 0.1 + 0.25 * f, rate: 0.55, rateJitter: 0.05 })
	noise({ spatial, from: 480, to: 160, dur: 0.07, gain: 0.04 + 0.08 * f, q: 0.6 })
}

// Air through a small mouth: a rising gulp, a wet burst and a hollow skin under tension.
function puffer(kind, spatial, pitch, precise) {
	if (kind === 'arrive') {
		blip({ spatial, freq: 330 * pitch, slideTo: 890 * pitch, dur: 0.13, gain: 0.15 })
		blip({ spatial, delay: 0.075, freq: 535 * pitch, slideTo: 1210 * pitch, dur: 0.14, gain: 0.11 })
	} else if (kind === 'windup') {
		noise({
			spatial,
			from: 1450 * pitch,
			to: 2850 * pitch,
			attack: 0.018,
			dur: 0.115,
			gain: 0.14,
			q: 0.5,
		})
	} else if (kind === 'spit') {
		noise({ spatial, from: 3100 * pitch, to: 460 * pitch, dur: 0.14, gain: 0.24, q: 0.5 })
		blip({ spatial, freq: 1140 * pitch, slideTo: 205 * pitch, dur: 0.095, gain: 0.17 })
		blip({ spatial, delay: 0.032, freq: 550 * pitch, slideTo: 1190 * pitch, dur: 0.09, gain: 0.11 })
	} else {
		blip({ spatial, freq: 570 * pitch, slideTo: 105 * pitch, dur: 0.105, gain: 0.22 })
		blip({ spatial, delay: 0.022, freq: 245 * pitch, slideTo: 510 * pitch, dur: 0.16, gain: 0.16 })
		if (kind !== 'shatter') return
		if (precise) {
			// Caught full in the lips: a tight rubber squeal over a deeper pop.
			blip({ spatial, freq: 165 * pitch, slideTo: 52 * pitch, dur: 0.2, gain: 0.3 })
			blip({
				spatial,
				type: 'triangle',
				delay: 0.03,
				freq: 610 * pitch,
				slideTo: 1720 * pitch,
				dur: 0.13,
				gain: 0.17,
			})
		}
		// The lip flaps more slowly as the last of the air escapes.
		for (let i = 0; i < 6; i++) {
			const freq = (460 - 59 * i) * pitch
			blip({
				spatial,
				type: 'sawtooth',
				delay: 0.065 + i * (0.025 + i * 0.003),
				freq,
				slideTo: freq * 0.57,
				dur: 0.095,
				gain: 0.081 - i * 0.008,
			})
		}
	}
}

// Take a fresh bearing at the spit: the player may have turned since the jar drew breath.
function creatureCue(kind, listener, source, precise = false) {
	let spatial
	let pitch = 1
	if (listener && source) {
		const dx = source.x - listener.x
		const dz = source.z - listener.z
		const distance = Math.hypot(dx, dz)
		const sin = Math.sin(listener.yaw)
		const cos = Math.cos(listener.yaw)
		const right = dx * cos - dz * sin
		const forward = -dx * sin - dz * cos
		spatial = {
			pan: Math.max(-0.9, Math.min(0.9, (1.15 * right) / (distance || 1))),
			gain: Math.max(0.55, 1 / (1 + distance / 30)),
		}
		// The lower register marks a jar behind her, even in mono.
		if (forward < 0) pitch = 0.72
	}
	if (kind === 'tick') return playSample(SPIT, { spatial, gain: 0.19, rate: 1.9 * pitch })
	if (kind === 'ratchet') {
		for (let i = 0; i < 4; i++)
			blip({
				spatial,
				type: 'triangle',
				delay: i * 0.047,
				freq: (490 + i * 190) * pitch,
				slideTo: 250 * pitch,
				dur: 0.043,
				gain: 0.18,
			})
		return
	}
	if (kind === 'clack') {
		playSample(CATCH, { spatial, gain: 0.74, rate: 1.65 * pitch })
		return playSample(POP, { spatial, gain: 0.57, rate: 1.85 * pitch })
	}
	if (source?.creature === 'puffer') return puffer(kind, spatial, pitch, precise)
	if (kind === 'arrive') {
		playSound('jar.arrive', { spatial, rate: pitch })
	} else if (kind === 'windup') {
		playSound('creature.windup', { spatial, rate: pitch })
	} else playSound('creature.shot', { spatial, rate: pitch, rateJitter: 0.025 })
}

// A shot you cannot see, on course for you, gets one short air whistle from its side: a thin
// band sweeping down as it passes. Straight-line closest approach on the flat plane, the arc
// only for height. Once per ball, while no part of it is in the live view (walls don't count),
// 0.35 to 1 second of movement-time out. Called after each live frame is posed, so pause, slow
// motion and replay need nothing more.
const WHISTLE_FROM = 1
const WHISTLE_TO = 0.35
const frustum = new THREE.Frustum()
const viewProjection = new THREE.Matrix4()
const sphere = new THREE.Sphere(undefined, T.ballRadius)
function whistle(ball, player) {
	const dx = ball.x - player.x
	const dz = ball.z - player.z
	const flat = ball.vx * ball.vx + ball.vz * ball.vz
	if (flat < 1e-6 || dx * ball.vx + dz * ball.vz >= 0) return false
	const t = -(dx * ball.vx + dz * ball.vz) / flat
	if (t > WHISTLE_FROM || t < WHISTLE_TO) return false
	const px = dx + ball.vx * t
	const pz = dz + ball.vz * t
	if (Math.hypot(px, pz) > T.radius + T.ballRadius + 0.3) return false
	const y = ball.y + ball.vy * t - 0.5 * ball.gravity * t * t
	if (y < player.y - 0.1 || y > player.y + T.height + 0.1) return false
	sphere.center.copy(ball)
	if (frustum.intersectsSphere(sphere)) return false
	const distance = Math.hypot(dx, dz) || 1
	const forward = (-dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)) / distance
	const right = (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / distance
	const pitch = forward < 0 ? 0.75 : 1
	const spatial = { pan: Math.max(-0.9, Math.min(0.9, 1.15 * right)), gain: 1 }
	onBus('world', () => {
		noise({
			spatial,
			from: 2600 * pitch,
			to: 900 * pitch,
			attack: 0.04,
			dur: 0.3,
			gain: 0.2,
			q: 2.2,
		})
		blip({ spatial, freq: 1500 * pitch, slideTo: 620 * pitch, dur: 0.24, gain: 0.05 })
	})
	return true
}

// Living bodies: no glaze and no bell in any of it. The first blow lands full and the creature
// stands; the one that drops it is lower and heavier; a precise one has a deep punch under it.
function bodyHit(fact, listener, source) {
	const { precision, staggered } = fact
	const spatial = { pan: 0.6 * (heard(fact, listener)?.pan ?? 0), gain: 1 }
	const weight = precision ? 1.06 : staggered ? 1 : 0.86
	if (precision) blip({ spatial, freq: 150, slideTo: 46, dur: 0.24, gain: 0.34 })
	if (source?.creature !== 'heron')
		return playSound('snapper.hit', { spatial, rate: weight, rateJitter: 0.05 })
	playSound('heron.hit', { spatial, rate: weight, rateJitter: 0.05 })
	playSound('heron.feathers', {
		spatial,
		gain: precision ? 1 : 0.45,
		rate: weight,
		rateJitter: 0.08,
	})
	// Then what he has to say about it: affront while he stands, a sinking croak as he drops,
	// and a yelp when it caught him in the head.
	playSound('heron.squawk', {
		spatial,
		delay: precision ? 0.07 : 0.12,
		gain: precision ? 1.15 : staggered ? 0.85 : 1,
		rate: precision ? 1.24 : staggered ? 1.04 : 0.8,
		rateJitter: 0.05,
	})
}

export function createSounds() {
	let lastTickAt = 0
	let lastScrubCueAt = 0
	let tickParity = 0
	const last = { at: 0 }
	let warned = new WeakSet()
	let warnedAt = -1
	return {
		// Tactile watchmaker's escapement ticks as the vernier drum turns under your thumb.
		tick({ rate = 1, pan = 0, accent = false } = {}) {
			const now = performance.now()
			if (now - lastTickAt < (accent ? 22 : 34)) return
			lastTickAt = now
			const url = tickParity++ % 2 === 0 ? TICK_A : TICK_B
			onBus('ui', () => {
				playSample(url, {
					gain: accent ? 0.17 : 0.1,
					rate: Math.max(0.7, Math.min(1.55, rate)),
					rateJitter: 0.02,
					spatial: { pan: Math.max(-0.35, Math.min(0.35, pan)), gain: 1 },
				})
			})
		},
		pauseClick() {
			onBus('ui', () => playSample(CLICK_SOFT, { gain: 0.18, rate: 0.96 }))
		},
		lockLive() {
			onBus('ui', () => {
				playSample(CLICK_IN, { gain: 0.22, rate: 1.06 })
				blip({ freq: 587, slideTo: 880, dur: 0.07, gain: 0.045, type: 'triangle' })
			})
		},
		// Quiet directional whisper when scrubbing across a fight event; backward drags invert pitch slides.
		scrubFact(fact, direction = 1, speed = 1) {
			const now = performance.now()
			if (now - lastScrubCueAt < 44) return
			lastScrubCueAt = now
			const reverse = direction < 0
			const rate = Math.max(0.68, Math.min(1.42, 0.88 + Math.min(1.8, speed) * 0.22))
			const soft = speed > 2.4 ? 0.45 : 0.75
			const { kind } = fact
			onBus('world', () => {
				if (kind === 'shatter') {
					playSample(reverse ? POP : BREAK, {
						gain: 0.34 * soft,
						rate: (reverse ? 1.35 : 0.95) * rate,
					})
					if (fact.precision)
						blip({
							freq: reverse ? 1180 : 1420,
							slideTo: reverse ? 1480 : 1220,
							dur: 0.12,
							gain: 0.07 * soft,
						})
				} else if (kind === 'pop' && fact.incoming !== undefined) {
					playSample(POP, { gain: 0.26 * soft, rate: 1.45 * rate })
				} else if (kind === 'pop') {
					playSound(fact.creature === 'heron' ? 'heron.hit' : 'snapper.hit', {
						gain: 0.4 * soft,
						rate: (reverse ? 0.85 : 1) * rate,
					})
				} else if (kind === 'catch') {
					playSample(CATCH, { gain: 0.36 * soft, rate: (reverse ? 0.88 : 1.04) * rate })
				} else if (kind === 'throw') {
					playSample(THROW, { gain: 0.32 * soft, rate: (reverse ? 0.82 : 1.02) * rate })
				} else if (kind === 'spit') {
					playSample(SPIT, { gain: 0.25 * soft, rate: (reverse ? 1.2 : 0.96) * rate })
				} else if (kind === 'crack') {
					playSample(POP, { gain: 0.22 * soft, rate: 0.76 * rate })
				} else if (kind === 'knock') {
					blip({
						freq: reverse ? 58 : 260,
						slideTo: reverse ? 260 : 58,
						dur: 0.14,
						gain: 0.14 * soft,
					})
				} else if (kind === 'arrive') {
					playSample(ARRIVE, { gain: 0.2 * soft, rate: 1.6 * rate })
				}
			})
		},
		// Live play only. One whistle per ball and at most one per half second.
		warn(sim, camera) {
			// Time running backwards means a retry or a checkpoint rewind: forget the old attempt.
			if (sim.t < warnedAt) {
				warnedAt = -1
				warned = new WeakSet()
			}
			if (sim.over || sim.t - warnedAt < 0.5) return
			// The frame just posed the lens; its matrices otherwise wait for the renderer.
			camera.updateMatrixWorld()
			frustum.setFromProjectionMatrix(
				viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
				camera.coordinateSystem,
				camera.reversedDepth,
			)
			for (const ball of sim.balls) {
				if (ball.owner !== 'jar' || ball.bounced || ball.gone || warned.has(ball)) continue
				if (!whistle(ball, sim.player)) continue
				warned.add(ball)
				warnedAt = sim.t
				return
			}
		},
		// Drop the bright court sounds on a knock. Low, sinking notes under the fall,
		// then the little hollow tap of the ball is the first thing back in focus.
		impact() {
			onBus('mine', () => {
				sfx.thud(null, 12, 2)
				blip({ freq: 330, slideTo: 48, dur: 0.38, gain: 0.32 })
				blip({ freq: 123, slideTo: 61, dur: 0.39, gain: 0.24 })
			})
		},
		cheer: () => playSound('glove.cheer'),
		collapse() {
			onBus('mine', () => {
				sfx.thud(null, 9, 1.45)
				blip({ freq: 108, slideTo: 53, dur: 0.23, gain: 0.26 })
			})
		},
		// A shot went by your ear. In slowed time it goes by lower and longer.
		closeCall({ side, closeness }, scale) {
			onBus('mine', () =>
				playSound('ball.near-miss', {
					spatial: { pan: 0.85 * side, gain: 1 },
					gain: 0.6 + 0.4 * closeness,
					rate: 0.72 + 0.28 * Math.min(1, scale),
					rateJitter: 0.05,
				}),
			)
		},
		// The flock calls together before its fight, the nearest first.
		rally(birds, listener) {
			onBus('world', () => {
				for (const [i, at] of birds.entries()) {
					const { pan } = heard(at, listener) ?? { pan: 0 }
					playSound('heron.squawk', {
						spatial: { pan, gain: 1 },
						delay: 0.05 * i,
						gain: 0.8 - 0.12 * i,
						rate: [1, 1.18, 0.88, 1.32][i % 4],
						rateJitter: 0.04,
					})
				}
			})
		},
		// You walked out of a fight: a breath let go, and the Heron has the last word behind you.
		walkedOut({ x, y, z }, listener) {
			const { pan } = heard({ x, y, z }, listener) ?? { pan: 0 }
			onBus('world', () => {
				sfx.whoosh(null, 0.5)
				blip({ type: 'triangle', freq: 392, slideTo: 294, dur: 0.5, gain: 0.1 })
				playSound('heron.squawk', {
					spatial: { pan, gain: 1 },
					delay: 0.45,
					gain: 0.45,
					rate: 0.92,
					rateJitter: 0.04,
				})
			})
		},
		hop() {
			blip({ freq: 590, slideTo: 290, dur: 0.12, gain: 0.18 })
			playSample(SPIT, { gain: 0.78, rate: 1.5 })
		},
		play(fact, listener, source) {
			const { kind } = fact
			if (kind === 'tick' || kind === 'ratchet' || kind === 'clack')
				return onBus('world', () => creatureCue(kind, listener, source))
			const creature = voices.get(kind)
			if (creature) {
				const from = heard(fact, listener)
				if (creature.distant && !from) return
				const spatial = creature.distant ? from : { pan: from?.pan ?? 0, gain: 1 }
				if (fact.loud !== undefined) spatial.gain *= fact.loud
				return onBus('world', () => playSound(`${kind}.${fact.act}`, { spatial, ...creature.how }))
			}
			if (kind === 'gulp') {
				const spatial = { pan: heard(source ?? fact, listener)?.pan ?? 0, gain: 1 }
				return onBus('world', () => playSound('tinaja.gulp', { spatial }))
			}
			if (kind === 'coil') return creatureCue('windup', listener, source)
			// The knock of her foot comes from her side, for someone looking elsewhere.
			if (kind === 'leap' || kind === 'dizzied')
				return onBus('world', () => creatureCue('arrive', listener, source ?? fact))
			if (kind === 'pin') return sfx.thud(null, 8, 0.8)
			if (kind === 'shatter' && fact.precision && source?.creature !== 'puffer') {
				// A precision shot rings out above the clay.
				playSample(POP, { gain: 0.95, rate: 1.55 })
				blip({ freq: 1340, slideTo: 1290, dur: 0.31, gain: 0.17 })
				blip({ freq: 2760, slideTo: 2680, dur: 0.16, gain: 0.085 })
			}
			const fishHit = source?.creature === 'puffer' && (kind === 'crack' || kind === 'shatter')
			if (fishHit || kind === 'arrive' || kind === 'windup' || kind === 'spit') {
				onBus('world', () => creatureCue(kind, listener, source, fact.precision))
			} else if (source?.creature === 'gaban' && (kind === 'crack' || kind === 'shatter')) {
				playSound(kind === 'crack' ? 'gaban.hit' : 'gaban.beaten')
			} else if (kind === 'crack') {
				const { square = 1 } = fact
				playSound('jar.crack', {
					gain: (0.35 + 0.25 * square) / 0.6,
					rate: 1.12 - 0.12 * square,
					square,
				})
			} else if (kind === 'shatter') {
				playSound('jar.shatter', { rateJitter: 0.05 })
			} else if (kind === 'pop') {
				if (fact.incoming === undefined)
					return onBus('world', () => bodyHit(fact, listener, source))
				// Two balls meeting in the air: glaze on glaze.
				blip({ freq: 820, slideTo: 120, dur: 0.085, gain: 0.3 })
				playSample(POP, { gain: 0.65, rate: 1.6 })
			} else if (kind === 'catch') {
				// A soft scoop is quieter and duller; a full shove keeps the wooden knock.
				// A jar's flat shot met standing (about 0.65) already knocks as hard as it ever did.
				// A catch with no flight to judge (the sound board) is the ordinary hard one.
				const f = fact.relativeVelocity ? Math.min(1, catchForce(fact.relativeVelocity) / 0.65) : 1
				playSound('glove.catch', {
					gain: (0.35 + 0.55 * f) / 0.9,
					rate: 0.9 + 0.1 * f,
					rateJitter: 0.05,
					force: f,
				})
			} else if (kind === 'call') {
				// A called ball only pats the leather, far under a catch.
				playSound('glove.call', { rateJitter: 0.03 })
			} else if (kind === 'land') playSound('you.land', { rateJitter: 0.06 })
			else if (kind === 'footing') {
				const spatial = fact.foe ? heard(fact, listener) : undefined
				if (!fact.foe || spatial) playSound(`floor.${fact.floor}`, { spatial, rateJitter: 0.05 })
			} else if (kind === 'throw')
				playSound('ball.throw', { gain: fact.toss ? 0.35 : 1, rateJitter: 0.06 })
			else if (kind === 'knock') sfx.hit()
			else if (kind === 'bump') playSound('snapper.bump', { rateJitter: 0.05 })
			else if (kind === 'pot') onBus('world', () => clayPot(fact, listener))
			else if (kind === 'bounce' || kind === 'wall') {
				// A pot speaks for itself, with no stone under it.
				if (fact.pot === undefined) contact(kind, fact, last, listener)
			} else if (kind === 'won') playSound('level.won')
			else if (kind === 'lost') playSound(fact.fell ? 'you.fall' : 'level.lost')
			else if (kind === 'grab') sfx.whoosh(null, 0.32)
			// A struck bell rings, higher when it comes on; a plate clicks under the foot; a door grinds in its slot.
			else if (kind === 'lever') playSample(CATCH, { gain: 0.7, rate: fact.on ? 1.3 : 0.9 })
			else if (kind === 'socket') playSample(POP, { gain: 0.6, rate: 1.4 })
			else if (kind === 'strike') {
				const pitch = fact.on ? 1 : 0.75
				// A struck bell is the one real bronze here: the library bell, a step lower when it goes off.
				playSample(BELL, { gain: 0.8, rate: pitch })
				blip({ freq: 880 * pitch, slideTo: 860 * pitch, dur: 0.45, gain: 0.16 })
				blip({ freq: 1320 * pitch, slideTo: 1300 * pitch, dur: 0.3, gain: 0.08 })
			} else if (kind === 'chime') {
				// A bell that calls for you: the same bronze, soft, from where it hangs.
				const spatial = heard(fact, listener)
				if (spatial) playSample(BELL, { spatial, gain: 0.4, rate: 1.25 })
			} else if (kind === 'plate') {
				blip({ freq: fact.down ? 240 : 300, slideTo: fact.down ? 160 : 360, dur: 0.06, gain: 0.2 })
			} else if (kind === 'door') sfx.thud(null, fact.open ? 2 : 6, 0.9)
		},
	}
}
