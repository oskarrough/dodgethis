import * as THREE from 'three'
import levels from '../levels.json'
import { heltborgLevel } from '../progress.js'
import { bellStairDevices, buildBellStair, kerbGap } from './aqueduct-bell.js'
import { buildStatueRoom, statuePortal, statueRoomDevices } from './statue-room.js'
import { buildDrainPool, drainDevices } from './aqueduct-drain.js'
import { buildChairTerrace, chairDevices } from './chair-terrace.js'
import { buildDoorkeeperLodge, doorkeeperDevices } from './doorkeeper-lodge.js'
import { buildBasin, buildWaterLanding, ferryGap } from './aqueduct-ferry.js'
import { channelOutletGap } from './aqueduct-current.js'
import {
	buildRoomStair,
	buildTowerRoom,
	buildTowerStair,
	towerGap,
	towerRoom,
	towerTree,
} from './aqueduct-tower.js'
import { addWheelCollision } from './potter-room.js'
import { aqueduct, buildHeltborg, clayWorld, pottersYard, seatKerbs } from './architecture.js'
import { pigment } from './architecture-view.js'
import { courtyardTree, courtyardWall } from './courtyard.js'
import { buildLoggiaStair, lowerCourts } from './lower-courts.js'
import {
	buildOrchardStair,
	buildSluiceCage,
	sluiceLanding,
	sluiceLookout,
	sluiceLookoutDevices,
	upperCourts,
} from './upper-courts.js'
import { bathsBell } from './still-water.js'
import { buildChaseTerrace } from './chase-doors.js'
import { buildGlazierPorch, glazierGap } from './glazier-door.js'
import { buildCrackedKiln, crackedKilnSpots, shaftMouth } from './cracked-kiln.js'
import { clayColors, clayPalette } from './light.js'
import { buildArchRoute } from './arch-route.js'
import { buildOrchardLoft, loftDevices } from './orchard-loft.js'
import { buildBellGable } from './bell-gable.js'
import { buildWorkshop } from './workshop.js'
import { buildWheelTerrace } from './wheel-door.js'
import { buildGableRails, holdOnFirstRoad } from './route-rails.js'
import { buildCopycatLedge, buildRaceRails, buildWestRails } from './west-bridge.js'
import { buildLasagnaTower, lasagnaGap } from './lasagna-tower.js'
import {
	buildRegions,
	pennantPosts,
	pennantSpots,
	regionGaps,
	regionNames,
	sunLouvres,
} from './regions.js'

const sun = new THREE.Vector3(...clayPalette.light.dir).divideScalar(clayPalette.light.dir[1])

// Raise a vault's small openings with the island, as its sill and spring are raised.
function liftLights(options, dy) {
	if (!dy || !options?.lights?.length) return options
	const lights = options.lights.map(([cx, sill, r, shoulder, h]) => [
		cx,
		sill + dy,
		r,
		shoulder + dy,
		h,
	])
	return { ...options, lights }
}

// Mirror every solid form from an island's local clayWorld into the shared world collider.
function mirrorWorld(local, collision, offset) {
	let scenery = false
	const { x: ox, y: oy, z: oz } = offset
	return {
		block(clay, x, z, w, d, low, top, bevel) {
			if (!scenery) collision.block(clay, x + ox, z + oz, w, d, low + oy, top + oy, bevel)
			return local.block(clay, x, z, w, d, low, top, bevel)
		},
		dome(clay, x, z, y, radius) {
			local.dome(clay, x, z, y, radius)
		},
		vault(clay, x, z, w, d, low, top, radius, spring, options) {
			local.vault(clay, x, z, w, d, low, top, radius, spring, options)
			if (scenery) return
			collision.vault(
				clay,
				x + ox,
				z + oz,
				w,
				d,
				low + oy,
				top + oy,
				radius,
				spring + oy,
				liftLights(options, oy),
			)
		},
		backdrop(on = true) {
			scenery = on
			local.backdrop(on)
		},
		get geometry() {
			return local.geometry
		},
	}
}

// Compute a local sun-plate frame covering an island's forms with margin for cast shadows.
function localPrint(forms, n = 320) {
	let minX = Infinity,
		maxX = -Infinity,
		minZ = Infinity,
		maxZ = -Infinity
	for (const f of forms) {
		const r = f.radius ?? (f.feet ? f.feet[0][0] : Math.max(f.w, f.d) / 2)
		const hx = f.radius ? r : f.feet ? (f.side ? f.d / 2 : r) : f.w / 2
		const hz = f.radius ? r : f.feet ? (f.side ? r : f.d / 2) : f.d / 2
		minX = Math.min(minX, f.x - hx)
		maxX = Math.max(maxX, f.x + hx)
		minZ = Math.min(minZ, f.z - hz)
		maxZ = Math.max(maxZ, f.z + hz)
	}
	const cx = (minX + maxX) / 2
	const cz = (minZ + maxZ) / 2
	const width = Math.max(maxX - minX, maxZ - minZ) + 14
	return { n, width, x: cx - width / 2, z: cz - width / 2, sun }
}

// Split a 1D interval [start, end] around sorted gaps [lo, hi].
function splitSpan(start, end, gaps) {
	const kept = []
	let cur = start
	for (const [lo, hi] of [...gaps].sort((a, b) => a[0] - b[0])) {
		const a = Math.max(cur, lo)
		if (a - cur > 0.12) kept.push([cur, a])
		cur = Math.max(cur, hi)
	}
	if (end - cur > 0.12) kept.push([cur, end])
	return kept
}

