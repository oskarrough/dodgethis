import { placeIsland } from './land-plan.js'
import { addSpan, addTerrace, makeSegment } from './arch-route.js'
import { mirrorWorld } from './architecture.js'
import { aqueductFlow } from './aqueduct-water.js'
import { AQUEDUCT_TOWER } from './aqueduct-current.js'
import { towerRoom } from './aqueduct-tower.js'

// The landing halfway up the existing return stair outside the potter's room.
// Carry that course west over the two Glasses. There is still a full storey of
// air above both mirrors and the stairs below still run through to the quay.
const lower = AQUEDUCT_TOWER.lipY * 0.9
const y = 0.9 + lower + ((towerRoom.floor - lower) * 11) / 25
export const outlook = { x: 0.2, y, z: 54.45, yaw: 0, pitch: 0.02 }

function highWalk(local, collision, east) {
	const landing = 23 + east
	const w = mirrorWorld(local, collision)
	const floor = (cx, cz, width, depth, h, gaps, clay = 'sand', kerb = 'biscuit') =>
		addTerrace(local, collision, {
			cx,
			cz,
			w: width,
			d: depth,
			y: h,
			gaps,
			clay,
			kerb,
			plinthDepth: 0.72,
		})
	const stair = (from, to, clay, kerb, arches = false) =>
		addSpan(local, collision, { from, to, width: 2.4, clay, kerb, stepHeight: 0.25, arches })
	// The east opening meets the bend of the old stair exactly at z 52.8–54.1.
	floor(-3.85, 52.9, 14.3, 5.2, y, {
		east: [
			[51.6, 1.3],
			[53.45, 0.68],
		],
		west: [[51.8, 1.26]],
		north: [[0.2, 1.36]],
		south: [[-9.35, 1.3]],
	})
	// A wide arcade carries the walk clear of the glass, right across the opening of the stair below.
	w.vault('biscuit', -3.85, 51, 14.3, 0.85, -15, y - 0.64, 6.63, 3.8, { rise: 2.9 })
	for (const x of [-10.7, -8.05]) w.block('oxide', x, 55, 0.45, 0.94, -14, y - 0.61, 0.08)
	// Down to the Aqueduct bank, the ferry and the waterworks.
	stair([-9.35, y, 55.5], [-9.35, 0.9, 69.5], 'porcelain', 'lagoon')
	// A red flight runs out above the eastern mirror road to the landing above East Glass.
	stair([3.3, y, 51.6], [21.5 + east, 3.6, 51.6], 'oxide', 'sienna', true)
	floor(
		landing,
		52.45,
		3,
		4.7,
		3.6,
		{ west: [[51.6, 1.26]], south: [[landing, 1.24]], north: [[landing, 1.23]] },
		'oxide',
		'sienna',
	)
	w.block('sienna', landing, 51.6, 2.4, 2.4, -15, 3, 0.14)
	// Paired flights bend round the Glass Steps. Their feet meet the two old
	// bridges either side of the Heron; the stones underneath are still in play.
	function bend(x, to, turn, top, foot, end, clay, kerb) {
		const s = Math.sign(to)
		const first = s < 0 ? 'west' : 'east'
		const last = s < 0 ? 'east' : 'west'
		stair([x, y, 50.3], [x, top, turn + 1.3], clay, kerb)
		floor(x, turn, 2.6, 2.6, top, { south: [[x, 1.22]], [first]: [[turn, 1.22]] }, clay, kerb)
		stair([x + s * 1.3, top, turn], [to - s * 1.3, foot, turn], clay, kerb)
		floor(to, turn, 2.6, 2.6, foot, { north: [[to, 1.22]], [last]: [[turn, 1.22]] }, clay, kerb)
		w.block(kerb, to, turn, 1.8, 1.8, -14, foot - 0.6, 0.12)
		stair([to, foot, turn - 1.3], end, clay, kerb)
	}
	// Treads wider than a walker's radius, even on the short middle flights.
	// Out west above the road to the Loggia, then north past the first belfry.
	stair([-11, y, 51.8], [-18.3, 4.95, 51.8], 'indigo', 'slate')
	floor(
		-19.6,
		51.8,
		2.6,
		2.6,
		4.95,
		{ east: [[51.8, 1.22]], north: [[-19.6, 1.22]] },
		'indigo',
		'slate',
	)
	stair([-19.6, 4.95, 50.5], [-19.6, 0.9, 41.1], 'indigo', 'slate')
	stair([landing, 3.6, 50.1], [landing, 3.825, 47.09], 'oxide', 'sienna')
	bend(0.2, 11.4, 47.55, 7.2, 2.8, [11.4, 1.4, 43.09], 'porcelain', 'jade')
}

