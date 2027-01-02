import { creatureStamp } from '../stamps.js'
import { createCornerNav } from '../../../core/corner-nav.js'
import { keyCapHtml } from '../../../core/keycap.js'
import { pieceNames, placePieces } from '../courts/pieces.js'
import { hasCourtyard, wallFinish } from '../courts/courtyard.js'
import { createHerons, rift } from '../creatures/heron.js'
import {
	encounterSolids,
	findArrival,
	fitsArchitecture,
	footprint as presetRadius,
	walkers,
} from '../sim.js'
import { plateHalf, triggers } from '../devices.js'
import T from '../tune.js'
import lock from '../playground-lock.json'
import playground from '../playground.json'
import { campaignLevel, catalogue, heltborgLevel, levelName } from '../catalogue.js'
import { clayColors } from '../courts/light.js'
import { clayWorld, loadBearing } from '../courts/architecture.js'
import './editor.css'

const presets = T.shooters.map((j) => j.preset)
const zonePresets = [...presets, ...Object.keys(walkers)]
const finishes = Object.keys(clayColors)
// Everything the editor decides per kind: its name, the draft list it lives in, which
// court offers its tool and the piece a fresh placement starts from. Order is palette order.
const shooter = (preset) => () => ({ preset, fireAt: 0.75 })
const kinds = {
	big: { name: 'Tinaja', list: 'jars', tool: 'both', fresh: shooter('big') },
	tall: { name: 'Botijo', list: 'jars', tool: 'both', fresh: shooter('tall') },
	small: { name: 'Puffer', list: 'jars', tool: 'both', fresh: shooter('small') },
	gaban: { name: 'Gabán', list: 'jars', tool: 'both', fresh: shooter('gaban') },
	...walkers,
	snapper: {
		...walkers.snapper,
		tool: 'mesa',
		fresh: () => ({ preset: 'snapper' }),
	},
	wall: {
		name: 'Wall',
		list: 'boxes',
		tool: 'mesa',
		fresh: () => ({ halfX: 2, halfZ: 0.5, height: 2.5 }),
	},
	zone: {
		name: 'Zone',
		list: 'zones',
		tool: 'both',
		fresh: (architecture) => ({
			r: architecture ? 1.5 : 2.5,
			preset: 'big',
			firstAt: 0.5,
			shotDelay: T.zoneShotDelay,
			interval: 2,
			count: 3,
			waitForDefeat: false,
		}),
	},
	...Object.fromEntries(
		triggers.map((device) => [
			device,
			{
				name: device[0].toUpperCase() + device.slice(1),
				list: 'devices',
				tool: 'mesa',
				fresh: () => ({ device, to: [] }),
			},
		]),
	),
	door: {
		name: 'Door',
		list: 'devices',
		tool: 'mesa',
		fresh: () => ({ device: 'door', halfX: 1, halfZ: 0.25, height: 2.5 }),
	},
	portal: {
		name: 'Portal',
		list: 'devices',
		tool: 'island',
		fresh: () => ({ device: 'portal', turn: 0 }),
	},
	// The Drowned Stair's chair (creatures/chair.js), placed twice: where it sits, then where it hides.
	chair: {
		name: 'Chair',
		list: 'devices',
		tool: 'island',
		fresh: () => ({ device: 'chair' }),
	},
	spawn: { name: 'Player start', tool: 'architecture' }, // Moves draft.spawn.
	// The ceramic courts' placeable architecture, one tool per piece.
	...Object.fromEntries(
		pieceNames.map((piece) => [
			piece,
			{
				name: piece[0].toUpperCase() + piece.slice(1),
				list: 'buildings',
				tool: 'architecture',
				fresh: () => ({ piece }),
			},
		]),
	),
}
const islandTools = [...triggers, 'door', 'portal', 'chair']
// The lists that hold enemies, in the order the editor looks for a first piece.
const enemyLists = ['jars', 'snappers', 'zones']
const enemies = (d) => enemyLists.flatMap((key) => d[key] ?? [])
// A Gabán who bides counts his first shot from his turn, not from the start.
const waitsTurn = (p, d) => p.bides && d.jars.some((o) => !o.bides)
const firstPiece = (d) => enemies(d)[0]
const isSpawnZone = (p) => p?.firstAt !== undefined
const kindOf = (p) => (isSpawnZone(p) ? 'zone' : (p.device ?? p.piece ?? p.preset ?? 'wall'))
const outlet = (p) => p?.device === 'door' || p?.device === 'portal'
const outlets = (d) => (d.devices ?? []).filter(outlet)
function freshId(d, kind) {
	const taken = new Set(outlets(d).map((p) => p.id))
	let n = 1
	while (taken.has(`${kind}${n}`)) n++
	return `${kind}${n}`
}
// A plate is paving: a body may start on it, but nothing solid may stand in it.
const paving = (p) => p.device === 'plate'
const standing = (p) =>
	p.preset !== undefined ||
	p.device === 'chair' ||
	(p.halfX === undefined && !p.device && !p.piece && !p.r)
// The chair bolts straight from home to its hiding place. Its whole way, a little wider than
// the chair, must be clear deck: no stone, door, post, portal or other chair across it.
const chairRoom = 0.32
const chairLeast = 1 // metres between home and hiding place
function chairLane({ x, z, hide }) {
	const n = Math.max(1, Math.ceil(Math.hypot(hide.x - x, hide.z - z) / 0.1))
	return Array.from({ length: n + 1 }, (_, i) => ({
		x: x + ((hide.x - x) * i) / n,
		z: z + ((hide.z - z) * i) / n,
		r: chairRoom,
	}))
}
const crosses = (chair, plan) => chairLane(chair).some((spot) => overlaps(spot, plan))
// Two chairs may neither share a hiding place nor cross each other's way.
const lanesMeet = (a, b) => chairLane(a).some((spot) => crosses(b, spot))
const neighbours = (p, others) =>
	paving(p)
		? others.filter((o) => !standing(o))
		: standing(p)
			? others.filter((o) => !paving(o))
			: others
const placementName = (kind) =>
	presets.includes(kind) || walkers[kind] ? kinds[kind].name : kinds[kind].name.toLowerCase()
// A zone's limits, shared by the importer, the inspector and the radius handle.
const zoneMin = { r: 1.5, count: 1, firstAt: 0, shotDelay: 0, interval: 0.1 }
const zoneMaxCount = 12
// What a ring written without them gets in the editor; a lone arrival never reads its interval.
const zoneDefaults = { shotDelay: T.zoneShotDelay, interval: 2 }
const total = (list) => list.reduce((n, p) => n + (p.count ?? (p.preset ? 1 : 0)), 0)
const limit = 'Use up to 40 enemies, including those from zones.'
// Keepaway is played by the Gabáns who start it: the last one down leaves nobody to take the ball.
const castError = (d) =>
	d.keepaway &&
	(!d.jars.length ||
		d.jars.some((p) => p.preset !== 'gaban') ||
		d.snappers?.length ||
		d.zones?.length)
		? 'Keepaway takes at least one Gabán, and no other enemies or rings.'
		: ''
const snap = (n) => Math.round(n * 4) / 4
const clamp = (n, low, high) => Math.max(low, Math.min(n, high))
const seconds = (t) => `${t.toFixed(2)} s`
// Door names can come from the clipboard and appear in both labels and attributes.
const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
export const json = (draft) => JSON.stringify(draft, null, 2)
// Jars come straight after the spawn: the plan indexes preview jars by position.
const pieces = (draft) => [
	draft.spawn,
	...['jars', 'snappers', 'boxes', 'zones', 'buildings', 'devices'].flatMap(
		(key) => draft[key] ?? [],
	),
]
// A building is the solids it cuts, measured once per piece and turn about its origin:
// its feet are the solids that meet the floor, and its plan is their outline.
const shapes = new Map()
function shape({ piece, turn = 0 }) {
	const key = `${piece},${turn}`
	if (!shapes.has(key)) {
		const world = clayWorld()
		placePieces(world, [{ piece, turn }])
		const solids = world.geometry.stonework
		const edge = (axis, half, sign) =>
			Math.max(...solids.map((o) => sign * (o[axis] + sign * o[half])))
		const [x0, x1, z0, z1] = [
			-edge('x', 'halfX', -1),
			edge('x', 'halfX', 1),
			-edge('z', 'halfZ', -1),
			edge('z', 'halfZ', 1),
		]
		shapes.set(key, {
			solids,
			feet: solids.filter((o) => Math.abs(o.bottom) < 1e-6),
			plan: { x: (x0 + x1) / 2, z: (z0 + z1) / 2, halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2 },
		})
	}
	return shapes.get(key)
}
// Every foot stands on stone at the building's floor, corner to corner. The span between
// two feet may cross a gap, as an arch does.
function standsOn(architecture, p) {
	const y = p.y ?? 0
	const firm = (x, z) => Math.abs(architecture.floor(x, y + 1e-5, z) - y) < 1e-5
	return shape(p).feet.every((o) => {
		const hx = Math.max(0, o.halfX - 0.02),
			hz = Math.max(0, o.halfZ - 0.02)
		return [
			[0, 0],
			[-1, -1],
			[-1, 1],
			[1, -1],
			[1, 1],
		].every(([sx, sz]) => firm(p.x + o.x + sx * hx, p.z + o.z + sz * hz))
	})
}
// Two buildings clash only where their clay would meet, not where their outlines do.
// A building may seat into the court's fixed stone, as the arcade does on its kerb, but not
// stand buried in it: count overlaps over 30 cm each way, and only with stone that rises
// from near its floor. Overhead work, like Heltborg's perch on the piers, may interlock.
const buildingsMeet = (a, b) => meets(a, shape(b).solids, b, 1e-6)
const inFixedStone = (p, architecture) =>
	meets(
		p,
		architecture.stonework.filter((o) => !o.piece && o.bottom < (p.y ?? 0) + 2),
		{ x: 0, y: 0, z: 0 },
		0.3,
	)
// Only the authored load-bearing pieces are held, matched exactly; never by overlap.
const sameBuilding = (a, b) =>
	['piece', 'x', 'y', 'z', 'turn'].every((k) => (a[k] ?? 0) === (b[k] ?? 0))
const bears = (p) => loadBearing.some((b) => sameBuilding(b, p))
function meets(a, others, b, seat) {
	const dx = a.x - b.x,
		dy = (a.y ?? 0) - (b.y ?? 0),
		dz = a.z - b.z
	return shape(a).solids.some((s) =>
		others.some(
			(o) =>
				Math.abs(s.x + dx - o.x) < s.halfX + o.halfX - seat &&
				Math.abs(s.z + dz - o.z) < s.halfZ + o.halfZ - seat &&
				s.bottom + dy < o.height - seat &&
				o.bottom < s.height + dy - seat,
		),
	)
}
function footprint(p) {
	if (p.piece) {
		const f = shape(p).plan
		return { ...p, x: p.x + f.x, z: p.z + f.z, halfX: f.halfX, halfZ: f.halfZ }
	}
	// Reserve a landing on both sides, including the traveller's shoulders and a dash step.
	if (p.device === 'portal') {
		const half = T.portalRadius + T.radius
		return { ...p, halfX: half, halfZ: half }
	}
	if (p.device === 'plate') return { ...p, halfX: plateHalf, halfZ: plateHalf }
	if (p.device === 'chair') return { ...p, r: chairRoom }
	if (triggers.includes(p.device)) return { ...p, r: Math.max(0.4, p.r ?? 0) }
	if (p.halfX || p.r) return p
	if (walkers[p.preset]) return { ...p, r: walkers[p.preset].r }
	return { ...p, r: p.preset ? presetRadius(T.shooters[presets.indexOf(p.preset)]) : T.radius }
}

