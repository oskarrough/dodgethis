import { count, distribution, place, telemetryOn } from '../../core/telemetry.js'
import levels from './levels.json'
import { trials } from './playground-trials.js'
import { savedGames } from './saved-games.js'

export const heltborgLevel = levels.length + 1

// These fights end with a rematch, not a portal. Playground trials draw on the same
// encounters, but keep their own drafts.
export const standaloneLevels = new Map([
	[12, trials.get('chase')],
	[13, trials.get('chase-2')],
	...['borrowed', 'floors', 'wheel', 'nido', 'king'].map((id) => [id, trials.get(id)]),
])
export const levelIds = [
	...Array.from({ length: heltborgLevel }, (_, i) => i + 1),
	...standaloneLevels.keys(),
]

export function levelName(level) {
	if (!level) return 'Playground'
	const title = (standaloneLevels.get(level) ?? levels[level - 1])?.title
	if (typeof level === 'string') return title
	return title && title !== String(level) ? `Level ${level} · ${title}` : `Level ${level}`
}

export function campaignLevel(value) {
	const level = Number(value) || value
	return levelIds.includes(level) ? level : 0
}

// World times go back with the tally in its one save. Only own-link fights use
// browser records, one key apiece so another tab can improve a different time.
const localBests = {}
export function recordClear(fight, tenths, bests = localBests) {
	const local = bests === localBests
	const key = `dodgethis.tempo.best.${fight}`
	const valid = (t) => (Number.isSafeInteger(t) && t > 0 ? t : Infinity)
	let best = valid(bests[fight])
	if (local) {
		try {
			best = Math.min(best, valid(Number(localStorage.getItem(key))))
			if (tenths < best) localStorage.setItem(key, String(tenths))
		} catch {
			// With storage blocked, this page still remembers a rematch.
		}
	}
	bests[fight] = Math.min(best, tenths)
	return best === Infinity ? null : best
}

// Open once per walk, never in a preview. Both the tally and the rescued bell
// belong to this particular game, not to the browser or a previous walk.
export function worldMemory(gameId, onFailure) {
	let shelf = savedGames()
	const slot = shelf?.games.findIndex((game) => game?.gameId === gameId) ?? -1
	if (slot === -1) {
		onFailure(shelf ? 'changed' : 'blocked')
		return null
	}
	const world = shelf.games[slot]
	const { x, y, z, yaw, pitch } = world?.at ?? {}
	const valid = [x, y, z, yaw, pitch].every(Number.isFinite) && Math.abs(pitch) <= Math.PI / 2
	const cleared = new Set(Array.isArray(world?.cleared) ? world.cleared : [])
	// A walk begun before a portal had to be earned keeps it open.
	const played = valid || cleared.size > 0
	const earned = (flag) => (typeof flag === 'boolean' ? flag : played)
	return {
		// The walk can become a preview. Even the rooms already holding this memory
		// must forget what happens from here on. Only a fresh walk can save again.
		stopSaving() {
			shelf = null
		},
		remember(changes) {
			if (!shelf) return false
			const failure = shelf.remember(changes, slot)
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
		combatBests: world.combatBests?.constructor === Object ? world.combatBests : {},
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
		// His three little ones are up, and the lamp by the stairs burns.
		little: world?.little === true,
		// The guácharo has shown itself. Until then it comes on the first night you bring.
		guacharo: world?.guacharo === true,
		// The stick owl's sticks by his doors, and how long until he is next about (stick-owl.js).
		stickOwl: world?.stickOwl,
		// You have called the wind home from a fall, so the next fall is yours to fly.
		swoops: world?.swoops === true,
		nido: world?.nido === true,
		// The glazier's yard behind the Baths is won.
		glazier: world?.glazier === true,
		// The pot by the workshop has been fired: you have won at the Wheel.
		wheel: world?.wheel === true,
		// The three bells of the borrowed shot, rung.
		borrowed: world?.borrowed === true,
		// The king has lost his crown to you, and carries you about.
		king: world?.king === true,
		// The rosette on the Copycat's bridge, catch friendship, and best winning race time (seconds).
		copycat: world?.copycat === true,
		copycatCatch: world?.copycatCatch === true,
		copycatBest:
			Number.isFinite(world?.copycatBest) && world.copycatBest > 0 ? world.copycatBest : null,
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

// A discovery counts once per walk, without making a new mark in the save.
export function discoveries() {
	const seen = new Set()
	return (find) => {
		if (!telemetryOn || seen.has(find)) return
		seen.add(find)
		count('world.find', { find })
	}
}

// A direct link and its World Challenge share an island, but not a place.
function levelIsland(level) {
	if (level === heltborgLevel) return 'heltborg'
	if (level === 'floors') return 'glazier'
	return typeof level === 'number' ? `island-level-${level}` : level
}

// A World Challenge counts one entry and every restart, even after a loss. A level
// counts each attempt separately. Pausing keeps the attempt; a portal starts another.
export function challengeRound(signal, clock, inWorld) {
	if (!telemetryOn) return
	const worldIsland = inWorld ? place : null
	if (worldIsland) count('challenge.round', { island: worldIsland, outcome: 'started' })
	let attempt = null
	function start(level) {
		if (attempt) return
		const tags = { island: worldIsland ?? levelIsland(level), place }
		attempt = { level, tags, start: clock() }
		// Some World rooms have no time on the replay.
		if (level) count('challenge.attempt', { ...tags, outcome: 'started' })
	}
	function end(outcome, seconds) {
		if (worldIsland && (attempt || outcome === 'retried'))
			count('challenge.round', { island: worldIsland, outcome })
		if (!attempt) return
		const { level, tags, start } = attempt
		attempt = null
		// The active clock starts at the restored checkpoint; the result card keeps the whole climb.
		if (worldIsland)
			distribution('challenge.duration', clock() - start, 'second', { ...tags, outcome })
		if (!level) return
		count('challenge.attempt', { ...tags, outcome })
		if (outcome === 'won') distribution('challenge.clear_time', seconds, 'second', tags)
	}
	const leave = () => end('abandoned')
	signal.addEventListener('abort', leave)
	window.addEventListener(
		'pagehide',
		(event) => {
			if (!event.persisted) leave()
		},
		// Tally before the SDK flushes, even if it loaded before the fight.
		{ signal, capture: true },
	)
	return { start, end }
}
