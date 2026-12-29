import { guestOptions } from './modes/campaign/world-views.js'

// The address bar follows the screen: one present-phase system writes the URL that reopens it.
// Home is `/`, a lobby `/?mode=moba&map&hero&bots`, a match adds `play`, a room is `/CODE`, dodgeball `?mode=dodgeball`.
// Opening Other games or leaving either menu pushes an entry. Advancing a level replaces it.
// `route(url)` is main.js's boot routing, rerun when Back or Forward lands on another screen.

const OTHER_GAMES = '/other-games'

export function isOtherGames(pathname) {
	return pathname === OTHER_GAMES || pathname === `${OTHER_GAMES}/`
}

// A room link is the bare code as the path: ekko.0sk.ar/ABCDE.
export function roomCode(pathname) {
	const match = /^\/([A-HJ-NP-Z2-9]{5})\/?$/i.exec(pathname)
	return match ? match[1].toUpperCase() : null
}

// The same paths open index.html in Vite, the Worker and the browser.
export function gameMode(pathname) {
	if (/^\/play\/?$/.test(pathname)) return 'campaign'
	if (/^\/studio\/?$/.test(pathname)) return 'studio'
	if (pathname === '/' || isOtherGames(pathname)) return 'home'
	return null
}

// Dev and look switches outlive every screen; match switches only outlive lobby and match.
const KEEP = ['debug', 'knobs', 'skin', 'fonts']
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

export function addressFor({ mode, screen, others, setup, room, world, level, editing }, from) {
	const url = new URL('/', from)
	const keep = (keys) => {
		for (const key of keys)
			if (from.searchParams.has(key)) url.searchParams.set(key, from.searchParams.get(key))
	}
	if (room) url.pathname = `/${room}`
	else if (mode === 'home' && others) url.pathname = OTHER_GAMES
	else if (mode === 'studio') {
		url.pathname = '/studio'
		keep(['unit', 'action', 'take', 't', 'view'])
	} else if (mode === 'campaign') {
		url.pathname = '/play'
		if (world) keep(guestOptions)
		else {
			if (level) url.searchParams.set('level', String(level))
			else if (from.searchParams.has('dodgeball')) keep(['dodgeball'])
			else if (level === 0)
				url.searchParams.set(
					'playground',
					from.searchParams.get('playground') === 'lock' ? 'lock' : '',
				)
			keep(['range', 'pause', 'trial'])
		}
		if (editing) url.searchParams.set('editor', '')
		if (from.searchParams.get('from') === 'studio') keep(['from'])
		keep(['lens', 'biome', 'sky'])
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
	return (
		url.href.replace(/=(?=&|$)/g, '').replaceAll('%2C', ',') +
		(mode === 'home' && !room ? from.hash : '')
	)
}

export function followScreen(app, route) {
	let backing = false
	let routing = null
	// What the last address was built from; a frame that changes none of it builds nothing.
	let seenMode = app.modes.active
	let seenOthers = !!app.debug.game.front?.others
	let seenScreen, seenRoom, seenMap, seenHero, seenBots, seenLevel, seenEditing, seenHref
	window.addEventListener(
		'popstate',
		() => {
			backing = false
			const pending = Promise.resolve(route(new URL(location.href)))
			routing = pending
			pending.finally(() => {
				if (routing === pending) routing = null
			})
		},
		{ signal: app.signal },
	)
	app.system('present', () => {
		const mode = app.modes.active
		// A replay is opened by its own link and never writes one.
		if (!mode || mode === 'moba-replay' || backing || routing) return
		const game = app.debug.game
		// A direct game link can return through a loading stub. It has no menu to address yet.
		const menu = mode === 'home'
		if (menu && !game.front) return
		const others = !!game.front?.others
		const { screen, room } = game
		// Waking an island changes the encounter, not the address of the walk.
		// The temporary World editor must not reopen on a normal reload.
		const editing = game.jars?.editing && !game.jars.debugWalk
		const world = game.jars?.world
		const level = world ? undefined : game.jars?.level
		const setup = game.moba?.setup ?? game.portalParty?.setup
		if (
			mode === seenMode &&
			others === seenOthers &&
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
		const from = new URL(location.href)
		const href = addressFor({ mode, screen, others, setup, room, world, level, editing }, from)
		if (href !== location.href) {
			const { fromSplash, fromHome } = history.state ?? {}
			const wasMenu = seenMode === 'home'
			if (menu && (fromSplash || (!others && fromHome))) {
				// Return to the entry we pushed from, not a second copy of it.
				backing = true
				history.back()
			} else if (wasMenu && !menu && !fromSplash) {
				history.pushState({ fromSplash: true, fromOthers: seenOthers }, '', href)
			} else if (wasMenu && !seenOthers && others && from.pathname === '/') {
				history.pushState({ fromHome: true }, '', href)
			} else history.replaceState(history.state, '', href)
		}
		seenMode = mode
		seenOthers = others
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