// A wall can butt up against another wall. Only the starting footprints need clearance.
function overlaps(a, b) {
	const x = Math.abs(a.x - b.x) - (a.halfX ?? 0) - (b.halfX ?? 0)
	const z = Math.abs(a.z - b.z) - (a.halfZ ?? 0) - (b.halfZ ?? 0)
	if (!a.r && !b.r) return x < -1e-6 && z < -1e-6
	return Math.hypot(Math.max(0, x), Math.max(0, z)) < (a.r ?? 0) + (b.r ?? 0) - 1e-6
}

// The patrol starts and reinforcement slit belong to the causeway, not the draft.
const roosts = [...createHerons().filter((b) => b.enterAt === 0), rift].map(({ x, z }) => ({
	x,
	z,
	r: 0.62,
}))
const near = (a, b) => Math.abs(a - b) < 1e-5
const carrying = 'The stone above rests on this; it stays where it was built.'
const atHeight = (p, y) => near(p.y ?? 0, y)
function placement(p, all, architecture, bounds) {
	// An authored post in the world plan stands only in a chair's way.
	if (p.device !== 'chair') all = all.filter((o) => !o.post)
	const plan = footprint(p)
	const others = neighbours(p, all)
	const raised = p.preset === 'snapper' && architecture?.raisedSnappers
	if (walkers[p.preset] && (p.y ?? 0) !== 0 && !raised)
		return 'Snappers and herons need level ground on the lowest floor.'
	if (architecture) {
		const onFloor = architecture.floors.some((y) => atHeight(p, y))
		const clear = p.piece
			? standsOn(architecture, p) && !inFixedStone(p, architecture)
			: fitsArchitecture(architecture, p)
		if (!onFloor || !clear) return 'Find clear, level stone on this floor.'
		if (architecture.herons && atHeight(p, 0) && roosts.some((roost) => overlaps(plan, roost)))
			return 'Leave the herons room to enter.'
		// A jar may stand in a gate's mouth; buildings meet the pieces through their clay.
		const taken = p.piece
			? others.some((other) => other.piece && buildingsMeet(p, other))
			: others.some(
					(other) => !other.piece && atHeight(other, p.y ?? 0) && overlaps(plan, footprint(other)),
				)
		return taken ? 'That spot is taken.' : ''
	}
	const { halfX, halfZ } = bounds
	if (
		Math.abs(p.x) + (plan.r ?? plan.halfX) > halfX ||
		Math.abs(p.z) + (plan.r ?? plan.halfZ) > halfZ
	)
		return `Keep the piece on the ${bounds.place ?? 'mesa'}.`
	if (p.device === 'portal' && bounds.overhead?.some((o) => overlaps(plan, o)))
		return 'Find a higher ceiling for both sides of the portal.'
	if (others.some((other) => overlaps(plan, footprint(other)))) return 'That spot is taken.'
	if (others.some((other) => other.device === 'chair' && other.hide && crosses(other, plan)))
		return 'Leave the chair its way to cover.'
	if (p.device === 'chair' && p.hide) {
		const { hide } = p
		if (Math.abs(hide.x) + chairRoom > halfX || Math.abs(hide.z) + chairRoom > halfZ)
			return `Let the chair hide on the ${bounds.place ?? 'mesa'}.`
		if (Math.hypot(hide.x - p.x, hide.z - p.z) < chairLeast)
			return 'Send the chair at least a metre from home.'
		if (others.some((other) => crosses(p, footprint(other))))
			return 'Something stands in the chair’s way.'
		if (others.some((other) => other.device === 'chair' && other.hide && lanesMeet(p, other)))
			return 'Give each chair its own way to cover.'
	}
	return ''
}

// The bridges close and the whole cast wakes up. Check the draft against the new
// walls and every creature, allowing a plate beneath a creature as in the editor.
export function fitsChallenge(devices, obstacles, bounds) {
	return devices.every(
		(d) => !['portal', 'chair'].includes(d.device) && !placement(d, obstacles, null, bounds),
	)
}

// Hand-written settings of a few levels, each a handful of numbers.
function positive(of, ...keys) {
	if (!keys.every((key) => Number.isFinite(of?.[key]) && of[key] > 0))
		throw Error(`Give ${keys.join(', ')} as numbers above zero.`)
	return Object.fromEntries(keys.map((key) => [key, of[key]]))
}
function readFooting(list, bounds) {
	if (!Array.isArray(list)) throw Error('Give the footing as a list of patches of sand or glaze.')
	return list.map((patch) => {
		if (!['sand', 'glaze'].includes(patch?.kind)) throw Error('Each patch must be sand or glaze.')
		const { kind, x, y, z, round } = patch
		if (![x, z].every(Number.isFinite) || (y !== undefined && !Number.isFinite(y)))
			throw Error('Give each patch of sand or glaze a position.')
		const { halfX, halfZ } = positive(patch, 'halfX', 'halfZ')
		if (halfX > bounds.halfX || halfZ > bounds.halfZ)
			throw Error('Keep each patch smaller than the mesa.')
		if (
			round !== undefined &&
			(!Number.isFinite(round) || round < 0 || round > Math.min(halfX, halfZ))
		)
			throw Error('Keep rounded corners within the patch.')
		return { kind, x, y, z, halfX, halfZ, round }
	})
}
function readWheel({ x, z, rate, windows, ...size }) {
	if (![x, z, rate].every(Number.isFinite) || !Array.isArray(windows))
		throw Error('Give the wheel a position, a rate and its windows.')
	return {
		x,
		z,
		rate,
		...positive(size, 'r', 'ring', 'thick', 'height', 'sill', 'lintel'),
		windows: windows.map((w) => {
			if (!Number.isFinite(w?.at)) throw Error('Give each window an angle.')
			return { at: w.at, ...positive(w, 'wide') }
		}),
	}
}

// What a level was written with, so that its own snug corners are not held against it.
const writtenLevel = (level, slot, architecture) =>
	level === heltborgLevel
		? architecture
		: (catalogue.get(level)?.encounter ?? (slot === 'playground.trial-3' ? lock : playground))
// A level may be written with a creature snug against a pier. While he stands where it put him, he may
// touch the very stones he touched there; any stone moved or added since still has to clear him.
const sameSpot = (a, b) =>
	['x', 'y', 'z'].every((key) => (a[key] ?? 0) === (b[key] ?? 0)) &&
	['preset', 'piece', 'device', 'r', 'halfX', 'halfZ', 'height'].every((key) => a[key] === b[key])
const sameStone = (a, b) =>
	['x', 'z', 'halfX', 'halfZ', 'bottom', 'height'].every((k) => a[k] === b[k])
