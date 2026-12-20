import { blip, noise, onBus, playSample, sfx } from '../../core/audio.js'

// The court's sounds come from the shipped library: the twins' own breaking glaze for a shattered jar,
// a wooden knock for a catch, the throw from the lane. Facts in, sounds out.
const kept = (name) => `/sfx/kept/${name}.ogg`
const BREAK = [
	kept('warden.tinaja-botijo.fall--glass-heavy-004'),
	kept('ball-hit--impact-glass-heavy-003'),
	kept('ball-hit--impact-glass-heavy-004'),
]
const ARRIVE = kept('warden.tinaja-botijo.arrival--glass-heavy-002')
const POP = kept('warden.espejo.arrival--glass-light-003')
const CATCH = kept('loose.hit--impact-wood-medium-001')
const THROW = kept('loose.shot--game-player-hit-throw-002')
const SPIT = kept('loose.hit--impact-wood-light-002')

// Air through a small mouth: a rising gulp, a wet burst and a hollow skin under tension.
function puffer(kind, spatial, pitch) {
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
function creatureCue(kind, listener, source) {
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
	if (source?.creature === 'puffer') return puffer(kind, spatial, pitch)
	if (kind === 'arrive') {
		// The rim ticks first, then the hollow belly rings as the foot meets the floor.
		playSample(ARRIVE, { spatial, gain: 0.52, rate: 1.86 * pitch })
		blip({ spatial, delay: 0.075, freq: 350 * pitch, slideTo: 265 * pitch, dur: 0.29, gain: 0.22 })
		blip({ spatial, delay: 0.075, freq: 835 * pitch, slideTo: 810 * pitch, dur: 0.17, gain: 0.1 })
	} else if (kind === 'windup') {
		noise({
			spatial,
			from: 720 * pitch,
			to: 1650 * pitch,
			attack: 0.025,
			dur: 0.16,
			gain: 0.18,
			q: 0.45,
		})
	} else playSample(SPIT, { spatial, gain: 0.68, rate: pitch, rateJitter: 0.025 })
}

export function createSounds() {
	let n = 0
	return {
		// Drop the bright court sounds on a knock. Low, sinking notes under the fall,
		// then the little hollow tap of the ball is the first thing back in focus.
		impact() {
			onBus('mine', () => {
				sfx.thud(null, 12, 2)
				blip({ freq: 330, slideTo: 48, dur: 0.38, gain: 0.32 })
				blip({ freq: 123, slideTo: 61, dur: 0.39, gain: 0.24 })
			})
		},
		collapse() {
			onBus('mine', () => {
				sfx.thud(null, 9, 1.45)
				blip({ freq: 108, slideTo: 53, dur: 0.23, gain: 0.26 })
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
			if (kind === 'coil') return creatureCue('windup', listener, source)
			if (kind === 'pin') return sfx.thud(null, 8, 0.8)
			if (kind === 'shatter' && fact.precision) {
				// A precision shot rings out above both clay and scales.
				playSample(POP, { gain: 0.95, rate: 1.55 })
				blip({ freq: 1340, slideTo: 1290, dur: 0.31, gain: 0.17 })
				blip({ freq: 2760, slideTo: 2680, dur: 0.16, gain: 0.085 })
			}
			const fishHit = source?.creature === 'puffer' && (kind === 'crack' || kind === 'shatter')
			if (fishHit || kind === 'arrive' || kind === 'windup' || kind === 'spit') {
				onBus('world', () => creatureCue(kind, listener, source))
			} else if (kind === 'crack') {
				playSample(POP, { gain: 0.55, rate: 0.7 })
				sfx.thud(null, 5, 1.15)
			} else if (kind === 'shatter') {
				playSample(BREAK[0], { gain: 1.1, rateJitter: 0.08 })
				playSample(BREAK[1 + (n++ % 2)], { gain: 0.8, rate: 0.8, rateJitter: 0.1 })
			} else if (kind === 'pop') {
				blip({ freq: 820, slideTo: 120, dur: 0.085, gain: 0.3 })
				playSample(POP, { gain: 0.65, rate: 1.6 })
			} else if (kind === 'catch') {
				sfx.thud(null, 7, 1.4)
				playSample(CATCH, { gain: 0.9, rateJitter: 0.05 })
			} else if (kind === 'throw') playSample(THROW, { gain: 0.8, rateJitter: 0.06 })
			else if (kind === 'knock') sfx.hit()
			else if (kind === 'bounce' && fact.hard) sfx.thud(null, 4, 0.6)
			else if (kind === 'won') sfx.win()
			else if (kind === 'lost') sfx.fall()
			else if (kind === 'grab') sfx.whoosh(null, 0.32)
			// A struck bell rings, higher when it comes on; a plate clicks under the foot; a door grinds in its slot.
			else if (kind === 'lever') playSample(CATCH, { gain: 0.7, rate: fact.on ? 1.3 : 0.9 })
			else if (kind === 'socket') playSample(POP, { gain: 0.6, rate: 1.4 })
			else if (kind === 'strike') {
				const pitch = fact.on ? 1 : 0.75
				blip({ freq: 880 * pitch, slideTo: 860 * pitch, dur: 0.45, gain: 0.16 })
				blip({ freq: 1320 * pitch, slideTo: 1300 * pitch, dur: 0.3, gain: 0.08 })
			} else if (kind === 'plate') {
				blip({ freq: fact.down ? 240 : 300, slideTo: fact.down ? 160 : 360, dur: 0.06, gain: 0.2 })
			} else if (kind === 'door') sfx.thud(null, fact.open ? 2 : 6, 0.9)
		},
	}
}
