import { placeIsland } from './land-plan.js'
// The three approaches from the Aqueduct to Heltborg, and the ways between them. Water lies
// south-west beyond the ferry, Mirrors in the middle below the Aqueduct's north edge, and
// Altamesa to the east, a hollow table of red rock past the Sluice. Each first place is small
// and joined to its neighbours through the courts that were already there, so every path
// leads on north to Heltborg's forecourt.
//
// World coordinates: Heltborg at the origin, north is -z, Potter's Yard at z ≈ 102.
// The Aqueduct deck stands at y = 0.9, the forecourt at 0, the Sluice's landing at 3.6.

import T from '../tune.js'
import { addSpan, addTerrace, makeSegment } from './arch-route.js'
import { cutAltamesa, lowSun } from './altamesa.js'
import { theatreGap } from './after-you-door.js'
import { gabanGap } from './gaban-door.js'
import { buildGnomonHint } from './gnomon-hint.js'
import { porchTurn } from './doorkeeper-lodge.js'
import { buildMirrorPair } from './mirror-pair.js'
import { cornerKerb } from './stick-burrows.js'

// Positions for whoever details these places later.
export const places = {
	// Two matched terraces either side of x = 0, Heltborg's own axis, seen from the Aqueduct's
	// north edge. Only the west one has a stair from home; the reflection must find its own way.
	mirrorAxis: 0,
	westGlass: { x: -5.4, y: 0, z: 55, w: 6, d: 8 },
	eastGlass: { x: 5.4, y: 0, z: 55, w: 6, d: 8 },
	// Where the paired arches may stand: a 1.5 m strip along each inner edge, the 4.8 m gap
	// between them kept clear. Mouths would sit at x -2.9 and 2.9, z 55.
	glassStrips: { west: { x0: -3.9, x1: -2.4 }, east: { x0: 2.4, x1: 3.9 }, z0: 52.5, z1: 57.5 },
	// Two stones off West Glass's north edge, the bold way straight to the forecourt.
	glassSteps: [
		{ x: -6.7, z: 49, top: 0.55 },
		{ x: -3.9, z: 46.4, top: 1.1 },
	],
	// From the Aqueduct's tower stair the Heron stands straight ahead over the gap, and the west arch
	// hides these stones. Leap at him from the stair (y above `high`) and the wind sets you down before
	// them instead, with the stones and the Heron in view.
	heronLeap: {
		from: { x0: -2, x1: 6.5, z0: 52, z1: 66, high: 2.5 },
		over: { x0: -2.4, x1: 2.4, z0: 43.5, z1: 59.4 },
		to: { x: -5.2, y: 0, z: 56.5, yaw: 0, pitch: 0 },
	},
	// Coming up from Level 7 you see the forecourt's stair straight ahead over the drop, but the way on to
	// Level 6 is the stair behind you, back to the Aqueduct. Fall from West Glass and you stand before it.
	westGlassFall: {
		// Out as far as the second of the Glass Steps.
		from: { x0: -9.2, x1: -2.2, z0: 45.4, z1: 59.2, low: -0.4, high: 1.3 },
		to: { x: -4.75, y: 0, z: 55.6, yaw: -2.85, pitch: 0 },
	},
	// Any other fall from that stair ends on it again, on the landing below, facing the way up.
	towerStair: {
		x0: -1.8,
		x1: 4.6,
		z0: 59,
		z1: 70.2,
		landings: [
			{ from: 1, to: { x: -0.3, y: 2.105, z: 66.6, yaw: 0, pitch: 0 } },
			{ from: 4.2, to: { x: -0.45, y: 4.274, z: 60.3, yaw: -Math.PI / 2, pitch: 0 } },
		],
		top: 5.8,
	},
	// Altamesa: rock walls 3 m thick round a hollow, its rim at 7.2, its floor at 1.8.
	altamesa: { x0: 64, x1: 82, z0: 58, z1: 76, rim: 7.2, floor: 1.8 },
	hollow: { x0: 67, x1: 79, z0: 61, z1: 73 },
	// The open floor beside the stair, kept free for Gnomon's dial.
	gnomon: { x: 69.7, y: 1.8, z: 64.8, radius: 1.5, height: 2.5 },
	// The Water stair's foot: a landing with the lever, and the door on the bridge to level 4.
	waterGate: { x: -78, y: -1.8, z: 59.5 },
}

