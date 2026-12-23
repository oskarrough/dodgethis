import { count, telemetryOn } from '../../core/telemetry.js'
import levels from './levels.json'

export const heltborgLevel = levels.length + 1

export function levelName(level) {
	if (!level) return 'Playground'
	const title = level === heltborgLevel ? 'Heltborg' : levels[level - 1].title
	return title && title !== String(level) ? `Level ${level} · ${title}` : `Level ${level}`
}

// Older links and bookmarks used a second number for the same tower.
export function campaignLevel(level) {
	if (level === 12) return heltborgLevel
	return Number.isInteger(level) && level >= 1 && level <= heltborgLevel ? level : 0
}

const bookmark = 'dodgethis.tempo.level'
export let currentLevel = 1
try {
	currentLevel = campaignLevel(Number(localStorage.getItem(bookmark))) || 1
} catch {
	// Private windows can still keep the bookmark until the tab closes.
}

export function rememberLevel(level) {
	currentLevel = level
	try {
		localStorage.setItem(bookmark, String(level))
	} catch {
		// Keep the bookmark in memory when storage is disabled.
	}
}

const worldKey = 'dodgethis.tempo.world'
let world

export function worldMemory() {
	// Wait for an ordinary walk. A preview never consults the World bookmark.
	if (world === undefined) {
		try {
			world = JSON.parse(localStorage.getItem(worldKey))
		} catch {
			world = null
		}
	}
	const { x, y, z, yaw, pitch } = world?.at ?? {}
	const valid = [x, y, z, yaw, pitch].every(Number.isFinite) && Math.abs(pitch) <= Math.PI / 2
	const cleared = new Set(Array.isArray(world?.cleared) ? world.cleared : [])
	// Saves from before portals were earned have used them freely, so they keep both.
	const played = valid || cleared.size > 0
	const earned = (flag) => (typeof flag === 'boolean' ? flag : played)
	return {
		at: valid ? { x, y, z, yaw: yaw % (Math.PI * 2), pitch } : null,
		cleared,
		bell: world?.bell === true,
		// The Water shortcut's lever, as the player last left it.
		water: world?.water === true,
		// The East Glass bell, as the player last rang it. Socket and ball power are never kept.
		glass: world?.glass === true,
		// Potter's Yard's kiln, once its bricks are down.
		kiln: world?.kiln === true,
		// The two portals that sleep until you have walked there.
		roofPortal: earned(world?.roofPortal),
		porchPortal: earned(world?.porchPortal),
		softClay: world?.softClay, // the pot checks these points against its own profile
	}
}

export function rememberWorld(
	at,
	cleared,
	bell,
	water = false,
	glass = false,
	kiln = false,
	softClay,
	{ roofPortal = false, porchPortal = false } = {},
) {
	world = {
		at,
		cleared: [...cleared],
		bell,
		water,
		glass,
		kiln,
		softClay,
		roofPortal,
		porchPortal,
	}
	try {
		localStorage.setItem(worldKey, JSON.stringify(world))
	} catch {
		// Home can still return to the walk in this tab.
	}
}

// How far a World save has come, each step told to Sentry once: entering the walk, starting
// a first Challenge, winning one, then starting a Challenge on a different island.
// Saves that had walked or cleared anything before this record existed are `legacy` and stay silent.
const journeyKey = 'dodgethis.tempo.journey'
const cohortShape = /^\d{4}-W\d{2}$/
let journey // read on the first step, so previews never look at it

function readJourney() {
	try {
		const saved = localStorage.getItem(journeyKey)
		if (saved === null) return null
		const record = JSON.parse(saved)
		if (record?.constructor !== Object) return { legacy: true }
		if (!record.legacy && !cohortShape.test(record.cohort)) return { legacy: true }
		return record
	} catch {
		// Without storage every visit would look new, so nothing is sent.
		return { legacy: true }
	}
}

// ISO week of the first entry, like 2026-W52.
function isoWeek(date) {
	const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
	day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7))
	const week = Math.ceil(((day - Date.UTC(day.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)
	return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

function keepJourney() {
	try {
		localStorage.setItem(journeyKey, JSON.stringify(journey))
		return true
	} catch {
		return false
	}
}

// The step is written down before it is sent, so a reload never counts it twice.
function tellJourney(step) {
	if (keepJourney()) count('world.progress', { step, cohort: journey.cohort })
}

// Called with the island's name for `started` and `won`. Previews never call this.
export function worldJourney(step, island) {
	if (!telemetryOn) return
	if (journey === undefined) journey = readJourney()
	if (!journey) {
		const { at, cleared } = worldMemory()
		journey = at || cleared.size > 0 ? { legacy: true } : { cohort: isoWeek(new Date()) }
		keepJourney()
	}
	if (journey.legacy) return
	if (step === 'entered' && !journey.entered) {
		journey.entered = true
		tellJourney('entered')
	} else if (step === 'started' && journey.entered) {
		if (!journey.started) {
			journey.started = true
			tellJourney('started')
		} else if (journey.won && !journey.continued && island !== journey.won) {
			journey.continued = true
			tellJourney('continued')
		}
	} else if (step === 'won' && journey.started && !journey.won) {
		journey.won = island
		tellJourney('won')
	}
}

// Every World Challenge round, by island and how it went. Walking up to the challenger starts a round, a retry
// starts another, and each ends once: won, lost, or abandoned by leaving before it was decided.
export function challengeRound(island, outcome) {
	count('challenge.round', { island, outcome })
}