// Return gaps along a wall's long axis for every doorway intersecting the wall box.
function wallGaps(x0, x1, z0, z1, alongZ, doors) {
	const gaps = []
	for (const d of doors) {
		if (x1 <= d.x - d.halfX || x0 >= d.x + d.halfX) continue
		if (z1 <= d.z - d.halfZ || z0 >= d.z + d.halfZ) continue
		gaps.push(alongZ ? [d.z - d.halfZ, d.z + d.halfZ] : [d.x - d.halfX, d.x + d.halfX])
	}
	return gaps
}

// Orchard's west pavilion (base, arched hall, tree roof), reached from the bridge:
// its visible stone takes feet and balls, the arch stays open.
const footedStone = {
	// The west loggia's floor, arcade and sills, so its stair leads somewhere you can stand.
	4: [
		[-15.83, -0.08],
		...[-3.58, -0.08, 3.42].flatMap((z) => [
			[-16.44, z],
			[-17.08, z],
		]),
	],
	7: [
		[-16.12, 19.25],
		[-16.14, 17.26],
		[-16.16, 22.06],
	],
}

// Extra World-only plantings for islands that otherwise stand bare of trees. Every tree roots
// in either an existing terrace or an outer stone bastion descending cleanly with the plinth.
const courtPlantings = {
	3: {
		blocks: [['biscuit', -12.0, 6.55, 3.3, 2.7, -11, 2.4, 0.14]],
		trees: [[-12.0, 6.55, 2.4, 0.68]],
	},
	5: {
		trees: [
			[-17.3, -28.7, 12.88, 0.74],
			[-3.0, -28.7, 12.88, 0.6],
		],
	},
	9: {
		blocks: [
			['biscuit', 34.6, -3.05, 4.8, 2.9, -11, 2.6, 0.14],
			['oxide', 23.2, -26.85, 4.2, 2.9, -11, 4.2, 0.14],
		],
		trees: [
			[33.5, -3.05, 2.6, 0.78],
			[35.7, -2.95, 2.6, 0.54],
			[23.2, -26.85, 4.2, 0.74],
		],
	},
	10: {
		blocks: [
			['biscuit', -11.0, 10.85, 4.4, 2.9, -11, 2.6, 0.14],
			['oxide', -1.2, -10.85, 3.6, 2.9, -11, 3.0, 0.14],
		],
		trees: [
			[-11.0, 10.85, 2.6, 0.72],
			[-1.2, -10.85, 3.0, 0.66],
		],
	},
}

// The Puffers' court on Level 3. Its two travel doors have gates that rise for a round.
const puffersCourt = {
	level: 3,
	cx: -27,
	cz: 76,
	y: 0.9,
	gated: true,
	doors: [
		{ axis: 'z', x: -19.25, z: 76.5, width: 3.4 },
		{ axis: 'z', x: -34.75, z: 76.5, width: 3.4 },
	],
}

// During a round the numbered simulation owns all collision. Draw the same stone
// without cutting the travel doors, including any cuts that nick an interior wall.
// Where the doors have gates, the World's view raises those in the doorways instead.
export function closedCourt(level, obstacles) {
	const spec = level === puffersCourt.level ? puffersCourt : { level }
	return buildCourtIsland(null, spec, obstacles)
}

