import { heltborg } from '../../src/home/heltborg.js'
import { catalogue, heltborgLevel, levelName } from '../../src/modes/campaign/catalogue.js'
import { districts, marks } from '../../src/modes/campaign/districts.js'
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
for (const { name, levels } of districts) {
	const group = document.createElement('article')
	group.innerHTML = `<h2>${name}</h2>`
	campaign.append(group)
	for (const [index, level] of levels.entries()) {
		const row = document.createElement('section')
		group.append(row)
		if (!level) {
			// Stand on the ring with the preceding fights won in a guest walk.
			const { x, y, z } = marks.find((mark) => mark.level === level)
			const friends = levels.slice(0, index).join(',')
			row.innerHTML = `<a href="/play?lands&at=${x},${y},${z},0,0&friends=${friends}"><span>${index + 1}. The Spillway</span><small>Press Enter in the ring</small></a>`
			continue
		}
		const { encounter, title } = catalogue.get(level)
		const url = `/play?level=${level}&from=studio`
		const picture = level === heltborgLevel ? heltborg : cast(encounter)
		row.innerHTML = `
			<a href="${url}" aria-label="Play ${levelName(level)}"><span>${index + 1}. ${title} <small>Level ${level}</small></span><div aria-hidden="true">${picture}</div></a>
			<a href="${url}&editor" aria-label="Edit ${levelName(level)}">Edit</a>`
	}
}

// World starts, for authored levels only; saved drafts of one island are not included.
const starts = document.querySelector('select[name="start"]')
for (let level = 1; level < heltborgLevel; level++) starts.add(new Option(levelName(level), level))
