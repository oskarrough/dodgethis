import levels from './jars-levels.json'

export const towerLevel = levels.length + 1
export const finaleLevel = towerLevel + 1
const bookmark = 'dodgethis.tempo.level'
export let currentLevel = 1
try {
	const saved = Number(localStorage.getItem(bookmark))
	if (Number.isInteger(saved) && saved >= 1 && saved <= finaleLevel) currentLevel = saved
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
