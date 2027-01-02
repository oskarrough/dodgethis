import { count, registerLevels, setPlace } from '../../core/telemetry.js'
import * as THREE from 'three'
import { K, createReins, swept } from './creatures/king.js'
import { raised } from './courts/step-back.js'
import { createSimulation, forwardOf, previewEncounter } from './sim.js'
import { buildLevel, levelEncounter } from './level.js'
import { createLevelPortal } from './portal.js'
import { createTimeline } from './replay/timeline.js'
import { createCamera } from './camera.js'
import { captureEscape } from './escape.js'
import { hopOf } from './hop.js'
import { createHud } from './hud.js'
import { createSounds } from './sounds.js'
import T from './tune.js'
import { createNearMiss } from './near-miss.js'
import { createCloseCall } from './close-call.js'
import { createMoments, cutInTime } from './cut-in.js'
import { workshopOpen } from '../../core/workshop.js'
import { campaignLevel, catalogue, heltborgLevel, levelName } from './catalogue.js'
import { challengeRound, recordClear } from './progress.js'
import lock from './playground-lock.json'
import { keptDraft, openEditor } from './editor/index.js'
import { createTouchControls } from './touch-controls.js'
import { fightSong, songOfLevel } from './region-music.js'
import { startArchipelago } from './archipelago-walk.js'

// /play?playground opens the Playground; /play?level=1 starts the first puzzle.
// Time moves when you do. Win or lose, the round replays at true speed
// from behind her; a loss late in Heltborg opens on its last exchange.
// One button: catch what is near, throw what is held. R starts over during play.

// How much of a lost climb of Heltborg the replay shows, in world seconds.
const lastExchange = {
	wholeFight: 8, // a fight this short is replayed from its first step
	beforeThrow: T.windup + 0.75, // time to find the jar before she draws breath
	noThrow: 4, // a fall or a Heron
	turn: 1, // scrubbing in from the climb, the lens comes round to the shot over this long
}

// `high=2.4` tries a level with its balcony at another height, in metres. It sets no best.
function trialHeight(level, params) {
	const { encounter } = catalogue.get(level)
	const high = Number(params.get('high'))
	return high > 0 && encounter?.balcony ? raised(encounter, high) : null
}

// Keep the opening sight line when possible. A draft can put a wall in it, or move
// the start onto a balcony. Reserve the width of the gate and a stride beyond it.
function approach({ spawn, boxes }, obstacles, architecture, onFloor, sweepObstacles) {
	const { x, y = 0, z } = spawn
	const walls = [...obstacles, ...boxes].filter((o) => o.height > y && (o.bottom ?? 0) < y + 3)
	const supported = (p) =>
		architecture ? Math.abs(architecture.floor(p.x, y + 1e-5, p.z) - y) < 1e-5 : onFloor(p)
	for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
		const f = forwardOf(yaw, 0)
		const point = (d, side = 0) => ({ x: x + d * f.x - side * f.z, y, z: z + d * f.z + side * f.x })
		for (const d of [4.5, 3.5, 2.5]) {
			if (sweepObstacles(spawn, point(d + 0.75), T.radius, walls) !== null) continue
			if (sweepObstacles(point(d, -1.3), point(d, 1.3), 0.06, walls) !== null) continue
			if (!supported(point(d, -1.3)) || !supported(point(d, 1.3))) continue
			let clear = true
			for (let t = 0; t <= d + 0.75; t += 0.25) {
				if (!supported(point(t))) clear = false
			}
			if (clear) return { yaw, at: point(d) }
		}
	}
}

// The editor draws its own plan. Paint its still backdrop once the mesa's pictures
// arrive, without holding up the controls or redrawing all the scenery on every frame.
function stillBackdrop(scope, canvas) {
	let dirty = true
	let loading = false
	const repaint = () => {
		dirty = true
	}
	const size = new MutationObserver(repaint)
	size.observe(canvas, { attributeFilter: ['width', 'height'] })
	canvas.addEventListener('webglcontextrestored', repaint, { signal: scope.signal })
	const loader = THREE.DefaultLoadingManager
	const { onStart, onLoad } = loader
	const start = (...args) => {
		loading = true
		onStart?.call(loader, ...args)
	}
	const loaded = () => {
		loading = false
		repaint()
		onLoad?.call(loader)
	}
	loader.onStart = start
	loader.onLoad = loaded
	scope.renderDemand(() => {
		if (loading || !dirty) return false
		dirty = false
		return true
	})
	return () => {
		size.disconnect()
		if (loader.onStart === start) loader.onStart = onStart
		if (loader.onLoad === loaded) loader.onLoad = onLoad
	}
}

