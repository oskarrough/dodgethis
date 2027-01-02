import { rim } from '../../core/creatures/measures.js'
import { easeOver } from '../../core/creatures/motion.js'
import T from './tune.js'
import { blockedArrival, supported, zoneSpot } from './zone.js'
import { ALFIL, alfilHit, createAlfils, stepAlfils } from './creatures/alfil.js'
import { braved, createHeron, createHerons, heronHit, rift, stepHerons } from './creatures/heron.js'
import { SULK } from './creatures/heron-sulk.js'
import {
	createSnappers,
	pursuit,
	snapperHeight,
	snapperPose,
	snapperRadius,
	snapperSize,
	teeth,
	toothRadius,
} from './creatures/snapper.js'
import {
	G as GABAN,
	arriving,
	createCoat,
	createGabanRules,
	createLesson,
	hurried,
	politely,
} from './creatures/gaban.js'
import { K, carried, createKing, createKingRules } from './creatures/king.js'
import { createKingHome } from './creatures/king-home.js'
import { H as HUG } from './creatures/gaban-hug.js'
import { createKeepaway } from './keepaway.js'
import { createNido } from './nido.js'
import { createWheel } from './wheel.js'
import { createFloors } from './floors.js'
import { createHop } from './hop.js'
import { createDevices, lever, socket } from './devices.js'
import { createBorrowed, createBorrowedRules, step as borrowedStep } from './borrowed.js'

// Campaign rules, free of three and the DOM: the player, the jars and the balls between them.
// `step(dt, input)` runs `dt` seconds of world time; the mode decides how much time the frame earns.
// Facts (throw, catch, knock, shatter, …) are kept with their world time so a replay can retell them.

export const forwardOf = (yaw, pitch) => ({
	x: -Math.sin(yaw) * Math.cos(pitch),
	y: Math.sin(pitch),
	z: -Math.cos(yaw) * Math.cos(pitch),
})

// The lip moves with the windup. Drawing and contact use the same local transform.
// Botijo stays down until the ball has left him, and is up again UNCOIL seconds later (`windup` is
// negative by then). He may already be crouching to leap, and doesn't sink twice.
const UNCOIL = 0.12
export function jarPose(windup, crouch, id) {
	if (id === 'botijo') {
		const held =
			windup > 0
				? easeOver(T.windup - windup, 0, 0.3)
				: windup < 0
					? 1 - easeOver(-windup, 0, UNCOIL)
					: 0
		return {
			tilt: -0.36 * held,
			width: 1 + Math.max(0.12 * held, 0.09 * crouch),
			height: 1 - Math.max(0.24 * held, 0.13 * crouch),
		}
	}
	const k = windup > 0 ? 1 - windup / T.windup : 0
	const coil = Math.sin(Math.min(1, k) * Math.PI * 0.9)
	return {
		tilt: -coil * 0.24,
		width: 1 + coil * 0.08 + crouch * 0.09,
		height: 1 - coil * 0.16 - crouch * 0.13,
	}
}

// Shared by the contact tests and the practice overlays. Rim offsets are
// relative to the last point of each clay profile, before scaling.
export const precisionZones = { ...rim, lipRadius: 0.18, puff: 0.8 }

// World metres above the pad. Positive is time to spit, negative is time
// since release, zero is rest. A replay only needs the same windup channel.
const linger = 0.22,
	sink = 0.35
export function pufferPose(windup) {
	const k = windup > 0 ? 1 - windup / T.windup : windup < 0 ? 1 + (windup + linger) / sink : 0
	const t = Math.max(0, Math.min(1, k))
	const puff = t * t * (3 - 2 * t)
	const center = 0.72 + 1.18 * puff
	const radius = 0.55 + 0.39 * puff
	return { puff, center, radius, lipY: center + 0.12, lipZ: radius + 0.06 }
}

// Only these enemies need a continuous walk at ground level. Allow room for
// the highest point of a hop or a raised head, even under an arch.
// A Snapper's bump: how near sets it off, how far apart it puts you, how fast he hops back when you have no room
// (metres, m/s), how long your feet are not your own, and how long before he may bite again.
const BUMP = { reach: 1.55, far: 1.6, hop: 8, stun: 0.35, rest: 0.8 }

export const walkers = {
	snapper: { name: 'Snapper', list: 'snappers', r: snapperRadius, height: snapperHeight },
	heron: { name: 'Heron', list: 'herons', r: 0.69, height: 3.2 },
}

// Keep the named lists in frame order, independent of the editor palette.
const walkerTypes = Object.keys(walkers).sort()
export function walkerLists(read) {
	const lists = {}
	for (const preset of walkerTypes) {
		const { list } = walkers[preset]
		lists[list] = read(list, preset)
	}
	return lists
}

const full = pufferPose(-0.001)
const clearance = (spec) => (spec.id === 'puffer' ? full.center + full.radius : spec.mouth)
export const footprint = (spec) =>
	spec.id === 'puffer' ? full.radius : T.jarRadius * (spec.stance ?? spec.scale)
function pufferLip(jar, pose) {
	return {
		x: jar.x + Math.sin(jar.yaw) * pose.lipZ,
		y: jar.y + pose.lipY,
		z: jar.z + Math.cos(jar.yaw) * pose.lipZ,
	}
}

function rng(seed) {
	let a = seed >>> 0
	const next = () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
	next.state = () => a
	next.restore = (s) => {
		a = s >>> 0
	}
	return next
}

// A placed jar can stand on a narrower ledge than its belly.
export function fitsArchitecture(architecture, point) {
	const { x, y = 0, z, preset } = point
	const spec = T.shooters.find((j) => j.preset === preset)
	const raised = preset === 'snapper' && architecture.raisedSnappers
	if (walkers[preset] && y !== 0 && !raised) return false
	const radius = walkers[preset]?.r ?? (spec ? footprint(spec) : T.radius)
	const profile = spec && T.profiles[spec.id]
	const foot = profile ? profile[1][0] * spec.scale : radius
	const top = y + (spec ? clearance(spec) : (walkers[preset]?.height ?? T.height))
	for (const o of architecture.stonework) {
		if (o.height <= y + 1e-5 || o.bottom >= top - 1e-5) continue
		const dx = Math.max(0, Math.abs(x - o.x) - o.halfX)
		const dz = Math.max(0, Math.abs(z - o.z) - o.halfZ)
		if (dx * dx + dz * dz < (radius - 1e-5) ** 2) return false
	}
	return supported(architecture, x, y, z, foot)
}

// The editor supplies the opening cast; live waves use whoever is still standing.
// Other zones have no body. A blocked wave waits until the ground is free again.
export function findArrival(zone, world, cast, angle) {
	const { architecture, obstacles } = world
	const { player, jars, t = 0 } = cast
	const { preset, y = 0 } = zone
	const walker = walkers[preset]
	if (walker && y !== 0) {
		if (import.meta.env?.DEV) blockedArrival(zone, 'walkers require y = 0')
		return null
	}
	const spec = T.shooters.find((j) => j.preset === preset)
	const r = walker?.r ?? footprint(spec)
	const top = y + (walker?.height ?? clearance(spec))
	const walls = architecture
		? obstacles.filter((o) => o.height > y + 1e-5 && o.bottom < top - 1e-5)
		: obstacles.filter((o) => (o.height ?? Infinity) > 0)
	// Reserve the player's landing even at the crest of a jump over a small jar.
	const py = player.y ?? 0
	const ground = architecture?.floor(player.x, py + 1e-5, player.z) ?? 0
	if (py + T.height > y && ground < top)
		walls.push({ x: player.x, z: player.z, r: T.radius + 0.35 })
	for (const j of jars) {
		if (j.alive === false || (j.y ?? 0) >= top) continue
		const jar = T.shooters.find((s) => s.preset === j.preset)
		if ((j.y ?? 0) + clearance(jar) > y) walls.push({ x: j.x, z: j.z, r: footprint(jar) })
	}
	for (const { list, height, r } of Object.values(walkers)) {
		if (y >= height) continue
		for (const a of cast[list] ?? [])
			if (a.downAt == null && (a.enterAt ?? 0) <= t) walls.push({ x: a.x, z: a.z, r })
	}
	if (architecture?.herons && y < walkers.heron.height) walls.push({ ...rift, r: walkers.heron.r })
	return zoneSpot(zone, r, angle, walls, world)
}

// A fresh court, no camera or effects. Include the exact hit even between samples.
export function previewEncounter(draft, obstacles, onFloor, navigation) {
	const previewWaves = !!draft.zones?.length
	const sim = createSimulation(draft, obstacles, onFloor, navigation, { previewWaves })
	const idle = { move: { x: 0, z: 0 }, yaw: sim.player.yaw, pitch: sim.player.pitch }
	const frames = []
	let horizon = 6
	for (const jar of draft.jars) horizon = Math.max(horizon, jar.fireAt + 3)
	for (const zone of draft.zones ?? []) {
		const last = zone.firstAt + (zone.waitForDefeat ? 0 : (zone.count - 1) * zone.interval)
		horizon = Math.max(horizon, last + (zone.shotDelay ?? T.zoneShotDelay) + 3)
	}
	const ticks = Math.ceil(Math.min(90, horizon) * 30) * 4
	for (let tick = 0; tick <= ticks; tick++) {
		const start = tick ? sim.facts.length : 0
		if (tick) sim.step(1 / 120, idle)
		const arrivals =
			sim.facts.length > start ? sim.facts.slice(start).filter((f) => f.kind === 'arrive') : []
		const hit =
			sim.firstHit === sim.t || (sim.over === 'lost' && sim.facts.some((f) => f.kind === 'knock'))
		if (tick % 4 === 0 || sim.over || hit || arrivals.length)
			frames.push({
				t: sim.t,
				arrivals,
				...walkerLists((list, preset) => {
					if (preset === 'heron')
						return sim[list]
							?.filter((b) => b.enterAt <= sim.t && b.downAt === null)
							.map(({ x, y, z, yaw }) => ({ x, y, z, yaw }))
					return sim[list]?.map(({ x, z, downAt }) => ({ x, z, alive: downAt === null }))
				}),
				jars: sim.jars.map(({ x, base, z, alive, preset, zoneIndex }) => ({
					x,
					y: base,
					z,
					alive,
					preset,
					zoneIndex,
				})),
				balls: sim.balls
					.filter((b) => b.owner !== 'held')
					.map(({ x, y, z, id }) => ({ x, y, z, id })),
				hit,
			})
		if (sim.over) break
	}
	return frames
}

// Someone with a creature more than 30 degrees off the crosshair is looking elsewhere.
// Then she leaps first, and that warning holds for `lasts` seconds.
const GAZE = Math.cos((30 * Math.PI) / 180)
// Kept waiting this long by someone whose hand never leaves the mouse, he hops round into view instead.
// Seconds, metres. `room` is his distance from you, `clear` from whoever waits his turn.
const ROUND = { after: 1, rest: 0.15, lift: 0.9, time: 0.6, room: [3.2, 4.2, 5.4], clear: 1.8 }
const BRUSH = 1 // radians a wall may turn a throw that only brushed it
// At the bells: seconds she waits for you to look, before she comes round or throws at a bell unseen, how
// high and long she hops, and how far off the crosshair you still see her.
const SEEK = { after: 2, bell: 1.2, lift: 1.1, time: 0.8, cone: Math.cos((38 * Math.PI) / 180) }
const CALLS = 3 // seconds between Gabán's calls to someone who has turned away
// Real seconds, metres over his feet, and how far off the crosshair the turn begins and ends.
const GLANCE = {
	after: 0.4,
	up: 1.9,
	off: Math.cos((16 * Math.PI) / 180),
	done: Math.cos((2 * Math.PI) / 180),
}
const WHEEL_CALL = { lift: 4.2, time: 0.9, lasts: 3 }

export function encounterSolids(encounter, stonework) {
	const devices = createDevices(encounter.devices)
	// Every retry begins at the last instant of the greeting, even mid-travel.
	if (encounter.openingDevices) devices.restore(encounter.openingDevices)
	const wheel = encounter.wheel ? createWheel(encounter.wheel) : null
	const obstacles = [...stonework, ...encounter.boxes, ...devices.solids, ...(wheel?.solids ?? [])]
	return { devices, wheel, obstacles }
}