function besideOwnStone(p, architecture, { jars, architecture: original }) {
	if (!jars.some((j) => sameSpot(j, p))) return architecture
	const touched = original.stonework.filter(
		(o) => !fitsArchitecture({ ...original, stonework: [o] }, p),
	)
	const stonework = architecture.stonework.filter((o) => !touched.some((t) => sameStone(t, o)))
	return { ...architecture, stonework }
}
// Only the encounter's own fields cross the clipboard, never a sim, a view or editor state.
export function readDraft(
	text,
	obstacles,
	architecture,
	bounds,
	cut,
	island = false,
	written = null,
) {
	const home = written ? pieces({ boxes: [], ...written }) : []
	const smallestRing = Math.min(zoneMin.r, ...(written?.zones ?? []).map((z) => z.r))
	const {
		title,
		seed,
		aloft,
		balcony,
		patience,
		hot,
		pocketPuffer,
		keepaway,
		armed,
		haste,
		wheel,
		shadows,
		lowSun,
		crossfire,
		oneBall,
		nido,
		king,
		footing,
		borrowed,
		spawn,
		jars = [],
		boxes,
		zones = [],
		snappers = [],
		alfils = [],
		buildings,
		devices = [],
	} = JSON.parse(text)
	if (
		typeof title !== 'string' ||
		!title.trim() ||
		!Number.isSafeInteger(seed) ||
		!Array.isArray(jars) ||
		!Array.isArray(zones) ||
		!Array.isArray(snappers) ||
		!Array.isArray(alfils) ||
		!Array.isArray(devices) ||
		(!jars.length &&
			!zones.length &&
			!snappers.length &&
			!alfils.length &&
			!devices.length &&
			!king &&
			!island) ||
		!Array.isArray(boxes)
	)
		throw Error('Include a title, seed, spawn, boxes and at least one enemy, zone or device.')
	if (
		island &&
		(jars.length ||
			zones.length ||
			snappers.length ||
			boxes.length ||
			devices.some((d) => !islandTools.includes(d.device)))
	)
		throw Error('Only devices belong on the island.')
	if (architecture && !architecture.doorsHold && devices.length)
		throw Error('Place devices on the mesa.')
	if (architecture && boxes.length) throw Error('The tower walls are fixed.')
	if (buildings !== undefined && (!architecture || !Array.isArray(buildings)))
		throw Error('Only the ceramic courts take buildings.')
	if (architecture && !architecture.raisedSnappers && snappers.length)
		throw Error('Place Snappers on the mesa.')
	const point = ({ x, z, y }) => {
		if (![x, z].every(Number.isFinite)) throw Error('Each piece needs an x and z position.')
		if (y === undefined) return { x, z }
		if (!architecture || !Number.isFinite(y)) throw Error('Use a tower floor for raised pieces.')
		return { x, y, z }
	}
	const draft = {
		title,
		seed,
		...(aloft > 0 && Number.isFinite(aloft) && { aloft }),
		...(balcony?.high > 0 && Number.isFinite(balcony.high) && { balcony: { high: balcony.high } }),
		...(patience > 0 && Number.isFinite(patience) && { patience }),
		...(hot && {
			hot: { ...positive(hot, 'steps', 'stride') },
		}),
		...(pocketPuffer === true && { pocketPuffer }),
		...(keepaway === true && { keepaway }),
		...(armed === true && { armed }),
		...(haste !== undefined && positive({ haste }, 'haste')),
		...(wheel && !architecture && { wheel: readWheel(wheel) }),
		...(shadows === true && { shadows }),
		...(lowSun === true && { lowSun }),
		...(crossfire === true && { crossfire }),
		...(crossfire?.stops === true && {
			crossfire: { stops: true, ...(crossfire.bites === true && { bites: true }) },
		}),
		...(oneBall === true && { oneBall }),
		...(nido === true && { nido }),
		...(king && { king: point(king) }),
		...(footing !== undefined && { footing: readFooting(footing, bounds) }),
		...(Number.isFinite(borrowed?.z) && { borrowed: { z: borrowed.z } }),
		spawn: point(spawn),
		jars: jars.map(({ preset, fireAt, every, loft, put, bides, hugs, ...p }) => {
			if (!presets.includes(preset) || !Number.isFinite(fireAt) || fireAt < 0)
				throw Error(
					'Use big for Tinaja, tall for Botijo, small for Puffer and gaban for Gabán. First shot must be 0 s or later.',
				)
			// One who is put stays where he stands, and may stand on a wall.
			const raised = put === true && !architecture && Number.isFinite(p.y)
			const at = raised ? { ...point({ x: p.x, z: p.z }), y: p.y } : point(p)
			const jar = { preset, ...at, fireAt, ...(put === true && { put }) }
			if (loft !== undefined) {
				if (!Array.isArray(loft) || !loft.length || !loft.every((n) => Number.isFinite(n) && n > 0))
					throw Error('Give the jar a list of lofts greater than zero.')
				jar.loft = loft
			}
			if (preset === 'gaban' && bides === true) jar.bides = true
			if (preset === 'gaban' && (hugs === true || hugs === 'hurt')) jar.hugs = hugs
			if (every !== undefined) Object.assign(jar, positive({ every }, 'every'))
			// With a `loft` an opening is only how the first ball flies, among buildings as on open ground.
			const floats = !architecture || p.opening?.loft !== undefined
			if (!floats && p.opening !== undefined) {
				const { range, z, flight, above, seen, landing } = p.opening
				const gated = range !== undefined
				const crossing = z !== undefined || flight !== undefined
				if (
					(!gated && !crossing) ||
					(gated && !(Number.isFinite(range) && range > 0)) ||
					(crossing && !(Number.isFinite(z) && Number.isFinite(flight) && flight > 0))
				)
					throw Error('Use a range or a crossing point and flight time for the opening.')
				jar.opening = {
					...(gated ? { range } : {}),
					...(crossing ? { z, flight } : {}),
					...(Number.isFinite(landing?.y) && { landing: point(landing) }),
					...(Number.isFinite(above) && { above }),
					...(seen === true && { seen }),
				}
			}
			if (floats && p.opening !== undefined) {
				const { range, flight, loft: float, gentle, soft, lesson } = p.opening
				jar.opening = {
					...(range > 0 && Number.isFinite(range) && { range }),
					...(flight !== undefined && positive({ flight }, 'flight')),
					...positive({ loft: float }, 'loft'),
					...(gentle === true && { gentle }),
					...(lesson === true && { lesson }),
					...(soft === true && { soft }),
				}
			}
			return jar
		}),
		boxes: boxes.map(({ id, halfX, halfZ, height, bottom, finish, stage, ...p }) => {
			if (![halfX, halfZ, height].every((v) => Number.isFinite(v) && v > 0))
				throw Error('Give each wall positive dimensions.')
			if (finish !== undefined && !finishes.includes(finish))
				throw Error(`Choose a wall finish from ${finishes.join(', ')} or omit it for Auto.`)
			if (id !== undefined && typeof id !== 'string') throw Error('A wall id is a name.')
			const wall = { ...point(p), halfX, halfZ, height, ...(finish && { finish }) }
			if (stage === true) wall.stage = true
			if (bottom > 0 && bottom < height) wall.bottom = bottom
			return id ? { id, ...wall } : wall
		}),
	}
	if (buildings)
		draft.buildings = buildings.map(({ piece, turn = 0, ...p }) => {
			if (!pieceNames.includes(piece) || ![0, 1, 2, 3].includes(turn))
				throw Error(`Build a ${pieceNames.join(', ')}, turned 0 to 3 quarters.`)
			return { piece, ...point(p), ...(turn ? { turn } : {}) }
		})
	const held = (architecture?.buildings ?? []).filter(bears)
	if (draft.buildings && !held.every((b) => draft.buildings.some((c) => sameBuilding(b, c))))
		throw Error(carrying)
	if (snappers.length) draft.snappers = snappers.map((p) => ({ preset: 'snapper', ...point(p) }))
	if (alfils.length)
		draft.alfils = alfils.map(({ peekX, peekZ, firstAt, range, side, yaw, ...p }) => {
			const entry = { ...point(p) }
			if (peekX !== undefined) {
				if (!Number.isFinite(peekX)) throw Error('Give each Alfil a finite peekX.')
				entry.peekX = peekX
			}
			if (peekZ !== undefined) {
				if (!Number.isFinite(peekZ)) throw Error('Give each Alfil a finite peekZ.')
				entry.peekZ = peekZ
			}
			if (firstAt !== undefined) {
				if (!Number.isFinite(firstAt) || firstAt < 0)
					throw Error('Give each Alfil a non-negative firstAt.')
				entry.firstAt = firstAt
			}
			if (range !== undefined) Object.assign(entry, positive({ range }, 'range'))
			if (side !== undefined) {
				if (side !== 1 && side !== -1) throw Error('Give each Alfil a side of 1 or -1.')
				entry.side = side
			}
			if (yaw !== undefined) {
				if (!Number.isFinite(yaw)) throw Error('Give each Alfil a finite yaw.')
				entry.yaw = yaw
			}
			return entry
		})
	if (devices.length) {
		draft.devices = devices.map(({ device, id, to = [], halfX, halfZ, height, travel, ...p }) => {
			if (device === 'portal' && island) {
				const turn = p.turn ?? 0
				if (typeof id !== 'string' || !id || ![0, 1, 2, 3].includes(turn))
					throw Error('Give the portal an id and a turn from 0 to 3.')
				return { device, id, ...point(p), turn }
			}
			if (device === 'chair' && island) {
				const { hide } = p
				if (![hide?.x, hide?.z].every(Number.isFinite))
					throw Error('Give the chair a hiding place with an x and z.')
				return { device, ...point(p), hide: { x: hide.x, z: hide.z } }
			}
			if (device === 'door') {
				if (![halfX, halfZ, height].every((v) => Number.isFinite(v) && v > 0))
					throw Error('Give each door positive dimensions.')
				if (typeof id !== 'string' || !id) throw Error('Name each door with an id.')
				const own = travel !== undefined && positive({ travel }, 'travel')
				// A shutter on open ground may start a little under the paving.
				const sunk = !architecture && Number.isFinite(p.y)
				const at = sunk ? { ...point({ x: p.x, z: p.z }), y: p.y } : point(p)
				return { device, id, ...at, halfX, halfZ, height, ...own }
			}
			if (!triggers.includes(device)) throw Error('Choose a plate, target, lever, socket or door.')
			if (!Array.isArray(to) || !to.every((door) => typeof door === 'string'))
				throw Error('Wire each switch to a device id.')
			const bell = {}
			if (device === 'target') {
				for (const key of ['r', 'centre'])
					if (p[key] !== undefined) Object.assign(bell, positive(p, key))
				if (p.stays === true) bell.stays = true
			}
			return { device, ...point(p), ...bell, to }
		})
		const mouths = draft.devices.filter((d) => d.device === 'portal')
		if (mouths.length && (mouths.length !== 2 || mouths[0].id !== mouths[1].id))
			throw Error('Place one pair of portals with a shared id.')
		const ids = draft.devices.filter((d) => d.device === 'door').map((d) => d.id)
		if (mouths.length) ids.push(mouths[0].id)
		if (new Set(ids).size !== ids.length) throw Error('Give each door or pair its own id.')
		if (draft.devices.some((d) => d.to?.some((id) => !ids.includes(id))))
			throw Error('Wire only to doors or portals on this map.')
	}
	if (!island && spawn.pitch !== undefined) {
		if (!Number.isFinite(spawn.pitch) || Math.abs(spawn.pitch) > 1.35)
			throw Error('Invalid starting angle.')
		draft.spawn.pitch = spawn.pitch
	}
	if (!island && Number.isFinite(spawn.yaw)) draft.spawn.yaw = spawn.yaw
	if (zones.length)
		draft.zones = zones.map(
			(
				{
					r,
					preset,
					firstAt,
					shotDelay = zoneDefaults.shotDelay,
					interval = zoneDefaults.interval,
					count,
					waitForDefeat,
					pace,
					hunter,
					clear,
					leap,
					rally,
					...p
				},
				index,
			) => {
				const m = zoneMin
				if (!Number.isFinite(shotDelay) || shotDelay < m.shotDelay)
					throw Error(`Allow ${m.shotDelay} s or more before the first attack.`)
				if (
					!zonePresets.includes(preset) ||
					![r, firstAt, interval].every(Number.isFinite) ||
					r < smallestRing ||
					firstAt < m.firstAt ||
					interval < m.interval ||
					!Number.isInteger(count) ||
					count < m.count ||
					count > zoneMaxCount ||
					![true, false, undefined].includes(waitForDefeat)
				)
					throw Error(
						`Each zone needs an enemy, radius ≥ ${m.r} m, start ≥ ${m.firstAt} s, interval ≥ ${m.interval} s, count ${m.count}–${zoneMaxCount} and a wait setting.`,
					)
				if (
					p.after !== undefined &&
					(!Number.isInteger(p.after) || p.after < 0 || p.after >= index || p.afterJars)
				)
					throw Error('A ring can wait for an earlier ring or the jars, but not both.')
				const { range, above } = p.opening ?? {}
				const opening = architecture &&
					Number.isFinite(range) &&
					Number.isFinite(above) && { opening: { range, above } }
				return {
					...point(p),
					r,
					preset,
					firstAt,
					shotDelay,
					interval,
					count,
					...(waitForDefeat !== undefined && { waitForDefeat }),
					...(pace !== undefined && positive({ pace }, 'pace')),
					...(hunter && {
						hunter: {
							...positive(
								hunter,
								...['pace', 'pinned', 'followThrough', 'tracks'].filter((key) => key in hunter),
							),
							...(hunter.waits === true && { waits: true }),
						},
					}),
					...(clear !== undefined && positive({ clear }, 'clear')),
					...(leap && { leap: positive(leap, 'lift', 'time') }),
					...(rally && {
						rally: { ...positive(rally, 'delay'), drop: positive(rally.drop, 'lift', 'time') },
					}),
					...(p.afterJars === true && { afterJars: true }),
					...(p.after !== undefined && { after: p.after }),
					...(p.put === true && { put: true }),
					...opening,
				}
			},
		)
	if (total(pieces(draft)) > 40) throw Error(limit)
	if (castError(draft)) throw Error(castError(draft))
	// On open ground, what still stands where it was written is taken as it is.
	const parts = pieces(draft).filter((part) => !isSpawnZone(part))
	// Each written piece vouches for one only, so a second on the same spot must find room.
	const unclaimed = [...home]
	const asWritten = new Set(
		parts.filter((part) => {
			const i = unclaimed.findIndex((p) => p && sameSpot(p, part))
			return i >= 0 && unclaimed.splice(i, 1)
		}),
	)
	const solids = architecture ? [] : [...obstacles, ...asWritten]
	const draftArchitecture = architecture && cut(draft)
	for (const part of parts) {
		// The island marker records a visit, not a reserved start. It may be in an open door.
		if ((!architecture && asWritten.has(part)) || (island && part === draft.spawn)) continue
		const world = written?.architecture
			? besideOwnStone(part, draftArchitecture, written)
			: draftArchitecture
		const error = placement(part, solids, world, bounds)
		if (error) throw Error(error)
		solids.push(part)
	}
	return draft
}

