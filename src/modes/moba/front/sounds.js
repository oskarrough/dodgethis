import { voiceNamed } from '../../../core/sound-swap.js'
import { tune as frontTune } from './tune.js'

// Front/splash sound definitions and shared playback helper.
// Kept self-contained (front/tune.js + core/sound-swap.js only) so Home never pulls sound-table.js,
// while sound-table.js spreads `frontUses` and sounds.js shares `playEntry`.
const use = (source, about, voice) => ({ source, about, voice })
const synth = (source, about, recipe) => ({ source, about, recipe })

export const frontUses = {
	'splash.move': synth(
		'Splash and descent',
		'The cursor moves between map tiles',
		() => frontTune.move,
	),
	'splash.knock': {
		source: 'Splash and descent',
		about: 'A knock from inside the mended jar',
		play: (audio, point, gain) => {
			audio.playSample('/sfx/kept/loose.hit--impact-wood-light-001.ogg', {
				point,
				gain: gain * 0.19,
				rate: 0.8,
			})
			audio.blip({ point, freq: 294, slideTo: 283, gain: gain * 0.028, dur: 0.18 })
		},
	},
	'splash.note': {
		source: 'Splash and descent',
		about: 'The cursor lands on a Home control (its own note)',
		play: (audio, point, gain, step = 0) => {
			const { root, dur, tilt, tick } = frontTune.note
			const freq = root * 2 ** (step / 12)
			const level = frontTune.note.gain * gain * (root / freq) ** tilt
			audio.blip({ freq, dur, gain: level, point })
			audio.blip({ freq: freq * tick.ratio, dur: tick.dur, gain: level * tick.gain, point })
		},
	},
	'splash.enter': {
		source: 'Splash and descent',
		about: 'A map tile is chosen (two notes)',
		play: (audio, point, gain) =>
			frontTune.enter.frequencies.forEach((freq, i) =>
				audio.blip({
					...frontTune.enter,
					freq,
					gain: frontTune.enter.gain * gain,
					delay: i * frontTune.enter.gap,
					point,
				}),
			),
	},
	'splash.deny': synth('Splash and descent', 'A locked tile is chosen', () => frontTune.deny),
	'splash.mode': use('Splash and descent', 'Another mode starts from the splash', 'switch'),
	'descent.back': synth('Splash and descent', 'Back out of the descent', () => ({
		...frontTune.back,
		type: 'sine',
	})),
	'descent.drop': synth('Splash and descent', 'The crane lets go', () => frontTune.loading.drop),
	'descent.arrival': synth(
		'Splash and descent',
		'You land in the match',
		() => frontTune.loading.arrival,
	),

	'lobby.start': synth(
		'Lobby',
		'The lobby hands over to the descent',
		() => frontTune.loading.skip,
	),
	'lobby.back': synth('Lobby', 'Back out of the lobby', () => ({
		...frontTune.back,
		type: 'sine',
	})),
}

export function playEntry(audio, entry, bus, id, point = null, gain = 1, ...extra) {
	if (!entry) return
	audio.onBus(bus, () => {
		if (audio.playSwappedSound(id, point, gain, ...extra)) return
		if (entry.voice) voiceNamed(entry.voice)?.(point, gain, ...extra)
		else if (entry.recipe) {
			const recipe = entry.recipe()
			audio.blip({ ...recipe, gain: recipe.gain * gain, point })
		} else entry.play?.(audio, point, gain, ...extra)
	})
}

export function playUse(audio, id, point = null, gain = 1, ...extra) {
	const entry = frontUses[id]
	playEntry(audio, entry, entry?.bus ?? 'ui', id, point, gain, ...extra)
}
