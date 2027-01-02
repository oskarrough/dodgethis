import { tune } from './tune.js'
import { createMusic, preloadSong } from './music.js'
import {
	keptUrl,
	kept,
	mixOf,
	onSwapChange,
	registerVoices,
	swapOf,
	swapUrl,
	voiceNamed,
} from './sound-swap.js'

// Shipped samples are Oskar's library files (sounds/osk-sfx/) as Ogg in public/sfx/kept/; the player below
// decodes each into an AudioBuffer on first use.
const menuOpenUrl = '/sfx/kept/open-close--menu-open.ogg'
const menuCloseUrl = '/sfx/kept/open-close--menu-close.ogg'
const clickUrl = '/sfx/kept/tap--click-012.ogg'
const click2Url = '/sfx/kept/tap--click-013.ogg'
const clickSoftUrl = '/sfx/kept/tap--click-soft.ogg'
const clickInUrl = '/sfx/kept/tap--click-in.ogg'
const clickOutUrl = '/sfx/kept/tap--click-out.ogg'
const tick1Url = '/sfx/kept/tap--tick-004.ogg'
const tick2Url = '/sfx/kept/tap--tick-005.ogg'
const unboxUrl = '/sfx/kept/misc--unbox.ogg'
const botTalk1 = '/sfx/kept/voice--bot-talk-001.ogg'
const botTalk2 = '/sfx/kept/voice--bot-talk-002.ogg'
const botTalk3 = '/sfx/kept/voice--bot-talk-003.ogg'
const botTalk4 = '/sfx/kept/voice--bot-talk-004.ogg'
const botTalk5 = '/sfx/kept/voice--bot-talk-005.ogg'

const BOT_TALK = [botTalk1, botTalk2, botTalk3, botTalk4, botTalk5]

// One context serves the synth (below) and the ./sfx sample player; it lazy-starts on the first user gesture, gated by tune.output.sound / tune.output.volume.

let ctx = null
let master = null
let buses = null // bus name → GainNode into master (tune.mix)
let music = null
let musicScene = 'lobby'
let sceneBeforePause = null // what 'paused' interrupted, which the music slider lets you hear
let musicUnder = false // a fight is on, and the place's song stays under it
let auditioning = false
let matchMusic = null // the map's scored scene, which 'play' becomes (maps' `music`)
let musicEnabled = true
let gestureReceived = false

// Two levels, apart: music and sound effects each have their own volume (0–1, remembered), and muting one
// never touches the other. They sit on two gains between the buses and the master (`levels`).
const VOLUME_KEYS = { music: 'dodgethis.volume.music', sound: 'dodgethis.volume.sound' }
const volumes = { music: 1, sound: 1 }
const volumeListeners = new Set()
try {
	const store = globalThis.localStorage
	for (const kind of Object.keys(volumes)) {
		const saved = Number.parseFloat(store?.getItem(VOLUME_KEYS[kind]))
		if (saved >= 0 && saved <= 1) volumes[kind] = saved
	}
	// The old music on/off switch carries over as a music volume of zero.
	if (store?.getItem(VOLUME_KEYS.music) === null && store?.getItem('dodgethis.music') === 'off')
		volumes.music = 0
} catch {
	/* Storage can be unavailable in private contexts. */
}
const curve = (level) => level * level // loudness is felt roughly squared
let levels = null // { sound, music } GainNodes, made with the context
const audible = () => tune.output.sound && (volumes.sound > 0 || volumes.music > 0)
export function getVolume(kind) {
	return volumes[kind]
}
export function setVolume(kind, level) {
	volumes[kind] = Math.min(1, Math.max(0, level))
	if (levels && ctx) levels[kind].gain.setTargetAtTime(curve(volumes[kind]), ctx.currentTime, 0.01)
	else startAudio()
	try {
		globalThis.localStorage?.setItem(VOLUME_KEYS[kind], String(volumes[kind]))
	} catch {
		/* The level still holds for this session. */
	}
	for (const listener of volumeListeners) listener(kind, volumes[kind])
}
export function onVolumeChange(listener) {
	volumeListeners.add(listener)
	return () => volumeListeners.delete(listener)
}

