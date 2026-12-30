import * as input from './input.js'
import { tunerShut } from './workshop.js'
import * as audio from './audio.js'
import { createApp, STEP } from './app.js'
import { direct, pointClick, POINT_CLICK, PRESETS } from './intents.js'
import { createOverlay } from './overlay.js'
import { createPerformanceMonitor } from './performance.js'
import { framePlayed } from './play-metrics.js'
import { captureBootError, setPlace, telemetryOn } from './telemetry.js'
import { applyCssVariables } from './style.js'
import { log, createCombatLog, createDebugPanel } from './debug.js'
import { createFrameMeter } from './frame-meter.js'
import { createProofApi } from './proof.js'
import { tune } from './tune.js'
import { controls, cyclePreset, onPreset } from './controls.js'
import { createPlayerFeedback, shortAgent } from './player-feedback.js'

// The browser shell: builds the DOM services, runs the requestAnimationFrame loop, and owns diagnostics, mute and the collider overlay.
// The 3D stage (Three.js + style pass) and Rapier physics load on demand, so 2D routes (Home) stay light.
export function createBrowserApp() {
	applyCssVariables() // one palette drives both the WebGL world and the HTML chrome
	let RAPIER = null
	let rapierPromise = null
	let world = null
	let worldPromise = null
	let stage = null
	let stagePromise = null

	// Rapier ships as wasm: a dynamic import isolates it and its init into their own chunk (vite-plugin-wasm), so there's no RAPIER.init() to await and the wasm stays a cacheable file instead of base64-inlining into the bundle.
	function loadPhysics() {
		if (RAPIER) return Promise.resolve(RAPIER)
		rapierPromise ??= import('@dimforge/rapier3d')
			.then((mod) => {
				RAPIER = mod
				return mod
			})
			.catch((err) => {
				rapierPromise = null
				throw err
			})
		return rapierPromise
	}
	function loadWorld() {
		if (world) return Promise.resolve(world)
		worldPromise ??= loadPhysics()
			.then((R) => {
				if (!world) {
					world = new R.World({ x: 0, y: tune.physics.gravity, z: 0 })
					world.timestep = STEP
				}
				return world
			})
			.catch((err) => {
				worldPromise = null
				throw err
			})
		return worldPromise
	}
	function loadStage() {
		if (stage) return Promise.resolve(stage)
		stagePromise ??= import('./stage.js')
			.then(({ createStage }) => {
				stage = createStage()
				return stage
			})
			.catch((err) => {
				stagePromise = null
				throw err
			})
		return stagePromise
	}

	const debugWorlds = []
	const activeWorld = () => debugWorlds.at(-1)?.world ?? world
	const perf = createPerformanceMonitor()
	const stats = { fps: 0, perf: null }
	const panel = createDebugPanel()
	function pointerGround() {
		return stage ? stage.pointerGround(input.pointerNDC()) : null
	}
	const clicks = pointClick(input, pointerGround)
	const bindings = {
		direct: () => direct(input, pointerGround),
		pointClick: ({ stickAim }) => clicks(stickAim),
	}
	let scheme = 'direct'
	const app = createApp({
		device: {
			sample(next, context) {
				if (!bindings[next]) throw new Error(`No device binding for scheme: ${next}`)
				scheme = next
				return bindings[next](context)
			},
			reset: input.resetActions,
		},
		get scene() {
			return stage?.view.scene ?? null
		},
		get world() {
			return world
		},
		get RAPIER() {
			return RAPIER
		},
		get renderer() {
			return stage?.view.renderer ?? null
		},
		renderStyled: (target, from, options) => stage?.view.renderStyled(target, from, options),
		setPalette: (palette) => stage?.view.setPalette(palette),
		setStylePreset: (preset) => stage?.view.setStylePreset(preset) ?? (() => {}),
		camera: {
			get view() {
				return stage?.view.camera ?? null
			},
			get aim() {
				return stage?.view.aimCamera ?? null // never shaken: pointer rays stay gameplay-stable
			},
			shake: (amount) => stage?.view.addShake(amount),
			kick: (amount) => stage?.view.kickFov(amount),
			nudge: (direction, amount) => stage?.view.nudge(direction, amount),
			impactFrame: (...args) => stage?.view.impactFrame(...args),
			update: (dt) => stage?.view.updateCamera(dt),
			frame: (fn) => stage?.view.frame(fn) ?? (() => {}),
		},
		loadStage,
		loadPhysics,
		loadWorld,
		input,
		audio,
		overlay: createOverlay(),
		debug: {
			panel,
			perf,
			stats,
			combat: createCombatLog(),
			log,
			world(nextWorld) {
				const entry = { world: nextWorld }
				debugWorlds.push(entry)
				nextWorld.gravity = { x: 0, y: tune.physics.gravity, z: 0 }
				return () => {
					const index = debugWorlds.indexOf(entry)
					if (index < 0) return
					debugWorlds.splice(index, 1)
					const active = activeWorld()
					if (active) active.gravity = { x: 0, y: tune.physics.gravity, z: 0 }
				}
			},
		},
	})
	log.info('booted', { shell: 'browser' })

	// Mute the shared output so already-playing cues go silent too.
	const muteBtn = document.querySelector('.mute')
	const muteWaves = muteBtn.querySelectorAll('path')[1]
	function renderMute() {
		const muted = !tune.output.sound
		// The speaker keeps its sound waves, or wears a cross when muted.
		muteWaves.setAttribute(
			'd',
			muted ? 'M16 9l5.5 6M21.5 9L16 15' : 'M16 9a4.2 4.2 0 0 1 0 6M19.5 5.5a9 9 0 0 1 0 13',
		)
		muteBtn.classList.toggle('muted', muted)
		muteBtn.title = muted ? 'Unmute' : 'Mute'
		muteBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound')
		muteBtn.setAttribute('aria-pressed', String(muted))
	}
	muteBtn.addEventListener('click', () => {
		audio.setSound(!tune.output.sound)
		renderMute()
		if (tune.output.sound) audio.playUiSound('switch') // audible confirmation when unmuting
	})
	renderMute()
	audio.clickSounds()

	// Edge panning wants the cursor to hit the real screen edge, so offer fullscreen where it exists.
	const fullscreenBtn = document.querySelector('.fullscreen')
	const fullscreenIcon = fullscreenBtn.querySelector('path')
	function renderFullscreen() {
		const on = Boolean(document.fullscreenElement)
		fullscreenIcon.setAttribute(
			'd',
			on ? 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6' : 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6',
		)
		fullscreenBtn.title = on ? 'Exit fullscreen' : 'Fullscreen'
		fullscreenBtn.setAttribute('aria-label', fullscreenBtn.title)
	}
	fullscreenBtn.hidden = !document.fullscreenEnabled
	fullscreenBtn.addEventListener('click', () => {
		if (document.fullscreenElement) document.exitFullscreen()
		else document.documentElement.requestFullscreen().catch(() => {}) // refused outside a user gesture or by the OS
		fullscreenBtn.blur() // keep Space and Enter for the game
	})
	document.addEventListener('fullscreenchange', renderFullscreen, { signal: app.signal })
	renderFullscreen()

	// The keyboard and mouse preset, beside fullscreen so it's reachable in every lobby and match. Its icon says
	// what the preset asks of your hands: a mouse for MOBA, keys and a mouse for WASD, keys alone for keyboard
	// only. Switching prints the scheme on the floor around your hero (moba's scheme-view.js). Only pointClick modes read presets.
	const controlsBtn = document.querySelector('.controls-toggle')
	const presetIcons = {
		moba: { d: 'M12 2A7 7 0 0 1 19 9v6a7 7 0 0 1-14 0V9a7 7 0 0 1 7-7zM12 6.5v3.5', width: 3 },
		wasd: {
			d: 'M6 7.2h4.2v4.2H6zM.6 12.6h4.2v4.2H.6zM6 12.6h4.2v4.2H6zM11.4 12.6h4.2v4.2h-4.2zM20.6 4.5a2.8 2.8 0 0 1 2.8 2.8v9.4a2.8 2.8 0 0 1-5.6 0V7.3a2.8 2.8 0 0 1 2.8-2.8zM20.6 7.2v2.6',
			width: 2.2,
		},
		keyboard: { d: 'M9.5 4.5h5v5h-5zM1.5 14h5v5h-5zM9.5 14h5v5h-5zM17.5 14h5v5h-5z', width: 3 },
	}
	function renderPreset() {
		const ids = Object.keys(PRESETS)
		const next = ids[(ids.indexOf(controls.preset) + 1) % ids.length]
		const icon = presetIcons[controls.preset]
		const path = controlsBtn.querySelector('path')
		path.setAttribute('d', icon.d)
		path.setAttribute('stroke-width', icon.width)
		controlsBtn.title = `Controls: ${PRESETS[controls.preset].name}`
		controlsBtn.setAttribute('aria-label', `${controlsBtn.title}. Switch to ${PRESETS[next].name}`)
	}
	controlsBtn.addEventListener('click', () => {
		cyclePreset()
		app.intents.cancel(app.session.local[0]) // drop held aims from the old bindings
		controlsBtn.blur()
	})
	onPreset(renderPreset)
	renderPreset()

	// Feedback, last in the corner row: what the player writes goes out with where they were.
	createPlayerFeedback(document.querySelector('.feedback-toggle'), {
		place: () => app.debug.game.place?.() ?? null,
		context: () => ({
			url: location.href,
			screen: app.debug.game.screen ?? app.modes.active,
			device: input.activeDevice(),
			controls: controls.preset,
			browser: shortAgent(navigator.userAgent, matchMedia('(pointer: coarse)').matches),
			window: `${innerWidth}×${innerHeight}`,
			// The deployed commit (vite.config.js `define`).
			// oxlint-disable-next-line no-undef
			version: typeof __COMMIT__ === 'string' ? __COMMIT__.slice(0, 7) : 'dev',
		}),
	})

	app.debug.tune('engine/physics', tune.physics, (f, t) => {
		f.add(t, 'gravity', -30, 0, 0.1).onChange(() => {
			const active = activeWorld()
			if (active) active.gravity = { x: 0, y: t.gravity, z: 0 }
		}).unit = 'm/s²'
		f.add(t, 'timeScale', 0, 2, 0.05).unit = 'multiplier'
		f.add(t, 'paused').unit = 'bool'
	})
	app.debug.tune('engine/camera', tune.camera)
	app.debug.tune('engine/pointClick', POINT_CLICK, (f, t) => {
		f.add(t, 'deadzone', 0, 0.5, 0.01).name('stick deadzone').unit = 'fraction'
		f.add(t, 'curve', 1, 3, 0.05).name('stick curve').unit = 'multiplier'
		f.add(t, 'resend', 10, 300, 1).name('RMB resend (ms)').unit = 'ms'
	})
	app.debug.tune('engine/output', tune.output, (f, t) => {
		f.add(t, 'sound').onChange(() => {
			audio.setSound(t.sound)
			renderMute()
		}).unit = 'bool'
		f.add(t, 'volume', 0, 1, 0.05).onChange(audio.syncMusic).unit = 'fraction'
		f.add(t, 'shake').unit = 'bool'
	})
	app.debug.tune('engine/debug', tune.debug, (f, t) => {
		f.add(t, 'showColliders').onChange(() => stage?.setShowColliders(t.showColliders)).unit = 'bool'
		f.add(t, 'logLevel', ['debug', 'info', 'warn', 'error'])
		f.add({ dumpLog: () => log.dump() }, 'dumpLog').name('dump log → console')
	})

	// window.dt (core/proof.js) stays once shown, so a proof can hide the HUD for a screenshot.
	const hud = document.querySelector('.hud')
	const combatEl = document.querySelector('.combat')
	const proof = createProofApi(app, input)
	// The frame meter is up while the Tuner is open, or pinned to stay up in play. It only watches, so bests still count.
	let meter = null
	let pinned = false
	let diagnostics = false
	let peeking = false
	const pinButton = document.createElement('button')
	function syncMeter() {
		pinButton.textContent = pinned ? 'unpin frame meter' : 'keep frame meter while playing'
		if (pinned || diagnostics || peeking) meter ??= createFrameMeter()
		else {
			meter?.remove()
			meter = null
		}
	}
	function togglePin() {
		pinned = !pinned
		syncMeter()
	}
	pinButton.addEventListener('click', () => {
		togglePin()
		pinButton.blur() // the Tuner keeps keys pressed inside it
	})
	panel.addControl(pinButton, app.signal)
	const query = new URLSearchParams(location.search)
	function setDiagnostics(enabled) {
		diagnostics = enabled
		hud.hidden = !enabled
		combatEl.hidden = !enabled
		if (enabled) panel.show()
		else panel.hide()
		if (enabled || import.meta.env.DEV) window.game = app.debug.game
		else delete window.game
		if (enabled || import.meta.env.DEV) window.dt = proof
		syncMeter()
	}
	setDiagnostics(query.has('debug') || query.has('knobs'))
	// In a campaign without the workshop, the key opens the Tuner alone: no diagnostics and no window.game.
	function setPeeking(open) {
		peeking = open
		panel.ignoreSaved(!open)
		if (open) panel.show()
		else panel.hide()
		syncMeter()
	}
	app.on('mode', (id) => {
		if (peeking) setPeeking(false)
		setPlace(id)
		const shut = tunerShut(id)
		if (shut && diagnostics) setDiagnostics(false)
		panel.ignoreSaved(shut)
	})
	window.addEventListener(
		'keydown',
		(e) => {
			if (e.defaultPrevented || e.repeat) return
			if (e.code !== 'Backquote' && !(app.modes.active === 'home' && e.key === '~')) return
			const altGraph = e.getModifierState('AltGraph')
			if (e.metaKey || ((e.ctrlKey || e.altKey) && !altGraph)) return
			if (
				e.target?.closest?.(
					'input:not([type="range"], [type="checkbox"]), textarea, select, [contenteditable], dialog[open]',
				)
			)
				return
			if (!tunerShut(app.modes.active)) setDiagnostics(!diagnostics)
			else if (app.modes.active === 'campaign') setPeeking(!peeking)
			// Home has no Tuner for a child to find, so there the key pins and unpins the meter itself.
			else togglePin()
		},
		{ signal: app.signal },
	)

	app.debug.expose({
		tune: app.debug.tunables,
		perf,
		get renderer() {
			return stage?.view.renderer ?? null
		},
		// Draws the current state now, so a proof that steps the simulation itself can grab the canvas (scripts/cast.js).
		render: () => stage?.view.render(),
		get scene() {
			return stage?.view.scene ?? null
		},
		get camera() {
			return stage?.view.camera ?? null
		},
		get world() {
			return activeWorld()
		},
		async benchmark({ seconds = 10, warmup = 2 } = {}) {
			if (
				![seconds, warmup].every(Number.isFinite) ||
				seconds <= 0 ||
				seconds > 60 ||
				warmup < 0 ||
				warmup > 60
			)
				throw new Error('Invalid benchmark duration')
			await new Promise((resolve) => setTimeout(resolve, warmup * 1000))
			perf.enabled = true
			perf.reset()
			const before = app.debug.game.snapshot?.()
			await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
			const renderer = stage?.view.renderer
			return {
				...perf.report(),
				before,
				after: app.debug.game.snapshot?.(),
				viewport: {
					width: innerWidth,
					height: innerHeight,
					pixelRatio: renderer?.getPixelRatio() ?? devicePixelRatio,
				},
				draw: renderer ? { ...renderer.info.render } : null,
				memory: renderer ? { ...renderer.info.memory } : null,
				hidden: document.hidden,
			}
		},
	})

	// Core's input phase: poll the pad, turn its pause button into the menu event, and tell the overlay which glyphs to show.
	app.system('input', ({ dt }) => {
		input.pollGamepad(dt, scheme === 'direct')
		if (input.consumePause()) app.emit('menu')
		app.overlay.setDevice(input.activeDevice())
		// The pad ignores presets and touch has none.
		controlsBtn.hidden =
			scheme !== 'pointClick' || ['gamepad', 'touch'].includes(input.activeDevice())
	})
	let simulationEnd = 0
	app.system('present', () => {
		if (perf.enabled) simulationEnd = performance.now()
	})

	let last = performance.now()
	window.addEventListener('blur', () => app.emit('blur'), { signal: app.signal })
	// Reset stale rAF time on tab return to avoid an artificial 0.1s simulation step.
	document.addEventListener(
		'visibilitychange',
		() => {
			if (document.hidden) return
			last = performance.now()
			meter?.reset()
		},
		{ signal: app.signal },
	)
	let frames = 0
	let fpsTimer = 0
	let rafId = 0

	function frame(now) {
		if (app.signal.aborted) return
		const frameStart = perf.enabled ? performance.now() : 0
		const interval = now - last
		// A frame callback can arrive without a timestamp (some embedded or automated browsers do this).
		// Treat such a frame as no time passed, so no clock or position turns into NaN.
		const dt = Number.isFinite(interval) ? Math.min(Math.max(interval, 0) / 1000, 0.1) : 0
		if (Number.isFinite(now)) last = now
		meter?.frame(now, interval)
		app.frame(dt)
		stage?.drawColliders(activeWorld())
		const renderStart = perf.enabled ? performance.now() : 0
		const drawn = !!stage && app.shouldRender
		if (stage) {
			if (drawn) stage.view.render()
			else stage.view.renderer.info.reset()
		}
		const renderEnd = perf.enabled ? performance.now() : 0
		if (telemetryOn) framePlayed(app.modes.active, interval, drawn, app.clock.paused)

		frames++
		fpsTimer += Number.isFinite(interval) ? interval / 1000 : 0
		if (fpsTimer >= 0.5) {
			stats.fps = Math.round(frames / fpsTimer)
			stats.perf = perf.enabled ? perf.report() : null
			frames = 0
			fpsTimer = 0
		}
		if (perf.enabled && Number.isFinite(interval))
			perf.record({
				frame: interval,
				simulation: simulationEnd - frameStart,
				presentation: renderStart - simulationEnd,
				render: renderEnd - renderStart,
				cpu: performance.now() - frameStart,
			})
		rafId = requestAnimationFrame(frame)
	}
	const disposeApp = app.dispose
	app.dispose = () => {
		cancelAnimationFrame(rafId)
		disposeApp()
		stage?.dispose()
		stage = null
		world?.free()
		world = null
	}
	app.run = () => {
		rafId = requestAnimationFrame(frame)
	}
	return app
}

export function reportBootError(err) {
	captureBootError(err)
	console.error(err)
	log.error('boot failed', String(err))
	const hud = document.querySelector('.hud')
	hud.hidden = false
	hud.textContent = 'boot error — see console\n' + err
}
