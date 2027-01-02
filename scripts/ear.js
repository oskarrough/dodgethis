// Ears for a terminal: renders any sound on the board as the game plays it, sorts it the way an ear does, and
// judges the creatures that attack. scripts/check-creature-sounds.js and scripts/sound-check.js listen with it.
import { ducks } from './web-audio.js'
import { measure } from '../studio/sound/numbers.js'

const audio = await import('../src/core/audio.js')
const { kept, swapUrl } = await import('../src/core/sound-swap.js')
export const { attacks, sounds } = await import('../src/modes/campaign/sound-uses.js')
const { playUse } = await import('../studio/sound/uses.js')

// Every take of a use, rendered: one, or as many as its shuffle holds.
const rendered = new Map()
export function listen(id) {
	if (!rendered.has(id)) rendered.set(id, render(id))
	return rendered.get(id)
}
async function render(id, play = () => playUse(audio, id)) {
	const swap = kept[id]
	const takes = []
	for (const take of swap?.shuffle ?? [swap]) {
		if (take) kept[id] = take
		const url = swapUrl(take)
		takes.push(await audio.render(play, { warm: url ? [url] : [] }))
	}
	if (swap) kept[id] = swap
	return takes
}

// Exercise the live fact dispatcher, not the board (which plays the recipe directly).
export async function checkDucking() {
	const { createSounds } = await import('../src/modes/campaign/sounds.js')
	const campaign = createSounds()
	const facts = {
		heron: { kind: 'coil' },
		snapper: { kind: 'ratchet' },
		king: { kind: 'king', act: 'wiggle' },
	}
	const missing = []
	for (const [creature, { warning }] of Object.entries({
		...attacks,
		creature: { warning: 'creature.windup' },
	})) {
		const fact = facts[creature] ?? { kind: 'windup' }
		let take = 0
		await render(warning, () => {
			const before = ducks
			campaign.play(fact, null, { creature })
			take++
			if (ducks === before) missing.push(`${warning} take ${take} (${fact.kind})`)
		})
	}
	return missing
}

// A sound as the ear sorts it: how loud each half octave from 90 Hz up is, every 25 ms from its first moment, in dB.
const BANDS = 15
const STEP = 0.025
const FRAMES = 18 // under half a second: by then you have moved or been hit
const FLOOR = -36 // dB under its own loudest moment, where nobody listens any more
const heard = new WeakMap()
export function hear(buffer, speed = 1) {
	const known = heard.get(buffer) ?? {}
	heard.set(buffer, known)
	return (known[speed] ??= sort(buffer, speed))
}
function sort(buffer, speed) {
	const rate = buffer.sampleRate * speed
	const mono = buffer.mono()
	let peak = 0
	for (let i = 0; i < mono.length; i++) peak = Math.max(peak, Math.abs(mono[i]))
	const start = mono.findIndex((x) => Math.abs(x) > peak / 30)
	const size = Math.round(STEP * rate)
	const frames = Array.from({ length: FRAMES }, () => Array.from({ length: BANDS }, () => 0))
	for (let b = 0; b < BANDS; b++) {
		const w = (2 * Math.PI * 90 * 2 ** (b / 2)) / rate
		const alpha = Math.sin(w) / (2 * 2.9)
		const g = alpha / (1 + alpha)
		const a1 = (-2 * Math.cos(w)) / (1 + alpha)
		const a2 = (1 - alpha) / (1 + alpha)
		let x1 = 0
		let x2 = 0
		let y1 = 0
		let y2 = 0
		for (let t = 0; t < FRAMES; t++) {
			const from = start + t * size
			const to = Math.min(from + size, mono.length)
			let sum = 0
			for (let i = from; i < to; i++) {
				const x = mono[i]
				const y = g * (x - x2) - a1 * y1 - a2 * y2
				x2 = x1
				x1 = x
				y2 = y1
				y1 = y
				sum += y * y
			}
			frames[t][b] = sum / size
		}
	}
	// The ear is dull at the bottom: A-weighting.
	const weight = Array.from({ length: BANDS }, (_, b) => {
		const f = (90 * 2 ** (b / 2)) ** 2
		return (
			(1.2589 * (12194 ** 2 * f * f) ** 2) /
			((f + 20.6 ** 2) ** 2 * (f + 107.7 ** 2) * (f + 737.9 ** 2) * (f + 12194 ** 2) ** 2)
		)
	})
	const levels = frames.map((frame) => frame.map((x, b) => 10 * Math.log10(x * weight[b] + 1e-12)))
	const loud = Math.max(
		...frames.map((frame) => 10 * Math.log10(frame.reduce((n, x, b) => n + x * weight[b], 1e-12))),
	)
	const top = Math.max(...levels.flat())
	const soon = STEP * levels.findIndex((frame) => Math.max(...frame) > top - 10)
	return { loud, soon, frames: levels.map((frame) => frame.map((x) => Math.max(FLOOR, x - top))) }
}