export function syncMusic() {
	if (!gestureReceived || !ctx) return
	if (!music) music = createMusic(ctx, buses.music, { volume: () => tune.output.volume })
	music.refreshVolume()
	const scene =
		auditioning && musicScene === 'paused' && sceneBeforePause ? sceneBeforePause : musicScene
	music.setUnder(musicUnder && !auditioning)
	music.setScene(scene === 'play' && matchMusic ? matchMusic : scene)
	music.setEnabled(
		musicEnabled && tune.output.sound && ctx.state === 'running' && !globalThis.document?.hidden,
	)
}

// Seconds into the audible loop (negative during the intro), or null while quiet.
export function musicPosition(scene, lookahead = 0) {
	if (
		!music ||
		ctx.state !== 'running' ||
		!volumes.music ||
		!tune.output.volume ||
		!buses.music.gain.value
	)
		return null
	return music.position(scene, lookahead)
}

// Fetch the current scene's song ahead of the first click, unless nobody would hear it.
export function preloadMusic() {
	if (tune.output.sound && volumes.music > 0) preloadSong(musicScene).catch(() => {})
}

// `under` keeps the song quiet and dull beneath a fight. 'paused' is silence, and leaves that as it was.
export function setMusicScene(scene, { under = false } = {}) {
	if (scene !== 'paused') {
		sceneBeforePause = scene
		musicUnder = under
	}
	musicScene = scene
	syncMusic()
}
// While a paused menu's music slider is in use the music plays on at the chosen level, so you hear what you set.
export function auditionMusic(on) {
	if (auditioning === on) return
	auditioning = on
	syncMusic()
}
export function setMatchMusic(scene) {
	matchMusic = scene ?? null
	music?.rewind(matchMusic)
	syncMusic()
}
// The sound board previews a scene (null for silence) without touching the saved music preference.
export function previewMusic(scene) {
	musicEnabled = !!scene
	if (scene) musicScene = scene
	syncMusic()
}
globalThis.document?.addEventListener?.('visibilitychange', syncMusic)
globalThis.window?.addEventListener('pagehide', () => music?.setEnabled(false))
globalThis.window?.addEventListener('pageshow', syncMusic)
let soundGeneration = 0
const listener = { x: 0, z: 0 }
let tauntPlaying = false
let nextTaunt = 0

export function setAudioListener(position) {
	listener.x = position?.x ?? 0
	listener.z = position?.z ?? 0
}

// The fixed overview camera's right axis is world +X. UI cues stay centered.
export function spatialMix(point) {
	if (!point) return { pan: 0, gain: 1 }
	const dx = point.x - listener.x
	const dz = point.z - listener.z
	return {
		pan: Math.max(-0.8, Math.min(0.8, dx / 8)),
		gain: 1 / (1 + Math.hypot(dx, dz) / 14),
	}
}

// The mix bus: every sound plays on the bus `onBus` names (world when nothing does), each a gain into master.
const BUSES = ['ui', 'mine', 'others', 'world', 'music']
const mix = (key) => mixOf()[key] ?? tune.mix[key]
function wire(context) {
	const out = context.createGain()
	out.connect(context.destination)
	const level = {}
	for (const kind of ['sound', 'music']) {
		level[kind] = context.createGain()
		level[kind].gain.value = curve(volumes[kind])
		level[kind].connect(out)
	}
	const named = {}
	for (const name of BUSES) {
		named[name] = context.createGain()
		named[name].gain.value = mix(name)
		named[name].connect(name === 'music' ? level.music : level.sound)
	}
	return [out, named, level]
}
onSwapChange(() => {
	if (buses) for (const name of BUSES) buses[name].gain.setValueAtTime(mix(name), ctx.currentTime)
})

let bus = 'world'
let capped = true
const started = { ui: [], mine: [], others: [], world: [] }
let plays = 0
let nearest = 0 // how near the loudest sound of this `onBus` call is, 0 to 1
// A creature across the water shouldn't push the music aside. One you can hear in a fight still does.
const near = (spatial) => {
	nearest = Math.max(nearest, Math.min(1, 2 * (spatial?.gain ?? 1)))
}
// Play on one bus: past its cap the sound is dropped; a fight sound ducks the music under it.
export function onBus(name, play) {
	plays++
	if (capped && started[name]) {
		const now = performance.now() / 1000
		const recent = started[name].filter((at) => now - at < mix('capWindow'))
		if (recent.length >= (mix('caps')[name] ?? Infinity)) return
		started[name] = [...recent, now]
	}
	const was = bus
	bus = name
	nearest = 0
	try {
		return play()
	} finally {
		bus = was
		if (name !== 'ui' && name !== 'music') duckMusic(nearest)
	}
}
function duckMusic(amount) {
	if (!amount || !buses || !ctx) return
	const { gain } = buses.music
	const now = ctx.currentTime
	const level = mix('music') * (1 - (1 - mix('duck')) * amount)
	gain.cancelScheduledValues(now)
	gain.setValueAtTime(gain.value, now)
	// A faint sound never lifts the music out of a louder one's way.
	gain.setTargetAtTime(Math.min(gain.value, level), now, 0.02)
	gain.setTargetAtTime(mix('music'), now + 0.15, mix('duckRelease') / 3)
}