// Convert one of levels 3..10 into a floating clay island with punched perimeter doorways.
function buildCourtIsland(collision, spec, obstacles = []) {
	const { level, cx, cz, y, doors = [], gated } = spec
	const { boxes } = levels[level - 1]
	let minX = Infinity,
		maxX = -Infinity,
		minZ = Infinity,
		maxZ = -Infinity
	for (const b of boxes) {
		minX = Math.min(minX, b.x - b.halfX)
		maxX = Math.max(maxX, b.x + b.halfX)
		minZ = Math.min(minZ, b.z - b.halfZ)
		maxZ = Math.max(maxZ, b.z + b.halfZ)
	}
	const midX = (minX + maxX) / 2
	const midZ = (minZ + maxZ) / 2
	const sizeX = maxX - minX
	const sizeZ = maxZ - minZ
	const offset = { x: cx - midX, y, z: cz - midZ }
	const gates = []
	const local = clayWorld()
	const w = collision ? mirrorWorld(local, collision, offset) : local
	const parts = []

	// The plinth projects under the bridges. Draw its lip halfway between the bridge
	// and the paving so the two stones never fight for depth. Footing stays at y = 0.
	const pavingY = 0.018
	const deckClay = level === 5 ? 'celadon' : level >= 9 ? 'slate' : 'biscuit'
	const plinth = w.block(deckClay, midX, midZ, sizeX + 0.9, sizeZ + 0.9, -11, 0, 0.18)
	if (collision && doors.length) plinth.top = pavingY / 2

	// Convert doorway specs (given in world XZ) into local court coordinates with generous depth.
	const localDoors = doors.map((d) => ({
		x: d.x - offset.x,
		z: d.z - offset.z,
		halfX: d.axis === 'x' ? d.width / 2 : 1.8,
		halfZ: d.axis === 'z' ? d.width / 2 : 1.8,
		top: d.height ?? 2.8,
	}))

	function emitWall(box, clay, options = {}) {
		const along = box.halfZ > box.halfX
		const x0 = box.x - box.halfX,
			x1 = box.x + box.halfX
		const z0 = box.z - box.halfZ,
			z1 = box.z + box.halfZ
		const gaps = wallGaps(x0, x1, z0, z1, along, localDoors)
		if (!gaps.length) {
			courtyardWall(w.block, box, clay, options)
			return
		}
		const segments = splitSpan(along ? z0 : x0, along ? z1 : x1, gaps)
		for (const [a, b] of segments) {
			const seg = along
				? {
						x: box.x,
						z: (a + b) / 2,
						halfX: box.halfX,
						halfZ: (b - a) / 2,
						height: box.height,
					}
				: {
						x: (a + b) / 2,
						z: box.z,
						halfX: (b - a) / 2,
						halfZ: box.halfZ,
						height: box.height,
					}
			courtyardWall(w.block, seg, clay, options)
		}
		// Tall walls frame their doorway with an overhead stone lintel; low walls stay open to sky.
		const lintelLow = 2.75
		if (gated)
			for (const [a, b] of gaps)
				gates.push({
					x: along ? box.x : (a + b) / 2,
					z: along ? (a + b) / 2 : box.z,
					width: along ? box.halfX * 1.4 : b - a,
					depth: along ? b - a : box.halfZ * 1.4,
					height: Math.min(box.height, lintelLow),
				})
		if (box.height > lintelLow + 0.35) {
			const cap = options.cap ?? clay
			for (const [lo, hi] of gaps) {
				const a = Math.max(along ? z0 : x0, lo)
				const b = Math.min(along ? z1 : x1, hi)
				if (b - a < 0.2) continue
				w.block(
					cap,
					along ? box.x : (a + b) / 2,
					along ? (a + b) / 2 : box.z,
					along ? box.halfX * 2 : b - a,
					along ? b - a : box.halfZ * 2,
					lintelLow,
					box.height,
					0.1,
				)
			}
		}
	}

	const drawn = new Set()
	const elevations = []
	if (level >= 3 && level <= 8) {
		const build = level <= 5 ? lowerCourts : upperCourts
		build(level, boxes, {
			wall(box, clay, options) {
				drawn.add(box)
				emitWall(box, clay, options)
			},
			on(_supports, draw) {
				elevations.push(draw)
			},
		})
	}
	// Levels 9 and 10 (and any unregistered boxes) get warm ceramic finishes so they match the city.
	for (const [i, box] of boxes.entries()) {
		if (drawn.has(box)) continue
		const clay =
			level === 9
				? i === 0 || i >= 9
					? 'porcelain'
					: i <= 3
						? 'oxide'
						: 'biscuit'
				: i <= 3
					? 'biscuit'
					: 'oxide'
		const cap = level === 9 && i <= 3 ? 'sand' : level === 10 && i <= 3 ? 'porcelain' : clay
		emitWall(box, clay, { cap, piers: i <= 3 ? 4.5 : undefined })
	}

	if (collision && level === 7) buildOrchardStair(w)
	if (collision && level === 4) buildLoggiaStair(w)

	// Decorative upper storeys stay non-colliding; split low backing blocks that would plug a door.
	w.backdrop()
	for (const draw of elevations) {
		draw({
			block(clay, x, z, bw, bd, low, top, bevel) {
				const footed = collision && footedStone[level]?.some(([fx, fz]) => fx === x && fz === z)
				// Collision follows the stone as drawn, doorway cuts included.
				const put = (px, pz, pw, pd, pl, pt) => {
					local.block(clay, px, pz, pw, pd, pl, pt, bevel)
					if (footed)
						collision.block(
							clay,
							px + offset.x,
							pz + offset.z,
							pw,
							pd,
							pl + offset.y,
							pt + offset.y,
							bevel,
						)
				}
				if (low < 2.6) {
					const along = bd > bw
					const x0 = x - bw / 2,
						x1 = x + bw / 2
					const z0 = z - bd / 2,
						z1 = z + bd / 2
					const gaps = wallGaps(x0, x1, z0, z1, along, localDoors)
					if (gaps.length) {
						for (const [a, b] of splitSpan(along ? z0 : x0, along ? z1 : x1, gaps)) {
							if (along) put(x, (a + b) / 2, bw, b - a, low, top)
							else put((a + b) / 2, z, b - a, bd, low, top)
						}
						if (top > 3.1) put(x, z, bw, bd, 2.85, top)
						return
					}
				}
				put(x, z, bw, bd, low, top)
			},
			vault(clay, x, z, ...rest) {
				local.vault(clay, x, z, ...rest)
				if (collision && footedStone[level]?.some(([fx, fz]) => fx === x && fz === z)) {
					const [width, depth, low, top, radius, spring, options] = rest
					collision.vault(
						clay,
						x + offset.x,
						z + offset.z,
						width,
						depth,
						low + offset.y,
						top + offset.y,
						radius,
						spring + offset.y,
						liftLights(options, offset.y),
					)
				}
			},
			dome: (clay, x, z, ...rest) => local.dome(clay, x, z, ...rest),
			tree: (x, z, ty, size) => courtyardTree(parts, x, z, ty, size),
		})
	}
	const planting = courtPlantings[level]
	if (planting) {
		for (const args of planting.blocks ?? []) local.block(...args)
		for (const [x, z, ty, size] of planting.trees ?? []) courtyardTree(parts, x, z, ty, size)
	}
	for (const form of local.geometry.forms) form.segments = 1

	// Staggered paving sheet on the courtyard floor, matching courtyard.js.
	const floor = new THREE.PlaneGeometry(sizeX, sizeZ).toNonIndexed()
	floor.rotateX(-Math.PI / 2).translate(midX, pavingY, midZ)
	parts.push(pigment(floor, level === 5 ? '#eddcc8' : level >= 9 ? '#e7d5bc' : '#f1cc9e', -2))

	// The four council pillars are part of the mesa beneath level 10, not editable walls.
	for (const { x, z, r, height } of obstacles) {
		if (!r || x + r <= minX || x - r >= maxX || z + r <= minZ || z - r >= maxZ) continue
		const pillar = new THREE.CylinderGeometry(r, r, height, 32).toNonIndexed()
		parts.push(pigment(pillar.translate(x, height / 2, z), clayColors.biscuit))
	}

	if (!collision) return { forms: local.geometry.forms, parts }
	return {
		name: `island-level-${level}`,
		level,
		offset,
		deck: { x: cx, y, z: cz, halfX: sizeX / 2, halfZ: sizeZ / 2 },
		forms: local.geometry.forms,
		parts,
		gates,
		print: localPrint(local.geometry.forms),
	}
}

