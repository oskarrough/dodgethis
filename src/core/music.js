// Oskar's jukebox is a package. Its synth and score parser load lazily on the first song playback, keeping initial startup light.
let jukeboxModule = null
function loadJukebox() {
	jukeboxModule ??= Promise.all([
		import('jukebox/score'),
		import('jukebox/synth'),
		import('jukebox/player'),
		import('jukebox/dsp'),
	])
		.then((parts) => Object.assign({}, ...parts))
		.catch((err) => {
			jukeboxModule = null
			throw err
		})
	return jukeboxModule
}

// A short Web Audio lookahead keeps the beat steady; a delayed tick skips missed notes.
const PROFILES = {
	lobby: { bpm: 88, gain: 0.032 },
	play: { bpm: 120, gain: 0.045 },
	clutch: { bpm: 138, gain: 0.05 },
	victory: { bpm: 118, gain: 0.045 },
	defeat: { bpm: 88, gain: 0.032 },
}
// Scenes scored in the jukebox, each fetched when it first plays.
export const SONGS = {
	theme: () => import('jukebox/music/dodgethis-theme.song?raw'),
	altamesa: () => import('jukebox/music/altamesa.song?raw'),
	overthrow: () => import('jukebox/music/overthrow.song?raw'),
	flagfall: () => import('jukebox/music/flagfall.song?raw'),
	'close-shave': () => import('jukebox/music/close-shave.song?raw'),
	'rain-check': () => import('jukebox/music/rain-check.song?raw'),
	'six-in-the-bath': () => import('jukebox/music/six-in-the-bath.song?raw'),
}
// Fetches a scene's song and the engine before anybody clicks. Makes no sound and opens no audio device.
export async function preloadSong(scene) {
	if (!SONGS[scene]) return
	const [engine] = await Promise.all([loadJukebox(), SONGS[scene]()])
	await engine.ensureModule()
}
const SONG_LEVEL = 0.22 // the jukebox mixes hot; this sits it under the effects
const FIRST = 2 // seconds of a song that must be rendered before it starts
const PATIENCE = 5 // seconds it waits for them, once the instruments have downloaded
const ROOTS = [48, 53, 57, 55]
const MELODY = [12, null, 16, 19, null, 16, 14, null]