// Little flags where the road to High Bastion turns off, streaming the way it goes: the stair north from the
// Sluice's landing, the hollow's north doorway, and the long stair beside the seesaw. `turn` 0 is north.
export const pennantSpots = [
	{ x: 49, y: 6.4, z: 67.62, wide: 3.7, turn: 0, posts: 3.2 },
	{ x: 73.6, y: 4.5, z: 60.86, wide: 2.4, turn: 0 },
	// From the high arch's foot along the wall's top, clear of the half sun, then from the corner down to that doorway.
	{ x: 78.75, y: 8.35, z: 67.1, wide: 11.8, turn: Math.PI / 2, tilt: -0.08, count: 25 },
	{ x: 76.8, y: 6.15, z: 61.2, wide: 5.0, turn: 0, tilt: 0.67, count: 11 },
	// Across High Bastion's long gallery to the corner where the way turns south to Tinaja.
	{ x: 49.15, y: 9.6, z: 43.1, wide: 9.2, turn: 1.21, tilt: 0.35, count: 13 },
	{ x: 49.125, y: 8.04, z: 47.15, wide: 3.95, turn: Math.PI, count: 7 },
	{ x: 48.75, y: 8.16, z: 54.68, wide: 2.6, turn: Math.PI, count: 6 },
	// On West Glass, along both sides of the stair to the Aqueduct. None on the arch, which is a mirror, nor
	// across the stair's head, where the Heron walks (creatures/heron-guide.js).
	{ x: -4.65, y: 3.1, z: 63, wide: 8.1, turn: Math.PI / 2, tilt: -0.06, count: 16 },
	{ x: -2.15, y: 3.1, z: 63, wide: 8.1, turn: Math.PI / 2, tilt: -0.06, count: 16 },
	{ x: 71.26, y: 4.6, z: 45.75, wide: 2.46, turn: Math.PI / 2, posts: 1.4 },
]

// Slim posts on the kerbs, so nobody walking the road can catch on them.
export function pennantPosts(w, { x, y, z, wide, turn, posts }) {
	const along = Math.abs(Math.sin(turn)) > 0.5
	for (const side of [-1, 1]) {
		const px = x + (along ? 0 : (side * wide) / 2)
		const pz = z + (along ? (side * wide) / 2 : 0)
		w.block('biscuit', px, pz, 0.24, 0.24, posts, y + 0.1, 0.05)
		w.block('celadon', px, pz, 0.36, 0.36, y + 0.06, y + 0.16, 0.03)
	}
}

// Gaps and doors the existing islands open for these routes, read by archipelago.js.
export const regionGaps = {
	// island-level-2 local x (world - 5): between the summit portal and the channel.
	aqueductNorth: [[-8.4, 1.1]],
	// The landing between the Sluice and High Bastion opens east toward Altamesa.
	eastLanding: ['east'],
	courts: {
		4: [{ axis: 'z', x: -56.75, z: 59.5, width: 3.4 }], // west wall, to the Water stair
		7: [{ axis: 'z', x: -13.25, z: 52.8, width: 3.4 }], // east wall, to West Glass
		6: [{ axis: 'x', x: 23, z: 65.75, width: 3.4 }], // north wall, to East Glass
		9: [{ axis: 'z', x: 60.25, z: 45.75, width: 2.4 }], // east wall, from Altamesa
	},
}

const waterDoor = 'water:gate'

// Solid and drawn, in world coordinates.
function solid(local, collision) {
	return {
		block(clay, x, z, w, d, low, top, bevel) {
			collision.block(clay, x, z, w, d, low, top, bevel)
			return local.block(clay, x, z, w, d, low, top, bevel)
		},
	}
}

