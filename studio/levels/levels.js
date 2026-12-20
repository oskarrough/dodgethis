import { heltborg } from '../../src/home/heltborg.js'
import { heltborgLevel, levelName } from '../../src/modes/campaign/progress.js'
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
for (let level = 1; level <= heltborgLevel; level++) {
	const link = document.createElement('a')
	link.href = `/?mode=jars&level=${level}&editor&from=studio`
	link.ariaLabel = `Edit ${levelName(level)}`
	const picture = level === heltborgLevel ? heltborg : cast(levels[level - 1])
	link.innerHTML = `<span>${levelName(level)}</span><div aria-hidden="true">${picture}</div>`
	campaign.append(link)
}

const playground = document.querySelector('[aria-label="Playground"]')
for (const [id, draft] of trials) {
	const link = document.createElement('a')
	link.className = 'room'
	link.href = `/?mode=jars&trial=${id}&from=studio`
	link.textContent = draft.title
	playground.append(link)
}

// World starts, for authored levels only; saved drafts of one island are not included.
const starts = document.querySelector('select[name="start"]')
for (let level = 1; level <= levels.length; level++) starts.add(new Option(levelName(level), level))