// The same little stamps on the palette and the plan, in a two-metre square.
function stamp(kind) {
	if (pieceNames.includes(kind))
		return '<path fill="#d9a07c" d="M-1 1V-.35Q-1-1 0-1Q1-1 1-.35V1H.45V-.1Q.45-.45 0-.45Q-.45-.45-.45-.1V1Z"/>'
	if (kind === 'zone')
		return `<circle r="1.1" stroke-dasharray=".27 .14" fill="#9ecac0"/><path d="M-.55 0H.55M0-.55V.55" stroke-width=".22" stroke-linecap="round"/>`
	if (kind === 'wall')
		return '<path d="M-1-.46H1V.58H-1Z" fill="#958599"/><path fill="#d3c6d1" d="M-1-.62H1V.29H-1ZM-.15-.62V.29"/>'
	if (kind === 'plate')
		return '<rect x="-1" y="-1" width="2" height="2" rx=".25" fill="#d8c39a"/><circle r=".55" fill="var(--ui-cream)"/>'
	if (kind === 'target')
		return '<circle r="1" fill="var(--ui-cream)"/><circle r=".62" fill="none"/><circle r=".25" fill="#c98462"/>'
	if (kind === 'lever')
		return '<path fill="#d8c39a" d="M-1 .38H1V1H-1Z"/><path fill="#7fb5b0" d="M-.2 .46 .4-.7 .7-.54 .2 .46Z"/><circle cx=".57" cy="-.61" r=".41" fill="#d37d57"/>'
	if (kind === 'socket')
		return '<path fill="#c98462" d="M-.7 .54H.7L.88 1H-.88Z"/><circle cy="-.14" r=".88" fill="#7fb5b0"/><circle cy="-.14" r=".56" fill="var(--ui-cream)"/>'
	if (kind === 'chair')
		return '<path fill="#c9a47a" d="M-.62-.9H.62V-.62H-.62Z"/><path fill="#d8c39a" d="M-.7-.5H.7V.6H-.7Z"/><path fill="#c98462" d="M-.42-.84H.42V-.68H-.42Z"/><circle cx="-.22" cy=".34" r=".1" fill="currentColor"/><circle cx=".22" cy=".34" r=".1" fill="currentColor"/>'
	if (kind === 'portal')
		return '<ellipse rx="1" ry=".34" fill="#7fb5b0"/><path fill="var(--ui-cream)" d="M-.36.46H.36L0 1Z"/>'
	if (kind === 'door')
		return '<path d="M-1-.45H1V.45H-1Z" fill="#7fb5b0"/><path d="M-.6 .45V-.45M0 .45V-.45M.6 .45V-.45" stroke-width=".08"/>'
	if (kind === 'spawn')
		return `<circle r=".69" fill="var(--ui-cream)"/><path fill="#73a999" d="M-.55.22L-.53-.26 0-.53 .56-.25 .55.2 0 .51Z"/><path d="M-.29-.75L0-1.11 .29-.75Z"/><path fill="#d37d57" d="M.3.16L.64-.24 .92-.16 .98.33 .69.61Z"/>`
	return (
		creatureStamp(kind) ??
		`<circle r="1" fill="var(--ui-cream)"><title>${kinds[kind]?.name ?? kind}</title></circle>`
	)
}

function block(p, fixed, fill = '#c6bccb') {
	if (p.r)
		return `<g transform="translate(${p.x} ${p.z}) scale(${p.r})" stroke-width=".055" stroke="currentColor">
		<path d="M-.45-1H.45L1-.45V.45L.45 1H-.45L-1 .45V-.45Z" fill="#d9b795"/>
		<circle r=".73" fill="var(--ui-paper)"/><path fill="#bc927d" d="M-.46 0L0-.46 .46 0 0 .46Z"/></g>`
	return `<g transform="translate(${p.x} ${p.z})"><rect x="${-p.halfX}" y="${-p.halfZ}" width="${2 * p.halfX}" height="${2 * p.halfZ}" fill="${fixed ? '#dcc1a7' : fill}" stroke="currentColor" stroke-width="${fixed ? 1 : 2}" vector-effect="non-scaling-stroke"/>
	<rect x="${-p.halfX}" y="${-p.halfZ}" width="${2 * p.halfX}" height="${2 * p.halfZ}" fill="url(#jar-hatch)"/></g>`
}

// Slice the same solid sections that shelter the player. A stair appears on both
// landings, with light treads at the upper end and a darker foot.
function floorPlan(architecture, y) {
	const { floors, base, stonework } = architecture
	const i = floors.indexOf(y)
	const supports = [...base, ...stonework].filter(
		(o) => near(o.height, y) && near(architecture.floor(o.x, y + 1e-5, o.z), y),
	)
	const steps = stonework.filter((o) => {
		const depth = Math.min(o.halfX, o.halfZ) * 2
		return (
			(near(depth, 0.5) || near(depth, 0.6)) &&
			near(o.height / 0.24, Math.round(o.height / 0.24)) &&
			o.height > (floors[i - 1] ?? y) + 1e-5 &&
			o.height <= (floors[i + 1] ?? y) + 1e-5
		)
	})
	const walls = stonework.filter(
		(o) => o.height > y + 1e-5 && o.bottom < y + T.height && !steps.includes(o),
	)
	const shape = (o) =>
		`M${o.x - o.halfX} ${o.z - o.halfZ}h${o.halfX * 2}v${o.halfZ * 2}h${-o.halfX * 2}Z`
	const paving = supports.map(shape).join('')
	const blocks = walls.map(shape).join('')
	const stairs = steps
		.map(
			(o) =>
				`<path d="${shape(o)}" fill="hsl(32 58% ${58 + (o.height - y) * 5}%)" stroke="currentColor" stroke-width=".04"/>`,
		)
		.join('')
	const ink = `<path d="${paving}" fill="var(--ui-paper)"/><path d="${paving}" fill="url(#jar-grid)"/>${stairs}<path d="${blocks}" fill="#af9081"/><path d="${blocks}" fill="url(#jar-hatch)"/>`
	return { ink, ...planBounds([...supports, ...steps, ...walls]) }
}

// The numbered levels can lie well away from the Playground's centre.
function planBounds(visible) {
	function extent(axis, half) {
		const lo = Math.min(...visible.map((o) => o[axis] - (o.r ?? o[half]))),
			hi = Math.max(...visible.map((o) => o[axis] + (o.r ?? o[half])))
		return [(lo + hi) / 2, (hi - lo) / 2 + 2]
	}
	const [cx, x] = extent('x', 'halfX'),
		[cz, z] = extent('z', 'halfZ')
	return { cx, cz, x, z }
}

// Only the editor reopens these drafts. Starting a campaign court still uses its authored layout.
const drafts = new Map()
// The Playground is level 0. Its draft lives under `playground`; the slot the old Freeplay
// used (`0`) is read once when `playground` holds nothing, and never written or removed.
const storageOf = (slot) => `dodgethis.editor.${slot}`
function savedDraft(slot, read, level) {
	const keys = slot === 'playground' ? ['playground', '0'] : [slot]
	// Earlier plans may be filed by name, or in the Playground before the fight had a number.
	const legacy = catalogue.get(level)?.legacy
	if (legacy && slot === `level-${level}`)
		keys.push(`level-${legacy}`, `playground.trial-${legacy}`)
	for (const key of keys) {
		try {
			const saved = sessionStorage.getItem(storageOf(key))
			if (saved) return read(saved)
		} catch (error) {
			// Storage may be disabled, or a previous draft no longer fits the level.
			console.warn(`Studio left out the saved draft '${key}': ${error.message}`)
		}
	}
	return null
}
// A court that plays its own edit (the Playground, an island) reopens this tab's last one.
export function keptDraft(slot, { obstacles, bounds, island = false }) {
	const written = island ? undefined : writtenLevel(0, slot)
	return (
		drafts.get(slot) ??
		savedDraft(slot, (saved) =>
			readDraft(saved, obstacles, null, bounds, undefined, island, written),
		)
	)
}
function warnOnExit(event) {
	event.preventDefault()
	event.returnValue = true
}