export function createMusic(
	context,
	destination,
	{
		volume = () => 1,
		startTimer = (tick) => setInterval(tick, 50),
		stopTimer = clearInterval,
	} = {},
) {
	let scene = 'lobby'
	let enabled = false
	let timer = null
	let step = 0
	let next = 0
	let finished = false
	const voices = new Set()
	let wind = null
	let jukebox = null // { synth, level }, made on the first song
	let song = null // the playing song: { song, session, start, cue, held }
	let wanted = 0 // bumps on every start and stop, so a song that loads late stays quiet
	const loaded = new Map() // scene → Promise<compiled song>

	function note(midi, at, duration, level, type = 'triangle') {
		const osc = context.createOscillator()
		const gain = context.createGain()
		osc.type = type
		osc.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12), at)
		gain.gain.setValueAtTime(0.0001, at)
		gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, level * volume()), at + 0.012)
		gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
		osc.connect(gain).connect(destination)
		const voice = { osc, gain }
		voices.add(voice)
		osc.onended = () => {
			osc.disconnect()
			gain.disconnect()
			voices.delete(voice)
		}
		osc.start(at)
		osc.stop(at + duration + 0.02)
	}

	function tick() {
		const profile = PROFILES[scene]
		if (!enabled || !profile || finished) return
		const now = context.currentTime
		const eighth = 60 / profile.bpm / 2
		if (next < now - 0.2) next = now + 0.025
		while (next < now + 0.12) {
			const at = next
			const beat = step % 8
			const root = ROOTS[Math.floor(step / 8) % ROOTS.length]
			const level = profile.gain
			if (scene === 'victory' || scene === 'defeat') {
				const phrase = scene === 'victory' ? [60, 64, 67, 72] : [64, 62, 60, 55]
				note(phrase[step], at, eighth * 1.8, level)
				if (step === 3) {
					finished = true
					stopTimer(timer)
					timer = null
					return
				}
			} else {
				if (beat % (scene === 'lobby' ? 4 : 2) === 0)
					note(root - 12 + (beat === 6 ? 7 : 0), at, eighth * 1.5, level * 0.85, 'sine')
				const melody = MELODY[beat]
				if (melody !== null && (scene !== 'lobby' || beat % 2 === 0))
					note(root + melody, at, eighth * 1.1, level * 0.5)
				if (scene === 'clutch' && beat % 2 === 1)
					note(root + [12, 16, 19, 16][beat % 4], at, eighth * 0.5, level * 0.25)
			}
			step++
			next += eighth
		}
	}

	function load(name) {
		let p = loaded.get(name)
		if (!p) {
			p = Promise.all([SONGS[name](), loadJukebox()])
				.then(([text, engine]) => ({ compiled: engine.compile(text.default), engine }))
				.catch((err) => {
					loaded.delete(name)
					throw err
				})
			loaded.set(name, p)
		}
		return p
	}

	function startSong(name) {
		const ask = ++wanted
		load(name)
			.then(({ compiled, engine }) => {
				if (ask !== wanted || !enabled) return
				if (!jukebox) {
					const level = context.createGain()
					level.connect(destination)
					const synth = engine.createSynth(context, level)
					synth.out.gain.value = 0.6
					jukebox = { synth, level }
				}
				jukebox.level.gain.setValueAtTime(SONG_LEVEL * volume(), context.currentTime)
				const { synth } = jukebox
				const asked = context.currentTime
				const place = engine.join(compiled, 0, asked + 0.05)
				const { list, i } = place.cue
				const events = compiled[list].events.slice(i)
				const plucked = compiled.loop.events
					.concat(events)
					.filter((ev) => !engine.isPhysical(compiled.voices[ev.v].inst))
				synth.warm({
					...compiled,
					intro: { dur: 0, events: [] },
					loop: { ...compiled.loop, events: plucked },
				})
				// The session's worker renders physical notes ahead of the playhead. Hold the song where it is until
				// the first ones are in. openingNotes lists the missing notes at time zero, so put them all there.
				// A motor's notes depend on when they land, so they can't be waited for.
				const first = events
					.filter((ev) => ev.t < events[0].t + FIRST && !compiled.voices[ev.v].motor)
					.map((ev) => ({ ...ev, t: 0 }))
				const opening = { ...compiled, intro: { dur: 0 }, loop: { events: first } }
				song = { song: compiled, session: synth.session(compiled), held: true, ...place }
				// Out of patience, the engine renders on this thread, and without its download that would freeze the game.
				let giveUp = Infinity
				engine
					.ensureModule()
					.catch(() => {})
					.then(() => (giveUp = context.currentTime + PATIENCE))
				const tick = () => {
					const now = context.currentTime
					if (song.held) {
						song.session.prepare(compiled, place.start, place.cue, asked)
						if (now < giveUp && engine.openingNotes(synth.S, opening, engine.mtof).length) return
						song.held = false
						song.start += now - asked
					}
					engine.feed(song, now + engine.AHEAD, now)
				}
				timer = startTimer(tick)
				tick()
			})
			.catch(() => {
				/* No song, no music; the game plays on. */
			})
	}

	function stop() {
		wanted++
		if (song) {
			song.session.stop(0.25)
			song = null
		}
		if (wind) {
			wind.source.stop()
			wind.source.disconnect()
			wind.filter.disconnect()
			wind.gain.disconnect()
			wind = null
		}
		if (timer !== null) stopTimer(timer)
		timer = null
		const now = context.currentTime
		for (const { osc, gain } of voices) {
			gain.gain.cancelScheduledValues(now)
			gain.gain.setTargetAtTime(0.0001, now, 0.008)
			osc.stop(now + 0.035)
		}
	}
	function start() {
		if (!enabled || finished || timer !== null || wind || song) return
		if (SONGS[scene]) return startSong(scene)
		if (scene === 'wind') {
			const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate)
			const samples = buffer.getChannelData(0)
			for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
			const source = context.createBufferSource()
			source.buffer = buffer
			source.loop = true
			const filter = context.createBiquadFilter()
			filter.type = 'lowpass'
			filter.frequency.value = 180
			const gain = context.createGain()
			gain.gain.value = 0.055 * volume()
			source.connect(filter).connect(gain).connect(destination)
			source.start()
			wind = { source, filter, gain }
			return
		}
		if (!PROFILES[scene]) return
		next = context.currentTime + 0.025
		timer = startTimer(tick)
		tick()
	}
	return {
		// The scheduler's cue runs ahead. Read the output clock instead, relative to the first loop.
		position(forScene, lookahead = 0) {
			if (!song || song.held || scene !== forScene) return null
			const { intro, loop } = song.song
			if (!loop.dur) return null
			const now = context.getOutputTimestamp?.().contextTime ?? context.currentTime
			const elapsed = now + lookahead - song.start - intro.dur
			return elapsed < 0 ? elapsed : elapsed % loop.dur
		},
		refreshVolume() {
			if (wind) wind.gain.gain.setValueAtTime(0.055 * volume(), context.currentTime)
			if (jukebox) jukebox.level.gain.setValueAtTime(SONG_LEVEL * volume(), context.currentTime)
		},
		setScene(value) {
			if (value === scene) return
			stop()
			scene = value
			step = 0
			finished = false
			start()
		},
		setEnabled(value) {
			if (value === enabled) return
			enabled = value
			if (enabled) start()
			else stop()
		},
		dispose() {
			enabled = false
			stop()
		},
	}
}