let liveOpening = null // Promise while attaching the default audio device off the main thread

function attachLive(context) {
	ctx = context
	;[master, buses, levels] = wire(context)
	master.gain.value = tune.output.sound ? 1 : 0
	context.addEventListener?.('statechange', syncMusic)
	return context
}

function ac() {
	if (!ctx) {
		const AudioCtx = window.AudioContext || window['webkitAudioContext']
		attachLive(new AudioCtx())
	}
	return ctx
}

function openLive() {
	if (ctx || liveOpening) return
	const AudioCtx = window.AudioContext || window['webkitAudioContext']
	if (typeof AudioCtx.prototype?.setSinkId !== 'function') {
		ac()
		return
	}
	let created
	try {
		// Opening directly on the default device blocks the main thread on Linux/PipeWire
		// while Chromium queries the output sink synchronously (~85-95 ms). Start on the
		// silent sink, suspend it, and attach the default device asynchronously before
		// wiring live audio; if attachment fails, close it and fall back to a normal context.
		created = new AudioCtx({ sinkId: { type: 'none' } })
	} catch {
		ac()
		return
	}
	const finish = (context) => {
		if (liveOpening === opening) liveOpening = null
		if (!context) return null
		attachLive(context)
		if (gestureReceived && context.state === 'suspended') context.resume().catch(() => {})
		syncMusic()
		preload()
		return context
	}
	const opening = created
		.suspend()
		.catch(() => {})
		.then(() => created.setSinkId(''))
		.then(
			() => finish(created),
			() => {
				created.close?.().catch(() => {})
				try {
					return finish(new AudioCtx())
				} catch {
					return finish(null)
				}
			},
		)
	liveOpening = opening
}

export function setSound(enabled) {
	tune.output.sound = enabled
	if (!enabled) soundGeneration++ // cancel pending decodes even if unmuted before they finish
	if (master) master.gain.setValueAtTime(enabled ? 1 : 0, ctx.currentTime)
	if (enabled) startAudio()
	else syncMusic()
}

const resume = () => {
	if (ctx && !liveOpening && ctx.state === 'suspended') ctx.resume().catch(() => {}) // browser gesture policy
}
function startAudio() {
	if (!gestureReceived || !audible()) return
	if (!ctx && !liveOpening) openLive()
	if (!ctx) return
	resume()
	syncMusic()
	preload() // warm the decode cache so the first real cue has no lag
}
function wake(event) {
	// Following a link leaves the game. Don't start the score and fetch its samples on the way out.
	if (event.target?.closest?.('a[href]:not([href^="#"])')) return
	gestureReceived = true
	startAudio()
}
globalThis.window?.addEventListener('pointerdown', wake, { capture: true })
globalThis.window?.addEventListener('pointerup', wake, { capture: true })
globalThis.window?.addEventListener('keydown', wake, { capture: true })

// Decode per URL into a cached AudioBuffer; each play() uses a fresh one-shot BufferSourceNode, so no pooling.

const buffers = new Map() // url -> Promise<AudioBuffer>

function load(url, decoder = null) {
	let p = buffers.get(url)
	if (!p) {
		p = fetch(url)
			.then((r) => r.arrayBuffer())
			.then(async (b) => {
				if (decoder) return decoder.decodeAudioData(b)
				if (!ctx && liveOpening) await liveOpening
				return ac().decodeAudioData(b)
			})
			.catch((err) => {
				buffers.delete(url) // let a later play() retry instead of caching the failure
				throw err
			})
		buffers.set(url, p)
	}
	return p
}

