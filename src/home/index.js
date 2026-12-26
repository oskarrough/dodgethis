import { count } from '../core/telemetry.js'
import { createMusicToggle } from '../core/volume.js'
import { mountImpact } from './impact.js'
import { tune } from '../modes/moba/front/tune.js'
import { tuneUnitResolver } from '../modes/moba/front/tune-units.js'
import { playUse } from '../modes/moba/front/sounds.js'
import { applyTiles } from './tiles.js'
import { tileControls } from './controls.js'
import { gameMenu } from './saved-games.js'
import { SECTIONS, addStyle } from '../../studio/nav.js'
import './home.css'

function firstVisit() {
	const replay = new URLSearchParams(location.search).has('intro')
	try {
		if (!replay && sessionStorage.getItem('ekko.intro')) return false
		sessionStorage.setItem('ekko.intro', 'seen')
		return true
	} catch {
		// With storage blocked, only play on request.
		return replay
	}
}

function homeHtml() {
	return `<div class="front-start front-modes" aria-live="polite"></div>
	<div class="front-aside">
		<button class="front-other" data-switch>Other games</button>
		<div class="front-studio-wrap">
			<button class="front-studio" aria-haspopup="true" aria-expanded="false">Studio</button>
			<nav class="studio-nav front-choose" aria-label="Studio" hidden>
				<div class="studio-nav-menu">${SECTIONS.map(([, name, href]) => `<a class="studio-nav-item" href="${href.replace(/&/g, '&amp;')}">${name}</a>`).join('')}</div>
			</nav>
		</div>
	</div>`
}

// The Moog comes in after eight bars of dodgethis-theme. The two A4s fall on the
// downbeat and the snare one beat later. Leave the Ball's transform to the hop.
function trumpet(ball, duration) {
	const hop = ball.animate(
		[
			{ offset: 0, translate: '0 0', scale: '1', rotate: '0deg' },
			{ offset: 0.12, translate: '0 0.035em', scale: '1.08 0.88', rotate: '-4deg' },
			{
				offset: 0.15,
				translate: '0 -0.02em',
				scale: '0.94 1.12',
				rotate: '-6deg',
				easing: 'ease-out',
			},
			{ offset: 0.23, translate: '0 -0.16em', scale: '1', rotate: '5deg', easing: 'ease-in' },
			{ offset: 0.34, translate: '0 0.02em', scale: '1.06 0.93', rotate: '2deg' },
			{ offset: 0.42, translate: '0 0', scale: '1', rotate: '0deg' },
			{ offset: 0.52, translate: '0 0.02em', scale: '1.04 0.93', rotate: '3deg' },
			{
				offset: 0.55,
				translate: '0 -0.01em',
				scale: '0.96 1.07',
				rotate: '4deg',
				easing: 'ease-out',
			},
			{ offset: 0.61, translate: '0 -0.09em', scale: '1', rotate: '-4deg', easing: 'ease-in' },
			{ offset: 0.7, translate: '0 0.012em', scale: '1.04 0.95', rotate: '-3deg' },
			{ offset: 0.79, translate: '0 0', scale: '1', rotate: '3deg' },
			{ offset: 0.89, translate: '0 0', scale: '1', rotate: '-1deg' },
			{ offset: 1, translate: '0 0', scale: '1', rotate: '0deg' },
		],
		{ duration: duration * 1000, composite: 'add' },
	)
	hop.pause()
	return hop
}

// Wait for the matching print, not a frame of bare canvas between the two pages.
async function transitionMenu(others, signal, switchPage) {
	const print = new Image()
	const tall = matchMedia('(max-aspect-ratio: 4/5)').matches
	print.src = `/splash/impact${others ? '-empty' : ''}${tall ? '-tall' : ''}.webp`
	try {
		await print.decode()
	} catch {
		// Studio's colour alone still leaves the menu readable.
	}
	if (signal.aborted) return
	if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
		return switchPage()
	await document.startViewTransition(() => {
		if (!signal.aborted) switchPage()
	}).updateCallbackDone
}

