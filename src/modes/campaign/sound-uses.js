import * as audio from '../../core/audio.js'

/**
 * A sound Oskar can swap in Studio → Sound: what makes it, when you hear it, and the built-in sound that plays when
 * no file is picked for it (src/core/sfx/kept.json) or the picked one won't load. It gets the gain with the distance in it, and `how` with the rest: `spatial`
 * for the pan, `rate`, `delay`.
 * @typedef {{ source: string, about: string, play: (a: typeof audio, point: any, gain: number, how?: any) => void, bus: string }} Sound
 * @returns {Sound}
 */
export const sound = (source, about, play, bus = 'world') => ({ source, about, play, bus })

// One line per sound. Its id is `<what makes it>.<what happens>`, never a mode's name:
// 'heron.hit': sound('Heron', 'A ball thumps into a Heron', (a, point, gain) => a.sfx.thud(point, 9, 3 * gain)),
/** @type {Record<string, Sound>} */
export const sounds = {
	'heron.hit': sound('Heron', 'A ball thumps into a Heron', (a, point, gain, how) => {
		a.blip({ ...how, freq: 150, slideTo: 52, dur: 0.13, gain: 0.5 * gain })
		a.noise({ ...how, from: 620, to: 180, dur: 0.1, gain: 0.25 * gain, q: 0.5 })
	}),
	'heron.feathers': sound(
		'Heron',
		'The feathers it knocks out of him: faint on a body blow, full on a precise one',
		(a, point, gain, how) =>
			a.noise({ ...how, from: 950, to: 260, dur: 0.12, gain: 0.3 * gain, q: 0.5 }),
	),
	'heron.squawk': sound(
		'Heron',
		'What the Heron has to say about it, a moment after the blow',
		(a, point, gain, how) =>
			a.blip({
				...how,
				type: 'sawtooth',
				freq: 345,
				slideTo: 190,
				dur: 0.16,
				gain: 0.2 * gain,
			}),
	),
	'snapper.hit': sound('Snapper', 'A ball smacks a Snapper', (a, point, gain, how) => {
		a.blip({ ...how, freq: 190, slideTo: 60, dur: 0.09, gain: 0.45 * gain })
		a.noise({ ...how, from: 1700, to: 420, dur: 0.08, gain: 0.2 * gain, q: 0.5 })
	}),
}

// `how` takes playSample's options: spatial, gain, rate, rateJitter, delay. Plays on the caller's bus (`onBus`).
/** @param {{ spatial?: { pan: number, gain: number }, gain?: number, rate?: number, rateJitter?: number, delay?: number }} [how] */
export function playSound(id, how = {}) {
	audio.playUseOr(id, how, () => {
		// The distance goes into the gain, so a built-in sound that can't pan still fades; `spatial` keeps the pan.
		const { gain = 1, spatial = { pan: 0, gain: 1 } } = how
		sounds[id].play(audio, null, gain * spatial.gain, { ...how, spatial: { ...spatial, gain: 1 } })
	})
}
