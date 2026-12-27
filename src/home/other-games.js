import { createCornerNav } from '../core/corner-nav.js'
import { createBackdrop } from '../modes/moba/front/backdrop.js'
import { briefs, groups } from './briefs.js'
import { bonusPaper, tileHtml } from './tiles.js'
import { woodcut } from './woodcut.js'
import { parseMatchSetup } from '../modes/moba/setup.js'
import { playableMaps, mapLayout, maps as mapManifests } from '../modes/moba/maps/all-maps.js'

const dodgeball = `<button type="button" class="front-bonus" data-mode="dodgeball">
		${bonusPaper}
		<svg class="front-glyph" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="22"/><path fill="none" d="M12 25 Q34 27 41 53 M25 10 Q24 33 11 41 M41 11 Q38 34 53 41"/></svg>
		<span class="front-bonus-name">Dodgeball</span>
	</button>`

export function otherGamesHtml() {
	const maps = playableMaps
		.filter((id) => mapManifests[id].splash !== false)
		.map((id) => {
			const layout = mapLayout(id)
			const name = layout.name
			// Every map is cut from its own layout, so the card shows the map you'll play.
			const picture = woodcut(id, layout, mapManifests[id].cut())
			const group = mapManifests[id].party ? 'dungeon' : 'versus'
			return { mode: 'moba', map: id, name, picture, ...briefs[id], group }
		})
		// The versus maps first, then the dungeon on its own: a different game, set apart.
		.sort((a, b) => (a.group === 'dungeon') - (b.group === 'dungeon'))

	return `<div class="front-tiles front-modes" role="group" aria-label="Game or map">
					<div class="front-maps">${Object.entries(groups)
						.map(([group, heading]) => [
							group,
							heading,
							maps.filter((tile) => tile.group === group),
						])
						.filter(([, , tiles]) => tiles.length)
						.map(
							([group, heading, tiles]) =>
								`<section class="front-group" data-group="${group}" aria-label="${heading}">${tiles.map((tile) => tileHtml(tile, maps.indexOf(tile))).join('')}</section>`,
						)
						.join('')}</div></div>
				<p class="front-brief" aria-live="polite" hidden></p>
				<div class="front-bonuses">${dodgeball}</div>
				<a class="front-tools" href="/studio">Developer tools</a>`
}

export function suggestedHero(mapId) {
	return mapManifests[mapId]?.suggestedHero
}

export { briefs, createBackdrop, createCornerNav, parseMatchSetup }
