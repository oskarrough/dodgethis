import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { clayWorld } from './architecture.js'
import { clayGeometry, pigment } from './architecture-view.js'
import { clayColors, glaze } from './light.js'
import { lowerCourts } from './lower-courts.js'
import { gabanPosts, upperCourts } from './upper-courts.js'
import { glazierYard, yardPaving } from './glazier-yard.js'
import { bellRoom, roomPaving } from './bell-room.js'
import {
	potteryWorks,
	aqueductTerrace,
	bullring,
	guardhouse,
	spearfisher,
	shutters,
	tollhouse,
} from './pursuit.js'
import { coronation, runner } from './coronation.js'
import { drawnBaths, kilnWaterline, loggiaFoot } from './drawn-baths.js'
import { crossfireSun, drawnSun, strata } from './altamesa-sun.js'
import { lockTiles, mirrorTiles, theatreTiles } from './mirror-tiles.js'
import { theatre } from './theatre.js'
import { catalogue } from '../catalogue.js'

const paving = {
	4: '#f3d3a2',
	5: '#eddcc8',
	9: '#e7b894',
	10: '#e7d5bc',
	12: '#db9f70',
	13: '#e1ae88',
	14: '#e6b98f',
	15: '#dfa476',
	16: roomPaving,
	17: yardPaving,
	20: '#e3bda1',
	21: '#d1c9c8',
	23: '#e7ba95',
	28: '#f2cf97',
	26: '#e3bda1',
	31: '#ebc59c',
}

export const courtyardPaving = (level) => paving[level] ?? '#f1cc9e'

// A wall is its id, or failing that its footprint and height, never its place in
// the editor list. A finish never changes the anchor, so a wall keeps its finish and
// piers when it moves, and deleting and redrawing in place restores an old draft's.
const anchor = ({ x, z, halfX, halfZ, height }) => [x, z, halfX, halfZ, height].join(',')
const keysOf = (box) => (box.id ? [box.id, anchor(box)] : [anchor(box)])
const sameSize = (a, b) => a.halfX === b.halfX && a.halfZ === b.halfZ && a.height === b.height
const near = (a, b) => Math.abs(a - b) < 1e-6

// Register the authored finishes once for both the plan and the 3D view.
function registerCourt(boxes, build) {
	const walls = new Map()
	const order = []
	const elevations = []
	build(boxes, {
		wall(box, clay, options) {
			for (const key of keysOf(box)) walls.set(key, { clay, options })
			order.push(box)
		},
		on(supports, draw) {
			elevations.push({ supports, draw })
		},
	})
	return { walls, order, elevations }
}
const courts = new Map()
for (let level = 3; level <= 10; level++) {
	const build = level <= 5 ? lowerCourts : upperCourts
	const { boxes } = catalogue.get(level).encounter
	courts.set(
		level,
		registerCourt(boxes, (walls, kit) => build(level, walls, kit)),
	)
}
for (const [level, build] of [
	[12, potteryWorks],
	[13, aqueductTerrace],
	[14, spearfisher],
	[15, shutters],
	[16, bellRoom],
	[17, glazierYard],
	[20, coronation],
	[21, theatre],
	[22, gabanPosts],
	[23, tollhouse],
	[26, colonnade],
	[28, bullring],
	[31, guardhouse],
])
	courts.set(level, registerCourt(catalogue.get(level).encounter.boxes, build))

function colonnade(boxes, { wall, on }) {
	for (const box of boxes) {
		if (!/^p\d-/.test(box.id)) {
			wall(box, 'oxide', { cap: 'jade' })
			continue
		}
		wall(box, 'porcelain', { cap: 'jade' })
		on([box], ({ block }) => {
			for (const y of [0.26, 0.5, box.height - 0.47])
				block('jade', box.x, box.z, 2 * box.halfX + 0.012, 2 * box.halfZ + 0.012, y, y + 0.13, 0.04)
		})
	}
}

export const hasCourtyard = (level) => courts.has(level)

const registered = (level, box) => {
	const walls = courts.get(level)?.walls
	return walls && keysOf(box).reduce((found, key) => found ?? walls.get(key), undefined)
}