let preloaded = false
function preload(decoder = null) {
	if (preloaded) return
	preloaded = true
	const urls = [
		menuOpenUrl,
		menuCloseUrl,
		clickUrl,
		click2Url,
		clickSoftUrl,
		clickInUrl,
		clickOutUrl,
		tick1Url,
		tick2Url,
		unboxUrl,
		...BOT_TALK,
		...Object.values(kept)
			.flatMap((swap) => swap.shuffle ?? [swap])
			.filter((swap) => swap.kept)
			.map((swap) => keptUrl(swap.kept)),
	]
	// Stagger background fetches so the first key or click never stalls on dozens of decodes at once.
	let index = 0
	function step() {
		const end = Math.min(index + 4, urls.length)
		for (; index < end; index++)
			load(urls[index], ctx ?? decoder).catch((error) =>
				console.warn('audio: preload failed:', error),
			)
		if (index < urls.length) setTimeout(step, 40)
	}
	setTimeout(step, 0)
}

function deferLive(fn) {
	if (ctx || !liveOpening) return false
	const on = bus
	const generation = soundGeneration
	liveOpening.then(() => {
		if (!tune.output.sound || generation !== soundGeneration || !ctx) return
		const was = bus
		bus = on
		try {
			fn()
		} finally {
			bus = was
		}
	})
	return true
}

// gain is relative (× tune.output.volume); rate sets base playback speed/pitch; rateJitter detunes by ±frac so repeats don't sound mechanical.
// A moving camera can supply its own listener-relative stereo mix instead of an overview point.
export async function playSample(
	url,
	{ gain = 1, rate = 1, rateJitter = 0, point = null, spatial, delay = 0, onMissing } = {},
) {
	near(spatial)
	if (!tune.output.sound || (!ctx && (!gestureReceived || !volumes.sound))) return
	const generation = soundGeneration
	const on = bus
	let c = ctx
	let out = c ? buses[on] : null
	const opening = c ? null : liveOpening
	const isOffline = typeof OfflineAudioContext === 'function' && c instanceof OfflineAudioContext
	let buf
	try {
		buf = await load(url, c)
		if (opening) {
			await opening
			c = ctx
			out = c ? buses[on] : null
		}
	} catch {
		onMissing?.()
		return // decode/network failure — stay silent rather than throw into the game loop
	}
	if ((!isOffline && !tune.output.sound) || generation !== soundGeneration) return
	if (!c) {
		if (opening) return
		c = ac()
		out = buses[on]
	}
	const src = c.createBufferSource()
	src.buffer = buf
	const jitter = rateJitter ? (Math.random() * 2 - 1) * rateJitter : 0
	if (rate !== 1 || jitter) src.playbackRate.value = Math.max(0.05, rate + jitter)
	const g = c.createGain()
	const mix = spatial ?? spatialMix(point)
	g.gain.value = Math.max(0.0001, gain * tune.output.volume * mix.gain)
	const panner = c.createStereoPanner()
	panner.pan.value = mix.pan
	src.connect(g).connect(panner).connect(out)
	return new Promise((resolve) => {
		src.onended = () => {
			src.disconnect()
			g.disconnect()
			panner.disconnect()
			resolve()
		}
		src.start(delay ? c.currentTime + delay : 0)
	})
}

// A continuous world sound follows the camera without retriggering or ducking the score.
// A tool can warm its loop on pickup. Decoding it never starts a voice after pause or exit.
export function worldLoop(url, signal, { attack = 0.06, release = 0.015 } = {}) {
	let requested = false
	let buffer, level, panner, filter
	function play(gain = 0, pan = 0, cutoff = 16000) {
		if (signal.aborted) return
		if (!level) {
			if (!gain || !ctx || ctx.state !== 'running' || !tune.output.sound || !volumes.sound) return
			if (!buffer) return play.warm()
			const source = ctx.createBufferSource()
			source.buffer = buffer
			source.loop = true
			filter = ctx.createBiquadFilter()
			filter.type = 'lowpass'
			filter.Q.value = -3
			filter.frequency.value = cutoff
			level = ctx.createGain()
			level.gain.value = 0
			panner = ctx.createStereoPanner()
			panner.pan.value = pan
			source.connect(filter).connect(level).connect(panner).connect(buses.world)
			source.start()
			signal.addEventListener(
				'abort',
				() => {
					source.stop()
					for (const node of [source, filter, level, panner]) node.disconnect()
				},
				{ once: true },
			)
		}
		const now = ctx.currentTime
		// A camera that isn't placed yet would hand over NaN, which the browser refuses with an error.
		if (![gain, pan, cutoff, now].every(Number.isFinite)) return
		level.gain.setTargetAtTime(gain * tune.output.volume, now, gain ? attack : release)
		panner.pan.setTargetAtTime(pan, now, 0.035)
		filter.frequency.setTargetAtTime(cutoff, now, 0.06)
	}
	play.warm = () => {
		if (requested || signal.aborted || !gestureReceived || !tune.output.sound || !volumes.sound)
			return
		requested = true
		load(url)
			.then((decoded) => (buffer = decoded))
			.catch((error) => console.warn('audio: loop failed:', url, error))
	}
	return play
}

