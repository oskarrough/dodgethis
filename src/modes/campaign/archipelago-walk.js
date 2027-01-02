import { backOnRaceBridge, backOnWestBridge } from './courts/west-bridge.js'
import { count, setPlace } from '../../core/telemetry.js'
import * as THREE from 'three'
import { createCamera } from './camera.js'
import { buildArchipelago, earns, nearestIsland, placeName } from './courts/archipelago.js'
import { moved } from './courts/land-plan.js'
import { fourRoads, onMark, roadRoom } from './courts/four-roads.js'
import { buildApproachCourt } from './courts/architecture.js'
import { createArchipelagoView } from './courts/archipelago-view.js'
import { upLasagna, walkOnLasagna } from './courts/lasagna-walk.js'
import { overTheRim } from './courts/rim-walk.js'
import { createAqueductCurrent } from './courts/aqueduct-current.js'
import { createFerry, waterBerth } from './courts/aqueduct-ferry.js'
import { ferryDeeds } from './courts/ferry-waters.js'
import { aqueductSounds } from './courts/aqueduct-water.js'
import { bellCall, bellDoorId } from './courts/aqueduct-bell.js'
import { createMirrorEcho } from './courts/mirror-echo.js'
import { glassId } from './courts/mirror-pair.js'
import { createGlassSlide } from './courts/glass-slide.js'
import { createHerons } from './creatures/heron.js'
import { jarFigure } from '../../core/creatures/jar-figure.js'
import { pufferFigure, pufferShade } from './creatures/puffer-figure.js'
import { snapperFigure } from './creatures/snapper-figure.js'
import { snapperPose } from './creatures/snapper.js'
import { levelEncounter } from './level.js'
import { createWorldPortals } from './world-portals.js'
import { safeFooting } from './safe-footing.js'
import { guestOptions, viewPosition, worldOptions, worldViews } from './world-views.js'
import { discoveries, worldJourney, worldMemory } from './progress.js'
import { catalogue, levelName, winCount } from './catalogue.js'
import { fightCount, ringOnlyCount } from './districts.js'
import { lasagnaAsleep } from './creatures/lasagna.js'
import { littleBell } from './creatures/little-bell.js'
import { stoneFollower } from './creatures/stone-follower.js'
import { roscaFigure } from './creatures/rosca.js'
import { momoAt } from './creatures/momo.js'
import { softPot } from './creatures/soft-pot.js'
import { sleeperSolid } from './creatures/door-snapper.js'
import { sundialStone } from './creatures/sundial-botijo.js'
import { homecomings } from './creatures/homecoming.js'
import { ippoStroll } from './creatures/ippo.js'
import { fetchingSnapper } from './creatures/fetching-snapper.js'
import { kingAtHome } from './creatures/king-home.js'
import { carried, createReins } from './creatures/king.js'
import { gabanDoor } from './courts/gaban-door.js'
import { afterYouDoor } from './courts/after-you-door.js'
import { bellGable } from './courts/bell-gable.js'
import { bellView } from './courts/bell-passage.js'
import { chaseDoors } from './courts/chase-doors.js'
import { glazierDoor, pouredGlaze } from './courts/glazier-door.js'
import { nidoDoor } from './courts/nido-door.js'
import { colonnadeDoor } from './courts/colonnade-door.js'
import { kilnDoor } from './courts/kiln-door.js'
import { wheelDoor } from './courts/wheel-door.js'
import { nightFlyer } from './creatures/guacharo.js'
import { jarPipe } from './creatures/jar-pipe.js'
import { railWelcome } from './creatures/rail-welcome.js'
import { gabanFigure } from './creatures/gaban-figure.js'
import { comesAfter } from './creatures/comes-after.js'
import { restingGabans } from './creatures/resting-gaban.js'
import { sopor } from './creatures/sopor.js'
import { mirrorTwins } from './creatures/mirror-twins.js'
import { chairFigure } from './creatures/chair.js'
import { doorkeeper } from './creatures/doorkeeper.js'
import { copycatOn } from './creatures/copycat.js'
import { repertoire } from './creatures/copycat-impressions.js'
import { createBerths } from './creatures/berth.js'
import { still, throwOf, yourBall } from './creatures/your-throw.js'
import { channelGaban } from './creatures/channel-gaban.js'
import { landingSnapper } from './creatures/landing-snapper.js'
import { heronGuide } from './creatures/heron-guide.js'
import { restingHeron } from './creatures/resting-heron.js'
import { heronRally, RALLY } from './creatures/heron-rally.js'
import { restingSnappers } from './creatures/resting-snapper.js'
import { restingPuffers } from './creatures/resting-puffer.js'
import { onwardFrom, showTheWay } from './creatures/way-on.js'
import { pufferSeesaw } from './creatures/puffer-seesaw.js'
import { sunLizard } from './creatures/sun-lizard.js'
import { skimmer } from './creatures/skimmer.js'
import { roadPennants } from './creatures/road-pennants.js'
import { stickOwl } from './creatures/stick-owl.js'
import { burrowSolids } from './courts/stick-burrows.js'
import { chairSpots } from './courts/chair-terrace.js'
import { loftChair } from './courts/orchard-loft.js'
import { backOnPorch, LODGE_GATE, lodgeSpots } from './courts/doorkeeper-lodge.js'
import { statueRoom } from './courts/statue-room.js'
import { sluiceCage } from './courts/upper-courts.js'
import { createGnomonDial } from './courts/gnomon-hint.js'
import { createMoonflowers } from './courts/moonflowers.js'
import { createNight, moonlight } from './courts/night.js'
import { createSlowSun } from './courts/slow-sun.js'
import { places } from './courts/regions.js'
import { clayPalette } from './courts/light.js'
import { washingLine } from './courts/washing-line.js'
import { altamesaMural } from './courts/altamesa-mural.js'
import { worldGraffiti } from './graffiti.js'
import { copyText } from '../../core/player-feedback.js'
import { captureEscape } from './escape.js'
import { createHud } from './hud.js'
import { createDevices, deviceGroups, triggers } from './devices.js'
import { createTouchControls } from './touch-controls.js'
import { createSimulation, fitsArchitecture, footprint, pufferPose, walkers } from './sim.js'
import { cloudSwoop } from './cloud-swoop.js'
import { createRegionMusic } from './region-music.js'
import { marksStone } from './replay/timeline.js'
import { createSounds } from './sounds.js'
import { createLevelView } from './view.js'
import { fitsChallenge, keptDraft, openEditor } from './editor/index.js'
import T from './tune.js'

// The plans a deck starts from until this tab keeps a draft of its own. On Level 3 a screen stands
// between the two Puffers, so whichever door you come in by, the far fish can't see you. Stand just
// behind the bell and the near one's shot rings it: the screen sinks, and the far fish is yours to
// hit, as you are its. Points are on the deck's editor plan.
const worldPlans = new Map([
	[
		'island-level-3',
		[
			{ device: 'target', x: -1.5, z: -0.75, to: ['door1'] },
			{
				device: 'door',
				id: 'door1',
				x: 0.25,
				z: -1.5,
				halfX: 0.25,
				halfZ: 1.5,
				height: 2.5,
			},
		],
	],
])

// A Playground plan borrows a deck, not the player's draft or bookmark. All points are on its editor plan.
const deckPlans = new Map([
	[
		'4',
		{
			key: 'island-level-6',
			spawn: { x: -4.25, z: 7.4, yaw: 0, pitch: 0.02 },
			devices: [
				{ device: 'plate', x: -4.25, z: 5.5, to: ['portal1'] },
				{ device: 'portal', id: 'portal1', x: -4.25, z: 2.5, turn: 0 },
				{ device: 'portal', id: 'portal1', x: -4.25, z: -5.5, turn: 3 },
				{ device: 'target', x: 0, z: -5.5, to: ['portal1'] },
			],
		},
	],
	[
		'6',
		{
			key: 'island-level-3',
			spawn: { x: -1.85, z: 0.25, yaw: -0.45, pitch: 0.02 },
			devices: worldPlans.get('island-level-3'),
		},
	],
])

// Fall off the World and you see all of it at once. A thing costs most the first time it is drawn, and
// some machines put even its shader off until then, so draw everything once, unseen, as you arrive.
function drawWhole(app) {
	const culled = []
	app.scene.traverse((o) => {
		if (!o.frustumCulled) return
		o.frustumCulled = false
		culled.push(o)
	})
	const unseen = new THREE.WebGLRenderTarget(16, 16)
	try {
		app.renderStyled(unseen, app.camera.view)
	} finally {
		for (const o of culled) o.frustumCulled = true
		unseen.dispose()
	}
}

