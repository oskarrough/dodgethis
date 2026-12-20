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
try {
	world = JSON.parse(localStorage.getItem(worldKey))
} catch {
	// A broken bookmark or unavailable storage starts a fresh walk.
}

export function worldMemory() {
	const { x, y, z, yaw, pitch } = world?.at ?? {}
	const valid = [x, y, z, yaw, pitch].every(Number.isFinite) && Math.abs(pitch) <= Math.PI / 2
	return {
		at: valid ? { x, y, z, yaw: yaw % (Math.PI * 2), pitch } : null,
		cleared: new Set(Array.isArray(world?.cleared) ? world.cleared : []),
		bell: world?.bell === true,
	}
}

export function rememberWorld(at, cleared, bell) {
	world = { at, cleared: [...cleared], bell }
	try {
		localStorage.setItem(worldKey, JSON.stringify(world))
	} catch {
		// Home can still return to the walk in this tab.
	}
}