// Axis-aligned stone bridge or stair flight with low side kerbs and deep viaduct arches below.
function addBridge(
	local,
	collision,
	{ from, to, width = 3.2, clay = 'sand', kerb = 'biscuit', retreat },
) {
	const [x0, y0, z0] = from
	const [x1, y1, z1] = to
	const alongZ = Math.abs(z1 - z0) >= Math.abs(x1 - x0)
	const len = alongZ ? Math.abs(z1 - z0) : Math.abs(x1 - x0)
	const dy = y1 - y0
	const steps = Math.abs(dy) < 1e-4 ? 0 : Math.max(1, Math.ceil(Math.abs(dy) / 0.225))
	const w = mirrorWorld(local, collision, { x: 0, y: 0, z: 0 })
	const kerbW = 0.26
	const kerbOff = width / 2 + kerbW / 2

	if (steps === 0) {
		const cx = (x0 + x1) / 2
		const cz = (z0 + z1) / 2
		w.block(
			clay,
			cx,
			cz,
			alongZ ? width : len + 0.16,
			alongZ ? len + 0.16 : width,
			y0 - 0.85,
			y0,
			0.06,
		)
		for (const s of [-1, 1]) {
			w.block(
				kerb,
				alongZ ? cx + s * kerbOff : cx,
				alongZ ? cz : cz + s * kerbOff,
				alongZ ? kerbW : len,
				alongZ ? len : kerbW,
				y0 - 0.6,
				y0 + 0.34,
				0.05,
			)
		}
	} else {
		const tread = len / steps
		// The last tread meets the landing flush. Only the flight beyond it leads away.
		const flight = retreat ? mirrorWorld(local, retreat, { x: 0, y: 0, z: 0 }) : w
		for (let i = 0; i < steps; i++) {
			const stone = i === steps - 1 ? w : flight
			const t = (i + 0.5) / steps
			const cx = x0 + (x1 - x0) * t
			const cz = z0 + (z1 - z0) * t
			let top = y0 + dy * ((i + 1) / steps)
			if (Math.abs(top) < 1e-4) top = 0.002
			const slab = tread + 0.04
			stone.block(clay, cx, cz, alongZ ? width : slab, alongZ ? slab : width, top - 0.9, top, 0.035)
			for (const s of [-1, 1]) {
				stone.block(
					kerb,
					alongZ ? cx + s * kerbOff : cx,
					alongZ ? cz : cz + s * kerbOff,
					alongZ ? kerbW : slab,
					alongZ ? slab : kerbW,
					top - 0.65,
					top + 0.3,
					0.04,
				)
			}
		}
	}

	// Viaduct piers and arches underneath so bridges read as stone masonry above the clouds.
	const spanCount = Math.max(1, Math.round(len / 5.5))
	const spanLen = len / spanCount
	local.backdrop()
	for (let i = 0; i < spanCount; i++) {
		const t = (i + 0.5) / spanCount
		const cx = x0 + (x1 - x0) * t
		const cz = z0 + (z1 - z0) * t
		const archTop =
			Math.min(y0, y1) +
			Math.abs(dy) * (dy >= 0 ? i / spanCount : (spanCount - 1 - i) / spanCount) -
			0.65
		const r = Math.min(spanLen * 0.34, 1.9)
		local.vault(
			'oxide',
			cx,
			cz,
			spanLen,
			width * 0.86,
			archTop - 16,
			archTop,
			r,
			archTop - r - 0.8,
			{
				side: alongZ,
				rise: r * 1.05,
				bevel: 0.1,
			},
		)
	}
}

// Square stone landing for L-turns and the Heltborg causeway forecourt.
function addLanding(
	local,
	collision,
	{ cx, cz, y, w: width, d: depth, clay = 'slate', kerb = 'celadon', open = [] },
) {
	const mw = mirrorWorld(local, collision, { x: 0, y: 0, z: 0 })
	mw.block(clay, cx, cz, width, depth, y - 10, y, 0.12)
	const kerbs = []
	const sides = {
		north: [cx, cz - depth / 2 + 0.14, width, 0.28],
		south: [cx, cz + depth / 2 - 0.14, width, 0.28],
		west: [cx - width / 2 + 0.14, cz, 0.28, depth],
		east: [cx + width / 2 - 0.14, cz, 0.28, depth],
	}
	for (const [dir, [kx, kz, kw, kd]] of Object.entries(sides)) {
		if (open.includes(dir)) continue
		kerbs.push(mw.block(kerb, kx, kz, kw, kd, y - 0.3, y + 0.35, 0.05))
	}
	seatKerbs(y, kerbs)
}

