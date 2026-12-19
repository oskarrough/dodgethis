// The address bar follows the screen: one present-phase system writes the URL that reopens it.
// Splash is `/`, a lobby `/?mode=moba&map&hero&bots`, a match adds `play`, a room is `/CODE`, dodgeball `?mode=dodgeball`.
// Leaving the splash pushes an entry. Advancing a level replaces the current one.
// `route(url)` is main.js's boot routing, rerun when Back or Forward lands on another screen.

// A room link is the bare code as the path: dodgethis.0sk.ar/ABCDE.
export function roomCode(pathname) {
	const match = /^\/([A-HJ-NP-Z2-9]{5})\/?$/i.exec(pathname)
	return match ? match[1].toUpperCase() : null
}

// Dev and look switches outlive every screen; match switches only outlive lobby and match.
const KEEP = ['debug', 'skin', 'fonts']
const KEEP_IN_MATCH = ['seed', 'edgePan', 'bots-only', 'lobby']
// A dodgeball debug scenario (dodgeball/scenario.js) reads these on reload.
const KEEP_IN_DODGEBALL = [
	'teamA',
	'teamB',
	'arrows',
	'seed',
	'hp',
	'ai',
	'paused',
	'godmode',
	'infiniteAmmo',
]

export function addressFor({ mode, screen, setup, room, level, editing }, from) {
	const url = new URL('/', from)
	const keep = (keys) => {
		for (const key of keys)
			if (from.searchParams.has(key)) url.searchParams.set(key, from.searchParams.get(key))
	}
	if (room) url.pathname = `/${room}`
	else if (mode === 'jars') {
		url.searchParams.set('mode', 'jars')
		if (level === undefined) keep(['level', 'tower'])
		else if (level) url.searchParams.set('level', String(level))
		if (editing) url.searchParams.set('editor', '')
		keep(['lens', 'biome', 'range'])
	} else if (mode === 'dodgeball') {
		url.searchParams.set('mode', 'dodgeball')
		keep(KEEP_IN_DODGEBALL)
	} else if ((mode === 'moba-lobby' || mode === 'moba') && setup) {
		url.searchParams.set('mode', 'moba')
		// A finished match has nothing to reopen; its URL is the lobby with the same choices.
		if (mode === 'moba' && screen !== 'result') url.searchParams.set('play', '')
		url.searchParams.set('map', setup.map)
		url.searchParams.set('hero', setup.heroId)
		url.searchParams.set('bots', setup.difficulty)
		keep(KEEP_IN_MATCH)
	}
	keep(KEEP)
	// Flags read bare: `?debug`, not `?debug=`.
	return url.href.replace(/=(?=&|$)/g, '')
}

export function followScreen(app, route) {
	let lastMode = null
	let backing = false
	let routing = 0
	// What the last address was built from; a frame that changes none of it builds nothing.
	let seenMode, seenScreen, seenRoom, seenMap, seenHero, seenBots, seenLevel, seenEditing, seenHref
	window.addEventListener(
		'popstate',
		() => {
			backing = false
			const token = ++routing
			Promise.resolve(route(new URL(location.href))).finally(() => {
				if (routing === token) routing = 0
			})
		},
		{ signal: app.signal },
	)
	app.system('present', () => {
		const mode = app.modes.active
		// A replay is opened by its own link and never writes one.
		if (!mode || mode === 'moba-replay' || backing || routing) return
		const game = app.debug.game
		const { screen, room } = game
		const { level, editing } = game.jars ?? {}
		const setup = game.moba?.setup ?? game.portalParty?.setup
		if (
			mode === seenMode &&
			screen === seenScreen &&
			room === seenRoom &&
			level === seenLevel &&
			editing === seenEditing &&
			setup?.map === seenMap &&
			setup?.heroId === seenHero &&
			setup?.difficulty === seenBots &&
			location.href === seenHref
		)
			return
		const href = addressFor({ mode, screen, setup, room, level, editing }, new URL(location.href))
		const left = lastMode === 'moba-front' && mode !== 'moba-front'
		lastMode = mode
		if (href !== location.href) {
			if (left && !history.state?.fromSplash) history.pushState({ fromSplash: true }, '', href)
			else if (mode === 'moba-front' && history.state?.fromSplash) {
				// Step back to the menu we pushed from rather than stacking a duplicate.
				backing = true
				history.back()
			} else history.replaceState(history.state, '', href)
		}
		seenMode = mode
		seenScreen = screen
		seenRoom = room
		seenLevel = level
		seenEditing = editing
		seenMap = setup?.map
		seenHero = setup?.heroId
		seenBots = setup?.difficulty
		seenHref = location.href
	})
}
