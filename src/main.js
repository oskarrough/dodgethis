import { followScreen, isOtherGames, roomCode } from './address.js'
import { createBrowserApp, reportBootError } from './core/browser.js'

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
				(err) => {
					pending = null
					throw err
				},
			)
		return pending
	}
	Object.defineProperty(run, 'loaded', { get: () => done })
	return run
}

// Composition owns route-driven loading and cross-mode destinations; modes and online never import each other.
try {
	const app = createBrowserApp()
	let navToken = 0
	let mapScope = null
	const mapHandle = { dispose: () => mapScope?.dispose() }
	let disposeFrontStub = null
	let pendingFrontArgs = null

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

	// On direct routes that skip Home, a tiny stub accepts synchronous `app.modes.start('moba-front')`
	// from any mode (jars, replay, moba, dodgeball) and hands off once front loads.
	function ensureFrontStub() {
		if (ensureFront.loaded || disposeFrontStub) return
		disposeFrontStub = app.use((scope) => {
			scope.modes.define('moba-front', {
				scheme: 'pointClick',
				start(run, args) {
					pendingFrontArgs = args
					run.renderDemand(() => false)
					run.clock.pause(() => true)
					run.intents.suspend(() => true)
					run.signal.addEventListener(
						'abort',
						() => {
							if (pendingFrontArgs === args) pendingFrontArgs = null
						},
						{ once: true },
					)
					ensureFront().catch(reportBootError)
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

	const ensureFront = lazy(async () => {
		const { mobaFront } = await import('./modes/moba/front/index.js')
		const wasStub = !!disposeFrontStub && app.modes.active === 'moba-front'
		const handoff = wasStub ? pendingFrontArgs : null
		pendingFrontArgs = null
		disposeFrontStub?.()
		disposeFrontStub = null
		let front
		app.use((scope) => {
			front = mobaFront(scope, mapHandle, openCourt, openMode)
		})
		if (wasStub && handoff) app.modes.start('moba-front', handoff)
		return front
	})

	const ensureDodgeball = lazy(async () => {
		const [, , { default: dodgeball }] = await Promise.all([
			app.loadStage(),
			app.loadWorld(),
			import('./modes/dodgeball/index.js'),
		])
		app.use((scope) => dodgeball(scope, () => scope.modes.start('moba-front')))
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

	const ensureJars = lazy(async () => {
		const [, map, { jarsMode }] = await Promise.all([
			app.loadStage(),
			ensureMap(),
			import('./modes/moba/jars/jars.js'),
		])
		app.use((scope) => jarsMode(scope, map))
	})

	const ensureOnline = lazy(async ({ join = null, open = false } = {}) => {
		const { default: online } = await import('./online/index.js')
		app.use((scope) => online(scope, { join, open, ensureMode }))
	})

	function ensureMode(id) {
		if (id === 'moba-front') return ensureFront()
		if (id === 'dodgeball') return ensureDodgeball()
		if (id === 'moba' || id === 'moba-lobby') return ensureMoba()
		if (id === 'jars') return ensureJars()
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

	// Load the court on a choice or a direct link.
	async function openCourt(url, menuSignal) {
		const token = ++navToken
		await ensureJars()
		if (token !== navToken || menuSignal?.aborted || app.modes.active === 'jars') return
		// The court, scenery and Lens all read the same link at startup.
		if (menuSignal) history.pushState({ fromSplash: true }, '', url)
		app.modes.start('jars')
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
		if (query.get('mode') === 'moba' && query.has('replay')) {
			if (booting) ensureFrontStub()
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
		const oldTower = url.pathname === '/' && !query.has('mode') && query.get('level') === '12'
		if (query.get('mode') === 'jars' || oldTower) {
			if (booting) ensureFrontStub()
			await ensureJars()
			if (token !== navToken || app.modes.active === 'jars') return
			app.modes.start('jars')
			return
		}
		const room = booting && roomCode(url.pathname)
		if (room || query.get('mode') === 'moba') {
			if (booting) ensureFrontStub()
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
			if (booting) ensureFrontStub()
			await ensureDodgeball()
			if (token !== navToken || app.modes.active === 'dodgeball') return
			app.modes.start('dodgeball')
			return
		}
		const others = isOtherGames(url.pathname)
		const front = await ensureFront()
		if (token !== navToken) return
		if (app.modes.active === 'moba-front' && app.modes.current.switchPage)
			return app.modes.current.switchPage(others)
		// Keep the game mounted until the destination can replace it in one step.
		if (others) await front.loadOtherGames()
		if (token === navToken) app.modes.start('moba-front', { options: { others } })
	}

	await route(new URL(location.href), true)
	document.body.removeAttribute('data-booting')
	followScreen(app, route)
	app.run()
} catch (err) {
	reportBootError(err)
}
