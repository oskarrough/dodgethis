// Which jukebox score the World plays where you stand. Scenes are the names in SONGS (src/core/music.js).
// A tune changes only after you have stayed in a new region a while, and the bridges between regions
// keep whatever is playing, so a short link or a step over a border never restarts a song.

const SETTLE = 2.5 // seconds in a new region before its song takes over

// Regions by island: Potter's Yard and Heltborg bookend the walk with the main theme; the Aqueduct
// is home; the Baths, sluice, quay and Water stair are Water; Mirrors and Altamesa are the islands
// `mirrors` and `altamesa` that courts/regions.js builds.
const SONG = {
	yard: 'theme',
	aqueduct: 'rain-check',
	water: 'flagfall',
	mirrors: 'close-shave',
	altamesa: 'altamesa',
	heltborg: 'theme',
}
const byName = {
	basin: 'water',
	water: 'water',
	remanso: 'water',
	'water-stair': 'water',
	mirrors: 'mirrors',
	altamesa: 'altamesa',
}
const byLevel = { 1: 'yard', 2: 'aqueduct', 5: 'water', 6: 'water' }

// The region an island belongs to, null for the bridges and landings between (keep the tune).
export function regionOf(island) {
	if (!island) return null
	if (island.heltborg) return 'heltborg'
	if (byName[island.name]) return byName[island.name]
	if (island.level) return byLevel[island.level] ?? 'aqueduct' // other courts share the home score
	return null
}

export const songOf = (region) => SONG[region] ?? null

// Call tick(dt, island) with the island under the player (null while airborne or between regions).
export function createRegionMusic(setScene, initial = 'lobby') {
	let playing = initial
	let candidate = null
	let held = 0
	return {
		// Take a region's song now, without waiting: on arrival and on return from a challenge.
		// True when the place has a song.
		sync(island) {
			const song = songOf(regionOf(island))
			candidate = null
			if (!song) return false
			playing = song
			setScene(song)
			return true
		},
		tick(dt, island) {
			const song = songOf(regionOf(island))
			if (!song || song === playing) {
				candidate = null
				return
			}
			if (song !== candidate) {
				candidate = song
				held = 0
			}
			held += dt
			if (held < SETTLE) return
			playing = song
			candidate = null
			setScene(song)
		},
	}
}