const pick = (arr) => arr[(Math.random() * arr.length) | 0]

export function blip(options) {
	const {
		freq = 440,
		type = 'sine',
		dur = 0.12,
		gain = 0.2,
		slideTo = null,
		attack = 0.005,
		delay = 0,
		point = null,
		spatial,
	} = options
	if (!tune.output.sound || (!ctx && (!gestureReceived || !volumes.sound))) return
	near(spatial)
	if (deferLive(() => blip(options))) return
	const c = ac()
	const t0 = c.currentTime + delay
	const osc = c.createOscillator()
	const g = c.createGain()
	osc.type = type
	osc.frequency.setValueAtTime(freq, t0)
	if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
	const mix = spatial ?? spatialMix(point)
	const peak = Math.max(0.0001, gain * tune.output.volume * mix.gain)
	g.gain.setValueAtTime(0.0001, t0)
	g.gain.exponentialRampToValueAtTime(peak, t0 + attack)
	g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
	const panner = c.createStereoPanner()
	panner.pan.value = mix.pan
	osc.connect(g).connect(panner).connect(buses[bus])
	osc.onended = () => {
		osc.disconnect()
		g.disconnect()
		panner.disconnect()
	}
	osc.start(t0)
	osc.stop(t0 + dur + 0.02)
}

let noiseBuffer = null
// Bandpass-filtered white noise swept from `from` to `to` Hz over `dur`; the one shared buffer serves every scuff, dash and whoosh.
export function noise(options) {
	const {
		point = null,
		spatial,
		from,
		to,
		dur,
		gain: level,
		q = 0.7,
		attack = 0.008,
		delay = 0,
	} = options
	if (!tune.output.sound || (!ctx && (!gestureReceived || !volumes.sound))) return
	near(spatial)
	if (deferLive(() => noise(options))) return
	const c = ac()
	if (!noiseBuffer) {
		noiseBuffer = c.createBuffer(1, Math.ceil(c.sampleRate * 0.25), c.sampleRate)
		const samples = noiseBuffer.getChannelData(0)
		for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
	}
	const source = c.createBufferSource()
	source.buffer = noiseBuffer
	source.loop = true // it lasts a quarter of a second, and some sounds longer
	const filter = c.createBiquadFilter()
	filter.type = 'bandpass'
	filter.Q.value = q
	const now = c.currentTime + delay
	filter.frequency.setValueAtTime(from, now)
	filter.frequency.exponentialRampToValueAtTime(to, now + dur)
	const mix = spatial ?? spatialMix(point)
	const gain = c.createGain()
	gain.gain.setValueAtTime(0.0001, now)
	gain.gain.exponentialRampToValueAtTime(
		Math.max(0.0001, level * tune.output.volume * mix.gain),
		now + attack,
	)
	gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
	const pan = c.createStereoPanner()
	pan.pan.value = mix.pan
	source.connect(filter).connect(gain).connect(pan).connect(buses[bus])
	source.onended = () => {
		source.disconnect()
		filter.disconnect()
		gain.disconnect()
		pan.disconnect()
	}
	source.start(now)
	source.stop(now + dur)
}
function scuff(point, dash = false) {
	noise(
		dash
			? { point, from: 800, to: 2200, dur: 0.18, gain: 0.14 }
			: { point, from: 550, to: 300, dur: 0.065, gain: 0.07 },
	)
}

