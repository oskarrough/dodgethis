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
export const sounds = {}

// `how` takes playSample's options: spatial, gain, rate, rateJitter, delay. Plays on the caller's bus (`onBus`).
/** @param {{ spatial?: { pan: number, gain: number }, gain?: number, rate?: number, rateJitter?: number, delay?: number }} [how] */
export function playSound(id, how = {}) {
	audio.playUseOr(id, how, () => {
		// The distance goes into the gain, so a built-in sound that can't pan still fades; `spatial` keeps the pan.
		const { gain = 1, spatial = { pan: 0, gain: 1 } } = how
		sounds[id].play(audio, null, gain * spatial.gain, { ...how, spatial: { ...spatial, gain: 1 } })
	})
}