// The splash is the only menu before the playable lobby.
export function homeMenu(
	app,
	map,
	openDestination,
	openMode = (mode, args) => app.modes.start(mode, args),
) {
	let activeBackdrop = null
	let activeFront = null
	let otherGames = null
	let otherGamesPromise = null
	function loadOtherGames() {
		if (otherGames) return Promise.resolve(otherGames)
		otherGamesPromise ??= import('./other-games.js')
			.then((mod) => {
				otherGames = mod
				return mod
			})
			.catch((err) => {
				otherGamesPromise = null
				throw err
			})
		return otherGamesPromise
	}
	const unitAt = tuneUnitResolver({ front: tune })
	app.debug.tune('front', tune, { units: unitAt }, (folder, values) => {
		const loading = folder.addFolder('loading')
		for (const key of ['duration'])
			loading.add(values.loading, key, app.clock.step, 3, app.clock.step)
		loading.add(values.loading, 'preview', app.clock.step, 8, app.clock.step).name('look time')
		loading.add(values.loading, 'creep', 0, 0.3, 0.01).name('creep while looking')
		for (const key of ['line', 'pastel'])
			loading.add(values.loading, key, key === 'line' ? 0.1 : 0, 1, 0.01)
		const shots = folder.addFolder('shot')
		shots.add(values.shot, 'ease', 1, 5, 0.1).name('ease power')
		for (const name of ['splash', 'lobby', 'apex']) {
			shots.add(values.shot[name], 'lift', -800, 800, 10).name(name + ' lift')
			shots.add(values.shot[name], 'zoom', 1, 1.5, 0.01).name(name + ' zoom')
			shots
				.add(values.shot[name], 'time', app.clock.step, 2, app.clock.step)
				.name(name + ' time (s)')
		}
		values.shot.depth.forEach((_, i) =>
			shots.add(values.shot.depth, i, 0, 2, 0.05).name(`layer ${i + 1} depth`),
		)
		loading.add(values.loading, 'height', 20, 40, 1)
		loading.add(values.loading, 'arcHeight', 40, 80, 1)
		loading.add(values.loading, 'riseEnd', 0.1, 0.6, 0.01)
		loading.add(values.loading, 'pitchEnd', 0.65, 0.9, 0.01)
		loading.add(values.loading, 'uiFadeEnd', 0.1, 0.3, 0.01)
		loading.add(values.loading, 'fitMargin', 1.1, 1.5, 0.01)
		loading.add(values.loading, 'back', 0, 140, 1)
		loading.add(values.loading, 'targetY', 0, 19, 1)
		loading.add(values.loading, 'fov', 30, 90, 1)
		folder
			.add(values, 'skyFade', app.clock.step, 2, app.clock.step)
			.name('sky fade (s)')
			.onChange(() => activeBackdrop?.retune())
		for (const [key, min, max, step] of [
			['depth', 0, 0.045, 0.001],
			['response', app.clock.step, 1, app.clock.step],
			['settle', 0.001, 1, 0.001],
		])
			folder
				.add(values.parallax, key, min, max, step)
				.name('parallax ' + key)
				.onChange(() => activeBackdrop?.retune())
		for (const name of ['back', 'move', 'note', 'enter', 'deny']) {
			const sound = values[name]
			if (sound.freq !== undefined) {
				folder.add(sound, 'freq', 20, 2400, 1).name(name + ' tone')
				folder.add(sound, 'slideTo', 20, 2400, 1).name(name + ' slide')
			}
			folder.add(sound, 'dur', app.clock.step, 2, app.clock.step).name(name + ' duration (s)')
			folder.add(sound, 'gain', 0, 1, 0.01).name(name + ' gain')
		}
		const tile = folder.addFolder('tile')
		for (const [key, min, max, step] of [
			['snap', app.clock.step, 0.5, 0.01],
			['press', app.clock.step, 0.3, 0.01],
			['scale', 1, 1.2, 0.01],
			['lift', 0, 24, 1],
			['tilt', 0, 8, 0.5],
			['wash', 0, 0.6, 0.01],
		])
			tile.add(values.tile, key, min, max, step).onChange(() => activeFront?.retune())
		for (const key of ['line', 'shadow', 'ring'])
			tile
				.add(values.skin, key, 0, 16, 0.5)
				.name('skin ' + key)
				.onChange(() => activeFront?.retune())
		values.skin.cut.forEach((_, i) =>
			tile
				.add(values.skin.cut, i, 0, 40, 1)
				.name(`skin cut ${['tl', 'tr', 'br', 'bl'][i]}`)
				.onChange(() => activeFront?.retune()),
		)
		const plate = folder.addFolder('plate')
		plate.add(values.mist, 'opacity', 0, 1, 0.01).name('mist opacity')
		plate.add(values.mist.period, 0, 20, 400, 1).name('far mist loop (s)')
		plate.add(values.mist.period, 1, 20, 400, 1).name('near mist loop (s)')
		plate.add(values.dusk, 'amount', 0, 1, 0.01).name('dusk wash')
		for (const controller of plate.controllers) controller.onChange(() => activeBackdrop?.retune())
		tile.add(values.tile, 'drop', app.clock.step, 1, app.clock.step).name('drop out (s)')
		tile.add(values.tile, 'pop', app.clock.step, 1, app.clock.step).name('pop in (s)')
		tile.add(values.deny, 'shake', app.clock.step, 1, app.clock.step).name('deny shake (s)')
		for (const controller of folder.controllersRecursive())
			controller.unit = unitAt(controller.object, controller.property)
	})

	app.modes.define('home', {
		scheme: 'pointClick',
		start(run, { options = {} } = {}) {
			// Composition/menu entry requests name a destination, not a selection screen.
			if (options.hero && !options.notice) {
				queueMicrotask(() => {
					if (!run.signal.aborted) openMode('moba-lobby', { options }, run.signal)
				})
				return {
					epoch: 0,
					snapshot: () => ({ screen: 'lobby' }),
					apply: () => false,
					validFact: () => false,
				}
			}
			const others =
				options.others ?? !!(options.backdrop || options.notice || history.state?.fromOthers)
			const catalog = others ? otherGames : null
			if (others && !catalog) {
				run.renderDemand(() => false)
				run.clock.pause(() => true)
				run.intents.suspend(() => true)
				loadOtherGames().then(() => {
					if (!run.signal.aborted) app.modes.start('home', { options })
				})
				return {
					epoch: 0,
					snapshot: () => ({ screen: 'modes' }),
					apply: () => false,
					validFact: () => false,
				}
			}
			const setup = others
				? catalog.parseMatchSetup(new URLSearchParams(location.search), options.setup ?? options)
				: (options.setup ?? null)
			const heldKeys = new Set(options.heldKeys ?? [])
			window.addEventListener('keydown', (e) => heldKeys.add(e.code), {
				capture: true,
				signal: run.signal,
			})
			window.addEventListener('keyup', (e) => heldKeys.delete(e.code), { signal: run.signal })
			run.renderDemand(() => false)
			run.clock.pause(() => true)
			run.intents.suspend(() => true)
			app.intents.cancel()
			app.audio.setMusicScene('theme')
			map?.dispose()
			const el = document.createElement('main')
			el.className = 'moba-front'
			el.dataset.screen = 'modes'
			el.setAttribute('aria-label', others ? 'Other games' : 'Ekko')
			el.classList.add(others ? 'front-catalog' : 'front-home')
			// Everything but the backdrop moves as one sticker sheet: it flies out under the lobby
			// shot and pops back in on return.
			// The title's o is the Ball; now and then one letter sidesteps a throw you never saw.
			const title = [...'Ekko']
				.map((c) => `<span class="front-letter${c === 'o' ? ' front-ball' : ''}">${c}</span>`)
				.join('')
			el.innerHTML = `<div class="front-chrome"><h1 class="front-heading" aria-label="Ekko"><span aria-hidden="true">${title}</span></h1><p class="front-notice" role="status" hidden></p>
				${others ? catalog.otherGamesHtml() : homeHtml()}</div>`
			const chrome = el.querySelector('.front-chrome')
			let music
			if (others) {
				const nav = catalog.createCornerNav(chrome, { label: 'Back to home' })
				nav.online.remove()
				nav.back.dataset.switch = ''
				// Keep Back before Dodgeball in cursor order. Music stays off the departing sheet.
				chrome.querySelector('.front-bonuses').before(nav.el)
				music = nav.el.querySelector('.music-toggle')
				el.append(music)
			} else music = createMusicToggle(el)
			const games = others
				? null
				: gameMenu(chrome.querySelector('.front-start'), () => {
						buttons.splice(0, buttons.length, ...chrome.querySelectorAll('button:not([inert] *)'))
						controls.reset()
					})
			const buttons = [...chrome.querySelectorAll('button')]
			// Studio opens a paper list of its six sections. Each is a plain link, so the tools load
			// as their own pages and Units opens as a fresh boot, with no game fetched to show it.
			const studioButton = chrome.querySelector('.front-studio')
			const chooser = chrome.querySelector('.front-choose')
			if (chooser) addStyle()
			const choices = chooser ? [...chooser.querySelectorAll('a')] : []
			let choosing = -1
			const setChoice = (i) => {
				choosing = (i + choices.length) % choices.length
				choices[choosing].focus({ preventScroll: true })
			}
			const closeChooser = (refocus) => {
				if (!chooser || chooser.hidden) return
				chooser.hidden = true
				studioButton.ariaExpanded = 'false'
				choosing = -1
				if (refocus) studioButton.focus({ preventScroll: true })
			}
			const openChooser = () => {
				chooser.hidden = false
				studioButton.ariaExpanded = 'true'
				setChoice(0)
			}
			const chooserOpen = () => !!chooser && !chooser.hidden
			if (chooser) {
				window.addEventListener(
					'pointerdown',
					(event) => {
						if (chooserOpen() && !event.target.closest?.('.front-studio-wrap')) closeChooser(false)
					},
					{ capture: true, signal: run.signal },
				)
				// Open, the list owns the keys: they never reach the level buttons.
				window.addEventListener(
					'keydown',
					(event) => {
						if (!chooserOpen() || event.ctrlKey || event.altKey || event.metaKey) return
						const down = ['ArrowDown', 'ArrowRight'].includes(event.code)
						const up = ['ArrowUp', 'ArrowLeft'].includes(event.code)
						if (event.code === 'Escape') closeChooser(true)
						else if (event.code === 'Tab') setChoice(choosing + (event.shiftKey ? -1 : 1))
						else if (down || up) setChoice(choosing + (down ? 1 : -1))
						else if (event.code === 'Enter' || event.code === 'Space') choices[choosing].click()
						else return
						event.preventDefault()
						event.stopImmediatePropagation()
					},
					{ capture: true, signal: run.signal },
				)
			}
			const notice = el.querySelector('.front-notice')
			const brief = el.querySelector('.front-brief')
			// Only map cards carry a brief.
			const readBrief = (index) => {
				const tile = catalog?.briefs[buttons[index].dataset.map]
				brief.hidden = !tile?.brief
				if (!tile?.brief) return
				brief.textContent = tile.brief
			}
			notice.textContent = options.notice ?? ''
			notice.hidden = !options.notice
			// The lobby hands back its sky on Esc. Keep it offstage until a map is picked.
			let backdrop = options.backdrop ?? null
			activeBackdrop = backdrop
			const letters = [...el.querySelectorAll('.front-letter')]
			const ball = el.querySelector('.front-ball')
			const reduced = matchMedia('(prefers-reduced-motion: reduce)')
			let intro = null
			function finishIntro() {
				intro?.remove()
				intro = null
				el.classList.remove('front-intro')
			}
			if (options.intro && !reduced.matches && firstVisit()) {
				intro = document.createElement('p')
				intro.className = 'front-credit'
				intro.innerHTML = '<span>A game by Heltborg Studios</span>'
				// Cancel the tap itself, or its delayed click can start the game underneath.
				const skip = (event) => {
					event.preventDefault()
					finishIntro()
				}
				intro.addEventListener('touchstart', skip, { passive: false })
				intro.onpointerdown = (event) => {
					if (event.pointerType !== 'touch') skip(event)
				}
				intro.onanimationend = (event) => {
					if (event.target === intro) finishIntro()
				}
				reduced.addEventListener('change', finishIntro, { once: true, signal: run.signal })
				chrome.querySelector('.front-heading').after(intro)
				el.classList.add('front-intro')
			}
			let hop = null
			if (!others) {
				const beat = 60 / 112
				const breath = 0.375 * beat
				const duration = 2.5 * beat
				// Reserve the length of one idle dodge before the breath, even across a loop.
				const quiet = 0.62
				run.system('present', () => {
					const at = reduced.matches ? null : app.audio.musicPosition('theme', breath + quiet)
					if (at === null || at < 0 || at >= quiet + duration) {
						hop?.cancel()
						hop = null
						return
					}
					// Never catch up on a missed downbeat when returning or unmuting.
					if (!hop && at > quiet + breath) return
					hop ??= trumpet(ball, duration)
					hop.currentTime = (at - quiet) * 1000
				})
			}
			let blip = 0
			const play = (target, name) => {
				target.classList.remove(name)
				void target.offsetWidth
				target.classList.add(name)
			}
			const next = () => {
				blip = setTimeout(
					() => {
						if (hop || reduced.matches) return next()
						if (Math.random() < 0.3) play(ball, 'front-glint')
						else {
							const letter = letters[Math.floor(Math.random() * letters.length)]
							letter.style.setProperty('--dodge', Math.random() < 0.5 ? -1 : 1)
							play(letter, 'front-dodge')
						}
						next()
					},
					tune.title.calm[0] + Math.random() * (tune.title.calm[1] - tune.title.calm[0]),
				)
			}
			next()
			run.signal.addEventListener('abort', () => {
				clearTimeout(blip)
				hop?.cancel()
			})
			let pop = null
			if (options.backdrop && !reduced.matches) {
				if (backdrop.shotName !== 'splash') {
					backdrop.shot('splash')
					backdrop.tint(0, tune.shot.splash.time)
				}
				const time = tune.tile.pop
				pop = chrome.animate(
					[{ translate: '0 100vh' }, { translate: '0 -3vh', offset: 0.7 }, { translate: '0 0' }],
					{
						duration: time * 1000,
						delay: Math.max(0, backdrop.remaining - time) * 1000,
						easing: 'cubic-bezier(0.2, 0.8, 0.4, 1)',
						fill: 'backwards',
					},
				)
			}
			const outside = [...document.body.children].filter(
				(child) => child.tagName !== 'SCRIPT' && !child.matches('.tuner'),
			)
			const inert = outside.map((child) => child.inert)
			outside.forEach((child) => (child.inert = true))
			document.body.append(el)
			if (!others) mountImpact(el, run.signal, () => playUse(app.audio, 'splash.knock'))
			// The lobby takes `el` and the backdrop in it; the tiles fly away above it on their own sheet.
			const sheet = document.createElement('div')
			sheet.className = 'moba-front front-leaving'
			sheet.inert = true
			sheet.setAttribute('aria-hidden', 'true')
			const front = {
				retune() {
					applyTiles(el)
					applyTiles(sheet)
				},
			}
			activeFront = front
			front.retune()
			let transferred = false
			let leaving = false
			// History names the destination; menu controls toggle it. A newer traversal wins
			// even while the old page is waiting for its print or the catalog to load.
			let pageChange = 0
			async function switchPage(destination) {
				if (leaving && destination === undefined) return
				const change = ++pageChange
				const nextOthers = destination ?? !others
				if (nextOthers === others) return
				leaving = true
				el.ariaBusy = 'true'
				try {
					if (destination === undefined) playUse(app.audio, others ? 'lobby.back' : 'splash.mode')
					if (nextOthers) await loadOtherGames()
					if (run.signal.aborted || change !== pageChange) return
					await transitionMenu(nextOthers, run.signal, () => {
						if (change !== pageChange) return
						app.modes.start('home', {
							options: { others: nextOthers, setup, heldKeys: [...heldKeys] },
						})
					})
				} finally {
					leaving = false
					el.removeAttribute('aria-busy')
				}
			}
			async function activate(index) {
				if (leaving) return
				if (buttons[index].hasAttribute('data-switch')) return switchPage()
				if (buttons[index] === studioButton) {
					if (chooserOpen()) closeChooser(true)
					else openChooser()
					return
				}
				const data = buttons[index].dataset
				const beforeStart = data.save && games.pick(data)
				if (data.save && !beforeStart) return
				const { mode, map: mapId } = data
				const destination = beforeStart ? 'world' : data.destination
				count('home.pick', { mode: destination?.split('&')[0] ?? mode })
				leaving = true
				el.ariaBusy = 'true'
				try {
					if (destination !== undefined) {
						const url = new URL(location.href)
						url.searchParams.set('mode', 'jars')
						for (const [key, value] of new URLSearchParams(destination))
							url.searchParams.set(key, value)
						playUse(app.audio, 'splash.enter')
						await openDestination(url, run.signal, beforeStart)
					} else if (mode === 'moba') {
						backdrop ??= catalog.createBackdrop()
						activeBackdrop = backdrop
						if (setup.map !== mapId) {
							// Rosters belong to a map: don't carry four party picks into a 3v3.
							setup.map = mapId
							delete setup.picks
							setup.heroId = catalog.suggestedHero(mapId) ?? setup.heroId
						}
						playUse(app.audio, 'splash.enter')
						await openMode(
							'moba-lobby',
							{
								options: { el, backdrop, setup, heldKeys: [...heldKeys], device },
								beforeStart() {
									transferred = true
									dropTiles()
								},
							},
							run.signal,
						)
						if (transferred) document.body.append(sheet)
					} else {
						playUse(app.audio, 'splash.mode')
						await openMode(mode, {}, run.signal)
					}
				} finally {
					leaving = false
					el.removeAttribute('aria-busy')
				}
			}
			function dropTiles() {
				if (pop?.playState === 'running') pop.commitStyles()
				pop?.cancel()
				// Moving to the sheet cuts any running transition, like a clicked card's spring back
				// from pressed: carry each pose across, then let it go so the spring finishes in flight.
				const poses = buttons.map((button) => getComputedStyle(button).transform)
				buttons.forEach((button, i) => (button.style.transform = poses[i]))
				sheet.append(chrome)
				requestAnimationFrame(() => {
					void chrome.offsetWidth
					for (const button of buttons) button.style.transform = ''
				})
				const picked = buttons.find((button) => button.classList.contains('selected'))
				const order = [
					chrome.querySelector('.front-heading'),
					notice,
					brief,
					...buttons.filter((button) => button !== picked),
					picked,
				].filter(Boolean)
				// The heading, notice and Back fly up and left. The cards and Dodgeball fall.
				const { title, card, bonus, cardScale } = tune.tile.leave
				const flight = (node) => {
					const [x, y] = node.matches('.front-heading, .front-notice, .back-button')
						? title
						: node === brief || node.classList.contains('front-bonus')
							? bonus
							: card
					const scale = node.classList.contains('front-tile') ? cardScale : 1
					return { translate: `${x * 100}vw ${y * 100}vh`, scale }
				}
				Promise.all(
					order.map(
						(node, i) =>
							node.animate([{ ...flight(node), rotate: i % 2 ? '-4deg' : '4deg' }], {
								duration: tune.tile.drop * 1000,
								delay: i * tune.tile.stagger * 1000,
								easing: 'cubic-bezier(0.5, 0, 0.9, 0.4)',
								fill: 'forwards',
							}).finished,
					),
				).then(
					() => sheet.remove(),
					() => sheet.remove(),
				)
			}
			function deny() {
				playUse(app.audio, 'splash.deny')
				el.querySelector('.front-modes').animate(
					[0, -1, 1, -0.5, 0].map((x) => ({ translate: `${x * 1.5}vmin 0` })),
					tune.deny.shake * 1000,
				)
			}
			let device = ''
			function setDevice(next) {
				if (device === next) return
				device = next
				el.dataset.device = next
			}
			setDevice(matchMedia('(any-hover: none)').matches ? 'mouse' : 'keyboard')
			// Home plays like a small instrument: one note per control (tune.note), heard once when
			// the pointer, keys or pad land on it and again when the pointer leaves and returns,
			// never on entry or while it stays there.
			const noteOf = (button) => {
				const { scale, studio, other } = tune.note
				if (button.matches('.front-other')) return other
				if (button.matches('.front-studio')) return studio
				return scale[1]
			}
			let held = null
			const note = (control, step, silent = false) => {
				if (held === control) return
				held = control
				if (!silent) playUse(app.audio, 'splash.note', null, 1, step)
			}
			if (!others) {
				// A pointer that left a control and came back strikes its note again; entering never
				// fires from inside, and the note itself waits for a real move.
				el.addEventListener(
					'pointerenter',
					(event) => {
						if (event.pointerType !== 'touch' && event.target === held) held = null
					},
					{ capture: true, signal: run.signal },
				)
				const hear = () => note(music, tune.note.music)
				music.addEventListener('pointermove', hear)
				music.addEventListener('focus', hear)
			}
			const controls = tileControls(app, run, buttons, {
				move: others
					? undefined
					: (index, entry) => note(buttons[index], noteOf(buttons[index]), entry),
				focus(index) {
					if (!others) return
					readBrief(index)
					for (const button of buttons) {
						button.setAttribute('aria-current', String(button === buttons[index]))
					}
				},
				activate,
				back: others
					? switchPage
					: () => {
							if (!games.back() && !leaving) deny()
						},
				device: setDevice,
			})
			// Start on the last game, or on the chosen map when returning from the lobby.
			let previous = buttons.findIndex((b) => b.ariaCurrent === 'true')
			if (others && options.backdrop)
				previous = buttons.findIndex((b) => b.dataset.map === setup.map)
			controls.point(Math.max(0, previous))
			window.addEventListener(
				'keydown',
				(event) => {
					if (intro) {
						if (!event.ctrlKey && !event.altKey && !event.metaKey) event.preventDefault()
						return finishIntro()
					}
					if (event.code === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) {
						const end = event.shiftKey ? 0 : buttons.length - 1
						if (event.target === buttons[end] || event.target === music) {
							event.preventDefault()
							if (event.target === music) controls.point(buttons.length - 1 - end)
							else music.focus()
							return
						}
					}
					if (event.repeat && ['Enter', 'Space'].includes(event.code)) event.preventDefault()
					if (!options.heldKeys?.includes(event.code)) controls.key(event)
				},
				{ signal: run.signal },
			)
			window.addEventListener(
				'keyup',
				(event) => {
					options.heldKeys = options.heldKeys?.filter((code) => code !== event.code)
				},
				{ signal: run.signal },
			)
			let padBack = false
			run.system('input', () => {
				const input = app.input.consumeMenuInput()
				const pad = app.input.pad()
				if (intro && (input.move || input.confirm || pad?.buttons.some(Boolean))) {
					app.input.resetActions()
					return finishIntro()
				}
				if (!chooserOpen()) return controls.pad(input, pad)
				const held = !!pad?.buttons[1]
				if (held && !padBack) closeChooser(true)
				else if (input.move) setChoice(choosing + input.move)
				else if (input.confirm) choices[choosing].click()
				padBack = held
			})
			run.debug.expose({
				screen: 'splash',
				front: {
					others,
					crossfade: backdrop?.crossfade,
					get screen() {
						return 'modes'
					},
				},
			})
			run.signal.addEventListener(
				'abort',
				() => {
					if (activeBackdrop === backdrop) activeBackdrop = null
					if (activeFront === front) activeFront = null
					// Handed over, `el` and its backdrop belong to the lobby and stay in the document.
					if (!transferred) {
						backdrop?.dispose()
						el.remove()
					}
					outside.forEach((child, i) => (child.inert = inert[i]))
				},
				{ once: true },
			)
			return {
				switchPage,
				epoch: 0,
				snapshot: () => ({ screen: 'modes' }),
				apply: () => false,
				validFact: () => false,
			}
		},
	})
	return { loadOtherGames }
}
