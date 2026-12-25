import { heltborg } from '../../src/home/heltborg.js'
import {
	heltborgLevel,
	levelIds,
	levelName,
	standaloneLevels,
} from '../../src/modes/campaign/progress.js'
import levels from '../../src/modes/campaign/levels.json'
import { creatureStamp } from '../../src/modes/campaign/stamps.js'
import { trials } from '../../src/modes/campaign/playground-trials.js'

// The opening cast, followed by the creatures due to arrive from the rings.
function cast({ jars, snappers = [], zones = [] }) {
	return [...jars, ...snappers, ...zones]
		.map(({ preset, count = 1 }) =>
			`<svg viewBox="-1.25 -1.25 2.5 2.5" stroke="currentColor" stroke-width=".1">${creatureStamp(preset)}</svg>`.repeat(
				count,
			),
		)
		.join('')
}

const campaign = document.querySelector('.level-list')
for (const level of levelIds) {
	const row = document.createElement('section')
	const name = levelName(level)
	const url = `/?mode=jars&level=${level}&from=studio`
	const picture =
		level === heltborgLevel ? heltborg : cast(standaloneLevels.get(level) ?? levels[level - 1])
	row.innerHTML = `
		<a href="${url}" aria-label="Play ${name}"><span>${name}</span><div aria-hidden="true">${picture}</div></a>
		<a href="${url}&editor" aria-label="Edit ${name}">Edit</a>`
	campaign.append(row)
}

const playground = document.querySelector('[aria-label="Playground"]')
const graduated = new Set(standaloneLevels.values())
for (const [id, draft] of trials) {
	if (graduated.has(draft)) continue
	const link = document.createElement('a')
	link.className = 'room'
	link.href = `/?mode=jars&trial=${id}&from=studio`
	link.textContent = draft.title
	if (id === '3') playground.lastElementChild.before(link)
	else playground.append(link)
}

// World starts, for authored levels only; saved drafts of one island are not included.
const starts = document.querySelector('select[name="start"]')
for (let level = 1; level <= levels.length; level++) starts.add(new Option(levelName(level), level))