// Water tumbles off the north edge of the Puffers' island. Leave the ferry lane on
// the other side alone, including the ferryman's little post and the bend in his run.
const falls = [
	[-32, 5.9, 3.8],
	[-26.6, 7.5, 5.1],
	[-21.45, 5.6, 3.3],
]
function cascades({ block, vault, dome }) {
	for (const [x, top, width] of falls) {
		vault('porcelain', x, 66.8, width + 1, 3.5, -16, top - 0.28, width * 0.36, top - 6, {
			rise: 3.3,
		})
		block('lagoon', x, 66.85, width + 1.05, 3.8, top - 0.45, top, 0.1)
		for (const s of [-1, 1])
			block('porcelain', x + s * (width / 2 + 0.19), 66.86, 0.38, 3.8, top - 0.15, top + 0.46, 0.06)
		vault('porcelain', x, 68.15, width + 0.8, 0.95, top, top + 2.55, width * 0.37, top + 0.42, {
			rise: 1.75,
		})
		if (top > 7) dome('lagoon', x, 68.15, top + 2.54, 1.65)
	}
}
export function flowingSteps(group, light, time, own) {
	const water = aqueductFlow(group, light, time, own)
	water.surface(
		...falls.map(([cx, y, width]) => ({
			cx,
			width,
			y: y + 0.02,
			zStart: 68.75,
			zEnd: 64.95,
			kind: 3,
		})),
	)
	water.spill(
		...falls.map(([cx, lipY, width]) => ({
			cx,
			width,
			footWidth: width + 1,
			lipY: lipY + 0.02,
			lipZ: 64.95,
			lipR: 0.42,
			throwZ: 1.6,
			dirZ: -1,
		})),
	)
}

// Two open bell houses. One stands behind the Orchard, the other on the
// bridge to its pavilion. Their long windows face the bend on the Aqueduct.
function twins({ block, vault }) {
	for (const [x, z, base, top] of [
		[-50, 20, -15, 29],
		[-59, 42, -15, 31],
	]) {
		const arch = { side: true, rise: 3.3 }
		vault('indigo', x, z, 6, 2.65, base, top, 2.0, top - 5.2, arch)
		vault('slate', x + 1.34, z, 4.35, 0.28, base, top - 1.2, 2.02, top - 5.2, arch)
		block('slate', x, z, 3.2, 6.42, top - 0.08, top + 0.29, 0.06)
		block('indigo', x, z, 2.7, 6, top + 0.27, top + 1.12, 0.11)
		for (const s of [-1, 1]) {
			block('porcelain', x + 1.35, z + 2.55 * s, 0.24, 0.25, base, top - 0.12, 0.05)
			block('indigo', x + 0.1, z + 2.73 * s, 2.4, 0.42, top + 1.1, top + 1.68, 0.08)
		}
	}
}