export function wallFinish(level, box) {
	if (Object.hasOwn(clayColors, box.finish)) return box.finish
	return registered(level, box)?.clay ?? 'biscuit'
}

// An elevation rides on its supporting walls. It follows them when they all move
// together and keep their size; if they part or change, it is not drawn rather than
// left hanging in the air.
function riding(find, supports) {
	let shift
	for (const authored of supports) {
		const box = find(authored)
		if (!box || !sameSize(box, authored)) return
		const dx = box.x - authored.x,
			dz = box.z - authored.z
		if (shift && !(near(shift.x, dx) && near(shift.z, dz))) return
		shift ??= { x: dx, z: dz }
	}
	return shift
}

// The plinth and coping describe the exact box. Recess the slip between
// the piers rather than growing columns out into the player's dash.
export function courtyardWall(
	block,
	parts,
	box,
	clay,
	{ cap = clay, piers, rolled, relief, gnawed } = {},
) {
	const { x, z, halfX, halfZ, height: h } = box
	const along = halfZ > halfX
	const span = 2 * Math.max(halfX, halfZ)
	const depth = 2 * Math.min(halfX, halfZ)
	// Bitten in to the waist at jaw height, like a tree a beaver has begun on. The solid stays square.
	if (gnawed) {
		const course = (low, top, bite, bevel = 0.05) =>
			block(clay, x, z, 2 * (halfX - bite), 2 * (halfZ - bite), low, top, bevel)
		course(-0.07, 0.62, 0)
		course(0.56, 0.86, 0.07)
		course(0.8, 1.42, 0.15, 0.09)
		course(1.36, 1.62, 0.08)
		course(1.56, h - 0.2, 0)
		block(cap, x, z, halfX * 2, halfZ * 2, h - 0.26, h, 0.06)
		return
	}
	const lip = Math.min(0.24, h * 0.12, depth * 0.38)
	const foot = Math.min(0.45, h * 0.16)
	const inset = Math.min(0.085, depth * 0.1)
	const base = block(clay, x, z, halfX * 2, halfZ * 2, -0.07, foot, Math.min(foot * 0.3, inset))
	const body = block(
		clay,
		x,
		z,
		halfX * 2 - inset,
		halfZ * 2 - inset,
		foot * 0.65,
		h - lip * 0.6,
		inset,
	)
	const rim = block(cap, x, z, halfX * 2, halfZ * 2, h - lip, h, lip * 0.37)
	// Only the visible clay receives the carving, after the World has taken its solids.
	if (typeof relief === 'function') relief(parts, box, body)
	if (rolled) {
		// The World has already taken its solids. Draw in the bare foot and let
		// the belly swell beneath the roll. Stagger the faces where the walls cross.
		const tuck = piers ? 2.5 * inset : 1.8 * inset
		base.clay = 'biscuit'
		base.w -= tuck
		base.d -= tuck
		if (piers) {
			body.w -= inset
			body.d -= inset
		}
		body.bevel = depth * 0.4
		rim.low = h - lip * (piers ? 1.9 : 1.45)
		rim.bevel = (h - rim.low) / 2
	}
	if (!piers || span < 2) return
	const bays = Math.max(1, Math.round(span / piers))
	const width = Math.min(0.59, span / 5)
	for (let i = 0; i <= bays; i++) {
		const offset = (span - width - inset * 0.3) * (i / bays - 0.5)
		block(
			clay,
			x + (along ? 0 : offset),
			z + (along ? offset : 0),
			along ? depth - inset * 0.3 : width,
			along ? width : depth - inset * 0.3,
			foot * 0.78,
			h - lip * 0.74,
			rolled ? depth * 0.47 : inset,
		)
	}
}

export function courtyardTree(parts, x, z, y, size = 1) {
	const trunk = new THREE.CylinderGeometry(0.12, 0.23, 2.6, 6).toNonIndexed()
	parts.push(pigment(trunk.scale(size, size, size).translate(x, y + 1.28 * size, z), '#874f49'))
	for (const [dx, dy, dz, r, color] of [
		[-0.76, 2.39, 0.15, 1, '#d87739'],
		[0.54, 2.24, -0.33, 0.95, '#96a05e'],
		[0.74, 2.75, 0.31, 1.06, '#ee8d35'],
		[-0.12, 3.26, -0.05, 1.24, '#ffb24c'],
	]) {
		const crown = new THREE.IcosahedronGeometry(r * size, 1).scale(1, 1.06, 0.92)
		parts.push(pigment(crown.translate(x + dx * size, y + dy * size, z + dz * size), color))
	}
}

