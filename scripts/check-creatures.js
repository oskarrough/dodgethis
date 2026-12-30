// Names what a creature still lacks: its line in creatures/roster.js or one of its sounds.
import { readFileSync } from 'node:fs'
import { roster } from '../src/modes/campaign/creatures/roster.js'
import { sounds } from '../src/modes/campaign/sound-uses.js'

const root = 'src/modes/campaign'
const list = `${root}/creatures/roster.js`
const errors = []
const voices = new Set(
	Object.values(roster).flatMap((creature) => creature.voice ?? []), // a rule may keep a state and say nothing
)
for (const voice of voices)
	if (!Object.keys(sounds).some((id) => id.startsWith(`${voice}.`)))
		errors.push(`${list}: '${voice}' has no '${voice}.…' sound in ${root}/sound-uses.js`)
for (const [, name] of readFileSync(`${root}/sim.js`, 'utf8').matchAll(/\bkeep\('(\w+)'/g))
	if (!roster[name]) errors.push(`${root}/sim.js keeps '${name}': declare it in ${list}`)
for (const file of new Bun.Glob(`${root}/**/*.js`).scanSync()) {
	const code = readFileSync(file, 'utf8')
	const said = code.matchAll(/(?:emit\(|kind: )'(\w+)',(?: \{)? act\b(?:: '(\w+)')?/g)
	for (const [, voice, act] of said)
		if (!voices.has(voice)) errors.push(`${file}: '${voice}' speaks, so give it a voice in ${list}`)
		else if (act && !sounds[`${voice}.${act}`])
			errors.push(`${file}: no '${voice}.${act}' sound in ${root}/sound-uses.js`)
}
if (errors.length) {
	console.error(errors.join('\n'))
	process.exitCode = 1
}
