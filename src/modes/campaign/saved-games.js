// One record per sign. The highest turn is the last game chosen in Home, so a
// single write selects and fills a place. A walk saves only its own record and
// keeps its turn, even if somebody in another tab has since chosen another game.
const key = 'dodgethis.tempo.saves'
const keys = [1, 2, 3].map((n) => `${key}.${n}`)
const original = [
	'dodgethis.tempo.world',
	'dodgethis.tempo.sluice-bells',
	'dodgethis.tempo.journey',
]
const readOriginal = () => original.map((name) => localStorage.getItem(name))

// Import in memory. Leave the old records alone, even on the first successful write.
function firstGame([bookmark, bell, tally]) {
	if (bookmark === null && bell !== 'freed' && tally === null) return []
	const world = bookmark === null ? {} : JSON.parse(bookmark)
	if (world?.constructor !== Object) throw new Error('Unreadable World bookmark')
	let journey
	try {
		journey = JSON.parse(tally)
	} catch {
		journey = { legacy: true }
	}
	return [{ ...world, reunited: bell === 'freed', journey }]
}

// Each menu and each ordinary walk holds its own snapshot. An old tab, including
// one restored by Back, must never write through to a newer game in the same place.
export function savedGames() {
	let raw, old
	const games = keys.map(() => null)
	let current = 0
	try {
		raw = keys.map((name) => localStorage.getItem(name))
		if (raw[0] === null) {
			old = readOriginal()
			games[0] = firstGame(old)[0] ?? null
		}
		for (const [i, record] of raw.entries()) {
			if (record === null) continue
			const game = JSON.parse(record)
			// A deletion keeps its revision, so old tabs and the original Sun cannot bring it back.
			if (game?.deleted === true && typeof game.revision === 'string') continue
			if (game?.constructor !== Object || !Number.isSafeInteger(game.turn)) return null
			games[i] = game
			if (game.turn > (games[current]?.turn ?? -1)) current = i
		}
	} catch {
		// An unreadable shelf is not an empty one.
		return null
	}

	function changed(i) {
		return (
			localStorage.getItem(keys[i]) !== raw[i] ||
			(i === 0 && raw[0] === null && readOriginal().some((v, j) => v !== old[j]))
		)
	}

	function write(index, game) {
		try {
			// Even replacing an untouched game with another untouched game is a change.
			const revision = crypto.getRandomValues(new Uint32Array(4)).join('-')
			// The first revision names the game for life, including a save made before IDs.
			// A second Sun has its own identity even if its turn and progress match.
			if (!game.deleted) game.gameId ??= revision
			const value = JSON.stringify({ ...game, revision })
			if (changed(index)) return 'changed'
			localStorage.setItem(keys[index], value)
			if (localStorage.getItem(keys[index]) !== value) return 'blocked'
			raw[index] = value
			games[index] = game.deleted ? null : game
			return null
		} catch {
			return 'blocked'
		}
	}

	return {
		games,
		current,
		// Choices need a consistent view of all three places. Ordinary saves do not.
		async select(index, action, stillHere) {
			function choose() {
				if (!stillHere()) return 'cancelled'
				if (keys.some((_, i) => changed(i))) return 'changed'
				const turn = (games[current]?.turn ?? 0) + 1
				if (!keys[index]) return 'changed'
				if (action === 'new') return games[index] ? 'changed' : write(index, { turn })
				if (!games[index]) return 'changed'
				if (action === 'delete') return write(index, { deleted: true })
				if (action === 'pick') return write(index, { ...games[index], turn })
				return 'changed'
			}
			try {
				return navigator.locks ? await navigator.locks.request(key, choose) : choose()
			} catch {
				return 'blocked'
			}
		},
		remember(changes, index = current) {
			return write(index, { turn: 0, ...games[index], ...changes })
		},
	}
}