// A straight flight carved out of rock: every step solid down to the floor it stands on.
function carvedFlight(w, { from, to, width, floor, clay = 'sand' }) {
	const [x0, y0, z0] = from
	const [x1, y1, z1] = to
	const alongZ = Math.abs(z1 - z0) >= Math.abs(x1 - x0)
	const len = alongZ ? Math.abs(z1 - z0) : Math.abs(x1 - x0)
	const steps = Math.ceil(Math.abs(y1 - y0) / 0.225)
	const tread = len / steps
	// Any shorter than the walker's radius and the next riser but one stops her dead.
	if (tread < T.radius - 1e-6) throw new Error(`Treads of ${tread.toFixed(3)} catch the walker`)
	for (let i = 0; i < steps; i++) {
		const t = (i + 0.5) / steps
		const top = y0 + ((y1 - y0) * (i + 1)) / steps
		const slab = tread + 0.04
		w.block(
			clay,
			x0 + (x1 - x0) * t,
			z0 + (z1 - z0) * t,
			alongZ ? width : slab,
			alongZ ? slab : width,
			floor,
			top,
			0.035,
		)
	}
}

// Roll the two outside edges of the vault inwards from the shoulder. Leave a
// short flat at the crown rather than pinching the bevel to a point.
function roundCrown(local, shoulder, radius) {
	const vault = local.geometry.forms.at(-1)
	const [half, top] = vault.feet.at(-1)
	vault.feet = vault.feet.filter(([, h]) => h < shoulder)
	for (let i = 0; i < 12; i++) {
		const a = (i * Math.PI) / 24
		vault.feet.push([
			half - radius * (1 - Math.cos(a)),
			shoulder + (top - shoulder) * Math.sin(a),
			0,
		])
	}
}

// The two cheeks of each tread turn out into the same little silvered arch.
// The porcelain stands proud of its glass, but neither comes in over the tread.
function glassCheeks(local, stairX, kerbs) {
	for (const kerb of kerbs) {
		const x = kerb.x + Math.sign(kerb.x - stairX) * 0.26
		const { z, top } = kerb
		local.vault('porcelain', x, z, 0.62, kerb.d - 0.68, top - 1, top + 0.18, 0.19, top - 0.22, {
			rise: 0.28,
			bevel: 0.03,
		})
		roundCrown(local, top - 0.22, 0.31)
		local.block('celadon', x, z, 0.44, kerb.d - 0.81, top - 0.96, top + 0.09, 0.16)
	}
}

