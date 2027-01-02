import { followScreen, gameMode, isOtherGames, roomCode } from './address.js'
import { createBrowserApp, reportBootError } from './core/browser.js'
import { bootFinished } from './core/play-metrics.js'
import { initTelemetry } from './core/telemetry.js'

const lostImport =
	/dynamically imported module|importing a module script failed|unable to preload css/i

// Retryable once-loader: deduplicates in-flight calls, caches the resolved value, and resets on rejection.
function lazy(load) {
	let done = false
	let value
	let pending = null
	const run = (...args) => {
		if (done) return Promise.resolve(value)
		pending ??= Promise.resolve()
			.then(() => load(...args))
			.then(
				(result) => {
					done = true
					value = result
					return result
				},
				async (err) => {
					// A deploy may have taken the file away; index.html reloads the page once it can.
					if (lostImport.test(String(err)))
						await globalThis.awaitLostFile?.(String(err).match(/https?:\S+/)?.[0])
					pending = null
					throw err
				},
			)
		return pending
	}
	Object.defineProperty(run, 'loaded', { get: () => done })
	return run
}

// Error reports load once the page has, so they never hold up the first frame.
if (document.readyState === 'complete') initTelemetry()
else addEventListener('load', initTelemetry, { once: true })

// Composition owns route-driven loading and cross-mode destinations; modes and online never import each other.
try {
	const app = createBrowserApp()
	let navToken = 0
	let mapScope = null
	const mapHandle = { dispose: () => mapScope?.dispose() }
	let disposeHomeStub = null
	let pendingHomeArgs = null

	const ensureMap = lazy(async () => {
		const [, { createMapScope }] = await Promise.all([
			app.loadStage(),
			import('./modes/moba/map.js'),
		])
		mapScope = createMapScope(app.scene, () => app.RAPIER, app.clock.step)
		app.use(() => () => {
			// Abort any active mode run before freeing the shared map world.
			app.modes.stop()
			mapScope?.dispose()
			mapScope = null
		})
		return mapScope
	})

	// On direct routes that skip Home, a tiny stub accepts synchronous `app.modes.start('home')`
	// from any mode (campaign, Studio, replay, MOBA, Dodgeball) and hands off once Home loads.
	function ensureHomeStub() {
		if (ensureHome.loaded || disposeHomeStub) return
		disposeHomeStub = app.use((scope) => {
			scope.modes.define('home', {
				scheme: 'pointClick',
				start(run, args) {
					pendingHomeArgs = args
					run.renderDemand(() => false)
					run.clock.pause(() => true)
					run.intents.suspend(() => true)
					run.signal.addEventListener(
						'abort',
						() => {
							if (pendingHomeArgs === args) pendingHomeArgs = null
						},
						{ once: true },
					)
					ensureHome().catch(reportBootError)
					return {
						epoch: 0,
						snapshot: () => ({ screen: 'modes' }),
						apply: () => false,
						validFact: () => false,
					}
				},
			})
		})
	}

	const ensureHome = lazy(async () => {
		const { homeMenu } = await import('./home/index.js')
		const wasStub = !!disposeHomeStub && app.modes.active === 'home'
		const handoff = wasStub ? pendingHomeArgs : null
		pendingHomeArgs = null
		disposeHomeStub?.()
		disposeHomeStub = null
		let home
		app.use((scope) => {
			home = homeMenu(scope, mapHandle, openWorld, openMode, warmWorld)
		})
		if (wasStub && handoff) app.modes.start('home', handoff)
		return home
	})

	const ensureDodgeball = lazy(async () => {
		const [, , { default: dodgeball }] = await Promise.all([
			app.loadStage(),
			app.loadWorld(),
			import('./modes/dodgeball/index.js'),
		])
		app.use((scope) => dodgeball(scope, () => scope.modes.start('home')))
	})

	const ensureMoba = lazy(async () => {
		const [, , map, { default: moba }, setup] = await Promise.all([
			app.loadStage(),
			app.loadPhysics(),
			ensureMap(),
			import('./modes/moba/index.js'),
			import('./modes/moba/setup.js'),
		])
		app.use((scope) => moba(scope, map))
		return setup
	})

	// Campaign can already be loaded when a later Studio link opens an editor.
	function mountEditorNav(row) {
		let nav
		import('../studio/nav.js')
			.then(({ studioNav }) => {
				if (!row.isConnected) return
				nav = studioNav('levels')
				row.append(nav)
			})
			.catch(reportBootError)
		return () => nav?.dispose()
	}
	const ensureCampaign = lazy(async () => {
		const [, { prepareMesa }, { campaignMode }] = await Promise.all([
			app.loadStage(),
			import('./campaign-terrain.js'),
			import('./modes/campaign/index.js'),
		])
		app.use((scope) => campaignMode(scope, () => prepareMesa(mapHandle), mountEditorNav))
	})
	const ensureStudio = lazy(async () => {
		// Fetch the roster alongside WebGL. Studio handles a failed import with its retry button.
		import('./studio-units/subjects.js').catch(() => {})
		const [, { studio }] = await Promise.all([app.loadStage(), import('./studio-units/index.js')])
		app.use((scope) => studio(scope, mapHandle))
	})

	const ensureOnline = lazy(async ({ join = null, open = false } = {}) => {
		const { default: online } = await import('./online/index.js')
		app.use((scope) => online(scope, { join, open, ensureMode }))
	})

	function ensureMode(id) {
		if (id === 'home') return ensureHome()
		if (id === 'dodgeball') return ensureDodgeball()
		if (id === 'moba' || id === 'moba-lobby') return ensureMoba()
		if (id === 'campaign') return ensureCampaign()
		if (id === 'studio') return ensureStudio()
		throw new Error(`Unknown mode: ${id}`)
	}

	// Load online only when a room link boots or the player clicks the online button.
	document.addEventListener(
		'click',
		(event) => {
			if (ensureOnline.loaded || !event.target.closest('.online-entry')) return
			ensureOnline({ open: true }).catch(reportBootError)
		},
		{ signal: app.signal },
	)

	// Home fetches the World's code once its own opening is over, so a tap goes straight to building the World.
	// If this fails nobody has asked for anything yet: the tap tries again and says so.
	function warmWorld() {
		if (navigator.connection?.saveData) return
		const start = () => ensureCampaign().catch(() => {})
		if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 2000 })
		else setTimeout(start, 200)
	}

	// Resolves once the graphics card has finished a frame drawn after this call.
	function firstPicture() {
		return new Promise((done) => {
			let gl, fence
			// The game loop asked for its frame first, so by now it has drawn.
			requestAnimationFrame(function look() {
				if (!fence) {
					gl = app.renderer.getContext()
					fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
					gl.flush()
				} else if (
					gl.isContextLost() ||
					gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED
				) {
					gl.deleteSync(fence)
					return done()
				}
				requestAnimationFrame(look)
			})
		})
	}

	async function openWorld(menuSignal, beforeStart, cover) {
		const token = ++navToken
		await ensureCampaign()
		const current = () => token === navToken && !menuSignal.aborted
		const gameId = await beforeStart?.(current)
		if ((beforeStart && !gameId) || !current()) return
		// Reload and Forward know which save Home chose. A shared URL never does.
		const url = '/play' + location.search
		history.pushState({ fromSplash: true, gameId }, '', url)
		const uncover = cover()
		try {
			app.modes.start('campaign', { options: { covered: true } })
		} catch (error) {
			uncover(true)
			throw error
		}
		const { ready } = app.modes.current
		// Going back, or on to another screen, before the World shows drops the old Home at once.
		const stop = app.use((scope) => scope.on('mode', () => uncover(true)))
		try {
			await ready
			await firstPicture()
		} finally {
			stop()
			uncover()
		}
	}

	async function openMode(mode, { options = {}, beforeStart } = {}, menuSignal) {
		const token = ++navToken
		await ensureMode(mode)
		if (token !== navToken || menuSignal?.aborted) return
		beforeStart?.()
		app.modes.start(mode, { options })
	}

	// Boot, and Back or Forward onto another screen, open the screen the URL names.
	async function route(url, booting = false) {
		const token = ++navToken
		const query = url.searchParams
		// Joining a room or loading a replay only happens at boot.
		if (!booting && (roomCode(url.pathname) || query.has('replay'))) return location.reload()
		const mode = gameMode(url.pathname)
		if (mode === 'campaign' || mode === 'studio') {
			if (booting) ensureHomeStub()
			await ensureMode(mode)
			if (token !== navToken || app.modes.active === mode) return
			app.modes.start(mode)
			return
		}
		if (query.get('mode') === 'moba' && query.has('replay')) {
			if (booting) ensureHomeStub()
			const [, { mobaReplay, loadReplay }] = await Promise.all([
				app.loadStage(),
				import('./modes/moba/replay.js'),
			])
			const replay = await loadReplay(query.get('replay'))
			if (token !== navToken) return
			app.use(mobaReplay)
			app.modes.start('moba-replay', { options: { replay } })
			return
		}
		const room = booting && roomCode(url.pathname)
		if (room || query.get('mode') === 'moba') {
			if (booting) ensureHomeStub()
			// A room link (/ABCDE) skips the splash: solo practice in the lobby while online joins the room.
			const [{ parseMatchSetup, wantsDirectPlay }] = await Promise.all([
				ensureMoba(),
				...(room ? [ensureOnline({ join: room })] : []),
			])
			if (token !== navToken) return
			const mode = !room && wantsDirectPlay(query) ? 'moba' : 'moba-lobby'
			if (mode === app.modes.active) return
			app.modes.start(mode, { options: { setup: parseMatchSetup(query) } })
			return
		}
		if (query.get('mode') === 'dodgeball') {
			if (booting) ensureHomeStub()
			await ensureDodgeball()
			if (token !== navToken || app.modes.active === 'dodgeball') return
			app.modes.start('dodgeball')
			return
		}
		const others = isOtherGames(url.pathname)
		const home = await ensureHome()
		if (token !== navToken) return
		if (app.modes.active === 'home' && app.modes.current.switchPage)
			return app.modes.current.switchPage(others)
		// Keep the game mounted until the destination can replace it in one step.
		if (others) await home.loadOtherGames()
		if (token === navToken)
			app.modes.start('home', { options: { others, intro: booting && !others } })
	}

	await route(new URL(location.href), true)
	bootFinished()
	document.body.removeAttribute('data-booting')
	followScreen(app, route)
	app.run()
	// A link to a place in the World has everything it needs by now, so it can fetch the song before the first click.
	// Levels may still be fetching pictures, and menus may never play a song.
	if (gameMode(location.pathname) === 'campaign' && new URLSearchParams(location.search).has('at'))
		app.audio.preloadMusic()
} catch (err) {
	reportBootError(err)
}
