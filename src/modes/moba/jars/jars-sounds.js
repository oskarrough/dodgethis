import { blip, noise, onBus, sample, sfx } from '../../../core/audio.js'

// The court's sounds come from the shipped library: the twins' own breaking glaze for a shattered jar,
// a wooden knock for a catch, the throw from the lane. Facts in, sounds out.
const kept = (name) => `/sfx/kept/${name}.ogg`
const BREAK = [
	kept('warden.tinajaBotijo.fall--glass-heavy-004'),
	kept('ballHit--impact-glass-heavy-003'),
	kept('ballHit--impact-glass-heavy-004'),
]
const POP = kept('warden.espejo.arrival--glass-light-003')
const CATCH = kept('loose.hit--impact-wood-medium-001')
const THROW = kept('loose.shot--game-player-hit-throw-002')
const SPIT = kept('loose.hit--impact-wood-light-002')

// Take a fresh bearing at the spit: Kappa may have turned since the jar drew breath.
function warning(kind, listener, source) {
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
		// The same lower register on both cues marks a jar behind her, even in mono.
		if (forward < 0) pitch = 0.72
	}
	if (kind === 'windup') {
		blip({
			spatial,
			freq: 460 * pitch,
			slideTo: 740 * pitch,
			type: 'triangle',
			dur: 0.3,
			gain: 0.12,
		})
		noise({ spatial, from: 1100 * pitch, to: 3200 * pitch, attack: 0.09, dur: 0.24, gain: 0.22 })
	} else sample(SPIT, { spatial, gain: 0.68, rate: pitch, rateJitter: 0.025 })
}

export function createJarSounds() {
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
			sample(SPIT, { gain: 0.78, rate: 1.5 })
		},
		play(fact, listener, source) {
			if (fact.kind === 'crack') {
				sample(POP, { gain: 0.55, rate: 0.7 })
				sfx.thud(null, 5, 1.15)
			} else if (fact.kind === 'shatter') {
				if (fact.precision) {
					// A high ceramic ping with a second, inharmonic partial over the falling pieces.
					sample(POP, { gain: 0.95, rate: 1.55 })
					blip({ freq: 1340, slideTo: 1290, dur: 0.31, gain: 0.17 })
					blip({ freq: 2760, slideTo: 2680, dur: 0.16, gain: 0.085 })
				}
				sample(BREAK[0], { gain: 1.1, rateJitter: 0.08 })
				sample(BREAK[1 + (n++ % 2)], { gain: 0.8, rate: 0.8, rateJitter: 0.1 })
			} else if (fact.kind === 'pop') {
				blip({ freq: 820, slideTo: 120, dur: 0.085, gain: 0.3 })
				sample(POP, { gain: 0.65, rate: 1.6 })
			} else if (fact.kind === 'catch') {
				sfx.thud(null, 7, 1.4)
				sample(CATCH, { gain: 0.9, rateJitter: 0.05 })
			} else if (fact.kind === 'throw') sample(THROW, { gain: 0.8, rateJitter: 0.06 })
			else if (fact.kind === 'windup' || fact.kind === 'spit')
				onBus('world', () => warning(fact.kind, listener, source))
			else if (fact.kind === 'knock') sfx.hit()
			else if (fact.kind === 'bounce' && fact.hard) sfx.thud(null, 4, 0.6)
			else if (fact.kind === 'won') sfx.win()
			else if (fact.kind === 'lost') sfx.fall()
			else if (fact.kind === 'grab') sfx.whoosh(null, 0.32)
		},
	}
}