export function addCourtyard(layout, keep, level, boxes, light) {
	const {
		block,
		vault,
		dome,
		backdrop,
		geometry: { forms },
	} = clayWorld()
	backdrop() // The editable encounter remains the sole owner of collision.
	const parts = []

	const { order, elevations } = courts.get(level)
	// The first wall to claim an id or footprint keeps it; a copy is just a wall.
	const standing = new Map()
	for (const box of boxes) {
		for (const key of keysOf(box)) if (!standing.has(key)) standing.set(key, box)
	}
	// Authored walls first, in the order the court was written, then the rest.
	const find = (authored) => standing.get(authored.id) ?? standing.get(anchor(authored))
	const first = order.map(find).filter(Boolean)
	for (const box of new Set([...first, ...boxes])) {
		courtyardWall(
			block,
			parts,
			box,
			wallFinish(level, box),
			registered(level, box)?.options ?? box.trim,
		)
	}
	for (const { supports, draw } of elevations) {
		const shift = riding(find, supports)
		if (!shift) continue
		const at = (x, z) => [x + shift.x, z + shift.z]
		draw({
			block: (clay, x, z, ...rest) => block(clay, ...at(x, z), ...rest),
			vault: (clay, x, z, ...rest) => vault(clay, ...at(x, z), ...rest),
			dome: (clay, x, z, ...rest) => dome(clay, ...at(x, z), ...rest),
			tree: (x, z, ...rest) => courtyardTree(parts, ...at(x, z), ...rest),
		})
	}
	for (const form of forms) form.segments = 1

	// One sheet above the mesa print and below the spawn marks and ball shadows.
	const bounds = new THREE.Box2()
	for (const { x, z, halfX, halfZ } of boxes) {
		bounds.expandByPoint(new THREE.Vector2(x - halfX, z - halfZ))
		bounds.expandByPoint(new THREE.Vector2(x + halfX, z + halfZ))
	}
	// The king can be chased well past his three stools. His carpet starts behind you.
	if (level === 20) {
		bounds.expandByPoint(new THREE.Vector2(-17, -10))
		bounds.expandByPoint(new THREE.Vector2(5, 10))
	}
	const centre = bounds.getCenter(new THREE.Vector2())
	const size = bounds.getSize(new THREE.Vector2())
	// Gabán’s two posts sit in the open on the mesa.
	if (level !== 22) {
		const floor = new THREE.PlaneGeometry(size.x, size.y).toNonIndexed()
		floor.rotateX(-Math.PI / 2).translate(centre.x, 0.018, centre.y)
		parts.push(pigment(floor, courtyardPaving(level), -2))
	}

	const geometry = keep(clayGeometry(forms, parts))
	const sun = new THREE.Vector3(...light).divideScalar(light[1])
	const width = Math.max(size.x, size.y) + 10
	let surface
	if (level === 3) surface = kilnWaterline(drawnBaths(keep))
	if (level === 4) surface = loggiaFoot(drawnBaths(keep))
	if (level === 5) surface = drawnBaths(keep)
	if (level === 6) surface = lockTiles(mirrorTiles(keep))
	if ([9, 12, 14, 15, 23, 28].includes(level)) surface = strata
	if (level === 13) surface = crossfireSun(drawnSun(keep))
	if (level === 20) surface = runner
	if (level === 21) surface = theatreTiles(mirrorTiles(keep))
	const coat = keep(
		glaze(
			geometry,
			{
				n: 320,
				width,
				x: centre.x - width / 2,
				z: centre.y - width / 2,
				sun,
			},
			surface,
		),
	)
	const wash = new THREE.Mesh(geometry, coat)
	wash.layers.set(FORWARD_LAYER)
	wash.renderOrder = -5
	layout.add(new THREE.Mesh(geometry, keep(makeStyleMaterial('courtShade', { flat: true }))), wash)
}