const BETWEEN = {
	...regionNames,
	'bridge-approach': 'Bridge approach',
	forecourt: 'Forecourt',
	basin: 'Aqueduct quay',
	water: 'Water',
	drain: 'Drowned Stair',
	lasagna: 'Lasagna’s tower',
	workshop: 'The potter’s workshop',
	wheel: 'The potter’s wheel',
	'aqueduct-spans': 'Aqueduct bridges',
	'bridges-west': 'West bridges',
	doorkeeper: 'The doorkeeper’s lodge',
	glazier: 'The glazier’s porch',
	chases: 'The chases',
	'orchard-loft': 'The Orchard’s loft',
	'bridges-east': 'East bridges',
}

export function placeName(island) {
	if (!island) return 'the World'
	if (island.heltborg) return 'Heltborg'
	if (island.level === 1) return "Level 1, Potter's Yard"
	return island.level ? `Level ${island.level}` : (BETWEEN[island.name] ?? 'Bridges')
}

// The island whose stone is nearest, by distance to its footprint (a form's offset is its corner
// of the plan, not its middle). Level 0 is the bridges and landings between islands.
export function nearestIsland(archipelago, at) {
	let best = Infinity
	let nearest = null
	for (const island of archipelago.islands) {
		if (island.door) continue
		const { x: ox, y: oy, z: oz } = island.offset
		for (const f of island.forms) {
			if (!f.w) continue
			const d = Math.hypot(
				Math.max(Math.abs(at.x - ox - f.x) - f.w / 2, 0),
				Math.max(Math.abs(at.z - oz - f.z) - f.d / 2, 0),
				Math.max(f.low + oy - at.y, at.y - (f.top + oy), 0),
			)
			if (d >= best) continue
			best = d
			nearest = island
		}
	}
	return nearest
}

// Whether the player is standing where a sleeping portal is earned.
export const earns = (earned, p) =>
	p.grounded &&
	Math.abs(p.y - earned.y) < 0.1 &&
	Math.abs(p.x - earned.x) <= earned.halfX &&
	Math.abs(p.z - earned.z) <= earned.halfZ

