// Listens to every creature that attacks in the campaign and names what a player would hear wrong: a warning or an
// attack that could be somebody else's, one too faint for a fight, a warning that comes late, a creature nobody can
// audition on the sound board. `bun run sound:check snapper` prints one creature's numbers.
// See .agents/skills/sound/SKILL.md.
import { readFileSync } from 'node:fs'
import { attacks, judge, sounds } from './ear.js'
import T from '../src/modes/campaign/tune.js'

// What was wrong when the check was made. Only ever take lines away: mend the sound and the check asks you to
// delete its line. A new creature gets none.
const list = 'scripts/sound-faults.txt'
const known = new Set(readFileSync(list, 'utf8').split('\n').filter(Boolean))
const met = new Set()
const errors = []
const report = (line, how) => {
	met.add(line)
	if (!known.has(line)) errors.push(`${line}: ${how}`)
}

const table = 'src/modes/campaign/sound-uses.js'
for (const id of new Set(T.shooters.map((shooter) => shooter.id)))
	if (!attacks[id])
		report(`${id} has no attack to hear`, `give it a warning and a blow in \`attacks\` in ${table}`)
for (const [who, { warning, blow }] of Object.entries(attacks)) {
	const missing = [warning, blow].filter((id) => !sounds[id])
	for (const id of missing) errors.push(`${who}: there is no '${id}' in ${table}`)
	if (!missing.length)
		for (const [fault, how] of (await judge(who)).faults) report(`${who} ${fault}`, how)
}
for (const path of new Bun.Glob('src/modes/campaign/creatures/*.js').scanSync())
	if (/\b(playSample|blip|noise)\(/.test(readFileSync(path, 'utf8')))
		report(
			`${path.split('/').at(-1)} is not on the sound board`,
			`give its sounds a line each in ${table} and play them with playSound, so Oskar can hear and swap them`,
		)
for (const line of known)
	if (!met.has(line)) errors.push(`${line}: no longer. Delete the line from ${list}`)
if (errors.length) console.error(errors.join('\n'))
process.exit(errors.length ? 1 : 0)
