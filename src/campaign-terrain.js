import * as THREE from 'three'
import { floorOutline } from './modes/moba/lobby-floor.js'
import { buildGround } from './modes/moba/map-ground.js'
import altamesa from './modes/moba/maps/altamesa/altamesa.js'
import * as views from './modes/moba/maps/altamesa/altamesa-view.js'
import { tune } from './modes/moba/tune.js'
import { sweepObstacles } from './modes/moba/obstacles.js'
import { look } from './modes/moba/look.js'
import { restyle } from './modes/moba/restyle.js'
import { createPathPlanner } from './modes/moba/path.js'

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
		...layout.waystones.map((w) => ({
			...w,
			r: stone.radius,
			height: stone.height,
			...(import.meta.env?.DEV && { arrivalLabel: 'waystone' }),
		})),
	]
}

function createMesaTerrain(scene) {
	const group = new THREE.Group()
	group.name = 'altamesa-terrain'
	scene.add(group)
	const unbuild = buildGround(group, altamesa, views, 'altamesa')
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

// The campaign borrows Altamesa's ground and the same paths across it as the dungeon.
// Keep the map registry and the rules of the other games out of the campaign.
export function prepareMesa(map) {
	map.dispose()
	restyle()
	return {
		navigation: { sweepObstacles, createPathPlanner, bounds: tune.altamesa },
		glow: look.glow,
		palette: altamesa.palette,
		buildTerrain: createMesaTerrain,
		ground() {
			const layout = altamesa.layout()
			return { onFloor: mesaFloor(layout.bounds), obstacles: mesaObstacles(layout) }
		},
	}
}
