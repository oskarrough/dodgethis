import * as THREE from 'three'
import { floorOutline } from '../lobby-floor.js'
import { buildMap } from '../map.js'
import { mapLayout, matchRecipe } from '../maps/all-maps.js'
import { tune } from '../tune.js'
import { finaleLevel, towerLevel } from './campaign.js'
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
	if (level === finaleLevel) {
		// The same balcony, already drawing breath as the causeway appears.
		const balcony = ceramic.jars.find((jar) => jar.opening?.flight)
		const [, viaduct, east, west] = ceramic.floors
		return {
			title: String(level),
			seed: ceramic.seed,
			spawn: { ...ceramic.spawn, pitch: 0.21 },
			boxes: [],
			jars: [
				{ ...balcony, fireAt: 0.24, opening: { range: 32, z: 38, flight: 1.35 } },
				// The centre sees the gate. The others cover the west flight,
				// the far side of the red piers and the turn onto the east stair.
				{ preset: 'tall', x: 0, y: viaduct, z: -3.72, fireAt: 2, opening: { range: 12 } },
				{ preset: 'big', x: -7.25, y: viaduct, z: -6.4, fireAt: 3.1, opening: { range: 9 } },
				{ preset: 'small', x: -3.35, y: viaduct, z: -7.6, fireAt: 4.2, opening: { range: 5 } },
				{ preset: 'tall', x: 6.85, y: viaduct, z: -7.5, fireAt: 5.3, opening: { range: 8 } },
				// A low throw from the inner shelf, a puffer behind the return,
				// then the long bill of Botijo through the window on the right.
				{ preset: 'big', x: 3, y: east, z: 1.45, fireAt: 6.4, opening: { range: 5.7 } },
				{ preset: 'small', x: 5.6, y: east, z: 6.65, fireAt: 7.5, opening: { range: 5.2 } },
				{ preset: 'tall', x: 12.35, y: east, z: 7.45, fireAt: 8.6, opening: { range: 7.2 } },
				// Return fire across the well, over the gate and from the west turn.
				{ preset: 'tall', x: -2.65, y: west, z: -2.95, fireAt: 9.7, opening: { range: 11 } },
				{ preset: 'tall', x: -2.05, y: west, z: 12.22, fireAt: 10.8, opening: { range: 7.2 } },
				{ preset: 'small', x: -7.85, y: west, z: 7.75, fireAt: 11.9, opening: { range: 5.5 } },
			],
		}
	}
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
	// A waves-only draft still gets stationary targets, one at each zone centre.
	const jars = draft.jars.length ? draft.jars : (draft.zones ?? [])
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
	const ceramic =
		level === towerLevel || level === finaleLevel
			? createTower(level === finaleLevel)
			: createCourt(level)
	if (level === finaleLevel) ceramic.herons = true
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