export function createSimulation(
	encounter,
	stonework,
	onFloor,
	navigation,
	{ previewWaves = false } = {},
) {
	const { sweepObstacles } = navigation
	const { devices, wheel, obstacles } = encounterSolids(encounter, stonework)
	const architecture = encounter.walk ? encounter : null
	const frozen = architecture?.frozenCount ?? 0
	const stoneGrid =
		frozen && stonework.length >= frozen && stonework[0] === architecture.stonework[0]
			? architecture.nearStatic
			: null
	const dynamicObstacles = stoneGrid ? obstacles.slice(frozen) : null
	const stoneScratch = []
	// The archipelago includes even the zero-height slabs in its stonework. Below
	// them a throw can still meet another deck, and the walk handles the fall.
	const ballLimit = encounter.fallY ?? T.ballRadius
	const currents = encounter.currents
	// The low courts share Heltborg's masonry, not its stationary sentries.
	const sentries = architecture && !architecture.approach
	const range = !!encounter.range
	const floors = encounter.footing ? createFloors(encounter.footing) : null
	const random = rng(encounter.seed)
	const player = {
		x: encounter.spawn.x,
		y: encounter.spawn.y ?? 0,
		z: encounter.spawn.z,
		vx: 0,
		vy: 0,
		vz: 0,
		yaw: encounter.spawn.yaw ?? 0,
		pitch: encounter.spawn.pitch ?? 0.05,
		grounded: true,
		jumping: false,
		dash: 0,
		dashCooldown: 0,
		dashX: 0,
		dashZ: 0,
		held: null,
	}
	if (floors) player.footing = floors.at(player)
	const hopping = createHop()
	Object.assign(player, hopping.start)
	// Tinaja's first fight, until you have won it once. The round keeps the terms it began with: the
	// World counts your losses in the encounter, and this copy never changes (see `firstFight` in tune.js).
	const earnest = encounter.firstFight?.earnest // a first fight with none of that (Level 2)
	const learning = (!!encounter.firstFight && !earnest) || !!encounter.borrowed?.first // the glove forgives you
	const firstFight =
		encounter.firstFight && !earnest
			? {
					losses: encounter.firstFight.losses ?? 0,
					...(encounter.firstFight.mercy && { mercy: encounter.firstFight.mercy }),
					...(encounter.firstFight.patience && { patience: encounter.firstFight.patience }),
					...(encounter.firstFight.rolls && { rolls: encounter.firstFight.rolls }),
				}
			: null
	let reachedAt = -Infinity
	function makeShooter(
		{ preset, x, y = 0, z, fireAt, every, opening, loft, waits, holds, put, yields, bides, hugs },
		index,
	) {
		const j = T.shooters.find((spec) => spec.preset === preset)
		// Tinaja's low drive just skims the parapet in the seventh court.
		// Lift the whole pot there, not the ball or its flight path.
		const hover =
			j.id === 'tinaja' &&
			encounter.boxes.some(
				(wall) =>
					wall.height < j.mouth &&
					Math.abs(x - wall.x) <= wall.halfX &&
					Math.abs(z - wall.z) <= wall.halfZ + T.melee,
			)
				? 0.08
				: 0
		const turn = bides && j.id === 'gaban' && Math.max(fireAt, T.windup)
		return {
			...j,
			index,
			x,
			z,
			shots: 0,
			opening,
			...(every && { every }),
			...(hugs && { hugs }),
			loft: loft ?? j.loft,
			holds, // a Puffer being taught stays swollen this long after he spits
			...(yields !== undefined && { yields }), // where he goes once beaten, out of the others' way
			hover,
			y: y + hover,
			base: y,
			home: encounter.borrowed ? x + borrowedStep.stride : x,
			r: footprint(j),
			...(encounter.borrowed && { step: borrowedStep }),
			...(put && j.step && { step: { ...j.step, time: Infinity } }), // no hop is short enough for her
			stride: (encounter.borrowed ? borrowedStep : j.step)?.stride,
			alive: true,
			cracked: false,
			next: range || turn ? Infinity : fireAt - T.windup,
			windup: 0,
			yaw: Math.atan2(player.x - x, player.z - z),
			...(j.id === 'gaban' && {
				coat: {
					...createCoat(),
					...(firstFight && { teaches: true }),
					...(turn && { bides: turn }),
				},
			}),
			...(firstFight && { firstFight: true, spits: [] }),
			// She leaps aside from `waits.from` to her own post and only watches: beat the others and you have won.
			...(waits && {
				x: waits.from,
				next: Infinity,
				aside: true,
				beside: waits.beside,
				hop: { at: 0.25, from: waits.from, to: x, lift: waits.lift, time: waits.time },
			}),
		}
	}
	const jars = encounter.jars.map(makeShooter)
	const rings = encounter.zones ?? []
	const hasZone = (preset) => rings.some((z) => z.preset === preset)
	const herons = encounter.herons ? createHerons() : hasZone('heron') ? [] : undefined
	const copy = (actors) => actors?.map((actor) => ({ ...actor }))
	const zones = (range ? [] : rings).map((zone, i) => ({
		...zone,
		index: i,
		// `afterJars` holds an arrival back until everyone who opened the level has fallen.
		// `after` holds it back until that other arrival's whole number has come and gone.
		next: zone.afterJars || zone.after !== undefined ? Infinity : zone.firstAt,
		remaining: zone.count,
		random: rng(encounter.seed + 7919 * (i + 1)),
	}))
	// In a first fight the Gabán who waits his turn in view is as solid as the one who fights, and a
	// ball that reaches him only makes him point at the other.
	const waiting = firstFight
		? zones.flatMap((zone) => {
				const spec = zone.preset === 'gaban' && T.shooters.find((j) => j.preset === 'gaban')
				return ((spec && zone.bench?.seats) || []).map(([x, z]) => ({
					...spec,
					x,
					y: 0,
					z,
					r: footprint(spec),
					windup: 0,
					yaw: 0,
					alive: false,
					coat: {},
					here: () => zone.remaining > 0,
				}))
			})
		: []
	const balls = []
	const facts = []
	// A creature's state, kept under one name (creatures/roster.js): frames, replays and rewinds
	// carry it with no further wiring.
	const kept = {}
	const names = []
	const keep = (name, state) => {
		names.push(name)
		return (kept[name] = state)
	}
	const cloneKept = (value) =>
		Array.isArray(value)
			? value.map((item) => ({ ...item, ...(item.weight ? { weight: { ...item.weight } } : {}) }))
			: { ...value }
	const copyKept = () => Object.fromEntries(names.map((name) => [name, cloneKept(kept[name])]))
	let nextId = 1
	const fact = (kind, data = {}) => facts.push({ kind, t: sim.t, ...data })
	// Do not turn a bridge overhead into a wall across the approach below.
	const walls = (kind, y = 0) =>
		architecture
			? obstacles.filter((o) => o.bottom < y + walkers[kind].height && o.height > y)
			: obstacles
	// `ballHome`, in a first meeting: once you have had a ball it is yours. Spent, it comes back to
	// your hand; until it has, nobody arrives and nobody attacks; and a Snapper bites only from in
	// front of you, coming round into view by himself if you have lost sight of him.
	const ballHome = !!encounter.ballHome
	const { snapperTeeth } = T
	let everHeld = false
	let bump = null // the last time a Snapper bumped you: when, who, which way, and how far he has yet to hop
	const inView = (s) => {
		const dx = s.x - player.x
		const dz = s.z - player.z
		const ahead = -dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)
		return ahead > 0.64 * Math.hypot(dx, dz)
	}
	// One who `gapes` opens his mouth only well inside your picture, not at its edge. Once it is open
	// you may look a little aside.
	const faced = (s) => (!encounter.gapes || s.attackAt !== null ? inView(s) : within(s, GAZE))
	const within = (s, cosine) => {
		const dx = s.x - player.x
		const dz = s.z - player.z
		const ahead = -dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)
		return ahead > cosine * Math.hypot(dx, dz)
	}
	// Somewhere a Snapper can stand in front of you: straight ahead if there is room, else a little
	// to one side. Closer than two paces his teeth would fill your view, so with your nose to a
	// wall there is nowhere, and he waits behind you.
	const snapperY = encounter.snappers?.[0]?.y ?? rings.find((z) => z.preset === 'snapper')?.y ?? 0
	const snapperWalls = walls('snapper', snapperY)
	const snapperFloor =
		architecture && snapperY
			? ({ x, y = snapperY, z }) => Math.abs(architecture.floor(x, y + 0.25, z) - y) < 0.05
			: onFloor
	let front = { t: -1, at: player }
	function frontOf() {
		if (front.t === sim.t) return front.at
		front = { t: sim.t, at: player }
		for (const [turn, far] of [
			[0, 3.2],
			[0, 2.4],
			[0.5, 2.8],
			[-0.5, 2.8],
			[0.75, 2.2],
			[-0.75, 2.2],
			[0, 1.9],
		]) {
			const yaw = player.yaw + turn
			const at = { x: player.x - far * Math.sin(yaw), z: player.z - far * Math.cos(yaw) }
			if (
				onFloor(at) &&
				navigation.sweepObstacles(player, at, snapperRadius, snapperWalls) === null
			) {
				front.at = at
				break
			}
		}
		return front.at
	}
	const pack =
		encounter.snappers?.length || hasZone('snapper')
			? createSnappers(encounter.snappers ?? [], player, snapperWalls, jars, {
					...(ballHome && {
						gapes: encounter.gapes && { ...encounter.gapes, losses: firstFight?.losses ?? 0 },
						calm: (s) => player.held === null || !faced(s),
						// With no room before you he stays where he is until you look round.
						goal: (s) => (faced(s) ? player : frontOf() === player ? s : frontOf()),
					}),
					struck: loseTooth,
					maul: encounter.crossfire?.bites && potBitten,
					// An empty Playground plan may have no wall to lead him to.
					miss() {
						if (
							!architecture &&
							!encounter.boxes.length &&
							!jars.some((j) => j.alive) &&
							!balls.length
						)
							catchOnMiss()
					},
					shadow: !!encounter.shadows,
					floors,
					emit: fact,
					touches: playerContact,
					supported: snapperFloor,
					navigation,
				})
			: null
	const snappers = pack?.snappers
	// Zones and stationary practice targets join the same lists as the opening cast.
	const groups = {
		snapper: pack,
		heron: {
			herons,
			add({ x, z }) {
				const bird = createHeron(x, z, herons.length * 2.35, null, sim.t)
				bird.yaw = Math.atan2(player.x - x, player.z - z)
				herons.push(bird)
				return bird
			},
		},
	}
	const cast = walkerLists((list, preset) => groups[preset]?.[list])
	const sim = {
		t: 0,
		player,
		jars,
		...cast,
		balls,
		facts,
		over: null,
		...(firstFight && { firstFight }),
	}
	// One level has a king in it (creatures/king.js).
	const king = encounter.king ? createKing(encounter.king) : null
	const kingCourt = (env) =>
		encounter.king.decks
			? createKingHome(king, encounter.king, env)
			: createKingRules(king, { ...env, world: encounter.king.world })
	const court =
		king &&
		kingCourt({
			player,
			balls,
			emit: fact,
			win: () => endRound('won'),
			land: (at) => sim.landing(at),
			floor: (at) => onFloor({ x: at.x, y: 0, z: at.z }),
			// The height of what stands within r of him.
			stone: (at, r, bed = 0) =>
				obstacles.reduce((top, o) => {
					const n = o.height > top && sideContact(at, o, r)
					return n && n.gap < r ? o.height : top
				}, bed),
			touches: (at, r) => Math.hypot(at.x - player.x, at.z - player.z) < r,
			clear(at) {
				for (const o of obstacles) {
					const n = sideContact(at, o, 0.75)
					if (!n) continue
					at.x += n.x * (0.75 - n.gap)
					at.z += n.z * (0.75 - n.gap)
				}
			},
		})
	if (king) {
		sim.king = keep('king', king)
		// The press comes before the ball: his crown must jerk under your finger.
		sim.tug = () => !sim.over && player.held === null && court.tug(sim.t)
		sim.court = court
	}
	// Where a Gabán who `hugs` can go: round the tall walls, over the low ones and never off the edge.
	const huggers = !range && encounter.jars.some((j) => j.hugs)
	const steps = huggers && obstacles.filter((o) => o.halfX && o.height > 0 && o.height <= HUG.step)
	const tallWalls = huggers && walls('snapper').filter((o) => (o.height ?? Infinity) > HUG.step)
	const girth = footprint(T.shooters.find((j) => j.id === 'gaban'))
	const bears = (p) =>
		architecture ? architecture.floor(p.x, HUG.step + 0.1, p.z) >= 0 : onFloor(p)
	const hugGround = huggers && {
		low: steps,
		clear: (jar) => sweepObstacles(jar, player, 0.25, tallWalls) === null,
		route: pursuit(player, tallWalls, girth, navigation),
		room(jar, to) {
			if (!bears(to)) return 0
			// A hair wider than `route` allows for, or a wall he brushed would leave him no way on.
			const k = sweepObstacles(jar, to, girth + 1e-4, tallWalls)
			return k === null ? 1 : Math.max(0, k - 0.001)
		},
		miss: () => catchOnMiss(),
	}
	const gaban = createGabanRules({
		ground: hugGround,
		player,
		emit: fact,
		tries: firstFight ? 1 : undefined,
		returning: (jar) =>
			balls.some(
				(b) => b.toss && b.owner === 'you' && b.from === jar.index && !b.bounced && !b.gone,
			),
		toss(jar, t) {
			const ball = {
				id: nextId++,
				owner: 'you',
				from: jar.index,
				toss: true, // catchable on its way down, and harmless
				...politely(jar, player),
				gravity: T.ballGravity,
				releasedAt: t,
				bounced: false,
				rest: 0,
				gone: false,
			}
			balls.push(ball)
		},
	})
	const keepaway =
		encounter.keepaway &&
		jars.length > 0 &&
		!range &&
		createKeepaway(sim, {
			emit: fact,
			hidden,
			covered: (jar) => screened(eyeOf(), chestOf(jar), jar),
			clears,
			throwFrom,
			nextId: () => nextId++,
			pursuit: pursuit(player, snapperWalls, jars[0].r, navigation),
		})
	const nido =
		encounter.nido && !range
			? createNido(sim, devices, fact, () => endRound('won'), encounter.nido === 'world')
			: null
	if (nido) sim.flyer = keep('flyer', nido.state)
	// `hot`: a caught ball burns by the ground you cover with it, never by the clock. The burn belongs
	// to the ball, so a toss or a rebound cools nothing.
	const { hot } = encounter
	const heat = hot && keep('heat', { burn: 0, ash: null })
	const puffer =
		encounter.pocketPuffer &&
		keep('puffer', {
			ammo: 3,
			max: 3,
			breath: 1,
			reloading: false,
			spitAt: -Infinity,
			// Only for how he looks (pocket-puffer.js).
			emptyAt: -Infinity,
			emptied: 1, // the balls in him when he was
			emptiedStill: false, // by a right-click, with you standing still
			readyAt: -Infinity,
		})
	const alfils =
		!range && encounter.alfils?.length ? keep('alfils', createAlfils(encounter.alfils)) : null
	if (alfils) sim.alfils = alfils
	if (puffer) {
		sim.puffer = puffer
		sim.reloadPuffer = () => {
			if (sim.over || puffer.reloading || puffer.ammo >= puffer.max) return false
			puffer.emptied = puffer.ammo
			puffer.emptiedStill = Math.hypot(player.vx, player.vz) < 1
			puffer.ammo = 0
			puffer.reloading = true
			puffer.breath = 0
			puffer.emptyAt = sim.t
			return true
		}
	}
	function carryHot(metres) {
		const ball = balls.find((b) => b.id === player.held)
		heat.burn = 0
		if (!ball) return
		const before = ball.burn ?? 0
		ball.burn = before + metres / hot.stride
		heat.burn = Math.min(1, ball.burn / hot.steps)
		const step = Math.floor(ball.burn)
		if (step > Math.floor(before)) fact('scorch', { step, of: hot.steps, x: player.x, z: player.z })
		if (ball.burn < hot.steps) return
		// The glove lets go. What falls is ash, and nobody can catch it again.
		player.held = null
		heat.burn = 0
		heat.ash = ball.id
		// It falls from below the wrist, so it never fills your view.
		const from = sim.hand()
		Object.assign(ball, from, {
			y: Math.max(player.y + 0.35, from.y - 0.35),
			owner: 'you',
			ash: true,
			bounced: true,
			releasedAt: sim.t,
			vx: player.vx * 0.3,
			vy: 0,
			vz: player.vz * 0.3,
			rest: 0,
		})
		fact('drop', { ball: ball.id, x: ball.x, y: ball.y, z: ball.z })
	}
	const lesson = createLesson(player)
	// In your first fight Tinaja loses patience once you have stood empty-handed for long enough: the
	// world wakes until she has thrown, and brings her ball to you. Move, and time is your own again.
	function impatience(still) {
		const patience = firstFight
			? (firstFight.patience ?? T.firstFight.patience)
			: (encounter.patience ?? Infinity)
		if (player.held !== null || still < patience) return 0
		const ball = balls.find((b) => b.owner === 'jar' && !b.gone && !b.bounced)
		if (!ball) return 1
		return arriving(ball, sim.hand(), sim.catchable, jars[ball.from]?.opening?.patient)
	}
	// The least the world slows to while you stand still, and have stood for so many real seconds.
	// Nor does a Snapper you cannot see wait in slow motion: stand still and he comes round to you.
	const prowl = (still) =>
		ballHome &&
		still >= T.firstFight.patience &&
		!!snappers?.some(
			(s) =>
				s.downAt === null &&
				s.attackAt === null &&
				(!faced(s) || Math.hypot(s.x - player.x, s.z - player.z) > 3.55),
		)
			? 1
			: 0
	// Before a Heron who `tracks` you, standing your ground brings him on.
	const matador = () =>
		zones.some((z) => z.remaining && z.hunter?.tracks)
			? 1
			: Math.max(0, ...(herons ?? []).map((bird) => braved(bird, sim.t)))
	sim.pace = (still = 0, idle = still) =>
		sim.over
			? 0
			: Math.max(
					lesson(jars, balls, sim.hand(), sim.catchable),
					impatience(still),
					prowl(idle),
					keepaway ? keepaway.pace() : 0,
					matador(),
				)
	if (keepaway) {
		// He won't pass through someone waiting in the gap. If your hand rests, turn just far
		// enough to see the ball he's lifting instead, not far enough to catch it for you.
		sim.lookTo = (idle, rested) => {
			if (Math.min(idle, rested) < GLANCE.after) return null
			const j = jars.find((j) => j.alive && (j.coat.mode === 'heave' || j.coat.mode === 'taunt'))
			return j && hidden(j) ? { x: j.x, y: j.y + GLANCE.up, z: j.z, tilt: true, speed: 2.6 } : null
		}
	}
	// Whom your eye is drawn to after standing a while: a Snapper behind you with no way round.
	// For one who `gapes` too if he has not got round to your front in good time. That never pulls against
	// a hand that is turning the view.
	else if (encounter.gapes) {
		let turning = false
		sim.lookTo = (idle, rested) => {
			const s = snappers.find((s) => s.downAt === null)
			const face = s && { x: s.x, y: 1.2, z: s.z, speed: 2.6 }
			if (!s || rested < GLANCE.after || s.attackAt !== null || player.held === null)
				turning = false
			else if (turning) turning = !within(s, GLANCE.done)
			else turning = !faced(s) && (frontOf() === player || sim.t - s.cameAt > 2)
			return turning ? face : null
		}
	} else if (ballHome)
		sim.lookTo = (idle) =>
			idle >= T.firstFight.patience && player.held !== null && frontOf() === player
				? (snappers?.find((s) => s.downAt === null && !inView(s)) ?? null)
				: null
	// Or, with your hand empty and nothing in the air, whoever throws only at someone who sees him. Stand
	// there and leave the mouse alone (`rested`, in real seconds) and your head turns to where his face
	// will be once he has swollen. If he has no room to hop into view, a hand that only fidgets
	// (`settled`, real seconds without getting anywhere) counts as leaving the mouse alone.
	// At the bells your head turns only if she has looked for a way round to you and found none.
	else if ((firstFight && !sentries) || encounter.borrowed?.first) {
		let turning = false
		sim.lookTo = (idle, rested, settled = 0) => {
			const jar = jars.find((j) => j.alive && (firstFight ? j.opening?.seen : j.cramped))
			const waits =
				jar &&
				player.held === null &&
				Math.min(idle, jar.cramped ? Math.max(rested, settled) : rested) >= GLANCE.after &&
				!balls.some((b) => b.owner === 'jar' && !b.gone && !b.bounced)
			const face = waits && { x: jar.x, y: jar.y + GLANCE.up, z: jar.z, tilt: true }
			turning = waits && gazeAt(face, eyeOf()) < (turning ? GLANCE.done : GLANCE.off)
			return turning ? face : null
		}
	}
	// A Snapper who holds his mouth open for you (`gapes` in tune.js) gives you all the time you stand still.
	const gaping = () =>
		!!encounter.gapes && snappers.some((s) => s.downAt === null && s.attackAt !== null)
	// Until he is before you he comes in real time, though you stand still.
	const coming = () =>
		!!encounter.gapes &&
		!gaping() &&
		snappers.some(
			(s) => s.downAt === null && (!faced(s) || Math.hypot(s.x - player.x, s.z - player.z) > 3.55),
		) &&
		!balls.some((b) => b.owner === 'jar' && !b.bounced && !b.gone)
	// In a first fight nobody waits in slow motion for the next to arrive.
	const between = () =>
		!!firstFight &&
		!gaping() &&
		zones.some((z) => z.remaining) &&
		!jars.some((j) => j.alive) &&
		!balls.some((b) => b.owner === 'jar' && !b.bounced && !b.gone)
	// Nor while he shakes his head at you, unless a ball is on its way.
	const scolding = () =>
		[...jars, ...waiting].some((j) => !j.alive && sim.t - j.coat?.noAt < GABAN.shake) &&
		!balls.some((b) => b.owner === 'jar' && !b.bounced && !b.gone)
	// Nor, once the ball is yours, while the Puffer you are to throw it at has yet to swell: he
	// swells in real time, and it is only his swollen moment that waits for you.
	const deflated = () =>
		ballHome &&
		player.held !== null &&
		jars.some(
			(j) => j.alive && j.holds && (j.released === undefined || sim.t - j.released > j.holds),
		)
	sim.hurried = () =>
		!sim.over &&
		(between() ||
			coming() ||
			(bump !== null && sim.t - bump.t < BUMP.stun) ||
			deflated() ||
			scolding() ||
			jars.some((j) => j.alive && j.aside && j.hop) ||
			nido?.hurried() ||
			loan?.hurried() ||
			(loan && sim.sight()?.blocked) ||
			hurried(jars, balls, sim.t, player))
	// One level lends you nothing but her aim (borrowed.js).
	const borrowed = encounter.borrowed ? createBorrowed(encounter.borrowed) : null
	const loan =
		borrowed &&
		createBorrowedRules(borrowed, {
			player,
			jars,
			balls,
			devices,
			z: encounter.borrowed.z,
			emit: fact,
			win: () => endRound('won'),
		})
	if (borrowed) sim.borrowed = borrowed
	const copyWalkers = () => walkerLists((list) => copy(cast[list]))
	const foes = Object.values(walkers)
		.map((walker) => [walker, cast[walker.list]])
		.filter(([, actors]) => actors)
	if (alfils) foes.push([{ list: 'alfils', r: ALFIL.radius }, alfils])
	// A reserve heron counts as standing for the win but has no body to meet yet.
	const standing = (foe) => foe.downAt === null
	const present = (foe) => standing(foe) && (foe.enterAt ?? 0) <= sim.t

	function windupAt(jar) {
		// Silent practice repeats the same vulnerable window without a spit.
		if (range && jar.id === 'puffer') {
			const elapsed = (sim.t + jar.index * 0.49) % 2.4
			if (elapsed < T.windup) return T.windup - elapsed
			return exhale(elapsed - T.windup)
		}
		if (jar.windup || jar.released === undefined) return jar.windup
		return exhale(sim.t - jar.released - (jar.holds ?? 0))
	}

	function exhale(age) {
		if (age < 0) return -0.001 // held at his fullest
		return age < linger + sink ? -Math.max(0.001, age) : 0
	}

	sim.hand = () => {
		const f = forwardOf(player.yaw, player.pitch)
		return {
			x: player.x + f.x * 0.6,
			y: player.y + T.eye - 0.25 + f.y * 0.6,
			z: player.z + f.z * 0.6,
		}
	}

	// Every practice throw has its own identity, even with other shots in flight.
	function refillHand() {
		player.held = nextId++
		balls.push({ id: player.held, owner: 'held', ...sim.hand(), vx: 0, vy: 0, vz: 0 })
	}
	// A court without enemies hands you a ball, and another after every throw.
	const supply =
		encounter.armed ||
		(!range && !jars.length && !rings.length && !encounter.snappers?.length && !encounter.herons)
	if (range || supply) refillHand()
	// The World trial carries one ball: it comes back when spent, lost or called home.
	const one = supply && !!encounter.oneBall
	if (encounter.king?.wears) {
		// He came here with your ball on his crown already.
		const ball = balls.find((b) => b.id === player.held)
		Object.assign(ball, { owner: 'you', releasedAt: 0, bounced: true, rest: 0, gone: false })
		player.held = null
		Object.assign(king, { ball: ball.id, mode: 'gloat', y: K.gloatAt })
	}

	// Only your ball comes home. A tooth stays where it fell.
	const looseBall = (b) => b.owner === 'you' && !b.tooth && !b.gone
	// A call takes the loose or seated ball straight to the palm. It never flies the way back, so it
	// can't ring a bell or strike a target on the road home.
	sim.callHome = () => {
		if (!one || player.held !== null || sim.over) return false
		court?.called(sim.t)
		devices.release()
		for (const ball of balls) if (looseBall(ball)) ball.gone = true
		refillHand()
		fact('call', { ball: player.held })
		return true
	}

	// Range belongs to the glove, but aim belongs to the reticle, even at arm's length.
	function aim(ball, bob, hand) {
		const eye = { x: player.x, y: player.y + T.eye + bob, z: player.z }
		const f = forwardOf(player.yaw, player.pitch)
		const dx = ball.x - eye.x,
			dy = ball.y - eye.y,
			dz = ball.z - eye.z
		const distance = Math.hypot(dx, dy, dz)
		if (ball.touchedAt !== undefined) return 1
		if (distance <= T.ballRadius) return 0
		const dot = (dx * f.x + dy * f.y + dz * f.z) / distance
		// While you are learning, the glove goes for any ball of hers in view.
		if (learning && ball.owner === 'jar' && !ball.bounced)
			return dot < Math.cos(T.firstFight.cone) || screened(eye, ball) ? 0 : dot
		const edge = Math.asin(T.ballRadius / distance)
		if (dot <= 0 || dot < Math.cos(Math.max(T.catchAngle, edge + 0.04))) return 0
		// Seeing over a low wall doesn't mean the glove can reach through it.
		return screened(eye, ball) || screened(hand, ball) ? 0 : dot
	}

	function screened(from, to, except) {
		if (blocked(from, to)) return true
		for (const jar of jars) {
			if (!jar.alive || jar === except) continue
			if (jar.id === 'puffer') {
				if (pufferHit(from, to, jar, 0)) return true
				continue
			}
			const r = jar.scale * (jar.id === 'botijo' ? 0.75 : 1.1)
			const body = { x: jar.x, z: jar.z, r, height: jar.y + jar.mouth }
			if (crossing(from, to, body, 0, jar.y) !== null) return true
		}
		return false
	}

	// The guilty jar may already be shards. Try its face and then its lip above cover;
	// never reveal another jar standing between it and the fallen eye.
	sim.shooter = (index, eye) => {
		const jar = jars[index]
		if (!jar?.alive) return null
		if (jar.id === 'puffer') {
			const lip = pufferLip(jar, pufferPose(windupAt(jar)))
			return screened(eye, lip, jar) ? null : lip
		}
		for (const h of [0.6, 0.96]) {
			const at = { x: jar.x, y: jar.y + jar.mouth * h, z: jar.z }
			if (!screened(eye, at, jar)) return at
		}
		return null
	}

	// With no shooter to show, follow the ball that hit you to its first bounce. Trace a copy
	// through the real flight and give up if it strikes anything but the floor on the way.
	// The fallen eye needs a clear view of the whole ball, not too close. A landing more than
	// 45° off the shot's own bearing would point the player at the wrong culprit.
	sim.firstBounce = ({ ball: id, source }, eye) => {
		const ball = balls.find((b) => b.id === id)
		if (!ball) return null
		const next = { ...ball }
		const dt = 1 / 120
		for (let t = dt; t < T.rebound + 0.15; t += dt) {
			flyBall(next, dt)
			const hit = stoneHit(rewind(next, dt), next, T.ballRadius)
			if (!hit) continue
			if (hit.normal.y !== 1 || next.vy > -1.2) return null
			const at = along(hit.point, hit.normal, T.ballRadius)
			const dx = at.x - eye.x,
				dz = at.z - eye.z
			const away = Math.cos(Math.atan2(dx, dz) - source)
			if (away < Math.SQRT1_2 || Math.hypot(dx, dz) < 0.5) return null
			if (screened(eye, at) || firstHit(eye, at, T.ballRadius * 0.9)) return null
			return { ...at, after: t }
		}
		return null
	}

	// Whether a ball flies this long without touching stone. The floor is no obstacle.
	function clears(ball, time) {
		const next = { ...ball }
		const dt = 1 / 60
		for (let t = dt; t < time; t += dt) {
			flyBall(next, dt)
			const hit = stoneHit(rewind(next, dt), next, T.ballRadius)
			if (hit) return hit.normal.y === 1 && hit.point.y === 0
		}
		return true
	}

	function outOfReach(o, b, d, radius) {
		return (
			Math.abs(b.x - o.x) > (o.r ?? o.halfX) + radius + Math.abs(d.x) ||
			Math.abs(b.z - o.z) > (o.r ?? o.halfZ) + radius + Math.abs(d.z)
		)
	}

	function blocked(a, b, radius = 0) {
		const d = delta(a, b)
		for (const o of obstacles) {
			if (outOfReach(o, b, d, radius + 1e-5)) continue
			if (crossing(a, b, o, radius) !== null) return true
		}
		return false
	}

	// Clip to the solid's height before sweeping its footprint. Sight has no radius;
	// a throw has to clear the whole ball on the way from the player's body to the fingertips.
	function crossing(a, b, o, radius, bottom = o.bottom ?? 0) {
		const low = bottom - radius,
			high = o.height + radius
		if (Math.min(a.y, b.y) > high || Math.max(a.y, b.y) < low) return null
		const dy = b.y - a.y
		const start = dy ? Math.max(0, ((dy > 0 ? low : high) - a.y) / dy) : 0
		const end = dy ? Math.min(1, ((dy > 0 ? high : low) - a.y) / dy) : 1
		const at = (t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
		const hit = sweepObstacles(at(start), at(end), radius, [o])
		return hit === null ? null : start + (end - start) * hit
	}

	// Pull the replay eye in when a corridor wall would hide the player.
	sim.cameraReach = (from, to) => {
		let reach = 1
		for (const o of obstacles) reach = Math.min(reach, crossing(from, to, o, 0.18) ?? 1)
		return reach
	}

	function approaching(ball, hand) {
		return (
			(ball.x - hand.x) * ball.vx + (ball.y - hand.y) * ball.vy + (ball.z - hand.z) * ball.vz < 0
		)
	}

	const distanceTo = (ball, hand) => Math.hypot(ball.x - hand.x, ball.y - hand.y, ball.z - hand.z)
	sim.catchable = (bob = 0, early = false) => {
		if (puffer || player.held !== null || sim.over) return null
		const hand = sim.hand()
		let best = null,
			bestAim = 0
		for (const ball of balls) {
			if (ball.gone || ball.ash) continue
			if (ball.lies) {
				const dot = distanceTo(ball, hand) > snapperTeeth.reach ? 0 : aim(ball, bob, hand)
				if (!early && dot > bestAim) {
					bestAim = dot
					best = ball
				}
				continue
			}
			// Own returns need a fresh press in reach. No grab carries through a bounce or apex.
			if (ball.owner === 'you') {
				const returning = ball.bounced || (ball.toss && ball.vy < 0)
				if (early || !returning || !approaching(ball, hand)) continue
			}
			if (early ? ball.bounced || !approaching(ball, hand) : distanceTo(ball, hand) > T.reach)
				continue
			const dot = aim(ball, bob, hand)
			if (dot > bestAim) {
				bestAim = dot
				best = ball
			}
		}
		return best
	}

	let closing = null
	function catchBall(ball) {
		// The ball's velocity as the player meets it, so the ear can judge the blow as the glove does.
		const relativeVelocity = {
			x: ball.vx - player.vx,
			y: ball.vy - player.vy,
			z: ball.vz - player.vz,
		}
		const thrower = jars[ball.from]
		if (thrower?.coat) {
			if (keepaway) keepaway.caught(ball)
			else gaban.caught(thrower, ball, sim.t)
			ball.toss = false
			ball.from = undefined
		}
		// Still dizzy, he sees whose hand his tooth is in. Only the drawing makes anything of it.
		if (ball.tooth)
			for (const s of snappers) if (s.tooth === ball.id && s.dizzyAt != null) s.spiedAt ??= sim.t
		ball.owner = 'held'
		ball.lies = false
		ball.gravity = T.ballGravity
		player.held = ball.id
		fact('catch', {
			ball: ball.id,
			x: ball.x,
			y: ball.y,
			z: ball.z,
			closing: !!closing,
			relativeVelocity,
		})
		closing = null
		return 'catch'
	}

	// The first thing under the reticle must be the handle, even with a ball in hand.
	sim.leverInReach = (bob = 0) => {
		if (sim.over || !devices.levers.length) return undefined
		const eye = { x: player.x, y: player.y + T.eye + bob, z: player.z }
		const tip = along(eye, forwardOf(player.yaw, player.pitch), T.leverReach)
		return firstHit(eye, tip, 0)?.lever
	}

	// A miss can finish on the one incoming ball under the reticle at button-down.
	sim.click = (bob = 0, now = 0) => {
		closing = null
		if (sim.over) return null
		const handle = sim.leverInReach(bob)
		if (handle !== undefined) {
			devices.pull(handle, fact)
			return 'lever'
		}
		if (puffer) {
			if (puffer.reloading || puffer.ammo <= 0) {
				fact('grab', { x: player.x, z: player.z })
				return 'grab'
			}
			refillHand()
			puffer.ammo--
			puffer.spitAt = sim.t
			if (puffer.ammo <= 0) {
				puffer.reloading = true
				puffer.breath = 0
				puffer.emptyAt = sim.t
				puffer.emptied = 1
				puffer.emptiedStill = false
			}
			return throwHeld(bob)
		}
		if (player.held !== null) return throwHeld(bob)
		const ball = sim.catchable(bob)
		if (ball) return catchBall(ball)
		const incoming = sim.catchable(bob, true)
		if (learning) reachedAt = sim.t
		if (incoming) closing = { ball: incoming, until: now + T.grace }
		if (firstFight?.rolls && answered()) return 'catch'
		fact('grab', { x: player.x, z: player.z })
		return 'grab'
	}

	// In the fights where you learn to catch, an empty hand held out with no ball about is answered. He
	// throws the sooner; and if he can't, because you have lost sight of him, your own ball comes home.
	function answered() {
		if (balls.some((b) => !b.gone && !b.bounced)) return false
		const jar = jars.find((j) => j.alive)
		// Nor while he has your ball in his hands: he is about to give it back.
		if (!jar || jar.windup > 0 || jar.coat?.mode === 'inspect') return false
		if (jar.opening?.seen && hidden(jar)) {
			for (const b of balls) b.gone = true
			refillHand()
			fact('call', { ball: player.held })
			return true
		}
		if (!jar.coat) jar.next = Math.min(jar.next, sim.t + T.windup)
		else if (jar.coat.mode === 'guard' && !jar.coat.hint)
			jar.next = Math.min(jar.next, sim.t + 0.65)
		return false
	}

	sim.cancelGrab = () => {
		closing = null
	}
	sim.finishGrab = (now, bob) => {
		if (!closing) return
		const { ball, until } = closing
		const hand = sim.hand()
		if (
			sim.over ||
			now > until ||
			ball.gone ||
			ball.bounced ||
			!approaching(ball, hand) ||
			!aim(ball, bob, hand)
		) {
			closing = null
		} else if (distanceTo(ball, hand) <= T.reach) catchBall(ball)
	}

	const along = (p, d, k) => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k })
	const delta = (a, b) => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z })
	const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z
	const up = { x: 0, y: 1, z: 0 }

	// First solid under the crosshair, or along a swept flight step. The contact
	// point belongs to the surface; the orb's centre stops one radius before it.
	function stoneHit(a, b, radius, thrown = false, release) {
		const d = delta(a, b)
		let hit = null
		if (encounter.fallY == null && d.y < 0 && b.y <= radius) {
			const time = Math.max(0, (radius - a.y) / d.y)
			const center = along(a, d, time)
			if (onFloor(center)) hit = { time, normal: up, point: { ...center, y: 0 } }
		}
		const checkObstacle = (o) => {
			if (o.ballsPass) return // whoever stands there meets the ball itself
			if (outOfReach(o, b, d, radius)) return
			// Only a brush past raised masonry. Keep the whole ball against the floor,
			// the stone under the sight and every device and creature.
			const r =
				release && o.masonry && o !== release.aim && o.height > release.floor ? T.throwCore : radius
			const t = crossing(a, b, o, r)
			if (t === null || (hit && t >= hit.time)) return
			const touch = wallHit(a, d, o, t, thrown ? r : 0)
			if (touch && (!hit || touch.time < hit.time)) hit = { ...touch, stone: o }
		}
		if (stoneGrid) {
			stoneScratch.length = 0
			const pad = radius + 0.05
			const hits = stoneGrid(
				Math.min(a.x, b.x) - pad,
				Math.max(a.x, b.x) + pad,
				Math.min(a.z, b.z) - pad,
				Math.max(a.z, b.z) + pad,
				stoneScratch,
			)
			for (let i = 0; i < hits.length; i++) checkObstacle(hits[i])
			for (let i = 0; i < dynamicObstacles.length; i++) checkObstacle(dynamicObstacles[i])
		} else {
			for (const o of obstacles) checkObstacle(o)
		}
		devices.bells.forEach((bell, index) => {
			const touch = roundHit(a, b, radius, [bell, bell.r])
			if (touch && touch.time < (hit?.time ?? Infinity)) hit = { ...touch, target: index }
		})
		devices.sockets.forEach((seat, index) => {
			const touch = roundHit(a, b, radius, [seat, socket.r])
			if (touch && touch.time < (hit?.time ?? Infinity)) hit = { ...touch, socket: index }
		})
		devices.levers.forEach((pivot, index) => {
			const tilt = pivot.on ? -lever.tilt : lever.tilt
			const arm = { x: -Math.sin(tilt), y: Math.cos(tilt), z: 0 }
			const grip = along(pivot, arm, lever.length)
			const shaft = along(pivot, arm, lever.length * 0.4)
			const touch = roundHit(a, b, radius, [grip, radius ? 0.15 : 0.26], [shaft, 0.2])
			if (touch && touch.time < (hit?.time ?? Infinity)) hit = { ...touch, lever: index }
		})
		for (const pot of encounter.pots ?? []) {
			const { belly, neck } = pot
			// A pot with openings in it knows its own shape.
			const touch = pot.touch
				? pot.touch(a, b, radius)
				: roundHit(a, b, radius, [belly, belly.r], [neck, neck.r, true])
			if (touch && touch.time < (hit?.time ?? Infinity)) hit = { pot, ...touch }
		}
		return hit
	}

	// The height clip and the swept disc enclose a cylinder. At a ledge the
	// thrown sphere can still clear it. Advance to each nearest tangent plane
	// until we touch the stone or start moving away from it.
	function wallHit(a, d, wall, time, sphereRadius) {
		while (time <= 1) {
			const center = along(a, d, time)
			const { x, z, gap } = sideContact(center, wall)
			const above = center.y - wall.height,
				below = (wall.bottom ?? 0) - center.y
			const vertical = Math.max(above, below)
			let distance = gap
			let normal = { x, y: 0, z }
			if (sphereRadius && gap > 0 && vertical > 0) {
				distance = Math.hypot(gap, vertical)
				normal = {
					x: (x * gap) / distance,
					y: (above > 0 ? above : -below) / distance,
					z: (z * gap) / distance,
				}
			} else if (above >= gap && above >= below) {
				distance = above
				normal = up
			} else if (below > gap) {
				distance = below
				normal = { x: 0, y: -1, z: 0 }
			}
			if (!sphereRadius || distance <= sphereRadius + 1e-7)
				return { time, normal, point: along(center, normal, -distance) }
			const closing = -dot(d, normal)
			if (closing <= 0) return null
			time += (distance - sphereRadius) / closing
		}
		return null
	}

	// The first Snapper or Heron in the way of a ball, if it comes before `hit`.
	function foeHit(a, b, radius, hit = null) {
		if (snappers)
			for (const snapper of snappers) {
				if (snapper.downAt !== null) continue
				const pose = snapperPose(snapper, sim.t)
				const body = { x: snapper.x, y: (snapper.y ?? 0) + pose.center, z: snapper.z }
				const mouth = teeth(snapper, pose)
				const touch = roundHit(a, b, radius, [body, 0.65 * snapperSize], [mouth, toothRadius, true])
				if (touch && touch.time < (hit?.time ?? Infinity)) hit = { ...touch, foe: snapper }
			}
		if (herons)
			for (const bird of herons) {
				const touch = heronHit(bird, sim.t, a, b, radius)
				if (touch && touch.time < (hit?.time ?? Infinity)) hit = touch
			}
		if (alfils)
			for (const alfil of alfils) {
				const touch = alfilHit(alfil, sim.t, a, b, radius, roundHit)
				if (touch && touch.time < (hit?.time ?? Infinity)) hit = { ...touch, foe: alfil }
			}
		return hit
	}

	function firstHit(a, b, radius, release) {
		let hit = foeHit(a, b, radius, stoneHit(a, b, radius, true, release))
		if (king?.mode === 'down') {
			const touch = roundHit(a, b, radius, [{ x: king.x, y: K.lies, z: king.z }, 0.95])
			if (touch && touch.time < (hit?.time ?? Infinity)) hit = { ...touch, foe: king }
		}
		for (const jar of jars) {
			if (!jar.alive) {
				// Out of the fight, but still in the way of a ball. He sits lower than he stood.
				const seated = (jar.yields !== undefined || (earnest && jar.coat)) && {
					...jar,
					y: jar.y - 0.2 * jar.scale,
				}
				const hide = seated && jarHit(a, b, seated, radius)
				if (hide && hide.time < (hit?.time ?? Infinity)) hit = { ...hide, precision: false, jar }
				continue
			}
			// An aimed lead may set the depth. The actual sweep only sees clay where it is now.
			let pose = jar
			if (!radius && jar.hop) {
				const arrival = sim.t + distanceTo(a, jar) / T.throwSpeed
				if (arrival >= jar.hop.at) pose = { ...jar, ...hopAt(jar, arrival) }
			}
			const clay = jarHit(a, b, pose, radius)
			if (clay && clay.time < (hit?.time ?? Infinity)) hit = { ...clay, jar }
		}
		for (const jar of waiting) {
			if (!jar.here()) continue
			const hide = jarHit(a, b, jar, radius)
			if (hide && hide.time < (hit?.time ?? Infinity)) hit = { ...hide, precision: false, jar }
		}
		return hit
	}

	// Split at the first open mouth before the first solid. Only the unused part of the
	// step travels on the other deck; there is never a sweep between the two islands.
	function throwHit(a, b, radius, release) {
		const near = firstHit(a, b, radius, release)
		const passage = encounter.ballPassage?.(a, b, near?.time ?? Infinity)
		if (!passage) return { hit: near }
		const { exit, end, axis, time } = passage
		const hit = firstHit(exit, end, radius)
		if (radius || !hit) return { hit, passage }
		// Bring the far sight point and its normal back to the thrower's side.
		const { x, y, z } = hit.normal
		hit.point = along(a, delta(a, b), time + (1 - time) * hit.time)
		hit.normal = { x: x * axis.x + z * axis.z, y, z: z * axis.x - x * axis.z }
		return { hit }
	}

	function carryBall(ball, { end, axis }) {
		ball.release = null
		const { vx, vz } = ball
		ball.vx = vx * axis.x - vz * axis.z
		ball.vz = vz * axis.x + vx * axis.z
		Object.assign(ball, end)
	}

	function throwHeld(bob) {
		const ball = balls.find((b) => b.id === player.held)
		player.held = null
		const eye = { x: player.x, y: player.y + T.eye + bob, z: player.z }
		const f = forwardOf(player.yaw, player.pitch)
		const far = along(eye, f, 80)
		const { hit } = throwHit(eye, far, 0)
		// Aim the ball's tangent at the sight point. Leave a tenth of the drop at range.
		const target = hit ? along(hit.point, hit.normal, T.ballRadius) : along(eye, f, 14)
		const hand = along(eye, f, Math.min(0.6, distanceTo(eye, target) * 0.45))
		// Even the short reach along the sight line may pass through a portal.
		ball.release = { floor: player.y, aim: hit?.stone, at: sim.t }
		const { hit: blocked, passage } = throwHit(eye, hand, T.ballRadius, ball.release)
		// Only open sky within a degree of vertical gets a soft toss. One second
		// to the apex; keep the exact heading and let gravity bring it back.
		const toss = !hit && !blocked && player.pitch > Math.PI / 2 - Math.PI / 180
		const time = Math.max(0.001, distanceTo(hand, target) / T.throwSpeed)
		const lift = 0.9 * 0.5 * T.throwGravity * time
		Object.assign(ball, {
			owner: 'you',
			releasedAt: sim.t,
			toss,
			gravity: toss ? T.ballGravity : T.throwGravity,
			...hand,
			vx: toss ? f.x * T.ballGravity : (target.x - hand.x) / time,
			vy: toss ? f.y * T.ballGravity : (target.y - hand.y) / time + lift,
			vz: toss ? f.z * T.ballGravity : (target.z - hand.z) / time,
			bounced: false,
			skipped: false,
			rest: 0,
			rung: null,
		})
		if (passage) carryBall(ball, passage)
		if (range) {
			ball.sight = { eye, f, at: sim.t }
			refillHand()
		} else if (supply && !one) refillHand()
		fact('throw', { ball: ball.id, x: ball.x, y: ball.y, z: ball.z, assisted: !!hit, toss })
		if (blocked) landShot(ball, blocked)
		return 'throw'
	}

	// Only commit to a lead after a steady run. Coasting and pushing into a wall don't count.
	const track = { x: player.x, z: player.z, vx: 0, vz: 0, turned: -Infinity, steady: 0 }
	function trackPlayerMotion(dt, dx, dz, mx, mz) {
		const cap = Math.max(dt, Math.hypot(dx, dz) / (T.speed + player.hop))
		const vx = dx / cap,
			vz = dz / cap
		if (mx === 0 && mz === 0) {
			track.x = player.x
			track.z = player.z
			track.turned = -Infinity
		}
		if (vx * track.vx + vz * track.vz < 0.9 * Math.hypot(vx, vz) * Math.hypot(track.vx, track.vz))
			track.steady = 0
		track.steady = vx * mx + vz * mz > 0.5 ? track.steady + dt : 0
		track.vx = vx
		track.vz = vz
		const x = player.x - track.x,
			z = player.z - track.z
		if (track.vx * x + track.vz * z < -0.5) track.turned = sim.t
		const k = 1 - Math.exp(-dt / T.weave)
		track.x += x * k
		track.z += z * k
	}

	// The sight at the bells and the throw itself must start at the same lip.
	function releasePoint(jar) {
		if (jar.id === 'puffer') return pufferLip(jar, full)
		const stance = jar.stance ?? jar.scale
		return {
			x: jar.x + Math.sin(jar.yaw) * 0.6 * stance,
			y: jar.y + jar.mouth,
			z: jar.z + Math.cos(jar.yaw) * 0.6 * stance,
		}
	}

	function throwFrom(jar) {
		const fish = jar.id === 'puffer'
		const { x, y: mouthY, z } = releasePoint(jar)
		// Tinaja shoots straight. Botijo leads a run. The little one watches for a cutback.
		const close = Math.hypot(player.x - x, player.z - z) <= T.melee
		const running = track.steady >= 0.16
		const cover =
			!close &&
			fish &&
			running &&
			sim.t - track.turned < T.weave &&
			Math.hypot(track.x - x, track.z - z) > 1
		// On Bajada the second jar covers the landing before the runner comes into view.
		const landing = jar.shots === 0 && jar.opening?.landing
		const aimed = landing || (cover ? track : player)
		// On the potter's wheel she throws at where the floor will have carried you.
		let target =
			wheel?.ahead(aimed, Math.hypot(aimed.x - x, aimed.z - z) / T.ballSpeed, track) ?? aimed
		const glide = jar.id === 'botijo' && !close && !!floors?.gliding(player)
		for (let i = 0; glide && i < 3; i++)
			target = floors.ahead(player, Math.hypot(target.x - x, target.z - z) / T.ballSpeed, (p) => {
				for (const o of obstacles) slide(p, o)
			})
		const dx = target.x - x,
			dz = target.z - z
		// A timed balcony lob leads the walk for its full hang time, once. Gabán's goes to where you stand.
		// A gentle one also goes to where you stood, and is never quicker than her ordinary throw.
		const first = opens(jar) || firstFight ? jar.opening : undefined
		// `mercy`: not even the first drops into your hand by itself until you have lost a few.
		const soft =
			first?.soft &&
			((jar.shots === 0 && first.soft !== 'mercy') ||
				firstFight?.losses >= (firstFight?.mercy ?? T.firstFight.mercy))
		jar.spits?.push(sim.t)
		if (jar.shots === 0) jar.firstSpitAt = sim.t
		const flight = first?.flight
		const lead =
			!landing &&
			!glide &&
			!loan &&
			!first?.gentle &&
			(close ? track.steady > 0 : (jar.id === 'botijo' || (flight && !jar.coat)) && running) &&
			Math.hypot(track.vx, track.vz) < T.ballSpeed
		const vx = lead ? track.vx : 0,
			vz = lead ? track.vz : 0
		// |offset + velocity * t| = speed * t, measured from the mouth, not the jar's centre.
		const a = T.ballSpeed ** 2 - vx ** 2 - vz ** 2
		const b = dx * vx + dz * vz
		const c = dx * dx + dz * dz
		// A level's `aloft` is the least time a ball spends in the air, so one thrown from close by can be answered.
		const least = loan?.aloft(jar) ?? encounter.aloft ?? 0.001
		const direct = (b + Math.sqrt(b * b + a * c)) / a
		const time = first?.gentle ? Math.max(flight, direct) : (flight ?? Math.max(least, direct))
		const ty = landing ? landing.y : loan ? player.y + loan.height : player.y + T.eye - 0.35
		// A first throw may float: slow, yet flat enough to come straight down your line of sight.
		const loft = first?.loft ?? jar.loft[jar.shots % jar.loft.length]
		jar.shots++
		if (first?.leaps) jar.called = undefined
		const gravity = T.ballGravity * (loan?.loft(jar) ?? loft)
		const ball = {
			gravity,
			id: nextId++,
			owner: 'jar',
			from: jar.index,
			releasedAt: sim.t,
			x,
			y: mouthY,
			z,
			vx: dx / time + vx,
			vy: (ty - mouthY + 0.5 * gravity * time * time) / time,
			vz: dz / time + vz,
			bounced: false,
			rest: 0,
			gone: false,
		}
		// Thrown at a bell while you looked elsewhere: back into it unawares and it does you no harm.
		if (borrowed?.first && hidden(jar, SEEK.cone)) ball.blind = true
		// Walk into a soft first throw and it drops into your empty hand.
		if (soft) ball.soft = true
		// Slowed down, a throw would lead a walker much further, perhaps into a wall. Lead by as much as clears it.
		if (lead && flight === undefined && direct < least)
			for (const share of [1, 0.75, 0.5, 0.25, 0]) {
				ball.vx = dx / time + vx * share
				ball.vz = dz / time + vz * share
				if (clears(ball, time)) break
			}
		// A close wall can sit between the fish and its outstretched lips.
		if (fish) {
			const wall = stoneHit({ x: jar.x, y: mouthY, z: jar.z }, ball, T.ballRadius)
			if (wall) bounceShot(ball, wall)
		}
		balls.push(ball)
		fact('spit', {
			jar: jar.index,
			ball: ball.id,
			x: ball.x,
			y: ball.y,
			z: ball.z,
			next: jar.next, // when the following warning is due
		})
	}

	function stepPlayer(dt, input, emit) {
		const p = player
		const beforeX = p.x,
			beforeY = p.y,
			beforeZ = p.z
		p.yaw = input.yaw
		p.pitch = input.pitch
		const s = Math.sin(p.yaw),
			c = Math.cos(p.yaw)
		// Local move: x strafes right, z backs off; world forward is -z at yaw 0.
		const mx = input.move.x * c + input.move.z * s
		const mz = -input.move.x * s + input.move.z * c
		if (input.dash && p.dashCooldown <= 0) {
			const l = Math.hypot(mx, mz)
			p.dashX = l > 0.01 ? mx / l : -s
			p.dashZ = l > 0.01 ? mz / l : -c
			p.dash = T.dash.time
			p.dashCooldown = T.dash.cooldown
			emit?.('dash', { x: p.x, y: p.y, z: p.z })
		}
		p.dashCooldown -= dt
		const leap = hopping.step(p, mx, mz, input.jump, dt)
		if (floors) {
			if (p.dash > 0) p.dash -= dt
			floors.step(p, mx, mz, dt)
		} else if (p.dash > 0) {
			p.dash -= dt
			p.vx = p.dashX * T.dash.speed
			p.vz = p.dashZ * T.dash.speed
		} else {
			const speed = T.speed + p.hop
			const k = Math.min(1, T.accel * dt)
			p.vx += (mx * speed - p.vx) * k
			p.vz += (mz * speed - p.vz) * k
		}
		if (leap) {
			p.vy = floors ? floors.jump(p) : T.jump
			p.jumping = true
			p.grounded = false
			emit?.('jump', { x: p.x, z: p.z })
		}
		if (!p.grounded) p.vy -= T.gravity * dt
		p.x += p.vx * dt
		p.y += p.vy * dt
		p.z += p.vz * dt
		if (architecture) {
			slideJars(p)
			slideResting(p)
			const rising = p.vy > 0
			// The World's own collider knows its doors. A court that stands alone asks for it here.
			if (architecture.doorsHold)
				for (const o of devices.solids)
					if (p.y < o.height - 0.05 && p.y + T.height > o.bottom) slide(p, o)
			if (architecture.walk(p, beforeY, slide)) emit?.('land', { x: p.x, y: p.y, z: p.z })
			if (rising && p.vy === 0) p.jumping = false // A ceiling cut the climb short.
			if (p.grounded) feelFloor(p, emit)
			if (emit) trackPlayerMotion(dt, p.x - beforeX, p.z - beforeZ, mx, mz)
			return
		}
		// Nobody leaps onto a stage, however low it is.
		for (const o of obstacles) if (o.stage || p.y < o.height) slide(p, o)
		slideJars(p)
		// Someone gliding is as easy to read as someone walking there on purpose.
		const [wx, wz] = floors?.gliding(p) ? [p.vx, p.vz] : [mx, mz]
		if (emit) trackPlayerMotion(dt, p.x - beforeX, p.z - beforeZ, wx, wz)
		if (!onFloor(p)) {
			p.grounded = false
		} else if (p.y <= 0) {
			if (!p.grounded) emit?.('land', { x: p.x, z: p.z })
			p.y = 0
			p.vy = 0
			p.grounded = true
			feelFloor(p, emit)
		}
	}

	function feelFloor(p, emit) {
		const footing = floors?.at(p)
		if (!floors || footing === p.footing) return
		p.footing = footing
		if (footing) emit?.('footing', { floor: footing, x: p.x, z: p.z })
	}

	function slideJars(p) {
		if (herons && p.y < 1.9)
			for (const bird of herons) if (present(bird)) slide(p, { x: bird.x, z: bird.z, r: 0.55 })
		if (alfils && p.y < 1.85)
			for (const a of alfils) if (a.downAt === null) slide(p, { x: a.x, z: a.z, r: ALFIL.radius })
		if (king?.mode === 'down' && p.y < 1) slide(p, { x: king.x, z: king.z, r: 0.6 })
		for (const jar of jars) {
			// Lunging, he takes hold of you. He would only shove you out of his own reach.
			if (!jar.alive || jar.coat?.mode === 'lunge') continue
			if (jar.id === 'puffer') {
				const { center, radius } = pufferPose(windupAt(jar))
				const dy = Math.max(0, jar.y + center - (p.y + T.height), p.y - jar.y - center)
				if (dy < radius) slide(p, { x: jar.x, z: jar.z, r: Math.sqrt(radius * radius - dy * dy) })
			} else if (!architecture || (p.y + T.height > jar.y && p.y < jar.y + jar.mouth)) slide(p, jar)
		}
	}

	// In a first fight you can't walk into those out of it either. Whoever is already well inside one,
	// say because he shuffled up against them by a wall, may walk out again.
	function slideResting(p) {
		if (!firstFight && !earnest) return
		for (const jar of [...jars, ...waiting]) {
			if (!jar.coat || jar.alive || (jar.here && !jar.here())) continue
			if (p.y > jar.y + jar.mouth) continue
			if (Math.hypot(p.x - jar.x, p.z - jar.z) > jar.r + T.radius - 0.3) slide(p, jar)
		}
	}

	// Lose only the velocity into the face. The rest carries the player around it.
	function slide(p, o) {
		const n = sideContact(p, o, T.radius)
		if (!n) return
		p.x += n.x * (T.radius - n.gap)
		p.z += n.z * (T.radius - n.gap)
		const into = Math.min(0, p.vx * n.x + p.vz * n.z)
		p.vx -= into * n.x
		p.vz -= into * n.z
	}

	// A disc against a box touches the nearest point, not an inflated square corner.
	function sideContact(at, o, radius = Infinity) {
		const cx = o.r ? o.x : Math.max(o.x - o.halfX, Math.min(at.x, o.x + o.halfX))
		const cz = o.r ? o.z : Math.max(o.z - o.halfZ, Math.min(at.z, o.z + o.halfZ))
		const dx = at.x - cx,
			dz = at.z - cz
		const min = (o.r ?? 0) + radius
		if (dx * dx + dz * dz >= min * min) return null
		const d = Math.hypot(dx, dz)
		if (d || o.r) return { x: d ? dx / d : 1, z: d ? dz / d : 0, gap: d - (o.r ?? 0) }
		// Centre already inside the box: escape by the nearest face.
		const x = at.x - o.x,
			z = at.z - o.z
		const gx = Math.abs(x) - o.halfX,
			gz = Math.abs(z) - o.halfZ
		return gx > gz
			? { x: Math.sign(x) || 1, z: 0, gap: gx }
			: { x: 0, z: Math.sign(z) || 1, gap: gz }
	}

	// Never cut a hop short for a throw. If it won't fit, plant until the spit.
	// Whether her next ball would ring a bell as things stand, and not catch you on its way there.
	const harmless = () => sim.sight()?.bell !== undefined
	// She hops over the low walls at the bells, but doesn't land on one.
	const tall = () => obstacles.filter((o) => o.height > 1.05)
	const roomy = (to, r) => !obstacles.some((o) => sideContact(to, o, r))
	function hopHome(jar, at) {
		const walls = [...tall(), { x: player.x, z: player.z, r: T.radius + 0.1 }]
		const to = loan.homes.find((post) => sweepObstacles(jar, post, jar.r - 1e-5, walls) === null)
		const { lift, time } = SEEK
		if (to) jar.hop = { at, from: jar.x, to: to.x, fromZ: jar.z, toZ: to.z, lift, time, home: true }
	}
	function planHop(jar, at) {
		jar.hop = null
		if (borrowed?.first && loan.strayed(jar)) return hopHome(jar, at)
		if (!jar.step || range || sentries || at + jar.step.time > jar.next) return
		const end = { x: jar.home + jar.stride, z: jar.z }
		// Trim the hop before takeoff so the visible arc and the throw assist agree.
		const walls = architecture
			? obstacles.filter((o) => o.height > 0 && o.bottom < jar.mouth + jar.step.lift)
			: obstacles
		const edge = sweepObstacles(jar, end, jar.r - 1e-5, walls) ?? 1
		const to = jar.x + (end.x - jar.x) * (edge === 1 ? 1 : Math.max(0, edge - 0.001))
		jar.hop = { at, from: jar.x, to: onFloor({ x: to, z: jar.z }) ? to : jar.x }
	}

	function hopAt(jar, t) {
		const { at, from, to, fromZ, toZ, lift = jar.step.lift, time = jar.step.time } = jar.hop
		const k = Math.min(1, (t - at) / time)
		return {
			x: from + (to - from) * k * k * (3 - 2 * k),
			z: toZ === undefined ? jar.z : fromZ + (toZ - fromZ) * k * k * (3 - 2 * k),
			y: jar.base + jar.hover + lift * 4 * k * (1 - k),
		}
	}

	function stepHop(jar) {
		const hop = jar.hop
		if (!hop || sim.t < hop.at) return
		const { x, y, z } = hopAt(jar, sim.t)
		// If the player steps into the path, land here rather than push them along.
		if (
			Math.hypot(player.x - x, player.z - z) < T.radius + jar.r ||
			jars.some(
				(other) =>
					other !== jar && other.alive && Math.hypot(other.x - x, other.z - z) < other.r + jar.r,
			)
		) {
			hop.from = hop.to = jar.x
			if (hop.toZ !== undefined) hop.fromZ = hop.toZ = jar.z
		} else {
			jar.x = x
			jar.z = z
		}
		jar.y = y
		if (sim.t >= hop.at + (hop.time ?? jar.step.time)) {
			if (!hop.time || hop.home) jar.stride = loan ? loan.stride(jar) : -jar.stride
			if (jar.aside) jar.hop = null
			else if (jar.step?.rest != null) planHop(jar, sim.t + jar.step.rest)
			else jar.hop = null
		}
	}

	function releaseJarShot(jar) {
		jar.windup = 0
		throwFrom(jar)
		gaban.relieve(jars, sim.t)
		if (jar.opening?.pair) jar.second = sim.t + jar.opening.pair
		if (jar.step) planHop(jar, sim.t + (jar.step.afterSpit ?? jar.step.rest))
		jar.released = sim.t
	}

	function eyeOf() {
		return { x: player.x, y: player.y + T.eye, z: player.z }
	}
	function chestOf(jar) {
		return { x: jar.x, y: jar.y + 1.2, z: jar.z }
	}
	// How squarely you look at something: the cosine of its angle off the crosshair.
	function gazeAt(at, eye) {
		const flat = Math.cos(player.pitch)
		return (
			(-Math.sin(player.yaw) * flat * (at.x - eye.x) +
				Math.sin(player.pitch) * (at.y - eye.y) -
				Math.cos(player.yaw) * flat * (at.z - eye.z)) /
			distanceTo(at, eye)
		)
	}

	// Behind you, or behind a wall.
	function hidden(jar, cone = GAZE) {
		const eye = eyeOf()
		const him = chestOf(jar)
		return gazeAt(him, eye) < cone || blocked(eye, him)
	}

	// The nearest he can come to the middle of your view in one hop, clear of walls, of you and of
	// whoever waits his turn. Facing away from him takes two or three.
	function hopRound(jar) {
		const eye = eyeOf()
		const r = footprint(jar)
		const walls = [...(loan ? tall() : obstacles), { x: player.x, z: player.z, r: T.radius + 0.35 }]
		const waiting = zones.flatMap((z) => (z.remaining && z.bench?.seats) || [])
		const off = (at) => Math.acos(Math.max(-1, Math.min(1, gazeAt(chestOf(at), eye))))
		let best = null
		let least = off(jar) - 0.15 // no hop for less than this many radians
		for (let i = -11; i <= 12; i++)
			for (const room of ROUND.room) {
				const a = player.yaw + (i * Math.PI) / 12
				const to = { x: player.x - Math.sin(a) * room, y: jar.y, z: player.z - Math.cos(a) * room }
				const far = off(to) + 0.03 * distanceTo(jar, to)
				if (far >= least || !onFloor(to)) continue
				if (loan && !(loan.welcome(to, r) && roomy(to, r))) continue
				if (waiting.some(([x, z]) => Math.hypot(to.x - x, to.z - z) < ROUND.clear)) continue
				if (sweepObstacles(jar, to, r - 1e-5, walls) !== null) continue
				if (blocked(eye, chestOf(to))) continue
				best = to
				least = far
			}
		if (!best) return false
		const { lift, time } = loan ? SEEK : ROUND
		jar.hop = { at: sim.t, from: jar.x, to: best.x, fromZ: jar.z, toZ: best.z, lift, time }
		fact('leap', { jar: jar.index, x: jar.x, z: jar.z })
		return true
	}

	// An `opening` is his first throw, or as many as its `throws` says.
	const opens = (jar) => jar.shots < (jar.opening?.throws ?? 1)
	function startWindup(jar, live) {
		// Once the ball is yours nobody throws another. A Puffer still swells to show where it goes.
		if (ballHome && everHeld) {
			if (jar.holds && (jar.released === undefined || sim.t - jar.released > jar.holds + 1.3))
				jar.released = sim.t
			// A ball thrown at him while he was swollen finds him swollen still.
			else if (
				jar.holds &&
				sim.t - jar.released > jar.holds - 0.2 &&
				sim.t - jar.released < jar.holds + 0.15 &&
				balls.some((b) => b.owner === 'you' && !b.bounced && !b.gone)
			)
				jar.released = sim.t - jar.holds + 0.25
			jar.next = sim.t + 0.1
			return
		}
		// While you are learning she never throws at a full hand. Take your time and aim.
		if (learning && player.held !== null) {
			jar.unseen = undefined
			jar.cramped = false
			jar.next = sim.t + 0.1
			return
		}
		if (loan?.waits()) {
			jar.next = sim.t + 0.1
			return
		}
		// At the bells too, until you have won there. A throw that will pass you by and ring a bell she
		// only puts off a little, for you to see it.
		if (borrowed?.first && borrowed.realisedAt === null) {
			if (jar.hop) {
				jar.next = sim.t + 0.1
				return
			}
			if (hidden(jar, SEEK.cone)) {
				jar.unseen ??= sim.t
				const waited = sim.t - jar.unseen
				if (!harmless() || waited < SEEK.bell) {
					jar.next = sim.t + 0.1
					if (waited < SEEK.after) return
					jar.cramped = !hopRound(jar)
					if (!jar.cramped) {
						jar.unseen = undefined
						jar.next = sim.t + SEEK.time + ROUND.rest
					}
					return
				}
			}
			jar.unseen = undefined
			jar.cramped = false
		}
		// `seen` in a first fight: nobody throws from behind you, or from behind a wall.
		// In earnest he calls first, and then he does.
		if ((firstFight || earnest) && !sentries && jar.opening?.seen) {
			const warned = earnest && jar.cramped && sim.t - jar.calledAt >= earnest
			if (hidden(jar) && !warned) {
				jar.unseen ??= sim.t
				jar.next = sim.t + 0.1
				if (sim.t - jar.unseen >= ROUND.after) {
					// Gabán does not hop about. He stands with the ball over his head and calls until you look.
					if (jar.coat) {
						if (!jar.cramped || !(sim.t - jar.calledAt <= CALLS)) {
							jar.calledAt = sim.t
							fact('gaban', { act: 'taunt', jar: jar.index, x: jar.x, y: jar.y, z: jar.z })
						}
						jar.cramped = true
						return
					}
					jar.cramped = !hopRound(jar)
					if (!jar.cramped) {
						jar.unseen = sim.t
						jar.next = sim.t + ROUND.time + ROUND.rest
					}
				}
				return
			}
			jar.unseen = undefined
			if (earnest) jar.cramped = false
		}
		// Check sight even for a sentry set to fire at zero. Once the jar draws
		// breath a dash behind the reveal still sends its shot into the clay.
		if (sentries) {
			const mouth =
				jar.id === 'puffer' ? pufferLip(jar, full) : { x: jar.x, y: jar.y + jar.mouth, z: jar.z }
			const eye = { x: player.x, y: player.y + T.eye, z: player.z }
			const opening = jar.shots === 0 ? jar.opening : null
			// `above` lasts the whole fight: nobody lower than this is worth his ball.
			const above = jar.opening?.above ?? -Infinity
			// So does `seen`: he only draws breath for someone looking his way.
			// At close range the swollen Puffer's lip is well above the fish you can see.
			const unseen =
				jar.opening?.seen && gazeAt(jar.id === 'puffer' ? chestOf(jar) : mouth, eye) < GAZE
			// Finale sentries take turns even when two sight lines open together.
			if (
				unseen ||
				player.y < above - 1e-5 ||
				player.z > (opening?.z ?? Infinity) ||
				distanceTo(mouth, eye) > (opening?.range ?? 17) ||
				(herons && jars.some((other) => other.alive && other.windup > 0)) ||
				blocked(mouth, opening?.landing ?? eye)
			) {
				jar.next = sim.t + 0.1
				return
			}
		}
		// Round the potter's wheel she waits for a window to show you to her, and they take turns.
		// If you are looking elsewhere she leaps first, to land as the window comes round.
		if (wheel) {
			const mouth = { x: jar.x, y: jar.base + jar.hover + jar.mouth, z: jar.z }
			const eye = { x: player.x, y: player.y + T.eye, z: player.z }
			const sees = (at) => !blocked(mouth, at)
			const { lift, time, lasts } = WHEEL_CALL
			const busy =
				(jar.hop && sim.t >= jar.hop.at) || jars.some((other) => other.alive && other.windup > 0)
			const told = gazeAt(mouth, eye) >= GAZE || sim.t - jar.called < lasts
			if (!busy && !told) {
				wheel.set(sim.t + time)
				const soon = sees({ ...eye, ...wheel.ahead(player, time, track) })
				wheel.set(sim.t)
				if (soon) {
					jar.called = sim.t
					jar.hop = { at: sim.t, from: jar.x, to: jar.x, lift, time }
					jar.next = sim.t + time
					fact('leap', { jar: jar.index, x: jar.x, z: jar.z })
					return
				}
			}
			if (busy || !told || !sees(eye)) {
				jar.next = sim.t + 0.1
				return
			}
		}
		// `leaps`: he jumps up on the spot before each opening ball, so that you know who throws it. Nothing hurries him.
		if (jar.opening?.leaps && opens(jar)) {
			const { lift, time } = jar.opening.leaps
			if (jar.called === undefined) {
				jar.called = sim.t
				jar.hop = { at: sim.t, from: jar.x, to: jar.x, lift, time }
				fact('leap', { jar: jar.index, x: jar.x, z: jar.z })
			}
			if (sim.t < jar.called + time - 1e-9) {
				jar.next = jar.called + time
				return
			}
		}
		// Spend only the part still ahead of us. The next interval starts at release.
		jar.windup = jar.next + T.windup - sim.t
		// A pot may keep a pause of its own, `every`. Gabán counts his in gaban.js. Draw the number anyway.
		const drawn = T.every[0] + random() * (T.every[1] - T.every[0])
		const pause = jar.coat ? drawn : (jar.every ?? drawn)
		// `haste`: each Snapper or Heron that has fallen shortens the pots' pause by this share too.
		const fallen = foes.reduce((n, [, actors]) => n + actors.filter((a) => !standing(a)).length, 0)
		const haste = (encounter.haste ?? 1) ** fallen
		jar.next = sim.t + jar.windup + pause * haste * T.spite ** Math.min(2, jars.length - live)
		if (jar.windup > 1e-9) fact('windup', { jar: jar.index })
		else releaseJarShot(jar)
	}

	// Some jars drew breath before the opening frame. At zero the ball is already
	// at the mouth, in the first frame of play, the editor and the replay alike.
	if (!range) gaban.relieve(jars, sim.t) // with nobody before him he has nobody to wait for
	for (const jar of jars) {
		if (jar.next < 0) startWindup(jar, jars.length)
		else if (jar.step?.rest != null && !jar.aside) planHop(jar, jar.step.rest)
	}

	const ground = { architecture, obstacles, bounds: navigation.bounds, onFloor }

	function spawnFoe(
		{
			preset,
			x,
			y = 0,
			z,
			shotDelay = T.zoneShotDelay,
			leap,
			drop,
			opening,
			holds,
			put,
			pace,
			hunter,
		},
		zoneIndex,
	) {
		const readyAt = sim.t + shotDelay
		let actor
		if (walkers[preset]) {
			actor = groups[preset].add({ x, y, z })
			actor.readyAt = readyAt
			// `hunter`, on a Heron's zone: his `pace` in m/s, the seconds his bill stays `pinned`, and his
			// miss chips no ball loose while a pot still throws. `tracks`: see `hunt` in heron.js.
			if (hunter) Object.assign(actor, hunter, { hunter: true })
			if (pace) actor.pace = pace // m/s, for a Heron in more of a hurry than the causeway flock
			// `shadows`: his shadow runs ahead of every strike, into the view of someone he is behind.
			if (encounter.shadows) actor.shadow = true
			// `lowSun`: so does the whole of him, drawn out by a sun at your back.
			if (encounter.lowSun) actor.casts = true
			if (encounter.gapes) actor.cameAt = sim.t
		} else {
			actor = makeShooter({ preset, x, y, z, fireAt: readyAt, opening, holds, put }, jars.length)
			jars.push(actor)
		}
		if (range) return
		arrive(actor, zoneIndex, leap, drop)
		// A short delay spends part of the windup offstage. Zero fires on this frame.
		if (!walkers[preset] && actor.next <= sim.t)
			startWindup(actor, jars.filter((j) => j.alive).length)
	}

	function arrive(actor, zoneIndex, leap, drop) {
		const { x, y = 0, z } = actor
		actor.zoneIndex = zoneIndex
		fact('arrive', { zoneIndex, jar: actor.index, x, y, z })
		// `leap` sends her up once, high enough to be seen over a wall. She throws only after she lands.
		if (leap) {
			actor.hop = { at: sim.t + 0.15, from: x, to: x, ...leap }
			actor.next = Math.max(actor.next, actor.hop.at + leap.time)
		}
		// `drop` brings him down from above, so that you see him land.
		if (drop) {
			actor.hop = { at: sim.t - drop.time / 2, from: x, to: x, ...drop }
			stepHop(actor)
		}
	}

	// Heltborg's roof. Give the same sentry a new post, not a fresh pot or a fresh life.
	function rallySentry(zone) {
		zone.next = Infinity
		const jar = jars.find((j) => j.alive)
		if (!jar) return
		const post = { ...zone, preset: jar.preset }
		// Try each quarter of the ring. Favour the one in view, with room for a throw.
		const angle = zone.random() * Math.PI * 2
		let point,
			best = -Infinity
		for (let i = 0; i < 4; i++) {
			const spot = findArrival(post, ground, sim, angle + (i * Math.PI) / 2)
			if (!spot) continue
			const distance = Math.hypot(spot.x - player.x, spot.z - player.z)
			const score =
				gazeAt(chestOf({ ...spot, y: zone.y }), eyeOf()) + Math.min(1, distance / T.melee)
			if (score > best) {
				best = score
				point = spot
			}
		}
		if (!point) {
			zone.next = sim.t + zone.rally.delay
			return
		}
		const { x, z } = point
		Object.assign(jar, {
			x,
			z,
			y: zone.y,
			base: zone.y,
			home: x,
			yaw: Math.atan2(player.x - x, player.z - z),
			opening: { seen: true, above: zone.y - T.height },
			windup: 0,
			next: sim.t + T.zoneShotDelay,
		})
		arrive(jar, zone.index, null, zone.rally.drop)
	}

	// Pending enemies have no body, target or replay index. Give each zone its own
	// random stream so a blocked arrival cannot change the other zones' cadence.
	function spawnArrivals() {
		for (const zone of zones) {
			if (sim.t + 1e-9 < zone.next) continue
			if (zone.rally && !zone.remaining) {
				rallySentry(zone)
				continue
			}
			if (ballHome && everHeld && player.held === null) continue
			// `clear`: nobody arrives within so many metres of you unless you are looking that way.
			if (
				zone.clear &&
				Math.hypot(zone.x - player.x, zone.z - player.z) < zone.clear &&
				!inView(zone)
			)
				continue
			// `put`: at the very middle of the zone, or as near as there is room.
			const angle = zone.put ? undefined : zone.random() * Math.PI * 2
			// One who `gapes` comes though you stand beside his seat: he bumps you out of the way.
			const cast = encounter.gapes ? { ...sim, player: { x: 1e3, z: 1e3 } } : sim
			const point = findArrival(zone, ground, cast, angle)
			if (!point) {
				zone.next = sim.t + 0.1
				continue
			}
			spawnFoe({ ...zone, ...point }, zone.index)
			zone.remaining--
			zone.next = zone.remaining && !zone.waitForDefeat ? sim.t + zone.interval : Infinity
		}
	}
	// Practice keeps a stationary target at the centre when it fits, never a live wave.
	if (range) {
		for (const zone of rings) {
			if (!walkers[zone.preset] && !encounter.herons && encounter.jars.length) continue
			const point = findArrival(zone, ground, sim)
			if (point) spawnFoe({ ...zone, ...point })
		}
	} else spawnArrivals()

	function stepJars(dt) {
		const live = jars.filter((j) => j.alive).length
		const drawn = floors?.draws(player)
		for (const jar of jars) {
			if (!jar.alive && jar.yields !== undefined && !sim.over) gaban.yield(jar, sim.t, zones[0])
			if (!jar.alive) continue
			if (drawn && jar.id === 'botijo' && jar.windup <= 0) jar.next = Math.min(jar.next, sim.t)
			stepHop(jar)
			if (jar.coat && jar.opening?.pair) jar.coat.pair = true // he holds up both
			// `hugs: "hurt"`: he throws until your first ball has struck his belly, and only then comes out.
			const alone = jar.hugs && live === 1 && (jar.hugs !== 'hurt' || jar.cracked)
			if (jar.coat && !sim.over && gaban.step(jar, sim.t, dt, alone)) {
				const at = { x: jar.x, y: jar.y + jar.mouth * 0.8, z: jar.z }
				fact('knock', {
					...at,
					shooter: at,
					ground: Math.max(0, architecture?.floor(player.x, player.y + 0.01, player.z) ?? 0),
				})
				endRound('lost')
			}
			// `pair`: a second ball hard on the first. One glove can't take both, so you must step aside.
			if (jar.second !== undefined && sim.t + 1e-9 >= jar.second) {
				jar.second = undefined
				if (jar.coat.mode !== 'hurt') {
					throwFrom(jar)
					jar.coat.shots = jar.shots
				}
			}
			const landing = jar.shots === 0 && jar.opening?.landing
			jar.yaw = landing ? Math.atan2(landing.x - jar.x, landing.z - jar.z) : gaban.yaw(jar, sim.t)
			if (jar.windup > 0 && firstFight?.rolls && player.held !== null) {
				// You have a ball after all. He swallows his again: one at a time, while you are learning.
				jar.windup += 2 * dt
				if (jar.windup >= T.windup) jar.windup = 0
				jar.next = sim.t + 0.1
			} else if (jar.windup > 0) {
				jar.windup -= dt
				// You looked away as she drew breath, so she lets it out again.
				if (jar.windup <= 1e-9 && borrowed?.first && hidden(jar, SEEK.cone) && !harmless()) {
					jar.windup = 0
					jar.next = sim.t + 0.1
				} else if (jar.windup <= 1e-9) releaseJarShot(jar)
			} else if (sim.t + 1e-9 >= jar.next) startWindup(jar, live)
		}
	}

	function flyBall(ball, dt) {
		const g = ball.bounced ? T.ballGravity : ball.gravity
		// Use the midpoint velocity for a throw; shotContact completes the other half.
		ball.vy -= g * dt * (ball.owner === 'you' && !ball.bounced && !sim.over ? 0.5 : 1)
		ball.x += ball.vx * dt
		ball.y += ball.vy * dt
		ball.z += ball.vz * dt
	}

	function touchesPlayer(ball) {
		const cy = Math.max(player.y + 0.1, Math.min(player.y + T.height, ball.y))
		return Math.hypot(ball.x - player.x, ball.y - cy, ball.z - player.z) < T.radius + T.ballRadius
	}

	// flyBall has already advanced both balls when we test for an interception.
	const rewind = (ball, dt) => ({
		x: ball.x - dt * ball.vx,
		y: ball.y - dt * ball.vy,
		z: ball.z - dt * ball.vz,
	})

	// Only one incoming shot: the one in sight nearest the reticle. Trace a copy with the same
	// gravity and contacts as a real shot, never showing a continuation through the player or cover.
	sim.arc = () => {
		const f = forwardOf(player.yaw, player.pitch)
		const shots = []
		for (const ball of balls) {
			if (ball.owner !== 'jar' || ball.bounced) continue
			const dx = ball.x - player.x,
				dy = ball.y - (player.y + T.eye),
				dz = ball.z - player.z
			if (dx * ball.vx + dz * ball.vz >= 0) continue
			const aim = (dx * f.x + dy * f.y + dz * f.z) / Math.hypot(dx, dy, dz)
			if (aim > 0.55) shots.push({ ball, aim })
		}
		shots.sort((a, b) => b.aim - a.aim)
		// Dots behind cover help nobody: favour a ball in sight. A fresh shot may still be
		// inside its own jar. With none in sight, keep the nearest so a lob can clear the wall.
		const eye = { x: player.x, y: player.y + T.eye, z: player.z }
		const seen =
			shots.length > 1 &&
			shots.find(
				({ ball }) => ball.from != null && jars[ball.from] && !screened(eye, ball, jars[ball.from]),
			)
		const incoming = (seen || shots[0])?.ball
		const dots = []
		if (!incoming) return dots
		const next = { ...incoming }
		for (let i = 1; i <= T.arcDots * 9; i++) {
			flyBall(next, 1 / 120)
			if (
				next.y <= T.ballRadius ||
				touchesPlayer(next) ||
				stoneHit(rewind(next, 1 / 120), next, T.ballRadius)
			)
				break
			if (i % 9 === 0) dots.push({ x: next.x, y: next.y, z: next.z })
		}
		return dots
	}

	// At the bells: where her next ball is going, as things stand, and once it is
	// in the air, the rest of its way. `bell` is the one it will ring.
	sim.sight = () => {
		if (!borrowed || sim.over || borrowed.realisedAt !== null || loan.waits()) return null
		const [jar] = jars
		let next = balls.find((ball) => ball.owner === 'jar' && !ball.bounced && !ball.gone)
		if (next) next = { ...next }
		else {
			if (jar.hop) return null
			const { x, y, z } = releasePoint(jar)
			const time = Math.max(
				loan.aloft(jar) ?? 0.001,
				Math.hypot(player.x - x, player.z - z) / T.ballSpeed,
			)
			const gravity = T.ballGravity * loan.loft(jar)
			const ty = player.y + loan.height
			const vy = (ty - y + 0.5 * gravity * time * time) / time
			next = {
				owner: 'jar',
				gravity,
				x,
				y,
				z,
				vx: (player.x - x) / time,
				vy,
				vz: (player.z - z) / time,
			}
		}
		const path = [{ x: next.x, y: next.y, z: next.z }]
		for (let i = 0; i < 240; i++) {
			flyBall(next, 1 / 120)
			const hit = stoneHit(rewind(next, 1 / 120), next, T.ballRadius)
			if (hit || touchesPlayer(next)) return { path, bell: hit?.target, blocked: !!hit }
			path.push({ x: next.x, y: next.y, z: next.z })
		}
		return { path }
	}

	// Sweep the two balls against each other over the straight step just taken by flyBall().
	// The first root is the instant their centres get within one diameter.
	function contactTime(a, b, dt) {
		const vx = a.vx - b.vx,
			vy = a.vy - b.vy,
			vz = a.vz - b.vz
		const x = a.x - b.x - vx * dt,
			y = a.y - b.y - vy * dt,
			z = a.z - b.z - vz * dt
		const gap = x * x + y * y + z * z - (2 * T.ballRadius) ** 2
		if (gap <= 0) return 0
		const closing = -(x * vx + y * vy + z * vz)
		if (closing <= 0) return Infinity
		const speed2 = vx * vx + vy * vy + vz * vz
		const disc = closing * closing - speed2 * gap
		return disc < 0 ? Infinity : (closing - Math.sqrt(disc)) / speed2
	}

	function interceptShots(dt) {
		const hits = []
		for (const shot of balls) {
			if (shot.owner !== 'you' || shot.bounced) continue
			for (const incoming of balls) {
				if (incoming.owner !== 'jar' || incoming.bounced) continue
				const t = contactTime(shot, incoming, dt)
				if (t <= dt) hits.push({ shot, incoming, t })
			}
		}
		// A shot can only break the first orb it meets. Resolve before either can hit a body.
		for (const { shot, incoming, t } of hits.sort((a, b) => a.t - b.t)) {
			if (shot.gone || incoming.gone) continue
			const a = rewind(shot, dt - t),
				b = rewind(incoming, dt - t)
			if (
				Math.min(a.y, b.y) <= T.ballRadius ||
				stoneHit(rewind(shot, dt), a, T.ballRadius, true, leaving(shot)) ||
				stoneHit(rewind(incoming, dt), b, T.ballRadius)
			)
				continue
			shot.gone = incoming.gone = true
			fact('pop', {
				ball: shot.id,
				incoming: incoming.id,
				x: (a.x + b.x) / 2,
				y: (a.y + b.y) / 2,
				z: (a.z + b.z) / 2,
			})
		}
	}

	// Only after a knockout: send the same ball back across a clear patch of paving.
	// Leave room for the second hop, even if a jar or the cliff is right behind it.
	function reboundBall(ball) {
		const bearing = Math.atan2(ball.x - player.x, ball.z - player.z)
		let angle = bearing,
			room = 0
		for (const turn of [0.32, -0.32, 0.84, -0.84, 1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI]) {
			const a = bearing + turn
			let d = 0.25
			for (; d < 2.8; d += 0.2) {
				const p = { x: player.x + Math.sin(a) * d, z: player.z + Math.cos(a) * d }
				if (
					!onFloor(p) ||
					obstacles.some(
						(o) =>
							(!architecture || (player.y < o.height && player.y + T.eye > (o.bottom ?? 0))) &&
							sideContact(p, o, T.ballRadius),
					) ||
					jars.some((j) => j.alive && Math.hypot(j.x - p.x, j.z - p.z) < j.r + T.ballRadius)
				)
					break
			}
			if (d > room) {
				angle = a
				room = d
			}
			if (room >= 2.8) break
		}
		const distance = Math.min(1.7, room * 0.6)
		const x = player.x + Math.sin(angle) * distance,
			z = player.z + Math.cos(angle) * distance
		const ground = Math.max(0, architecture?.floor(player.x, player.y + 0.01, player.z) ?? 0)
		// The bearing back along the shot, before the rebound overwrites its course.
		const source = Math.atan2(-ball.vx, -ball.vz)
		fact('knock', {
			ball: ball.id,
			jar: ball.from,
			...(ball.shooter && { shooter: ball.shooter }),
			x: ball.x,
			y: ball.y,
			z: ball.z,
			angle,
			source,
			ground,
		})
		ball.vx = (x - ball.x) / T.rebound
		ball.vz = (z - ball.z) / T.rebound
		ball.vy = (ground + T.ballRadius - ball.y) / T.rebound + 0.5 * T.ballGravity * T.rebound
		ball.bounced = true
		ball.skipped = false
		endRound('lost')
	}

	const crouchAt = (jar, t = sim.t) =>
		jar.hop ? Math.max(0, 1 - Math.abs(jar.hop.at - t) / 0.12) : 0

	// Sweep the reticle (radius zero) and thrown orbs against the same two spheres.
	function pufferHit(a, b, jar, radius) {
		const pose = pufferPose(windupAt(jar))
		return roundHit(
			a,
			b,
			radius,
			[along(jar, up, pose.center), pose.radius, pose.puff >= precisionZones.puff],
			[pufferLip(jar, pose), precisionZones.lipRadius, true],
		)
	}

	function roundHit(a, b, radius, body, mouth) {
		const d = delta(a, b)
		const length2 = dot(d, d)
		let hit = null
		function sphere([center, r, precision = false]) {
			const m = delta(center, a)
			const gap = dot(m, m) - (r + radius) ** 2
			let time = 0
			if (gap > 0) {
				const approach = -dot(m, d)
				const disc = approach ** 2 - length2 * gap
				if (approach <= 0 || disc < 0) return
				time = (approach - Math.sqrt(disc)) / length2
				if (time > 1 || (hit && time > hit.time)) return
			}
			const v = along(m, d, time)
			const size = Math.hypot(v.x, v.y, v.z)
			const normal = size ? { x: v.x / size, y: v.y / size, z: v.z / size } : up
			hit = { time, normal, point: along(center, normal, r), precision }
		}
		sphere(body)
		if (mouth) sphere(mouth)
		return hit
	}

	// Distance to the nearest point of the turned clay, measured in the plane
	// through the jar's tilted axis and the orb. Use the same profile as the mesh.
	function jarHit(a, b, jar, radius) {
		if (jar.id === 'puffer') return pufferHit(a, b, jar, radius)
		const start = crossing(
			a,
			b,
			{ x: jar.x, z: jar.z, r: 1.55, height: jar.y + 3 },
			radius,
			jar.y - 0.35,
		)
		if (start === null) return null
		const d = delta(a, b),
			length = Math.hypot(d.x, d.y, d.z)
		if (!length) return null
		const pose = jarPose(windupAt(jar), crouchAt(jar), jar.id)
		const w = jar.scale * pose.width,
			h = jar.scale * pose.height
		const sy = Math.sin(jar.yaw),
			cy = Math.cos(jar.yaw)
		const st = Math.sin(pose.tilt),
			ct = Math.cos(pose.tilt)
		const axis = { x: sy * st, y: ct, z: cy * st }
		const profile = T.profiles[jar.id]
		const spout = T.spout
		const lip =
			jar.id === 'botijo' &&
			along(
				along(along(jar, axis, h * spout.y), { x: cy, y: 0, z: -sy }, w * spout.x),
				{ x: sy * ct, y: -st, z: cy * ct },
				w * spout.z,
			)
		// March by the clearance, not a fixed step: a thin lip cannot be skipped.
		let time = start
		for (let i = 0; i < 36 && time <= 1; i++) {
			const p = along(a, d, time),
				offset = delta(jar, p)
			const y = dot(offset, axis),
				radial = along(offset, axis, -y)
			const r = Math.hypot(radial.x, radial.y, radial.z)
			let gap = Infinity,
				dr = 0,
				dy = 0,
				precision = false
			let x0 = 0,
				y0 = 0
			const top = profile.at(-1)[1]
			for (let j = 1; j <= profile.length; j++) {
				// The white lip is a short cylinder over the final two lathe rings.
				const rim = j >= profile.length - 2
				const x1 = (j === profile.length ? 0 : rim ? profile.at(-2)[0] : profile[j][0]) * w
				const y1 =
					(rim
						? top + (j === profile.length - 2 ? precisionZones.rimLow : precisionZones.rimHigh)
						: profile[j][1]) * h
				const dx = x1 - x0,
					dh = y1 - y0
				const k = Math.max(0, Math.min(1, ((r - x0) * dx + (y - y0) * dh) / (dx * dx + dh * dh)))
				const rx = r - x0 - k * dx,
					ry = y - y0 - k * dh
				const dist = Math.hypot(rx, ry)
				if (dist < gap) {
					gap = dist
					dr = rx
					dy = ry
					precision = j >= profile.length - 1
				}
				x0 = x1
				y0 = y1
			}
			const spoutDistance = lip ? distanceTo(lip, p) : Infinity
			const spoutHit = spoutDistance - w * spout.radius < gap
			if (spoutHit) gap = spoutDistance - w * spout.radius
			if (gap <= radius + 1e-5) {
				const v = spoutHit
					? delta(lip, p)
					: along({ x: axis.x * dy, y: axis.y * dy, z: axis.z * dy }, radial, dr / (r || 1))
				const size = Math.hypot(v.x, v.y, v.z)
				const n =
					size > 1e-9
						? { x: v.x / size, y: v.y / size, z: v.z / size }
						: { x: -d.x / length, y: -d.y / length, z: -d.z / length }
				return { time, normal: n, point: along(p, n, -gap), precision: precision || spoutHit }
			}
			time += (gap - radius) / length
		}
		return null
	}

	// Compare actual first contact to the frozen sight line at the same camera depth.
	function markRangeHit(ball, { point, normal, precision = false }) {
		const { eye, f } = ball.sight
		const aim = along(eye, f, dot(delta(eye, point), f))
		fact('mark', { ball: ball.id, ...point, normal, aim, precision })
		ball.gone = true
	}

	// One throw rings a bell once, however often the ball drops back on it: a second blow would shut the
	// door the first one opened. Throwing the ball again clears `rung`.
	function touchBell(ball, index, normal) {
		const rung = (ball.rung ??= new Set())
		if (rung.has(index)) return
		rung.add(index)
		// The contact normal points out towards the ball, even after a bank shot.
		const recoil =
			normal.x || normal.z ? Math.atan2(-normal.x, -normal.z) : Math.atan2(ball.vx, ball.vz)
		devices.strike(index, sim.t, fact, recoil)
	}

	function bounceShot(ball, hit) {
		const { point, normal } = hit
		if (firstFight && ball.owner === 'you' && !ball.bounced && !ball.toss)
			for (const jar of jars) if (jar.coat && jar.alive) gaban.wide(jar, sim.t)
		// At arm’s length the socket can be hit before the first flight step.
		if (nido && hit.socket !== undefined && !sim.over && nido.gulp(ball)) return
		// Both a direct throw and a bank shot can settle. A second ball bounces off the occupied seat.
		if (
			hit.socket !== undefined &&
			ball.owner === 'you' &&
			!sim.over &&
			devices.seat(hit.socket, fact)
		) {
			ball.gone = true
			return
		}
		if (hit.target !== undefined) touchBell(ball, hit.target, normal)
		const heading = Math.atan2(ball.vx, ball.vz)
		// How hard it struck, for the ear only: speed along the normal, before the rebound.
		const speed = -Math.min(0, ball.vx * normal.x + ball.vy * normal.y + ball.vz * normal.z)
		Object.assign(ball, along(point, normal, T.ballRadius + 1e-5))
		// Marks and replays still want these from a pot; the tag only tells the ear to leave the stone out.
		const clay = hit.pot && { pot: hit.pot.id }
		// Only stone takes a mark, so only stone tells which way it faces. A lever or a full socket doesn't.
		const face = hit.stone && !hit.stone.turns && { normal, door: devices.doorOf(hit.stone) }
		if (normal.y !== 1 && normal.y !== -1 && hit.target === undefined && speed > 2)
			fact('wall', { ball: ball.id, ...point, speed, ...clay, ...face })
		// Soft clay, told apart from stone: which pot, where on it, and how hard.
		if (hit.pot && speed > 2)
			fact('pot', {
				pot: hit.pot.id,
				part: hit.precision ? 'neck' : 'belly',
				ball: ball.id,
				...point,
				normal,
				speed,
				fired: hit.pot.fired === true,
			})
		// Where the wake turns its corner. A ball chattering along the floor hasn't turned one.
		if (normal.y !== 1 || Math.abs(ball.vy) > 1.2) ball.turnedAt = sim.t
		if (normal.y === 1) {
			if (Math.abs(ball.vy) > 1.2)
				fact('bounce', { ball: ball.id, ...point, hard: !ball.bounced, speed, ...clay })
			ball.vy = Math.abs(ball.vy) * T.bounce
			if (floors && (architecture || !hit.stone)) floors.land(ball, point)
			else {
				ball.vx *= 0.75
				ball.vz *= 0.75
			}
		} else if (normal.y === -1) ball.vy = -Math.abs(ball.vy) * T.bounce
		else {
			const into = Math.min(0, ball.vx * normal.x + ball.vy * normal.y + ball.vz * normal.z)
			ball.vx -= 1.6 * into * normal.x
			ball.vy -= 1.6 * into * normal.y
			ball.vz -= 1.6 * into * normal.z
		}
		// `skipped`: since it left your hand it has touched nothing but paving, or only brushed one wall
		// on its way. Only the World's first meetings read it: a low throw that skips once, or shaves a
		// corner, is still a throw at whoever it reaches.
		const turned = Math.atan2(ball.vx, ball.vz) - heading
		const brushed =
			normal.y === 0 &&
			!ball.bounced &&
			Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))) < BRUSH
		ball.skipped = brushed || (normal.y === 1 && (!ball.bounced || ball.skipped === true))
		// Which way it was going as it left the paving: whatever knocks it afterwards changes that.
		if (ball.skipped) ball.skipTo = Math.atan2(ball.vx, ball.vz)
		ball.bounced = true
	}

	function leaving(ball) {
		return !ball.bounced && !ball.toss && sim.t - ball.release?.at < T.throwReach
			? ball.release
			: null
	}

	function shotContact(ball, dt) {
		const { hit, passage } = throwHit(rewind(ball, dt), ball, T.ballRadius, leaving(ball))
		if (passage) carryBall(ball, passage)
		if (!hit && !ball.bounced) ball.vy -= ball.gravity * dt * 0.5
		return hit
	}

	function shotStep(ball, dt) {
		const hit = shotContact(ball, dt)
		if (hit) return landShot(ball, hit)
		if (ball.y < ballLimit || (range && sim.t - ball.sight.at > 3.5)) ball.gone = true
	}

	// How the blow landed, for the eye and ear only: which way it drove, and how squarely.
	function impact(normal, vx, vy, vz) {
		const speed = Math.hypot(vx, vy, vz) || 1
		const push = { x: vx / speed, y: vy / speed, z: vz / speed }
		return { push, square: Math.max(0, -dot(normal, push)) }
	}

	function landShot(ball, hit) {
		if (range) return markRangeHit(ball, hit)
		if (!hit.jar && !hit.foe) return bounceShot(ball, hit)
		const { point: contact, precision, jar, foe } = hit
		if (jar && loan) return loan.gulp(jar, ball)
		const blow = impact(hit.normal, ball.vx, ball.vy, ball.vz)
		Object.assign(ball, along(contact, hit.normal, T.ballRadius))
		ball.vx *= -0.25
		ball.vz *= -0.25
		ball.vy = 3
		ball.bounced = true
		ball.skipped = false
		ball.turnedAt = sim.t
		if (foe && foe === king) {
			fact('pop', { ball: ball.id, precision: false, ...contact, ...blow, creature: 'king' })
			court.hit(sim.t)
			return
		}
		if (foe) {
			// A body blow only staggers a foe that can be hurt; the next one drops it.
			const isAlfil = !!alfils?.includes(foe)
			const creature = isAlfil ? 'gaban' : herons?.includes(foe) ? 'heron' : 'snapper'
			const staggered = foe.hurt === false && !precision && foe.dizzyAt == null
			if (ball.tooth) ball.gone = true // it goes to splinters on him
			fact('pop', {
				ball: ball.id,
				precision,
				...contact,
				...blow,
				staggered,
				creature,
				...(ball.tooth && { tooth: true }),
			})
			if (staggered) {
				foe.hurt = true
				foe.blow = { t: sim.t, ...contact, ...blow }
				if (isAlfil) {
					foe.mode = 'stagger'
					foe.since = sim.t
					foe.staggerAt = sim.t
					foe.attackAt = null
					return
				}
				// `crossfire.stops`: struck by a pot of his own side, he lets go a bite or strike he was
				// still drawing back for, and turns on her for a moment.
				const pot = encounter.crossfire?.stops && ball.owner === 'jar' && jars[ball.from]
				if (pot) foe.glare = { until: sim.t + T.glare, x: pot.x, z: pot.z }
				// In a first meeting a ball in the face stops the bite he had begun.
				if (ballHome && foe.attackAt !== undefined) {
					foe.attackAt = null
					foe.sliding = undefined
					foe.readyAt = sim.t + 1.2
				}
				return
			}
			if (isAlfil) foe.headshot = !!precision
			foe.downAt = sim.t
			defeat(foe)
			return
		}
		strikeJar(jar, contact, blow, precision, ball)
	}

	function strikeJar(jar, contact, blow, precision, ball) {
		// Where on the pot it landed: round from its face, and up from its foot in its own size.
		blow.turn = Math.atan2(contact.x - jar.x, contact.z - jar.z) - jar.yaw
		blow.rise = (contact.y - jar.y) / jar.scale
		if (!jar.alive) return sim.over ? undefined : gaban.missed(jar, sim.t)
		if (jar.coat && !(keepaway || gaban).struck(jar, ball, sim.t)) return
		if (!keepaway && (!precision || jar.coat) && !jar.cracked) {
			jar.cracked = true
			fact('crack', { jar: jar.index, ball: ball.id, ...contact, ...blow })
			if (firstFight) {
				jar.dazedAt = sim.t
				jar.windup = 0
				jar.next = sim.t + T.firstFight.daze
			}
			return
		}
		jar.alive = false
		jar.windup = jar.id === 'puffer' ? windupAt(jar) : 0
		fact('shatter', {
			jar: jar.index,
			x: jar.x,
			y: jar.y,
			z: jar.z,
			...(ball ? { ball: ball.id } : { speared: true }),
			precision: precision && !jar.coat,
			...(jar.id === 'puffer' ? { puff: pufferPose(jar.windup).puff } : {}),
			contact,
			...blow,
		})
		defeat(jar)
	}

	// Beside your line to the beaten one, never on it: wherever you stand, you see them both.
	function clearOf(jar, enemy) {
		const along = (jar.z - player.z) / (enemy.z - player.z)
		if (!(along > 0.15 && along < 1)) return jar.x
		const line = player.x + (enemy.x - player.x) * along
		const near = jar.x > line ? 1 : -1
		const spots = [near, -near].map((side) => line + side * jar.beside)
		return spots.find((x) => onFloor({ x, z: jar.z })) ?? jar.x
	}

	function defeat(enemy) {
		gaban.relieve(jars, sim.t)
		const zone = zones[enemy.zoneIndex]
		if (zone?.waitForDefeat && zone.remaining) zone.next = sim.t + zone.interval
		else if (zone?.rally && jars.some((j) => j.alive)) zone.next = sim.t + zone.rally.delay
		if (!zone && jars.every((j) => !j.alive || j.zoneIndex !== undefined))
			for (const z of zones)
				if (z.afterJars && z.next === Infinity && z.remaining) z.next = sim.t + z.firstAt
		for (const z of zones) {
			if (z.after === undefined || z.next !== Infinity || !z.remaining) continue
			const from = (actor) => actor.zoneIndex === z.after
			if (
				!zones[z.after].remaining &&
				!jars.some((j) => j.alive && from(j)) &&
				!foes.some(([, actors]) => actors.some((a) => standing(a) && from(a)))
			)
				z.next = sim.t + z.firstAt
		}
		if (foes.some(([, actors]) => actors.some(standing))) return false
		if (jars.some((j) => j.alive && !j.aside) || zones.some((z) => z.remaining)) return false
		for (const jar of jars) if (jar.yields !== undefined) jar.coat.doneAt = sim.t
		// His sitting down shakes the floor, and bounces whoever only watched back into your view.
		for (const jar of jars)
			if (jar.alive)
				jar.hop = { at: sim.t + 0.04, from: jar.x, to: clearOf(jar, enemy), lift: 0.8, time: 0.32 }
		endRound('won')
		return true
	}

	// Past your reach or on the paving: the one who spat it can see that it missed, and on
	// which side of you. Nothing in the rules depends on this.
	function tellMiss(ball) {
		const hand = sim.hand()
		if (!ball.bounced && (approaching(ball, hand) || distanceTo(ball, hand) <= T.reach)) return
		ball.missed = true
		const shooter = jars[ball.from]
		if (!shooter) return
		const { yaw } = shooter
		const across = (ball.x - player.x) * Math.cos(yaw) - (ball.z - player.z) * Math.sin(yaw)
		const { x, y, z } = ball
		fact('miss', { jar: ball.from, ball: ball.id, x, y, z, side: Math.sign(across) || 1 })
	}

	function stepBalls(dt) {
		for (const ball of balls)
			if (ball.owner !== 'held' && !ball.lies && ball.id !== sim.flyer?.ball) flyBall(ball, dt)
		if (!range && !sim.over && balls.length > 1) interceptShots(dt)
		for (const ball of balls) {
			if (ball.gone || ball.owner === 'held' || ball.id === sim.flyer?.ball) continue
			if (ball.lies) {
				const near = Math.hypot(ball.x - player.x, ball.z - player.z) < snapperTeeth.underfoot
				const ground = ball.y - T.ballRadius
				if (near && Math.abs(player.y - ground) < 1 && player.held === null && !sim.over)
					catchBall(ball)
				continue
			}
			if (ball.owner === 'you' && !ball.bounced && !sim.over) {
				shotStep(ball, dt)
				continue
			}
			let hit =
				encounter.ballPassage && ball.owner === 'you'
					? shotContact(ball, dt)
					: stoneHit(rewind(ball, dt), ball, T.ballRadius, ball.owner === 'you')
			// `crossfire`: a pot's ball strikes whoever of her own side walks into it, as yours would.
			if (encounter.crossfire && ball.owner === 'jar' && !ball.bounced && !sim.over) {
				hit = foeHit(rewind(ball, dt), ball, T.ballRadius, hit)
				if (hit?.foe) {
					landShot(ball, hit)
					continue
				}
			}
			if (hit) {
				// Her lob comes down so steeply that it can land before your late press runs out. It still hit you.
				if (borrowed?.realisedAt === null && ball.touchedAt !== undefined && !sim.over) {
					reboundBall(ball)
					continue
				}
				bounceShot(ball, hit)
				if (ball.tooth) settleTooth(ball, hit)
				if (ball.gone || ball.lies) continue
			} else if (ball.y < ballLimit) {
				ball.gone = true
				continue
			}
			// A pass is for hands, not heads. Only a drive knocks you out.
			if (ball.receiver != null && !ball.bounced) continue
			if (ball.owner === 'jar' && !ball.missed && !sim.over) tellMiss(ball)
			const carried = currents?.step(ball, dt, T.ballGravity)
			if (loan && ball.bounced && !sim.over) {
				ball.gone = true // it bursts
				continue
			}
			if (ball.bounced) {
				if (!carried && !ball.tooth) ball.rest += dt
				// On the walk, count quiet time on the paving, not a bank shot's flight.
				// Use the same clock that fetch and the current hold back. Keep the usual
				// limit for lost balls and replies that set their own time of arrival.
				let spent = ball.rest > T.linger
				if (encounter.settledReturn && ball.owner === 'you') {
					if (carried || Math.hypot(ball.vx, ball.vy, ball.vz) > 0.5 || ball.rest <= dt)
						ball.settledAt = null
					else if (hit?.normal.y === 1) {
						ball.settledAt ??= ball.rest
						if (ball.rest - ball.settledAt >= encounter.settledReturn) spent = true
					}
				}
				if (spent) {
					ball.gone = true
					// Only a ball spent on the paving, never one called back to the glove.
					if (!one && !range && !ballHome && !sim.over && jars.length) {
						const { x, y, z } = ball
						const floor = hit?.normal.y === 1 ? hit.point.y : (architecture?.floor(x, y, z) ?? 0)
						if (Math.abs(y - T.ballRadius - floor) < 0.01)
							fact('spent', { ball: ball.id, x, y: floor, z })
					}
				}
			}
			if (sim.over || borrowed?.realisedAt != null) continue
			if (
				firstFight?.rolls &&
				ball.owner === 'you' &&
				ball.bounced &&
				!ball.gone &&
				player.held === null &&
				!balls.some((b) => b.owner === 'jar' && !b.gone && !b.bounced) &&
				distanceTo(ball, sim.hand()) < firstFight.rolls
			) {
				catchBall(ball)
				continue
			}
			const unawares = ball.blind && gazeAt(ball, eyeOf()) < SEEK.cone
			if (ball.owner === 'jar' && !ball.bounced && !unawares && touchesPlayer(ball)) {
				if (previewWaves) {
					// Retain the contact for one sample, then retire the shot. Later waves
					// still have a target, but the timeline only marks the first hit.
					sim.firstHit ??= sim.t
					ball.bounced = true
					ball.skipped = false
					ball.rest = T.linger
				} else if (ball.soft && player.held === null) catchBall(ball)
				else if (!learning || player.held !== null) reboundBall(ball)
				else if (sim.t - reachedAt < T.firstFight.early) catchBall(ball)
				else ball.touchedAt ??= sim.t
			}
			// A late press still saves you while the ball is upon you.
			if (ball.touchedAt !== undefined && ball.owner === 'jar' && !ball.bounced)
				if (sim.t - ball.touchedAt >= T.firstFight.late || player.held !== null) reboundBall(ball)
		}
		// In these first fights there is one ball to mind at a time. Your spent one is gone as soon as
		// the next is in your hand or on its way to you.
		if (
			firstFight?.rolls &&
			!sim.over &&
			(player.held !== null || balls.some((b) => b.owner === 'jar' && !b.gone && !b.bounced))
		)
			for (const b of balls) if (b.owner !== 'held' && b.bounced) b.gone = true
		// Forget spent balls, but keep the held one and anything still in the air.
		for (let i = balls.length - 1; i >= 0; i--) if (balls[i].gone) balls.splice(i, 1)
		// Where he has `patience` with an empty hand, yours stays empty for the ball he has thrown you.
		const offered =
			encounter.patience && balls.some((b) => b.owner === 'jar' && !b.gone && !b.bounced)
		if (one && player.held === null && !offered && !devices.occupied() && !balls.some(looseBall))
			refillHand()
		if (player.held !== null) everHeld = true
		else if (ballHome && everHeld && !sim.over) {
			// Your ball has landed somewhere. A moment later it is in your hand again.
			const mine = balls.filter(looseBall)
			for (const b of mine) if (b.bounced) b.homeAt ??= sim.t + 0.6
			if (mine.every((b) => sim.t >= (b.homeAt ?? Infinity))) {
				for (const b of mine) b.gone = true
				refillHand()
				fact('call', { ball: player.held })
			}
		}
	}

	// Nobody walks through a Snapper. Unless he is about to bite, he bumps you back out
	// in front of him, his mouth still open if it was. With a wall or a drop behind you, he hops back instead.
	// A dizzy one only stands in your way.
	function stepBump(dt) {
		if (bump && sim.t - bump.t < BUMP.stun && bump.back > 0) {
			const s = bump.foe
			const far = Math.min(bump.back, BUMP.hop * dt)
			const to = { x: s.x - bump.x * far, z: s.z - bump.z * far }
			bump.back -= far
			if (hasRoom(s, to, snapperRadius, snapperWalls)) Object.assign(s, to)
		}
		for (const s of snappers) {
			if (s.downAt !== null) continue
			const sy = s.y ?? 0
			if (player.y > sy + snapperHeight || (sy && player.y + T.height < sy)) continue
			const dx = player.x - s.x
			const dz = player.z - s.z
			const d = Math.hypot(dx, dz)
			const age = s.attackAt === null ? null : sim.t - s.attackAt
			const bites = age !== null && !(s.gapes && age < s.windup)
			const nearing = player.vx * dx + player.vz * dz < 0
			if (s.dizzyAt == null && !bites && d < BUMP.reach && (nearing || d < 1)) {
				// Out the way you came in; from his very middle, the way he faces.
				const x = d > 0.05 ? dx / d : Math.sin(s.yaw)
				const z = d > 0.05 ? dz / d : Math.cos(s.yaw)
				let room = 0
				for (let far = 0.2; far <= BUMP.far + 0.01; far += 0.2) {
					const to = { x: player.x + x * far, y: sy, z: player.z + z * far }
					if (!hasRoom(player, to, T.radius, sy ? snapperWalls : obstacles)) break
					room = far
				}
				bump = { t: sim.t, foe: s, x, z, back: BUMP.far - room }
				const speed = room * T.accel // what it takes to coast that far
				Object.assign(player, { vx: x * speed, vz: z * speed, dash: 0 })
				s.yaw = Math.atan2(x, z)
				if (age !== null) s.attackAt = Math.max(s.attackAt, sim.t - 0.25)
				else s.readyAt = Math.max(s.readyAt, sim.t + BUMP.rest)
				const at = { x: s.x + x * snapperRadius, y: sy + 0.9, z: s.z + z * snapperRadius }
				s.blow = { t: sim.t, ...at, push: { x: -x, y: 0, z: -z }, square: 1 }
				fact('bump', at)
			}
			slide(player, { x: s.x, z: s.z, r: snapperRadius })
			// He may shove you along the glaze, but never into the stone.
			if (s.sliding) for (const o of obstacles) if (o.stage || player.y < o.height) slide(player, o)
		}
	}

	function hasRoom(from, to, radius, walls) {
		return snapperFloor(to) && navigation.sweepObstacles(from, to, radius, walls) === null
	}

	function endRound(result) {
		sim.over = result
		sim.endedAt = sim.t
		fact(result)
	}
	// For builders, under &debug only (index.js): everybody still standing or yet to arrive is beaten,
	// and the round ends as any won round does.
	sim.forceWin = () => {
		if (sim.over) return false
		sim.forced = true
		for (const jar of jars) jar.alive = false
		for (const [, actors] of foes) for (const foe of actors) foe.downAt ??= sim.t
		for (const zone of zones) zone.remaining = 0
		endRound('won')
		return true
	}

	function playerContact(a, b, radius) {
		return crossing(
			a,
			b,
			{ x: player.x, z: player.z, r: T.radius, height: player.y + T.height },
			radius,
			player.y,
		)
	}

	// He has bitten the wall. The tooth springs back over his head, the way he came, into the open.
	// Or he has bitten the friend behind you, who has had enough and leaves the fight.
	function loseTooth(s, mouth, rim, friend) {
		if (rim) {
			s.readyAt = sim.t + 0.5
			return
		}
		Object.assign(s, {
			dizzyAt: sim.t,
			wakesAt: sim.t + snapperTeeth.daze,
			lost: (s.lost ?? 0) + 1,
			tooth: nextId, // the one about to spring out of him
			spiedAt: null,
		})
		fact('pop', { ...mouth, staggered: true, creature: 'snapper' })
		if (friend) {
			const push = { x: Math.sin(s.yaw), y: 0, z: Math.cos(s.yaw) }
			friend.blow = { t: sim.t, ...mouth, push, square: 1 }
			friend.downAt = sim.t
			fact('pop', { ...mouth, push, staggered: false, creature: 'snapper' })
			defeat(friend)
		}
		if (floors?.at({ x: s.x, y: 0, z: s.z }) === 'glaze') bowl(s, mouth)
		const sy = s.y ?? 0
		const { time, far: distance } = snapperTeeth
		const from = { x: mouth.x, y: mouth.y + 0.35, z: mouth.z }
		let best = null
		for (const far of [distance, 0.7 * distance, 0.4 * distance])
			for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
				const yaw = s.yaw + Math.PI + turn
				const to = (d) => ({ x: from.x + Math.sin(yaw) * d, y: sy, z: from.z + Math.cos(yaw) * d })
				if (!snapperFloor(to(far)) || !hasRoom(from, to(far + 0.7), 0.3, snapperWalls)) continue
				const at = to(far)
				best ??= at
				// Not at your feet, if there is anywhere else.
				if (Math.hypot(at.x - player.x, at.z - player.z) < 2) continue
				return spring(at)
			}
		spring(best ?? from)
		function spring(at) {
			balls.push({
				id: nextId++,
				owner: 'you',
				tooth: true,
				...from,
				vx: (at.x - from.x) / time,
				vy: (sy + T.ballRadius - from.y) / time + 0.5 * T.ballGravity * time,
				vz: (at.z - from.z) / time,
				gravity: T.ballGravity,
				releasedAt: sim.t,
				bounced: true,
				rest: 0,
				gone: false,
			})
		}
	}

	// `crossfire.bites`: a pot between you and a Snapper's teeth takes the bite for you, and breaks.
	function potBitten(from, to, radius) {
		let first = null
		for (const jar of jars) {
			if (!jar.alive || jar.coat) continue
			const hit = jarHit(from, to, jar, radius)
			if (!hit || hit.time >= (first?.time ?? Infinity)) continue
			const { x, y, z } = delta(from, to)
			const blow = impact(hit.normal, x, y, z)
			first = { time: hit.time, shatter: () => strikeJar(jar, hit.point, blow, true) }
		}
		return first
	}

	// Off the glaze he comes at full tilt. If that was a pot's pedestal, she comes down off it.
	function bowl(s, mouth) {
		const reach = snapperRadius + 0.1
		const plinth = encounter.boxes.find(
			(o) =>
				Math.abs(s.x + Math.sin(s.yaw) * 0.1 - o.x) < o.halfX + reach &&
				Math.abs(s.z + Math.cos(s.yaw) * 0.1 - o.z) < o.halfZ + reach,
		)
		if (!plinth) return
		const push = { x: Math.sin(s.yaw), y: 0, z: Math.cos(s.yaw) }
		for (const jar of jars)
			if (jar.alive && !jar.coat && jar.y >= plinth.height && inBox(jar, plinth))
				strikeJar(jar, { ...mouth, y: jar.y + 0.2 }, { push, square: 1 }, true)
	}
	const inBox = (p, o) => Math.abs(p.x - o.x) < o.halfX && Math.abs(p.z - o.z) < o.halfZ

	// A tooth doesn't roll. It hops once or twice and lies there until you pick it up.
	function settleTooth(ball, { normal }) {
		if (normal.y !== 1) return
		ball.vx *= 0.5
		ball.vz *= 0.5
		if (ball.vy > 1.2) return
		// The mesa has no raised footing, but the towers have stairs and galleries.
		if (!architecture && ball.y > 1) ball.gone = true
		Object.assign(ball, { lies: true, vx: 0, vy: 0, vz: 0 })
	}

	// A missed attack chips loose a stone, even after the last jar falls.
	function catchOnMiss() {
		if (player.held !== null) return
		closing = null
		refillHand()
		fact('catch', { ball: player.held, ...sim.hand(), relativeVelocity: { x: 0, y: 0, z: 0 } })
	}

	const offLine = (p, a, b) => {
		const [dx, dz] = [b.x - a.x, b.z - a.z]
		const k = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)
		const u = Math.max(0, Math.min(1, k))
		return Math.hypot(a.x + u * dx - p.x, a.z + u * dz - p.z)
	}
	const birdWalls = hasZone('heron') && walls('heron')
	const causeway = herons && {
		chase: birdWalls && pursuit(player, birdWalls, walkers.heron.r, navigation),
		walkBlocked: (a, b) => sweepObstacles(a, b, walkers.heron.r - 1e-5, birdWalls) !== null,
		blocked,
		supported: architecture ? ({ x, z }) => architecture.floor(x, 0.25, z) === 0 : onFloor,
		touches: (a, b) => playerContact(a, b, 0.07) !== null,
		// Only the sweeping point can pierce clay, not the shadow or the pinned bill.
		spear(from, tip, radius) {
			let broke = null
			for (const jar of jars) {
				if (!jar.alive || (jar.id !== 'tinaja' && jar.id !== 'botijo')) continue
				const hit = jarHit(from, tip, jar, radius)
				if (!hit) continue
				const { x, y, z } = delta(from, tip)
				strikeJar(jar, hit.point, impact(hit.normal, x, y, z), true)
				broke = { x: jar.x, z: jar.z }
			}
			return broke
		},
		// A straight walk with no wall or standing pot in it.
		clear(a, b) {
			if (!causeway.supported(b) || causeway.walkBlocked(a, b)) return false
			return !jars.some((jar) => jar.alive && offLine(jar, a, b) < jar.r + 0.6)
		},
		over: () => !!sim.over,
		emit: fact,
		miss: (bird) => (bird.hunter && jars.some((j) => j.alive) ? undefined : catchOnMiss()),
	}

	// The nearest ground the player could stand on at or below a camera that comes down from
	// flight, searched outwards in half-metre rings. Null when there is none within ten metres.
	sim.landing = (at) => {
		const free = (x, z) => {
			if (architecture) {
				const y = architecture.floor(x, at.y, z)
				return Number.isFinite(y) && y <= at.y && fitsArchitecture(architecture, { x, y, z })
					? { x, y, z }
					: null
			}
			if (!onFloor({ x, z })) return null
			const body = { x, z }
			const wall = (o) =>
				o.height > 0.02 && (o.bottom ?? 0) < T.height && sideContact(body, o, T.radius)
			if (obstacles.some(wall)) return null
			if (jars.some((j) => j.alive && Math.hypot(x - j.x, z - j.z) < j.r + T.radius)) return null
			for (const [walker, actors] of foes)
				if (actors.some((a) => present(a) && Math.hypot(x - a.x, z - a.z) < walker.r + T.radius))
					return null
			return { x, y: 0, z }
		}
		for (let ring = 0; ring <= 20; ring++) {
			const count = ring ? ring * 6 : 1
			for (let i = 0; i < count; i++) {
				const angle = (i / count) * Math.PI * 2
				const spot = free(at.x + Math.sin(angle) * ring * 0.5, at.z + Math.cos(angle) * ring * 0.5)
				if (spot) return spot
			}
		}
		return null
	}

	// Walking to the portal uses the same footing, without a clock, facts or combat.
	sim.walk = (dt, input, emit) => {
		const prevX = player.x,
			prevZ = player.z
		stepPlayer(dt, input, emit)
		if (puffer && !sim.over && puffer.reloading) {
			const moved = Math.hypot(player.x - prevX, player.z - prevZ)
			if (moved > 1e-4) {
				puffer.breath = Math.min(1, puffer.breath + moved / 4.2)
				if (puffer.breath >= 1) {
					puffer.reloading = false
					puffer.ammo = puffer.max
					puffer.readyAt = sim.t
					fact('call', { x: player.x, z: player.z })
				}
			}
		}
		if (player.grounded) player.jumping = false
	}

	sim.step = (dt, input) => {
		sim.t += dt
		wheel?.step(sim.t, dt, player, balls)
		const shoved = bump !== null && sim.t - bump.t < BUMP.stun
		const { x: fromX, z: fromZ } = player
		if (!king || sim.over || !carried(king))
			sim.walk(dt, shoved ? { ...input, move: { x: 0, z: 0 }, dash: false } : input, fact)
		if (hot && !sim.over) carryHot(Math.hypot(player.x - fromX, player.z - fromZ))
		if (snappers && !range && !sim.over) stepBump(dt)
		// Only a foot on the far stone ends a Challenge. A leap over it is still in play.
		if (!sim.over && player.grounded && encounter.leftIsland?.(player)) return endRound('retreated')
		if (encounter.fallY == null && !sim.over && player.y <= 0 && !onFloor(player)) {
			// He is beaten: a step off the edge costs nothing now.
			if (king && (king.mode === 'bare' || king.mode === 'sulk')) {
				const back = sim.landing({ x: player.x * 0.9, y: 0, z: player.z * 0.9 })
				Object.assign(player, back ?? { x: king.homeX, y: 0, z: king.homeZ })
				Object.assign(player, { vx: 0, vy: 0, vz: 0, dash: 0, grounded: true, jumping: false })
			} else if ((firstFight?.rolls || earnest) && sim.landing({ ...player, y: 0.5 })) {
				// Beyond the rim lie bridges that bear nobody during a fight. While you are learning, a leap
				// over it costs nothing: you are back on the nearest stone of the court.
				Object.assign(player, sim.landing({ ...player, y: 0.5 }))
				Object.assign(player, { vx: 0, vy: 0, vz: 0, dash: 0, grounded: true, jumping: false })
			} else if (range)
				Object.assign(player, {
					x: encounter.spawn.x,
					y: encounter.spawn.y ?? 0,
					z: encounter.spawn.z,
					vx: 0,
					vy: 0,
					vz: 0,
					dash: 0,
					grounded: true,
					jumping: false,
				})
			else endRound('lost')
		}
		if (!sim.over && !range) {
			if (keepaway) keepaway.step(dt)
			else stepJars(dt)
			spawnArrivals()
			if (alfils)
				stepAlfils(alfils, sim.t, dt, player, {
					blocked,
					supported: onFloor,
					emit: fact,
					random,
					launch(a, from) {
						const lead = track.steady > 0.25 ? 0.35 : 0
						const tx = player.x + track.vx * lead
						const tz = player.z + track.vz * lead
						const ty = player.y + T.eye * 0.96
						const dist = Math.hypot(tx - from.x, tz - from.z)
						const time = Math.max(0.28, dist / ALFIL.ballSpeed)
						const gravity = T.ballGravity * ALFIL.loft
						const ball = {
							id: nextId++,
							owner: 'jar',
							shooter: { x: a.x, y: 1.55, z: a.z },
							releasedAt: sim.t,
							gravity,
							x: from.x,
							y: from.y,
							z: from.z,
							vx: (tx - from.x) / time,
							vy: (ty - from.y + 0.5 * gravity * time * time) / time,
							vz: (tz - from.z) / time,
							bounced: false,
							rest: 0,
							gone: false,
						}
						balls.push(ball)
						fact('spit', { ball: ball.id, x: from.x, y: from.y, z: from.z, creature: 'gaban' })
					},
				})
			const strike =
				(herons && stepHerons(herons, sim.t, dt, player, causeway)) ??
				pack?.step(sim.t, dt) ??
				court?.step(sim.t, dt, input)
			if (strike) {
				if (previewWaves) sim.firstHit ??= sim.t
				else {
					fact('knock', {
						...strike,
						ground: architecture
							? Math.max(0, architecture.floor(player.x, player.y + 0.01, player.z))
							: 0,
					})
					endRound('lost')
				}
			}
		}
		// He who broke the last pot for you is not beaten, only insulted. The win is yours as it breaks,
		// and what he thinks of it is an encore: nothing in it can hurt you or change the time.
		if (sim.encore) stepHerons(herons, sim.t, dt, player, causeway)
		else if (!sim.over && herons?.some((b) => b.broke) && !jars.some((j) => j.alive)) {
			sim.encore = SULK.encore
			endRound('won')
		}
		if (sim.over === 'won') for (const jar of jars) if (jar.aside) stepHop(jar)
		stepBalls(dt)
		if (devices.any) stepDevices(dt)
		if (loan && !sim.over) loan.step(sim.t)
		if (nido && !sim.over) nido.step(dt, input)
	}

	// Feet press plates. Bodies and balls standing in a door's slot keep it from rising.
	function stepDevices(dt) {
		const weights = [{ x: player.x, y: player.y, z: player.z, r: T.radius }]
		for (const jar of jars)
			if (jar.alive) weights.push({ x: jar.x, y: jar.base, z: jar.z, r: jar.r })
		for (const [walker, actors] of foes)
			for (const foe of actors) if (present(foe)) weights.push({ x: foe.x, z: foe.z, r: walker.r })
		// The world's own figures (the statue room's statue) stand on plates like anyone.
		if (encounter.weights) weights.push(...encounter.weights())
		const bodies = [...weights]
		for (const ball of balls) {
			if (ball.gone || ball.owner === 'held') continue
			bodies.push({ ...ball, r: T.ballRadius })
		}
		devices.step(dt, weights, bodies, fact)
	}
	// Doors and posts, for a world that keeps its own collider.
	sim.portalPairs = devices.portalPairs
	sim.deviceSolids = devices.solids
	sim.deviceState = devices.state
	sim.restoreDevices = (state) => {
		devices.restore(state)
		// Rebuilding a different island mustn't give the walker a second ball.
		if (one && devices.occupied()) {
			player.held = null
			balls.length = 0
		}
	}

	// Walking, jumping and dashing all count as player movement.
	sim.moving = (input) =>
		Math.hypot(input.move.x, input.move.z) > 0.01 ||
		!player.grounded ||
		player.dash > 0 ||
		!!floors?.gliding(player)

	// A plain copy of what the view draws, for the replay and the timeline.
	sim.frame = () => ({
		t: sim.t,
		p: [player.x, player.y, player.z, player.yaw, player.pitch],
		...copyWalkers(),
		...copyKept(),
		held: player.held,
		toothIds: snappers && balls.filter((b) => b.tooth && !b.gone).map((b) => b.id),
		dash:
			player.dash > 0 ? { age: T.dash.time - player.dash, x: player.dashX, z: player.dashZ } : null,
		...(devices.any ? { devices: devices.frame() } : {}),
		zones: zones.map((zone) => zone.next),
		balls: balls
			.filter((b) => !b.gone && b.owner !== 'held')
			.map((b) => [
				b.id,
				b.x,
				b.y,
				b.z,
				b.owner === 'you' ? 1 : 0,
				b.vx,
				b.vy,
				b.vz,
				b.bounced ? 1 : 0,
				b.gravity ?? T.ballGravity,
				b.releasedAt ?? -Infinity,
				Math.max(b.releasedAt ?? -Infinity, b.turnedAt ?? -Infinity),
			]),
		jars: jars.map((j) => [
			j.alive ? 1 : 0,
			windupAt(j),
			j.yaw,
			j.x,
			j.y,
			crouchAt(j),
			j.cracked,
			j.base,
			j.z,
		]),
		...(jars.some((j) => j.coat) && { coats: jars.map((j) => j.coat && { ...j.coat }) }),
		...(jars.some((j) => j.holds) && { mouthfuls: jars.map(hasBall) }),
	})
	// In a first meeting there is one ball between you, and this Puffer has it: his cheeks show it.
	const hasBall = (j) =>
		!!j.holds &&
		j.alive &&
		!sim.over &&
		player.held === null &&
		!(ballHome && everHeld) &&
		!balls.some((b) => !b.gone && b.owner !== 'held')

	sim.kept = names

	// Keep the authoritative fact log bounded in long playground or practice sessions.
	sim.trimFactsBefore = (minT, limit) => {
		let cut = Math.max(0, facts.length - limit)
		while (cut < facts.length && facts[cut].t < minT) cut++
		if (cut > 0) facts.splice(0, cut)
		return cut
	}

	// stoneHit needs release.aim to point to the very stone the player aimed at.
	const copyBall = (b) => ({
		...b,
		rung: b.rung && new Set(b.rung),
		sight: b.sight ? { eye: { ...b.sight.eye }, f: { ...b.sight.f }, at: b.sight.at } : undefined,
	})

	sim.snapshot = () => ({
		t: sim.t,
		over: sim.over,
		endedAt: sim.endedAt,
		firstHit: sim.firstHit,
		nextId,
		everHeld,
		reachedAt,
		rng: random.state(),
		closing: closing ? { ballId: closing.ball.id, until: closing.until } : null,
		track: { ...track },
		player: { ...player },
		...copyWalkers(),
		...copyKept(),
		...(borrowed ? { borrowed: { ...borrowed } } : {}),
		zones: zones.map((zone) => ({
			next: zone.next,
			remaining: zone.remaining,
			rng: zone.random.state(),
		})),
		jars: structuredClone(jars),
		balls: balls.map(copyBall),
		devices: devices.snapshot(),
	})

	sim.restore = (snap) => {
		sim.t = snap.t
		sim.over = snap.over
		bump = null
		sim.endedAt = snap.endedAt
		sim.firstHit = snap.firstHit
		nextId = snap.nextId
		everHeld = snap.everHeld
		reachedAt = snap.reachedAt
		random.restore(snap.rng)
		Object.assign(track, snap.track)
		Object.assign(player, snap.player)
		for (const name of names) {
			if (Array.isArray(kept[name]))
				kept[name].splice(0, kept[name].length, ...cloneKept(snap[name]))
			else Object.assign(kept[name], snap[name])
		}
		if (borrowed) Object.assign(borrowed, snap.borrowed)
		for (const [{ list }, actors] of foes)
			if (!kept[list]) actors.splice(0, actors.length, ...copy(snap[list]))
		for (let i = 0; i < zones.length; i++) {
			zones[i].next = snap.zones[i].next
			zones[i].remaining = snap.zones[i].remaining
			zones[i].random.restore(snap.zones[i].rng)
		}
		jars.splice(0, jars.length, ...structuredClone(snap.jars))
		balls.length = 0
		for (const b of snap.balls) balls.push(copyBall(b))
		closing = snap.closing
			? { ball: balls.find((b) => b.id === snap.closing.ballId) ?? null, until: snap.closing.until }
			: null
		if (closing && !closing.ball) closing = null
		if (snap.devices) devices.restore(snap.devices)
		wheel?.set(sim.t)
		while (facts.length && facts.at(-1).t > snap.t) facts.pop()
	}

	return sim
}
