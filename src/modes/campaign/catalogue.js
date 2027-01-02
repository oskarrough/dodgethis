import level31 from './level-relevo.json'
import bajada from './level-bajada.json'
import gradas from './level-gradas.json'
import level26 from './level-colonnade.json'
import level25 from './level-hot-clay.json'
import spillway from './level-spillway.json'
import stepBack from './level-step-back.json'
import veronica from './level-veronica.json'
import lantern from './level-lantern.json'
import peaje from './level-peaje.json'
import levels from './levels.json'
import afterYou from './playground-after-you.json'
import borrowed from './playground-borrowed.json'
import crossfire from './playground-chase-2.json'
import spearfisher from './playground-chase-3.json'
import shutters from './playground-chase-4.json'
import chase from './playground-chase.json'
import floors from './playground-floors.json'
import gaban from './playground-gaban.json'
import king from './playground-king.json'
import nido from './playground-nido.json'
import wheel from './playground-wheel.json'

// Numbers belong to the fights, not the order in which you find them. Heltborg's
// encounter is cut from its architecture. Five victories have flags of their own
// in the World save; the others go in `cleared` under the name of their island.
export const heltborgLevel = 11
// Three with a court of their own: courts/spillway.js, courts/bajada.js and courts/gradas.js.
export const spillwayLevel = 27
export const bajadaLevel = 29
export const gradasLevel = 32
export const catalogue = new Map([
	...levels.map((encounter, i) => [i + 1, { encounter }]),
	// All rebuilt, so their times are kept apart from those of the old fights.
	[2, { encounter: levels[1], timeBySeed: true }],
	[4, { encounter: levels[3], timeBySeed: true }],
	[5, { encounter: levels[4], timeBySeed: true }],
	[6, { encounter: levels[5], timeBySeed: true }],
	[8, { encounter: levels[7], timeBySeed: true }],
	// High Bastion's cast changed: its new times stand apart from the old ones.
	[9, { encounter: levels[8], timeBySeed: true }],
	[10, { encounter: levels[9], timeBySeed: true }],
	[heltborgLevel, { island: 'heltborg' }],
	[12, { encounter: chase, legacy: 'chase' }],
	[13, { encounter: crossfire, legacy: 'chase-2' }],
	[14, { encounter: spearfisher, legacy: 'chase-3' }],
	[15, { encounter: shutters, legacy: 'chase-4' }],
	[16, { encounter: borrowed, legacy: 'borrowed', flag: 'borrowed' }],
	[17, { encounter: floors, legacy: 'floors', flag: 'glazier', timeBySeed: true }],
	[18, { encounter: wheel, legacy: 'wheel', flag: 'wheel', timeBySeed: true }],
	[19, { encounter: nido, legacy: 'nido', flag: 'nido' }],
	[20, { encounter: king, legacy: 'king', flag: 'king' }],
	[21, { encounter: afterYou, legacy: 'after-you', timeBySeed: true }],
	[22, { encounter: gaban, legacy: 'gaban', timeBySeed: true }],
	[23, { encounter: peaje }],
	[24, { encounter: lantern, lamplit: true }],
	[25, { encounter: level25 }],
	[26, { encounter: level26 }],
	// Its wins were saved under this name before it had a number.
	[spillwayLevel, { encounter: spillway, island: 'spillway', timeBySeed: true }],
	[28, { encounter: veronica }],
	[bajadaLevel, { encounter: bajada }],
	[30, { encounter: stepBack }],
	[31, { encounter: level31, timeBySeed: true }],
	[gradasLevel, { encounter: gradas, arcadeOnly: true }],
])
for (const [level, entry] of catalogue) {
	entry.island ??= entry.flag ?? `island-level-${level}`
	entry.title = entry.encounter?.title ?? 'Heltborg'
}

export function levelName(level) {
	return level ? `Level ${level} · ${catalogue.get(level).title}` : 'Playground'
}

export function campaignLevel(value) {
	const level = Number(value)
	return catalogue.has(level) && String(level) === String(value) ? level : 0
}

// Count each fight once, without changing either record or what opens on the walk. One that only the
// Arcade has a door to is kept in the save, but the World has no place to win it.
export function winCount(cleared, flags) {
	let won = 0
	for (const { island, flag, arcadeOnly } of catalogue.values())
		if (!arcadeOnly && (cleared.has(island) || (flag && flags[flag] === true))) won++
	return won
}
