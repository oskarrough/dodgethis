import levels from './jars-levels.json'

export const towerLevel = levels.length + 1

// Older links and bookmarks used a second number for the same tower.
export function campaignLevel(level) {
	if (level === 12) return towerLevel
	return Number.isInteger(level) && level >= 1 && level <= towerLevel ? level : 0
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
