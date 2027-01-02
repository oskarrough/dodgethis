// Just enough of the browser's Web Audio for src/core/audio.js to render the game's own sounds under Bun, picked
// files included, in a few milliseconds each. Import it before audio.js; scripts/ear.js does. Its numbers match
// Chromium's (all 221 sounds that make any, median difference in peak 0.0 dB, 2026-12-29).
import { readFileSync } from 'node:fs'
import { OggVorbisDecoder } from '@wasm-audio-decoders/ogg-vorbis'

// Only the music bus schedules a lower target during a sound effect.
export let ducks = 0

class Param {
	constructor(value) {
		this.value = value
		this.events = []
	}
	setValueAtTime(value, t) {
		this.events.push({ value, t })
	}
	exponentialRampToValueAtTime(value, t) {
		this.events.push({ value, t, ramp: true })
	}
	// The game uses these two on the music alone, which nobody plays here.
	setTargetAtTime(value) {
		if (value < this.value) ducks++
	}
	cancelScheduledValues() {}
	// Its value at sample `i` onwards, asked in order.
	reader(rate) {
		const events = this.events.toSorted((a, b) => a.t - b.t)
		let k = -1
		return (i) => {
			const t = i / rate
			while (events[k + 1]?.t <= t) k++
			const [was, next] = [events[k], events[k + 1]]
			const from = was?.value ?? this.value
			if (!next?.ramp) return from
			const t0 = was?.t ?? 0
			return from * (next.value / from) ** ((t - t0) / (next.t - t0))
		}
	}
}

// A node hands on one channel, and whether it was made of two (`wide`): the panner halves the power of one.
class Node {
	inputs = []
	constructor(context) {
		this.context = context
	}
	connect(node) {
		node.inputs.push(this)
		return node
	}
	disconnect() {}
	hear() {
		const out = new Float32Array(this.context.length)
		let wide = false
		for (const input of this.inputs) {
			const heard = input.render()
			wide ||= heard.wide
			for (let i = heard.from; i < heard.to; i++) out[i] += heard.data[i]
		}
		return { data: out, wide, from: 0, to: this.context.length }
	}
	render() {
		return (this.heard ??= this.process())
	}
	process() {
		return this.hear()
	}
}
class Gain extends Node {
	gain = new Param(1)
	process() {
		const heard = this.hear()
		const gain = this.gain.reader(this.context.sampleRate)
		for (let i = 0; i < heard.data.length; i++) if (heard.data[i]) heard.data[i] *= gain(i)
		return heard
	}
}
class Panner extends Node {
	pan = new Param(0)
	process() {
		const heard = this.hear()
		if (!heard.wide) for (let i = 0; i < heard.data.length; i++) heard.data[i] *= Math.SQRT1_2
		return { ...heard, wide: true }
	}
}
class BandPass extends Node {
	frequency = new Param(350)
	Q = new Param(1)
	process() {
		const heard = this.hear()
		const { sampleRate: rate } = this.context
		const frequency = this.frequency.reader(rate)
		let [x1, x2, y1, y2, b, a1, a2] = [0, 0, 0, 0, 0, 0, 0]
		for (let i = 0; i < heard.data.length; i++) {
			if (i % 32 === 0) {
				const w = (2 * Math.PI * Math.min(frequency(i), rate / 2 - 1)) / rate
				const alpha = Math.sin(w) / (2 * this.Q.value)
				b = alpha / (1 + alpha)
				a1 = (-2 * Math.cos(w)) / (1 + alpha)
				a2 = (1 - alpha) / (1 + alpha)
			}
			const x = heard.data[i]
			const y = b * (x - x2) - a1 * y1 - a2 * y2
			;[x2, x1, y2, y1] = [x1, x, y1, y]
			heard.data[i] = y
		}
		return heard
	}
}
class Source extends Node {
	start(at = 0) {
		this.at = at
	}
	stop(at) {
		this.until = at
	}
	// Runs `sample` over the time it sounds.
	fill(sample, wide = false, long = Infinity) {
		const { length, sampleRate: rate } = this.context
		const data = new Float32Array(length)
		const from = Math.min(length, Math.round((this.at ?? 0) * rate))
		const to = Math.min(length, Math.round((this.until ?? Infinity) * rate), from + long)
		for (let i = from; i < to; i++) data[i] = sample(i, i - from)
		return { data, wide, from, to }
	}
}
const waves = {
	sine: (p) => Math.sin(2 * Math.PI * p),
	triangle: (p) => 1 - 4 * Math.abs(((p + 0.75) % 1) - 0.5),
	square: (p, d) => (p < 0.5 ? 1 : -1) + smooth(p, d) - smooth((p + 0.5) % 1, d),
	sawtooth: (p, d) => 2 * ((p + 0.5) % 1) - 1 - smooth((p + 0.5) % 1, d),
}
// Rounds the corner of a square or a saw, or it would ring with notes the browser's hasn't got.
function smooth(p, d) {
	if (p < d) return 2 * (p / d) - (p / d) ** 2 - 1
	if (p > 1 - d) return ((p - 1) / d) ** 2 + 2 * ((p - 1) / d) + 1
	return 0
}
class Oscillator extends Source {
	frequency = new Param(440)
	process() {
		const { sampleRate: rate } = this.context
		const frequency = this.frequency.reader(rate)
		const wave = waves[this.type]
		let phase = 0
		return this.fill((i) => {
			const step = frequency(i) / rate
			const y = wave(phase, step)
			phase = (phase + step) % 1
			return y
		})
	}
}
class Sample extends Source {
	playbackRate = new Param(1)
	process() {
		const { buffer, loop } = this
		const mono = buffer.mono()
		const step = (this.playbackRate.value * buffer.sampleRate) / this.context.sampleRate
		const n = mono.length
		return this.fill(
			(_, i) => {
				const at = loop ? (i * step) % n : i * step
				const k = Math.floor(at)
				const next = k + 1 < n ? mono[k + 1] : loop ? mono[0] : 0
				return mono[k] + (next - mono[k]) * (at - k)
			},
			buffer.numberOfChannels > 1,
			loop ? Infinity : Math.floor(n / step),
		)
	}
}