export function openEditor({
	bounds,
	level,
	slot: draftSlot,
	island = false,
	encounter: layout,
	obstacles,
	onPlay,
	onBack,
	onSwitch,
	mountNav,
	preview,
	architecture,
	world: worldFor,
}) {
	// The ceramic courts recut their clay when a building moves; the plan and the
	// placement checks follow the draft's own world.
	const authored = architecture
	const cut = (d) => (authored && worldFor ? worldFor(d).architecture : authored)
	const source = island ? undefined : writtenLevel(level, draftSlot, architecture)
	const written = source && { ...source, architecture: architecture && cut(source) }
	// A raised island is edited as a flat plan centred on itself: its fixed stone is `obstacles`,
	// its deck is `bounds`, and only the pieces that work there are offered. Its draft is its own.
	const storageKey = storageOf(draftSlot)
	if (!island && (mountNav || !level) && !drafts.has(draftSlot)) {
		const saved = savedDraft(
			draftSlot,
			(text) => readDraft(text, obstacles, architecture, bounds, cut, island, written),
			level,
		)
		if (saved) drafts.set(draftSlot, saved)
	}
	// The island already loaded its draft into the world. Read the live pieces and position.
	const encounter = island ? layout : (drafts.get(draftSlot) ?? layout)
	const courtyard = hasCourtyard(level)
	const root = document.createElement('dialog')
	root.className = 'jars-editor'
	root.setAttribute('aria-label', 'Map editor')
	root.innerHTML = `
		<header>
			<select class="je-level" aria-label="Level"></select>
			<label class="je-title">Title<input aria-label="Map title" spellcheck="false"></label>
			<div class="je-play"><button data-act="undo" disabled aria-keyshortcuts="Control+Z Meta+Z" title="Undo (Ctrl/⌘ Z)">Undo</button>
			<button data-act="redo" disabled aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y" title="Redo (Ctrl/⌘ Shift Z or Ctrl Y)">Redo</button>
			<button data-act="play">Play ${keyCapHtml('E')}</button></div></header>
		<div class="je-map">
			<svg class="je-plan" aria-label="Court plan" tabindex="0">
				<defs>
					<pattern id="jar-grid" patternUnits="userSpaceOnUse" width="1" height="1"><path d="M0 1V0H1" fill="none" stroke="#af825f" stroke-width=".035" opacity=".55"/><circle r=".053" fill="#ae8a6e"/></pattern>
					<pattern id="jar-hatch" patternUnits="userSpaceOnUse" width=".22" height=".22" patternTransform="rotate(40)"><path d="M0 0V.22" stroke="currentColor" opacity=".35" stroke-width=".07"/></pattern>
				</defs>
				<g class="je-stone">${architecture ? '' : `<rect x="${-bounds.halfX}" y="${-bounds.halfZ}" width="${2 * bounds.halfX}" height="${2 * bounds.halfZ}" fill="url(#jar-grid)"/>${obstacles.map((o) => block(o, true)).join('')}`}</g>
				<g class="je-paths"></g><g class="je-pieces"></g><g class="je-balls"></g>
			</svg>
			<div class="je-zoom"><button data-act="out" aria-label="Zoom out">−</button><button data-act="fit">Fit</button><button data-act="in" aria-label="Zoom in">+</button></div>
			<span class="je-scale">1 m</span><output class="je-notice" aria-live="polite"></output>
		</div>
		<aside>
			${architecture ? `<div class="je-floors"><button data-act="down" aria-label="Floor below">↓</button><select aria-label="Floor">${architecture.floors.map((y, i) => `<option value="${y}">Floor ${i + 1} · ${Number(y.toFixed(2))} m</option>`).join('')}</select><button data-act="up" aria-label="Floor above">↑</button></div>` : ''}
			<section class="je-tools">${Object.keys(kinds)
				.filter((k) =>
					island
						? islandTools.includes(k)
						: [architecture ? 'architecture' : 'mesa', 'both'].includes(kinds[k].tool),
				)
				.map(
					(kind) =>
						`<button data-tool="${kind}" title="Place ${placementName(kind)}"><svg viewBox="-1.25 -1.25 2.5 2.5" stroke="currentColor" stroke-width=".1">${stamp(kind)}</svg>${kinds[kind].name}</button>`,
				)
				.join('')}</section>
			<section class="je-selection"></section>
			<section class="je-transfer"><button data-act="copy">Copy JSON</button><button data-act="paste">Paste JSON</button></section>
		</aside>
		<footer><output class="je-time"></output><div class="je-track"><div></div><input aria-label="Preview time" type="range" min="0" step="any" value="0"></div><button data-act="hit"></button><div class="je-schedule"></div></footer>
		<dialog class="je-json"><label>Map JSON<textarea rows="10" spellcheck="false"></textarea></label><p role="alert"></p><button data-act="close">Cancel</button> <button data-act="import">Load</button></dialog>`
	const find = (selector) => root.querySelector(selector)
	const header = find('header')
	const label = mountNav ? 'Back to Levels' : onBack ? 'Back to home' : 'Back to court'
	const nav = createCornerNav(header, { label })
	nav.el.replaceChildren(nav.back)
	nav.back.dataset.act = 'back'
	nav.back.title = label
	let removeNav
	if (mountNav) {
		const row = document.createElement('div')
		row.className = 'je-navigation'
		row.append(nav.el)
		header.prepend(row)
		removeNav = mountNav(row)
	} else header.prepend(nav.el)
	const picker = find('.je-level')
	for (const n of catalogue.keys()) picker.add(new Option(levelName(n), n))
	picker.add(new Option(levelName(0), 0))
	// Keep a second draft of the same fight, or one whose plan has since left the game,
	// within reach in this tab. The slot is private to Studio and never travels in a link.
	const earlier = new Map()
	if (mountNav && !island) {
		try {
			for (const key of Object.keys(sessionStorage)) {
				const id = key.match(/^dodgethis\.editor\.playground\.trial-([a-z0-9-]+)$/)?.[1]
				if (!id || id === '3') continue
				const n = [...catalogue].find(([, entry]) => entry.legacy === id)?.[0]
				if (
					n &&
					!sessionStorage.getItem(storageOf(`level-${id}`)) &&
					!sessionStorage.getItem(storageOf(`level-${n}`))
				)
					continue
				const slot = `playground.trial-${id}`
				earlier.set(slot, n ?? 0)
				picker.add(new Option(`Earlier draft · ${n ? levelName(n) : id}`, slot))
			}
		} catch {
			// With storage blocked, only this page's drafts are available.
		}
	}
	picker.value = earlier.has(draftSlot) ? draftSlot : level
	picker.onchange = () =>
		earlier.has(picker.value)
			? onSwitch(earlier.get(picker.value), picker.value)
			: onSwitch(campaignLevel(picker.value))
	if (island) {
		picker.hidden = true
		find('footer').hidden = true
	}
	const board = find('.je-plan')
	const title = find('.je-title input')
	title.readOnly = island
	const clock = find('input[type=range]')
	const notice = find('.je-notice')
	const schedule = find('.je-schedule')
	let pathStart,
		hit,
		markedZone,
		arrivals,
		marks = []
	const panel = find('.je-json')
	const text = find('textarea')
	const history = []
	const future = []
	let draft = encounter.zones
		? {
				...encounter,
				zones: encounter.zones.map((zone) => ({ ...zoneDefaults, ...zone })),
			}
		: encounter
	// An older draft keeps the buildings it was opened among.
	if (architecture?.buildings && !draft.buildings)
		draft = { ...draft, buildings: architecture.buildings }
	let floor = architecture?.floors.find((y) => atHeight(draft.spawn, y)) ?? 0
	let slice
	const visible = (p) => !architecture || atHeight(p, floor)
	const onLevel = (p) =>
		!architecture ||
		(p.y >= floor - 1e-5 &&
			p.y < (architecture.floors[architecture.floors.indexOf(floor) + 1] ?? Infinity) - 1e-5)
	const pick = () => enemies(draft).find(visible) ?? (visible(draft.spawn) ? draft.spawn : null)
	let selected = architecture ? pick() : firstPiece(draft)
	let tool, drag, ghost, timer, frames, zoom, cx, cz, unit
	let wiring = null // the switch waiting for a door or portal
	const destination = island ? 'a door or portal' : 'a door'

	function say(message) {
		clearTimeout(timer)
		notice.textContent = message
		timer = setTimeout(() => {
			notice.textContent = ''
		}, 2200)
	}
	function changeFloor(index) {
		floor = architecture.floors[index]
		selected = pick()
		ghost = drag = null
		pathStart = markedZone = null
		renderInspector()
		fit()
		board.focus()
	}
	if (architecture) {
		board.classList.add('je-tower')
		find('.je-floors select').onchange = (e) => changeFloor(e.target.selectedIndex)
	}
	function fit() {
		if (architecture) {
			slice = floorPlan(architecture, floor)
			find('.je-stone').innerHTML = slice.ink
			find('.je-floors select').value = floor
			find('[data-act=down]').disabled = floor === architecture.floors[0]
			find('[data-act=up]').disabled = floor === architecture.floors.at(-1)
		} else if (island) slice = { cx: 0, cz: 0, x: bounds.halfX + 2, z: bounds.halfZ + 2 }
		else if (level) slice = planBounds(pieces(draft).map(footprint))
		cx = slice?.cx ?? -6
		cz = slice?.cz ?? 0
		zoom = 1
		viewport()
	}
	function viewport() {
		const w = board.clientWidth,
			h = board.clientHeight
		if (!w || !h) return
		let x = slice?.x ?? 12,
			z = slice?.z ?? 12.5
		if (!slice)
			for (const p of pieces(draft).map(footprint)) {
				x = Math.max(x, Math.abs(p.x + 6) + (p.r ?? p.halfX) + 1)
				z = Math.max(z, Math.abs(p.z) + (p.r ?? p.halfZ) + 1)
			}
		unit = Math.min(w / (2 * x), h / (2 * z)) * zoom
		find('.je-scale').style.setProperty('--meter', `${unit}px`)
		board.setAttribute(
			'viewBox',
			`${cx - w / (2 * unit)} ${cz - h / (2 * unit)} ${w / unit} ${h / unit}`,
		)
		draw()
	}
	function magnify(factor, point = { x: cx, z: cz }) {
		const next = clamp(zoom * factor, 0.6, 8)
		cx += (point.x - cx) * (1 - zoom / next)
		cz += (point.z - cz) * (1 - zoom / next)
		zoom = next
		viewport()
	}

	// The slider is in seconds: the sim adds exact hit and arrival frames between regular samples.
	function jump(t) {
		clock.value = t
		draw()
	}
	function markZone(zone) {
		markedZone = zone
		marks = []
		const end = frames.at(-1).t
		const tick = (t, kind) =>
			t > end || !end ? '' : `<i class="${kind}" style="left:${(100 * t) / end}%"></i>`
		const ticks = find('.je-track div')
		ticks.innerHTML =
			draft.jars
				.filter((p) => visible(p) && !waitsTurn(p, draft))
				.map((p) => tick(p.fireAt, 'shot'))
				.join('') + (hit ? tick(hit.t, 'hit') : '')
		schedule.replaceChildren()
		if (!zone) return
		const actual = arrivals.get(draft.zones.indexOf(zone)) ?? []
		// Reserve a numbered button for every due time, even where ticks would overlap.
		const count = zone.waitForDefeat ? Math.max(1, actual.length) : zone.count
		for (let i = 0; i < count; i++) {
			const due = zone.waitForDefeat && i ? actual[i] : zone.firstAt + zone.interval * i
			const n = i + 1
			const beyond = due > end + 1e-8
			const button = document.createElement('button')
			button.textContent = n
			button.disabled = beyond
			button.dataset.due = due
			const label = beyond ? `#${n} beyond ${seconds(end)}` : `#${n} due ${seconds(due)}`
			const status = beyond
				? label
				: `${label} · ${actual[i] === undefined ? 'not spawned in preview' : 'spawned ' + seconds(actual[i])}`
			button.title = status
			button.setAttribute('aria-label', status)
			marks.push({ button, due, status })
		}
		ticks.insertAdjacentHTML('beforeend', marks.map((m) => tick(m.due, 'due')).join(''))
		schedule.append('Spawns', ...marks.map((m) => m.button), document.createElement('output'))
	}
	function updateSchedule(t) {
		const zones = draft.zones?.filter(visible)
		const zone = isSpawnZone(selected) ? selected : zones?.length === 1 ? zones[0] : undefined
		if (zone !== markedZone) markZone(zone)
		if (!zone) return
		const active = marks.findLast((m) => m.due <= t + 1e-8)
		for (const m of marks) m.button.setAttribute('aria-pressed', m === active)
		const status = (active ?? marks[0]).status
		const note =
			zone.waitForDefeat && zone.count > marks.length
				? ' · Next after defeat'
				: marks.at(-1).button.disabled && active
					? ` · Preview ends at ${seconds(frames.at(-1).t)}`
					: ''
		schedule.lastChild.textContent = status + note
	}
	function rehearse(next) {
		frames = preview(next)
		const t = clock.valueAsNumber
		const last = frames.at(-1)
		clock.max = last.t
		clock.value = Math.min(t, last.t)
		hit = frames.find((f) => f.hit)
		find('[data-act=hit]').textContent = hit
			? `First hit ${seconds(hit.t)}`
			: `Clear to ${seconds(last.t)}`
		arrivals = new Map()
		for (const frame of frames) {
			for (const { zoneIndex } of frame.arrivals) {
				if (!arrivals.has(zoneIndex)) arrivals.set(zoneIndex, [])
				arrivals.get(zoneIndex).push(frame.t)
			}
		}
		markedZone = null
		pathStart = null
	}
	// Keep the plan readable on long schedules: only ink nearby flight paths.
	function paths(t) {
		const start = frames.at(-1).t <= 6 ? 0 : Math.max(0, Math.floor(t) - 1)
		if (start === pathStart) return
		pathStart = start
		const lines = new Map()
		const segments = []
		for (const frame of frames) {
			if (frame.t < start) continue
			if (frame.t > start + 6) break
			for (const ball of frame.balls) {
				const { id, x, z } = ball
				if (!onLevel(ball)) {
					lines.delete(id)
					continue
				}
				if (!lines.has(id)) {
					const line = []
					lines.set(id, line)
					segments.push(line)
				}
				lines.get(id).push(`${x},${z}`)
			}
		}
		find('.je-paths').innerHTML = segments
			.map((points) => `<polyline points="${points.join(' ')}"/>`)
			.join('')
	}

	function marker(p, index, at, active) {
		const kind = p.preset ?? 'spawn'
		const r = footprint(p).r
		const focus = active && !tool
		const handle = 6 / unit
		if (p.device === 'portal') {
			const half = footprint(p).halfX
			return `<g data-piece="${index}" transform="translate(${p.x} ${p.z}) rotate(${90 * p.turn})" stroke="currentColor" stroke-width="${2 / unit}">
			<rect x="${-half}" y="${-half}" width="${2 * half}" height="${2 * half}" fill="transparent" stroke-dasharray=".21 .1" opacity="${focus ? 1 : 0.3}"/>
			${stamp('portal')}</g>`
		}
		if (p.device === 'chair') {
			const size = Math.max(0.36, 11 / unit)
			const hide = p.hide
			const way = hide
				? `<line x1="0" y1="0" x2="${hide.x - p.x}" y2="${hide.z - p.z}" stroke="currentColor" stroke-width="${2 / unit}" stroke-dasharray="${5 / unit} ${3 / unit}" opacity="${focus ? 0.9 : 0.5}"/>
			<circle cx="${hide.x - p.x}" cy="${hide.z - p.z}" r="${focus ? 8 / unit : chairRoom}" fill="${focus ? 'var(--ui-cream)' : 'transparent'}" stroke="currentColor" stroke-width="${2 / unit}" stroke-dasharray="${focus ? 'none' : '.12 .08'}" style="cursor:move"><title>Where the chair hides</title></circle>`
				: ''
			return `<g data-piece="${index}" transform="translate(${p.x} ${p.z})">${way}
			<circle r="${size * 1.25}" fill="${focus ? 'var(--ui-cream)' : 'transparent'}" stroke="${focus ? 'currentColor' : 'none'}" stroke-width="${2 / unit}" stroke-dasharray=".21 .1"/>
			<g transform="scale(${size})" stroke="currentColor" stroke-width="${2 / unit / size}">${stamp('chair')}</g></g>`
		}
		if (triggers.includes(p.device)) {
			const size = p.device === 'plate' ? plateHalf : footprint(p).r
			return `<g data-piece="${index}" transform="translate(${p.x} ${p.z})">
			<circle r="${size * 1.45}" fill="${focus ? 'var(--ui-cream)' : 'transparent'}" stroke="${focus ? 'currentColor' : 'none'}" stroke-width="${2 / unit}" stroke-dasharray=".21 .1"/>
			<g transform="scale(${size})" stroke="currentColor" stroke-width="${2 / unit / size}">${stamp(p.device)}</g></g>`
		}
		if (p.piece) {
			const f = footprint(p)
			const outline = { x: f.x - p.x, z: f.z - p.z, halfX: f.halfX, halfZ: f.halfZ }
			const size = Math.max(0.6, 13 / unit)
			return `<g data-piece="${index}" transform="translate(${p.x} ${p.z})" opacity="${focus ? 1 : 0.78}">${block(outline, false, '#e8c3a3')}
			<g transform="scale(${size})" stroke="currentColor" stroke-width=".095">${stamp(p.piece)}</g></g>`
		}
		if (isSpawnZone(p))
			return `<g data-piece="${index}" transform="translate(${p.x} ${p.z})">
			<circle r="${p.r}" fill="#67b6a4" fill-opacity="${focus ? 0.4 : 0.22}" stroke="currentColor" stroke-width="${(focus ? 3 : 2) / unit}" stroke-dasharray=".35 .18"/>
			<text text-anchor="middle" y="${-p.r - 7 / unit}" font-size="${clamp(unit * 0.6, 14, 20) / unit}">${kinds[p.preset].name} × ${p.count} · ${seconds(p.firstAt)}</text></g>`
		const wall = p.halfX !== undefined
		const edges =
			wall && focus
				? [
						[-1, 0],
						[1, 0],
						[0, -1],
						[0, 1],
					]
						.map(
							([x, z]) =>
								`<circle data-edge="${x},${z}" cx="${x * p.halfX}" cy="${z * p.halfZ}" r="${handle}" fill="var(--ui-cream)" stroke="currentColor" stroke-width="${2 / unit}" style="cursor:${x ? 'ew' : 'ns'}-resize"/>`,
						)
						.join('')
				: ''
		const size = p.preset ? r : Math.max(0.83, 13 / unit)
		const mark = wall
			? block(
					{ ...p, x: 0, z: 0 },
					false,
					p.device === 'door'
						? '#7fb5b0'
						: courtyard
							? clayColors[wallFinish(level, p)]
							: undefined,
				) + edges
			: `
			<circle r="${size + 0.1}" fill="${focus ? 'var(--ui-cream)' : 'transparent'}" stroke="${focus ? 'currentColor' : 'none'}" stroke-width="${2 / unit}" stroke-dasharray=".21 .1"/>
			<g transform="scale(${size})" stroke="currentColor" stroke-width=".095" fill="currentColor">${stamp(kind)}</g>
			${p.fireAt !== undefined ? `<text y="${-size - 6 / unit}" text-anchor="middle" font-size="${clamp(unit * 0.6, 14, 20) / unit}">${waitsTurn(p, draft) ? '+' : ''}${seconds(p.fireAt)}</text>` : ''}`
		return `<g data-piece="${index}" transform="translate(${at.x} ${at.z})">${mark}</g>`
	}
	function draw() {
		if (!unit) return
		const t = clock.valueAsNumber
		const frame = frames.find((f) => f.t + 1e-8 >= t) ?? frames.at(-1)
		updateSchedule(t)
		paths(t)
		const moving = ghost || tool
		const list = pieces(draft)
		const part = (p, i) => {
			if (!visible(p) || (ghost && !tool && p === selected)) return ''
			let at = p
			if (!moving && p.fireAt !== undefined) at = frame.jars[i - 1]
			if (!moving && !isSpawnZone(p) && walkers[p.preset]) {
				const { list } = walkers[p.preset]
				at = frame[list][draft[list].indexOf(p)]
			}
			if (at.alive === false) return ''
			return marker(p, i, at, p === selected)
		}
		const birds = (moving ? frames[0] : frame).herons
		const spawned = frame.jars.slice(draft.jars.length)
		for (const [preset, { list }] of Object.entries(walkers)) {
			if (preset === 'heron' || !frame[list]) continue // The patrol shows the birds' bearing.
			for (const actor of frame[list].slice(draft[list]?.length ?? 0))
				spawned.push({ ...actor, preset })
		}
		const patrol =
			birds && floor === 0
				? `<g pointer-events="none" stroke="currentColor" stroke-width=".07">
			${architecture?.herons ? `<ellipse cx="${rift.x}" cy="${rift.z}" rx=".86" ry=".22" fill="#f0ab38"><title>Heron rift</title></ellipse>` : ''}
			${birds
				.map(
					(
						b,
					) => `<g transform="translate(${b.x} ${b.z}) rotate(${(-b.yaw * 180) / Math.PI})"><title>Heron</title>
			<ellipse rx=".5" ry=".68" fill="#fff4d8"/><path d="M-.14.5L0 1.6.14.5Z" fill="#ed923f"/></g>`,
				)
				.join('')}</g>`
				: ''
		// Paint rings underneath the pieces they surround, widest first. Keep
		// the draft indices for picking and for the preview's moving jars.
		const radius = (i) => (isSpawnZone(list[i]) ? list[i].r : 0)
		const order = [...list.keys()].sort((a, b) => radius(b) - radius(a))
		const ring = !tool && isSpawnZone(selected) && visible(selected) && (ghost || selected)
		// The hiding ring's handle sits above every piece, so a plate on the spot can't bury it.
		const lair = !tool && selected?.hide && visible(selected) && (ghost ?? selected).hide
		// The switch drives both mouths, whichever one caught the wire.
		const ends = outlets(draft)
		const wires = (draft.devices ?? [])
			.flatMap((t) =>
				ends
					.filter((d) => t.to?.includes(d.id))
					.map((d) => {
						const lit = t === selected || d === selected
						return `<line x1="${t.x}" y1="${t.z}" x2="${d.x}" y2="${d.z}" stroke="currentColor" stroke-width="${(lit ? 3 : 1.5) / unit}" stroke-dasharray="${6 / unit} ${4 / unit}" opacity="${lit ? 0.9 : 0.45}"/>`
					}),
			)
			.join('')
		find('.je-pieces').innerHTML =
			`<g pointer-events="none">${wires}${tool?.first && tool.kind === 'portal' ? marker(tool.first, -1, tool.first, false) : ''}</g>` +
			patrol +
			order.map((i) => part(list[i], i)).join('') +
			(moving
				? ''
				: spawned
						.filter((j) => j.alive && visible(j))
						.map(
							(j) =>
								`<g pointer-events="none" transform="translate(${j.x} ${j.z}) scale(${footprint({ preset: j.preset }).r})" stroke="currentColor" stroke-width=".095" fill="currentColor">${stamp(j.preset)}</g>`,
						)
						.join('')) +
			(ghost
				? `<g class="je-ghost" opacity=".82" color="${blocked(ghost) ? '#b43639' : 'currentColor'}">${marker(ghost, -1, ghost, true)}</g>`
				: '') +
			(ring
				? `<circle data-piece="${list.indexOf(selected)}" data-edge="radius" cx="${ring.x + ring.r}" cy="${ring.z}" r="${6 / unit}" fill="var(--ui-cream)" stroke="currentColor" stroke-width="${2 / unit}" style="cursor:ew-resize"/>`
				: '') +
			(lair
				? `<circle data-piece="${list.indexOf(selected)}" data-edge="hide" cx="${lair.x}" cy="${lair.z}" r="${7 / unit}" fill="var(--ui-cream)" stroke="currentColor" stroke-width="${2 / unit}" style="cursor:move"><title>Where the chair hides</title></circle>`
				: '')
		find('.je-paths').style.visibility = moving ? 'hidden' : 'visible'
		find('.je-balls').innerHTML = moving
			? ''
			: frame.balls
					.filter(onLevel)
					.map(
						({ x, z, y }) =>
							`<g transform="translate(${x} ${z})"><circle r=".28" fill="currentColor" opacity=".2"/><circle r="${Math.max(0.24, 6 / unit)}" fill="#ffd35d" stroke="currentColor" stroke-width="${2 / unit}"><title>${y.toFixed(2)} m high</title></circle></g>`,
					)
					.join('')
		find('.je-time').textContent = seconds(frame.t)
		board.classList.toggle('placing', !!tool)
		board.classList.toggle('wiring', !!wiring)
	}

	function renderInspector() {
		const p = selected
		const wall = p?.halfX !== undefined
		const field = (label, key, min, step, suffix) =>
			`<label>${label}<input type="number" data-field="${key}" min="${min}" step="${step}" value="${p[key] * (key.startsWith('half') ? 2 : 1)}"> ${suffix}</label>`
		for (const b of root.querySelectorAll('[data-tool]'))
			b.setAttribute('aria-pressed', b.dataset.tool === tool?.kind)
		const panel = find('.je-selection')
		if (tool) {
			const what = !tool.first
				? placementName(tool.kind)
				: tool.kind === 'chair'
					? 'where the chair hides'
					: 'the other portal'
			panel.innerHTML = `<h2>Place ${what}</h2><button data-act="cancel">Cancel</button>`
			return
		}
		if (!p) {
			panel.replaceChildren()
			return
		}
		if (p === draft.spawn) {
			panel.innerHTML = `<h2>${kinds.spawn.name}</h2>`
			return
		}
		const zone = isSpawnZone(p)
		const building = !!p.piece
		const portal = p.device === 'portal'
		const devices = draft.devices?.length ?? 0
		const counted = enemies(draft).includes(p) || !!p.device
		const last = !island && counted && enemies(draft).length + devices === 1
		const opens = triggers.includes(p.device)
		const names = (q) =>
			`${kinds[q.device].name} ${draft.devices.filter((d) => d.device === q.device).indexOf(q) + 1}`
		const wires = opens
			? `<div class="je-wires">${
					p.to.length
						? p.to
								.map(escapeHtml)
								.map((id) => `<button data-door="${id}" title="Unwire ${id}">${id} ×</button>`)
								.join('')
						: '<span>Opens nothing yet</span>'
				}</div><button data-act="wire" aria-pressed="${!!wiring}">${wiring ? 'Choose' : 'Wire to'} ${destination}</button>`
			: outlet(p)
				? `<p class="je-wires">${escapeHtml(p.id)} · ${
						draft.devices
							.filter((d) => d.to?.includes(p.id))
							.map(names)
							.join(', ') || (p.device === 'portal' ? 'Always open' : 'Nothing opens it yet')
					}</p>`
				: ''
		const finish =
			wall && courtyard
				? `<label>Finish<select data-field="finish"><option value="">Auto</option>${finishes.map((key) => `<option value="${key}" ${key === p.finish ? 'selected' : ''}>${key[0].toUpperCase() + key.slice(1)}</option>`).join('')}</select></label>`
				: ''
		const settings =
			opens || portal
				? wires
				: p.device === 'chair'
					? ''
					: zone
						? `
			<label>Enemy<select data-field="preset">${zonePresets.map((k) => `<option value="${k}" ${p.preset === k ? 'selected' : ''}>${kinds[k].name}</option>`).join('')}</select></label>
			${field('Radius', 'r', zoneMin.r, 0.25, 'm')}
			${field('Count', 'count', zoneMin.count, 1, '')}
			${field('First spawn', 'firstAt', zoneMin.firstAt, 0.1, 's')}
			${field(walkers[p.preset] ? 'May attack' : 'First shot', 'shotDelay', zoneMin.shotDelay, 0.01, 's')}
			${field('Interval', 'interval', zoneMin.interval, 0.1, 's')}
			<label class="je-wait" title="Start the interval when the previous enemy from this zone falls."><input type="checkbox" data-field="waitForDefeat" ${p.waitForDefeat ? 'checked' : ''}>Wait for defeat</label>`
						: building
							? ''
							: wall
								? field('Width', 'halfX', 0.25, 0.25, 'm') +
									field('Depth', 'halfZ', 0.25, 0.25, 'm') +
									field('Height', 'height', 0.1, 0.1, 'm') +
									finish
								: p.preset === 'snapper'
									? ''
									: field(
											waitsTurn(p, draft) ? 'First shot, on his turn' : 'First shot',
											'fireAt',
											0,
											0.01,
											's',
										)
		const doorNote =
			p.device === 'door'
				? wires
				: p.device === 'chair'
					? '<p class="je-wires">Throw a ball past it and it bolts to the ring. Drag the ring to choose where it hides; put a plate there and it presses it.</p>'
					: ''
		panel.innerHTML = `<h2>${zone ? 'Spawn zone' : kinds[kindOf(p)].name}</h2>${settings}${doorNote}
			<div class="je-actions">${wall || building || portal ? '<button data-act="turn">Rotate</button>' : ''}
				${
					portal
						? ''
						: `<button data-act="duplicate" aria-label="Duplicate" title="Duplicate (Ctrl/⌘ D)" aria-keyshortcuts="Control+D Meta+D">
					<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 16H3L3.4 3 16 2.7V6"/><path d="M8 8.5 21 8 20.7 21 8 21.3Z"/></svg>
				</button>`
				}
				<button data-act="delete" aria-label="${portal ? 'Delete pair' : 'Delete'}" title="${last ? `Keep at least one enemy${devices ? ', zone or device' : ' or zone'}.` : portal ? 'Delete pair' : 'Delete (Del or Backspace)'}" aria-keyshortcuts="Delete Backspace" ${last ? 'disabled' : ''}>
					<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6.4 21 6M9 6V3h6v3M5.5 6.4 7 21l10-.2 1.5-14.7M10 10l.4 7M14 10l-.4 7"/></svg>
				</button>
			</div>`
		if (zone) {
			panel.querySelector('[data-field=count]').max = zoneMaxCount
			panel.querySelector('[data-field=shotDelay]').title = walkers[p.preset]
				? 'Seconds before the first attack. The chase begins at once.'
				: 'Seconds after each enemy appears.'
		}
	}
	// Switching levels stays in this document. The other Studio pages and reloads
	// leave it, so also keep the last committed version for the life of this tab.
	function saveDraft() {
		if (draftSlot === null || (!mountNav && level)) return
		try {
			sessionStorage.setItem(storageKey, json(draft))
		} catch {
			window.addEventListener('beforeunload', warnOnExit)
		}
	}
	function refresh(keepFields = false) {
		tool = drag = ghost = wiring = null
		const recut = cut(draft)
		if (recut !== architecture) {
			architecture = recut
			slice = floorPlan(architecture, floor)
			find('.je-stone').innerHTML = slice.ink
		}
		title.value = draft.title
		find('[data-act=undo]').disabled = !history.length
		find('[data-act=redo]').disabled = !future.length
		if (!keepFields) renderInspector()
		draw()
	}
	function commit(next, focus, keepFields) {
		rehearse(next)
		future.length = 0
		history.push({ draft, floor, selected })
		draft = next
		selected = focus
		refresh(keepFields)
		saveDraft()
	}
	function stepHistory(from, to) {
		if (!from.length) return
		rehearse(from.at(-1).draft)
		to.push({ draft, floor, selected })
		const previous = from.pop()
		const changed = previous.floor !== floor
		draft = previous.draft
		floor = previous.floor
		selected = previous.selected
		refresh()
		saveDraft()
		if (changed) fit()
		board.focus()
	}
	// Validate the resulting layout, not just the piece under the cursor. Moving
	// a wall or a starting piece can take away the last clear spot in a ring.
	function zoneError(next) {
		if (castError(next)) return castError(next)
		if (!next.zones?.length) return ''
		const { architecture, obstacles: stonework, onFloor } = worldFor(next)
		const { obstacles, devices, wheel } = encounterSolids(next, stonework)
		// An arrival can wait for a door to sink or for the wheel to turn.
		devices.openWiredDoors()
		const ground = { architecture, obstacles, bounds, onFloor }
		if (next.wheel?.rate) {
			const rim = new Set(wheel.solids)
			ground.turningWheel = wheel
			ground.obstacles = obstacles.filter((o) => !rim.has(o))
		}
		const cast = {
			player: next.spawn,
			jars: next.jars,
			snappers: next.snappers,
			herons: architecture?.herons ? createHerons() : [],
		}
		for (const zone of next.zones) {
			if (zone.afterJars && !next.jars.length)
				return 'Leave a jar on the paving. This ring waits for the last one to break.'
			if (walkers[zone.preset] && (zone.y ?? 0) !== 0)
				return 'Snappers and herons need level ground on the lowest floor.'
			if (architecture && !architecture.floors.some((y) => atHeight(zone, y)))
				return 'Find clear, level stone on this floor.'
			if (!findArrival(zone, ground, zone.afterJars ? { ...cast, jars: [] } : cast))
				return `Leave room for ${kinds[zone.preset].name} to stand inside the ring.`
		}
		return ''
	}
	function draftWith(p) {
		const next = { ...draft }
		if (tool?.kind === 'spawn' || (selected === draft.spawn && !tool)) next.spawn = p
		else {
			const key = kinds[kindOf(tool?.piece ?? selected)].list
			next[key] = draft[key]?.slice() ?? []
			if (tool?.first && tool.kind === 'portal') next[key].push(tool.first, p)
			else if (tool) next[key].push(p)
			else next[key].splice(next[key].indexOf(selected), 1, ...(p ? [p] : []))
			if (!p && key === 'zones') {
				const removed = draft.zones.indexOf(selected)
				next.zones = next.zones.map((zone) => {
					const { after, ...rest } = zone
					if (after === undefined || after < removed) return zone
					return after === removed ? rest : { ...rest, after: after - 1 }
				})
			}
			// A pair is placed or removed in one edit, along with its wires.
			if (!p && outlet(selected))
				next.devices = next.devices
					.filter((d) => d.id !== selected.id)
					.map((d) =>
						d.to?.includes(selected.id) ? { ...d, to: d.to.filter((id) => id !== selected.id) } : d,
					)
		}
		return next
	}
	function blocked(p, next = draftWith(p)) {
		const replaced = tool?.kind === 'spawn' ? draft.spawn : tool ? null : selected
		if (replaced?.piece && bears(replaced)) return carrying
		if (total(pieces(next)) > 40) return limit
		const others = pieces(draft).filter(
			(other) => other !== replaced && !isSpawnZone(other) && !(island && other === draft.spawn),
		)
		if (tool?.first && tool.kind === 'portal') others.push(tool.first)
		if (p && !isSpawnZone(p)) {
			const error = placement(
				p,
				architecture ? others : [...obstacles, ...others],
				architecture,
				bounds,
			)
			if (error) return error
		}
		if (p?.piece || replaced?.piece) {
			const recut = cut(next)
			if (others.some((q) => !q.piece && !fitsArchitecture(recut, q)))
				return 'Leave the pieces here their footing.'
		}
		return zoneError(next)
	}
	function editPiece(p, keepFields) {
		if (tool && outlet(p)) p = { ...p, id: tool.first?.id ?? freshId(draft, p.device) }
		// The chair's second click is its hiding place, measured against the chair just put down.
		if (tool?.kind === 'chair' && tool.first) p = { ...tool.first, hide: { x: p.x, z: p.z } }
		const next = draftWith(p)
		const error = blocked(p, next)
		if (error) {
			say(error)
			renderInspector()
			draw()
			return
		}
		if (tool?.kind === 'portal' && !tool.first) {
			tool.first = p
			tool.piece = { ...p, turn: 2 }
			ghost = null
			renderInspector()
			return draw()
		}
		if (tool?.kind === 'chair' && !p.hide) {
			tool.first = p
			ghost = null
			renderInspector()
			return draw()
		}
		commit(next, p, keepFields)
	}
	function armPlacement(kind, piece) {
		if (kind === 'portal' && draft.devices?.some((d) => d.device === 'portal'))
			return say('One pair per island. Move a portal or delete the pair.')
		wiring = null
		tool = kind ? { kind, piece } : null
		ghost = null
		renderInspector()
		draw()
		board.focus()
	}
	function world(e) {
		const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(
			board.getScreenCTM().inverse(),
		)
		return { x, z: y }
	}
	function move(p, x, z) {
		const dx = p.halfX ?? 0,
			dz = p.halfZ ?? 0
		const to = { x: snap(x - dx) + dx, z: snap(z - dz) + dz }
		return {
			...p,
			...(architecture ? { y: floor } : {}),
			...to,
			// A duplicated chair keeps its way to cover; dragging one moves only its home.
			...(p.hide && { hide: { x: p.hide.x + to.x - p.x, z: p.hide.z + to.z - p.z } }),
		}
	}
	// A second click on either mouth removes the wire from the pair.
	function wireSwitch(end) {
		const trigger = wiring
		wiring = null
		if (!outlet(end)) {
			say(`Wire to ${destination}.`)
			renderInspector()
			return draw()
		}
		const to = trigger.to.includes(end.id)
			? trigger.to.filter((id) => id !== end.id)
			: [...trigger.to, end.id]
		selected = trigger
		editPiece({ ...trigger, to }, false)
	}
	board.onwheel = (e) => {
		e.preventDefault()
		if (!drag) magnify(Math.exp(-e.deltaY * 0.0015), world(e))
	}
	// With left held, the secondary press fires mousedown but no new pointerdown.
	// The draft still holds the original piece. Discard its ghost before releasing capture.
	function cancelPlacement() {
		const held = drag
		drag = null
		if (held && board.hasPointerCapture(held.id)) board.releasePointerCapture(held.id)
		if (held && !selected) {
			cx = held.cx
			cz = held.cz
			viewport()
		}
		armPlacement(null)
	}
	function cancelOnRightClick(e) {
		if (panel.open || e.button !== 2 || (!tool && !drag)) return
		e.preventDefault()
		cancelPlacement()
	}
	root.onmousedown = cancelOnRightClick
	root.oncontextmenu = (e) => {
		if (panel.open || e.target.closest('input, textarea, select')) return
		e.preventDefault()
		if (tool || drag) cancelPlacement()
	}
	board.onpointerdown = (e) => {
		if (e.button === 2) return cancelOnRightClick(e)
		if (e.button || drag) return
		board.focus()
		const point = world(e)
		if (tool) return editPiece(move(tool.piece, point.x, point.z))
		if (wiring) return wireSwitch(pieces(draft)[e.target.closest('[data-piece]')?.dataset.piece])
		selected = pieces(draft)[e.target.closest('[data-piece]')?.dataset.piece]
		drag = {
			id: e.pointerId,
			point,
			edge: e.target.dataset.edge,
			x: e.clientX,
			y: e.clientY,
			cx,
			cz,
		}
		board.setPointerCapture(e.pointerId)
		renderInspector()
		draw()
	}
	board.onpointermove = (e) => {
		if (e.buttons & 2 && (drag || tool)) return cancelPlacement()
		const at = world(e)
		if (tool?.kind === 'chair' && tool.first)
			ghost = { ...tool.first, hide: { x: snap(at.x), z: snap(at.z) } }
		else if (tool) ghost = move(tool.piece, at.x, at.z)
		else if (drag?.id !== e.pointerId) return
		else if (!ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return
		else if (!selected) {
			cx = drag.cx - (e.clientX - drag.x) / unit
			cz = drag.cz - (e.clientY - drag.y) / unit
			return viewport()
		} else if (drag.edge === 'hide') {
			ghost = { ...selected, hide: { x: snap(at.x), z: snap(at.z) } }
		} else if (selected.device === 'chair') {
			ghost = {
				...move(selected, selected.x + at.x - drag.point.x, selected.z + at.z - drag.point.z),
				hide: selected.hide,
			}
		} else if (drag.edge === 'radius') {
			ghost = {
				...selected,
				r: Math.max(zoneMin.r, snap(Math.hypot(at.x - selected.x, at.z - selected.z))),
			}
		} else if (drag.edge) {
			const [x, z] = drag.edge.split(',').map(Number)
			const axis = x ? 'x' : 'z',
				half = x ? 'halfX' : 'halfZ',
				sign = x || z
			const anchor = selected[axis] - sign * selected[half]
			const size = Math.max(0.25, (snap(at[axis]) - anchor) * sign) / 2
			ghost = { ...selected, [half]: size, [axis]: anchor + sign * size }
		} else
			ghost = move(selected, selected.x + at.x - drag.point.x, selected.z + at.z - drag.point.z)
		draw()
	}
	board.onpointerup = (e) => {
		if (drag?.id !== e.pointerId) return
		const p = ghost
		ghost = drag = null
		if (
			p &&
			(p.r !== selected.r ||
				p.x !== selected.x ||
				p.z !== selected.z ||
				p.halfX !== selected.halfX ||
				p.halfZ !== selected.halfZ ||
				p.hide?.x !== selected.hide?.x ||
				p.hide?.z !== selected.hide?.z)
		)
			editPiece(p)
		else draw()
	}
	board.onlostpointercapture = board.onpointerleave = () => {
		if (drag && board.hasPointerCapture(drag.id)) return
		ghost = drag = null
		draw()
	}
	clock.oninput = draw
	title.onchange = () =>
		commit({ ...draft, title: title.value.trim() || draft.title }, selected, true)
	find('.je-selection').onchange = (e) => {
		const key = e.target.dataset.field
		if (key === 'finish') {
			const wall = { ...selected }
			if (e.target.value) wall.finish = e.target.value
			else delete wall.finish
			return editPiece(wall, true)
		}
		if (key === 'preset') {
			editPiece({ ...selected, preset: e.target.value })
			return board.focus()
		}
		if (key === 'waitForDefeat')
			return editPiece({ ...selected, waitForDefeat: e.target.checked }, true)
		const value = e.target.valueAsNumber
		if (
			key === 'count' &&
			(!Number.isInteger(value) || value < zoneMin.count || value > zoneMaxCount)
		) {
			say(`Use ${zoneMin.count} to ${zoneMaxCount} enemies.`)
			return renderInspector()
		}
		if (!Number.isFinite(value) || value < Number(e.target.min)) {
			say(`Minimum: ${e.target.min}`)
			return renderInspector()
		}
		editPiece({ ...selected, [key]: value / (key.startsWith('half') ? 2 : 1) }, true)
	}

	function openJsonPanel(copy) {
		find('.je-json p').textContent = ''
		find('[data-act=import]').hidden = copy
		find('[data-act=close]').textContent = copy ? 'Done' : 'Cancel'
		text.value = copy ? json(draft) : ''
		text.readOnly = copy
		panel.showModal()
		text.focus()
		text.select()
		if (copy && document.execCommand('copy')) {
			panel.close()
			say('Copied JSON')
		}
	}
	function importJson() {
		try {
			const next = readDraft(text.value, obstacles, architecture, bounds, cut, island, written)
			if (island) {
				next.spawn = draft.spawn
				next.title = draft.title
			}
			// Pasted without buildings: it stands among the court's own.
			if (architecture && !next.buildings) next.buildings = cut(next).buildings
			const error = zoneError(next)
			if (error) throw Error(error)
			commit(next, architecture ? next.spawn : firstPiece(next))
			if (architecture) changeFloor(architecture.floors.findIndex((y) => atHeight(next.spawn, y)))
			else fit()
			panel.close()
		} catch (error) {
			find('.je-json p').textContent =
				error instanceof SyntaxError || error instanceof TypeError
					? 'Paste a complete map.'
					: error.message
		}
	}
	// Filling in the default shot delay isn't an edit.
	const play = (paused = false) => onPlay(history.length ? draft : encounter, paused)
	const actions = {
		back() {
			board.focus() // Commit a title or number still being typed.
			if (onBack) return onBack()
			play(true)
		},
		up: () => changeFloor(architecture.floors.indexOf(floor) + 1),
		down: () => changeFloor(architecture.floors.indexOf(floor) - 1),
		play,
		undo: () => stepHistory(history, future),
		redo: () => stepHistory(future, history),
		fit,
		in: () => magnify(1.35),
		out: () => magnify(1 / 1.35),
		hit: () => jump(hit?.t ?? clock.max),
		cancel: cancelPlacement,
		wire() {
			wiring = wiring ? null : selected
			renderInspector()
			draw()
			board.focus()
		},
		turn: () =>
			editPiece(
				selected.piece || selected.device === 'portal'
					? { ...selected, turn: ((selected.turn ?? 0) + 1) % 4 }
					: { ...selected, halfX: selected.halfZ, halfZ: selected.halfX },
			),
		// A copy is a new wall; the original keeps its name and its finish.
		duplicate: () => {
			const copy = { ...selected }
			delete copy.id
			armPlacement(kindOf(selected), copy)
		},
		delete: () => editPiece(null),
		async copy() {
			try {
				await navigator.clipboard.writeText(json(draft))
				say('Copied JSON')
			} catch {
				if (root.open) openJsonPanel(true)
			}
		},
		paste: () => openJsonPanel(false),
		import: importJson,
		close: () => panel.close(),
	}
	root.onclick = (e) => {
		const b = e.target.closest('button')
		if (!b || drag) return
		if (b.dataset.due !== undefined) return jump(Number(b.dataset.due))
		if (b.dataset.door !== undefined)
			return editPiece({ ...selected, to: selected.to.filter((id) => id !== b.dataset.door) })
		const { act, tool: kind } = b.dataset
		if (act) return actions[act]()
		if (kind === 'spawn') return armPlacement(tool?.kind === kind ? null : kind, draft.spawn)
		armPlacement(tool?.kind === kind ? null : kind, kinds[kind].fresh(architecture))
	}
	root.oncancel = (e) => {
		if (e.target !== root) return
		e.preventDefault()
		if (panel.open) return panel.close()
		if (wiring) return actions.wire()
		if (tool || drag) return cancelPlacement()
		actions.back()
	}
	function onKey(e) {
		if (e.key === 'Escape' && find('.je-navigation details[open]')) {
			e.preventDefault() // Let the menu close without also cancelling the editor dialog.
			return
		}
		e.stopPropagation()
		if (e.key === 'Escape' && e.repeat) return e.preventDefault()
		if (panel.open || e.isComposing || drag) return
		if (
			e.target.closest?.(
				'input:not([type=range], [type=checkbox]), textarea, select, [contenteditable]',
			)
		) {
			if (e.key === 'Enter') {
				e.preventDefault()
				board.focus()
			}
			return
		}
		if (e.altKey) return
		let action
		const pressed = e.key?.toLowerCase() || e.code.replace(/^Key/, '').toLowerCase()
		if (e.ctrlKey || e.metaKey) {
			if (pressed === 'z') action = e.shiftKey ? 'redo' : 'undo'
			else if (e.ctrlKey && pressed === 'y') action = 'redo'
			else if (!e.shiftKey && pressed === 'd') action = 'duplicate'
		} else if (e.code === 'KeyE') action = 'play'
		else if (
			['del', 'delete', 'backspace'].includes(pressed) ||
			e.code === 'Delete' ||
			e.code === 'Backspace'
		)
			action = 'delete'
		if (!action) return
		e.preventDefault()
		if (e.repeat) return
		// Use the very same guards as the buttons, including Start and the last enemy.
		const button = find(`[data-act="${action}"]`)
		if (button?.disabled && action === 'delete') say(button.title)
		else button?.click()
	}
	// Reload needn't blur the active field. Finish the edit before the tab leaves.
	const finishField = () => board.focus()
	if (mountNav || !level) window.addEventListener('pagehide', finishField)
	document.body.append(root)
	root.showModal()
	board.focus()
	window.addEventListener('keydown', onKey, true)
	rehearse(draft)
	refresh()
	fit()
	const observer = new ResizeObserver(viewport)
	observer.observe(board)
	return () => {
		if (draftSlot !== null && history.length) drafts.set(draftSlot, draft)
		removeNav?.()
		window.removeEventListener('pagehide', finishField)
		window.removeEventListener('keydown', onKey, true)
		observer.disconnect()
		clearTimeout(timer)
		root.remove()
	}
}
