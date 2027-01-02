// `bun run sound:check [words…] [--all]`: every sound's numbers (length, attack, tail, peak, rms, timbre centroid)
// against the docs/sound.md rules, rendered without a browser (scripts/ear.js). Prints the flagged uses; words pick
// uses by id, --all prints every use. A creature that attacks (`snapper`) also gets a verdict on its warning and blow.
// `--files` measures Oskar's library (sounds/osk-sfx/) instead; `--shortlist [words]` ranks library files for each
// use the words pick (every use without words) and writes the top five to sounds/shortlists.json for the board.
import { mkdirSync, writeFileSync } from 'node:fs'
import { attacks, checkDucking, hear, judge, listen } from './ear.js'
import { libraryNumbers, writeShortlists } from './sound-library.js'
import { check, measure } from '../studio/sound/numbers.js'
import { uses } from '../studio/sound/uses.js'

const args = process.argv.slice(2)
const words = args.filter((arg) => !arg.startsWith('--'))

if (args.includes('--files')) {
	const numbers = await libraryNumbers()
	const shown = Object.entries(numbers).filter(
		([path]) => !words.length || words.some((word) => path.includes(word)),
	)
	for (const [path, measures] of shown)
		console.log(
			`${path.padEnd(48)} ${measures.length} ms · attack ${measures.attack} · tail ${measures.tail} · peak ${measures.peak} · rms ${measures.rms} · ${measures.centroid} Hz`,
		)
	console.log(`${shown.length} of ${Object.keys(numbers).length} library files.`)
	process.exit(0)
}

const missing = await checkDucking()
for (const cue of missing) console.error(`${cue} did not duck the music`)
if (!missing.length) console.log('All attack warnings duck the music.')

const rows = []
const builtins = []
for (const [id, { source, music }] of Object.entries(uses)) {
	if (music) continue
	const takes = await listen(id)
	for (const [index, take] of takes.entries()) {
		const numbers = measure(take)
		// Shortlists still need one reference level per real id. Keep .windup at the end for check().
		if (!index) builtins.push({ id, source, numbers })
		rows.push({
			id: takes.length === 1 ? id : `${index + 1}/${takes.length} ${id}`,
			source,
			numbers,
		})
	}
}
const flags = check(rows)
mkdirSync('sounds', { recursive: true })
writeFileSync('sounds/builtins.json', JSON.stringify(builtins)) // the built-in levels shortlists match, for sound:sync
const shown = rows.filter((row) =>
	words.length
		? words.some((word) => row.id.includes(word))
		: args.includes('--all') || flags[row.id],
)
// 25 ms to a column, half an octave to a row, high notes on top.
const picture = (buffer) => {
	const { frames } = hear(buffer)
	return frames[0]
		.map((_, b) => {
			const hz = Math.round(90 * 2 ** (b / 2))
			return `${String(hz).padStart(6)} Hz ${frames.map((f) => ' ░▒▓█'[Math.ceil((f[b] + 36) / 9)]).join('')}`
		})
		.reverse()
		.join('\n')
}
const pad = (value, width) => String(value).padStart(width)
console.log(
	`${'use'.padEnd(22)} ${pad('ms', 5)} ${pad('atk', 4)} ${pad('tail', 5)} ${pad('peak', 6)} ${pad('rms', 6)} ${pad('Hz', 6)}`,
)
for (const { id, numbers } of shown)
	console.log(
		numbers
			? `${id.padEnd(22)} ${pad(numbers.length, 5)} ${pad(numbers.attack, 4)} ${pad(numbers.tail, 5)} ${pad(numbers.peak, 6)} ${pad(numbers.rms, 6)} ${pad(numbers.centroid, 6)}  ${(flags[id] ?? []).join('; ')}`
			: `${id.padEnd(22)} silent`,
	)
console.log(`${Object.keys(flags).length} of ${rows.length} takes flagged.`)
async function pictures(id) {
	const takes = await listen(id)
	for (const [i, take] of takes.entries())
		console.log(`\n${id}${takes.length > 1 ? ` take ${i + 1}` : ''}\n${picture(take)}`)
}
for (const id of words.filter((word) => uses[word] && !uses[word].music)) await pictures(id)
for (const who of Object.keys(attacks).filter((name) => words.includes(name))) {
	const { faults, ...heard } = await judge(who)
	for (const [what, { id, name, far, under }] of Object.entries(heard)) {
		const level = `${Math.abs(Math.round(under))} dB ${under > 0 ? 'under' : 'over'}`
		console.log(
			`\n${who}'s ${what}, ${id}: ${level} your own catch, ${far.toFixed(2)} from ${name}'s, the nearest (0.25 at least)`,
		)
		await pictures(id)
	}
	for (const [fault, how] of faults) console.log(`  ${fault}: ${how}`)
}

if (args.includes('--shortlist')) {
	const selected = builtins.filter(
		({ id }) => !words.length || words.some((word) => id.includes(word)),
	)
	const lists = await writeShortlists(selected)
	for (const id of Object.keys(lists).filter((id) => selected.some((row) => row.id === id)))
		console.log(
			`${id}: ${lists[id].map((candidate) => `${candidate.file} ×${candidate.gain}`).join(', ')}`,
		)
	console.log(`Shortlists for ${selected.length} uses in sounds/shortlists.json.`)
}
process.exit(missing.length ? 1 : 0)