// How unlike two sounds are, 0 to 1, whatever their level and with one moved up or down as much as an octave:
// the same sound at another pitch is still the same sound.
function apart(a, b) {
	let least = 1
	for (let shift = -2; shift <= 2; shift++) {
		let differs = 0
		let all = 0
		for (let t = 0; t < FRAMES; t++)
			for (let k = -2; k < BANDS + 2; k++) {
				const x = (a.frames[t][k] ?? FLOOR) - FLOOR
				const y = (b.frames[t][k + shift] ?? FLOOR) - FLOOR
				differs += Math.abs(x - y)
				all += Math.max(x, y)
			}
		least = Math.min(least, differs / all)
	}
	return least
}
// Between the two takes most alike, since the game may play either, and with one played slower or faster, which is
// how the game changes the pitch of a file.
const SPEEDS = [0.67, 0.8, 1, 1.25, 1.5]
export const unlike = (a, b) =>
	Math.min(...a.flatMap((x) => b.flatMap((y) => SPEEDS.map((v) => apart(hear(x), hear(y, v))))))

// What a player would find wrong with how an attacker sounds. The numbers say whether you can hear it, in time, and
// know who it is; whether it is a good sound is for Oskar's ears (.agents/skills/sound/SKILL.md).
const ALIKE = 0.25 // the same file at another pitch comes to 0.05, two takes of one breath to 0.3
const FAINT = 12 // dB under the smack of your own catch, which may come at the same moment
const LATE = 0.1 // seconds before a warning is as good as at its loudest
const LONG = 400 // ms that an attack may ring on in a fight (docs/sound.md)
export async function judge(who) {
	const faults = []
	const yours = hear((await listen('glove.catch'))[0]).loud
	const report = { faults }
	for (const what of ['warning', 'blow']) {
		const id = attacks[who][what]
		const takes = await listen(id)
		// Whoever could be mistaken for it.
		let nearest = { far: Infinity }
		for (const [name, theirs] of Object.entries(attacks)) {
			if (name === who) continue
			const same = id === theirs[what]
			const far = same ? 0 : unlike(takes, await listen(theirs[what]))
			if (far < nearest.far) nearest = { name, far }
		}
		const under = yours - Math.min(...takes.map((take) => hear(take).loud))
		report[what] = { id, ...nearest, under }
		if (nearest.far < ALIKE)
			faults.push([
				`${what} is not its own`,
				`${id} is ${nearest.far ? 'too like' : 'the same as'} the one of ${nearest.name}, whatever its pitch`,
			])
		if (under > FAINT)
			faults.push([
				`${what} is faint`,
				`${id} is ${Math.round(under)} dB under your own catch, and ${FAINT} is the most`,
			])
		if (what === 'warning') {
			const late = Math.max(...takes.map((take) => hear(take).soon))
			if (late > LATE)
				faults.push(['warning comes late', `${id} takes ${late.toFixed(2)} s to be heard`])
		} else {
			const tail = Math.max(...takes.map((take) => measure(take).tail))
			if (tail > LONG)
				faults.push(['blow rings on', `${id} lasts ${tail} ms, and ${LONG} is the most`])
		}
	}
	return report
}