export const sfx = {
	// Synth blips — punchy, time-critical; `gain` scales the default (e.g. enemy shots quieter than the player's bow).
	loose: (gain = 1, point) =>
		playUseOr('ball.throw', { gain, point }, () =>
			blip({ freq: 360, slideTo: 150, type: 'sawtooth', dur: 0.16, gain: 0.16 * gain, point }),
		),
	hit: (point) => blip({ freq: 200, slideTo: 55, type: 'square', dur: 0.22, gain: 0.3, point }),
	land: (point) =>
		playUseOr('ball.bounce', { gain: 0.5, point }, () =>
			blip({ freq: 160, slideTo: 95, type: 'triangle', dur: 0.06, gain: 0.06, point }),
		),
	deflect: (point) =>
		blip({ freq: 900, slideTo: 350, type: 'triangle', dur: 0.1, gain: 0.12, point }),
	fall: (point) => blip({ freq: 180, slideTo: 35, type: 'sine', dur: 0.35, gain: 0.2, point }),
	dash: (point) => {
		blip({ freq: 220, slideTo: 100, type: 'triangle', dur: 0.06, gain: 0.05, point })
		scuff(point, true)
	},
	step: (point) => scuff(point),
	splash: (point, gain = 1) =>
		noise({ point, from: 2600, to: 380, dur: 0.25, gain: 0.22 * gain, q: 0.5 }),
	// An arrow zipping past your ear: a falling noise sweep, louder the closer it came (closeness 0..1).
	whoosh: (point, closeness = 1) =>
		noise({
			point,
			from: 1200,
			to: 300,
			dur: 0.12,
			gain: 0.06 + 0.16 * Math.max(0, Math.min(1, closeness)),
			q: 1.2,
		}),
	// Short bright tick when your own arrow nearly hits someone.
	close: (point) =>
		blip({ freq: 1400, slideTo: 900, type: 'triangle', dur: 0.05, gain: 0.1, point }),
	// Player feet hitting the court: a low blip whose pitch drops with impact speed.
	thud: (point, speed = 3, gain = 1) => {
		const s = Math.max(0, speed)
		blip({
			freq: Math.max(70, Math.min(140, 140 - s * 4)),
			type: 'triangle',
			dur: 0.07,
			gain: (0.05 + 0.07 * Math.min(1, s / 12)) * gain,
			point,
		})
	},
	// A bright two-note chime for a perfectly-timed charge release.
	perfect: (point) =>
		[880, 1320].forEach((f, i) =>
			blip({ freq: f, type: 'triangle', dur: 0.14, gain: 0.18, delay: i * 0.07, point }),
		),
	// Low rumble for a bowl loosed along the ground.
	roll: (point) => blip({ freq: 120, slideTo: 70, type: 'sawtooth', dur: 0.3, gain: 0.18, point }),
	win: () =>
		[523, 659, 784, 1047].forEach((f, i) =>
			blip({ freq: f, type: 'triangle', dur: 0.2, gain: 0.2, delay: i * 0.12 }),
		),
	// Menu cursor-move blip — a short square wave, very handheld (D-pad thunk).
	nav: () => blip({ freq: 660, type: 'square', dur: 0.05, gain: 0.12 }),
	portal: () => {
		blip({ freq: 900, slideTo: 80, type: 'sawtooth', dur: 0.3, gain: 0.18 })
		blip({ freq: 160, slideTo: 900, type: 'square', dur: 0.22, gain: 0.16, delay: 0.3 })
	},

	// Sample-backed cues (Ogg files in public/sfx/kept/) — the UI / character layer.
	grab: (point, gain = 1) =>
		playUseOr('glove.catch', { gain: 0.5 * gain, point }, () =>
			playSample(unboxUrl, { gain: 0.6 * gain, rateJitter: 0.05, point }),
		),
	menuOpen: () => playSample(menuOpenUrl, { gain: 0.5 }),
	menuClose: () => playSample(menuCloseUrl, { gain: 0.5 }),
	// Menu buttons: hover whisper + mouse press/release pair; keyboard gets a single click.
	hover: () => playSample(clickSoftUrl, { gain: 0.3, rateJitter: 0.06 }),
	press: () => playSample(clickInUrl, { gain: 0.45, rateJitter: 0.05 }),
	confirm: () => playSample(clickOutUrl, { gain: 0.5, rateJitter: 0.05 }),
	click: () => playSample(clickUrl, { gain: 0.45, rateJitter: 0.06 }),
	switch: () => playSample(click2Url, { gain: 0.5, rateJitter: 0.05 }),
	// Charge-meter ratchet: pitch rises with wind-up level (0→1); tickPerfect marks entering the band.
	tick: (level = 0) => playSample(tick1Url, { gain: 0.3, rate: 0.85 + level * 0.9 }),
	tickPerfect: () => playSample(tick2Url, { gain: 0.45, rate: 1.15 }),
	// At most one voice, including pending decodes, with space between phrases.
	taunt: async (point) => {
		if (!tune.output.sound || tauntPlaying || performance.now() < nextTaunt) return
		tauntPlaying = true
		nextTaunt = performance.now() + 1200
		try {
			await playSample(pick(BOT_TALK), { gain: 0.18, rateJitter: 0.08, point })
		} finally {
			tauntPlaying = false
		}
	},
}
registerVoices(sfx)

