import { count, telemetryOn } from '../../core/telemetry.js'
import levels from './levels.json'
import { savedGames } from './saved-games.js'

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

// Open once per walk, never in a preview. Both the tally and the rescued bell
// belong to this particular game, not to the browser or a previous walk.
export function worldMemory(onFailure) {
	let shelf = savedGames()
	if (!shelf) onFailure('blocked')
	const world = shelf?.games[shelf.current]
	const { x, y, z, yaw, pitch } = world?.at ?? {}
	const valid = [x, y, z, yaw, pitch].every(Number.isFinite) && Math.abs(pitch) <= Math.PI / 2
	const cleared = new Set(Array.isArray(world?.cleared) ? world.cleared : [])
	// A walk begun before a portal had to be earned keeps it open.
	const played = valid || cleared.size > 0
	const earned = (flag) => (typeof flag === 'boolean' ? flag : played)
	return {
		remember(changes) {
			if (!shelf) return false
			const failure = shelf.remember(changes)
			if (!failure) return true
			shelf = null
			onFailure(failure)
			return false
		},
		journey: world?.journey,
		reunited: world?.reunited === true,
		// The ferry's lanterns you have seen open. Games from before this was kept have seen all they earned.
		lanterns: world?.lanterns,
		at: valid ? { x, y, z, yaw: yaw % (Math.PI * 2), pitch } : null,
		cleared,
		bell: world?.bell === true,
		// How often you have called the ball home, until the hand has no more need to show you.
		called: Number.isInteger(world?.called) ? world.called : 0,
		// The Water shortcut's lever, as the player last left it.
		water: world?.water === true,
		// The East Glass bell, as the player last rang it. Socket and ball power are never kept.
		glass: world?.glass === true,
		// Potter's Yard's kiln, once its bricks are down.
		kiln: world?.kiln === true,
		// The small pot past the west bridge has his door open.
		doorkeeper: world?.doorkeeper === true,
		// The guácharo has shown itself. Until then it comes on the first night you bring.
		guacharo: world?.guacharo === true,
		nido: world?.nido === true,
		// The glazier's yard behind the Baths is won.
		glazier: world?.glazier === true,
		// The pot by the workshop has been fired: you have won at the Wheel.
		wheel: world?.wheel === true,
		// The three bells of the borrowed shot, rung.
		borrowed: world?.borrowed === true,
		// The king has lost his crown to you, and carries you about.
		king: world?.king === true,
		// Each end of the bay crossing remembers its own visit.
		roofPortal: earned(world?.roofPortal),
		porchPortal: earned(world?.porchPortal),
		orchardPortal: earned(world?.orchardPortal),
		bastionPortal: earned(world?.bastionPortal),
		outfit: world?.outfit, // the washing line checks it against the tunics there are
		softClay: world?.softClay, // the pot checks these points against its own profile
	}
}

// How far a World save has come, each step told to Sentry once: entering the walk, starting
// a first Challenge, winning one, then starting a Challenge on a different island.
// Saves that had walked or cleared anything before this record existed are `legacy` and stay silent.
const cohortShape = /^\d{4}-W\d{2}$/

// ISO week of the first entry, like 2026-W52.
function isoWeek(date) {
	const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
	day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7))
	const week = Math.ceil(((day - Date.UTC(day.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)
	return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

// The step is written down before it is sent, so a reload never counts it twice.
export function worldJourney(memory, step, island) {
	if (!telemetryOn) return
	if (!memory.journey) {
		memory.journey =
			memory.at || memory.cleared.size ? { legacy: true } : { cohort: isoWeek(new Date()) }
		if (memory.journey.legacy) memory.remember({ journey: memory.journey })
	}
	const { journey } = memory
	if (journey.legacy || !cohortShape.test(journey.cohort)) return
	function tellJourney(event) {
		if (memory.remember({ journey }))
			count('world.progress', { step: event, cohort: journey.cohort })
	}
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