// The stair up the red table shares the foot of the High Bastion approach.
function table(local, collision) {
	addSpan(local, collision, {
		from: [75.8, 1.8, 45.75],
		to: [80, 1.8, 45.75],
		width: 2.4,
		kerb: 'oxide',
	})
	addTerrace(local, collision, {
		cx: 81.5,
		cz: 44.6,
		y: 1.8,
		w: 3,
		d: 6.3,
		clay: 'sand',
		kerb: 'oxide',
		gaps: { west: [[45.75, 1.3]], north: [[81.5, 1.3]] },
	})
	const { block, vault } = mirrorWorld(local, collision)
	for (const [start, end] of [
		[37, 51],
		[54, 71],
		[74, 79.7],
		[83.3, 96],
	]) {
		const x = (start + end) / 2
		const width = end - start
		vault('sienna', x, 27, 19, width, -15, 13, 5.5, 4.2, { side: true, rise: 6.6, bevel: 0.24 })
		block('oxide', x, 27, width + 0.3, 19.3, 12.85, 14.4, 0.22)
		block('biscuit', x, 27, width + 0.4, 19.4, 12.8, 13.06, 0.05)
		for (const z of [18.5, 35.5]) block('umber', x, z, width + 0.12, 2, -14, 3, 0.14)
	}
	// The high end is hollow all along the west face, with daylight behind it.
	for (const [x, width] of [
		[43.9, 14.2],
		[62.5, 17.3],
	]) {
		block('sienna', x, 27, width, 19.2, 14.4, 17.95, 0.17)
		block('oxide', x, 27, width + 0.2, 19.4, 17.9, 18.6, 0.16)
		block('biscuit', x, 27, width + 0.23, 19.42, 17.35, 17.56, 0.04)
	}
	for (const z of [20.1, 33.9])
		for (const x of [36.7, 53.8]) block('oxide', x, z, 1.5, 3.1, -15, 16.3, 0.19)
	block('oxide', 69.7, 16, 2.85, 3.8, -15, 18.6, 0.12)
	block('oxide', 81.5, 15, 8, 4.9, -15, 14.4, 0.11)
	addSpan(local, collision, {
		from: [79.7, 14.4, 16],
		to: [71.1, 18.6, 16],
		width: 2.5,
		clay: 'biscuit',
		kerb: 'sienna',
		arches: false,
		stepHeight: 0.25,
	})
	addSpan(local, collision, {
		from: [81.5, 1.8, 41.45],
		to: [81.5, 14.4, 17.4],
		width: 2.4,
		clay: 'biscuit',
		kerb: 'oxide',
		arches: false,
		stepHeight: 0.244,
	})
	for (const x of [52.5, 72.5])
		vault('sienna', x, 19, 3.4, 3, -15, x < 60 ? 18.6 : 14.4, 1.3, 4.2, { rise: 4.5 })
}

export function fourLands(islands, collision, sites) {
	// Give existing islands their regional clay on the walk only. No encounter
	// or authored fighting floor changes. Keep the spires, lamps and all the life.
	const water = { biscuit: 'porcelain', oxide: 'lagoon', umber: 'jade', sand: 'celadon' }
	const glass = {
		biscuit: 'indigo',
		oxide: 'indigo',
		umber: 'indigo',
		sand: 'slate',
		celadon: 'porcelain',
	}
	const red = { biscuit: 'oxide', slate: 'sienna', celadon: 'oxide', oxide: 'sienna' }
	for (const island of islands) {
		const { level, name } = island
		if (name === 'chases') island.region = 'altamesa'
		if (level === 10) island.region = 'heltborg'
		if (
			[6, 7, 8].includes(level) ||
			['gaban-den', 'sluice-lookout', 'theatre', 'orchard-loft'].includes(name)
		)
			island.region = 'mirrors'
		if (name === 'theatre' || name === 'glazier') continue // Painted for the fight on both sides.
		const glaze =
			island.heltborg || island.region === 'heltborg'
				? { biscuit: 'oxide', sand: 'porcelain', celadon: 'jade' }
				: [3, 4, 5].includes(level) ||
					  ['basin', 'water', 'bridges-west', 'water-stair'].includes(name)
					? water
					: [7, 8].includes(level) ||
						  ['mirrors', 'orchard-loft'].includes(name) ||
						  island.region === 'mirrors'
						? glass
						: [6, 9, 10].includes(level) || ['chases', 'bridges-east', 'gaban-den'].includes(name)
							? red
							: null
		if (glaze)
			for (const form of island.forms)
				if (glaze[form.clay] && !form.radius) form.clay = glaze[form.clay]
	}
	for (const [name, region, build] of [
		['aqueduct-landing', 'aqueduct', highWalk],
		['cascades', 'water', (local) => cascades(mirrorWorld(local, collision))],
		['twin-belfries', 'mirrors', (local) => twins(mirrorWorld(local, collision))],
		['red-table', 'altamesa', table],
	]) {
		const island = placeIsland(collision, sites[name], () =>
			makeSegment(name, (local) => build(local, collision, sites.altamesa?.x ?? 0)),
		)
		island.region = region
		islands.push(island)
	}
}