// Render sounds into an OfflineAudioContext instead of the speakers, for their numbers (studio/sound/numbers.js).
// `play` runs while the offline context stands in for the live one; `warm` lists sample URLs to decode first.
export async function render(play, { seconds = 2, rate = 44100, warm = [] } = {}) {
	const offline = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate)
	preload(offline)
	await Promise.all(
		[...warm.map((url) => load(url, offline)), ...buffers.values()].map((p) =>
			p.catch((error) => console.warn('audio: render sample failed:', error)),
		),
	)
	const live = [ctx, master, buses, levels, tune.output.sound]
	ctx = offline
	;[master, buses, levels] = wire(offline)
	tune.output.sound = true
	capped = false
	try {
		play()
	} finally {
		;[ctx, master, buses, levels, tune.output.sound] = live
		capped = true
	}
	// A recipe asks for its files only as it plays. Let them all decode, or it renders without them.
	await Promise.allSettled(buffers.values())
	await new Promise((resolve) => setTimeout(resolve)) // samples start once their cached decode resolves
	return offline.startRendering()
}

// The sound the board swapped in or kept for a use (./sound-swap.js), if any.
// A shuffle picks one of its sounds at random, never the same one twice in a row.
const shuffled = new Map() // use id → last pick
function pickSwap(id) {
	let swap = swapOf(id)
	if (swap?.shuffle?.length) {
		const count = swap.shuffle.length
		let pick = Math.floor(Math.random() * count)
		if (count > 1 && pick === shuffled.get(id)) pick = (pick + 1) % count
		shuffled.set(id, pick)
		swap = swap.shuffle[pick]
	}
	return swap
}

// Play that instead of the use's own sound; returns whether there was one.
export function playSwappedSound(id, point = null, gain = 1, ...extra) {
	const swap = pickSwap(id)
	if (!swap) return false
	const url = swapUrl(swap)
	if (url) playSample(url, { gain: (swap.gain ?? 0.5) * gain, point })
	else voiceNamed(swap.voice)?.(point, gain, ...extra)
	return true
}

// The same for a mode that places and pitches its own sounds: `options` are playSample's. `builtIn` plays the
// use's own sound, when nothing is picked and when the picked file won't load.
export function playUseOr(id, options, builtIn) {
	const swap = pickSwap(id)
	const { gain = 1, spatial } = options
	const url = swapUrl(swap)
	const voice = swap?.voice && voiceNamed(swap.voice)
	if (url) {
		const on = bus // the file fails after this call has left its bus
		playSample(url, {
			...options,
			gain: (swap.gain ?? 0.5) * gain,
			onMissing() {
				const was = bus
				bus = on
				try {
					builtIn()
				} finally {
					bus = was
				}
			},
		})
	} else if (voice) voice(null, gain * (spatial?.gain ?? 1))
	else builtIn()
}

// Menu sounds are uses too (`ui.<name>` in the sound table), so the board can swap them.
export function playUiSound(name) {
	onBus('ui', () => playSwappedSound(`ui.${name}`) || sfx[name]())
}

// Every button answers a click: one whose handler played nothing gets `ui.confirm`. `data-quiet` on a button or
// its parent opts out, for buttons whose sound lands later (a fact on the next tick) or tools that should stay silent.
export function clickSounds() {
	window.addEventListener(
		'click',
		(event) => {
			const button = event.target.closest?.('button')
			if (!button || button.closest('[data-quiet], .tuner')) return
			const before = plays
			setTimeout(() => plays === before && playUiSound('confirm'))
		},
		true,
	)
}
