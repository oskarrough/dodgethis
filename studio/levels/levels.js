import { heltborg } from '../../src/home/heltborg.js'
import { catalogue, heltborgLevel, levelName } from '../../src/modes/campaign/catalogue.js'
import { creatureStamp } from '../../src/modes/campaign/stamps.js'

// The opening cast, followed by the creatures due to arrive from the rings.
function cast({ jars, snappers = [], alfils = [], zones = [] }) {
	return [...jars, ...snappers, ...alfils.map(() => ({ preset: 'alfil' })), ...zones]
		.map(({ preset, count = 1 }) =>
			`<svg viewBox="-1.25 -1.25 2.5 2.5" stroke="currentColor" stroke-width=".1">${creatureStamp(preset)}</svg>`.repeat(
				count,
			),
		)
		.join('')
}

const campaign = document.querySelector('.level-list')
for (const [level, { encounter }] of catalogue) {
	const row = document.createElement('section')
	const name = levelName(level)
	const url = `/play?level=${level}&from=studio`
	const picture = level === heltborgLevel ? heltborg : cast(encounter)
	row.innerHTML = `
		<a href="${url}" aria-label="Play ${name}"><span>${name}</span><div aria-hidden="true">${picture}</div></a>
		<a href="${url}&editor" aria-label="Edit ${name}">Edit</a>`
	campaign.append(row)
}

// World starts, for authored levels only; saved drafts of one island are not included.
const starts = document.querySelector('select[name="start"]')
for (let level = 1; level < heltborgLevel; level++) starts.add(new Option(levelName(level), level))
