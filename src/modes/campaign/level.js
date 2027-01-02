import * as THREE from 'three'
import { catalogue, heltborgLevel } from './catalogue.js'
import { createSimulation } from './sim.js'
import playground from './playground.json'
import { createLevelView } from './view.js'
import { buildApproachCourt, buildHeltborg, heltborgBuildings } from './courts/architecture.js'
import { ownCourt } from './courts/own-court.js'
import { closedCourt } from './courts/archipelago.js'
import { moonlight } from './courts/night.js'
import { clayPalette } from './courts/light.js'
import { addHighCity } from './courts/high-city.js'

// Use the authored encounter with the buildings placed in the editor.
export function levelEncounter(level, architecture) {
	if (level === heltborgLevel && architecture) {
		const { seed, spawn, jars, boxes, zones, buildings } = architecture
		return { title: catalogue.get(level).title, seed, spawn, jars, boxes, zones, buildings }
	}
	const authored = catalogue.get(level)?.encounter
	if (authored && architecture?.buildings) return { ...authored, buildings: architecture.buildings }
	return authored ?? structuredClone(playground)
}

// A draft without a buildings list keeps the authored ones; an empty list has removed them.
function levelBuildings(level, draft) {
	if (draft?.buildings) return draft.buildings
	return level === heltborgLevel
		? heltborgBuildings
		: (catalogue.get(level)?.encounter?.buildings ?? [])
}

// Cut the fixed courts with a draft's buildings. Placed architecture is solid, so it
// belongs to the clay world that walks the player, not to the editable boxes.
export function buildArchitecture(level, draft, range) {
	const buildings = levelBuildings(level, draft)
	const architecture =
		ownCourt(level, draft ?? catalogue.get(level)?.encounter) ??
		(level === heltborgLevel ? buildHeltborg(buildings) : buildApproachCourt(level, buildings))
	if (architecture) architecture.range = range
	return architecture
}

const sameList = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b ?? [])

// Keep the fixed geometry out of the editable draft. A draft without zones has removed them all.
export function simulationLayout(draft, architecture, range) {
	const layout = architecture ? { ...architecture, zones: [], ...draft } : draft
	return range ? { ...layout, range } : layout
}

// Horizontal exit frame at the destination spawn so floors meet flush and crossing stays level.
export function portalExit(destination, radius) {
	const { spawn } = destination.encounter
	const exit = new THREE.Vector3(spawn.x, (spawn.y ?? 0) + radius, spawn.z)
	return { exit, normal: new THREE.Vector3(0, 0, 1) }
}

const courtSun = new Map([
	[3, clayPalette.light.dir],
	[6, clayPalette.light.dir],
	[7, clayPalette.light.dir],
	[9, clayPalette.light.dir],
	[10, clayPalette.light.dir],
	[12, [-1.1, 1, 0.72]],
	[13, [-0.86, 1, 0.41]],
	// Low over your left shoulder: the Heron behind you throws his shadow onto the pot ahead.
	[14, [-1.5, 1, 0.9]],
	[15, [-1, 1, 0.38]],
	[20, [-1.22, 1, 0.54]],
	[21, [-0.72, 1, 0.5]],
	[22, [-0.9, 1, 0.62]],
	[23, [-0.96, 1, 0.28]],
	[25, [-0.62, 1, 0.55]],
	[28, [0.6, 1, 2.05]],
	// Over your left shoulder: the door, its keeper and the tower behind them all stand in the sun.
	[31, [-0.72, 1, 0.8]],
])

// Build a playable level (terrain, view, opening sim at t = 0) once so it can be previewed through
// a portal and carried forward on entry without a second build or a pre-arrival combat clock.
export function buildLevel(
	scene,
	mesa,
	{
		level,
		range = false,
		draft = null,
		sharedTerrain = null,
		visible = true,
		island,
		lanterns,
		hop,
	},
) {
	const architecture = island ? island.architecture : buildArchitecture(level, draft, range)
	// World keeps its own paving and skyline, unless a room brings its own (`ownSky`). The flat encounters still walk
	// the numbered mesa, right down to its pillars and Snapper navigation.
	const showMesa = (!island || island.ownSky) && !architecture
	// The king may borrow another island's walls without taking its number.
	const court = island?.courtLevel ?? level
	const mesaPalette = showMesa ? mesa.palette() : clayPalette
	const sun = courtSun.get(court)
	const palette = sun ? { ...mesaPalette, light: { ...mesaPalette.light, dir: sun } } : mesaPalette
	const ownsTerrain = showMesa && !sharedTerrain
	const terrain = showMesa ? (sharedTerrain ?? mesa.buildTerrain(scene)) : null
	const { onFloor, obstacles } = architecture
		? { onFloor: architecture.onFloor, obstacles: architecture.stonework }
		: mesa.ground()
	const encounter = island?.encounter ?? draft ?? levelEncounter(level, architecture)
	const group = new THREE.Group()
	group.name = level ? `level-${level}` : 'playground'
	group.visible = visible
	if (ownsTerrain) terrain.group.visible = visible
	scene.add(group)

	// Neighbouring courts can share the mesa across a portal, but not the skyline.
	const clearCity =
		showMesa && ((court >= 3 && court <= 10) || sun)
			? addHighCity(group, court, levelEncounter(court).spawn, palette.light.dir)
			: null
	const lamplit = encounter.nido ? catalogue.get(court)?.lamplit : lanterns
	const view = createLevelView(group, architecture, range, {
		level: court,
		lamplit,
		light: palette.light.dir,
		lowSun: encounter.lowSun,
		island,
		court: island && !showMesa && !architecture ? closedCourt(court, obstacles) : null,
	})
	const sim = createSimulation(
		simulationLayout(encounter, architecture, range),
		obstacles,
		onFloor,
		mesa.navigation,
		{ hop },
	)
	view.setLayout(encounter)
	view.reset(sim.jars)
	if (!visible) {
		view.draw(sim.frame(), {
			cameraState: { eye: group.position, target: group.position },
			preview: true,
		})
	}

	// True when a draft stands among the same buildings this court was cut with.
	// Otherwise remount: the clay world that walks the player has to be cut again.
	const sameBuildings = (nextDraft) =>
		!architecture || sameList(levelBuildings(level, nextDraft), architecture.buildings)
	// The collision a draft would play on, without building a view. Kept for one building set.
	let world = null
	function worldFor(nextDraft = encounter) {
		if (sameBuildings(nextDraft)) return { architecture, obstacles, onFloor }
		const key = JSON.stringify(levelBuildings(level, nextDraft))
		if (world?.key !== key) {
			const cut = buildArchitecture(level, nextDraft, range)
			world = { key, architecture: cut, obstacles: cut.stonework, onFloor: cut.onFloor }
		}
		return world
	}

	let disposed = false
	return {
		level,
		range,
		architecture,
		terrain,
		palette: encounter.nido && !lamplit ? { ...palette, grade: moonlight } : palette,
		onFloor,
		obstacles,
		encounter,
		group,
		view,
		sim,
		sameBuildings,
		worldFor,
		forSim(nextDraft = encounter) {
			return simulationLayout(nextDraft, worldFor(nextDraft).architecture, range)
		},
		setVisible(shown, { includeTerrain = true } = {}) {
			group.visible = shown
			if (includeTerrain && terrain) terrain.group.visible = shown
		},
		updateTerrain(dt) {
			terrain?.update(dt)
		},
		dispose({ keepTerrain = false } = {}) {
			if (disposed) return
			disposed = true
			view.dispose()
			clearCity?.()
			group.removeFromParent()
			if (!keepTerrain) terrain?.dispose()
		},
	}
}