function buildMirrors(collision, glassSteps, lands, shift) {
	const { westGlass: west, eastGlass: east } = places
	function approach(local) {
		// Home: a long shallow stair off the Aqueduct's north edge.
		const stairX = -3.4
		const first = local.geometry.forms.length
		addSpan(local, collision, {
			from: [stairX, 0.9, 69.5],
			to: [stairX, 0, west.z + west.d / 2],
			width: 2.2,
			kerb: 'celadon',
		})
		const kerbs = local.geometry.forms.slice(first).filter((f) => f.clay === 'celadon')
		glassCheeks(local, stairX, kerbs)
		addTerrace(local, collision, {
			cx: west.x,
			cz: west.z,
			y: 0,
			w: west.w,
			d: west.d,
			...(shift && { clay: 'sand', kerb: 'biscuit' }),
			gaps: {
				south: [[stairX, 1.15]],
				west: [[52.8, 1.7]],
				north: [[-6.7, 0.7]],
				east: [[55, 1.6]],
			},
		})
		cornerKerb(local, collision)
		if (shift) stairPosts(local)
	}
	function stairPosts(local) {
		const posts = solid(local, collision)
		// The posts of the strings beside the stair: two at its head, and two on its kerbs.
		pennantPosts(posts, { x: -3.4, y: 2.85, z: 58.95, wide: 2.5, turn: Math.PI, posts: 0 })
		for (const px of [-4.65, -2.15]) {
			posts.block('biscuit', px, 67.05, 0.24, 0.24, 0.2, 3.44, 0.05)
			posts.block('celadon', px, 67.05, 0.36, 0.36, 3.4, 3.5, 0.03)
		}
	}
	// In the spread-out World the near bank still belongs to the Aqueduct.
	// Cross the glass or take the Orchard bridge to enter Mirrors.
	const islands = []
	if (shift) {
		const bank = makeSegment('aqueduct-bank', approach)
		bank.region = 'aqueduct'
		islands.push(bank)
	}
	const mirrors = makeSegment('mirrors', (local) => {
		if (!shift) approach(local)
		addTerrace(local, collision, {
			cx: east.x,
			cz: east.z,
			y: 0,
			w: east.w,
			d: east.d,
			gaps: { west: [[55, 1.6]], east: [[56, 1.7]] },
		})
		// West Glass down to the Orchard's east door.
		if (!shift)
			addSpan(local, collision, { from: [-8.4, 0, 52.8], to: [-12.55, -1.8, 52.8], width: 2.9 })
		// East Glass still meets the red stair, even when the Sluice moves west.
		addSpan(local, collision, { from: [8.4, 0, 56], to: [20.8 + shift, 3.6, 56], width: 3.2 })
		addTerrace(local, collision, {
			cx: 23 + shift,
			cz: 57,
			y: 3.6,
			w: 4.4,
			d: 4.4,
			clay: 'sand',
			kerb: 'biscuit',
			gaps: {
				west: [[56, 1.7]],
				south: [[23 + shift, 1.7]],
				east: shift ? [] : [gabanGap],
				north: lands ? [[23 + shift, 1.25]] : [],
			},
		})
		addSpan(local, collision, {
			from: [23 + shift, 3.6, 59.2],
			to: [23 + shift, 3.6, shift ? 67.8 : 65.05],
			width: 3,
		})
		if (!shift) stairPosts(local)
		// The Glass Steps: stone posts rising toward the forecourt's south kerb.
		const w = solid(local, glassSteps)
		for (const { x, z, top } of places.glassSteps) {
			// Only the glaze reaches the tread. Keep the whole post solid beneath it.
			const post = w.block('slate', x, z, 1.78, 1.78, top - 9, top, 0.06)
			post.top = top - 0.12
			w.block('celadon', x, z, 1.9, 1.9, post.top, top, 0.04)
		}
	})
	return [...islands, mirrors]
}

// On the climb east the same four pale louvres stand clear of the cliff.
// Sink the lower one well into each jamb and let the others project like the
// treads of a stair. All four are beyond the south parapet, out over the cloud.
export function sunLouvres(local, x, z, spring) {
	local.vault('oxide', x, z, 2.98, 0.94, -16, spring + 1.76, 1.04, spring, {
		side: true,
		rise: 1.33,
		flare: 1.35,
		bow: -0.38,
		bevel: 0.09,
	})
	roundCrown(local, spring, 1.49)
	for (let i = 0; i < 4; i++) {
		const y = spring - 1.65 + i * 0.55
		const reach = 0.14 + i * 0.17
		local.block('sand', x - reach / 2, z - 0.05, 0.78 + reach, 2.5, y, y + 0.14, 0.045).segments = 1
	}
}

