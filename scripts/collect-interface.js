// The two Studio pages show a handful of cards, not a match. Resolve their display data
// here, after the mod tables are current, so the browser never loads the registries.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { presetKeys } from '../src/core/intents.js'
import { HEROES, listedHeroes } from '../src/modes/moba/heroes.js'
import { look } from '../src/modes/moba/look.js'
import { abilityCard, cardHtml, clockCard } from '../src/modes/moba/tooltip.js'
import { talentSheet } from '../src/modes/moba/talents-view.js'
import { rowLevel } from '../src/modes/moba/talents.js'
import { mapLayout, maps, playableMaps } from '../src/modes/moba/maps/all-maps.js'

function write(name, data) {
	const path = new URL(`../runs/${name}.json`, import.meta.url)
	const json = JSON.stringify(data)
	if (existsSync(path) && readFileSync(path, 'utf8') === json) return
	mkdirSync(new URL('.', path), { recursive: true })
	writeFileSync(path, json)
}

// Keep the woodcut's geometry, not the whole map or thousands of SVG strokes.
function landscape(map) {
	const { name, bounds, boxes, pillars, structures, spawns, lanes, brush, gaps, camps, settings } =
		mapLayout(map)
	return {
		map,
		name,
		look: maps[map].cut(),
		layout: {
			bounds,
			boxes,
			pillars,
			structures,
			spawns,
			lanes,
			brush,
			gaps,
			camps,
			settings: { flag: settings?.flag },
		},
	}
}

export function collectInterface() {
	const keys = presetKeys('moba')
	const abilities = Object.values(HEROES.ibis.abilities)
		.filter(Boolean)
		.map((ability, i) => ({
			id: ability.id,
			icon: ability.icon,
			key: keys[i],
			stats: { cooldown: ability.stats.cooldown },
			html: cardHtml(abilityCard(ability, { key: keys[i] })),
		}))
	write('studio-kit', {
		abilities,
		ibis: HEROES.ibis.icon,
		kappa: HEROES.kappa.icon,
		bars: look.healthBars,
	})
	write('studio-guide', {
		heroes: listedHeroes({ party: true, debug: true }).map(({ id, name, icon }) => ({
			id,
			name,
			icon,
		})),
		maps: playableMaps
			.filter((id) => maps[id].splash !== false)
			.sort((a, b) => Number(!!maps[a].party) - Number(!!maps[b].party))
			.map(landscape),
		clock: cardHtml(clockCard({ elapsed: 54, nextWave: 6 })),
		talents: talentSheet('ibis'),
		first: rowLevel(0),
	})
}