class Buffer {
	constructor(channels, sampleRate) {
		Object.assign(this, { channels, sampleRate, length: channels[0].length })
		this.numberOfChannels = channels.length
	}
	getChannelData(c) {
		return this.channels[c]
	}
	mono() {
		return this.channels.length === 1
			? this.channels[0]
			: this.channels[0].map((x, i) => (x + this.channels[1][i]) / 2)
	}
}

const decoder = new OggVorbisDecoder()
let decoding = decoder.ready
class OfflineAudioContext {
	currentTime = 0
	constructor(_channels, length, sampleRate) {
		Object.assign(this, { length, sampleRate, destination: new Node(this) })
	}
	createGain = () => new Gain(this)
	createStereoPanner = () => new Panner(this)
	createBiquadFilter = () => new BandPass(this)
	createOscillator = () => new Oscillator(this)
	createBufferSource = () => new Sample(this)
	createBuffer(channels, length, rate) {
		return new Buffer(
			Array.from({ length: channels }, () => new Float32Array(length)),
			rate,
		)
	}
	// One file at a time: the decoder keeps its place in the stream.
	decodeAudioData(data) {
		const decoded = decoding.then(async () => {
			const { channelData, sampleRate } = await decoder.decodeFile(new Uint8Array(data))
			await decoder.reset()
			return new Buffer(channelData, sampleRate)
		})
		decoding = decoded.catch(() => {})
		return decoded
	}
	async startRendering() {
		return new Buffer([this.destination.render().data], this.sampleRate)
	}
}

globalThis.OfflineAudioContext = OfflineAudioContext
const fetched = globalThis.fetch
globalThis.fetch = async (url, ...rest) =>
	String(url).startsWith('/sfx/')
		? new Response(readFileSync(`public${decodeURIComponent(url)}`))
		: fetched(url, ...rest)
// The same noise and the same picks on every run, or a sound near a limit would pass one day and fail the next.
let seed = 7
Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
