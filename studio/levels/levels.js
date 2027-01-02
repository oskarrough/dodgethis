import { heltborg } from '../../src/home/heltborg.js'
import { catalogue, heltborgLevel, levelName } from '../../src/modes/campaign/catalogue.js'
import { districts } from '../../src/modes/campaign/districts.js'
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

function rowOf(level, place = '') {
	const { encounter, title } = catalogue.get(level)
	const row = document.createElement('section')
	const name = levelName(level)
	const url = `/play?level=${level}&from=studio`
	const picture = level === heltborgLevel ? heltborg : cast(encounter)
	const extra = [
		level === 5 && ['cutin', 'Cut in'],
		encounter?.balcony && ['trial=leap', 'Time your leaps'],
		// Nido and Lantern shot keep their own light.
		!encounter?.nido && ['lantern', 'By lantern'],
		['editor', 'Edit'],
	].filter(Boolean)
	row.innerHTML = `
		<a href="${url}" aria-label="Play ${name}"><span>${place}${title} <small>Level ${level}</small></span><div aria-hidden="true">${picture}</div></a>
		${extra.map(([param, text]) => `<a href="${url}&${param}" aria-label="${text}: ${name}">${text}</a>`).join('')}`
	return row
}

const campaign = document.querySelector('.level-list')
function addGroup(name, rows) {
	const group = document.createElement('article')
	group.innerHTML = `<h2>${name}</h2>`
	group.append(...rows)
	campaign.append(group)
}

// First the levels no land has yet, so that a new one is easy to find and can't go missing.
const placed = new Set(districts.flatMap(({ levels }) => levels))
const latest = [...catalogue.keys()].filter((level) => !placed.has(level))
if (latest.length)
	addGroup(
		'Latest',
		latest.map((level) => rowOf(level)),
	)
for (const { name, levels } of districts)
	addGroup(
		name,
		levels.map((level, i) => rowOf(level, `${i + 1}. `)),
	)

// World starts, for authored levels only; saved drafts of one island are not included.
const starts = document.querySelector('select[name="start"]')
for (let level = 1; level < heltborgLevel; level++) starts.add(new Option(levelName(level), level))