function buildAltamesa(collision) {
	const parts = []
	let pin
	const island = makeSegment('altamesa', (local) => {
		const w = solid(local, collision)
		const { x0, x1, z0, z1, rim, floor } = places.altamesa
		const h = places.hollow
		const base = -16
		const walk = 80.35
		const edge = walk + 2.8
		// The bridge climbs from the Sluice's landing to the west rim.
		addSpan(local, collision, {
			from: [51.2, 3.6, 70],
			to: [x0, rim, 70],
			width: 3.2,
			kerb: 'oxide',
		})
		sunLouvres(local, 58.2, 75.6, 11.6)
		// The north passage and the western sun window are cut deep into the rock.
		const exit = { x0: 72.4, x1: 74.8 }
		// The louvres admit light only. The wall is still solid to the player and the ball.
		collision.block('oxide', (x0 + h.x0) / 2, (z0 + z1) / 2, h.x0 - x0, z1 - z0, base, rim, 0.3)
		cutAltamesa(parts, places, { base, exit, walk, edge, local, collision })
		w.block(
			'oxide',
			(h.x0 + exit.x0) / 2,
			(z0 + h.z0) / 2,
			exit.x0 - h.x0,
			h.z0 - z0,
			base,
			rim,
			0.3,
		)
		w.block(
			'oxide',
			(exit.x1 + h.x1) / 2,
			(z0 + h.z0) / 2,
			h.x1 - exit.x1,
			h.z0 - z0,
			base,
			rim,
			0.3,
		)
		w.block(
			'biscuit',
			(exit.x0 + exit.x1) / 2,
			(z0 + h.z0) / 2,
			exit.x1 - exit.x0,
			h.z0 - z0,
			base,
			floor,
			0.05,
		)
		const lintel = floor + 2.8
		w.block(
			'umber',
			(exit.x0 + exit.x1) / 2,
			(z0 + h.z0) / 2,
			exit.x1 - exit.x0,
			h.z0 - z0,
			lintel,
			rim,
			0.2,
		)
		w.block(
			'biscuit',
			(h.x0 + h.x1) / 2,
			(h.z0 + h.z1) / 2,
			h.x1 - h.x0,
			h.z1 - h.z0,
			base,
			floor,
			0.1,
		)
		// A pale cap on the four walls so the table reads from afar, open over the hollow,
		// with a parapet round the hollow's mouth.
		const cap = (cx0, cx1, cz0, cz1) =>
			local.block(
				'sand',
				(cx0 + cx1) / 2,
				(cz0 + cz1) / 2,
				cx1 - cx0,
				cz1 - cz0,
				rim - 0.33,
				rim + 0.002,
				0.08,
			)
		cap(x0 - 0.2, h.x0, z0 - 0.2, edge + 0.2)
		cap(h.x1, x1 + 0.2, z0 - 0.2, edge + 0.2)
		cap(h.x0, h.x1, z0 - 0.2, h.z0)
		cap(h.x0, h.x1, walk, edge + 0.2)
		const lip = (x, z, dx, dz) => {
			local.block('umber', x, z, dx + 0.16, dz + 0.16, rim - 0.26, rim - 0.01, 0.045)
			w.block('sand', x, z, dx, dz, rim, rim + 0.5, 0.06)
		}
		lip(h.x0 + 0.15, (h.z0 + 68.8) / 2, 0.3, 68.8 - h.z0)
		lip(h.x0 + 0.15, (71.2 + h.z1) / 2, 0.3, h.z1 - 71.2)
		lip(h.x1 - 0.15, (h.z0 + h.z1) / 2, 0.3, h.z1 - h.z0)
		lip((h.x0 + h.x1) / 2, h.z0 + 0.15, h.x1 - h.x0, 0.3)
		// The stair comes up through the break in the parapet.
		lip(75.4, walk + 0.15, 9.2, 0.3)
		lip(73, edge - 0.15, 11.6, 0.3)
		// Down into the hollow: east from the rim, a turn on a rock shelf, then north to the floor.
		carvedFlight(w, { from: [h.x0, rim, 70], to: [72.4, 4.5, 70], width: 2.4, floor })
		w.block('sand', 73.6, 70, 2.4, 2.4, floor, 4.5, 0.05)
		carvedFlight(w, { from: [73.6, 4.5, 68.8], to: [73.6, floor, 63.4], width: 2.4, floor })
		// Past the setting sun, turn twice under the high arch. The middle flight
		// bridges the lower gallery; you can also walk straight underneath it.
		const second = { from: [76.6, floor, 71], to: [76.6, 3.8, 75.25], width: 2.4, floor }
		carvedFlight(w, second)
		// A kerb on its open side, or you drop off beside the arch's foot and are stopped by it.
		for (let i = 1; i < 9; i++) {
			const deep = (second.to[2] - second.from[2]) / 9
			const top = floor + ((3.8 - floor) * (i + 1)) / 9
			const z = second.from[2] + deep * (i + 0.5)
			w.block('biscuit', 77.93, z, 0.26, deep + 0.04, floor, top + 0.3, 0.05)
		}
		w.block('sand', 76.6, 76.45, 2.4, 2.4, floor, 3.8, 0.07)
		w.block('biscuit', 76.6, 77.52, 2.36, 0.24, 3.76, 4.21, 0.05)
		w.block('biscuit', 77.93, 76.45, 0.26, 2.4, floor, 4.21, 0.05)
		addSpan(local, collision, {
			from: [75.4, 3.8, 76.45],
			to: [70.6, 5.95, 76.45],
			width: 2.4,
			kerb: 'biscuit',
			arches: false,
		})
		w.block('sand', 69.4, 76.45, 2.4, 2.4, floor, 5.95, 0.07)
		w.block('biscuit', 68.33, 76.45, 0.24, 2.36, 5.91, 6.36, 0.05)
		carvedFlight(w, { from: [69.4, 5.95, 77.65], to: [69.4, rim, walk], width: 2.4, floor })
		// Out through the passage, north, then up the long stair to High Bastion's east door.
		addSpan(local, collision, {
			from: [73.6, floor, z0],
			to: [73.6, floor, 47.95],
			width: 2.4,
			kerb: 'oxide',
		})
		addTerrace(local, collision, {
			cx: 73.6,
			cz: 45.75,
			y: floor,
			w: 4.4,
			d: 4.4,
			clay: 'sand',
			kerb: 'oxide',
			gaps: { south: [[73.6, 1.3]], west: [[45.75, 1.3]], east: [theatreGap] },
		})
		addSpan(local, collision, {
			from: [71.4, floor, 45.75],
			to: [60.95, 5.4, 45.75],
			width: 2.2,
			kerb: 'oxide',
		})
		pennantPosts(w, pennantSpots.at(-1))
		// Gnomon's dial on the open floor beside the second flight.
		pin = buildGnomonHint(w, parts, places.gnomon)
		for (const form of local.geometry.forms) form.segments = 1
	})
	island.print.sun = lowSun
	island.print.pin = pin
	return { ...island, parts }
}