export function startArchipelago(
	app,
	run,
	mesa,
	mountEditorNav,
	startRound,
	{ covered = false, visit = {} } = {},
) {
	const params = new URLSearchParams(location.search)
	const fromStudio = params.get('from') === 'studio'
	const plan = deckPlans.get(params.get('deck'))
	const viewAt = worldViews.get(params.get('at'))
	for (const [key, value] of Object.entries(viewAt?.defaults ?? {}))
		if (!params.has(key)) params.set(key, value)
	// Only a plain walk launched from Home may touch a save, even on Reload or Forward.
	const guest = fromStudio || params.has('editor') || guestOptions.some((key) => params.has(key))
	const gameId = guest ? null : history.state?.gameId
	// Old location links (including the newspaper) use the original coordinates.
	// New copies identify their map. A plain /play always opens the four lands.
	const connected = !guest || (params.has('lands') && !fromStudio && !params.has('editor') && !plan)
	const arcade = connected && params.has('arcade')
	// ?voyage puts you aboard at Water with the ferry ready to sail home, and ?voyage=2.55 holds the crossing
	// at that second. &look=0,1.1 is the yaw and pitch you face with.
	// &friends=5,6,10 are the levels you have won, in order, in any preview, and &inked dips the ball in your hand.
	// &night has the sun go down as you arrive; &night=4 stops it at the fourth mark, at dusk.
	// Nothing of it is saved.
	const aboard = params.has('voyage')
	const held = Number(params.get('voyage')) || 0
	const save = !gameId
		? null
		: worldMemory(
				gameId,
				(failure) => {
					showStartNote(
						failure === 'changed'
							? 'Another tab changed this game. This walk won’t be saved.'
							: 'This browser can’t save this walk.',
					)
				},
				arcade,
			)
	// Guests carry the walk across the Arcade round trip, never across reloads.
	const memory =
		save ??
		(!guest
			? {
					...visit,
					cleared: new Set(visit.cleared),
					remember({ at, ...changes }) {
						if (at && !arcade) visit.at = at
						Object.assign(visit, changes)
					},
				}
			: null)
	const preview = !save
	const firstWalk =
		memory && !memory.at && !memory.cleared.size && !matchMedia('(pointer: coarse)').matches
	setPlace('world')
	const found = discoveries()
	const cleared = memory?.cleared ?? new Set()
	// Guests keep their times for this walk. Studio controls can change the fight.
	const ordinary =
		params.size === 0 || (params.size === 1 && (params.has('at') || params.has('arcade')))
	let combatBests = ordinary ? (memory?.combatBests ?? {}) : null
	// The old victories with flags never went in `cleared`. The ferry counts that list.
	const flags = memory ?? {}
	const friends = preview ? (params.get('friends') ?? (aboard ? '5,6,10' : '')) : ''
	for (const n of friends.split(',')) {
		const victory = catalogue.get(Number(n))
		if (victory?.flag) flags[victory.flag] = true
		else if (victory) cleared.add(victory.island)
	}
	flags.king ||= preview && params.has('king')
	const roads = connected ? fourRoads(cleared, flags, arcade) : null
	function switchArcade() {
		const url = new URL(location.href)
		if (arcade) url.searchParams.delete('arcade')
		else url.searchParams.set('arcade', '')
		history.replaceState(history.state, '', url)
		app.modes.start('campaign', { options: { world: true, visit } })
	}
	const allowed = (level) => !roads || roads.open(level)
	const fightName = (level) => roads?.offer(level) ?? levelName(level)
	const reins = createReins()
	const riding = () => carried(sim.king)
	let bellOpened = memory?.bell ?? false
	let glassLatched = memory?.glass ?? false // the East Glass bell stands rung
	let kilnOpen = memory?.kiln ?? false // Potter's Yard's bricked doorway is down
	let waterOpen = roads?.waterfront || (memory?.water ?? false) // the lever by the Water stair stands pulled
	// A preview starts with the travel portals asleep and forgets the walk after.
	const earned = {
		roofPortal: memory?.roofPortal ?? false,
		porchPortal: memory?.porchPortal ?? false,
		orchardPortal: memory?.orchardPortal ?? false,
		bastionPortal: memory?.bastionPortal ?? false,
	}
	const toLevels = () => location.assign('/studio/levels/')
	const back = () => {
		if (arcade) return switchArcade()
		if (fromStudio) return toLevels()
		app.modes.start('home')
	}
	const canvas = document.querySelector('.app')
	const archipelago = buildArchipelago(roads)
	const { glazier, 'orchard-loft': loftSite } = archipelago.moves
	const east = archipelago.moves.altamesa?.x ?? 0
	const race = archipelago.moves.race?.x ?? 0
	const kingDecks = archipelago.editable
		.filter(({ key }) => key.startsWith('island-level-'))
		.map((d) => ({ ...d, level: Number(d.key.slice('island-level-'.length)) }))
	const { architecture, fallY } = archipelago
	const deck = plan && archipelago.editable.find((i) => i.key === plan.key)
	const spawn = deck
		? {
				...plan.spawn,
				x: deck.x + plan.spawn.x,
				y: deck.y,
				z: deck.z + plan.spawn.z,
			}
		: archipelago.spawn
	const view = createArchipelagoView(app.scene, archipelago, app.renderer)
	const walk = new THREE.Group()
	app.scene.add(walk)
	const swoop = cloudSwoop(walk, architecture, fallY, run.signal)
	const play = createLevelView(walk, null, false, {
		world: architecture,
		inkBall: view.inkBall,
	})
	const touch = createTouchControls(canvas, run)
	let hud, rig
	const sounds = createSounds()
	const altamesa = archipelago.islands.find((island) => island.name === 'altamesa')
	const lasagnaStones = archipelago.islands.find((island) => island.name === 'lasagna').solids
	const slowSun = createSlowSun(altamesa.print.pin, places.hollow)
	const nightfall = createNight(slowSun)
	const dial = createGnomonDial(moved(places.gnomon, altamesa.offset), slowSun)
	const dialStone = view.root
		.getObjectByName(altamesa.name)
		.children.find((m) => m.material?.uniforms?.pin)
	const moonflowers = createMoonflowers(places.gnomon, dialStone.material.uniforms, slowSun)
	moonflowers.group.position.x = east
	walk.add(moonflowers.group)
	const water = aqueductSounds(archipelago, run.signal)
	const stream = createAqueductCurrent(archipelago, T.ballRadius)
	const { draught } = archipelago.islands.find((island) => island.name === 'workshop')
	const currents = {
		step: (ball, dt, gravity) => stream?.step(ball, dt, gravity) || draught.step(ball, dt),
	}
	const aqueductOffset = archipelago.islands.find((island) => island.level === 2).offset
	const toll = bellCall(aqueductOffset)
	const bell = littleBell(walk, archipelago, run.signal)
	const lasagna = lasagnaAsleep(
		view.root,
		new THREE.Vector3(...clayPalette.light.dir),
		run.signal,
		lasagnaStones,
		[...architecture.stonework, ...architecture.base],
	)
	// The smaller bell caged on the Sluice's lookout, and whether an ordinary walk has freed it.
	let reunited = memory?.reunited ?? false
	// The doorkeeper's three little ones are awake. &little, in a preview, has them up already, so the
	// Snapper waits at the turn.
	let littleUp = memory?.little ?? (preview && params.has('little'))
	let bookmark = arcade ? null : memory?.at
	if (save && bookmark && !bookmark.lands) {
		// Keep the same spot on a moved island. A bridge that no longer
		// exists returns the walker to the Aqueduct, not the roof below.
		const old = nearestIsland(buildArchipelago(), bookmark)
		const here = archipelago.islands.find((i) => i.name === old?.name)
		bookmark = here
			? {
					...bookmark,
					x: bookmark.x + (here.offset.x - old.offset.x),
					y: bookmark.y + (here.offset.y - old.offset.y),
					z: bookmark.z + (here.offset.z - old.offset.z),
				}
			: null
	}
	const ferry = createFerry(
		view.root,
		architecture,
		run.signal,
		() =>
			aboard
				? Array(T.ferry.acts).fill('water')
				: ferryDeeds(cleared, { bell: bellOpened, rescue: reunited, little: littleUp }),
		aboard ? waterBerth : (bookmark ?? spawn),
		{
			lead: ferryLead,
			lanterns: memory?.lanterns,
			onLantern: (lanterns) => memory?.remember({ lanterns }),
		},
	)
	const captive = littleBell(walk, archipelago, run.signal, {
		cage: sluiceCage,
		leader: bell,
		freed: reunited,
	})
	const statue = stoneFollower(walk, aqueductOffset, statueRoom, architecture.stonework)
	architecture.stonework.push(statue.solid)
	const rosca = roscaFigure(walk, archipelago, run.signal, east)
	architecture.stonework.push(rosca.solid)
	const momo = momoAt(walk, run.signal, {
		terrace: archipelago.islands.find((island) => island.level === 10).offset,
		jars: () => pipe.jars,
		clear: lineClear,
	})
	architecture.stonework.push(...momo.solids)
	const chair = chairFigure(walk, chairSpots, run.signal, chairClear)
	architecture.stonework.push(chair.solid)
	const loft = chairFigure(
		walk,
		{ home: moved(loftChair.home, loftSite), hide: moved(loftChair.hide, loftSite) },
		run.signal,
		chairClear,
	)
	architecture.stonework.push(loft.solid)
	const snapperWaits = () => !cleared.has('island-level-4')
	const keeper = doorkeeper(walk, lodgeSpots, run.signal, {
		solved: memory?.doorkeeper,
		woken: littleUp,
		onWoken: () => {
			littleUp = true
			memory?.remember({ little: true, lanterns: ferry.lanterns })
		},
		onSolved: () => {
			found('doorkeeper')
			memory?.remember({ doorkeeper: true })
		},
	})
	architecture.stonework.push(keeper.solid)
	const seesaw = pufferSeesaw(walk, run.signal, () => !cleared.has('island-level-9'), east)
	architecture.stonework.push(seesaw.solid)
	const skim = skimmer(walk, run.signal, east)
	// His kerb is only laid where the four lands meet.
	const lizard = roads && sunLizard(walk, run.signal)
	const pennants = roadPennants(walk, run.signal, archipelago.pennants)
	const ippo = ippoStroll(walk, run.signal)
	architecture.stonework.push(...ippo.solids)
	architecture.stonework.push(...burrowSolids)
	// ?owl has the stick owl about at once at his house.
	const owl = stickOwl(walk, run.signal, memory?.stickOwl, {
		now: params.has('owl'),
		clear: lineClear,
		keep: (stickOwl, helped) => {
			if (helped) found('stick-owl')
			memory?.remember({ stickOwl })
		},
	})
	const copycat = copycatOn(walk, run.signal, () => repertoire(starts, cleared), {
		dx: race,
		won: memory?.copycat,
		friend: memory?.copycatCatch,
		best: memory?.copycatBest,
		onAcross: () => memory?.remember({ copycat: true, copycatCatch: true }),
		onBest: (copycatBest) => memory?.remember({ copycatBest }),
		// With the Snapper before its bridge, it leaves you to him.
		held: () => landing.waits,
	})
	const { crackedKiln } = archipelago
	const pot = crackedKiln && softPot(walk, crackedKiln.pot, run.signal, memory?.softClay)
	if (kilnOpen && memory?.softClay?.fired === true) pot?.fire(aqueductOffset)
	const washing = washingLine(view.root, run.signal, memory?.outfit, () => {
		play.hand.admireSleeve()
		saveProgress()
	})
	const mural = altamesaMural(view.root, run.signal, archipelago.islands, east, roads?.waterfront)
	const graffiti = worldGraffiti(view.root, run.signal, {
		architecture,
		extras: [mural.plaster],
		devices: () => sim.deviceSolids,
		// The creatures that are stone to the ball are not stone to the can, and neither is the snake.
		spared: (point, stone) => lasagnaCoil.has(stone) || onCreature(point),
	})
	const lasagnaCoil = new Set(lasagnaStones)
	const sleeper = sleeperSolid()
	architecture.stonework.push(sleeper)
	const sundial = sundialStone()
	architecture.stonework.push(sundial)
	const kilnBricks = view.root.getObjectByName('kiln-bricks')
	if (kilnOpen && crackedKiln) {
		for (const o of crackedKiln.bricks) o.x = 1e6
		kilnBricks.visible = false
	}
	// Level 1's own kiln stands open. Whoever comes out of that fight, or an old save, from inside it
	// is put down before the bricks, not behind them.
	const outOfKiln = (at) =>
		crackedKiln && !kilnOpen && crackedKiln.inside(at) ? { ...at, ...crackedKiln.before } : at
	const dream = sopor(walk, run.signal)
	const twins = mirrorTwins(walk, run.signal)
	const mirrorEcho = createMirrorEcho(archipelago, view.root)
	let mirrorPortalOpen = () => false

	const palette = { ...clayPalette, glow: mesa.glow, grade: moonlight }
	const regionMusic = createRegionMusic((scene) => app.audio.setMusicScene(scene))
	let regionClock = 0

	const portals = createWorldPortals(
		app,
		walk,
		view,
		archipelago.portals,
		palette,
		earned,
		run.signal,
	)
	const portalSpots = archipelago.portals.flatMap((pair) => pair.earned ?? [])
	run.signal.addEventListener(
		'abort',
		() => {
			closeEditor?.()
			if (document.pointerLockElement === canvas) document.exitPointerLock()
			play.dispose()
			statue.dispose()
			moonflowers.dispose()
			nightfall.dispose()
			for (const { figure } of starts) figure.dispose()
			walk.removeFromParent()
			portals.dispose()
			view.dispose()
			app.setPalette({})
		},
		{ once: true },
	)

	// Each island open to the editor keeps its devices in its own draft, in the island's
	// plan (centred on it, no heights); the world gets them at that deck's height.
	const editableIslands = archipelago.editable.map((island) => ({
		...island,
		slot: island === deck ? `world:trial-${params.get('deck')}` : `world:${island.key}`,
		deck: {
			halfX: island.halfX,
			halfZ: island.halfZ,
			place: 'island',
			// A vault might clear a walker but cut through the upper half of a portal.
			overhead: architecture.stonework
				.filter((o) => o.bottom >= island.y + T.height && o.bottom < island.y + 2 * T.portalRadius)
				.map((o) => ({ ...o, x: o.x - island.x, z: o.z - island.z })),
		},
		placed: structuredClone(island === deck ? plan.devices : (worldPlans.get(island.key) ?? [])),
		groups: deviceGroups([]),
	}))
	const home = editableIslands[0]
	let solids = [] // live doors and posts shared with the world collider
	// The chairs a draft has set on its island: the Drowned Stair's chair again, each with its own
	// home and hiding place. They press plates as anyone's feet do and know nothing of the doors.
	const placedChairs = new Map() // island → chairs
	const chairSolids = () => [...placedChairs.values()].flat().map((c) => c.solid)
	function seatChairs(island) {
		for (const c of placedChairs.get(island) ?? []) {
			c.stop.abort()
			architecture.stonework.splice(architecture.stonework.indexOf(c.solid), 1)
		}
		const chairs = island.placed
			.filter((d) => d.device === 'chair')
			.map((d) => {
				const stop = new AbortController()
				const seat = { x: d.x + island.x, y: island.y, z: d.z + island.z }
				const hide = {
					x: d.hide.x + island.x,
					y: island.y,
					z: d.hide.z + island.z,
				}
				// Content, it watches the way it came from cover.
				const rest = Math.atan2(seat.x - hide.x, seat.z - hide.z)
				const c = chairFigure(
					walk,
					{ home: seat, hide, rest },
					AbortSignal.any([run.signal, stop.signal]),
					chairClear,
				)
				c.stop = stop
				architecture.stonework.push(c.solid)
				return c
			})
		placedChairs.set(island, chairs)
	}
	const eachChair = (fn) => {
		for (const chairs of placedChairs.values()) chairs.forEach(fn)
	}
	// Each draft's door ids and wires are its own; in the world they carry the island's name, so a
	// pasted draft can never open another island's or one of the world's doors.
	const local = (island, id) => `${island.key}:${id}`
	const inWorld = (island, list) =>
		list.map((d) => ({
			...d,
			...(d.id != null && { id: local(island, d.id) }),
			...(d.to && { to: d.to.map((id) => local(island, id)) }),
			x: d.x + island.x,
			z: d.z + island.z,
			y: island.y,
		}))
	// Authored doors (even when open or before sim exists) and portal landings stay reserved in
	// fixedStone so drafts cannot place doors across them.
	const fixedDoors = archipelago.devices
		.filter((d) => d.device === 'door')
		.map((d) => ({
			x: d.x,
			z: d.z,
			halfX: d.halfX,
			halfZ: d.halfZ,
			bottom: d.y ?? 0,
			height: (d.y ?? 0) + d.height,
		}))
	// Authored posts too (the Baths' target, a lever, a socket), marked so only a chair's way to
	// cover heeds them: older drafts of other pieces keep the room they were saved with.
	const fixedPosts = createDevices(
		archipelago.devices.filter((d) => triggers.includes(d.device)),
	).solids.map((o) => ({ ...o, post: true }))
	const fixedPortals = archipelago.portals.flatMap((pair) =>
		[pair.a.at, pair.b.at].map((at) => ({
			x: at.x,
			z: at.z,
			halfX: T.portalRadius + T.radius,
			halfZ: T.portalRadius + T.radius,
			bottom: at.y,
			height: at.y + T.height,
		})),
	)
	// What the plan shows as fixed stone: the island's own masonry, authored doors and portals.
	function fixedStone(island) {
		const placed = chairSolids()
		const around = (o) =>
			Math.abs(o.x - island.x) < island.halfX + 1 + o.halfX &&
			Math.abs(o.z - island.z) < island.halfZ + 1 + o.halfZ
		const near = (o) => around(o) && o.height > island.y + 0.05 && o.bottom < island.y + T.height
		return [
			...architecture.stonework.filter(
				(o) => !solids.includes(o) && !placed.includes(o) && near(o),
			),
			...fixedDoors.filter(near),
			...fixedPosts.filter(near),
			...fixedPortals.filter(near),
		].map((o) => ({ ...o, x: o.x - island.x, z: o.z - island.z }))
	}
	for (const island of editableIslands) {
		const draft = keptDraft(island.slot, {
			obstacles: fixedStone(island),
			bounds: island.deck,
			island: true,
		})
		if (draft) {
			island.placed = draft.devices ?? []
			island.edited = true
		}
	}

	// The world's own devices come first, so a draft rebuilt over them keeps them as they were.
	const authored = deviceGroups(archipelago.devices)
	const bellTarget = authored.targets.findIndex((d) => d.to?.includes(bellDoorId))
	const bellDoor = authored.doors.findIndex((d) => d.id === bellDoorId)
	const glassBell = authored.targets.findIndex((d) => d.to?.includes(glassId))
	// The Water shortcut's lever and door, found by the wire between them, never by editor index.
	const waterGate = 'water:gate'
	const waterLever = authored.levers.findIndex((d) => d.to?.includes(waterGate))
	const waterDoor = authored.doors.findIndex((d) => d.id === waterGate)
	const lodgeDoor = authored.doors.findIndex((d) => d.id === LODGE_GATE)
	const lodgePlate = authored.plates.findIndex((d) => d.to?.includes(LODGE_GATE))
	const cagePlate = authored.plates.findIndex((d) => d.to?.includes(sluiceCage.id))
	// The walk forgets its facts every frame. Keep the last few knocks on stone and catches, long enough
	// to draw them fading. The creatures' own solids are left out: a chalk ring there would read as a hit.
	const struck = []
	const onCreature = ({ x, y, z }) =>
		[
			statue.solid,
			rosca.solid,
			...momo.solids,
			chair.solid,
			loft.solid,
			keeper.solid,
			sleeper,
			sundial,
			...chairSolids(),
		].some(
			(o) =>
				Math.abs(x - o.x) < (o.r ?? o.halfX) + 0.01 &&
				Math.abs(z - o.z) < (o.r ?? o.halfZ) + 0.01 &&
				y > (o.bottom ?? 0) - 0.01 &&
				y < o.height + 0.01,
		)
	function keepStruck(fact) {
		const wall = fact.kind === 'wall' && !onCreature(fact)
		if (fact.kind === 'catch' || wall) struck.push(fact)
		view.inkBall?.tell(fact, wall && marksStone(struck, struck.length - 1), elapsed)
	}
	function struckEffects() {
		while (struck.length && struck[0].t < sim.t - 0.55) struck.shift()
		return struck
			.filter((fact, i) => fact.kind === 'catch' || marksStone(struck, i))
			.map((fact) => ({ fact, age: sim.t - fact.t }))
	}

	function makeSim(carry, rebuilt = null) {
		struck.length = 0
		for (const solid of solids)
			architecture.stonework.splice(architecture.stonework.indexOf(solid), 1)
		const nextGroups = editableIslands.map((island) => deviceGroups(island.placed))
		// A rebuilt island's chairs start again at home; the others stay where they cower.
		for (const island of editableIslands)
			if (!carry || island === rebuilt || !placedChairs.has(island)) seatChairs(island)
		const devices = [
			...archipelago.devices,
			...editableIslands.flatMap((island) =>
				inWorld(
					island,
					island.placed.filter((d) => d.device !== 'chair'),
				),
			),
		]
		play.reset([])
		play.setLayout({ boxes: [], devices })
		const next = createSimulation(
			{
				...architecture,
				walk: overTheRim(walkOnLasagna(architecture, lasagnaStones), architecture.stonework),
				fallY,
				currents,
				ballPassage: portals.ballPassage,
				devices,
				weights: () => [
					statue.weight(),
					bell.weight(),
					captive.weight(),
					chair.weight(),
					loft.weight(),
					...(sim ? keeper.weights(sim.player) : []),
					...[...placedChairs.values()].flat().map((c) => c.weight()),
					// While the small bell crosses, its plate stays down whoever steps off it.
					...(captive.crossing() ? [{ ...authored.plates[cagePlate], r: 0.1 }] : []),
				],
				spawn: { x: spawn.x, y: spawn.y, z: spawn.z, pitch: spawn.pitch },
				boxes: [],
				jars: [],
				zones: [],
				herons: false,
				oneBall: true,
				settledReturn: 0.6,
				king: kingAtHome(kingDecks, flags.king),
				footing: [moved(pouredGlaze, glazier)],
			},
			// The lens and shots can descend below zero here, so the zero-height slabs also stop them.
			[...architecture.stonework, ...architecture.base],
			architecture.onFloor,
			mesa.navigation,
		)
		solids = next.deviceSolids
		architecture.stonework.push(...solids)
		if (carry) {
			const state = next.deviceState()
			for (const kind in authored) {
				let oldAt = authored[kind].length
				let newAt = authored[kind].length
				for (let i = 0; i < oldAt; i++) state[kind][i] = carry[kind][i]
				editableIslands.forEach((island, idx) => {
					const oldN = island.groups[kind].length
					const newN = nextGroups[idx][kind].length
					if (island !== rebuilt)
						for (let i = 0; i < oldN; i++) state[kind][newAt + i] = carry[kind][oldAt + i]
					oldAt += oldN
					newAt += newN
				})
			}
			next.restoreDevices(state)
		} else if (bellOpened || waterOpen || glassLatched || keeper.solved()) {
			// Lower the open doors before checking the walker's footing. Other devices start afresh.
			const state = next.deviceState()
			if (bellOpened) state.targets[bellTarget] = state.doors[bellDoor] = 1
			if (glassLatched && glassBell >= 0) state.targets[glassBell] = 1
			if (waterOpen && waterLever >= 0 && waterDoor >= 0)
				state.levers[waterLever] = state.doors[waterDoor] = 1
			if (keeper.solved()) state.plates[lodgePlate] = state.doors[lodgeDoor] = 1
			next.restoreDevices(state)
		}
		editableIslands.forEach((island, i) => {
			island.groups = nextGroups[i]
		})
		portals.setDevices(next.portalPairs)
		mirrorPortalOpen =
			next.portalPairs.find((pair) => pair.a.at.id === glassId)?.powered ?? (() => false)
		mirrorEcho.reset()
		return next
	}
	let sim
	sim = makeSim()
	let drawn = !covered // until then the walk stands still and nothing is drawn
	run.renderDemand(() => drawn)

	let debugWalk = false
	let dashStart = null
	let calledWind = false
	let active = true
	let flying = false // Debug: the lens leaves the player's eyes; the player waits where it began.
	let lockedAtTakeoff = false
	let rightHeld = false
	// A challenge beckons first; the challenger nods as the glove comes down, and the fight
	// wakes once the hand has finished.
	let challenging = null
	// Until you have beaten her, the first jar in Potter's Yard takes a ball in the belly for a Challenge,
	// from wherever you threw it. Where no fight could open she hops on the spot until you come over.
	let flung = null // your last throw, for as long as it might still reach her
	let eager = null
	const TAKEN = 0.9 // seconds from the ball to the fight: she starts, faces you and nods
	const MOUTHFUL = 0.4 // seconds for your ball to hop off her belly into her mouth
	// A throw that skims her rim counts: she hops up,
	// knocks the ball straight up over her mouth and swallows it, slowly enough to watch.
	const SKIM = { over: 0.35, wide: 0.55, up: 0.9, fall: 0.75, taken: 1.5, hop: 0.3 }
	const EAGER_HOP = 0.42
	const EAGER = 6 * EAGER_HOP
	// An empty hand's beckon calls the ball home at the same curl.
	let calling = null
	// Until you have called it home a few times, the empty hand beckons to a ball left lying, unasked.
	// A loose ball comes back by itself about two seconds after it lands, so the hand can't wait longer.
	const HINT_AFTER = 1.6 // seconds since the ball left the glove
	const HINT_EVERY = 3.2
	const HINT_LESSONS = 3
	let calls = memory?.called ?? 0
	let astray = 0
	let hinting = null // seconds until the next beckon
	// After the first win in Potter's Yard, the beaten jar finishes its bow and leans towards the
	// Aqueduct. The jar up there turns and hops once only when you can see it, then watches you a while.
	// The jar up there, beaten in its turn, does the same for the near Puffer across the west bridge.
	let beckon = null
	const BECKON_POINT = 1.2 // seconds after the win before the Yard jar turns away from you
	const BECKON_HOP = 0.8 // seconds after the far jar comes into view until its hop lands
	const BECKON_HOLD = 24
	const BECKON_MET = 11 // metres: any nearer and a Puffer is about to hold his breath at you instead
	const BECKON_SIGHT = Math.cos((32 * Math.PI) / 180)
	let yaw = spawn.yaw
	let pitch = spawn.pitch
	let walked = 0
	let stairOffset = 0
	let lastLand = -Infinity
	let elapsed = 0
	let camera = null
	let turnAge = 0
	const arrows = new Set()
	const safe = safeFooting(spawn, architecture.stonework)

	const bob = () => Math.sin(walked * 2.2) * 0.035 + stairOffset
	const locked = () => document.pointerLockElement === canvas
	let mouseCaptured = locked()
	let throwOnCapture = !mouseCaptured && !firstWalk
	let returnedAt = -Infinity

	function placePlayer({ x, y, z, yaw: ny = yaw, pitch: np = pitch }) {
		dream.away(sim)
		if (riding()) sim.court.after(false, sim.t)
		const p = sim.player
		p.x = x
		p.y = y
		p.z = z
		p.vx = p.vy = p.vz = 0
		p.grounded = true
		p.jumping = false
		p.dash = 0
		p.dashCooldown = 0
		yaw = p.yaw = ny
		pitch = p.pitch = np
		walked = 0
		lastLand = -Infinity
		stairOffset = 0
		portals.reset(p, 0)
		swoop.cancel()
	}

	// A door may now stand at the gate or where the player last stood. Check the actual
	// footing again, even after a fall. A completely covered yard leaves only its rooftops.
	// Ground you could have walked to and stopped on. `sim.landing` wants it level all round, which no
	// stair is: beside the next tread it would send you down to the coil below.
	function footing({ x, y, z }) {
		const ground = architecture.floor(x, y + 0.02, z)
		if (!(Math.abs(ground - y) < 0.05)) return null
		const reach = T.radius - 0.02 // as near as you come by leaning on a wall
		const shut = architecture.stonework.some(
			(o) =>
				o.height > ground + 0.255 && // the step you can walk up
				o.bottom < ground + T.height &&
				Math.abs(x - o.x) < o.halfX + reach &&
				Math.abs(z - o.z) < o.halfZ + reach,
		)
		return shut ? null : { x, y: ground, z }
	}

	function settle(at) {
		at = outOfKiln(at)
		let spot = footing(at) ?? sim.landing(at)
		if (!spot || spot.y <= fallY + 2) {
			at = spawn
			spot = sim.landing(spawn) ?? sim.landing(home) ?? sim.landing({ ...home, y: Infinity })
		}
		placePlayer({ ...spot, yaw: at.yaw, pitch: at.pitch })
		safe.remember(spot, yaw, pitch)
	}

	function saveProgress() {
		if (!memory || arcade || flying || closeEditor) return
		memory.remember({
			at: { ...safe.at, yaw, pitch },
			cleared: [...cleared],
			bell: bellOpened,
			water: waterOpen,
			glass: glassLatched,
			kiln: kilnOpen,
			softClay: pot?.memory(),
			outfit: washing.order,
			stickOwl: owl.memory(),
			reunited,
			lanterns: ferry.lanterns,
			doorkeeper: keeper.solved(),
			little: keeper.woken(),
			...earned,
		})
	}

	function restart() {
		if (flying) {
			flying = false
			hud.setFly(false)
		}
		rig.resetToPov()
		rightHeld = false
		challenging = calling = beckon = eager = flung = hinting = null
		astray = 0
		statue.reset()
		rosca.reset()
		momo.reset()
		chair.reset()
		loft.reset()
		keeper.reset()
		seesaw.reset()
		dream.reset()
		skim.reset()
		ippo.reset()
		lizard?.reset()
		copycat.reset()
		owl.reset()
		puffers.reset()
		for (const { heron } of starts) heron?.reset()
		fetching.reset()
		snappers.reset()
		flyer.reset()
		pipe.reset()
		after.reset()
		gabans.reset()
		channel.reset()
		landing.reset()
		showing.rise()
		ferry.reset(spawn)
		sim = makeSim()
		settle(spawn)
		app.intents.drain('local')
	}

	function goHome() {
		// Also disembarks from the ferry, wakes the player and calls the ball home.
		restart()
		heldOver = false
		cameOut = null
		resume()
		regionMusic.sync(walkIsland())
	}

	// The nearest stone's island (see nearestIsland); level 0 is the bridges and landings between them.
	function nearestPlace(at) {
		const island = nearestIsland(archipelago, at)
		if (roads?.waterfront && island?.level === 2) return 'Aqueduct'
		if (roads && island?.level) return roads.title(island.level)
		if (island?.region) return island.region[0].toUpperCase() + island.region.slice(1)
		return placeName(island)
	}

	// Where you stand and look; from Fly, the lens's eye and gaze (opened, the link lands you on the
	// ground below, as Fly's land does). The link carries only game switches, never the rest of the address.
	function whereAmI() {
		let at = { x: sim.player.x, y: sim.player.y, z: sim.player.z, yaw, pitch }
		if (flying) {
			const look = camera.target.clone().sub(camera.eye)
			at = {
				x: camera.eye.x,
				y: camera.eye.y,
				z: camera.eye.z,
				yaw: Math.atan2(-look.x, -look.z),
				pitch: Math.atan2(look.y, Math.hypot(look.x, look.z)),
			}
		}
		const url = new URL('/play', location.origin)
		url.searchParams.set(
			'at',
			[at.x, at.y, at.z, at.yaw, at.pitch].map((n) => Number(n.toFixed(2))).join(','),
		)
		for (const key of [...worldOptions, 'lens', 'biome', 'sky', 'arcade'])
			if (params.has(key)) url.searchParams.set(key, params.get(key))
		if (roads) url.searchParams.set('lands', '')
		return { name: nearestPlace(at), url: url.href.replace(/=(?=&|$)/g, '').replaceAll('%2C', ',') }
	}

	const copyLocation = () => copyText(whereAmI().url)

	function pause() {
		saveProgress()
		hud.setPlace(whereAmI().name)
		hud.setTally(winCount(cleared, flags), fightCount - (roads ? 0 : ringOnlyCount))
		water()
		ferry.quiet()
		active = throwOnCapture = false
		rig.freeze()
		arrows.clear()
		turnAge = 0
		run.intents.cancel('local')
		releaseMouse()
	}

	function resume() {
		if (flying) rig.startFly()
		else rig.resetToPov()
		run.intents.cancel('local')
		active = true
		if (flying) releaseMouse()
	}

	function cancelBeckon() {
		rightHeld = false
		graffiti.still()
		challenging = calling = null
		play.hand.beckon(false)
	}

	function releaseMouse() {
		cancelBeckon()
		mouseCaptured = false
		if (locked()) document.exitPointerLock()
	}

	// Fly only during play. Landing puts the player on the nearest safe ground below the
	// lens, facing where it looked; with none near they stay where flight began.
	function toggleFly(relock = true) {
		if (!active || ferry.sailing || swoop.active) return
		if (!flying) {
			saveProgress()
			flying = true
			lockedAtTakeoff = locked()
			hud.setFly(true)
			arrows.clear()
			releaseMouse()
			camera = rig.evaluate(currentSlice(), { sim, realDt: 0 })
			rig.startFly()
			return
		}
		const look = camera.target.clone().sub(camera.eye)
		const spot = sim.landing(camera.eye)
		if (spot) {
			placePlayer({
				...spot,
				yaw: look.lengthSq() > 1e-8 ? Math.atan2(-look.x, -look.z) : yaw,
				pitch: THREE.MathUtils.clamp(
					Math.atan2(look.y, Math.hypot(look.x, look.z)),
					-1.35,
					Math.PI / 2 - 0.001,
				),
			})
			safe.remember(spot, yaw, pitch)
		}
		flying = false
		hud.setFly(false)
		rig.resetToPov()
		run.intents.cancel('local')
		if (relock && lockedAtTakeoff) canvas.requestPointerLock?.()?.catch?.(() => {})
	}

	// The island editor is the one editor, opened over the world: the run, the camera and the
	// player stay where they are underneath, and return is exactly here.
	let closeEditor = null
	function currentIsland() {
		const p = sim.player
		if (!p.grounded || swoop.active) return null
		return (
			editableIslands.find(
				(island) =>
					Math.abs(p.x - island.x) <= island.halfX &&
					Math.abs(p.z - island.z) <= island.halfZ &&
					Math.abs(p.y - island.y) < 0.1,
			) ?? null
		)
	}
	function openIslandEditor() {
		const island = currentIsland()
		if (closeEditor || flying || !island) return
		pause()
		hud.hide(true)
		const p = sim.player
		const here = { x: p.x - island.x, z: p.z - island.z }
		closeEditor = openEditor({
			bounds: island.deck,
			level: 0,
			slot: debugWalk ? null : island.slot,
			island: true,
			encounter: {
				title: island.name,
				seed: 1,
				spawn: here,
				boxes: [],
				jars: [],
				devices: island.placed,
			},
			obstacles: fixedStone(island),
			preview: () => [{ t: 0, arrivals: [], jars: [], balls: [], hit: false }],
			mountNav: fromStudio ? mountEditorNav : null,
			onBack: fromStudio ? toLevels : null,
			onPlay(edited, stay = false) {
				closeEditor()
				closeEditor = null
				hud.hide(false)
				// Looking at the plan alone must not close a door around the walker.
				const changed = island.placed !== edited.devices
				if (changed) {
					island.placed = edited.devices ?? []
					sim = makeSim(sim.deviceState(), island)
				}
				if (changed || edited.spawn !== here) {
					settle({
						x: edited.spawn.x + island.x,
						y: edited.spawn === here ? p.y : island.y,
						z: edited.spawn.z + island.z,
					})
				} else {
					p.vx = p.vz = p.dash = 0
				}
				rig.resetToPov()
				run.intents.cancel('local')
				if (stay) return
				resume()
				if (!touch.using) canvas.requestPointerLock?.()?.catch?.(() => {})
			},
		})
	}

	function confirmCard(mouse) {
		if (active) return
		if (mouse && !touch.using && !flying && !locked())
			canvas.requestPointerLock?.()?.catch?.(() => {})
		resume()
	}

	function stepBeckon(dt, nearby) {
		if (!beckon || !active || flying || closeEditor) return
		beckon.age += dt
		const { at, encounter } = beckon.start
		const puffer = encounter.jars[0]?.preset === 'small'
		if (beckon.seen === null) {
			if (puffer && Math.hypot(sim.player.x - at.x, sim.player.z - at.z) < BECKON_MET) {
				beckon = null
				return
			}
			if (beckon.age > BECKON_POINT + 0.6 && inSight(beckon.start)) beckon.seen = 0
			else if (beckon.age > (beckon.until ?? Infinity)) beckon = null
			return
		}
		const was = beckon.seen
		beckon.seen += dt
		if (was < BECKON_HOP && beckon.seen >= BECKON_HOP) {
			const creature = puffer ? 'puffer' : undefined
			sounds.play({ kind: 'arrive' }, sim.player, {
				x: at.x,
				z: at.z,
				creature,
			})
		}
		if (nearby === beckon.start || beckon.seen > BECKON_HOP + BECKON_HOLD) beckon = null
	}

	// Roughly ahead of the eye, with no stone and no Yard jar in the way of its body or its lid.
	// Either side of it showing past a screen will do.
	function inSight({ at, ground, scale, bodies }) {
		const p = sim.player
		const eye = { x: p.x, y: p.y + T.eye, z: p.z }
		const dx = at.x - eye.x
		const dz = at.z - eye.z
		const distance = Math.hypot(dx, dz) || 1
		if ((-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / distance < BECKON_SIGHT) return false
		const side = (0.8 * bodies[0].r) / distance
		return [0, side, -side].some((w) =>
			[0.8, 1.6].some((h) => {
				const target = {
					x: at.x - dz * w,
					y: ground + h * scale,
					z: at.z + dx * w,
				}
				return lineClear(eye, target) && !behindYardJar(eye, target)
			}),
		)
	}
	function behindYardJar(a, b) {
		if (!beckon.yard) return false // Barquero's whistle has nobody leaning in the way
		const { island, bodies, at } = beckon.yard
		const { offset } = island
		const dx = b.x - a.x
		const dz = b.z - a.z
		// Only the first of the cast rests here between fights, wherever it rests.
		return bodies.slice(0, 1).some((body) => {
			const cx = at.x - a.x
			const cz = at.z - a.z
			const t = Math.max(0, Math.min(1, (cx * dx + cz * dz) / (dx * dx + dz * dz || 1)))
			const y = a.y + t * (b.y - a.y)
			return (
				Math.hypot(cx - t * dx, cz - t * dz) < body.r &&
				y > body.y + offset.y &&
				y < body.top + offset.y
			)
		})
	}

	function challenge(start) {
		if (challenging || !allowed(start.island.level)) return
		// He wants the ball even if you came by the other stair, or called for a rematch.
		if (start === channeled && sim.player.held !== null) gabans.offer(start, sim)
		if (takerOf(start)?.hit()) return
		rightHeld = false
		calling = null
		play.hand.beckon()
		challenging = { start, age: 0, nod: null }
		beckon = eager = null
	}

	// On a posted level the creature gives you its flagstone and goes to its post, passing your
	// shoulder if you stand in its way. Your eye is led after it and comes to rest where the level
	// opens; your feet are drawn into its place. None of it is fight time.
	const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
	const smoother = (k) => {
		const t = Math.min(1, Math.max(0, k))
		return t * t * t * (t * (t * 6 - 15) + 10)
	}
	function postFigure({ start, post, dur, bulge, trip, beside, aside }, k) {
		const { at } = start
		const last = 1 - T.post.settle / dur
		if (aside) {
			// "After you": it steps off its flagstone, lets you by, and only then goes.
			// Each leg: from, to, when it starts and ends, and how far along the whole trip it counts.
			const legs = [
				[at, aside.a, 0, 0.2, 0, 0.12],
				[aside.a, aside.via, 0.58, 0.72, 0.12, 0.3],
				[aside.via, post, 0.72, last, 0.3, 1],
			]
			let x = at.x
			let z = at.z
			let u = 0
			for (const [a, b, k0, k1, u0, u1] of legs) {
				if (k < k0) break
				const w = smoother((k - k0) / (k1 - k0))
				x = a.x + (b.x - a.x) * w
				z = a.z + (b.z - a.z) * w
				u = u0 + (u1 - u0) * w
			}
			return { x, z, u }
		}
		const u = smoother(k / last)
		const dx = post.x - at.x
		const dz = post.z - at.z
		const d = Math.hypot(dx, dz) || 1
		// It swings wide where the two of you will meet, a little short of where you stood.
		const off = Math.abs(u * trip - 0.6 * beside) / 2.6
		const side = bulge * smoother(2 * (1 - off))
		return {
			x: at.x + dx * u - (dz / d) * side,
			z: at.z + dz * u + (dx / d) * side,
			u,
		}
	}
	function postFeet({ from, start, aside, by }, k) {
		const v = aside ? smoother((k - 0.16) / 0.4) : smoother((k - 0.15) / 0.7)
		if (by) {
			const first = Math.hypot(by.x - from.x, by.z - from.z)
			const then = Math.hypot(start.start.x - by.x, start.start.z - by.z)
			const gone = v * (first + then)
			const [a, b, u] =
				gone < first ? [from, by, gone / first] : [by, start.start, (gone - first) / then]
			return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }
		}
		return {
			x: from.x + (start.start.x - from.x) * v,
			z: from.z + (start.start.z - from.z) * v,
		}
	}
	function takePost(start) {
		const P = T.post
		const p = sim.player
		const { spawn } = start.encounter
		const { at, post, island } = start
		const toYaw = spawn.yaw ?? 0
		const trip = Math.hypot(post.x - at.x, post.z - at.z)
		const by = wayIn(start)?.by
		const walk = by
			? Math.hypot(by.x - p.x, by.z - p.z) + Math.hypot(start.start.x - by.x, start.start.z - by.z)
			: Math.hypot(start.start.x - p.x, start.start.z - p.z)
		// From the bridge the Heron has further to go, and hurries.
		const stalk = meeting ? Math.max(P.stalk, trip / 2.4) : P.stalk
		const pace = start.heron ? stalk : P.pace
		const q = {
			start,
			post,
			from: { x: p.x, y: p.y, z: p.z },
			by,
			dur: Math.max(
				P.least,
				trip / pace + P.settle,
				// From far off you are drawn in faster, so the way never takes much over two seconds.
				walk / Math.max(P.stride, walk / 1.9) + 0.3,
				Math.abs(angle(toYaw - yaw)) / P.turn + 0.3,
			),
			trip,
			age: 0,
			bulge: 0,
			beside: Math.min(
				Math.max(0.8, trip - 0.8),
				Math.max(0.8, ((p.x - at.x) * (post.x - at.x) + (p.z - at.z) * (post.z - at.z)) / trip),
			),
			ok: false,
			rise: 0,
			eye: yaw,
			yaw,
			pitch,
			toYaw,
			toPitch: spawn.pitch ?? 0.05,
			arrived: false,
		}
		const base = q.dur
		// Give the player a berth, on the side they are not standing, where the stone allows.
		const girth = start.bodies[0].r
		const away = (p.x - at.x) * -(post.z - at.z) + (p.z - at.z) * (post.x - at.x) > 0 ? -1 : 1
		const room = Math.min(girth + T.radius + P.berth, Math.hypot(p.x - at.x, p.z - at.z))
		const local = ({ x, z }) => ({
			x: x - island.offset.x,
			y: 0,
			z: z - island.offset.z,
		})
		let widest = -1
		// Your eye must never be inside it. Brushing its side is forgiven.
		const meet = Math.min(girth + 0.3, Math.hypot(p.x - at.x, p.z - at.z) - 0.05)
		const ux = (post.x - at.x) / trip
		const uz = (post.z - at.z) / trip
		const plans = [0, 0.8, -0.8, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3, -3].map((bulge) => ({
			bulge: bulge * away,
		}))
		// With no way round you it stands aside, a body's width off its flagstone, and follows you in.
		for (const side of [away, -away])
			for (const wide of [0.15, 0.5, 1])
				for (const far of [0.5, 1, 1.5, 2]) {
					const off = side * (girth + T.radius + wide)
					const along = Math.min(0.6 * trip, girth + T.radius + far)
					plans.push({
						aside: {
							a: { x: at.x - uz * off, z: at.z + ux * off },
							via: { x: at.x + ux * along, z: at.z + uz * along },
						},
						dur: 0.25 + walk / Math.max(P.stride, walk / 1.5) + trip / pace,
					})
				}
		for (const plan of plans) {
			if (plan.aside && !q.aside && widest >= meet) break
			const path = { ...q, ...plan, rise: 0 }
			let gap = Infinity
			let clear = true
			let last = null
			for (let i = 0; i <= 32 && clear; i++) {
				const f = postFigure(path, i / 32)
				const g = postFeet(path, i / 32)
				gap = Math.min(gap, Math.hypot(f.x - g.x, f.z - g.z))
				if (last) {
					const a = local(last)
					const b = local(f)
					if (!start.clearWay(a, b, girth * 0.5, true)) clear = false
					path.rise = Math.max(path.rise, start.rise(a, b, girth))
				}
				last = f
			}
			if (!clear || gap <= widest) continue
			widest = gap
			Object.assign(q, { aside: null, dur: base }, plan)
			q.rise = path.rise && path.rise + T.post.clearance
			if (gap >= room) break
		}
		// Where the stone leaves it no way at all, it would have to go through you.
		q.ok = widest >= meet
		q.figure = postFigure(q, 0)
		return q
	}
	function stepPost(c, dt) {
		const q = c.posting
		const { start } = q
		q.age += dt
		c.nod += dt
		const k = Math.min(1, q.age / q.dur)
		const was = q.figure
		const f = (q.figure = postFigure(q, k))
		if (Math.hypot(f.x - was.x, f.z - was.z) > 1e-4)
			q.heading = Math.atan2(f.x - was.x, f.z - was.z)
		const g = postFeet(q, k)
		const p = sim.player
		walked += Math.hypot(g.x - p.x, g.z - p.z)
		Object.assign(p, { x: g.x, z: g.z, vx: 0, vz: 0 })
		// Down the steps of the bridge, not out over them.
		if (q.by) p.y = architecture.floor(p.x, p.y + 0.4, p.z)
		// The eye follows it only from a little way off: close by, it would fill the view.
		const bearing = Math.atan2(g.x - f.x, g.z - f.z)
		const far = THREE.MathUtils.smoothstep(Math.hypot(f.x - g.x, f.z - g.z), 1.8, 3)
		if (q.swing === undefined) q.eye += angle(bearing - q.eye) * (1 - Math.exp(-7 * far * dt))
		const turning = q.aside ? 0.74 : 0.45
		if (q.aside && k > turning && q.swing === undefined) {
			// Having let you in it is behind you. Turn to the level the other way about.
			q.swing = angle(q.toYaw - q.eye)
			if (Math.abs(q.swing) > 2 && Math.sign(angle(bearing - q.eye)) === Math.sign(q.swing))
				q.swing -= Math.sign(q.swing) * 2 * Math.PI
		}
		yaw = q.eye + (q.swing ?? angle(q.toYaw - q.eye)) * smoother((k - turning) / (1 - turning))
		pitch = q.pitch + (q.toPitch - q.pitch) * smoother(k)
		if (f.u >= 1 && !q.arrived) {
			q.arrived = true
			sounds.play({ kind: 'arrive' }, p, { x: f.x, z: f.z })
		}
		const hails = start.heron && !cleared.has(start.island.name)
		if (hails) {
			// By now he stands and has turned to you.
			const t = q.age - q.dur
			if (t >= RALLY.call && !q.called) {
				q.called = true
				sounds.rally(
					start.bodies.slice(0, 4).map((b) => ({ x: b.x, y: b.y + 2.4, z: b.z })),
					p,
				)
			}
			if (t < RALLY.time) return rally.draw(t)
			rally.hide()
		}
		if (k < 1) return
		const { spawn } = start.encounter
		// Leave the fight unfinished and you are back where you beckoned from, not inside it.
		start.cameFrom = {
			x: q.from.x,
			y: q.from.y, // a tread of the stair is not at the height of the post
			z: q.from.z,
			yaw: q.yaw,
			pitch: q.pitch,
		}
		Object.assign(p, { x: start.start.x, z: start.start.z })
		yaw = q.toYaw
		pitch = q.toPitch
		startIslandRound(start, {
			x: spawn.x,
			y: spawn.y ?? 0,
			z: spawn.z,
			yaw: q.toYaw,
			pitch: q.toPitch,
		})
		// However you leave the fight, the ball you hit it with is back in your hand.
		if (c.hit || start.encounter.keepaway) sim.callHome()
	}

	// On the levels without a post the fight opens where you stand. If that is inside the creature, or
	// where the fight's own stone will be, it hops and you are eased to the nearest clear spot
	// while the beckon runs out. Your view stays your own, unless it has a home away from its ring:
	// then you are out of its way before it sets off, and your eye goes with it.
	function giveRoom(to, ring) {
		const { x, z } = sim.player
		const turn = ring ? angle(Math.atan2(to.x - ring.x, to.z - ring.z) - yaw) : 0
		const dur = Math.max(
			0.45,
			Math.hypot(to.x - x, to.z - z) / T.post.stride,
			Math.abs(turn) / T.post.turn,
		)
		return { from: { x, z }, to, dur, k: 0, yaw, turn, ring }
	}
	// It has hopped home, or never left.
	const inRing = ({ ring }, { figure }) =>
		!ring || Math.hypot(figure.root.position.x - ring.x, figure.root.position.z - ring.z) < 0.02
	// Too close to the Yard's jar to see her whole: she swells, and blows you back along `stage`'s way,
	// your eye on her all the while. The fight waits until you have stopped.
	function blownBack({ to, r, turn, center, ring }) {
		const p = sim.player
		const a = Math.atan2(p.x - center.x, p.z - center.z)
		const from = { a, r: Math.hypot(p.x - center.x, p.z - center.z) }
		const off = angle(yaw - a)
		const dur = Math.max(
			STAGE.least,
			(Math.abs(r - from.r) + Math.abs(turn) * r) / STAGE.pace,
			Math.abs(off) / STAGE.turn,
		)
		return {
			blown: { from, r, turn, off, pitch, center },
			to,
			ring,
			dur,
			k: 0,
			swell: ring ? 1 : 0,
		}
	}
	function stepBlown(room, dt) {
		if (room.swell < 1) {
			if (!room.swell)
				sounds.play({ kind: 'windup' }, sim.player, { ...room.blown.center, creature: 'tinaja' })
			return (room.swell = Math.min(1, room.swell + dt / STAGE.swell))
		}
		room.k = Math.min(1, room.k + dt / room.dur)
		const { from, r, turn, off, pitch: was, center } = room.blown
		const v = 1 - (1 - room.k) ** 3 // off at once, and slowing to a stop
		const look = smoother(room.k)
		const a = from.a + turn * v
		const d = from.r + (r - from.r) * v
		const p = sim.player
		Object.assign(p, {
			x: center.x + d * Math.sin(a),
			z: center.z + d * Math.cos(a),
			vx: 0,
			vz: 0,
		})
		yaw = a + off * (1 - look)
		pitch = was + (STAGE.pitch - was) * look
		if (room.k >= 1) p.y = room.to.y
	}
	function stepRoom(room, dt) {
		if (room.k >= 1) return
		if (room.blown) return stepBlown(room, dt)
		room.k = Math.min(1, room.k + dt / room.dur)
		const { from, to } = room
		const p = sim.player
		const v = smoother(room.k)
		const x = from.x + (to.x - from.x) * v
		const z = from.z + (to.z - from.z) * v
		walked += Math.hypot(x - p.x, z - p.z)
		Object.assign(p, { x, z, vx: 0, vz: 0 })
		if (room.turn) yaw = room.yaw + room.turn * v
		if (room.k >= 1) p.y = to.y
	}

	// Only a clean throw is meant for her. One that rolls up or comes off a wall is an accident.
	function feelThrow() {
		const ball = flung && yourBall(sim.balls)
		if (!still(flung, ball) || ball.bounced) return (flung = null)
		pennants.clip(ball, flung)
		keeper.pennants.clip(ball, flung)
		roads?.pennants?.clip(ball, flung)
		const start = starts.find((s) => s.island.level === 1)
		if (cleared.has(start.island.name) || challenging) return
		const { at, ground, bodies } = start
		const dx = ball.x - at.x
		const dz = ball.z - at.z
		const reach = bodies[0].r + T.ballRadius
		const distance = Math.hypot(dx, dz)
		const height = ball.y - ground
		if (distance > reach || height < 0) return
		// With the guácharo about, the ball was meant for it. She can still be beckoned.
		const meant = !flyer.out()
		const over = height - bodies[0].top - T.ballRadius
		if (over > 0) {
			const pace = Math.hypot(ball.vx, ball.vz) || 1
			const wide = Math.abs(dx * ball.vz - dz * ball.vx) / pace
			// Not until it is over her mouth, or it would turn back in thin air.
			const past = dx * ball.vx + dz * ball.vz >= 0
			if (!meant || over > SKIM.over || wide > SKIM.wide || !past) return
			flung = null
			const from = { x: ball.x, y: ball.y, z: ball.z }
			Object.assign(ball, { vx: 0, vy: 0, vz: 0, bounced: true, turnedAt: sim.t })
			challenging = {
				start,
				age: 0,
				nod: 0,
				offered: null,
				struck: true,
				skimmed: true,
				ball,
				from,
			}
			calling = eager = null
			return
		}
		flung = null
		// She is only a figure here, so the ball is turned back by hand, off the side it came from.
		const speed = Math.hypot(ball.vx, ball.vz) || 1
		const from = {
			x: at.x - (ball.vx / speed) * reach,
			y: ball.y,
			z: at.z - (ball.vz / speed) * reach,
		}
		Object.assign(ball, {
			x: from.x,
			z: from.z,
			vx: ball.vx * -0.15,
			vy: 2.5,
			vz: ball.vz * -0.15,
			gravity: T.ballGravity,
			bounced: true,
			skipped: false,
			turnedAt: sim.t,
		})
		if (!meant) return
		challenging = { start, age: 0, nod: 0, offered: null, struck: true, ball, from }
		calling = eager = null
	}

	// Your ball hops off her belly into her mouth, or drops in from above, and she keeps it there
	// until the fight opens.
	function keepBall({ start, age, ball, from, skimmed }) {
		if (!sim.balls.includes(ball) || ball.gone) return
		const { position } = start.figure.root
		const u = Math.min(1, age / (skimmed ? SKIM.fall : MOUTHFUL))
		const up = skimmed ? SKIM.up : 0.7
		Object.assign(ball, {
			x: from.x + (position.x - from.x) * u,
			y:
				from.y +
				(position.y + start.figure.mouth * start.scale - from.y) * u +
				4 * up * u * (1 - u),
			z: from.z + (position.z - from.z) * u,
			vx: 0,
			vy: 0,
			vz: 0,
			rest: 0,
		})
	}

	// Until you have beaten it, a clean throw at any other resting creature is a Challenge too. From a
	// doorway it brings you the last step in. From farther off it hops until you come over.
	function hitResting(start, ball) {
		if (!allowed(start.island.level) || cleared.has(start.island.name) || ball.toss) return false
		if (takerOf(start)?.hit()) return true
		// Off a wall it is an accident, and so is one that only rolls up. Off the paving and still
		// flying it is a low throw, and one that merely brushed a wall was meant for him too.
		if (ball.bounced) {
			const turned = Math.atan2(ball.vx, ball.vz) - ball.skipTo
			const straight = Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))) < 0.1
			if (!ball.skipped || !straight || Math.hypot(ball.vx, ball.vz) < 4) return false
		}
		if (challenging) return challenging.start === start
		// A foot in the air decides nothing yet: the beckon is time enough to land.
		if (
			!sim.player.grounded ||
			hears(start) ||
			(!start.post && !behindBack(start) && openingSpot(start))
		) {
			challenge(start)
			challenging.hit = true
		} else eager = { start, age: 0, hit: true }
		return true
	}

	// A foot in the air decides nothing yet.
	function answerThrow({ start }) {
		if (!sim.player.grounded) return
		if (opensFrom(start)) {
			startIslandRound(start)
			// The fight has the ball now. However you leave it, you come back to the Yard with yours in hand.
			sim.callHome()
			return
		}
		// No room for a fight here: she tosses it back your way.
		const { ball } = challenging
		const p = sim.player
		const far = Math.hypot(p.x - ball.x, p.z - ball.z) || 1
		Object.assign(ball, {
			vx: (2.5 * (p.x - ball.x)) / far,
			vy: 3,
			vz: (2.5 * (p.z - ball.z)) / far,
		})
		challenging = null
		eager = { start, age: 0 }
	}

	// A creature you have beaten stands in nobody's way. Come near and it steps aside, to whichever
	// side has room, and steps back once you have gone. It can still be challenged from there.
	function makesRoom(s, dt) {
		// Not the Heron, nor one that is off on business of its own (the ball thief, the Snapper at
		// the turn), nor Level 3's Puffer, who has his own way of moving about.
		const free =
			cleared.has(s.island.name) &&
			!s.heron &&
			!takerOf(s)?.waits &&
			!(channel.waits && !archipelago.sluiceFoot && s.island.level === 2) &&
			!s.keeps &&
			T.post.rests[s.island.level] === undefined &&
			challenging?.start !== s
		if (!free && !s.madeWay) return null
		const p = sim.player
		const { at } = s
		const reach = s.bodies[0].r + T.radius
		const d = Math.hypot(p.x - at.x, p.z - at.z)
		const here = Math.abs(p.y - s.ground) < 1.2
		// While your ball is flying at it, it keeps its place, to answer the ball there. Once the
		// ball has hit, missed or been swallowed, it makes room as usual.
		const ball = yourBall(sim.balls)
		const coming =
			!!ball &&
			!ball.bounced &&
			(at.x - ball.x) * ball.vx + (at.z - ball.z) * ball.vz > 0 &&
			Math.hypot(ball.vx, ball.vz) > 3
		// Nor does Gabán leave the stage in the middle of his turn.
		const wanted = free && !coming && !s.performs
		s.madeWay ??= { x: 0, z: 0, to: null }
		const m = s.madeWay
		if (wanted && here && !m.to && d < reach + 2.2 && d > 0.2) {
			// Square to the way you come, on the side you are not, where the floor and stone allow.
			const ux = (at.x - p.x) / d
			const uz = (at.z - p.z) / d
			const from = { x: at.x, y: s.ground, z: at.z }
			for (const side of [1, -1])
				for (const far of [reach + 0.9, reach + 0.4]) {
					const to = {
						x: at.x - uz * side * far,
						y: s.ground,
						z: at.z + ux * side * far,
					}
					// Only onto floor at its own height: never up a kerb, down a channel or off an edge.
					const r = s.bodies[0].r
					const level = [
						[0, 0],
						[r, 0],
						[-r, 0],
						[0, r],
						[0, -r],
					].every(
						([ox, oz]) =>
							Math.abs(architecture.floor(to.x + ox, s.ground + 0.4, to.z + oz) - s.ground) < 0.12,
					)
					if (!m.to && level && canWalk(from, to)) m.to = { x: to.x - at.x, z: to.z - at.z }
				}
		} else if (m.to && (!wanted || d > reach + 4.5)) m.to = null
		// It goes in two small hops, and comes back the same way.
		const goal = m.to ?? { x: 0, z: 0 }
		if (!m.leg && Math.hypot(goal.x - m.x, goal.z - m.z) > 0.02)
			m.leg = { fx: m.x, fz: m.z, tx: goal.x, tz: goal.z, t: 0 }
		let hop = 0
		let squash = 0
		let k = 0
		if (m.leg) {
			m.leg.t += dt
			k = Math.min(1, m.leg.t / (m.leg.quick ? 0.22 : 0.6))
			const e = k * k * (3 - 2 * k)
			m.x = m.leg.fx + (m.leg.tx - m.leg.fx) * e
			m.z = m.leg.fz + (m.leg.tz - m.leg.fz) * e
			const up = Math.abs(Math.sin(2 * Math.PI * k))
			hop = up
			squash = Math.max(0, 1 - 5 * up)
			if (k >= 1) m.leg = null
		}
		if (!m.to && !m.leg && Math.hypot(m.x, m.z) < 0.02) {
			s.madeWay = null
			return null
		}
		return { x: at.x + m.x, z: at.z + m.z, hop, squash, k, going: !!m.leg }
	}

	// The creatures that wait in the World are not solid, so a throw is aimed at whatever stands far
	// behind them and lobbed to reach it, over their heads. Where your sight line crosses one of
	// them, bring the ball down to pass through the very place you looked. Beside or above him it
	// is left alone, and misses.
	function meetFigure(ball) {
		const p = sim.player
		const eye = { x: p.x, y: p.y + T.eye + bob(), z: p.z }
		let nearest = Infinity
		for (const s of starts) {
			if ((meeting && s === bird) || !s.figure.root.visible) continue
			const { x, z } = s.figure.root.position
			const m = s.madeWay
			const body = s.bodies[0]
			const dx = x - eye.x
			const dz = z - eye.z
			const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw)
			const aside = dx * Math.cos(yaw) - dz * Math.sin(yaw)
			if (ahead <= 0.5 || ahead >= nearest || Math.abs(aside) > body.r) continue
			const y = eye.y + ahead * Math.tan(pitch)
			const foot = s.ground + (s.figure.root.position.y - s.at.y)
			const height = y - foot
			const tall = body.top - body.y
			if (height < 0.1 || height > tall + 0.1) continue
			const at = { x: eye.x - ahead * Math.sin(yaw), y, z: eye.z - ahead * Math.cos(yaw) }
			if (!lineClear(eye, at)) continue
			const time = ((x - ball.x) * ball.vx + (z - ball.z) * ball.vz) / (ball.vx ** 2 + ball.vz ** 2)
			if (!(time > 0)) continue
			nearest = ahead
			const to = foot + Math.min(height, tall - 0.15)
			if (m && Math.hypot(m.x, m.z) > 0.3) {
				// Thrown at where it stepped aside to: it hops straight back to its place, and the
				// ball goes there to meet it, since that is where it answers a ball.
				m.to = null
				m.leg = { fx: m.x, fz: m.z, tx: 0, tz: 0, t: 0, quick: true }
				const speed = Math.hypot(ball.vx, ball.vz)
				const hx = s.at.x - ball.x
				const hz = s.at.z - ball.z
				const far = Math.hypot(hx, hz) || 1
				ball.vx = (speed * hx) / far
				ball.vz = (speed * hz) / far
				ball.vy = (to - ball.y) / (far / speed) + 0.5 * ball.gravity * (far / speed)
				continue
			}
			ball.vy = (to - ball.y) / time + 0.5 * ball.gravity * time
		}
	}

	// Where you look from, for whatever answers to being looked at.
	const sight = () => {
		const { x, y, z } = sim.player
		return { x, y: y + T.eye + bob(), z, yaw, pitch }
	}

	function throwBall(button = false) {
		if (!active || flying || swoop.active || rig.detached || closeEditor || challenging) return
		if (momo.asleep) return
		rightHeld = false
		// A can leaves its shelf and goes back to it with the same click that throws, and so does paint
		// leave a can.
		const shelved = mural.aimed(sight())
		if (shelved !== null) {
			if (shelved === graffiti.hand) graffiti.putBack()
			else graffiti.take(shelved)
			return
		}
		if (graffiti.press(button === true)) return
		sim.player.yaw = yaw
		sim.player.pitch = pitch
		mirrorEcho.beforeSim(sim)
		const did = sim.click(bob())
		// With your ball in his hands, he is the one to answer.
		if (did !== 'grab' || answersCall()) calling = null
		if (did === 'throw') {
			// Thrown into a socket at arm's length, the ball is seated before it ever flies.
			const ball = yourBall(sim.balls)
			flung = ball ? throwOf(ball) : null
			if (meeting && ball && !ball.toss && !ball.bounced) {
				const { x, y, z } = sim.player
				bird.heron.meet(ball, { x, y: y + T.eye + bob(), z }, yaw, pitch, lineClear)
			}
			if (ball && !ball.toss && !ball.bounced) meetFigure(ball)
		}
		mirrorEcho.afterSim(sim, 0, mirrorPortalOpen())
		tellFacts()
	}

	function stepCallHint(dt) {
		const p = sim.player
		// With a can out the right button is the sprayer's, so nobody is told it calls the ball.
		const away =
			p.held === null && graffiti.hand === null && !challenging && !swoop.active && !riding()
		astray = away ? astray + dt : 0
		const ball = yourBall(sim.balls)
		const flying = ball && !ball.bounced && Math.hypot(ball.vx, ball.vz) > 0.5
		const answers = locked() || touch.shown()
		if (
			calls >= HINT_LESSONS ||
			astray < HINT_AFTER ||
			flying ||
			ferry.holding ||
			channel.bears ||
			landing.bears ||
			calling ||
			!answers
		) {
			if (hinting !== null && !calling && !challenging) play.hand.beckon(false)
			return (hinting = null)
		}
		hinting = (hinting ?? 0) - dt
		if (hinting > 0) return
		hinting = HINT_EVERY
		play.hand.beckon(true, ball ? angle(yaw - Math.atan2(p.x - ball.x, p.z - ball.z)) : 0)
	}

	// A held call goes on until its release. Without the mouse a right-click can only answer
	// the ferryman or a creature.
	function beckonPress(canCall) {
		// A creature already answering isn't hurried or put off.
		if (challenging || swoop.active || momo.asleep) return
		if (graffiti.rinse()) return
		// An empty hand only ever beckons the ball. With the ball in it, the beckon is for the ferryman
		// or a creature, unless you look right away from the creature.
		if (sim.player.held !== null) {
			if (climbOn() || ferry.depart(sim.player) || takeMark()) return
			const { start, behind } = nearbyChallenger()
			if (start && !behind) {
				if (start === channeled && cleared.has(start.island.name)) return
				return challenge(start)
			}
		}
		if (!canCall) return
		rightHeld = true
		play.hand.beckon()
		if (answersCall()) return
		if (sim.player.held === null) calling ??= { left: T.beckonBeat }
	}

	// The beaten king lies beside you: he comes before anyone's Challenge.
	const mountable = () => active && !flying && !challenging && !swoop.active && sim.court.boards()
	function climbOn() {
		if (!mountable()) return false
		sim.court.board(sim.t)
		return true
	}

	// A folded lantern always has at least one peaceful way to open it.
	function ferryLead() {
		if (!bellOpened)
			return { at: authored.targets[bellTarget], hint: 'the bell by the ivory tower' }
		if (!littleUp) return { at: lodgeSpots.keeper, hint: 'the sleepers past the west bridge' }
		if (!reunited) return { at: authored.plates[cagePlate], hint: 'the captive at the Sluice' }
		return null
	}

	function paving() {
		return (
			roads?.waterfront &&
			active &&
			!flying &&
			!challenging &&
			!riding() &&
			!ferry.sailing &&
			onMark(sim.player)
		)
	}
	function takeMark() {
		const mark = paving()
		if (!mark || !allowed(mark.level)) return false
		const { x, y, z } = sim.player
		startRoom(roadRoom(mark, cleared, flags, { x, y, z, yaw, pitch }))
		return true
	}

	function answerInvitation() {
		if (momo.asleep) return rouse()
		if (swoop.active || climbOn()) return
		if (ferry.depart(sim.player) || takeMark()) return
		// Enter answers only the invitation that is showing. A creature behind your shoulders
		// shows none, so it is not challenged by a key pressed for something else.
		const { start, behind } = nearbyChallenger()
		if (start && !behind) challenge(start)
	}

	// The cans come out and go away only on a plain walk.
	const paints = () =>
		active && !flying && !closeEditor && !rig.detached && !challenging && !swoop.active
	const onWheel = (e) => {
		if (!graffiti.carried || !paints()) return
		e.preventDefault()
		graffiti.swap(e.deltaY)
	}
	const onDown = (e) => {
		if (closeEditor || touch.answered()) return
		if (!active && e.button === 0) return confirmCard(true)
		if (rig.detached || flying) return
		if (e.button === 2 && active) return beckonPress(locked())
		if (e.button !== 0) return
		if (!locked() && canvas.requestPointerLock) {
			canvas.requestPointerLock()?.catch?.(() => {})
			// On the first walk, as after a pause, this click only takes the mouse.
			if (!throwOnCapture) return
		}
		throwBall(true)
	}
	// Whatever wakes you beside Momo does only that: a stick, a key or a finger still down has to be let go
	// before it counts again. Anything pressed after it counts at once.
	let pushSpent = false
	let wakingKey = null
	function rouse() {
		if (!momo.rouse()) return false
		pushSpent = true
		touch.drop()
		return true
	}
	// Any button of a gamepad, whether the walk has a use for it or not, and either stick. Start is for
	// the pause. Read in every frame, so a button held since before you fell asleep is no news.
	let padDown = []
	function padStirs() {
		const pad = app.input.pad()
		const was = padDown
		padDown = pad?.buttons ?? []
		return (
			padDown.some((down, i) => down && !was[i] && i !== 9) ||
			!!pad?.axes.some((push) => Math.abs(push) > 0.3)
		)
	}
	function look(across, down) {
		if (challenging?.posting || challenging?.room?.blown) return
		yaw -= across
		pitch = THREE.MathUtils.clamp(pitch - down, -1.35, Math.PI / 2 - 0.001)
	}
	const onMove = (e) => {
		if (!active || !locked() || momo.asleep) return
		look(e.movementX * T.look, e.movementY * T.look)
	}
	const onKey = (e) => {
		const altGrTilde = e.key === '~' && e.getModifierState('AltGraph')
		if (closeEditor || e.metaKey || ((e.ctrlKey || e.altKey) && !altGrTilde)) return
		if (
			e.target?.closest?.(
				'input, textarea, select, [contenteditable], button, summary, a[href], [role="button"]',
			)
		) {
			if (/^(Space|ShiftLeft|ShiftRight|Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code))
				e.stopPropagation()
			return
		}
		const horizontal = e.code === 'ArrowLeft' || e.code === 'ArrowRight'
		if (horizontal) e.stopPropagation()
		if (e.isComposing || e.defaultPrevented) return
		if (flying && e.code === 'Space') return rig.rise(e)
		if (active && e.code.startsWith('Arrow')) e.preventDefault()
		if (e.repeat) return
		if (
			roads &&
			active &&
			e.code === 'KeyH' &&
			!e.target?.closest?.('input,textarea,dialog,.tuner')
		)
			return goHome()
		if (!fromStudio && active && (e.code === 'Backquote' || e.key === '~')) {
			// The unshifted key belongs to the Tuner.
			if (!e.shiftKey && e.key !== '~') return
			if (e.target?.closest?.('dialog[open], .player-feedback, .tuner')) return
			e.preventDefault()
			e.stopPropagation()
			// Shift may already have started a dash by the time the tilde arrives.
			if (e.shiftKey) {
				app.input.consumeDash()
				if (!flying && !swoop.active && sim.player.dash > 0 && dashStart && footing(dashStart))
					settle(dashStart)
			}
			toggleDebugWalk()
		} else if (horizontal && active && !flying) {
			arrows.add(e.code)
			turnAge = 0
			if (arrows.size === 1) yaw += e.code === 'ArrowLeft' ? T.arrow.tap : -T.arrow.tap
		} else if (e.key === 'Enter') {
			if (!active) confirmCard(false)
			// A press meant to hurry the replay along mustn't start the next fight.
			else if (!flying && e.timeStamp - returnedAt >= T.resetGuard * 1000) answerInvitation()
		} else if (e.code === 'KeyC') {
			throwBall()
		} else if (e.code === 'KeyQ' && paints()) {
			graffiti.swap()
		} else if (e.code === 'KeyR' && active && swoop.active) {
			settle(swoop.ground)
		} else if (!fromStudio && !debugWalk) {
			return
		} else if (e.code === 'KeyE') {
			if (flying) toggleFly(false)
			openIslandEditor()
		} else if (e.code === 'KeyR') {
			// A last retry as the replay ends mustn't reset every door in the World.
			if (e.timeStamp - returnedAt < T.resetGuard * 1000) return
			restart()
			if (!active) resume()
		}
	}
	const onKeyUp = (e) => {
		if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
			arrows.delete(e.code)
			turnAge = 0
		}
	}
	const onBlur = () => {
		arrows.clear()
		turnAge = 0
		if (active) pause()
	}

	function tellFacts() {
		for (const fact of sim.facts) {
			if (fact.kind === 'land') lastLand = fact.t
			if (fact.kind === 'dash') dashStart = fact
			if (pot?.tell(fact)) saveProgress()
			keeper.tell(fact)
			rosca.tell(fact)
			momo.tell(fact)
			owl.tell(fact)
			for (const room of rooms) room.tell(fact)
			if (fact.kind === 'strike' && fact.target === bellTarget && fact.on && !bellOpened) {
				bellOpened = true
				found('bell')
				saveProgress()
			}
			if (
				memory &&
				fact.kind === 'strike' &&
				fact.target === glassBell &&
				fact.on !== glassLatched
			) {
				glassLatched = fact.on
				saveProgress()
			}
			if (memory && fact.kind === 'lever' && fact.lever === waterLever && fact.on !== waterOpen) {
				waterOpen = fact.on
				saveProgress()
			}
			play.tellHand(fact)
			keepStruck(fact)
			view.tellWorkshop(fact, sim.balls)
			view.tellPotterRoom(fact)
			sounds.play(fact, sim.player, { x: fact.x, z: fact.z })
			dial.tell(fact, sim)
		}
		sim.facts.length = 0
	}

	function stepWalk(dt) {
		const intent = app.intents.drain('local')
		const posting = !!challenging?.posting
		const led = posting || !!challenging?.room
		if (arrows.size === 1 && !posting) {
			const dir = arrows.has('ArrowLeft') ? 1 : -1
			const speed = T.arrow.speed * THREE.MathUtils.smoothstep(turnAge + dt / 2, 0, T.arrow.ramp)
			yaw += dir * speed * dt
			turnAge += dt
		}
		const pressed = (action) => intent.pressed.some((p) => p.action === action)
		const sailing = ferry.sailing || led
		const push = touch.move ?? intent.move
		// A thumb or a stick lets go by resting a moment: a pad reads as still while its skip button is down.
		// A held key repeats, so only a fresh press ends it (controlWalk).
		const resting = !push.x && !push.z
		rested = resting ? rested + dt : 0
		if (rested > 0.3 && (touch.using || app.input.activeDevice() === 'gamepad')) heldOver = false
		const dozing = momo.asleep
		// A thumb that lay on the stick before you slept wakes you when it pushes.
		if (dozing && !resting) rouse()
		if (resting) pushSpent = false
		const input = {
			move: sailing || heldOver || pushSpent || dozing ? { x: 0, z: 0 } : push,
			jump: !sailing && !dozing && pressed('jump'),
			dash: !sailing && !dozing && pressed('dash'),
			yaw,
			pitch,
		}
		if (riding()) {
			;({ yaw, pitch } = reins(sim.king, { yaw, pitch }, input.move, dt))
			Object.assign(input, { yaw, pitch })
			sim.player.yaw = yaw
			sim.player.pitch = pitch
		}
		// While you fall and swoop, the player already stands where the wind will put you down.
		const falling = swoop.active
		if (falling) {
			// A gamepad has no jump out here, so its dash calls the wind.
			const called = input.jump || (input.dash && app.input.activeDevice() === 'gamepad')
			const look = swoop.step(dt, { ...input, jump: called })
			if (look.down) settle(swoop.ground)
			else ({ yaw, pitch } = look)
			Object.assign(input, {
				move: { x: 0, z: 0 },
				jump: false,
				dash: false,
				yaw,
				pitch,
			})
		}
		const p = sim.player
		// Keep a fresh jump on the way down until we know whether there's a ledge below.
		// The pad's dash still propels you here, so it mustn't also call the wind.
		calledWind = !p.grounded && p.vy <= 0 && !riding() && (calledWind || input.jump)
		if (!sailing && !riding() && !falling && !challenging)
			input.move = copycat.stride(input.move, p, yaw, Math.min(dt, 1 / 30))
		const { x: side, z: ahead } = input.move
		const wish = {
			x: side * Math.cos(yaw) + ahead * Math.sin(yaw),
			z: ahead * Math.cos(yaw) - side * Math.sin(yaw),
		}
		heading = wish
		ferry.step(held ? 0 : dt, p, wish)
		// Barquero whistles for the quay and the beaten Aqueduct jar answers with a hop, once it's in sight.
		if (ferry.hailed() && !beckon) {
			const aqueduct = starts.find((s) => s.island.level === 2)
			if (aqueduct && cleared.has(aqueduct.island.name))
				beckon = {
					start: aqueduct,
					age: BECKON_POINT + 0.6,
					seen: null,
					until: BECKON_POINT + 9,
				}
		}
		const beforeX = p.x,
			beforeZ = p.z
		berths.settle()
		let left = Math.min(dt, 1 / 30)
		let first = true
		while (left > 1e-6) {
			const sub = Math.min(left, 1 / 120)
			const foot = p.y
			const stood = { x: p.x, z: p.z }
			mirrorEcho.beforeSim(sim)
			if (!riding() && !falling && !ferry.sailing) seesaw.step(p, sub)
			sim.step(sub, first ? input : { ...input, jump: false, dash: false })
			if (!riding() && !falling && !ferry.sailing)
				berths.step(p, stood, sub, wish, led ? challenging.start : null)
			if (!riding() && !falling && heronLeads() && !mirrorPortalOpen())
				glassSlide(p, stood, sub, wish)
			mirrorEcho.afterSim(sim, sub, mirrorPortalOpen())
			if (flung) feelThrow()
			if (view.watchCrown(sim.balls, elapsed)) sim.court.offer(yourBall(sim.balls), sim.t)
			washing.watch(sim.balls)
			keeper.ball(sim)
			seesaw.ball(sim)
			dream.step(sim, sub)
			ippo.ball(sim)
			lizard?.ball(sim)
			owl.ball(sim, sub)
			ferry.skim(sim, sub)
			dial.hold(sim, Math.hypot(input.move.x, input.move.z) > 0.01 || input.jump || input.dash)
			if (p.grounded) stairOffset = THREE.MathUtils.clamp(stairOffset + foot - p.y, -0.4, 0.4)
			left -= sub
			first = false
		}
		stairOffset *= Math.exp(-16 * dt)
		// A NaN here would stay forever and put the eye, and the water sounds, at NaN.
		if (!Number.isFinite(stairOffset)) stairOffset = 0
		if (!riding()) slowSun.walk(beforeX - east, beforeZ, east ? { x: p.x - east, z: p.z } : p)
		tellFacts()
		if (p.grounded) {
			walked += Math.hypot(p.x - beforeX, p.z - beforeZ)
			const settled = !falling && !ferry.sailing && p.y > fallY + 2
			if (settled && safe.remember(p, yaw, pitch)) {
				swoop.stand(p)
				// By the Aqueduct's south bank the kiln is well out of sight.
				if (p.z < aqueductOffset.z + 12 && kilnOpen && pot?.fire(aqueductOffset)) saveProgress()
			}
		}
		for (const spot of portalSpots)
			if (!riding() && !falling && !earned[spot.flag] && earns(spot, p)) {
				earned[spot.flag] = true
				saveProgress()
			}
		const ground = !riding() && swoop.falls(p, input.move, yaw, safe.at)
		if (ground) {
			count('world.fall')
			const over = { ...p }
			const back = leaptAtHeron(safe.at, p)
				? places.heronLeap.to
				: (upTowerStair(safe.at) ??
					backOnWestGlass(safe.at) ??
					backOnWestBridge(safe.at, p, cleared.has('island-level-3')) ??
					backOnRaceBridge(safe.at, p, race) ??
					backOnPorch(safe.at, p) ??
					upLasagna(lasagnaStones, ground))
			if (back) Object.assign(ground, back)
			const look = { yaw, pitch }
			cancelBeckon()
			settle(ground)
			swoop.begin(over, { ...safe.at }, calledWind)
			;({ yaw, pitch } = look)
		}
		if (sailing && !ferry.sailing) saveProgress()
	}

	function upTowerStair({ x, y, z }) {
		const { x0, x1, z0, z1, landings, top } = places.towerStair
		if (x < x0 || x > x1 || z < z0 || z > z1 || y > top) return null
		return landings.findLast(({ from }) => y > from)?.to
	}

	// Once Level 6 is won you know the way, and a leap for the Glass Steps ends where it began.
	function backOnWestGlass({ x, y, z }) {
		const { from, to } = places.westGlassFall
		if (cleared.has('island-level-6') || y < from.low || y > from.high) return null
		return x > from.x0 && x < from.x1 && z > from.z0 && z < from.z1 ? to : null
	}

	// Only a leap from the Aqueduct's tower stair, out between the two Glasses, counts.
	function leaptAtHeron(stood, at) {
		const { from, over } = places.heronLeap
		const inside = (box, { x, z }) => x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1
		return stood.y > from.high && inside(from, stood) && inside(over, at)
	}

	function currentSlice() {
		const p = sim.player
		return mirrorEcho.hideHeld({
			...sim.frame(),
			bob: bob(),
			velocity: { vx: p.vx, vy: p.vy, vz: p.vz },
			grounded: p.grounded,
			jumping: p.jumping,
			landAge: sim.t - lastLand,
			effects: struckEffects(),
			...(swoop.active ? { swoop: swoop.view(yaw, pitch) } : {}),
		})
	}

	function presentWalk({ dt }) {
		if (!drawn) return
		if (active) elapsed += dt
		const walking = active && !flying && !closeEditor
		// Keys and fingers wake you in controlWalk.
		if (padStirs() && walking && momo.asleep) rouse()
		if (walking) stepWalk(dt)
		else swoop.hush()
		markWays?.(sim.player, walking ? dt : 0)
		view.setTime(elapsed, dt, walking ? sim.player : null)
		if (active) slowSun.step(dt)
		nightfall.step(active ? dt : 0)
		let doorway
		// A Challenge stops the walk. Until it begins, its greeting counts as part of the fight.
		for (const room of rooms) room.draw(active ? dt : 0, sim.player, sim, !!challenging)
		if (walking && !challenging && !swoop.active && !ferry.sailing && !riding()) {
			const gate = roads?.near(sim.player)
			if (gate) {
				const down = gate === roads.below
				const d = (sim.player.z - gate.z) * (down ? -1 : 1)
				if (d < 1.1 && (down ? heading.z : -heading.z) > 0.3) {
					if (down) return switchArcade()
					if (allowed(gate.level)) return enterRoad(gate)
				}
				doorway = gate
			}
			for (const room of rooms) {
				const door = room.cross(sim.player)
				// These doors answer a step, not Enter. Name only the one straight ahead.
				const p = sim.player
				if (
					p.grounded &&
					Math.abs(room.way.y - p.y) < 0.45 &&
					fromDoor(room, p) < 4 &&
					facesDoor(room, { x: p.x, z: p.z, yaw }) &&
					room.open?.() !== false &&
					!(cameOut?.room === room && cameOut.facing)
				)
					doorway = room
				if (cameOut?.room === room && clearOf(room)) cameOut = null
				if (door === 'enter') {
					if (allowed(room.level) && walksInto(room)) return startRoom(room)
					continue
				}
				if (door) {
					cameOut = null
					settle(door)
					saveProgress()
				}
			}
		}
		hud.setEdit(Boolean(currentIsland()) && !flying && !closeEditor)
		stepCallHint(walking ? dt : 0)
		const { start: nearby, behind } = nearbyChallenger()
		const led = challenging?.posting || challenging?.room
		if (
			challenging &&
			!challenging.struck &&
			!challenging.hit &&
			!led &&
			nearby !== challenging.start
		)
			challenging = null
		const resumes = active && !flying && !closeEditor && !round
		if (
			channel.step(resumes ? dt : 0, sim.player, challenging?.start === channeled, !!challenging) &&
			!challenging
		)
			eager ??= { start: channeled, age: 0, hit: true }
		if (
			landing.step(resumes ? dt : 0, sim.player, challenging?.start === landed, !!challenging) &&
			!challenging
		)
			eager ??= { start: landed, age: 0, hit: true }
		after(resumes && !swoop.active ? dt : 0, sim, !!challenging || !!eager?.hit, challenging?.start)
		if (eager && walking) eager.age += dt
		if (eager?.hit) {
			// Hit from where no fight can open, it goes on asking, and the fight starts by itself
			// as soon as you stand where it can: no second throw.
			const s = eager.start
			const p = sim.player
			if (
				!allowed(s.island.level) ||
				cleared.has(s.island.name) ||
				Math.hypot(p.x - s.at.x, p.z - s.at.z) > 70
			)
				eager = null
			else if (!challenging && active && !flying && !swoop.active && p.grounded && hears(s)) {
				eager = null
				challenge(s)
				challenging.hit = true
			}
		} else if (eager && (nearby === eager.start || eager.age > 2 * EAGER)) eager = null
		const passage = active && !flying && !swoop.active && ferry.invite(sim.player)
		// An empty hand's right-click calls the ball and a can's throws water, so only Enter is offered then.
		const keys = sim.player.held === null || graffiti.hand !== null ? 'enter' : 'all'
		const mark = paving()
		if (mountable()) hud.invite('Climb on', keys)
		else if (mark && allowed(mark.level)) hud.invite(fightName(mark.level), keys)
		else if (passage) hud.invite(passage, keys)
		else if (active && !flying && !swoop.active && !challenging && ferry.hint)
			hud.invite(`A new victory can light a lantern. So can ${ferry.hint}.`)
		else if (challenging?.nod != null) hud.invite('Challenge accepted')
		else if (doorway)
			hud.invite(doorway === roads?.below ? 'World below' : fightName(doorway.level))
		else if (walking && !nearby && sim.king?.mode === 'gloat') hud.invite(fightName(20))
		else if (roads && nearby && !behind && !challenging)
			hud.invite(fightName(nearby.island.level), allowed(nearby.island.level) ? 'enter' : 'none')
		else {
			const offer =
				nearby &&
				!behind &&
				!challenging &&
				`Challenge ${levelName(nearby.island.level)}${cleared.has(nearby.island.name) ? ' again' : ''}`
			// A picture of a mouse beside a creature reads as "click", and a click throws the ball
			// at it. The right button still beckons; only Enter is shown.
			hud.invite(offer, offer ? 'enter' : keys, hinting !== null && !touch.shown())
		}
		stepBeckon(dt, nearby)
		// A resting creature is the invitation: in reach it turns to face you and rises a little.
		for (const s of starts) {
			const { figure, at, scale, rest } = s
			const p = sim.player
			const posting = challenging?.start === s ? challenging.posting : null
			if (s === bird) roam(active && !flying && !closeEditor && !round ? dt : 0)
			const room = !posting && makesRoom(s, active && !flying ? dt : 0)
			const stands = posting?.figure ?? room ?? at
			if (posting) {
				figure.root.position.x = stands.x
				figure.root.position.z = stands.z
				s.gait?.(2.4 * posting.trip * stands.u, stands.u < 1, stands.u)
				s.astray = true
			} else if (room) {
				figure.root.position.x = room.x
				figure.root.position.z = room.z
				// A Snapper has feet for it.
				// A Snapper keeps his mouth shut going by, there and back. Gabán steps as he did.
				// For as long as he is out of his place, not only while his feet move.
				if (s.gait && !s.steps) s.gait(room.going ? 2 * Math.PI * room.k : 0, true)
				else if (room.going) s.gait?.(2 * Math.PI * room.k, false)
				s.astray = true
			} else if (s.astray) {
				figure.root.position.x = at.x
				figure.root.position.z = at.z
				s.gait?.(0)
				s.astray = false
			}
			const distance = Math.hypot(p.x - stands.x, p.z - stands.z)
			const absent = s.heron && heronLeads()
			figure.root.visible = !closeEditor && !absent && distance > scale * 0.6
			// A hop or a step across the challenge line isn't a second visit.
			if (s === nearby && cleared.has(s.island.name)) s.bowAge ??= 0
			if (s.bowAge === 1 && distance > scale + T.challengeReach + 1.5) s.bowAge = null
			const called = beckon?.start === s && beckon.seen !== null
			// Rematches stay open: step up to it and it turns back to you.
			const pointing =
				beckon?.yard === s &&
				beckon.seen === null &&
				beckon.age > BECKON_POINT &&
				s !== nearby &&
				(s.bowAge === null || s.bowAge >= 1)
			const waiting = eager?.start === s
			const answering = challenging?.start === s
			const heed =
				s.bowAge !== null ||
				s === nearby ||
				called ||
				waiting ||
				answering ||
				s.heron?.busy ||
				gabans.minds(s) ||
				puffers.minds(s) ||
				inReach(s)
			const k = 1 - Math.exp(-dt * 5)
			s.heed += ((heed ? 1 : 0) - s.heed) * k
			s.point = (s.point ?? 0) + ((pointing ? 1 : 0) - (s.point ?? 0)) * k
			const far = pointing && beckon.start.at
			const want = far
				? Math.atan2(far.x - at.x, far.z - at.z)
				: // A Heron going to his post does not look back until he is there, nor Gabán until he nearly is.
					posting && stands.u < (s.heron ? 1 : s.ahead) && posting.heading !== undefined
					? posting.heading
					: s.running
						? s.running.heading
						: heed
							? Math.atan2(p.x - stands.x, p.z - stands.z)
							: // He is on the skyline from West Glass, over a drop. Until you know the way he looks elsewhere.
								s.heron && !cleared.has('island-level-6')
								? rest + Math.PI
								: rest
			let turn = want - figure.root.rotation.y
			turn = Math.atan2(Math.sin(turn), Math.cos(turn))
			figure.root.rotation.y += turn * k
			const nodAge = answering ? challenging.nod : null
			const nod = nodAge === null ? 0 : Math.sin(Math.PI * Math.min(nodAge / 0.36, 1))
			figure.root.rotation.x = 0.2 * nod + 0.24 * s.point
			// The hop lands as its belly rings.
			const hopAge = called ? beckon.seen - BECKON_HOP + 0.42 : -1
			let hop = hopAge > 0 && hopAge < 0.42 ? Math.sin((Math.PI * hopAge) / 0.42) : 0
			if (waiting && eager.hit)
				// A Puffer is small and may be a whole bridge away, so he hops higher than she does.
				// Three hops and a breath, over and over, until you come.
				hop =
					(elapsed % 2.4 < 3 * EAGER_HOP ? 2 : 0) *
					Math.abs(Math.sin((Math.PI * (elapsed % 2.4)) / EAGER_HOP))
			else if (waiting && eager.age < EAGER)
				hop = 0.6 * Math.abs(Math.sin((Math.PI * eager.age) / EAGER_HOP))
			// Up to knock the ball off its line, down again to be under it.
			if (answering && challenging.skimmed && challenging.age < SKIM.hop)
				hop = 0.8 * Math.sin((Math.PI * challenging.age) / SKIM.hop)
			// A Snapper has feet of its own. The rest go by hops, a stride and a half apiece.
			// Over a low wall they rise once and come down beyond it.
			let aloft = 0
			if (posting?.rise) {
				const u = stands.u
				aloft = posting.rise * smoother(u / 0.12) * smoother((1 - u) / 0.12)
			} else if (posting && !s.gait && !s.heron)
				hop = 0.5 * Math.abs(Math.sin(Math.PI * Math.round(posting.trip / 1.5) * stands.u))
			else if (answering && challenging.room && (!challenging.room.blown || challenging.room.ring))
				hop = 0.5 * Math.sin(Math.PI * challenging.room.k)
			// Making room: small hops, smaller still for Gabán, who steps, and none for one with feet.
			if (room && !s.gait) hop = Math.max(hop, (s.steps ? 0.18 : 0.42) * room.hop)
			figure.root.position.y = at.y + scale * (0.06 * s.heed - 0.04 * nod + 0.55 * hop) + aloft
			// And a little squash as it lands.
			if (room?.going && !s.gait) {
				s.tall ??= figure.root.scale.y
				figure.root.scale.y = s.tall * (1 - 0.1 * room.squash)
			} else if (s.tall !== undefined) {
				figure.root.scale.y = s.tall
				s.tall = undefined
			}
			const blow =
				answering && challenging.room?.blown && !challenging.room.ring && challenging.room
			if (blow || s.puffed) {
				// A deep breath, held at its fullest, then out: she shrinks as you go.
				const full = blow ? smoother(blow.swell) * (1 - smoother(blow.k * 3)) : 0
				const spent = blow ? Math.sin(Math.PI * Math.min(1, blow.k * 1.2)) : 0
				const wide = 1 + 0.2 * full - 0.07 * spent
				figure.root.scale.set(scale * wide, scale * (1 + 0.1 * full - 0.1 * spent), scale * wide)
				figure.root.rotation.x += 0.22 * spent - 0.16 * full
				s.puffed = !!blow
			}
			if (s.bowAge !== null && s.bowAge < 1) {
				// Meet the player's eye, bow, hold, then rise. A beckon cuts the courtesy short.
				if (nodAge !== null) s.bowAge = 1
				else if (active && !flying) s.bowAge = Math.min(1, s.bowAge + dt * (answering ? 2 : 1))
				const down = THREE.MathUtils.smoothstep(s.bowAge, 0.12, 0.4)
				const up = THREE.MathUtils.smoothstep(s.bowAge, 0.58, 1)
				// His bow would open his mouth again as he goes by, so it waits until he is home.
				if (!(room && s.gait && !s.steps)) s.bow(down - up)
			}
			s.heron?.step(
				active && !flying && !closeEditor && !absent ? dt : 0,
				sim,
				view.inkBall,
				(answering && !s.heron.ducking) || (s.bowAge !== null && s.bowAge < 1),
				lineClear,
				(ball) => hitResting(s, ball),
			)
			if (posting && s.heron) {
				const calls = posting.age - posting.dur
				if (stands.u < 1) s.heron.walk(1.5 * posting.trip * stands.u)
				else if (calls > 0 && !cleared.has(s.island.name)) s.heron.hail(calls)
				else s.heron.reset()
			} else if (s.heron && s.running && !challenging) s.heron.walk(s.running.stride)
		}
		homecoming(
			active && !flying && !closeEditor ? dt : 0,
			sim,
			app.camera.view,
			challenging && awayFrom(challenging.start) && !(challenging.room?.k > 0.4)
				? null
				: challenging?.start,
			beckon?.seen === null ? beckon.yard : null,
		)
		if (!closeEditor)
			fetching(active && !flying ? dt : 0, sim, calling && calling.left, challenging?.start)
		if (!closeEditor) snappers(active && !flying ? dt : 0, sim)
		if (!closeEditor) landing.carry(sim)
		if (!closeEditor)
			pipe(active && !flying ? dt : 0, sim, challenging?.start, ferry.homeward !== null)
		flyer(
			active && !flying && !closeEditor ? dt : 0,
			sim,
			challenging !== null || ferry.sailing || swoop.active,
			nido.perch(),
		)
		rail(ferry.homeward, sim.player)
		let slice = currentSlice()
		keeper.shake(slice.devices, lodgeDoor)
		camera = rig.evaluate(slice, {
			sim,
			realDt: active ? dt : 0,
			inspecting: active && flying,
		})
		if (flying || closeEditor) momo.away()
		momo(walking ? dt : 0, sim, {
			can: graffiti.hand,
			busy:
				!!challenging ||
				!!calling ||
				!!eager ||
				rightHeld ||
				rig.detached ||
				ferry.sailing ||
				ferry.holding ||
				swoop.active ||
				channel.bears ||
				landing.bears ||
				riding(),
		})
		camera = momo.lens(camera)
		app.camera.update(0)
		view.skyAt(camera.eye)

		// Both eyes see the current balls and doors. Only the near eye sees the glove.
		const catchable =
			active && !flying && !swoop.active && !closeEditor ? sim.catchable(bob()) : null
		play.draw(slice, {
			cameraState: camera,
			preview: true,
			catchable: camera.lockedPov ? (catchable?.id ?? null) : null,
		})
		mirrorEcho.draw(active && !flying && !closeEditor ? dt : 0)
		view.drawDrain(slice.devices)
		const arrival = portals.update(dt, app.camera.view, sim.player, bob())
		if (riding()) portals.syncAll(sim.player, bob())
		else if (arrival && active && !flying) {
			dream.away(sim)
			const p = sim.player
			const floorY = architecture.floor(arrival.foot.x, arrival.foot.y + 0.5, arrival.foot.z)
			p.x = arrival.foot.x
			p.y = Number.isFinite(floorY) ? Math.max(arrival.foot.y, floorY) : arrival.foot.y
			p.z = arrival.foot.z
			p.vx = arrival.vx
			p.vz = arrival.vz
			p.dashX = arrival.dashX
			p.dashZ = arrival.dashZ
			yaw = p.yaw = arrival.yaw
			pitch = p.pitch = arrival.pitch
			stairOffset = 0
			portals.syncAll(p, bob())
			slice = currentSlice()
			camera = rig.evaluate(slice, { sim, realDt: 0 })
			app.camera.update(0)
			view.skyAt(camera.eye)
		}

		if (active)
			moonflowers.draw(
				east ? camera.eye.clone().setX(camera.eye.x - east) : camera.eye,
				east ? { ...sim.player, x: sim.player.x - east } : sim.player,
				dt,
			)
		if (walking) pot?.draw(dt, camera.eye)
		play.hand.rig.visible = active && !flying && camera.showHand
		const bonked = mirrorEcho.takeBonk()
		if (play.hand.rig.visible) {
			if (bonked) play.hand.bonk()
			// Only the drawing lets go. A loose ball returning during the nod stays out of sight.
			if (challenging?.nod != null) {
				slice.held = challenging.offered
				slice.dropAge = challenging.nod
			}
			// With a can in it the glove closes as it does round the ball, wherever the ball is.
			if (graffiti.hand !== null) slice.held ??= -1
			play.stepLiveHand(slice, camera, dt, rightHeld)
			graffiti.dress(play.hand)
			play.hand.rig.translateY(-keeper.tug.lowers(dt))
		}
		if (active) water(camera)
		if (active && !flying && !closeEditor) toll(camera, dt, !!sim.deviceState().targets[bellTarget])
		bell(active && !flying && !closeEditor ? dt : 0, sim.player, active ? camera : null, sim.balls)
		// Your view follows the bend of her back while her laugh carries you.
		yaw +=
			lasagna(
				active && !flying && !closeEditor ? dt : 0,
				sim.player,
				active ? camera : null,
				sim.balls,
				challenging ? null : swoop,
			) || 0
		rosca(
			active && !flying && !closeEditor ? dt : 0,
			sim.player,
			active ? camera : null,
			!!challenging || swoop.active,
		)
		twins(active && !flying && !closeEditor ? dt : 0, sim.player, active ? camera : null, sim.balls)
		yaw += leader(
			active && !flying && !closeEditor && !swoop.active ? dt : 0,
			sim,
			!closeEditor && heronLeads(),
			!challenging && !rig.detached && !arrows.size,
			view.inkBall,
			app.camera.view,
		)
		yaw += channel.follow(
			active && !flying && !closeEditor && !swoop.active ? dt : 0,
			sim.player,
			!challenging && !rig.detached && !arrows.size,
		)
		yaw += landing.follow(
			active && !flying && !closeEditor && !swoop.active ? dt : 0,
			sim.player,
			!challenging && !rig.detached && !arrows.size,
		)
		copycat(
			active && !flying && !closeEditor ? dt : 0,
			sim,
			active ? camera : null,
			challenging?.start,
			{
				visible: active && !flying && !closeEditor && !challenging,
				keyboard: !touch.using && app.input.activeDevice() !== 'gamepad',
			},
		)
		if (!closeEditor) gabans(active && !flying ? dt : 0, sim, challenging?.start)
		// While he hops for you he has no breath to hold.
		if (!closeEditor)
			puffers(active && !flying ? dt : 0, sim, camera, (challenging ?? eager)?.start, !!challenging)
		if (!closeEditor)
			showing(
				active && !flying ? dt : 0,
				sim,
				// Without a post it hops back to its ring, once you are out of its way.
				challenging && awayFrom(challenging.start) && !(challenging.room?.k > 0.4)
					? null
					: challenging?.start,
			)
		washing.update(active ? dt : 0, sim.player, !walking || !!challenging || swoop.active)
		const noPaint = !walking || !!challenging || swoop.active || ferry.sailing || riding()
		graffiti.update(active ? dt : 0, sight(), noPaint)
		mural.update(active ? dt : 0, sight(), sim.player, graffiti.hand, noPaint)
		const loose = challenging ? null : yourBall(sim.balls)
		for (const seat of [chair, loft])
			seat(
				active && !flying && !closeEditor ? dt : 0,
				sim.player,
				slice.balls,
				active ? camera : null,
				loose,
			)
		keeper(active && !flying && !closeEditor ? dt : 0, sim, active ? camera : null, landing.waits)
		seesaw.draw(walking ? dt : 0, sim.player)
		skim(walking ? dt : 0, sim, !!challenging || ferry.sailing || swoop.active)
		ippo.update(walking ? dt : 0, sim.player)
		lizard?.(walking ? dt : 0, sim.player, !!challenging)
		pennants.flutter(walking ? dt : 0)
		owl(walking ? dt : 0, sim, !!challenging || ferry.sailing || swoop.active)
		eachChair((c) =>
			c(
				active && !flying && !closeEditor ? dt : 0,
				sim.player,
				slice.balls,
				active ? camera : null,
				loose,
			),
		)
		captive(active && !flying && !closeEditor ? dt : 0, sim.player, active ? camera : null)
		if (sim.deviceState().plates[cagePlate] && captive.release()) {
			reunited = true
			memory?.remember({ reunited, lanterns: ferry.lanterns })
		}
		statue.step(
			active && !flying && !closeEditor ? dt : 0,
			sim.player,
			camera,
			app.camera.view.aspect,
			sim.deviceSolids,
		)
		// A region's score follows where you stand, a few times a second; pause leaves the music alone.
		if (active && !closeEditor && !round && (regionClock += dt) >= 0.25) {
			const p = sim.player
			const here = p.grounded ? nearestIsland(archipelago, p) : null
			if (here) setPlace(here.name, moonlight.amount >= 0.5)
			regionMusic.tick(regionClock, here)
			regionClock = 0
		}
		hud.update({
			cameraDragging: rig.dragging,
			title: active ? null : arcade ? 'Arcade' : roads ? nearestPlace(sim.player) : 'Archipelago',
			action: active ? null : 'Resume',
			knocked: false,
			impact: false,
			aim: sim.leverInReach(bob()) !== undefined || catchable || mural.offers ? 'catch' : 'idle',
			replay: false,
			canPause: active && !locked(),
			waiting: !active,
			hideCross: !camera.lockedPov || swoop.active,
		})
		touch.frame(
			sim.leverInReach(bob()) !== undefined || catchable || mural.offers
				? 'catch'
				: sim.player.held !== null
					? 'held'
					: 'idle',
			hinting !== null,
			paints() ? graffiti.next : null,
		)
		if (challenging) {
			// Read the real glove: the nod starts as the last beckon runs out, the fight once the
			// hand is down. Without a glove in view, the beat stands in for it.
			const c = challenging
			const hand = play.hand
			const shown = hand.rig.visible
			c.age += dt
			if (c.posting) {
				if (active && !flying) stepPost(c, dt)
			} else if (c.struck) {
				c.nod += dt
				keepBall(c)
			} else if (c.nod !== null) c.nod += dt
			else if (shown ? hand.snapshot().owed < 0.12 : c.age >= T.beckonBeat) {
				c.nod = 0
				c.offered = sim.player.held
			}
			const ring = awayFrom(c.start)
			if ((c.nod !== null || ring) && !c.start.post && !c.room && sim.player.grounded) {
				// A throw only asks for room at arm's length. From elsewhere she hops until you come.
				const asks = c.struck ? crowded(c.start) && !behindBack(c.start) : c.hit || inReach(c.start)
				const far = c.start.island.level === 1 && !behindBack(c.start) && (c.struck || asks)
				const back = far && stage(c.start)
				const to = !back && asks && openingSpot(c.start)
				if (back) c.room = blownBack({ ...back, ring })
				else if (to && (to !== HERE || ring))
					c.room = giveRoom(
						to === HERE ? { x: sim.player.x, y: sim.player.y, z: sim.player.z } : to,
						ring,
					)
			}
			if (c.room && active && !flying) stepRoom(c.room, dt)
			const ready = !c.room || (c.room.k >= 1 && inRing(c.room, c.start))
			if (c.struck && ready && c.age >= (c.skimmed ? SKIM.taken : TAKEN)) answerThrow(c)
			if (
				!c.posting &&
				!c.struck &&
				ready &&
				(!c.hit || sim.player.grounded) &&
				// One that has a post to go to sets off while your fingers still curl.
				(c.start.post && c.age >= 0.45
					? true
					: shown
						? !hand.animating()
						: c.age >= 2 * T.beckonBeat)
			) {
				// A portal can move the player after the prompt was drawn. Never search for
				// a different place to stand.
				if (!c.room && nearbyChallenger().start !== c.start && !(c.hit && hears(c.start))) {
					cancelBeckon()
					if (c.hit) eager = { start: c.start, age: 0, hit: true }
				} else if (c.start.post) {
					if (c.nod === null) {
						c.nod = 0
						c.offered = sim.player.held
					}
					c.posting = takePost(c.start)
				} else {
					startIslandRound(c.start)
					// However you leave the fight, the ball you hit him with is back in your hand.
					if (c.hit) sim.callHome()
				}
			}
		}
		const free = active && !flying && !closeEditor && !round && !challenging
		const met = free && !swoop.active && !ferry.sailing && sim.court.fight()
		if (met && allowed(20)) startKingRound(met)
		if (round) return
		if (calling && (calling.left -= dt) <= 0) {
			calling = null
			const home = sim.callHome()
			// A ball that rolled home by itself while the fingers curled was called all the same.
			if (calls < HINT_LESSONS && (home || sim.player.held !== null)) {
				calls++
				memory?.remember({ called: calls })
			}
			if (home) {
				mirrorEcho.afterSim(sim, 0, mirrorPortalOpen())
				tellFacts()
			}
		}
	}

	// Only the current owner has input listeners, a HUD, a camera and a debug registration.
	// The walk itself (including doors, bells and the current) outlives each round.
	function controlWalk(scope) {
		// Leaving for Home or waking a fight ends this scope. The round never owns a bookmark.
		scope.signal.addEventListener('abort', () => copycat.hide(), { once: true })
		scope.signal.addEventListener('abort', saveProgress, { once: true })
		window.addEventListener('pagehide', saveProgress, { signal: scope.signal })
		rig = createCamera(canvas, scope.signal, () => null, architecture.floors[0])
		hud = createHud(scope.signal, {
			onBack: back,
			onConfirm: confirmCard,
			onPause: pause,
			debugWalk,
			onEdit: fromStudio || debugWalk ? openIslandEditor : null,
			editLabel: 'Edit island',
			onFly: fromStudio || debugWalk ? toggleFly : null,
			onPlace: copyLocation,
			worldMap: roads?.waterfront ? () => mural.sheet(sim.player) : null,
			returnToAqueduct: !!roads,
			arcade,
			onArcade: memory && roads?.waterfront && !debugWalk ? switchArcade : null,
			onAnswer: () => {
				if (touch.using && active && !flying && !closeEditor) answerInvitation()
			},
			sounds,
		})
		touch.own(scope.signal, {
			live: () => active && !flying && !closeEditor,
			look(across, down) {
				if (momo.asleep) rouse()
				else look(across, down)
			},
			act: throwBall,
			beckon: () => beckonPress(true),
			swap: () => paints() && graffiti.swap(),
			release: () => {
				rightHeld = false
				graffiti.rinsed()
			},
			pause,
		})
		hud.setEdit(false)
		palette.lens = hud.lens
		app.setPalette(palette)
		mouseCaptured = locked()
		camera = rig.evaluate(currentSlice(), { sim, realDt: 0 })
		scope.camera.frame(() => camera)
		scope.system('present', presentWalk)
		scope.intents.suspend(() => !active)
		// Asleep beside Momo, whatever you press wakes you, and that is all it does. Pause and the buttons
		// of the page still answer.
		for (const kind of ['keydown', 'pointerdown', 'mousedown', 'wheel'])
			window.addEventListener(
				kind,
				(e) => {
					if (!active || e.ctrlKey || e.metaKey || e.altKey) return
					const key = kind === 'keydown'
					// The key that woke you goes on repeating until you let it go.
					const stale = key && e.repeat && e.code === wakingKey
					if (!momo.asleep && !stale) return
					if (key && (e.code === 'Escape' || e.target.closest?.('input, textarea, select, dialog')))
						return
					if (!key && e.target !== canvas && !e.target.closest?.('.touch-controls')) return
					const woke = !stale && rouse()
					if (woke) wakingKey = key ? e.code : null
					// Already on your way up: a new step or a new finger is meant for the walk.
					else if (
						!stale &&
						(key
							? !e.repeat && /^(Key[WASD]|Arrow(Up|Down))$/.test(e.code)
							: e.pointerType === 'touch' && e.target === canvas)
					)
						return
					// Refusing the press also keeps a finger from arriving again later as a mouse.
					e.preventDefault()
					e.stopImmediatePropagation()
				},
				{ capture: true, passive: false, signal: scope.signal },
			)
		window.addEventListener(
			'keydown',
			(e) => {
				if (!e.repeat && /^(Key[WASD]|Arrow)/.test(e.code)) heldOver = false
				if (
					!e.repeat &&
					active &&
					!flying &&
					!closeEditor &&
					!e.ctrlKey &&
					!e.metaKey &&
					!e.altKey &&
					(e.code === 'KeyA' || e.code === 'KeyD')
				)
					copycat.stroke(e.code)
			},
			{ capture: true, signal: scope.signal },
		)
		function onEscape() {
			if (active) pause()
			else hud.escape(true)
		}
		const nativeUnlock = captureEscape(scope.signal, () => !!closeEditor, onEscape)
		canvas.addEventListener('mousedown', onDown, { signal: scope.signal })
		canvas.addEventListener('wheel', onWheel, { passive: false, signal: scope.signal })
		canvas.addEventListener('pointercancel', cancelBeckon, {
			signal: scope.signal,
		})
		window.addEventListener(
			'mouseup',
			(e) => {
				if (e.button === 0) graffiti.release()
				if (e.button === 2) {
					rightHeld = false
					graffiti.rinsed()
				}
			},
			{ signal: scope.signal },
		)
		window.addEventListener('mousemove', onMove, { signal: scope.signal })
		// As on the numbered levels, catch turns before the window reads them as strafes.
		document.addEventListener('keydown', onKey, { signal: scope.signal })
		window.addEventListener('keyup', onKeyUp, {
			capture: true,
			signal: scope.signal,
		})
		window.addEventListener('blur', onBlur, { signal: scope.signal })
		document.addEventListener(
			'pointerlockchange',
			(e) => {
				const now = locked()
				if (now && (!active || flying)) return releaseMouse()
				if (mouseCaptured && !now && active) {
					nativeUnlock(e)
					pause()
				}
				mouseCaptured = now
				if (now) throwOnCapture = false
			},
			{ signal: scope.signal },
		)

		scope.debug.expose({
			screen: 'jars',
			// The feedback box asks where you are as it opens.
			place: whereAmI,
			jars: {
				debugWalk,
				get editing() {
					return !!closeEditor
				},
				get level() {
					return 0
				},
				get world() {
					return true
				},
				get sim() {
					return sim
				},
				get phase() {
					return 'walk'
				},
				...(params.has('debug') && { win: () => false }),
				// For checks: where each resting creature belongs and where its figure stands now.
				momo,
				get resting() {
					return starts.map((s) => ({
						level: s.island.level,
						x: s.at.x,
						z: s.at.z,
						ground: s.ground,
						fx: s.figure.root.position.x,
						fz: s.figure.root.position.z,
						r: s.bodies[0].r,
						won: cleared.has(s.island.name),
						seen: s.figure.root.visible,
					}))
				},
				play() {
					confirmCard(false)
				},
				wayOn(level, next) {
					const start = starts.find((s) => s.island.level === level)
					showWay(
						start,
						onwardFrom(level, (l) => l !== next),
					)
				},
				teleport(x, y, z, ny = yaw, np = pitch) {
					placePlayer({ x, y, z, yaw: ny, pitch: np })
				},
				aimAt(x, y, z) {
					const p = sim.player
					const dx = x - p.x,
						dy = y - (p.y + T.eye),
						dz = z - p.z
					yaw = p.yaw = Math.atan2(-dx, -dz)
					pitch = p.pitch = Math.atan2(dy, Math.hypot(dx, dz))
				},
				click: throwBall,
				restart,
				pause,
				keeper,
				slowSun,
				lasagna: lasagna.state,
				littleBell: bell.state,
				skimmer: skim.state,
				fall: () => swoop.flight,
				flyer,
				owl,
				ippo,
				lizard,
				homecoming,
				copycat,
			},
		})
	}

	// Resting figures have no combat clock, projectiles or collision. Check the paving
	// and the whole opening cast before offering a fight, not just the figure on show.
	const flat = mesa.ground()
	const starts = archipelago.islands
		.filter((i) => i.level)
		.map((island) => {
			const stone = island.heltborg ?? buildApproachCourt(island.level, undefined, true)
			const encounter = levelEncounter(island.level, stone)
			const { spawn, jars, snappers = [], boxes } = encounter
			const flock = island.heltborg ? createHerons().filter((bird) => bird.enterAt === 0) : []
			const cast = [...flock, ...jars, ...snappers]
			// Until its first win, a level may have another of them rest here, where you can see him from afar.
			const rests = cleared.has(island.name) ? undefined : cast[T.post.rests[island.level]]
			if (rests) cast.sort((a, b) => (b === rests) - (a === rests))
			const first = cast[0]
			// Use the same footprints as the fight, including a Puffer at full size.
			// The causeway birds come straight from the flock, without a preset.
			const bodies = cast.map(({ x, y = 0, z, preset = 'heron' }) => {
				const walker = walkers[preset]
				const jar = T.shooters.find((spec) => spec.preset === preset)
				return {
					x,
					y,
					z,
					r: walker?.r ?? footprint(jar),
					top: y + (walker?.height ?? jar.mouth),
				}
			})
			const walls = [...flat.obstacles, ...boxes]
			function clearOpening(p) {
				if (stone) return fitsArchitecture(stone, p)
				// A World doorway can close around us, or between us and the challenger.
				const { sweepObstacles } = mesa.navigation
				return (
					p.y === 0 &&
					flat.onFloor(p) &&
					sweepObstacles(p, p, T.radius, walls) === null &&
					sweepObstacles(p, first, 0, walls) === null
				)
			}
			// Somebody of this girth may go from a to b on the fight's own paving. Only the flat
			// decks can say so yet.
			// Whoever can rise goes over a low wall, and `rise` is how high the way asks them to.
			const tall = walls.filter((o) => o.height > T.post.vault)
			const rise = (a, b, r) =>
				stone
					? 0
					: walls.reduce(
							(top, o) =>
								o.height > top &&
								o.height <= T.post.vault &&
								mesa.navigation.sweepObstacles(a, b, r, [o]) !== null
									? o.height
									: top,
							0,
						)
			function clearWay(a, b, r, over = false) {
				if ((a.y ?? 0) !== 0) return false
				const d = Math.hypot(b.x - a.x, b.z - a.z)
				for (let i = 0, n = Math.ceil(d / 0.25); i <= n; i++) {
					const k = n ? i / n : 0
					const x = a.x + (b.x - a.x) * k
					const z = a.z + (b.z - a.z) * k
					// Real stone answers for its own footing, kerbs and all. A creature's own post
					// may have stone of its own to sit against, as Gabán's has.
					if (stone && over && (1 - k) * d < 0.8) continue
					if (stone ? !fitsArchitecture(stone, { x, y: 0, z }) : !flat.onFloor({ x, y: 0, z }))
						return false
				}
				if (stone) return true
				return mesa.navigation.sweepObstacles(a, b, r, over ? tall : walls) === null
			}
			const shooter = T.shooters.find((spec) => spec.preset === first.preset)
			const scale = island.heltborg
				? walkers.heron.height / 2
				: (shooter?.scale ?? walkers.snapper.r)
			let figure, bow, heron, gait
			let berth // metres from its middle you are kept, where its limbs reach beyond its girth
			let ahead = 0 // the share of the way to its post for which it looks where it is going
			if (island.heltborg) {
				heron = restingHeron(first, () => (first.y ?? 0) + island.offset.y, run.signal)
				;({ figure, bow } = heron)
			} else if (first.preset === 'snapper') {
				figure = snapperFigure()
				const pose = snapperPose({ stride: 0, attackAt: null, downAt: null }, 0)
				bow = (depth) => {
					figure.draw({ ...pose, center: pose.center - 0.25 * depth }, 0)
					figure.root.rotation.x += 0.22 * depth
				}
				bow(0)
				// Going by, he keeps his mouth shut and his eye on what you carry.
				gait = (stride, passing) =>
					figure.draw(
						{
							...snapperPose({ stride, attackAt: null, downAt: null }, 0),
							whip: passing ? { x: 0, z: 0, bend: 0, askew: 0, gape: 0, dip: 0.12 } : null,
						},
						0,
					)
			} else if (shooter.id === 'puffer') {
				figure = pufferFigure(0, null, pufferShade(first))
				figure.draw(0, 0, pufferPose(0), false, 0)
				bow = (depth) => {
					figure.root.rotation.x += 0.55 * depth
					figure.root.position.y -= 0.16 * depth
				}
			} else {
				if (shooter.id === 'gaban') {
					// His figure squashes itself, so his size goes on a group round it.
					const him = gabanFigure()
					figure = { ...him, root: new THREE.Group().add(him.root) }
					ahead = 0.7
					berth = 1.9
					// `restingGabans` draws him, on the same frame.
					gait = (stride, passing, u = 0) =>
						Object.assign(him.stroll, {
							stride: 0.8 * stride, // a step for every metre and a half
							much: passing ? smoother(u / 0.06) * smoother((1 - u) / 0.06) : 0,
						})
				} else figure = jarFigure(shooter.id)
				figure.root.scale.setScalar(scale)
				bow = (depth) => {
					figure.root.rotation.x += 0.48 * depth
					figure.root.position.y += 0.12 * scale * depth
				}
			}
			// Its post is where the fight has it stand. On a posted level it rests where you will.
			const home = new THREE.Vector3(first.x, first.y ?? 0, first.z).add(island.offset)
			home.y += figure.root.position.y
			const mark = new THREE.Vector3(spawn.x, spawn.y ?? 0, spawn.z).add(island.offset)
			mark.y += figure.root.position.y
			const posted =
				T.post.levels.includes(island.level) && clearWay(spawn, first, bodies[0].r * 0.5, true)
			const waits = posted && !cleared.has(island.name) && T.post.waits[island.level]
			if (waits) Object.assign(mark, { x: waits.x + island.offset.x, z: waits.z + island.offset.z })
			const at = posted ? mark : home
			figure.root.position.copy(at)
			const rest = waits
				? Math.atan2(waits.towards.x - waits.x, waits.towards.z - waits.z)
				: Math.atan2(spawn.x - first.x, spawn.z - first.z)
			figure.root.rotation.order = 'YXZ' // a nod tips it towards whoever it faces
			figure.root.rotation.y = rest
			walk.add(figure.root)
			return {
				island,
				stone,
				encounter,
				bodies,
				first,
				clearOpening,
				clearWay,
				rise,
				figure,
				at,
				post: posted ? home : null,
				steps: shooter?.id === 'gaban',
				ring: home.clone(),
				gait,
				ahead,
				berth,
				ground: ((posted ? spawn.y : first.y) ?? 0) + island.offset.y,
				rest,
				heed: 0,
				bow,
				heron,
				bowAge: null,
				scale,
				start: new THREE.Vector3(spawn.x, spawn.y ?? 0, spawn.z).add(island.offset),
			}
		})

	function localFeet({ offset }) {
		const { x, y, z } = sim.player
		return { x: x - offset.x, y: y - offset.y, z: z - offset.z }
	}

	// The World's own floor must carry you the whole way with no wall across it, so nobody is
	// drawn over a kerb. It reaches further than a fight's paving does: you may come in from beyond.
	function canWalk(p, to) {
		const pad = T.radius + 0.05
		const pool = architecture.near
			? architecture.near(
					Math.min(p.x, to.x) - pad,
					Math.max(p.x, to.x) + pad,
					Math.min(p.z, to.z) - pad,
					Math.max(p.z, to.z) + pad,
				)
			: architecture.stonework
		const raised = pool.filter(
			(o) => o.height > p.y + 0.3 && (o.bottom ?? -Infinity) < p.y + T.height,
		)
		if (mesa.navigation.sweepObstacles(p, to, T.radius - 1e-3, raised) !== null) return false
		const far = Math.hypot(to.x - p.x, to.z - p.z)
		for (let i = 1, n = Math.ceil(far / 0.25); i < n; i++) {
			const x = p.x + ((to.x - p.x) * i) / n
			const z = p.z + ((to.z - p.z) * i) / n
			if (!(Math.abs(architecture.floor(x, p.y + 0.4, z) - p.y) < 0.4)) return false
		}
		return true
	}

	// A chair goes where you can't, under a table, and stops at a plinth you would step over.
	function chairClear(a, b, y, own) {
		const r = 0.26
		const inWay = (o) =>
			o !== own &&
			o.height > y + 0.12 &&
			(o.bottom ?? -Infinity) < y + 0.58 &&
			mesa.navigation.sweepObstacles(a, b, r, [o]) !== null
		const fixed = architecture.near(
			Math.min(a.x, b.x) - r,
			Math.max(a.x, b.x) + r,
			Math.min(a.z, b.z) - r,
			Math.max(a.z, b.z) + r,
		)
		if (fixed.some(inWay) || sim.deviceSolids.some(inWay)) return false
		const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.15)
		for (let i = 1; i <= steps; i++)
			for (const [dx, dz] of [
				[r, r],
				[r, -r],
				[-r, r],
				[-r, -r],
			]) {
				const x = a.x + ((b.x - a.x) * i) / steps + dx
				const z = a.z + ((b.z - a.z) * i) / steps + dz
				if (!(Math.abs(architecture.floor(x, y + 0.4, z) - y) < 0.12)) return false
			}
		return true
	}

	// Your way to a creature's flagstone, straight, or for the Heron on the bridge `by` way of the corner.
	function wayIn(s) {
		const p = sim.player
		// From behind him at his post, you are drawn past him on his open side.
		if (meeting && s === bird && away && p.z < s.at.z + 1.2 && p.z > 12)
			return canWalk(p, meets.past) && canWalk(meets.past, s.start) ? { by: meets.past } : null
		if (canWalk(p, s.start)) return {}
		// Down a flight of steps to its floor, too: a hit from the stairs above is still a hit.
		const foot = p.y > s.ground + 0.5 && strolls(p, s.start)
		if (foot && Math.abs(foot.y - s.ground) < 0.4) return { steps: true }
		if (!meeting || s !== bird) return null
		const by = meets.by.find((spot) => {
			const foot = strolls(p, spot)
			return foot && canWalk(foot, s.start)
		})
		return by ? { by } : null
	}
	// Down steps as well, a stride at a time. Gives where you end up.
	function strolls(p, to) {
		const n = Math.ceil(Math.hypot(to.x - p.x, to.z - p.z) / 0.6) || 1
		let foot = { x: p.x, y: p.y, z: p.z }
		for (let i = 1; i <= n; i++) {
			const x = p.x + ((to.x - p.x) * i) / n
			const z = p.z + ((to.z - p.z) * i) / n
			const next = { x, y: architecture.floor(x, foot.y + 0.4, z), z }
			if (!(Math.abs(next.y - foot.y) < 0.4) || !canWalk(foot, next)) return null
			foot = next
		}
		return foot
	}

	// Where the Yard's jar goes when you have first beaten it: in front of you, but well clear of your way
	// to the stair and of your view of whoever waits at the top. Null, and it goes
	// straight to its rug, if you stand too near the stair for that.
	const ASIDE = {
		reach: 1.2,
		facing: 0.45,
		clear: 2.3,
		near: 2.9,
		far: 10,
		off: 0.42,
		stair: { x: starts.find((s) => s.island.level === 1).ring.x, z: 95 },
	}
	function asideOf(s, aim) {
		const p = sim.player
		const { offset } = s.island
		const { r } = s.bodies[0]
		const local = ({ x, z }) => ({ x: x - offset.x, y: 0, z: z - offset.z })
		const eye = { x: p.x, y: p.y + T.eye, z: p.z }
		const heading = Math.atan2(p.x - aim.x, p.z - aim.z)
		const beside = (at, to) => {
			const dx = to.x - p.x
			const dz = to.z - p.z
			const k = ((at.x - p.x) * dx + (at.z - p.z) * dz) / (dx * dx + dz * dz || 1)
			const t = Math.min(1, Math.max(0, k))
			return Math.hypot(at.x - p.x - t * dx, at.z - p.z - t * dz)
		}
		let best = null
		let least = Infinity
		for (let dx = -6; dx <= 6; dx += 0.5)
			for (let dz = -8; dz <= 8; dz += 0.5) {
				const at = { x: s.ring.x + dx, z: s.ring.z + dz }
				const far = Math.hypot(at.x - p.x, at.z - p.z)
				if (far < ASIDE.near || far > ASIDE.far) continue
				if (beside(at, ASIDE.stair) < ASIDE.clear || beside(at, aim) < ASIDE.clear) continue
				const off = Math.abs(angle(Math.atan2(p.x - at.x, p.z - at.z) - heading))
				const cost = Math.abs(off - ASIDE.off) + 0.05 * far
				if (off > 0.85 || cost >= least) continue
				if (!s.clearWay(local(s.ring), local(at), r)) continue
				if (!lineClear(eye, { x: at.x, y: s.ground + s.scale, z: at.z })) continue
				least = cost
				best = { ...at, facing: { x: p.x, z: p.z } }
			}
		return best
	}

	// Where a fight without a post opens: HERE if your feet are clear of its cast and stone, else the
	// nearest spot that is, leaning towards one that leaves the creature before your eyes.
	const HERE = {}
	// Once beaten it may live elsewhere on its island (homecoming.js), but it fights from its ring.
	function awayFrom({ at, post, ring }) {
		if (post || Math.hypot(at.x - ring.x, at.z - ring.z) < 0.02) return null
		return ring
	}
	const ROOM = { reach: 2.2, step: 0.1, turns: 24, lean: 0.35 } // metres, metres, directions, metres
	function openingSpot(s) {
		const { island, at, clearOpening } = s
		const { x, y, z } = sim.player
		const feet = localFeet(island)
		// On its way back to its ring it would come through you.
		const ring = awayFrom(s)
		const passed = (p) => {
			if (!ring) return false
			const dx = ring.x - at.x
			const dz = ring.z - at.z
			const k = ((p.x - at.x) * dx + (p.z - at.z) * dz) / (dx * dx + dz * dz)
			const t = Math.min(1, Math.max(0, k))
			return Math.hypot(p.x - at.x - t * dx, p.z - at.z - t * dz) < s.bodies[0].r + T.radius
		}
		if (clearOpening(feet) && !crowded(s, feet) && !passed({ x, z })) return HERE
		const seen = s.room
		if (seen && seen.x === x && seen.y === y && seen.z === z && seen.yaw === yaw) return seen.spot
		let spot = null
		let least = Infinity
		for (let r = ROOM.step; r <= ROOM.reach && r < least; r += ROOM.step)
			for (let i = 0; i < ROOM.turns; i++) {
				const a = yaw + (2 * Math.PI * i) / ROOM.turns
				const to = { x: x + r * Math.sin(a), z: z + r * Math.cos(a) }
				const dx = at.x - to.x
				const dz = at.z - to.z
				const facing = -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / (Math.hypot(dx, dz) || 1)
				const cost = r + ROOM.lean * (1 - facing)
				if (cost >= least) continue
				to.y = architecture.floor(to.x, y + 0.4, to.z)
				if (!(Math.abs(to.y - y) < 0.4)) continue
				const { offset } = island
				const local = {
					x: to.x - offset.x,
					y: to.y - offset.y,
					z: to.z - offset.z,
				}
				if (passed(to) || crowded(s, local) || !clearOpening(local) || !canWalk({ x, y, z }, to))
					continue
				least = cost
				spot = to
			}
		s.room = { x, y, z, yaw, spot }
		return spot
	}

	// The Yard's jar fills the view from close by, so her fight opens from far enough back to see all of
	// her, the ball in her mouth and floor on both sides. `turn` goes round her when a wall or an edge
	// is behind you. Null where you already stand well, or where there is nowhere better.
	const STAGE = {
		back: 4.2, // metres from her
		near: 2.8, // and the least worth moving you for
		wide: 0.5, // radians she may stand off the middle of your view
		tall: 0.35, // and the same up or down
		pitch: 0.02,
		beside: 0.45, // metres of clear view past her on both sides
		swell: 0.35, // seconds
		least: 0.6,
		pace: 5.5, // metres a second
		turn: 2.6, // radians a second
	}
	function stage(s) {
		const { island, ring: center, ground, bodies, clearOpening } = s
		const { offset } = island
		const { x, y, z } = sim.player
		const far = Math.hypot(x - center.x, z - center.z)
		const a = Math.atan2(x - center.x, z - center.z)
		const spot = (r, turn) => ({
			x: center.x + r * Math.sin(a + turn),
			y,
			z: center.z + r * Math.cos(a + turn),
		})
		const opens = (p) => {
			const local = { x: p.x - offset.x, y: p.y - offset.y, z: p.z - offset.z }
			return clearOpening(local) && !crowded(s, local)
		}
		const sees = (p, r) =>
			[-1, 0, 1].every((side) => {
				const w = (side * (bodies[0].r + STAGE.beside)) / r
				const to = { x: center.x + w * (p.z - center.z), z: center.z - w * (p.x - center.x) }
				return [0.3, 1.9].every((h) =>
					lineClear({ x: p.x, y: p.y + T.eye, z: p.z }, { ...to, y: ground + h }),
				)
			})
		if (far >= STAGE.back - 0.1) {
			const here = { x, y, z }
			const askew = Math.abs(angle(yaw - a)) > STAGE.wide || Math.abs(pitch) > STAGE.tall
			return askew && opens(here) ? { to: here, r: far, turn: 0, center } : null
		}
		let best = null
		let least = Infinity
		for (let r = STAGE.back; r >= Math.max(STAGE.near, far); r -= 0.2)
			for (let i = 0; i <= 48; i++) {
				const turn = ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 24
				const cost = Math.abs(turn) + 1.5 * (STAGE.back - r)
				if (cost >= least) continue
				const to = spot(r, turn)
				to.y = architecture.floor(to.x, y + 0.4, to.z)
				if (!(Math.abs(to.y - y) < 0.4) || !opens(to) || !sees(to, r)) continue
				const steps = Math.ceil((r - far + Math.abs(turn) * r) / 0.4) || 1
				let from = { x, y, z }
				let clear = true
				for (let n = 1; n <= steps && clear; n++) {
					const next = spot(far + ((r - far) * n) / steps, (turn * n) / steps)
					clear = canWalk(from, next)
					from = next
				}
				if (!clear) continue
				least = cost
				best = { to, r, turn, center }
			}
		return best
	}

	// The resting creature itself is the challenge, cleared or not: walk up to it on its floor,
	// a few strides away, with no stone between your eye and its body.
	function inReach(s) {
		const { at, ground, scale, post } = s
		const p = sim.player
		if (s.running) return false
		if (!p.grounded || Math.abs(p.y - ground) > 0.75) return false
		// One that has just stepped out of your way isn't asking for more. Walk right up to it.
		const reach = s.aside ? ASIDE.reach : T.challengeReach
		if (Math.hypot(p.x - at.x, p.z - at.z) > scale + reach) return false
		if (takerOf(s)?.waits)
			return lineClear({ x: p.x, y: p.y + T.eye, z: p.z }, { x: at.x, y: ground + scale, z: at.z })
		// A posted creature gives up its own flagstone, so the way there must be yours to walk,
		// through a World doorway if need be.
		if (post) {
			// A door may move while you stand still. Only the creature's route on its
			// own paving can be reused, and the time you need to turn affects that route.
			if (!wayIn(s)) return false
			const seen = s.postCheck
			if (
				!seen ||
				seen.x !== p.x ||
				seen.z !== p.z ||
				seen.yaw !== yaw ||
				seen.ax !== at.x ||
				seen.az !== at.z
			) {
				s.postCheck = { x: p.x, z: p.z, yaw, ax: at.x, az: at.z, ok: takePost(s).ok }
			}
			if (!s.postCheck.ok) return false
		} else if (!openingSpot(s)) return false
		return lineClear({ x: p.x, y: p.y + T.eye, z: p.z }, { x: at.x, y: ground + scale, z: at.z })
	}
	function lineClear(a, b) {
		const dx = b.x - a.x,
			dy = b.y - a.y,
			dz = b.z - a.z
		const pool = architecture.near
			? architecture.near(
					Math.min(a.x, b.x),
					Math.max(a.x, b.x),
					Math.min(a.z, b.z),
					Math.max(a.z, b.z),
				)
			: architecture.stonework
		for (let i = 0; i < pool.length; i++) {
			const o = pool[i]
			let t0 = 0,
				t1 = 1
			const xLo = o.x - o.halfX,
				xHi = o.x + o.halfX
			if (Math.abs(dx) < 1e-9) {
				if (a.x <= xLo || a.x >= xHi) continue
			} else {
				let u = (xLo - a.x) / dx,
					v = (xHi - a.x) / dx
				if (u > v) {
					const tmp = u
					u = v
					v = tmp
				}
				if (u > t0) t0 = u
				if (v < t1) t1 = v
				if (t0 > t1) continue
			}
			const yLo = o.bottom ?? -Infinity,
				yHi = o.height
			if (Math.abs(dy) < 1e-9) {
				if (a.y <= yLo || a.y >= yHi) continue
			} else {
				let u = (yLo - a.y) / dy,
					v = (yHi - a.y) / dy
				if (u > v) {
					const tmp = u
					u = v
					v = tmp
				}
				if (u > t0) t0 = u
				if (v < t1) t1 = v
				if (t0 > t1) continue
			}
			const zLo = o.z - o.halfZ,
				zHi = o.z + o.halfZ
			if (Math.abs(dz) < 1e-9) {
				if (a.z <= zLo || a.z >= zHi) continue
			} else {
				let u = (zLo - a.z) / dz,
					v = (zHi - a.z) / dz
				if (u > v) {
					const tmp = u
					u = v
					v = tmp
				}
				if (u > t0) t0 = u
				if (v < t1) t1 = v
				if (t0 > t1) continue
			}
			if (t1 - t0 > 1e-4) return false
		}
		return true
	}
	// Its whole body lies behind your shoulders. Anything your eye could catch at the side is not.
	function behindBack({ at, scale, bodies }) {
		const p = sim.player
		const ahead = -(at.x - p.x) * Math.sin(yaw) - (at.z - p.z) * Math.cos(yaw)
		return ahead < -Math.max(scale, bodies[0].r)
	}
	// On your way past one that is showing you where to go. Turn to it and it is yours to challenge.
	function passing({ aside, at }) {
		const p = sim.player
		const [dx, dz] = [p.x - at.x, p.z - at.z]
		const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw)
		return !!aside && ahead < Math.cos(ASIDE.facing) * Math.hypot(dx, dz)
	}
	// The one of its opening cast you would be standing in.
	function crowded({ island, bodies }, { x, y, z } = localFeet(island)) {
		return bodies.find(
			(b) => y < b.top && y + T.height > b.y && Math.hypot(x - b.x, z - b.z) < T.radius + b.r,
		)
	}
	// Any footing on its own floor will do, once it knows you mean it.
	const opensFrom = (start) =>
		start.clearOpening(localFeet(start.island)) && !crowded(start) && !behindBack(start)
	// Where a throw opens the fight. One with a post hears it from a few strides beyond the reach of a
	// beckon, if there is a way for you to its flagstone and one for it to its post.
	// A clean hit is heard from as far as you can throw, wherever the way to its flagstone is clear.
	const HEARS = 45 // metres
	function hears(s) {
		const { at, ground, post } = s
		if (!post) return opensFrom(s)
		const p = sim.player
		return (
			p.grounded &&
			(Math.abs(p.y - ground) < 0.75 || (meeting && s === bird) || wayIn(s)?.steps) &&
			Math.hypot(p.x - at.x, p.z - at.z) < HEARS &&
			!behindBack(s) &&
			wayIn(s) &&
			takePost(s).ok
		)
	}
	function nearbyChallenger() {
		const p = sim.player
		if (!active || flying || swoop.active || closeEditor || !p.grounded) return {}
		const start = starts.find((s) => inReach(s) && (challenging?.start === s || !passing(s)))
		if (!start) return {}
		return { start, behind: behindBack(start) }
	}

	const leader = heronGuide(
		walk,
		starts.find((s) => s.heron).first,
		{
			floor: architecture.floor,
			lineClear,
			clear(p, r) {
				const walls = architecture
					.near(p.x - r, p.x + r, p.z - r, p.z + r)
					.filter((o) => o.height > p.y + 0.3 && (o.bottom ?? -Infinity) < p.y + 2.2)
				return mesa.navigation.sweepObstacles(p, p, r, walls) === null
			},
			watching: owl.watched,
		},
		run.signal,
	)
	// He is back on his causeway for anyone who finds another way up to it.
	function heronLeads() {
		const won = (name) => cleared.has(name)
		if (!won('island-level-7') || won('island-level-6') || won('heltborg')) return false
		return sim.player.z > 44 && !challenging?.start.heron
	}
	const glassSlide = createGlassSlide()
	const berths = createBerths([...starts, dream.berth], {
		floor: architecture.floor,
		solids: () => architecture.stonework,
		navigation: mesa.navigation,
	})
	// The next fight for you to win, in the order the way on goes by. The first is the Yard's.
	const isNext = ({ island }) =>
		roads
			? allowed(island.level) && !cleared.has(island.name)
			: !cleared.has('heltborg') &&
				[1, ...T.post.wayOn.order].find((level) => !cleared.has(`island-level-${level}`)) ===
					island.level
	const puffers = restingPuffers(starts, architecture, lineClear, cleared, hitResting, isNext)
	const homecoming = homecomings(walk, starts, cleared, run.signal, {
		pool: view.basin,
		east,
		inkBall: view.inkBall,
		kiln: crackedKiln,
		stonework: architecture.stonework,
		lineClear,
		solid: sleeper,
		slowSun,
		sundialStone: sundial,
		floor: architecture.floor,
		navigation: mesa.navigation,
		cue: (kind, at) => sounds.play({ kind, x: at.x, z: at.z }, sim.player, at),
		opened: () => kilnOpen,
		open() {
			kilnOpen = true
			found('kiln')
			kilnBricks.visible = false
			saveProgress()
		},
	})
	const fetching = fetchingSnapper(starts, cleared, (kind, at) =>
		sounds.play({ kind, x: at.x, z: at.z }, sim.player, at),
	)
	const snappers = restingSnappers(starts, cleared, hitResting, (kind, at) =>
		sounds.play({ kind, x: at.x, z: at.z }, sim.player, at),
	)
	// Doors in the World onto a place of their own (`startRoom`). Each one has `tell`, `draw`, `cross`
	// (says 'enter' on its threshold, or where another door of its own puts you) and `round`.
	const nido = nidoDoor(walk, run.signal, flags, {
		enter: () => flyer.visited(),
		home: (won) => won && lasagna.visit(),
	})
	const chime = (at) => sounds.play({ kind: 'chime', ...at }, sim.player, at)
	const rooms = [
		...chaseDoors(walk, run.signal, memory, cleared, east),
		gabanDoor(
			walk,
			run.signal,
			memory,
			cleared,
			archipelago.moves['gaban-den'],
			roads?.westWalk,
			roads?.silverView,
		),
		afterYouDoor(walk, run.signal, memory, cleared, archipelago.moves.theatre),
		nido,
		glazierDoor(walk, run.signal, flags, mesa.navigation, glazier),
		wheelDoor(walk, run.signal, flags, architecture.pots, cleared, chime),
		kilnDoor(walk, run.signal, memory, cleared),
		colonnadeDoor(walk, run.signal, memory, cleared),
		bellGable(walk, run.signal, flags, chime),
	]
	const markWays = roads?.mount(walk, run.signal, starts, rooms, mural, chime)
	const flyer = nightFlyer(walk, run.signal, {
		met: memory?.guacharo ?? false,
		meet: () => {
			found('guacharo')
			memory?.remember({ guacharo: true })
		},
		clear: lineClear,
		spare: owl.awaits,
	})
	const pipe = jarPipe(starts, hitResting, undefined, sendOn)
	const showing = showTheWay(
		starts,
		(start) =>
			pipe.minds(start) ||
			puffers.puffers.some((p) => p.start === start && p.breath.mode !== 'rest'),
	)
	// Between those two wins the Heron waits in the middle of your way, and not on his own flagstone.
	const { meets } = T.post
	const bird = starts.find((s) => s.heron)
	const sender = starts.find((s) => s.island.level === meets.sender.level)
	const usual = { at: bird.at.clone(), rest: bird.rest, sender: sender.rest }
	let meeting = false
	let away = false // he has gone to his post, or is on his way there
	let sending = false
	const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z)
	// In Mirrors he waits below his own west stair rather than borrowing the Aqueduct's channel.
	const channeled = starts.find((s) => s.island.level === 6)
	const channel = channelGaban(
		channeled,
		starts.find((s) => s.island.level === 2),
		{
			floor: architecture.floor,
			lineClear,
			say: (fact, player) => sounds.play(fact, player),
			callHome: () => sim.callHome(),
		},
		archipelago.sluiceFoot,
	)
	// Until you have beaten him, Level 4's Snapper comes up to meet you once the doorkeeper's little ones are out.
	const landed = starts.find((s) => s.island.level === 4)
	const landing = landingSnapper(landed, lodgeSpots.snapper, {
		floor: architecture.floor,
		lineClear,
		wanted: () => keeper.woken() && snapperWaits(),
		cue: (kind, at) => sounds.play({ kind, x: at.x, z: at.z }, sim.player, at),
		callHome: () => sim.callHome(),
	})
	// Whoever makes off with your ball instead of fighting you where he sits.
	const takerOf = (start) => (start === channeled ? channel : start === landed ? landing : null)
	const answersCall = () =>
		channel.call(sim.player) || landing.call(sim.player) || keeper.call(sim.player)
	function seatGaban(won) {
		const has = (level) => cleared.has(`island-level-${level}`)
		gabans.rise()
		if (archipelago.sluiceFoot) channel.seat(roads.open(6) && !has(6))
		else channel.seat(has(2) && has(7) && !has(6) && !cleared.has('heltborg'), won?.level === 2)
	}
	function seatHeron() {
		// With Level 6 still to win he is wanted elsewhere (`heronLeads`).
		const on =
			['island-level-10', 'island-level-6'].every((name) => cleared.has(name)) &&
			!cleared.has(bird.island.name)
		const sends = on && cleared.has(sender.island.name)
		if (sends !== sending) {
			sending = sends
			showing.rise()
			sender.rest = sends ? facing(sender.at, meets.sender.to) : usual.sender
		}
		if (on === meeting) return
		meeting = on
		away = false
		bird.running = null
		const { at, figure } = bird
		Object.assign(at, on ? { x: meets.x, z: meets.z } : { x: usual.at.x, z: usual.at.z })
		bird.rest = on ? facing(at, meets.towards) : usual.rest
		figure.root.position.copy(at)
		figure.root.rotation.y = bird.rest
	}
	// Go by him to the castle and he runs round you to his post, to wait there in your way. Turn back, and he
	// is in the middle of the road again.
	const rally = heronRally(walk, bird.island.offset, run.signal)
	const passed = ({ x, z }) => Math.abs(x) < 3.2 && z < (away ? meets.home : meets.gone)
	function seat(there) {
		away = there
		const { x, z } = there ? meets.post : meets
		Object.assign(bird.at, { x, z })
		bird.figure.root.position.copy(bird.at)
	}
	function roam(dt) {
		const p = sim.player
		if (!meeting || challenging) {
			bird.running = null
			return
		}
		if (!dt) return
		const { at, figure } = bird
		const go = passed(p)
		// Only once you have turned from him, or are well on your way.
		const yours = Math.atan2(p.x - at.x, p.z - at.z) - yaw
		const watching = Math.abs(Math.atan2(Math.sin(yours), Math.cos(yours))) < 0.9
		if (go !== away && (!go || !watching || p.z < meets.gone - 3)) away = go
		const to = away ? meets.post : meets
		if (Math.hypot(to.x - at.x, to.z - at.z) < 0.02) {
			if (bird.running) bird.heron.reset()
			bird.running = null
			bird.rest = facing(at, away ? p : meets.towards)
			return
		}
		const run = (bird.running ??= { stride: 0, heading: figure.root.rotation.y, side: 0 })
		// On the bridge he keeps to the side you are not on until he is by you.
		const between = (p.z - at.z) * (p.z - to.z) < 0 || Math.abs(p.z - at.z) < 1.6
		run.side = between && Math.abs(p.x) < 3.2 ? run.side || (p.x > 0 ? -1 : 1) : 0
		const lane = run.side * meets.lane
		const mouth = 38.5
		const crossing = at.z > mouth !== to.z > mouth
		const goal = crossing
			? { x: run.side ? lane : THREE.MathUtils.clamp(to.x, -2, 2), z: mouth + (away ? -0.3 : 0.3) }
			: run.side && Math.max(at.z, p.z) < mouth + 1
				? { x: lane, z: at.z + Math.sign(to.z - at.z) * Math.min(1.5, Math.abs(to.z - at.z)) }
				: to
		const far = Math.hypot(goal.x - at.x, goal.z - at.z)
		const step = Math.min(meets.pace * dt, far)
		if (far < 1e-3) return
		const next = {
			x: at.x + ((goal.x - at.x) / far) * step,
			z: at.z + ((goal.z - at.z) / far) * step,
		}
		// He never treads on you. In a tight place he waits for you to move, or takes the other side.
		const near = Math.hypot(next.x - p.x, next.z - p.z)
		if (near < 1.35 && near < Math.hypot(at.x - p.x, at.z - p.z)) {
			if (Math.abs(p.x) > 0.5) run.side = p.x > 0 ? -1 : 1
			return
		}
		run.heading = Math.atan2(next.x - at.x, next.z - at.z)
		run.stride += 1.5 * step
		Object.assign(at, next)
		figure.root.position.x = at.x
		figure.root.position.z = at.z
	}
	function sendOn(start) {
		if (!sending || start !== sender) return false
		if (!start.aside) showing.aside(start, start.at, bird.at, sim.player)
		return true
	}
	const wonLevel = (level) => {
		const s = starts.find((one) => one.island.level === level)
		return !s || cleared.has(s.island.name)
	}
	// You come back far enough off to see the beaten one and the way on together. Come back to the game
	// (`stay`) and it is still showing you.
	function showWay(start, way, stay = false) {
		const { from, at, look, next: onto } = way
		const next = starts.find((s) => s.island.level === onto)
		const world = ({ x, y = 0, z }) => new THREE.Vector3(x, y, z).add(start.island.offset)
		const [here, there] = [world(from), look ? world(look) : next.at]
		if (stay && Math.hypot(sim.player.x - here.x, sim.player.z - here.z) > 6) return
		if (!stay)
			settle({
				...here,
				yaw: Math.atan2(here.x - there.x, here.z - there.z),
				// Over his head, so that the dot does not cover him.
				pitch: Math.atan2(
					(look ? there.y : next.ground + next.scale + 1.8) - here.y - T.eye,
					Math.hypot(there.x - here.x, there.z - here.z),
				),
			})
		if (at && start.island.level !== 4 && !gabans.sitAside(start, world(at), there, sim.player))
			showing.aside(start, world(at), there, sim.player)
	}
	const gabans = restingGabans(
		starts,
		hitResting,
		(fact, player) => sounds.play(fact, player),
		(start) =>
			(start.island.level === 6 && !cleared.has(start.island.name)) ||
			(start.island.level === 2 && isNext(start)),
		lineClear,
		(start) => start.island.level === 2 && cleared.has(start.island.name),
	)
	const after = comesAfter(starts, isNext, {
		floor: architecture.floor,
		lineClear,
		// From there he can get to where he fights you.
		fights({ post, island, clearWay, bodies }, p) {
			if (!post) return true
			const local = ({ x, z }) => ({ x: x - island.offset.x, y: 0, z: z - island.offset.z })
			return clearWay(local(p), local(post), bodies[0].r * 0.5, true)
		},
	})
	const rail = railWelcome(starts, cleared)
	seatHeron()
	seatGaban()
	if (preview && params.has('inked')) view.inkBall?.soak()
	const marks = params.has('night') ? Number(params.get('night')) || 6 : 0
	if (preview) for (let i = 0; i < marks; i++) slowSun.push()
	const [ahead, above] = (params.get('look') ?? '-1.57,0.15').split(',').map(Number)
	const arrival =
		save && bookmark && !bookmark.lands && !footing(bookmark) ? spawn : (bookmark ?? spawn)
	settle(aboard ? { ...waterBerth, yaw: ahead, pitch: above } : arrival)
	const room = memory && channel.before(sim.player)
	if (room) settle(room)
	// An older save may have been made right where the Heron stands now.
	if (memory && meeting && Math.hypot(sim.player.x - bird.at.x, sim.player.z - bird.at.z) < 2.5)
		settle({ ...meets.back, yaw: facing(bird.at, meets.back), pitch: 0.1 })
	if (meeting && passed(sim.player)) seat(true)
	if (held && ferry.depart(sim.player)) ferry.step(held, sim.player)
	function walkIsland() {
		const here = nearestIsland(archipelago, sim.player)
		setPlace(here?.name, moonlight.amount >= 0.5)
		return here
	}
	if (save && !arcade) worldJourney(save, 'entered')

	function showStartNote(text) {
		const note = document.createElement('p')
		note.className = 'start-note'
		note.setAttribute('role', 'status')
		note.textContent = text
		note.style.cssText =
			'position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:50;margin:0;padding:8px 14px;background:#16233a;color:#fbf0d9;border-radius:6px;font:16px var(--body-font);pointer-events:none'
		document.body.append(note)
		// Losing focus can itself trigger the first failed save. Give the player
		// twelve seconds to read the warning, not twelve seconds away from the tab.
		const watch = new AbortController()
		const { signal } = watch
		let left = 12000,
			since,
			timer
		function dismiss() {
			clearTimeout(timer)
			watch.abort()
			note.remove()
		}
		function sync() {
			const now = performance.now()
			if (timer !== undefined) {
				left -= now - since
				clearTimeout(timer)
				timer = undefined
			}
			note.hidden = document.hidden || !document.hasFocus()
			if (note.hidden) return
			since = now
			timer = setTimeout(dismiss, left)
		}
		run.signal.addEventListener('abort', dismiss, { once: true, signal })
		window.addEventListener('focus', sync, { signal })
		window.addEventListener('blur', sync, { signal })
		document.addEventListener('visibilitychange', sync, { signal })
		sync()
	}
	// ?start=4 stands at level 4's authored start, facing as its fight does, from where you walk to its creature.
	// The same landing as the walk's decides the footing; a start that is not clear is said so.
	const wanted = params.get('start')
	if (wanted !== null) {
		const level = /^\d+$/.test(wanted) ? Number(wanted) : 0
		const found = starts.find((s) => s.island.level === level)
		if (!found) showStartNote(`No start "${wanted}" in the World; standing at the usual place.`)
		else {
			const { start } = found
			const facing = {
				yaw: 0,
				pitch: levelEncounter(level, found.island.heltborg).spawn.pitch ?? 0.05,
			}
			const spot = sim.landing({ x: start.x, y: start.y + 0.05, z: start.z })
			if (
				spot &&
				Math.hypot(spot.x - start.x, spot.z - start.z) < 0.01 &&
				Math.abs(spot.y - start.y) < 0.05
			) {
				placePlayer({ ...spot, ...facing })
				safe.remember(spot, facing.yaw, facing.pitch)
			} else {
				const near = spot && `${Math.hypot(spot.x - start.x, spot.z - start.z).toFixed(1)} m away`
				showStartNote(
					`Level ${level}'s authored start (${start.x}, ${start.y}, ${start.z}) is obstructed; ${near ? `standing at the nearest clear ground, ${near}.` : 'no clear ground within 10 m, standing at the usual place.'}`,
				)
				if (spot) {
					placePlayer({ ...spot, ...facing })
					safe.remember(spot, facing.yaw, facing.pitch)
				}
			}
		}
	}
	// ?at=x,y,z,yaw,pitch stands where a copied location was, on the ground below it.
	const view5 = viewAt
		? viewPosition(archipelago, viewAt)
		: (params.get('at') ?? '').split(',').map(Number)
	if (wanted === null && view5.length === 5 && view5.every(Number.isFinite)) {
		const [x, y, z, ny, np] = view5
		const spot = sim.landing({ x, y: y + 0.05, z })
		if (spot) {
			const facing = {
				yaw: ny,
				pitch: THREE.MathUtils.clamp(np, -1.35, Math.PI / 2 - 0.001),
			}
			placePlayer({ ...spot, ...facing })
			safe.remember(spot, facing.yaw, facing.pitch)
		}
	}
	// Open on the score of the place you start in.
	regionMusic.sync(walkIsland())
	let round = null
	let stopWalk = run.use(controlWalk)
	function toggleDebugWalk() {
		// Return to the ordinary bookmark, never bring a flight or a win back to it.
		if (debugWalk && save) return app.modes.start('campaign', { options: { world: true } })
		// A guest already walks in a preview. They can land and carry on here.
		if (flying) toggleFly()
		stopWalk() // bookmarks the last ordinary step before we give up the save
		save?.stopSaving()
		combatBests = null
		debugWalk = !debugWalk
		stopWalk = run.use(controlWalk)
	}
	// The flat decks without reinforcements or roaming foes (3 and 5) need no new paths.
	// Keep the plan whole or play the ordinary fight, never a switch without its door.
	function challengeDevices({ island, stone, encounter, start }, gate) {
		if (stone || encounter.keepaway || encounter.zones?.length || encounter.snappers?.length) return
		if (encounter.jars.some((jar) => jar.bides)) return
		const plan = gate ? editableIslands.find((d) => d.key === island.name) : currentIsland()
		if (plan?.key !== island.name || !plan.placed.length) return
		const devices = plan.placed.map((d) => ({
			...d,
			x: d.x + plan.x - island.offset.x,
			z: d.z + plan.z - island.offset.z,
		}))
		const walls = [...flat.obstacles, ...encounter.boxes, ...encounter.jars]
		if (!fitsChallenge(devices, walls, mesa.navigation.bounds)) return
		// The walk can step over a low sill. In the fight even a finger of door above
		// the paving stops the player. A door already sunk beneath their feet is safe.
		const p = gate ? start : sim.player
		const raised = solids.filter((o) => o.height > p.y && o.bottom < p.y + T.height)
		if (mesa.navigation.sweepObstacles(p, p, T.radius - 1e-5, raised) !== null) return

		// The walk stays frozen. Take just this island's rows from each replay channel.
		const openingDevices = sim.deviceState()
		for (const kind in openingDevices) {
			let at = authored[kind].length
			for (const other of editableIslands) {
				if (other === plan) break
				at += other.groups[kind].length
			}
			openingDevices[kind] = openingDevices[kind].slice(at, at + plan.groups[kind].length)
		}
		return { devices, openingDevices }
	}

	// He gloats over your ball in this court. Its own creature steps out while he has it.
	function startKingRound({ level, x, z }) {
		const { island } = starts.find((s) => s.island.level === level)
		const king = {
			x: x - island.offset.x,
			z: z - island.offset.z,
			wears: true,
			world: true,
		}
		const { boxes, spawn } = levelEncounter(level)
		// The World's doorways close for the fight. Wait until nothing would close on you.
		const p = localFeet(island)
		const walls = [...flat.obstacles, ...boxes]
		if (!flat.onFloor(p) || mesa.navigation.sweepObstacles(p, p, T.radius, walls) !== null) return
		startIslandRound({
			island,
			king: true,
			encounter: { ...catalogue.get(20).encounter, boxes, spawn, king },
		})
	}

	function pauseWalk() {
		dream.away(sim)
		stopWalk()
		view.pauseSky()
		ferry.quiet()
		flyer.away(sim)
		if (!locked() && !touch.using) canvas.requestPointerLock?.()?.catch?.(() => {})
		arrows.clear()
		turnAge = 0
		cancelBeckon()
		momo.away()
		run.intents.cancel('local')
		walk.visible = false
		struck.length = 0
	}

	// Whoever still pushes on when a room lets them out stands still until they push anew,
	// or they would walk straight back through its door.
	let heldOver = false
	let rested = 0
	// A door takes you only while you walk into it (`way` is its place and the yaw that faces in), never
	// while you stand in it, slide past or walk away. The one you have just come out of also wants you to
	// face it, until you have stepped clear. Where a win puts you looking straight at the door, forward is the
	// way in, so it won't have you back at all until you have backed off from it (`facesDoor`).
	let heading = { x: 0, z: 0 } // where you push, in the World's own directions
	let cameOut = null
	const fromDoor = ({ way }, p) => Math.hypot(p.x - way.x, p.z - way.z)
	const backedOff = 2.5 // metres
	function facesDoor({ way }, { x, z, yaw }) {
		const [dx, dz] = [way.x - x, way.z - z]
		return -Math.sin(yaw) * dx - Math.cos(yaw) * dz > 0.7 * Math.hypot(dx, dz)
	}
	function clearOf(room) {
		const far = fromDoor(room, sim.player)
		if (!cameOut.facing) return far > cameOut.clear
		cameOut.nearest = Math.min(cameOut.nearest, far)
		return far > cameOut.nearest + backedOff
	}
	function walksInto(room) {
		const x = -Math.sin(room.way.yaw)
		const z = -Math.cos(room.way.yaw)
		if (heading.x * x + heading.z * z < 0.3) return false
		if (cameOut?.room === room && cameOut.facing) return false
		return cameOut?.room !== room || -Math.sin(yaw) * x - Math.cos(yaw) * z > 0.5
	}
	function playRound(scope, fight) {
		fight.song = regionMusic.song
		if (fight.level && !currentIsland()?.edited) fight.combatBests = combatBests
		if (roads) {
			fight.roadTitle = roads.title(fight.level)
			fight.fromArcade = arcade
		}
		if (save && fight.level) {
			const { island } = catalogue.get(fight.level)
			worldJourney(save, 'started', island)
			const tally = fight.tally
			fight.tally = (outcome, record) => {
				tally(outcome, record)
				if (outcome === 'won') worldJourney(save, 'won', island)
			}
		}
		return startRound(scope, fight)
	}

	function enterRoad(gate) {
		const start = starts.find((s) => s.island.level === gate.level)
		sim.callHome()
		if (start) return startIslandRound(start, start.encounter.spawn, gate)
		const room = rooms.find((r) => r.level === gate.level) ?? roadRoom(gate, cleared, flags)
		startRoom(room, gate)
	}

	function backOnRoad(gate, passed) {
		roads.refresh()
		heldOver = true
		rested = 0
		cameOut = null
		settle(roads.returnTo(gate, passed))
	}

	function pointOnward(level) {
		const next = roads.onward(level)
		if (next) showStartNote(`${next.title} · ${next.direction}`)
	}

	// Nido borrows the walk's night but brings its own sky and floor. As in a
	// Challenge, the clock outside (including the sundial) waits until we leave.
	function startRoom(room, gate) {
		setPlace(room.id, moonlight.amount >= 0.5)
		found(room.id)
		pauseWalk()
		view.root.visible = false
		room.enter?.()
		sim.callHome()
		const stop = run.use((scope) => {
			round = playRound(
				scope,
				room.round(touch, (spot, won) => {
					stop()
					round = null
					room.home?.(won)
					view.root.visible = walk.visible = true
					run.intents.cancel('local')
					if (gate) {
						backOnRoad(gate, won)
						if (won && gate.level === 20) sim.court.after(true, sim.t)
					} else {
						roads?.refresh()
						if (roads?.waterfront && won) {
							if (room.level === 20) sim.court.after(true, sim.t)
							// The silver beside Gabán's porch says it without a word, and so do the pots from the kiln.
							const shown =
								room.level === 22
									? roads.silverView()
									: room.level === 25 && roads.onward(25)?.level === 18
							if (!shown) pointOnward(room.level)
						}
						heldOver = true
						rested = 0
						const far = fromDoor(room, spot)
						cameOut = { room, facing: won && facesDoor(room, spot), clear: far + 1, nearest: far }
						settle(spot)
					}
					saveProgress()
					returnedAt = performance.now()
					regionMusic.sync(walkIsland())
					stopWalk = run.use(controlWalk)
					presentWalk({ dt: 0 })
				}),
			)
		})
		app.camera.update(0)
	}

	function startIslandRound(start, given, gate) {
		if (!allowed(start.king ? 20 : start.island.level)) {
			cancelBeckon()
			return
		}
		// The last frame of the greeting opens every retry.
		const { island, stone, encounter } = start
		const fresh = !start.king && !cleared.has(island.name)
		after.home()
		setPlace(start.king ? 'king' : island.name)
		// A first meeting in the World is taught a piece at a time (`post.lessons` in tune.js).
		const taught = !start.king && !cleared.has(island.name) && T.post.lessons[island.level]
		const firstFight =
			!!(taught && taught.firstFight) ||
			(island.level === 1 && !start.king && !cleared.has(island.name))
		const terms = firstFight && {
			...taught?.firstFight,
			...(island.level === 1 && T.firstFight.yard),
			losses: start.losses ?? 0,
		}
		const tally = (outcome, record) => {
			if (terms && outcome === 'lost') terms.losses = start.losses = terms.losses + 1
			// Written down before the replay, so closing the page during it can't lose the win.
			if (outcome !== 'won') return
			// A return during the replay must keep the same gate open as a reload.
			if (roads) {
				if (start.king) flags.king = true
				else cleared.add(island.name)
			}
			memory?.remember({
				...(start.king
					? { king: true }
					: { cleared: [...new Set([...cleared, island.name])], lanterns: ferry.lanterns }),
				...record,
			})
		}
		const opening = given ?? { ...localFeet(island), yaw, pitch }
		const layout = start.king ? null : challengeDevices(start, gate)
		// At arm's length even the quickest jar owes us its whole windup.
		// From its own flagstone the level keeps the times it was written with.
		// Where the creature has no post you are standing beside it, so its first ball also floats:
		// it goes to where you stood and is in the air long enough to be seen and answered.
		// Only the creature that was resting here opens the fight; the rest arrive.
		const alone = (list = []) => list.filter((one) => one === start.first)
		const lesson = taught && {
			snappers: alone(encounter.snappers),
			zones: taught.arrivals,
		}
		const opens = taught
			? alone(encounter.jars).map((jar) => ({ ...jar, ...taught.first }))
			: encounter.jars
		const nearest = Math.max(0, opens.indexOf(start.first))
		const jars = opens.map((jar, i) => ({
			...jar,
			fireAt: start.post ? jar.fireAt : Math.max(T.windup, jar.fireAt),
			...(!start.post &&
				i === nearest &&
				!jar.opening && { opening: { flight: T.post.answer, gentle: true } }),
		}))
		pauseWalk()
		nightfall.challenge()
		lasagna.asleep()
		const towerStone = view.focus(island)
		const eye = new THREE.Vector3()
		graffiti.hide(true)
		const stopRound = run.use((scope) => {
			round = playRound(scope, {
				level: start.king ? 20 : island.level,
				courtLevel: start.king ? island.level : null,
				heltborg: island.heltborg,
				architecture: stone,
				encounter: {
					...encounter,
					...layout,
					...lesson,
					spawn: opening,
					jars,
					...(terms && { firstFight: terms }),
					unbeaten: !start.king && !cleared.has(island.name),
				},
				walked,
				stairOffset,
				towerStone,
				print: island.print,
				surface: view.surfaceFor(island),
				touch,
				tally,
				present(camera, dt, playing, realDt) {
					view.skyAt(camera.eye)
					if (playing) {
						elapsed += dt
						owl.wait(dt)
					}
					view.closeFloor(realDt)
					view.setTime(elapsed)
					eye.copy(camera.eye).add(island.offset)
					water(playing ? { eye, quaternion: camera.quaternion } : null)
				},
				leave(result = {}) {
					stopRound()
					round = null
					graffiti.hide(false)
					view.focus(null)
					walk.visible = true
					const { won, retreat } = result
					let toBells = false
					if (gate || !retreat) run.intents.cancel('local')
					gabans.rise()
					showing.rise()
					if (gate) {
						if (won) {
							seatHeron()
							seatGaban(island)
							if (island.level === 6) bell.goHome()
						}
						returnedAt = performance.now()
						backOnRoad(gate, won)
						saveProgress()
					} else if (won || retreat) {
						returnedAt = performance.now()
						const p = won ?? retreat
						const spot = new THREE.Vector3().copy(p).add(island.offset)
						if (won) {
							const onto = roads?.onward(island.level)
							const wayOn =
								fresh &&
								(!roads || starts.some((s) => s.island.level === onto?.level)) &&
								onwardFrom(island.level, roads ? (l) => l !== onto.level : wonLevel)
							const onward =
								island.level === 1 ? (roads?.waterfront ? onto?.level : 2) : wayOn?.next
							const next = fresh && starts.find((s) => s.island.level === onward)
							// Busy pointing out the way on, the beaten one has no eyes for the next creature.
							if (next && !cleared.has(next.island.name))
								beckon = { yard: wayOn ? null : start, start: next, age: 0, seen: null }
							const first = island.level === 1 && fresh
							toBells = fresh && island.level === 3 && roads?.bellPassage && onto?.level === 16
							if (!start.king) cleared.add(island.name)
							seatHeron()
							seatGaban(island)
							if (island.level === 6 && !start.king) bell.goHome() // it heard the fight, and runs for its nook
							// Win where the level opens and its creature is back on that very flagstone, round
							// you. Stand where you beckoned from instead, and see it.
							const inside =
								start.post &&
								Math.hypot(spot.x - start.at.x, spot.z - start.at.z) < start.bodies[0].r + T.radius
							settle(
								(inside && start.cameFrom) || {
									...spot,
									yaw: p.yaw,
									pitch: p.pitch,
								},
							)
							if (first) {
								// The first win turns you to the stair, whichever way you were looking.
								const { x, z } = sim.player
								const aim = roads?.waterfront ? ASIDE.stair : next.at
								yaw = sim.player.yaw = Math.atan2(x - aim.x, z - aim.z)
								pitch = sim.player.pitch = roads?.kilnBridge ? -0.14 : 0.06
								safe.remember(sim.player, yaw, pitch)
								const aside = asideOf(start, aim)
								homecoming.stepAside(start, aside, aim)
							}
							if (fresh && island.level === 2 && roads?.westWalk && onto?.level === 22)
								settle(roads.westWalk.from)
							else if (toBells) showWay(start, bellView)
							else if (wayOn) showWay(start, wayOn)
						} else {
							// Already standing on the walk. Keep the stride and dash, not the fight's ball.
							Object.assign(sim.player, p, spot, { held: sim.player.held })
							yaw = p.yaw
							pitch = p.pitch
							walked = result.walked
							stairOffset = result.stairOffset
							turnAge = result.turnAge
							for (const key of result.arrows) arrows.add(key)
							safe.remember(spot, yaw, pitch)
							portals.syncAll(sim.player, bob())
						}
						saveProgress()
					} else settle((start.post && start.cameFrom) || sim.player)
					if (start.king) {
						sim.court.after(!!won, sim.t)
						if (won) flags.king = true
					}
					if (roads && !gate) {
						const shown =
							toBells ||
							(island.level === 1 && roads.kilnBridge) ||
							(island.level === 2 && roads.westWalk && roads.onward(2)?.level === 22)
						if (won && roads.waterfront && !shown) pointOnward(start.king ? 20 : island.level)
						roads.refresh()
						portals.syncAll(sim.player, bob())
					}
					// Back from a challenge, whatever played there gives way to the region's score at once.
					regionMusic.sync(walkIsland())
					stopWalk = run.use(controlWalk)
					if (retreat && !gate) {
						hud.walkedOut()
						sounds.walkedOut(start.at, sim.player)
					}
					presentWalk({ dt: 0 })
				},
			})
		})
		// The fight has its own coordinates. Put the lens there before this frame is drawn,
		// or one frame shows the World from where you stood in the fight's numbers.
		app.camera.update(0)
	}

	// The Studio link opens the island's editor straight away, as the Playground's does.
	if (params.has('editor')) openIslandEditor()

	// Behind Home there is time to let the graphics card compile beside us. Otherwise the first draw waits for it.
	// Three would also compile what is hidden. Hand it only what the first draw needs.
	const seen = { traverse: (fn) => app.scene.traverseVisible(fn), traverseVisible() {} }
	const ready =
		covered &&
		Promise.resolve(
			app.renderer.extensions.has('KHR_parallel_shader_compile') &&
				app.renderer.compileAsync(seen, app.camera.view, app.scene),
		)
			.catch(() => {})
			.then(() => {
				if (run.signal.aborted) return
				drawWhole(app)
				drawn = true
			})
	if (!covered) drawWhole(app)

	return {
		ready,
		snapshot: () => round?.snapshot() ?? { screen: 'walk' },
		apply: () => false,
		validFact: () => false,
	}
}
