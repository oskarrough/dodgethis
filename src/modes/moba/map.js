import { tune as coreTune } from '../../core/tune.js'
import { DEFAULT_MAP, maps, mapLayout } from './maps/all-maps.js'
import mapViews from './maps/all-map-views.js'
import { buildGround } from './map-ground.js'

// Selection, loading and gameplay share this owner, not the browser's dodgeball world.
// The kernel aborts the previous run before starting its successor.
export function createMapScope(scene, rapier, step) {
	let world = null
	let unbuild = null
	let live = null
	let built = null
	return {
		// `kind` (a map id) picks the terrain: its map's ground (maps/all-map-views.js), the lane, or the lobby.
		// Switching rebuilds the terrain on the same world; the previous run is already aborted.
		start(run, create, kind = DEFAULT_MAP) {
			if (live) throw new Error('MOBA already has a live sim')
			const RAPIER = typeof rapier === 'function' ? rapier() : rapier
			if (!world && RAPIER) {
				world = new RAPIER.World({ x: 0, y: coreTune.physics.gravity, z: 0 })
				world.timestep = step
			}
			// Authored layouts read tune on restart; rebuild visuals and colliders together.
			if (built !== kind || kind === 'lobby' || mapLayout(kind).settings) {
				unbuild?.()
				unbuild = buildMap(scene, world, RAPIER, kind)
				built = kind
			}
			const releaseWorld = world ? run.debug.world(world) : null
			live = create(world)
			const owned = live
			run.signal.addEventListener(
				'abort',
				() => {
					live = null
					try {
						owned.dispose()
					} finally {
						releaseWorld?.()
						if (kind !== 'lobby') {
							unbuild?.()
							unbuild = null
							built = null
						}
					}
				},
				{ once: true },
			)
			return owned
		},
		update(dt) {
			unbuild?.update?.(dt)
		},
		dispose() {
			if (live) throw new Error('Dispose the MOBA sim before its map')
			unbuild?.()
			unbuild = null
			built = null
			world?.free()
			world = null
		},
	}
}

export function buildMap(scene, world, RAPIER, kind = DEFAULT_MAP) {
	const map = maps[kind] ?? maps[DEFAULT_MAP]
	const views = mapViews[kind] ?? {}
	const ground = views.ground ?? mapViews[DEFAULT_MAP].ground
	return buildGround(scene, map, { ...views, ground }, kind, world, RAPIER)
}