// From the Water landing's north doorway down to level 4's west wall, through a door whose
// lever stands on the Water side: you open the short way home once you have come by ferry.
function buildWaterStair(collision, apart) {
	const { x, y, z } = places.waterGate
	const head = { y: 0.9, z: 78.35, half: 1.9 }
	const halfLanding = 2.2
	// The east road clears the back of the lodge. Keep the Baths turn where it is.
	const east = porchTurn.z
	const north = east - head.half
	const south = head.z + head.half
	const island = makeSegment('water-stair', (local) => {
		if (apart)
			addTerrace(local, collision, {
				cx: x,
				cz: (north + south) / 2,
				y: head.y,
				w: head.half * 2,
				d: south - north,
				gaps: {
					west: [[head.z, 1.65]],
					east: [[east, 1.65]],
					north: [[x, 1.65]],
					south: [[x, 1.65]],
				},
			})
		addSpan(local, collision, {
			from: [x, head.y, apart ? north : south],
			to: [x, y, z + halfLanding],
			width: 3.2,
		})
		addTerrace(local, collision, {
			cx: x,
			cz: z,
			y,
			w: halfLanding * 2,
			d: halfLanding * 2,
			clay: 'sand',
			kerb: 'biscuit',
			gaps: { south: [[x, 1.7]], east: [[z, 1.7]], north: apart ? [[x, 1.15]] : [] },
		})
		// The north kerb stops where the loggia stair leaves the bridge; the south runs on.
		const end = -57.45,
			foot = -61.1,
			face = -59.765
		addSpan(local, collision, {
			from: [x + halfLanding, y, z],
			to: [end, y, z],
			width: 3,
			kerbTrimEnd: end - foot,
		})
		const w = solid(local, collision)
		w.block('celadon', (end + foot) / 2, z + 1.63, end - foot, 0.26, y - 0.6, y + 0.34, 0.05)
		w.block('celadon', (end + face) / 2, z - 1.63, end - face, 0.26, y - 0.6, y + 0.34, 0.05)
		// Only the door gives passage. The wings reach well past the kerbs over the drop,
		// and the little lights in them admit the sky but neither a traveller nor a ball.
		const gx = x + 2.6
		const gate = ['oxide', gx, z, 9, 0.7, y - 9, y + 4.2, 1.6, y + 2.6]
		const arch = { side: true, rise: 0.2, bevel: 0.05 }
		collision.vault(...gate, arch)

		local.backdrop()
		local.vault(...gate, {
			...arch,
			lights: [
				[-4.02, y + 2.1, 0.15, y + 3.28, 0.2],
				[-2.98, y + 1.22, 0.29, y + 3.57, 0.34],
				[-0.63, y + 3, 0.16, y + 3.35, 0.2],
				[0, y + 3, 0.26, y + 3.46, 0.3],
				[0.63, y + 3, 0.16, y + 3.35, 0.2],
				[2.62, y + 1.84, 0.16, y + 3.21, 0.2],
				[3.4, y + 1.46, 0.19, y + 3.54, 0.24],
				[3.98, y + 1.46, 0.14, y + 2.92, 0.17],
			],
		})
		roundCrown(local, y + 3.44, 0.76)

		// Each lip wraps both faces at once. The tall one to the north carries on above
		// the wall, open to the sky a second time.
		function lip(clay, offset, depth, radius, spring, rise, thickness) {
			const outer = radius + thickness
			const top = y + spring + rise + thickness
			const base = y - 9 + depth * 0.1
			const cut = { side: true, rise, flare: 0.1, bevel: 0.055 }
			local.vault(clay, gx, z + offset, 2 * outer, depth, base, top, radius, y + spring, cut)
			roundCrown(local, y + spring, outer)
		}
		lip('celadon', 0, 0.96, 1.7, 2.24, 1.62, 0.43)
		lip('porcelain', 0, 1.32, 1.87, 2.24, 1.79, 0.22)
		lip('porcelain', -2.98, 1.12, 0.48, 5.15, 0.62, 0.21)
		lip('celadon', 3.69, 0.96, 0.58, 3.98, 0.71, 0.2)
		local.backdrop(false)
	})
	const devices = [
		{ device: 'door', id: waterDoor, x: x + 2.6, y, z, halfX: 0.25, halfZ: 1.9, height: 2.6 },
		{ device: 'lever', x: x - 1.4, y, z: z - 1.5, to: [waterDoor] },
	]
	const stair = {
		head: { x: x - head.half, y: head.y, z: head.z },
		bridge: { x: x + head.half, y: head.y, z: east },
		foot: { x, y, z: z - halfLanding },
	}
	return { island, devices, stair }
}

export function buildRegions(collision, glassSteps = collision, lands, sites = {}) {
	const water = buildWaterStair(collision, !!sites[5])
	const glass = buildMirrorPair(collision)
	return {
		islands: [
			...buildMirrors(collision, glassSteps, lands, sites.altamesa?.x ?? 0),
			...glass.islands,
			placeIsland(collision, sites.altamesa, () => buildAltamesa(collision)),
			water.island,
		],
		waterStair: water.stair,
		devices: [...water.devices, ...glass.devices],
		portals: glass.portals,
	}
}

export const regionNames = {
	mirrors: 'Mirrors',
	altamesa: 'Altamesa',
	'water-stair': 'Water stair',
}