export function buildArchipelago() {
	const collision = clayWorld()
	const islands = []
	let crackedKiln = null
	const devices = [] // the world's own plates, bells and doors, in world coordinates

	// 1. Heltborg stays at (0, 0, 0) so its sun plate, garden, inkcaps and Great Gate stay intact.
	const tower = buildHeltborg()
	// The forecourt and its kerb leave room to dodge. Mark only the stones leading
	// away from it, keeping those same stones solid in both the Challenge and the walk.
	const connected = clayWorld()
	for (const ground of [collision.geometry, connected.geometry]) {
		ground.base.push(...tower.base)
		ground.stonework.push(...tower.stonework)
	}
	const approaches = mirrorWorld(connected, collision, { x: 0, y: 0, z: 0 })
	const exits = clayWorld()
	const retreat = mirrorWorld(exits, approaches, { x: 0, y: 0, z: 0 })
	const isExit = (x, y, z) => Number.isFinite(exits.geometry.floor(x, y, z))
	// The first stones that end the fight, where the forecourt runs into each bridge. The steps beyond
	// the kerb touch no paving, so nothing warns of them.
	let thresholds = null
	function findThresholds() {
		const found = []
		const pace = 0.25
		for (let x = -16; x <= 16; x += pace)
			for (let z = 30; z <= 52; z += pace)
				if (
					isExit(x, 0.35, z) &&
					[-pace, pace].some(
						(dx) =>
							!isExit(x + dx, 0.35, z) &&
							Number.isFinite(connected.geometry.floor(x + dx, 0.35, z)),
					)
				)
					found.push({ x, z })
		return found
	}
	// How near your feet are to walking out of the fight: 0 from three metres in, 1 on the way out.
	function wayOut({ x, y, z }) {
		if (y > 2) return 0 // up in the tower, above both bridges
		thresholds ??= findThresholds() // the bridges are laid after the tower
		const nearest = Math.min(...thresholds.map((t) => Math.hypot(t.x - x, t.z - z)))
		return Math.max(0, 1 - (nearest / 3) ** 1.6)
	}
	const heltborg = {
		...tower,
		...connected.geometry,
		forms: tower.forms,
		leftIsland: ({ x, y, z }) => isExit(x, y + 1e-5, z),
		wayOut,
	}
	islands.push({
		name: 'heltborg',
		level: heltborgLevel,
		heltborg,
		offset: { x: 0, y: 0, z: 0 },
		forms: heltborg.forms,
		parts: [],
	})

	// 2. Level 1 — Potter's Yard (Start, south looking north through the gate toward L2 and Heltborg).
	{
		const offset = { x: 6, y: -3.6, z: 102 }
		const local = clayWorld()
		const parts = []
		const { buildings } = levels[0]
		const kiln = buildings.find((b) => b.piece === 'kiln')
		const gate = buildings.find((b) => b.piece === 'gate')
		// Only a kiln that backs onto the east kerb has its shaft cross it.
		const crosses = kiln && Math.abs(kiln.x + shaftMouth.x - 0.48) < 0.5 && !kiln.turn
		const yard = mirrorWorld(local, collision, offset)
		pottersYard(yard, buildings, {
			northGaps: [[-6, 1.9]],
			eastGaps: crosses ? [[kiln.z, shaftMouth.half]] : [],
		})
		if (kiln) {
			const wall = clayWorld()
			const built = collision.geometry.stonework
			buildCrackedKiln(yard, mirrorWorld(wall, collision, offset), { kiln, gate })
			crackedKiln = crackedKilnSpots({ kiln }, offset)
			// The way up passes the kiln's dome, so here it is solid. In the fight it is out of reach.
			const { x, y = 0, z } = kiln
			collision.dome('biscuit', x + offset.x, z + offset.z, y + offset.y + 3.63, 1.3, {
				walkable: true,
			})
			const { forms } = wall.geometry
			// The wall's solids are the ones cut from the same forms.
			crackedKiln.bricks = built.filter((o) =>
				forms.some(
					(f) => f.x + offset.x === o.x && f.z + offset.z === o.z && f.low + offset.y === o.bottom,
				),
			)
			built.push(crackedKiln.pot.solid)
			// A mesh of its own, so the wall can fall. It is no place to stand near, only a door.
			islands.push({
				name: 'kiln-bricks',
				door: true,
				joins: [1],
				offset,
				forms,
				parts: [],
				print: localPrint(forms),
			})
		}
		local.backdrop()
		local.block('biscuit', 2.2, 6.2, 2.6, 3.2, -10, 0.55, 0.14)
		courtyardTree(parts, 2.2, 6.2, 0.55, 0.78)
		islands.push({
			name: 'island-level-1',
			level: 1,
			offset,
			forms: local.geometry.forms,
			parts,
			print: localPrint(local.geometry.forms),
		})
	}

	// 3. Level 2 — Aqueduct (Crossroads hub, +4.5 m above L1; bay ahead open to Heltborg).
	{
		const offset = { x: 5, y: 0.9, z: 73.5 }
		const local = clayWorld()
		const parts = []
		aqueduct(mirrorWorld(local, collision, offset), 0, 0, levels[1].buildings, {
			southGaps: [[-5, 1.9]],
			westGaps: [[3, 1.9], ferryGap],
			eastGaps: [[3, 1.9], lasagnaGap],
			northGaps: [channelOutletGap, towerGap, kerbGap, ...regionGaps.aqueductNorth],
			skipChannel: true,
			footedTower: true,
		})
		buildTowerStair(mirrorWorld(local, collision, offset))
		courtyardTree(parts, ...towerTree)
		buildTowerRoom(mirrorWorld(local, collision, offset))
		addWheelCollision(collision.geometry, offset, towerRoom.floor)
		buildRoomStair(mirrorWorld(local, collision, offset))
		buildBellStair(mirrorWorld(local, collision, offset))
		devices.push(...bellStairDevices(offset))
		buildStatueRoom(mirrorWorld(local, collision, offset))
		devices.push(...statueRoomDevices(offset))
		islands.push({
			name: 'island-level-2',
			level: 2,
			offset,
			forms: local.geometry.forms,
			parts,
			print: localPrint(local.geometry.forms),
		})
	}

	for (const [name, build] of [
		['basin', buildBasin],
		['water', buildWaterLanding],
		[
			'drain',
			(w) => {
				buildDrainPool(w)
				buildChairTerrace(w)
			},
		],
	]) {
		const offset = { x: 0, y: 0, z: 0 }
		const local = clayWorld()
		const parts = []
		build(mirrorWorld(local, collision, offset), parts)
		const { forms } = local.geometry
		islands.push({
			name,
			level: 0,
			offset,
			forms,
			parts,
			print: localPrint(forms),
		})
	}

	// 4. Levels 3–10 — West low-town/garden arc and East high waterworks/bastion arc.
	// At the Baths a length of the basin edge sinks in line with the south bridge.
	// In the Challenge the fish keep the whole parapet, as on the numbered level.
	const basinGate = { axis: 'x', x: -52.5, z: 29.5, width: 2 }
	const courtSpecs = [
		puffersCourt,
		{
			level: 4,
			cx: -48,
			cz: 57,
			y: -1.8,
			doors: [
				{ axis: 'x', x: -53, z: 63, width: 3.4 },
				{ axis: 'z', x: -39, z: 54.8, width: 3.4 },
				{ axis: 'x', x: -52.5, z: 51, width: 3.4 },
			],
		},
		{
			level: 5,
			cx: -50,
			cz: 32,
			y: 1.8,
			doors: [
				{ axis: 'x', x: -52.5, z: 39.5, width: 3.4 },
				{ axis: 'z', x: -41.5, z: 32.5, width: 3.4 },
				basinGate,
				glazierGap,
			],
		},
		{
			level: 7,
			cx: -21,
			cz: 57,
			y: -1.8,
			doors: [
				{ axis: 'z', x: -29, z: 54.8, width: 3.4 },
				{ axis: 'x', x: -24.5, z: 50.5, width: 3.4 },
			],
		},
		{
			level: 8,
			cx: -24,
			cz: 34,
			y: 0.9,
			doors: [
				{ axis: 'x', x: -24.5, z: 41.25, width: 3.4 },
				{ axis: 'x', x: -29.5, z: 26.75, width: 3.4 },
				{ axis: 'z', x: -34.5, z: 32.5, width: 3.4 },
				{ axis: 'z', x: -13.5, z: 39.2, width: 3.4 },
			],
		},
		{
			level: 6,
			cx: 27,
			cz: 74,
			y: 3.6,
			doors: [
				{ axis: 'z', x: 20, z: 76.5, width: 3.4 },
				{ axis: 'z', x: 34, z: 70, width: 3.4 },
				// The lookout's doorway in the south wall (court offset -1.5, +90).
				{
					axis: 'x',
					x: sluiceLookout.x - 1.5,
					z: sluiceLookout.z + 90,
					width: sluiceLookout.width,
				},
			],
		},
		{
			level: 9,
			cx: 51.5,
			cz: 49,
			y: 5.4,
			doors: [
				{ axis: 'x', x: 49, z: 59.5, width: 3.4 },
				{ axis: 'z', x: 42.5, z: 45.5, width: 3.4 },
			],
		},
		{
			level: 10,
			cx: 23,
			cz: 40,
			y: 1.8,
			doors: [
				{ axis: 'z', x: 32.5, z: 45.5, width: 3.4 },
				{ axis: 'z', x: 13.5, z: 41.5, width: 3.4 },
			],
		},
	]
	for (const spec of courtSpecs) {
		const doors = [...spec.doors, ...(regionGaps.courts[spec.level] ?? [])]
		islands.push(buildCourtIsland(collision, { ...spec, doors }))
	}
	devices.push(...sluiceLookoutDevices(islands.find((i) => i.level === 6).offset))
	// Jump for a sight of the bell, or bank a throw off the north wall from the east end.
	const baths = islands.find((i) => i.level === 5).deck
	const lip = levels[4].boxes.find((b) => b.id === 'lip')
	devices.push(
		{
			device: 'door',
			id: 'baths:basin',
			x: basinGate.x,
			y: baths.y,
			z: basinGate.z,
			halfX: basinGate.width / 2,
			halfZ: lip.halfZ,
			height: lip.height,
		},
		{ device: 'target', ...bathsBell, y: baths.y, to: ['baths:basin'] },
	)

	devices.push(...drainDevices())

	// 5. Bridges and landings (grouped into compact local sun-plates for crisp cast shadows).
	const bridgeGroups = [
		{
			name: 'bridge-approach',
			joins: [1, 2],
			build(local) {
				addBridge(local, collision, {
					from: [0, -3.6, 97.5],
					to: [0, 0.9, 86.5],
					width: 3.6,
					clay: 'sand',
					kerb: 'oxide',
				})
			},
		},
		{
			name: 'forecourt',
			build(local) {
				addLanding(local, approaches, {
					cx: 0,
					cz: 41,
					y: 0,
					w: 12,
					d: 6,
					clay: 'slate',
					kerb: 'celadon',
					open: ['north', 'west', 'east'],
				})
			},
		},
		{
			name: 'aqueduct-spans',
			joins: [2],
			build(local) {
				addBridge(local, collision, {
					from: [-11.25, 0.9, 76.5],
					to: [-19.25, 0.9, 76.5],
				})
				buildWestRails(mirrorWorld(local, collision, { x: 0, y: 0, z: 0 }))
				addBridge(local, collision, {
					from: [11.25, 0.9, 76.5],
					to: [20, 3.6, 76.5],
				})
				sunLouvres(local, 16, 81.75, 7.8)
			},
		},
		{
			name: 'bridges-west',
			build(local) {
				addBridge(local, collision, {
					from: [-34.75, 0.9, 76.5],
					to: [-50.8, 0.9, 76.5],
				})
				buildRaceRails(mirrorWorld(local, collision, { x: 0, y: 0, z: 0 }))
				buildCopycatLedge(mirrorWorld(local, collision, { x: 0, y: 0, z: 0 }))
				addLanding(local, collision, {
					cx: -53,
					cz: 76.5,
					y: 0.9,
					w: 4.4,
					d: 4.4,
					clay: 'sand',
					kerb: 'biscuit',
					open: ['east', 'north', 'west', 'south'],
				})
				buildBellGable(local, collision)
				buildGableRails(mirrorWorld(local, collision, { x: 0, y: 0, z: 0 }))
				addBridge(local, collision, {
					from: [-53, 0.9, 74.3],
					to: [-53, -1.8, 63],
				})
				addBridge(local, collision, {
					from: [-39, -1.8, 54.8],
					to: [-29, -1.8, 54.8],
				})
				addBridge(local, collision, {
					from: [-52.5, -1.8, 51],
					to: [-52.5, 1.8, 39.5],
				})
				addBridge(local, collision, {
					from: [-24.5, -1.8, 50.5],
					to: [-24.5, 0.9, 41.25],
				})
				addBridge(local, collision, {
					from: [-41.5, 1.8, 32.5],
					to: [-34.5, 0.9, 32.5],
				})
				addBridge(local, approaches, {
					from: [-13.5, 0.9, 39.2],
					to: [-6, 0, 39.2],
					retreat,
				})
			},
		},
		{
			name: 'doorkeeper',
			build(local) {
				buildDoorkeeperLodge(mirrorWorld(local, collision, { x: 0, y: 0, z: 0 }))
			},
		},
		{
			name: 'glazier',
			build(local) {
				buildGlazierPorch(local, collision)
			},
		},
		{
			name: 'chases',
			build(local) {
				buildChaseTerrace(local, collision)
			},
		},
		{
			name: 'bridges-east',
			build(local) {
				// The Sluice's lookout, behind its door in the south wall, and the little cage on it.
				const sluice = islands.find((i) => i.level === 6).offset
				addLanding(local, collision, {
					cx: sluiceLanding.x + sluice.x,
					cz: sluiceLanding.z + sluice.z,
					y: sluice.y,
					w: sluiceLanding.w,
					d: sluiceLanding.d,
					clay: 'sand',
					kerb: 'biscuit',
					open: ['north'],
				})
				const cage = mirrorWorld(local, collision, { x: 0, y: 0, z: 0 })
				buildSluiceCage((clay, x, z, w, d, low, top, bevel) =>
					cage.block(clay, x + sluice.x, z + sluice.z, w, d, low + sluice.y, top + sluice.y, bevel),
				)
				addBridge(local, collision, {
					from: [34, 3.6, 70],
					to: [46.8, 3.6, 70],
				})
				sunLouvres(local, 41, 76, 9.5)
				addLanding(local, collision, {
					cx: 49,
					cz: 70,
					y: 3.6,
					w: 4.4,
					d: 4.4,
					clay: 'sand',
					kerb: 'biscuit',
					open: ['west', 'north', 'south', ...regionGaps.eastLanding],
				})
				addBridge(local, collision, {
					from: [49, 3.6, 67.8],
					to: [49, 5.4, 59.5],
				})
				pennantPosts(mirrorWorld(local, collision, { x: 0, y: 0, z: 0 }), pennantSpots[0])
				addBridge(local, collision, {
					from: [42.5, 5.4, 45.5],
					to: [32.5, 1.8, 45.5],
				})
				addBridge(local, approaches, {
					from: [13.5, 1.8, 41.5],
					to: [6, 0, 41.5],
					retreat,
				})
			},
		},
	]
	for (const group of bridgeGroups) {
		const local = clayWorld()
		group.build(local)
		islands.push({
			name: group.name,
			joins: group.joins,
			level: 0,
			offset: { x: 0, y: 0, z: 0 },
			forms: local.geometry.forms,
			parts: [],
			print: localPrint(local.geometry.forms, 512),
		})
	}
	islands.push(...buildArchRoute(collision), ...buildLasagnaTower(collision))
	const workshop = buildWorkshop(collision)
	islands.push(workshop, buildWheelTerrace(collision))
	const regions = buildRegions(collision, retreat)
	islands.push(...regions.islands)
	devices.push(...regions.devices)
	devices.push(...chairDevices())
	devices.push(...doorkeeperDevices())
	islands.push(buildOrchardLoft(collision))
	devices.push(...loftDevices())

	// Two-way same-scene portal pairs:
	// 1) Heltborg's summit roof arch ↔ L2 Aqueduct north overlook (closes the grand loop)
	// 2) L7 Orchard east garden ↔ L9 High Bastion north gallery (cross-bay elevation leap)
	// 3) The statue room's porch, behind its door ↔ the forecourt at Heltborg's foot
	// A pair sleeps until you have stood in each of its `earned` boxes, then stays open. The roof's box
	// starts where you turn off the stair's landing, with the arch ahead of you.
	const orchard = { x: -15.5, y: -1.8, z: 57 }
	const bastion = { x: 56, y: 5.4, z: 40.5 }
	const portals = [
		{
			name: 'summit-loop',
			earned: [{ flag: 'roofPortal', x: -7.875, y: 21.6, z: 2.5, halfX: 3.625, halfZ: 3 }],
			a: { at: { x: -7.625, y: 21.6, z: -0.6 }, yaw: 0, label: 'Aqueduct' },
			b: { at: { x: -6.8, y: 0.9, z: 71.4 }, yaw: 0, label: 'Heltborg Roof' },
		},
		{
			name: 'bay-crossing',
			// Close enough to see the tear open, but short of either through road.
			earned: [
				{ flag: 'orchardPortal', ...orchard, halfX: 3.4, halfZ: 3.2 },
				{ flag: 'bastionPortal', ...bastion, halfX: 3.4, halfZ: 3.2 },
			],
			a: {
				at: orchard,
				yaw: -Math.PI / 2,
				label: 'High Bastion',
			},
			// Face the bend so the path through the glass leads along the return inlay, clear of the Orchard pillar.
			b: { at: bastion, yaw: -Math.PI / 6, label: 'Orchard' },
		},
		statuePortal(islands.find((i) => i.level === 2).offset),
		...regions.portals,
	]

	// Islands open to the editor: Potter's Yard first (the walk's fallback), then Aqueduct's main
	// deck (water is solid), every standard court island (levels 3–10), and Heltborg's ground deck.
	const yard = islands.find((i) => i.level === 1)
	const aqueductIsland = islands.find((i) => i.level === 2)
	const heltborgIsland = islands.find((i) => i.heltborg)
	const editable = [
		{
			key: 'island-level-1',
			name: "Potter's Yard",
			x: yard.offset.x - 6,
			y: yard.offset.y,
			z: yard.offset.z + 4,
			halfX: 7,
			halfZ: 8.5,
		},
		{
			key: aqueductIsland.name,
			name: 'Aqueduct',
			x: aqueductIsland.offset.x - 5,
			y: aqueductIsland.offset.y,
			z: aqueductIsland.offset.z + 4.5,
			halfX: 11.25,
			halfZ: 8.5,
		},
		...islands
			.filter((i) => i.deck)
			.map((i) => ({ key: i.name, name: `Level ${i.level}`, ...i.deck })),
		{
			key: heltborgIsland.name,
			name: 'Heltborg',
			x: 0,
			y: 0,
			z: 0,
			halfX: 12,
			halfZ: 12,
		},
	]

	collision.freezeStatic([crackedKiln?.pot.solid, ...Object.values(workshop.chairSolids)])

	return {
		spawn: { x: 0, y: -3.6, z: 110, yaw: 0, pitch: 0.08 },
		fallY: -12,
		islands,
		editable,
		devices,
		portals,
		crackedKiln,
		architecture: {
			approach: false,
			pots: crackedKiln ? [crackedKiln.pot] : [],
			floors: [-3.6, -1.8, 0, 0.9, 1.8, 3.6, 5.4, 7.2, 10.8, 14.4, 18, 21.6],
			...collision.geometry,
			walk: holdOnFirstRoad(collision.geometry.walk),
		},
	}
}
