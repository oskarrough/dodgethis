import * as THREE from 'three'
import { floorOutline } from '../lobby-floor.js'
import { buildMap } from '../map.js'
import { mapLayout, matchRecipe } from '../maps/all-maps.js'
import { tune } from '../tune.js'
import { towerLevel } from './campaign.js'
import levels from './jars-levels.json'
import { createJarSim, freeplay } from './jars-sim.js'
import T from './jars-tune.js'
import { createJarView } from './jars-view.js'
import { createCourt, createTower } from './tower.js'
import { towerPalette } from './tower-light.js'
import { addHighCity } from './high-city.js'

// The printed paving stops before the cliff. Use the same jagged outline as the visible isle.
function mesaFloor({ halfX, halfZ }) {
	const { margin, jag, step, seed } = tune.overthrowTerrain
	const rim = floorOutline({
		halfX: halfX + margin + jag,
		halfZ: halfZ + margin + jag,
		jag,
		step,
		seed,
	})
	return ({ x, z }) => {
		if (Math.abs(x) <= halfX && Math.abs(z) <= halfZ) return true
		let inside = false
		let a = rim.at(-1)
		for (const b of rim) {
			if (a.z > z !== b.z > z && x < a.x + ((z - a.z) * (b.x - a.x)) / (b.z - a.z)) inside = !inside
			a = b
		}
		return inside
	}
}

function mesaObstacles(layout) {
	const stone = tune.altamesa.view.waystone
	const m = tune.map
	return [
		...layout.boxes.map((b) => ({
			...b,
			height: b.kind === 'hedge' ? m.hedgeHeight : m.wallHeight,
		})),
		...layout.pillars.map((p) => ({
			...p,
			height: p.ruin === 'well' ? 0.62 : m.pillarHeight + m.capHeight,
		})),
		...layout.waystones.map((w) => ({ ...w, r: stone.radius, height: stone.height })),
	]
}

function createMesaTerrain(scene) {
	const group = new THREE.Group()
	group.name = 'jar-mesa-terrain'
	scene.add(group)
	const unbuild = buildMap(group, null, null, T.map)
	let disposed = false
	return {
		group,
		update(dt) {
			unbuild.update?.(dt)
		},
		dispose() {
			if (disposed) return
			disposed = true
			unbuild()
			group.removeFromParent()
		},
	}
}

export function jarCourtEncounter(level, ceramic) {
	if (level === towerLevel && ceramic) {
		const { seed, spawn, jars, boxes, zones } = ceramic
		return { title: String(level), seed, spawn, jars, boxes, zones }
	}
	return levels[level - 1] ?? freeplay()
}

// Keep the fixed geometry out of the editable draft. A draft without zones has removed them all.
export function jarCourtSimInput(draft, ceramic, range) {
	const layout = ceramic ? { ...ceramic, zones: [], ...draft } : draft
	if (!range) return layout
	// Keep targets on the upper walk and roof even with the waves switched off.
	const jars = ceramic?.herons
		? [...draft.jars, ...(draft.zones ?? [])]
		: draft.jars.length
			? draft.jars
			: (draft.zones ?? [])
	return { ...layout, range, jars }
}

// Horizontal exit frame at the destination spawn so floors meet flush and crossing stays level.
export function jarCourtDestination(court, radius) {
	const { spawn, jars } = court.encounter
	const exit = new THREE.Vector3(spawn.x, (spawn.y ?? 0) + radius, spawn.z)
	const normal = new THREE.Vector3(0, 0, 1)
	// The aqueduct's two jars flank an empty channel; look down the left walk.
	if (court.level === 2 && jars.length)
		normal.set(spawn.x - jars[0].x, 0, spawn.z - jars[0].z).normalize()
	return { exit, normal }
}

// Build a complete court (terrain, view, opening sim at t = 0) once so it can be previewed through
// a portal and carried forward on entry without a second build or a pre-arrival combat clock.
export function createJarCourt(
	scene,
	{ level, range = false, draft = null, sharedTerrain = null, visible = true },
) {
	const ceramic = level === towerLevel ? createTower() : createCourt(level)
	if (ceramic) ceramic.range = range
	const palette = ceramic ? towerPalette : matchRecipe(T.map).palette
	const ownsTerrain = !ceramic && !sharedTerrain
	const terrain = ceramic ? null : (sharedTerrain ?? createMesaTerrain(scene))
	let onFloor, obstacles
	if (ceramic) {
		onFloor = ceramic.onFloor
		obstacles = ceramic.stonework
	} else {
		const layout = mapLayout(T.map)
		onFloor = mesaFloor(layout.bounds)
		obstacles = mesaObstacles(layout)
	}
	const encounter = draft ?? jarCourtEncounter(level, ceramic)
	const group = new THREE.Group()
	group.name = level ? `jar-court-level-${level}` : 'jar-court-freeplay'
	group.visible = visible
	if (ownsTerrain) terrain.group.visible = visible
	scene.add(group)

	// Neighbouring courts can share the mesa across a portal, but not the skyline.
	const clearCity =
		level >= 3 && level <= 10
			? addHighCity(group, level, levels[level - 1].spawn, palette.light.dir)
			: null
	const view = createJarView(group, ceramic, range, { level, light: palette.light.dir })
	const sim = createJarSim(jarCourtSimInput(encounter, ceramic, range), obstacles, onFloor)
	view.setLayout(encounter)
	view.reset(sim.jars)
	if (!visible) {
		view.draw(sim.frame(), {
			cameraState: { eye: group.position, target: group.position },
			preview: true,
		})
	}

	let disposed = false
	return {
		level,
		range,
		ceramic,
		terrain,
		palette,
		onFloor,
		obstacles,
		encounter,
		group,
		view,
		sim,
		forSim(nextDraft = encounter) {
			return jarCourtSimInput(nextDraft, ceramic, range)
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