export function campaignMode(app, prepareMesa, mountEditorNav) {
	registerLevels(catalogue)
	const campaign = {
		scheme: 'direct',
		start(run, { options }) {
			const params = new URLSearchParams(location.search)
			const mesa = prepareMesa()
			const world =
				options.world ??
				(options.level === undefined && !params.has('level') && !params.has('playground'))
			if (!world) return campaign.playRound(run, mesa, params, options)
			return startArchipelago(
				app,
				run,
				mesa,
				mountEditorNav,
				(scope, island) => campaign.playRound(scope, mesa, params, { level: island.level }, island),
				options,
			)
		},
		// An island lends this round its place in the sky. The clock, glove, retries and
		// recording all belong to the same round as in the numbered campaign.
		playRound(run, mesa, params, options, island) {
			const { navigation } = mesa
			const { sweepObstacles } = navigation
			// Level 0 is the Playground: the mesa with plates, targets and doors.
			let level = campaignLevel(options.level ?? params.get('level'))
			const range = !island && params.has('range')
			const lanterns = !island && !range && !!level && params.has('lantern')
			const hop = hopOf(params)
			const cutInLink = !island && !range && params.has('cutin') && level === T.cutIn.level
			const fromStudio = params.get('from') === 'studio'
			// The Playground is for building, so its E and F are the player's.
			const workshop = workshopOpen() || (!level && !island)
			const toLevels = () => location.assign('/studio/levels/')
			const returnToLevels = !island && fromStudio && !!level
			const back = island
				? () => island.leave()
				: returnToLevels
					? toLevels
					: () => app.modes.start('home')
			function toggleRange() {
				// Use a fresh run in both directions: targets, marks and the held ball all belong to it.
				const url = new URL(location.href)
				if (range) url.searchParams.delete('range')
				else url.searchParams.set('range', '')
				history.replaceState(history.state, '', url)
				app.modes.start('campaign', {
					options: { level, draft: encounter },
				})
			}
			const canvas = document.querySelector('.app')
			const rig = createCamera(canvas, run.signal, (x, y) => {
				if (!inspecting || closeEditor || hud.covers(x, y)) return null
				return { activeLevel, camera: app.camera.view }
			})
			const sounds = createSounds()
			const hud = createHud(run.signal, {
				onBack: back,
				returnToLevels,
				onConfirm: confirmCard,
				onPause: pause,
				onToggleCamera: rig.toggleMode,
				onEdit: range || island ? null : () => openLevelEditor(),
				editKey: workshop,
				inWorld: !!island,
				fromArcade: island?.fromArcade,
				range: island ? undefined : range,
				onRange: toggleRange,
				onFly: level === 0 && workshop ? toggleFly : null,
				sounds,
			})
			run.signal.addEventListener('abort', () => app.setPalette({}))
			// The place's song goes on beneath the fight, unless the fight has one of its own.
			const placeSong = () =>
				(!level && !island) || range ? 'lobby' : (island?.song ?? songOfLevel(level))
			function playMusic() {
				const own = range ? null : fightSong(level)
				app.audio.setMusicScene(own ?? placeSong(), {
					under: !own && !!(level || island) && !range,
				})
			}
			let activeLevel, architecture, onFloor, obstacles, view
			function mountLevel(prepared) {
				activeLevel = prepared
				level = activeLevel.level
				if (!island) setPlace(level ? `level-${level}` : 'playground')
				architecture = activeLevel.architecture
				onFloor = activeLevel.onFloor
				obstacles = activeLevel.obstacles
				view = activeLevel.view
				activeLevel.setVisible(true)
				app.setPalette({ ...activeLevel.palette, glow: mesa.glow, lens: hud.lens })
			}
			// A moved building changes the clay that carries both the view and the player.
			function loadLevel(draft) {
				const next = buildLevel(app.scene, mesa, {
					level,
					range,
					lanterns,
					hop,
					draft,
					island,
				})
				activeLevel?.dispose()
				mountLevel(next)
			}
			const openingEditor = !island && !range && (options.editor || params.has('editor'))
			const resumeDrawing =
				fromStudio && openingEditor ? run.use((scope) => stillBackdrop(scope, canvas)) : null
			// Play always starts the authored level. Only the Playground plays its saved edit.
			const isLock = params.get('playground') === 'lock'
			const slot = options.slot ?? (isLock ? 'playground.trial-3' : 'playground')
			const stock = !!level && params.get('level') === String(level)
			let ranked = island
				? !!island.combatBests
				: stock && params.size === (cutInLink ? 2 : 1) && !options.draft && !openingEditor
			loadLevel(
				island?.encounter ??
					options.draft ??
					(level
						? trialHeight(level, params)
						: island
							? null
							: (keptDraft(slot, {
									obstacles: mesa.ground().obstacles,
									bounds: navigation.bounds,
								}) ?? (isLock ? lock : null))),
			)
			// The World's fingers come along to the fight. A level opened by its own link brings its own.
			const touch = island?.touch ?? createTouchControls(canvas, run)
			let encounter, camera
			let closeEditor = null
			let portal = null
			let checkpoint = null
			const moments = createMoments()
			// After cutting into a lost replay: when it was, and whether time still waits for you to move.
			let practice = null
			let shownTime = 0
			let waitForRelease = false
			let sim, timeline, told, phase, scale, burst, replayTime, replayEnd, beat, yaw, pitch, walked
			let turn, turnSpeed, whirl, heldFor, flow, heartbeat, dodged, knock, rimHold, stairOffset
			const closeCall = createCloseCall()
			const nearMiss = (level || island) && !range ? createNearMiss(run.signal) : null
			const reins = createReins()
			let tumble = null // the live fall over an edge, while the court slows for the beat
			let framing = null // how the replay keeps the fatal throw in view
			let inspecting = false
			let flying = false // Debug: the lens leaves the player's eyes while the court goes on.
			let lockedAtTakeoff = false
			let paused = false
			let clock = 0
			const authored = ranked && (!island || params.size === 0)
			// Changed values must not set a best: a round that saw the Tuner open does not count.
			let tuned = run.debug.panel?.watch()
			let measure = !workshop && authored ? challengeRound(run.signal, () => clock, !!island) : null
			let playedScale = 0
			let terrainTime = 0
			let holdingJump = false
			let beckoning = false
			let callAt = null
			// Only ordinary campaign links open on the Play card.
			let active =
				!openingEditor &&
				(!level || level > heltborgLevel || returnToLevels || (!!options.level && !options.draft))
			const arrows = new Set()
			let turnAge = 0
			let stillFor = 0 // real seconds stood still with an empty hand
			let idleFor = 0 // and with or without one
			let keptFor = 0 // real seconds stood still with a ball in it
			let restedFor = 0 // and since you last turned your head
			let settledFor = 0 // and since the hand last turned the view by more than a fidget
			const strayed = { yaw: 0, pitch: 0, fromYaw: 0, fromPitch: 0 }
			const bob = () => Math.sin(walked * 2.2) * 0.035 + stairOffset
			const locked = () => document.pointerLockElement === canvas
			let mouseCaptured = locked()
			let cheer = null // after a win: 'due' until the glove is free, then the seconds until its gesture sounds
			let resultTitle, completion
			let wonAt = null // where you stood when the slow motion after a win was over
			let usedMouse = !!island && mouseCaptured
			let interrupted = false // paused since this try began
			// A key that starts play again takes the mouse back for a player who was using it.
			const regainMouse = () => {
				if (usedMouse && !locked()) canvas.requestPointerLock?.()?.catch?.(() => {})
			}
			function releaseMouse() {
				// An intentional release can report back after play has already resumed.
				mouseCaptured = false
				if (locked()) document.exitPointerLock()
			}
			const inControl = () => phase === 'play' || phase === 'portal'

			function resetTurn() {
				holdingJump = false
				arrows.clear()
				turnAge = stillFor = idleFor = keptFor = restedFor = settledFor = 0
				beckoning = false
				callAt = null
				turn = turnSpeed = whirl = heldFor = heartbeat = 0
				scale = flow = T.idle
				nearMiss?.reset()
				dodged = null // the ball whose dodge may still pay for the next catch, and until when
			}

			const forSim = (draft) => activeLevel.forSim(draft)
			function closePortal(layout) {
				if (!portal) return
				portal.gate.dispose()
				portal.prepared?.dispose({
					keepTerrain: !!activeLevel.terrain && activeLevel.terrain === portal.prepared.terrain,
				})
				if (portal.fallback && layout === encounter) {
					if (activeLevel.sameBuildings(layout)) view.setLayout(layout)
					else loadLevel(layout)
				}
				portal = null
			}
			function beginRound(layout = encounter, preparedSim = null) {
				closePortal(layout)
				sim =
					preparedSim ?? createSimulation(forSim(layout), obstacles, onFloor, navigation, { hop })
				if (layout !== encounter) {
					encounter = layout
					if (!preparedSim) view.setLayout(layout)
				}
				// A peek in practice belongs to that fight. Changed settings can outlast it.
				if (practice) tuned = run.debug.panel?.watch({ includeOverrides: true })
				checkpoint = practice = null
				moments.clear()
				if (!preparedSim) view.reset(sim.jars)
				startPlay()
			}
			function retryRound() {
				measure?.end('retried')
				island?.tally('retried')
				if (!checkpoint || sim.over !== 'lost') return beginRound()
				restoreCheckpoint()
				startPlay()
			}
			const saveCheckpoint = () => ({
				sim: sim.snapshot(),
				hand: view.hand.snapshot(),
				rewind: timeline.checkpoint(),
				clock,
				walked,
				stairOffset,
			})
			function restoreCheckpoint() {
				sim.restore(checkpoint.sim)
				checkpoint.rewind()
				view.reset(sim.jars)
				view.hand.restore(checkpoint.hand)
			}
			const canCutIn = () =>
				cutInLink &&
				level === T.cutIn.level &&
				!closeEditor &&
				sim.over === 'lost' &&
				(phase === 'replay' || phase === 'done')
			// Back into the lost fight at the moment on screen. Nothing from here on counts, and R,
			// which finds no checkpoint, begins a real attempt.
			function cutIn() {
				const filmOver = phase === 'done' && shownTime >= replayEnd
				checkpoint = moments.returnTo(cutInTime(shownTime, sim.endedAt, filmOver))
				if (!checkpoint) return
				practice = { from: checkpoint.sim.t, waiting: true }
				active = true
				regainMouse()
				restoreCheckpoint()
				startPlay()
				checkpoint = null
				waitForRelease = true
			}
			function startPlay() {
				if (phase === 'done' || phase === 'portal') active = true
				interrupted = false
				endFlight()
				told = checkpoint ? sim.facts.length : 0
				phase = 'play'
				playMusic()
				knock = null
				tumble = null
				rimHold = 0
				resetTurn()
				burst = 0
				replayTime = 0
				beat = 0
				yaw = sim.player.yaw
				pitch = sim.player.pitch
				walked = checkpoint?.walked ?? island?.walked ?? 0
				stairOffset = checkpoint?.stairOffset ?? island?.stairOffset ?? 0
				startTimeline()
				app.intents.drain('local')
			}
			beginRound(activeLevel.encounter, activeLevel.sim)

			function startTimeline() {
				paused = false
				inspecting = false
				hud.scrubber.close()
				rig.resetToPov()
				clock = checkpoint?.clock ?? 0
				if (active && !practice) measure?.start(level)
				playedScale = 0
				if (checkpoint) return showRecorded(sim.t, 0)
				timeline = createTimeline({
					seed: encounter.seed,
					architecture,
					zonesCount: encounter.zones?.length,
				})
				const opening = recordLive(0)
				// The walk hands over mid-frame. Show the real door height before time advances.
				if (island) view.draw(opening, { cameraState: camera, live: true })
			}

			// The scrubber owns a read head, not the clock that brought us here. Even in
			// the automatic replay its transport and the sound cursor stay parked together.
			function pause(preview = false) {
				// A paused fight stays still. Only the replay and an explicit time-machine link
				// open the recording and give the camera its own controls.
				if (active) paused = phase !== 'done'
				interrupted = true
				rig.freeze()
				const replay = phase === 'replay' || phase === 'done'
				if (active && (replay || preview) && !portal && timeline.duration > 0) {
					inspecting = true
					hud.scrubber.open(
						timeline,
						replay ? replayTime : timeline.end,
						replay ? replayEnd : timeline.end,
						replay,
					)
				}
				active = false
				arrows.clear()
				turnAge = 0
				beckoning = false
				callAt = null
				run.intents.cancel('local')
				releaseMouse()
			}

			function resume() {
				paused = false
				if (inspecting) {
					hud.scrubber.close()
					inspecting = false
					if (phase === 'replay') rig.startChase(framing)
					else if (!flying) rig.resetToPov()
					// A catch may arrive before another render. Put its reference eye and
					// glove back now, not on the next animation frame.
					showRecorded(phase === 'replay' ? replayTime : timeline.end, 0)
				}
				run.intents.cancel('local')
				active = true
				if (phase === 'play' && !practice) measure?.start(level)
				if (flying) {
					releaseMouse()
					rig.startFly()
				}
			}

			// Flight: the replay camera, with the court still running. The player stands where
			// they took off, deaf to the keys, until the lens comes down and they land beneath it.
			function toggleFly() {
				if (!active || closeEditor || portal || phase !== 'play') return
				if (!flying) {
					ranked = false
					flying = true
					lockedAtTakeoff = locked()
					hud.setFly(true)
					releaseMouse()
					resetTurn()
					rig.startFly()
					return
				}
				landFromFlight()
				if (lockedAtTakeoff) regainMouse()
			}
			function endFlight() {
				flying = false
				hud?.setFly(false)
			}
			// Land at the nearest safe ground below the lens, facing where it looked; with none
			// near, stay where flight began.
			function landFromFlight() {
				const p = sim.player
				const look = camera.target.clone().sub(camera.eye)
				const spot = sim.landing(camera.eye)
				if (spot) {
					Object.assign(p, spot, { vx: 0, vy: 0, vz: 0, grounded: true, jumping: false })
					p.dash = p.dashCooldown = 0
					if (look.lengthSq() > 1e-8) {
						yaw = Math.atan2(-look.x, -look.z)
						pitch = THREE.MathUtils.clamp(
							Math.atan2(look.y, Math.hypot(look.x, look.z)),
							-1.35,
							Math.PI / 2 - 0.001,
						)
					}
					walked = stairOffset = 0
				}
				endFlight()
				p.yaw = yaw
				p.pitch = pitch
				rig.resetToPov()
				run.intents.cancel('local')
				recordLive(0)
			}

			function openPortal() {
				// If a draft walls the player in on all sides, restore the authored approach
				// for this walk only. E and R still own the unmodified draft.
				const path = approach(encounter, obstacles, architecture, onFloor, sweepObstacles)
				let layout = path ? encounter : levelEncounter(level, architecture)
				let route = path ?? approach(layout, obstacles, architecture, onFloor, sweepObstacles)
				// The authored spawn can itself be behind a newly placed wall.
				if (!route && !activeLevel.sameBuildings(null)) {
					loadLevel()
					layout = activeLevel.encounter
					route = approach(layout, obstacles, architecture, onFloor, sweepObstacles)
				}
				// The bare causeway and the central court both have a clear northbound lane.
				const spawn = architecture?.spawn ?? T.spawn
				const { at, yaw: facing } = route ?? { yaw: 0, at: { x: spawn.x, y: 0, z: spawn.z - 4 } }
				const walkLayout = route ? layout : { ...layout, spawn, boxes: [] }
				if (!path) view.setLayout(walkLayout)
				view.reset()
				const cleared = {
					...forSim(walkLayout),
					jars: [],
					zones: [],
					herons: false,
					snappers: undefined,
				}
				const walk = createSimulation(cleared, obstacles, onFloor, navigation, { hop })
				const nextLevel = level === heltborgLevel ? null : level + 1
				const prepared =
					nextLevel === null
						? null
						: buildLevel(app.scene, mesa, {
								level: nextLevel,
								lanterns,
								hop,
								range: false,
								sharedTerrain: activeLevel.terrain,
								visible: false,
							})
				const gate = createLevelPortal(app, {
					glow: mesa.glow,
					at,
					yaw: facing,
					nextLevel,
					seconds: sim.endedAt,
					near: activeLevel,
					far: prepared,
				})
				const start = { ...walk.player, yaw: facing, pitch: 0.12 }
				portal = { gate, walk, start, nextLevel, prepared, fallback: !path }
				phase = 'portal'
				rig.resetToPov()
				view.reset([])
				resetWalk()
			}
			function resetWalk() {
				Object.assign(portal.walk.player, portal.start)
				portal.gate.reset(portal.walk.player)
				yaw = portal.start.yaw
				pitch = portal.start.pitch
				walked = stairOffset = burst = 0
				resetTurn()
				const { move } = app.intents.drain('local')
				waitForRelease = Math.hypot(move.x, move.z) > 0.01
			}
			function applyArrival(
				nextSim,
				nextEncounter,
				nextArchitecture,
				nextObstacles,
				nextOnFloor,
				arrival,
			) {
				const p = nextSim.player
				const foot = arrival.foot
				const floorY = nextArchitecture
					? nextArchitecture.floor(foot.x, foot.y + 0.3, foot.z)
					: nextOnFloor(foot)
						? 0
						: -Infinity
				const supported =
					Number.isFinite(floorY) && (!arrival.grounded || Math.abs(floorY - foot.y) < 0.35)
				const blocked = (o) =>
					foot.y < o.height &&
					foot.y + T.height > (o.bottom ?? 0) &&
					sweepObstacles(foot, foot, T.radius, [o]) !== null
				if (supported && !nextObstacles.some(blocked) && !nextEncounter.boxes.some(blocked)) {
					p.x = foot.x
					p.y = arrival.grounded ? floorY : Math.max(foot.y, floorY)
					p.z = foot.z
					p.vx = arrival.vx
					p.vy = arrival.vy
					p.vz = arrival.vz
					p.grounded = arrival.grounded
					p.jumping = arrival.jumping
					p.dash = arrival.dash
					p.dashCooldown = arrival.dashCooldown
					p.dashX = arrival.dashX
					p.dashZ = arrival.dashZ
				}
				p.yaw = arrival.yaw
				p.pitch = THREE.MathUtils.clamp(arrival.pitch, -1.35, Math.PI / 2 - 0.001)
			}
			function crossPortal(arrival) {
				const { nextLevel, prepared } = portal
				if (!nextLevel || !prepared) return back()
				const keepTerrain = !!activeLevel.terrain && activeLevel.terrain === prepared.terrain
				portal.gate.dispose()
				portal = null
				activeLevel.dispose({ keepTerrain })
				mountLevel(prepared)
				checkpoint = null
				moments.clear()
				encounter = activeLevel.encounter
				sim = activeLevel.sim
				applyArrival(sim, encounter, architecture, obstacles, onFloor, arrival)
				phase = 'play'
				playMusic()
				active = true
				knock = null
				rimHold = 0
				burst = 0
				replayTime = 0
				beat = 0
				told = 0
				beckoning = false
				turn = 0
				stairOffset = 0
				yaw = sim.player.yaw
				pitch = sim.player.pitch
				app.intents.drain('local')
				terrainTime = 0
				startTimeline()
				return showRecorded(timeline.end, 0)
			}
			function openLevelEditor(onHome = null) {
				if (island || range || closeEditor) return
				measure?.end('abandoned')
				measure = null
				ranked = false
				endFlight()
				pause()
				hud.scrubber.close()
				rig.resetToPov()
				closePortal(encounter)
				run.intents.cancel('local')
				hud.hide(true)
				const levelSlot = level > heltborgLevel ? `level-${level}` : level
				closeEditor = openEditor({
					bounds: navigation.bounds,
					onBack: fromStudio ? toLevels : onHome,
					mountNav: fromStudio ? mountEditorNav : null,
					onSwitch(level, slot) {
						const url = new URL(location.href)
						url.searchParams.set('level', level)
						url.searchParams.delete('playground')
						history.replaceState(history.state, '', url)
						app.modes.start('campaign', { options: { level, editor: true, slot } })
					},
					level,
					slot: options.slot ?? (levelSlot || slot),
					encounter,
					architecture,
					obstacles,
					world: activeLevel.worldFor,
					preview(draft) {
						const world = activeLevel.worldFor(draft)
						return previewEncounter(forSim(draft), world.obstacles, world.onFloor, navigation)
					},
					onPlay(edited, paused = false) {
						resumeDrawing?.()
						closeEditor()
						closeEditor = null
						hud.hide(false)
						run.intents.cancel('local')
						if (activeLevel.sameBuildings(edited)) beginRound(edited)
						else {
							loadLevel(edited)
							beginRound(activeLevel.encounter, activeLevel.sim)
						}
						if (paused) return pause()
						active = true
						canvas.requestPointerLock?.()?.catch?.(() => {})
					},
				})
			}
			run.intents.suspend(() => !!closeEditor || !active)
			// The Playground editor link returns to Home.
			if (openingEditor) openLevelEditor(level ? null : back)
			function clickAction() {
				if (closeEditor || portal || flying) return
				if (phase === 'beat') return cutEncore()
				if (phase === 'replay') return skipReplay()
				if (phase === 'done') return retryRound()
				if (!active || phase !== 'play') return
				beckoning = false
				callAt = null
				if (practice) practice.waiting = false
				const did = sim.click(bob(), clock)
				if (!did) return
				burst = Math.max(burst, did === 'grab' ? T.grabBurst : T.burst)
				if (did === 'throw') {
					heartbeat = 0
					dodged = null
				}
				tellFactsUpTo(sim.t)
				recordLive(0)
			}
			// After a win you watch the beaten one, or the encore of one who isn't.
			const wonBeat = () => sim.encore ?? T.won.beat
			function cutEncore() {
				if (phase === 'beat' && sim.encore) beat = Math.min(beat, T.won.iris + 0.15)
			}
			function skipReplay() {
				if (phase !== 'replay') return
				if (!active) resume()
				replayTime = Infinity
			}
			// After a win, setting off again leaves the replay: a walking key pressed since it began, or a push
			// of the thumb. It opens on the winning throw for a moment first; a key still down then counts.
			let setOff = null
			const opened = () => sim.over === 'won' && replayTime - timeline.start > 1.2
			function walkOn(key = null) {
				if (phase !== 'replay' || !active) return
				if (opened()) skipReplay()
				else setOff = key
			}
			const release = () => {
				beckoning = false
			}
			function beckonPress() {
				beckoning = true
				view.hand.beckon()
				sim.reloadPuffer?.()
				if (encounter.oneBall && sim.player.held === null)
					callAt ??= clock + (sim.tug?.() ? K.beat : T.beckonBeat)
			}
			// Enter needs no pointer lock. A click on the paper works like a click on the canvas.
			function confirmCard(mouse) {
				const retry = phase === 'done' || (active && phase === 'replay' && sim.over === 'lost')
				if (closeEditor || (active && !retry)) return
				if (
					mouse &&
					!touch.using &&
					!flying &&
					!locked() &&
					(retry || phase !== 'replay' || sim.over !== 'lost')
				)
					canvas.requestPointerLock?.()?.catch?.(() => {})
				if (retry) retryRound()
				else resume()
			}
			// After a World loss the scene is there to be turned and the timeline to be read, but a plain
			// click on the scene still means another go. The press must begin here: the one that skipped
			// the replay came before the lens was free.
			let retryPress = null
			function retryFromScene() {
				active = true
				retryRound()
			}
			const onDown = (e) => {
				retryPress = null
				if (closeEditor || touch.answered()) return
				if (inspecting) {
					if (island && sim.over === 'lost' && e.button === 0)
						retryPress = { x: e.clientX, y: e.clientY }
					return
				}
				// The first click after a pause resumes play, even in flight. Never throw with it.
				if (!active && e.button === 0) return confirmCard(true)
				if (flying) return
				// Core already suppresses the canvas menu. Only a fresh press in play can beckon,
				// with or without an orb. A tap finishes one beckon; holding keeps it going.
				if (e.button === 2 && phase === 'play' && active && locked()) {
					return beckonPress()
				}
				if (e.button !== 0) return
				if (phase === 'done') return confirmCard(true)
				if (!locked() && inControl()) {
					// Enter or R can leave play running without the mouse. That click takes the
					// mouse back. A try that has just begun looks where it should, so there the click
					// also throws; after a pause it doesn't.
					// Every fresh press asks again, so one refusal never strands the player.
					// Only a device without pointer lock throws straight away; C still does.
					if (canvas.requestPointerLock) {
						canvas.requestPointerLock()?.catch?.(() => {})
						if (interrupted) return
					}
				}
				clickAction()
			}
			// Every glance is priced here, whether a mouse or a thumb turned the eye.
			function look(across, down) {
				const before = pitch
				yaw -= across
				pitch = THREE.MathUtils.clamp(pitch - down, -1.35, Math.PI / 2 - 0.001)
				turn += Math.hypot(across, pitch - before)
			}
			const onMove = (e) => {
				// As far as the camera lets a press wander before it turns the view.
				if (retryPress && Math.hypot(e.clientX - retryPress.x, e.clientY - retryPress.y) >= 5)
					retryPress = null
				if (!active || !locked() || !inControl()) return
				look(e.movementX * T.look, e.movementY * T.look)
			}
			touch.own(run.signal, {
				live: () => active && inControl() && !flying && !closeEditor,
				look,
				act: clickAction,
				beckon: beckonPress,
				release,
				retry: retryRound,
				push: () => walkOn(),
				lensFree: () => inspecting,
				tap() {
					if (closeEditor) return null
					if (inspecting || phase === 'done') return sim.over === 'lost' ? retryFromScene : null
					return active && phase === 'replay' ? skipReplay : null
				},
				pause,
			})
			function turnBy(angle) {
				yaw += angle
				turn += Math.abs(angle)
			}
			function onEscape() {
				if (active) pause()
				else if (!rig.cancelDrag()) hud.escape(paused)
			}
			const nativeUnlock = captureEscape(run.signal, () => !!closeEditor, onEscape)
			const onKey = (e) => {
				if (closeEditor || e.ctrlKey || e.metaKey || e.altKey) return
				// Leave native controls their defaults without passing movement keys to the game.
				if (
					e.target?.closest?.(
						'input, textarea, select, [contenteditable], button, summary, a[href], [role="button"]',
					)
				) {
					if (/^(Space|ShiftLeft|ShiftRight|Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code))
						e.stopPropagation()
					return
				}
				// Only horizontal arrows belong to the camera. Up and Down still reach core movement.
				const horizontal = e.code === 'ArrowLeft' || e.code === 'ArrowRight'
				if (horizontal) e.stopPropagation()
				if (e.isComposing || e.defaultPrevented) return
				if (flying && phase === 'play' && e.code === 'Space') return rig.rise(e)
				if (active && inControl() && e.code.startsWith('Arrow')) e.preventDefault()
				if (e.code === 'Space' && !inControl()) {
					e.stopPropagation() // Retrying with Space mustn't also queue a jump.
					e.preventDefault()
				}
				if (e.repeat) return
				if (horizontal && active && inControl()) {
					arrows.add(e.code)
					turnAge = 0
					if (arrows.size === 1) turnBy(e.code === 'ArrowLeft' ? T.arrow.tap : -T.arrow.tap)
				} else if (e.code === 'KeyE' && workshop) return openLevelEditor()
				if (e.code === 'KeyF' && canCutIn()) cutIn()
				else if (e.key === 'Enter') confirmCard(false)
				else if (e.code === 'KeyC' && (phase === 'replay' || (phase === 'play' && active)))
					clickAction()
				else if (e.code === 'KeyR') {
					if (island || (checkpoint && sim.over === 'lost')) {
						regainMouse()
						active = true
					} else if (phase === 'replay') active = true
					retryRound()
				} else if (e.code === 'Space' && phase === 'replay') skipReplay()
				else if (/^(Key[WASD]|Arrow(Up|Down))$/.test(e.code)) walkOn(e.code)
				else if (e.code === 'Space' && phase === 'done') {
					regainMouse()
					retryRound()
				}
			}
			document.addEventListener('keydown', onKey, { signal: run.signal })
			window.addEventListener(
				'keyup',
				(e) => {
					arrows.delete(e.code)
					if (e.code === setOff) setOff = null
				},
				{ capture: true, signal: run.signal },
			)
			document.addEventListener(
				'pointerlockchange',
				(e) => {
					if (locked()) {
						if (closeEditor || !active || flying) releaseMouse()
						else {
							mouseCaptured = true
							usedMouse = true
						}
					} else if (mouseCaptured) {
						nativeUnlock(e)
						pause()
					}
				},
				{ signal: run.signal },
			)
			window.addEventListener(
				'mouseup',
				(e) => {
					if (e.button === 2) release()
					if (e.button !== 0 || !retryPress) return
					retryPress = null
					if (!inspecting || closeEditor || e.target !== canvas) return
					if (!touch.using) canvas.requestPointerLock?.()?.catch?.(() => {})
					retryFromScene()
				},
				{ signal: run.signal },
			)
			window.addEventListener('blur', () => pause(), { signal: run.signal })
			canvas.addEventListener('pointercancel', release, { signal: run.signal })
			canvas.addEventListener('mousedown', onDown)
			window.addEventListener('mousemove', onMove)
			run.signal.addEventListener('abort', () => {
				canvas.removeEventListener('mousedown', onDown)
				window.removeEventListener('mousemove', onMove)
				closeEditor?.()
				closePortal()
				if (locked() && !island) document.exitPointerLock()
				activeLevel.dispose()
			})

			// Take the last displayed look, not any mouse motion queued for the hit frame.
			// The turn is fixed once: it cannot change sides around the 180° seam.
			function knockout(fact) {
				const start = camera.eye.clone()
				const look = camera.target.clone().sub(start)
				const yaw = Math.atan2(-look.x, -look.z)
				const pitch = Math.atan2(look.y, Math.hypot(look.x, look.z))
				const { x, z } = sim.player
				const side = Math.sign((fact.x - x) * Math.cos(yaw) - (fact.z - z) * Math.sin(yaw)) || 1
				const floor = new THREE.Vector3(x, fact.ground + 0.25, z)
				floor.lerp(start, 1 - sim.cameraReach(start, floor))
				const shooter = fact.shooter ?? sim.shooter(fact.jar, floor)
				const lookAt = (point) => {
					let turn = 0,
						tilt = 0
					if (point) {
						const dx = point.x - floor.x,
							dz = point.z - floor.z
						const delta = Math.atan2(-dx, -dz) - yaw
						turn = Math.atan2(Math.sin(delta), Math.cos(delta))
						if (Math.abs(turn) < 0.055) turn = 0
						tilt = Math.atan2(point.y - floor.y, Math.hypot(dx, dz))
					}
					return { turn, tilt, duration: 0.26 + (0.34 * Math.abs(turn)) / Math.PI }
				}
				// Sat upon: flat on your back, looking up at a belly.
				let gaze = fact.sat ? { turn: 0, tilt: T.sat.tilt, duration: T.sat.drop } : lookAt(shooter)
				if (!shooter && !fact.sat) {
					// Nobody to blame in sight: watch the ball land, if the eye is down and turned in time.
					const landing = sim.firstBounce(fact, floor)
					const follow = landing && lookAt(landing)
					if (follow && Math.max(T.drop, follow.duration) <= landing.after) gaze = follow
				}
				return {
					start,
					floor,
					yaw,
					pitch,
					...gaze,
					side: fact.sat ? 0 : side,
					...(fact.sat && { sat: true }),
					// Teeth or a bill, not a ball: the stamp of a ball on the lens would say the wrong thing.
					...(fact.ball === undefined && { bitten: true }),
					ball: fact.ball,
					age: 0,
					bounce: null,
				}
			}

			// Only the live knockout cuts away from the court's regular sounds and marks.
			function tellFactsUpTo(t, { silent = false } = {}) {
				while (told < sim.facts.length && sim.facts[told].t <= t) {
					const fact = sim.facts[told++]
					if (fact.kind === 'knock' && phase === 'play') {
						knock = knockout(fact)
						timeline.recordKnock(fact, knock)
						view.tellHand(fact)
						sounds.impact()
						continue
					}
					if (knock) {
						if (fact.kind === 'bounce' && fact.ball === knock.ball && knock.bounce === null) {
							knock.bounce = knock.age
							sounds.hop()
						}
						continue
					}
					if (phase === 'play' && fact.kind === 'catch' && fact.closing) burst = T.burst
					// The bill went by your ear: what comes next is ahead of you, and worth the time.
					if (phase === 'play' && fact.kind === 'shave') {
						const { x, z } = sim.player
						const right = (fact.x - x) * Math.cos(yaw) - (fact.z - z) * Math.sin(yaw)
						heartbeat = T.heartbeat.time
						sounds.closeCall({ side: Math.sign(right), closeness: fact.closeness }, scale)
					}
					if (phase === 'play' && fact.kind === 'catch' && dodged !== null) {
						if (fact.ball !== dodged.ball && fact.t <= dodged.until) {
							heartbeat = T.heartbeat.time
							nearMiss?.caught()
						}
						dodged = null
					}
					if (phase === 'play') {
						view.tellHand(fact)
						if ((fact.kind === 'shatter' || fact.kind === 'pop') && fact.precision)
							rimHold = T.rimHold
					}
					if (silent || (phase !== 'play' && ['crack', 'shatter', 'won'].includes(fact.kind)))
						continue
					// A replay puts the listener at the player, not the chase camera.
					const recorded = phase === 'replay' ? timeline.at(fact.t) : null
					const listener = recorded
						? { x: recorded.p[0], y: recorded.p[1], z: recorded.p[2], yaw: recorded.p[3] }
						: sim.player
					let source = fact.x === undefined ? undefined : { x: fact.x, z: fact.z }
					if (
						(fact.kind === 'windup' || fact.kind === 'spit') &&
						fact.jar !== undefined &&
						sim.jars[fact.jar]
					) {
						const jar = sim.jars[fact.jar]
						const then = recorded?.jars[fact.jar]
						source = { x: then?.[3] ?? jar.x, z: then?.[13] ?? jar.z }
					}
					if (source && fact.jar !== undefined) source.creature = sim.jars[fact.jar]?.id
					if (source && fact.creature) source.creature = fact.creature
					// A loss with nobody's blow behind it is a fall over the edge.
					const fell = fact.kind === 'lost' && !sim.facts.some((f) => f.kind === 'knock')
					sounds.play(fell ? { ...fact, fell } : fact, listener, source)
				}
			}

			function stepWorld(seconds, input, realDt) {
				// Use the actual clock ratio, including the frame cap and the knockout beat.
				// Pinned substeps share this rate; a click alone spends no time.
				playedScale = realDt > 0 ? seconds / realDt : 0
				const body = portal?.walk ?? sim
				let left = seconds
				let first = true
				while (left > 1e-6) {
					const dt = Math.min(left, 1 / 120)
					const before = sim.facts.length
					const foot = body.player.y
					const step = first ? input : { ...input, jump: false, dash: false }
					if (portal) body.walk(dt, step)
					else body.step(dt, step)
					// The foot lands on each tread; ease the eye and the reticle together.
					if (architecture && !architecture.approach && body.player.grounded)
						stairOffset = THREE.MathUtils.clamp(stairOffset + foot - body.player.y, -0.3, 0.3)
					if (stairOffset) stairOffset = THREE.MathUtils.damp(stairOffset, 0, 20, dt)
					// A collision on this step wins over a closing glove.
					left -= dt
					first = false
					if (portal) continue
					const grab = phase === 'play' ? { now: clock - left / flow, bob: bob() } : null
					if (grab) sim.finishGrab(grab.now, grab.bob)
					if (phase === 'play' && sim.over) {
						playedScale = (seconds - left) / realDt
						break
					}
					// Pin a mid-frame spit, arrival or change of ownership to its substep.
					if (left > 1e-6 && sim.facts.length !== before) {
						tellFactsUpTo(sim.t)
						recordLive(0)
					}
				}
			}

			function play(dt) {
				const intent = app.intents.drain('local')
				if (!active) return
				const body = portal?.walk ?? sim
				if (portal && waitForRelease) {
					waitForRelease = Math.hypot(intent.move.x, intent.move.z) > 0.01
					if (waitForRelease) return
				}
				if (arrows.size === 1 && !flying) {
					const direction = arrows.has('ArrowLeft') ? 1 : -1
					const speed =
						T.arrow.speed * THREE.MathUtils.smoothstep(turnAge + dt / 2, 0, T.arrow.ramp)
					turnBy(direction * speed * dt)
					turnAge += dt
				}
				const pressed = (action) => intent.pressed.some((p) => p.action === action)
				if (practice?.waiting) {
					// Look about for as long as you like: time starts with your first step, leap or click.
					// A key still held from before the cut is not a step.
					const { x, z } = touch.move ?? intent.move
					const stepping = Math.hypot(x, z) > 0.01
					waitForRelease &&= stepping
					if ((stepping && !waitForRelease) || pressed('jump') || pressed('dash'))
						practice.waiting = false
					sim.player.yaw = yaw
					sim.player.pitch = pitch
					turn = 0
					if (practice.waiting) return
				}
				if (sim.king && !flying && !portal)
					({ yaw, pitch } = reins(sim.king, { yaw, pitch }, touch.move ?? intent.move, dt))
				const input = {
					move: flying ? { x: 0, z: 0 } : (touch.move ?? intent.move),
					jump: !flying && pressed('jump'),
					dash: !flying && pressed('dash'),
					yaw,
					pitch,
				}
				body.player.yaw = yaw
				body.player.pitch = pitch
				const moving = body.moving(input) || input.jump || input.dash
				stillFor = moving || sim.player.held !== null ? 0 : stillFor + dt
				idleFor = moving ? 0 : idleFor + dt
				keptFor = moving || sim.player.held === null ? 0 : keptFor + dt
				restedFor = turn > 0 ? 0 : restedFor + dt
				// Nudged to and fro, the mouse gets nowhere; a turn of some six degrees is meant.
				strayed.yaw += yaw - strayed.fromYaw
				strayed.pitch += pitch - strayed.fromPitch
				settledFor += dt
				if (Math.hypot(strayed.yaw, strayed.pitch) > 0.1)
					settledFor = strayed.yaw = strayed.pitch = 0
				// In a first meeting, somebody you have lost sight of and who has no room to come
				// round draws your eye to himself: the head turns, gently, and the feet stay put.
				const drawn = sim.lookTo?.(idleFor, restedFor, settledFor)
				if (drawn) {
					const want = Math.atan2(body.player.x - drawn.x, body.player.z - drawn.z)
					const off = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw))
					yaw += Math.sign(off) * Math.min(Math.abs(off), (drawn.speed ?? 1.5) * dt)
					if (drawn.tilt) {
						const far = Math.hypot(drawn.x - body.player.x, drawn.z - body.player.z)
						const rise = Math.atan2(drawn.y - body.player.y - T.eye, far) - pitch
						pitch += Math.sign(rise) * Math.min(Math.abs(rise), 1.5 * dt)
					}
				}
				strayed.fromYaw = yaw
				strayed.fromPitch = pitch
				burst = Math.max(0, burst - dt)
				// Average the camera's angular travel over real time before pricing a turn.
				// The smoothstep leaves tiny aim corrections close to idle.
				turnSpeed = Math.min(
					T.sweepSpeed,
					THREE.MathUtils.damp(turnSpeed, dt > 0 ? turn / dt : 0, 32, dt),
				)
				// Uncapped by sweepSpeed, but never faster than whole time can charge for.
				// A turn made while a clean hit held the clock is spread over that hold.
				const turned = dt > 0 ? turn / (dt + heldFor) : 0
				heldFor = 0
				// In a level's fight a whirl costs as much time per degree as a full sweep does.
				whirl =
					(level || island) && !range
						? Math.min(T.sweepSpeed / T.sweep, THREE.MathUtils.damp(whirl, turned, 32, dt))
						: 0
				turn = 0
				const look =
					T.idle + (T.sweep - T.idle) * THREE.MathUtils.smoothstep(turnSpeed, 0, T.sweepSpeed)
				let target =
					moving || burst > 0 || (sim.king && swept(sim.king)) || sim.hurried?.()
						? 1
						: Math.max(look, sim.pace?.(stillFor, idleFor) ?? 0)
				// Only the press that launched this jump can slow its crest.
				const p = body.player
				const jumpHeld = app.input.keyHeld('Space') || !!touch.held('jump')
				holdingJump = jumpHeld && (input.jump ? p.grounded : holdingJump || !!p.cued)
				const dash = p.dash > 0 || (input.dash && p.dashCooldown <= 0)
				const hanging = holdingJump && p.jumping && !dash && burst === 0
				if (hanging) {
					const { scale: slow, crest, edge, fallCrest, fallEdge } = T.hang
					const down = p.vy < 0
					const k = THREE.MathUtils.smoothstep(
						Math.abs(p.vy),
						down ? fallCrest : crest,
						down ? fallEdge : edge,
					)
					target = Math.min(target, slow + (1 - slow) * k)
				}
				// It only ever slows the clock: standing still is slower yet, and stays so.
				const spared = heartbeat > 0
				if (spared) {
					const { scale: slow, ease } = T.heartbeat
					const back = 1 - THREE.MathUtils.smoothstep(heartbeat, 0, ease)
					target = Math.min(target, slow + (1 - slow) * back)
				}
				heartbeat = Math.max(0, heartbeat - dt)
				const rate = hanging || spared || target > scale ? T.rise : T.fall
				scale += (target - scale) * Math.min(1, rate * dt)
				// Added outside `scale`, the surcharge leaves with the turn instead of settling after it.
				const surcharge = hanging || spared ? 0 : T.sweep * Math.max(0, whirl / T.sweepSpeed - 1)
				flow = Math.min(1, scale + surcharge)
				const before = { x: p.x, z: p.z }
				stepWorld(Math.min(dt, 1 / 30) * flow, input, dt)
				if (p.grounded) walked += Math.hypot(p.x - before.x, p.z - before.z)
				if (portal) {
					if (p.y <= 0 && !onFloor(p)) resetWalk()
					return
				}
				tellFactsUpTo(sim.t)
				return sim.over
			}

			// A loss high in Heltborg opens on its last exchange, and so does any at the bells
			// until you first win there. The scrubber still holds the climb.
			function openReplay() {
				const { start } = timeline
				replayTime = start
				framing = null
				if (practice) {
					replayTime = Math.max(start, practice.from)
					return
				}
				if (
					sim.over !== 'lost' ||
					(!sim.borrowed?.first &&
						(level !== heltborgLevel || sim.endedAt - start <= lastExchange.wholeFight))
				)
					return
				// A fall or a Heron's bill has no throw to go back to.
				const spit = knock && sim.facts.findLast((f) => f.kind === 'spit' && f.ball === knock.ball)
				const from = spit ? spit.t - lastExchange.beforeThrow : sim.endedAt - lastExchange.noThrow
				replayTime = Math.max(start, from)
				if (spit) framing = frameThrow(spit)
			}

			// Follow the fatal ball from the jar's mouth to the traveller, and find a lens for both.
			function frameThrow(spit) {
				const sample = (t) => {
					const slice = timeline.at(t)
					const shot = t > spit.t && slice.balls.find(([id]) => id === spit.ball)
					return { slice, ball: shot ? { x: shot[1], y: shot[2], z: shot[3] } : spit }
				}
				const times = [replayTime, (replayTime + spit.t) / 2]
				for (let i = 0; i <= 8; i++) times.push(spit.t + ((sim.endedAt - spit.t) * i) / 8)
				return rig.frameShot(times.map(sample), sim, {
					from: replayTime,
					ease: lastExchange.turn,
					before: timeline.at(replayTime - lastExchange.turn).chaseYaw,
				})
			}

			// Seen from outside, you know it for a replay. With a wall at your back the lens has no room
			// behind you, so it stands off to one side instead.
			function frameWin() {
				const slices = []
				for (let i = 0; i <= 12; i++)
					slices.push(timeline.at(replayTime + ((sim.endedAt - replayTime) * i) / 12))
				return rig.frameSide(slices, sim)
			}

			// After a win the picture shuts to black on the beaten one and opens on the replay.
			function irisShut() {
				if (!active || practice || sim.over !== 'won') return 0
				const { iris } = T.won
				if (phase === 'beat') return THREE.MathUtils.smoothstep(iris + 0.15 - beat, 0, iris)
				if (phase !== 'replay') return 0
				return 1 - THREE.MathUtils.smoothstep(replayTime - timeline.start, 0.05, iris)
			}

			function startReplay() {
				phase = 'replay'
				setOff = null
				// The loss card is actionable from the first replay frame.
				if (sim.over === 'lost') releaseMouse()
				// Play the extra bounce through the usual replay tail instead of extending it.
				replayEnd =
					(knock || sim.over === 'won' ? sim.endedAt + T.beat * 0.35 : sim.t) + T.replayTail
				openReplay()
				knock = null
				tumble = null
				if (sim.over === 'won' && !sim.king) framing = frameWin()
				if (sim.over === 'won') app.audio.setMusicScene(placeSong())
				if (sim.over === 'won')
					timeline.recallCloseShaves(sim.endedAt, (from, to) => sim.cameraReach(from, to) === 1)
				told = 0
				while (told < sim.facts.length && sim.facts[told].t < replayTime) told++
				rig.startChase(framing)
				// A practice win has no film and opens no portal, only the way back to a real attempt.
				if (practice && sim.over === 'won') replayTime = Infinity
			}

			function recordLive(realDt) {
				told -= timeline.captureSample(sim, {
					bob: bob(),
					scale: rimHold > 0 ? 0 : playedScale,
					showArc: scale < 0.4,
					hand: view.hand,
				})
				const slice = timeline.at(sim.t, { liveKnock: knock })
				slice.tumble = tumble
				if (encounter.unbeaten && phase === 'play') slice.keptFor = keptFor
				camera = rig.evaluate(slice, { sim, realDt, inspecting: flying })
				// The glove tries to snatch the opening pass even from a step too far back.
				// Only the rings promise a catch. The next pass is yours to read.
				const first = encounter.keepaway && sim.balls[0]
				let helped = null
				if (first?.id === 1 && first.receiver != null && !first.bounced) helped = first
				else if (encounter.firstFight?.reaches && slice.catchable != null)
					helped = sim.balls.find((b) => b.id === slice.catchable && b.soft)
				view.stepLiveHand(slice, camera, realDt, beckoning, phase === 'play' ? helped : null)
				timeline.recordHand(view.hand, knock ? 0 : slice.bob)
				return slice
			}

			function drawFrame(slice, live = false) {
				// A lens off the player's shoulders sees the traveller where they stand.
				if (live && flying) view.poseCast(slice, 0)
				const sights =
					camera.lockedPov && !slice.knock && (sim.endedAt == null || slice.t < sim.endedAt)
				view.draw(slice, {
					cameraState: camera,
					live,
					catchable: sights ? slice.catchable : null,
					arc: sights ? slice.arc : [],
				})
				app.camera.update(0)
				if (camera.roll) app.camera.view.rotateZ(camera.roll)
				return slice
			}

			function showRecorded(time, dt) {
				const slice = timeline.at(time, { liveKnock: knock, tail: T.replayTail })
				const fallen =
					sim.over === 'lost' ? THREE.MathUtils.clamp((slice.t - sim.endedAt) / 0.35, 0, 1) : 0
				view.poseCast(slice, fallen)
				camera = rig.evaluate(slice, { sim, realDt: dt, inspecting })
				return drawFrame(slice)
			}

			// Score once, before the replay. The king is beaten when his crown goes,
			// however long you ride him afterwards. Compare only the tenths on screen.
			function scoreWin() {
				if (practice) {
					resultTitle = completion = 'Practice'
					return
				}
				const beaten = Number.isFinite(sim.king?.hitAt) ? sim.king.hitAt : sim.endedAt
				const seconds = (beaten ?? sim.t).toFixed(1)
				if (tuned?.()) {
					ranked = false
					measure?.end('abandoned')
					measure = null
				}
				measure?.end('won', Number(seconds))
				const tenths = Number(seconds) * 10
				const time = `${seconds}\u2009s`
				let best, record
				if (ranked && !sim.forced && Number.isSafeInteger(tenths) && tenths > 0) {
					best = recordClear(level, tenths, encounter, island)
					if (island && (!best || tenths < best)) record = { combatBests: island.combatBests }
				}
				const victory = island?.roadTitle ?? (level ? levelName(level) : encounter.title)
				const result = !best
					? time
					: tenths < best
						? `New best · ${time}`
						: `${time} · Best ${(best / 10).toFixed(1)}\u2009s`
				resultTitle = best ? result : `Cleared · ${time}`
				completion = `${victory} · ${result}`
				return record
			}

			function advance(dt) {
				if (!practice?.waiting) clock += dt // a closing glove waits too
				if (callAt !== null && clock >= callAt) {
					callAt = null
					if (sim.callHome()) {
						burst = T.burst
						tellFactsUpTo(sim.t)
						recordLive(0)
					}
				}
				if (inControl()) {
					const result = play(dt)
					if (result === 'retreated')
						return island.leave({ retreat: sim.player, walked, stairOffset, arrows, turnAge })
					if (result) {
						if (result === 'won' || result === 'lost') {
							if (result === 'lost') {
								if (island && measure && !knock) count('world.fall')
								measure?.end('lost')
							}
							const record = result === 'won' ? scoreWin() : null
							island?.tally(result, record)
						}
						if (flying) endFlight()
						phase = 'beat'
						beckoning = false
						beat = result === 'won' ? wonBeat() : T.beat
						// The winning blow and the one who falls to it have the silence to themselves. A loss
						// leaves the song alone, so that another go is only another go.
						if (result === 'won') app.audio.setMusicScene('paused')
						wonAt = null
						cheer = result === 'won' && !knock ? 'due' : null
						if (result === 'lost' && !knock) {
							const { x, y, z, vx, vy, vz } = sim.player
							tumble = { age: 0, x, y, z, vx, vy, vz }
						}
					}
				} else if (phase === 'beat') {
					let seconds = dt * 0.35
					if (sim.over === 'won') {
						// Slow at first, as ever, then at full speed, so whoever you beat has time to go down.
						const age = wonBeat() - beat
						if (age >= T.beat) wonAt ??= { ...sim.player }
						// The winning throw swings out first. A hand still busy after that lets it be.
						if (cheer === 'due' && age >= T.won.cheer[0])
							cheer =
								age > T.won.cheer[1] ? null : (view.hand.cheer(sim.player.held !== null) ?? 'due')
						else if (typeof cheer === 'number' && (cheer -= dt) <= 0) {
							cheer = null
							sounds.cheer()
						}
						seconds =
							dt * THREE.MathUtils.lerp(0.35, 1, THREE.MathUtils.smoothstep(age, T.beat, 1.6))
					}
					if (knock) {
						const before = knock.age
						knock.age += dt
						seconds = Math.max(0, knock.age - Math.max(T.impact, before))
						const floor = T.impact + T.drop
						if (before < floor && knock.age >= floor) sounds.collapse()
						const bounce = knock.bounce ?? T.impact + T.rebound + 0.15
						// An early bounce on a stair must not cut off the reveal.
						beat = knock.sat
							? T.sat.beat - knock.age
							: Math.max(bounce + T.aftermath, T.impact + Math.max(T.drop, knock.duration) + 0.3) -
								knock.age
					} else beat -= dt
					if (tumble) tumble.age += dt
					stepWorld(seconds, { move: { x: 0, z: 0 }, yaw, pitch }, dt)
					tellFactsUpTo(sim.t)
					if (beat <= 0) {
						recordLive(dt)
						startReplay()
					}
				}
				if (phase === 'replay') {
					if (setOff && opened()) skipReplay()
					const skipping = replayTime === Infinity
					replayTime = Math.min(replayTime + dt, replayEnd)
					tellFactsUpTo(replayTime, { silent: skipping })
					if (replayTime >= replayEnd) {
						if (island && sim.over === 'won') return island.leave({ won: wonAt ?? sim.player })
						if (level && level <= heltborgLevel && !range && !practice && sim.over === 'won')
							openPortal()
						else {
							phase = 'done'
							pause()
						}
					}
					if (!portal) return showRecorded(replayTime, dt)
				}
				if (portal) {
					const slice = portal.walk.frame()
					slice.bob = bob()
					const { vx, vy, vz, grounded, jumping } = portal.walk.player
					slice.velocity = { vx, vy, vz }
					slice.grounded = grounded
					slice.jumping = jumping
					slice.landAge = Infinity
					camera = rig.evaluate(slice, { sim, realDt: dt })
					view.stepLiveHand(slice, camera, dt, beckoning)
					return drawFrame(slice, true)
				}
				const slice = recordLive(dt)
				const landing =
					phase === 'play' && !range && architecture?.checkpoint?.(sim, checkpoint?.landing)
				if (landing) {
					checkpoint = { landing, ...saveCheckpoint() }
				}
				if (cutInLink && level === T.cutIn.level && phase === 'play' && moments.due(sim.t))
					moments.add(saveCheckpoint())
				drawFrame(slice, true)
				// Judge what is off screen by the frame just posed, not the one before it.
				if (phase === 'play' && !range) {
					sounds.warn(sim, app.camera.view)
					const call =
						flying || sim.over ? null : closeCall.step(sim, slice.catchable, idleFor === 0)
					if (call) {
						const slows = nearMiss && call.dodged !== null
						if (slows) nearMiss.dodge(call.side)
						else hud.closeCall(call)
						sounds.closeCall(call, scale)
						if (slows) {
							heartbeat = T.heartbeat.time
							dodged =
								sim.player.held === null
									? { ball: call.dodged, until: sim.t + T.heartbeat.within }
									: null
						}
					}
				}
				return slice
			}

			run.system('present', ({ dt }) => {
				if (closeEditor) return
				let frame
				if (inspecting) {
					frame = showRecorded(hud.scrubber.update(dt, rig.detached), dt)
				} else if (active) {
					// Hitstop holds only the live clock, never the inspection controls.
					rimHold = Math.max(0, rimHold - dt)
					if (rimHold > 0) {
						heldFor += dt
						return
					}
					frame = advance(dt)
					if (!frame) return
				} else if (portal) frame = portal.walk.frame()
				else frame = showRecorded(timeline.end, 0)

				if (portal) {
					if (active) {
						activeLevel.updateTerrain(dt)
						if (portal.prepared && portal.prepared.terrain !== activeLevel.terrain)
							portal.prepared.updateTerrain(dt)
						const arrival = portal.gate.update(dt, app.camera.view, portal.walk.player, bob())
						if (arrival) {
							frame = crossPortal(arrival)
							if (!frame) return
						}
					}
				} else {
					const elapsed = frame.t - terrainTime
					activeLevel.updateTerrain(elapsed)
					// The surrounding water and garden needn't rewind with the replay.
					island?.present?.(camera, Math.max(0, elapsed), active, dt)
					terrainTime = frame.t
				}
				shownTime = frame.t
				let title, action
				if (!active && phase !== 'done') {
					title = island?.roadTitle ?? (level ? levelName(level) : encounter.title)
					action = paused ? 'Resume' : 'Play'
				} else if (
					(phase === 'done' && frame.t >= replayEnd) ||
					(phase === 'replay' && sim.over === 'lost')
				) {
					title =
						sim.over === 'won'
							? resultTitle
							: practice
								? 'Practice'
								: `${(sim.endedAt ?? sim.t).toFixed(1)}\u2009s`
					// Another go at a failed attempt is a Retry; a cleared level is played again.
					action = sim.over === 'won' && !practice ? 'Play again' : 'Retry'
				} else if (
					(level || island) &&
					!range &&
					sim.over === 'won' &&
					(phase === 'beat' || phase === 'replay')
				)
					title = completion
				const aim =
					phase === 'play' && !inspecting && sim.leverInReach(bob()) !== undefined
						? 'catch'
						: frame.held !== null
							? 'held'
							: frame.catchable != null
								? 'catch'
								: 'idle'
				touch.frame(aim)
				hud.update({
					cameraDragging: rig.dragging,
					title,
					action,
					cutIn: canCutIn() ? 'offer' : practice && phase !== 'done' ? 'practice' : '',
					knocked: camera.lockedPov && !!(frame.knock || frame.tumble),
					impact:
						camera.lockedPov &&
						!frame.knock?.sat &&
						!frame.knock?.bitten &&
						frame.knock?.age < T.impact,
					aim,
					film: active && phase === 'replay' && sim.over === 'won',
					shut: irisShut(),
					replay: phase === 'done' || (phase === 'replay' && active),
					canPause: active && !locked(),
					waiting: !active,
					hideCross: !camera.lockedPov,
					wayOut:
						phase === 'play' && !inspecting && !flying && island?.heltborg
							? island.heltborg.wayOut(sim.player)
							: 0,
				})
			})
			// Where the held ball is on screen, for the ring of ink about it.
			const heldAt = new THREE.Vector3()
			function heldOnScreen() {
				const { ball, rig: glove } = view.hand
				if (!glove.visible || !ball.visible) return null
				const lens = app.camera.view
				ball.getWorldPosition(heldAt)
				const far = -heldAt.applyMatrix4(lens.matrixWorldInverse).z
				if (far <= 0) return null
				if (!ball.geometry.boundingSphere) ball.geometry.computeBoundingSphere()
				const size = ball.geometry.boundingSphere.radius * ball.getWorldScale(new THREE.Vector3()).x
				const r = ((size * lens.projectionMatrix.elements[5]) / far) * (innerHeight / 2)
				heldAt.applyMatrix4(lens.projectionMatrix)
				return { x: ((heldAt.x + 1) * innerWidth) / 2, y: ((1 - heldAt.y) * innerHeight) / 2, r }
			}
			if (nearMiss)
				run.system('present', ({ dt }) =>
					nearMiss.frame({
						dt,
						playing: active && !inspecting && phase === 'play',
						left: heartbeat,
						ball: heldOnScreen(),
					}),
				)
			// The dev server shows the clock at `trial=clock`.
			if (import.meta.env?.DEV && !island && params.get('trial') === 'clock')
				import('./clock-gauge.js').then(({ createClockGauge }) => {
					if (run.signal.aborted) return
					const gauge = createClockGauge(run.signal, T.heartbeat.time)
					run.system('present', ({ dt }) =>
						gauge({ dt, sim, playing: active && phase === 'play', still: idleFor > 0, heartbeat }),
					)
				})
			// And what each leap left you time for at `trial=leap`.
			let leaps
			if (!island && params.get('trial') === 'leap')
				import('./leap-reading.js').then(({ createLeapReading }) => {
					if (run.signal.aborted) return
					const reading = createLeapReading(run.signal)
					leaps = reading.leaps
					run.system('present', ({ dt }) =>
						reading.frame({
							dt,
							sim,
							playing: active && !inspecting && phase === 'play',
							catchable: sim.catchable(bob()),
						}),
					)
				})
			run.camera.frame(() => camera)

			run.debug.expose({
				// Keep dt.screen() and game.jars stable for existing recordings and tools.
				screen: 'jars',
				jars: {
					world: !!island,
					get editing() {
						return !!closeEditor
					},
					get level() {
						return level
					},
					get sim() {
						return portal?.walk ?? sim
					},
					get phase() {
						return phase
					},
					// Automation has no pointer lock: stand in for it, turn the eye, press the button.
					play() {
						confirmCard(false)
					},
					aimAt(x, y, z) {
						const p = (portal?.walk ?? sim).player
						const dx = x - p.x,
							dy = y - (p.y + T.eye),
							dz = z - p.z
						yaw = Math.atan2(-dx, -dz)
						pitch = Math.atan2(dy, Math.hypot(dx, dz))
					},
					click: clickAction,
					beckon: beckonPress,
					restart: () => beginRound(),
					// `dt.game.jars.win()` under &debug: ends this fight as won, so what follows a win
					// (tally, save, replay, return) can be checked without beating it.
					...(new URLSearchParams(location.search).has('debug') && {
						win: () => phase === 'play' && sim.forceWin(),
					}),
					// The newest leap first, at `trial=leap`.
					get leaps() {
						return leaps
					},
					skip: skipReplay,
					pause,
					fly: toggleFly,
					get flying() {
						return flying
					},
				},
			})
			// `&pause=2` plays two seconds untouched, then pauses into the time machine: a state to screenshot.
			if (!island && params.has('pause')) {
				confirmCard(false)
				const wait = setTimeout(() => pause(true), (Number(params.get('pause')) || 2) * 1000)
				run.signal.addEventListener('abort', () => clearTimeout(wait), { once: true })
			}

			return {
				snapshot: () => ({ screen: phase }),
				apply: () => false,
				validFact: () => false,
			}
		},
	}
	app.modes.define('campaign', campaign)
}
