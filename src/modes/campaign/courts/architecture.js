import { heltborgTowers } from './heltborg-towers.js'
import { placePieces } from './pieces.js'
import T from '../tune.js'
import { supported } from '../zone.js'
import levels from '../levels.json'

// From the causeway (+Z), west is left. The same sections cut the clay and stop shots.
const inside = (o, x, z) =>
	Math.abs(x - o.x) <= o.halfX + 1e-6 && Math.abs(z - o.z) <= o.halfZ + 1e-6

export function clayWorld() {
	const forms = []
	const stonework = []
	const base = []
	let scenery = false
	function solid(x, z, width, depth, bottom, height) {
		if (scenery) return
		const box = { x, z, halfX: width / 2, halfZ: depth / 2, bottom, height, masonry: true }
		if (height === 0) base.push(box)
		else stonework.push(box)
	}
	function block(clay, x, z, w, d, low, top, bevel = 0.12) {
		const form = { clay, x, z, w, d, low, top, bevel }
		forms.push(form)
		solid(x, z, w, d, low, top)
		return form
	}
	function dome(clay, x, z, y, radius, { walkable = false } = {}) {
		forms.push({ clay, x, z, low: y, radius })
		if (scenery || !walkable) return
		// Round courses through the hemisphere, each no higher than a stair tread.
		const count = Math.ceil(radius / 0.24)
		for (let i = 0; i < count; i++) {
			const r = radius * Math.sqrt(1 - ((i + 0.5) / count) ** 2)
			const bottom = y + (i * radius) / count
			const height = y + ((i + 1) * radius) / count
			// Inscribe slabs with their corners a short arc apart around the course.
			for (let j = 0; j < 8; j++) {
				const a = ((j + 0.5) * Math.PI) / 16
				solid(x, z, 2 * r * Math.cos(a), 2 * r * Math.sin(a), bottom, height)
			}
		}
	}

	// A vault is cut out of a whole slab, not built up from voussoirs. Width follows
	// the span; `side` turns it along Z. The flared feet draw in sharply, then taper.
	function vault(
		clay,
		x,
		z,
		w,
		d,
		low,
		top,
		radius,
		spring,
		{ rise = radius, side = false, flare = 0, bow = 0, lights = [], bevel = 0.1 } = {},
	) {
		const outer = (y) => w / 2 + flare * (1 - (y - low) / (top - low)) ** 4
		const bend = (y) => bow * Math.sin(Math.PI * Math.min(1, (y - low) / (spring - low)))
		const openings = [[0, low, radius, spring, rise], ...lights]
		const feet = Array.from({ length: 17 }, (_, i) => {
			const y = low + ((top - low) * i) / 16
			return [outer(y), y, bend(y)]
		})
		forms.push({ clay, x, z, d, side, feet, openings, bevel, bend })
		if (scenery) return
		// The drawing needs the main arch first, but each course fills from the left.
		const across = lights.length ? [...openings].sort(([a], [b]) => a - b) : openings
		// Slice at every sill and spring, with short chords around the round heads.
		const cuts = new Set([low, top])
		for (const [, sill, , shoulder, h] of openings) {
			cuts.add(sill)
			for (let i = 0; i <= 8; i++) cuts.add(shoulder + h * Math.sin((i * Math.PI) / 16))
		}
		if (flare || bow) for (const [, y] of feet) cuts.add(y)
		// The steepest flare is at the foot. Don't leave a traveller-wide shelf below the plinth.
		if (feet[0][0] - feet[1][0] >= T.radius) cuts.add((low + feet[1][1]) / 2)
		let bottom = low
		for (const height of [...cuts].sort((a, b) => a - b)) {
			if (height - bottom < 1e-5) continue
			const y = (bottom + height) / 2
			let left = -outer(y)
			function fill(right) {
				if (right <= left) return
				const mid = (left + right) / 2 + bend(y)
				if (side) solid(x, z + mid, d, right - left, bottom, height)
				else solid(x + mid, z, right - left, d, bottom, height)
			}
			for (const [cx, sill, r, shoulder, h] of across) {
				if (y < sill || y >= shoulder + h) continue
				const half = r * Math.sqrt(1 - (Math.max(0, y - shoulder) / h) ** 2)
				fill(cx - half)
				left = Math.max(left, cx + half)
			}
			fill(outer(y))
			bottom = height
		}
	}

	const CELL = 6
	let grid = null
	let frozenCount = 0
	let stamp = 0
	const marks = new WeakMap()
	const order = new Map()
	const byOrder = (a, b) => order.get(a) - order.get(b)
	let roaming = []

	function cellKey(ix, iz) {
		return (ix + 32768) * 65536 + (iz + 32768)
	}

	// Freeze the static stonework built so far into a 2D spatial grid. Anything pushed after stays in the
	// dynamic tail (checked directly), so moving solids like the ferry or statue never go stale.
	function freezeStatic(moving = []) {
		frozenCount = stonework.length > 64 ? stonework.length : 0
		if (!frozenCount) {
			grid = null
			return
		}
		grid = new Map()
		order.clear()
		roaming = stonework.filter((o) => moving.includes(o))
		for (let i = 0; i < frozenCount; i++) {
			const o = stonework[i]
			order.set(o, i)
			if (roaming.includes(o)) continue
			// One cell covers the whole walker, including the tolerance at a tread's edge.
			const hx = (o.r ?? o.halfX) + T.radius + 1e-6
			const hz = (o.r ?? o.halfZ) + T.radius + 1e-6
			const ix0 = Math.floor((o.x - hx) / CELL)
			const ix1 = Math.floor((o.x + hx) / CELL)
			const iz0 = Math.floor((o.z - hz) / CELL)
			const iz1 = Math.floor((o.z + hz) / CELL)
			for (let iz = iz0; iz <= iz1; iz++) {
				for (let ix = ix0; ix <= ix1; ix++) {
					const k = cellKey(ix, iz)
					let list = grid.get(k)
					if (!list) {
						list = []
						grid.set(k, list)
					}
					list.push(o)
				}
			}
		}
		// A few solids built with the islands can later change cells. Keep their place in
		// the original order, both here and where the grid would otherwise be empty.
		for (const list of grid.values()) {
			list.push(...roaming)
			list.sort(byOrder)
		}
	}

	function nearStatic(x0, x1, z0, z1, out = []) {
		if (!grid) return stonework
		const ix0 = Math.floor(x0 / CELL)
		const ix1 = Math.floor(x1 / CELL)
		const iz0 = Math.floor(z0 / CELL)
		const iz1 = Math.floor(z1 / CELL)
		if (ix0 === ix1 && iz0 === iz1) return grid.get(cellKey(ix0, iz0)) ?? roaming
		if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) > grid.size) return stonework.slice(0, frozenCount)
		const tag = ++stamp
		for (let iz = iz0; iz <= iz1; iz++) {
			for (let ix = ix0; ix <= ix1; ix++) {
				const list = grid.get(cellKey(ix, iz))
				if (!list) continue
				for (let i = 0; i < list.length; i++) {
					const o = list[i]
					if (marks.get(o) === tag) continue
					marks.set(o, tag)
					out.push(o)
				}
			}
		}
		// Equal-time hits belong to the first stone laid, not the first cell visited.
		return out.length ? out.sort(byOrder) : roaming
	}

	function near(x0, x1, z0, z1) {
		if (!grid) return stonework
		const out = []
		const cell = nearStatic(x0, x1, z0, z1, out)
		if (cell !== out) out.push(...cell)
		for (let i = frozenCount; i < stonework.length; i++) out.push(stonework[i])
		return out
	}

	const onFloor = ({ x, z }) => base.some((o) => inside(o, x, z))
	function floor(x, y, z) {
		let ground = onFloor({ x, z }) ? 0 : -Infinity
		if (!grid) {
			for (const o of stonework) {
				if (o.height <= y && o.height > ground && inside(o, x, z)) ground = o.height
			}
			return ground
		}
		const cell = grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? roaming
		for (let i = 0; i < cell.length; i++) {
			const o = cell[i]
			if (o.height <= y && o.height > ground && inside(o, x, z)) ground = o.height
		}
		for (let i = frozenCount; i < stonework.length; i++) {
			const o = stonework[i]
			if (o.height <= y && o.height > ground && inside(o, x, z)) ground = o.height
		}
		return ground
	}

	// Use the centre of the foot to choose a tread. Resolve the sides after choosing
	// the step so a fast dash doesn't snag the following riser. A ledge is not a stair.
	function walk(p, wasY, slide) {
		const step = 0.255
		const standing = p.grounded
		const reach = wasY + (standing ? step : 1e-5)
		const foot = floor(p.x, reach, p.z)
		const y = Math.max(p.y, foot)
		const minTop = y + (standing ? step : 0)
		function resolve(o) {
			// A `topOnly` solid bears you from above and has no sides to push with.
			if (o.topOnly || o.height <= minTop || o.bottom >= p.y + T.height) return
			if (wasY + T.height <= o.bottom && inside(o, p.x, p.z)) {
				p.y = o.bottom - T.height
				p.vy = 0
			} else slide(p, o)
		}
		let next = frozenCount
		if (grid) {
			const ix = Math.floor(p.x / CELL)
			const iz = Math.floor(p.z / CELL)
			const cell = grid.get(cellKey(ix, iz)) ?? roaming
			for (const o of cell) {
				resolve(o)
				// A push can carry us into stone beyond this cell. Finish the original scan
				// from the next stone, without applying any earlier contact twice.
				if (Math.floor(p.x / CELL) !== ix || Math.floor(p.z / CELL) !== iz) {
					next = order.get(o) + 1
					break
				}
			}
		}
		for (let i = next; i < stonework.length; i++) resolve(stonework[i])
		const ground = floor(p.x, reach, p.z)
		p.grounded = p.y <= ground + (standing ? step : 0)
		if (p.grounded) {
			p.y = ground
			p.vy = 0
		}
		return !standing && p.grounded
	}

	return {
		block,
		dome,
		vault,
		freezeStatic,
		backdrop(on = true) {
			scenery = on
		},
		geometry: {
			base,
			forms,
			stonework,
			onFloor,
			floor,
			walk,
			near,
			nearStatic,
			get frozenCount() {
				return frozenCount
			},
		},
	}
}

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
export function mirrorWorld(local, collision, offset = { x: 0, y: 0, z: 0 }) {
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

// Shape only the visible stone. The buried part of a flush kerb would share the
// deck's vertical face, so sink just its bevel. Butt the side runs against the ends.
export function seatKerbs(y, kerbs) {
	const ends = kerbs.filter((k) => k.w > k.d)
	for (const kerb of kerbs) {
		kerb.low = y - kerb.bevel
		if (kerb.d <= kerb.w) continue
		let north = kerb.z - kerb.d / 2
		let south = kerb.z + kerb.d / 2
		for (const end of ends) {
			if (Math.abs(end.x - kerb.x) >= (end.w + kerb.w) / 2) continue
			if (Math.abs(end.z - north) <= end.d / 2 + 1e-6) north = end.z + end.d / 2
			if (Math.abs(end.z - south) <= end.d / 2 + 1e-6) south = end.z - end.d / 2
		}
		kerb.z = (north + south) / 2
		kerb.d = south - north
	}
}

const ochre = 'biscuit',
	red = 'oxide',
	white = 'porcelain',
	celadon = 'celadon',
	pale = 'sand',
	dark = 'umber'

// Heltborg's placeable architecture, as the campaign authored it.
export const heltborgBuildings = [{ piece: 'piers', x: 0, y: 3.6, z: -6 }]
// The upper span's centre block and the north perch rest on these piers, so they stay
// where they were built. Pieces an author adds, copies of these included, stay free.
export const loadBearing = [heltborgBuildings[0]]

// A single stair winds clockwise around Heltborg's light well.
export function buildHeltborg(buildings = heltborgBuildings) {
	const world = clayWorld()
	const { block, dome, vault, geometry } = world
	// The slate lip carries the west tower's splayed foot. The causeway meets it at z = 12.
	block('slate', 0, 0, 24, 24, -11, 0, 0.22)
	block('slate', 0, 25, 7.2, 26, -6, 0, 0.1).carving = 'causeway'
	for (const s of [-1, 1]) {
		seatKerbs(0, [block('jade', s * 3.48, 25, 0.24, 26, -0.5, 0.35, 0.055)])
		block(red, s * 11.2, 0, 0.8, 23.2, -0.5, 0.7)
	}

	// The gate, set back between unequal towers. The stair passes above its inner arch.
	vault('jade', 0, 10.1, 9.6, 1.65, 0, 11.6, 3.05, 6.35, { flare: 0.65, bevel: 0.19 })
	geometry.forms.at(-1).carving = 'fan'
	vault(red, 0, 8.95, 8, 0.95, 0, 7, 2.45, 3.9, { bevel: 0.13 })
	vault(white, 6.95, 10.35, 5.4, 2.1, 0, 27.8, 1.55, 16.9, {
		rise: 2.1,
		flare: 0.45,
		bow: -0.82,
		bevel: 0.11,
		lights: [-0.98, 0, 0.98].flatMap((x) =>
			[19.9, 22.1].map((y) => [x, y, 0.29, y + (y < 21 ? 0.68 : 1.7), 0.32]),
		),
	})
	// A second arch peeks through the long white slit, four metres behind its lip.
	vault(white, 6.93, 5.4, 4.65, 0.9, 11.6, 25.9, 1.18, 13.95, {
		lights: [[0.08, 16.25, 1.18, 21.5, 0.65]],
	})
	block(white, 7.65, 10.1, 3.52, 1.58, 27.72, 29.6)
	block(white, 8.22, 10.18, 2.1, 1.16, 29.5, 30.5)
	block(white, 6.95, 12, 2.5, 1.45, 15.1, 15.55)
	block(white, 6.95, 12.59, 2.5, 0.28, 15.5, 16.12)
	vault(white, 9.4, 7, 5.5, 1.2, 0, 23.75, 1.42, 13, { side: true, flare: 0.8 })
	vault(white, -6.9, 10.1, 5.9, 2.5, 0, 16.4, 1.38, 6.7, {
		flare: 1.25,
		bevel: 0.17,
		lights: [
			[-1.42, 10, 0.2, 14.8, 0.25],
			[-0.44, 10, 0.2, 14.8, 0.25],
		],
	})
	geometry.forms.at(-1).carving = 'heron'
	vault(red, -8, 7.35, 4.2, 3.6, 14.1, 19.8, 0.89, 15.2, { side: true })
	dome(pale, -8, 7.35, 19.78, 1.75, { walkable: true })

	// West flight, north viaduct, east flight, then the narrow bridge high over the gate.
	// Half-metre treads: a dash still takes several steps per tread. No invisible ramp.
	const tier = 3.6
	for (let i = 0; i < 15; i++) {
		const h = ((i + 1) * tier) / 15
		const low = i > 7 && i < 13 ? 2 : -0.05 // the west passage runs under these treads
		// The jade treads mark each third of the winding stair.
		const tread = i % 5 === 4 ? 'jade' : white
		block(tread, -7, 4.75 - i / 2, 4, 0.5, low, h, 0.035)
		block(tread, 7, -2.25 + i / 2, 4, 0.5, tier - 0.3, tier + h, 0.035)
		block(tread, 4.2 - i * 0.6, 7.12, 0.6, 2.7, 2 * tier + h - 1.05, 2 * tier + h, 0.045)
	}
	// Fall off the outside of either flight and a low passage leads back under it to the court.
	block(red, 7, -0.85, 4, 3.3, 0, tier - 0.3)
	vault(red, 7, 2.2, 5.6, 4, 0, tier - 0.3, 1.35, 1.5, { side: true, rise: 1.15 })
	vault(pale, -7, -0.25, 2.5, 4, 0, 2, 1, 1.2, { side: true, rise: 0.7, bevel: 0.035 })
	for (const s of [-1, 1]) block(ochre, s * 7, -6, 4, 7, 0, tier)
	vault(celadon, 0, -4.25, 10, 3.5, 0, tier, 4.18, 0.62, { rise: 2.36 })
	// Either cross the exposed span or slip behind its three piers on the rear walk.
	block(red, 0, -7.75, 10, 3.5, 0, tier)
	placePieces(world, buildings)
	block(ochre, 6.75, 7.25, 4.5, 4.5, 0, 2 * tier)
	// Carry the landing through the white arch. Tinaja can see past the jamb
	// and throw down over the narrow nose without striking the edge herself.
	block(white, 6.45, 11.25, 2.3, 3.5, 2 * tier - 0.54, 2 * tier, 0.08)
	block(red, -6.75, 7.1, 4.5, 3.6, 2 * tier - 0.5, 3 * tier)
	// Deep reveals at the turns: disappear from the bridge and emerge a storey up.
	for (const s of [-1, 1]) {
		vault(s < 0 ? red : ochre, s * 4.94, 1.2, 7.6, 0.8, 0, 13.2, 2.4, 9.8, { side: true })
		vault(ochre, s * 7, -2.74, 4.1, 0.7, tier, 12.25, 1.58, 8.6)
		vault(red, s * 9.5, -0.8, 14.5, 1.15, 0, s < 0 ? 16.8 : 17.8, 5.2, 10.6, { side: true })
		block(red, s * 9.34, -6, 0.75, 7, 0, tier + 0.82)
	}
	// Behind the third sentry, the west stair starts again through the biscuit wall.
	block(ochre, -6.98, 5.25, 5, 0.75, 6.7, 3 * tier)
	vault(ochre, -6.98, 5.25, 5, 0.75, 3 * tier, 15.4, 1.35, 13.6)
	block(ochre, -9.35, 7.3, 0.9, 4.2, 0, 16.2)
	block(white, 5.25, 5.08, 1.6, 0.62, 2 * tier, 2 * tier + 0.73)
	vault(ochre, 0, -10.1, 19.9, 1.35, 0, 15.6, 3.6, 10.4, {
		lights: [
			[-6.65, 5, 0.4, 12, 0.5],
			[6.65, 5, 0.4, 12, 0.5],
		],
	})
	block(red, 0, -9.8, 18.6, 0.62, 0, tier + 0.8)

	// One more turn round the well, this time above the arches. The last flight
	// starts behind the high white window and runs west past the little dome.
	const span = 4 * tier,
		gallery = 5 * tier,
		roof = 6 * tier
	for (let i = 0; i < 15; i++) {
		const h = ((i + 1) * tier) / 15
		block(pale, -7, 4.75 - i / 2, 3.3, 0.5, 3 * tier + h - 1, 3 * tier + h, 0.035)
		block(pale, 7, -2.25 + i / 2, 3.3, 0.5, span + h - 1, span + h, 0.035)
		block(white, 3.5 - i / 2, 7.5, 0.5, 2.8, gallery + h - 1, gallery + h, 0.035)
	}
	// The centre pier gives cover on the north side. The south edge looks
	// straight down the well; the short way past the pier is the exposed one.
	for (const s of [-1, 1]) block(ochre, s * 6.4, -5.75, 5, 6.5, 12.1, span)
	block(celadon, 0, -3.7, 7.8, 2.4, span - 0.72, span, 0.09)
	block(red, 0, -5.9, 4.8, 2, 10.85, span)
	block(white, 0, -4.85, 1.5, 1.35, span, span + 2.1)
	block(white, 6.275, 7.15, 5.05, 4.3, gallery - 0.78, gallery)

	// The roof wraps around the dome rather than burying it. One tall, pierced
	// sail at the far edge and a low return hide the last duet until the turn.
	vault(white, -9.5, 1.5, 7.6, 1.15, 16.8, roof - 0.7, 2.8, 17.4, { side: true, rise: 2.8 })
	block(white, -7.625, 1.5, 7.75, 8, roof - 0.8, roof)
	block(white, -4.95, 7.4, 2.4, 3.8, roof - 0.8, roof)
	block(ochre, -5.1, 5.25, 1.2, 0.75, 15.4, roof - 0.7)
	block(celadon, -4, 1.5, 0.5, 8, roof, roof + 1.9, 0.08)
	vault(white, -7.625, -2.15, 7.75, 0.7, roof, 29.8, 1.45, 25.8, {
		lights: [-1, 0, 1].map((x) => [x, 27.8, 0.27, 28.9, 0.3]),
	})

	// East flight: an inner shelf on the biscuit jamb, and a detached
	// watch post looking back through the narrow porcelain window.
	const east = 2 * tier,
		west = 3 * tier
	block(ochre, 4.38, 4.08, 1.55, 1.1, east - 1.65, east - 0.78)
	block(red, 3.94, 3.36, 1.95, 2.5, east - 0.86, east - 0.38)
	block(pale, 3.23, 2.22, 3.18, 3.94, east - 0.45, east, 0.08)
	block(red, 12.55, 7.45, 1.62, 1.88, -8, east - 0.8)
	block(ochre, 12.46, 7.45, 2.12, 2.32, east - 0.95, east - 0.34)
	block(white, 12.35, 7.45, 2.7, 2.72, east - 0.4, east, 0.08)
	// A thin porcelain arch leaps from the landing through the tall white window,
	// its deck spanning the two metres between landing and post, its feet splayed below.
	vault(white, 10, 7.45, 2, 1.5, east - 2.6, east, 0.7, east - 1.8, { flare: 0.3, bevel: 0.06 })

	// The high bridge is watched along two diagonals. Carry the north
	// perch off the red arcade and the south one out over the gate.
	block(red, -2.22, -5.42, 1.4, 1.8, west - 1.7, west - 0.83)
	block(ochre, -2.52, -4.55, 1.84, 2.78, west - 0.92, west - 0.34)
	block(celadon, -2.65, -3.68, 2.56, 4, west - 0.42, west, 0.08)
	block(celadon, -2.05, 11.12, 1.65, 1.72, west - 1.31, west - 0.66)
	block(red, -2.05, 11.63, 2.04, 2.04, west - 0.77, west - 0.34)
	block(pale, -2.05, 12.05, 2.66, 3.08, west - 0.42, west, 0.08)

	// Beyond the plinth the outer vaults stand across a deep slot of sky, each the dark heart of
	// a bundle of tall slabs. Their tops can be reached from the roof with two dashes.
	vault(red, -14.6, 6.4, 11.2, 1.6, -6, 9.1, 4.7, 2.9, { flare: 0.8 })
	vault(dark, -21, 6.8, 5.45, 5.7, -12, 18, 1.33, 12, { flare: 2, bevel: 0.22 })
	vault(dark, -18.4, 0.35, 6.3, 5, -12, 22, 1.65, 14.6, { flare: 2.2 })
	vault(dark, -13.6, -11.2, 7.4, 6, -12, 21, 2.25, 15.2, { flare: 1.3 })
	vault(dark, 3.3, -18, 10.8, 6.2, -15, 23.6, 1.3, 16.8, { flare: 2.1 })
	vault(dark, 15, -12, 6.7, 5.3, -12, 20.5, 1.68, 11.7, { flare: 1.6 })
	vault(dark, 18, -5.7, 5.2, 4.5, -12, 13.5, 0.68, 10, { flare: 1.5 })
	vault(dark, 23, 3, 9, 7, -12, 15.3, 2.55, 8, { flare: 2 })
	block(ochre, 22.5, 2.5, 6, 5, 15, 17.5, 0.33)
	dome(pale, 22.5, 2.5, 17.44, 2.25, { walkable: true })
	world.backdrop()
	geometry.forms.push(...heltborgTowers(block))
	world.backdrop(false)

	return {
		seed: 319,
		herons: true,
		spawn: { x: 0, z: 34, pitch: 0.21 },
		boxes: [],
		buildings,
		jars: [
			// Only the balcony has a shot at the approach through the flock.
			{
				preset: 'big',
				x: 6.3,
				y: east,
				z: 11.95,
				fireAt: 4,
				opening: { range: 32, z: 38, flight: 1.35 },
			},
			// The centre sees the gate. The others cover the west flight,
			// the far side of the red piers and the turn onto the east stair.
			{ preset: 'tall', x: 0, y: tier, z: -3.72, fireAt: 2, opening: { range: 12 } },
			{ preset: 'big', x: -7.25, y: tier, z: -6.4, fireAt: 3.1, opening: { range: 9 } },
			{ preset: 'small', x: -3.35, y: tier, z: -7.6, fireAt: 4.2, opening: { range: 5 } },
			{ preset: 'tall', x: 6.85, y: tier, z: -7.5, fireAt: 5.3, opening: { range: 8 } },
			// A low throw from the far end of the inner shelf, where you see her from the
			// foot of the stair, a puffer behind the return,
			// then the long bill of Botijo through the window on the right.
			{ preset: 'big', x: 3, y: east, z: 3.2, fireAt: 6.4, opening: { range: 7.6 } },
			{ preset: 'small', x: 5.6, y: east, z: 6.65, fireAt: 7.5, opening: { range: 5.2 } },
			{ preset: 'tall', x: 12.35, y: east, z: 7.45, fireAt: 8.6, opening: { range: 7.2 } },
			// Return fire across the well, over the gate and from the west turn. The first holds
			// his fire until you are off the east stair, which has its back to him. The second
			// is behind you on every flight, so he waits until you look his way.
			{
				preset: 'tall',
				x: -2.65,
				y: west,
				z: -2.95,
				fireAt: 9.7,
				opening: { range: 13.4, above: east },
			},
			{
				preset: 'tall',
				x: -2.05,
				y: west,
				z: 12.22,
				fireAt: 10.8,
				opening: { range: 7.2, seen: true },
			},
			{ preset: 'small', x: -7.85, y: west, z: 7.75, fireAt: 11.9, opening: { range: 5.5 } },
			// Above the bridge the gallery and eastern end of the span are occupied.
			{ preset: 'small', x: 6.75, y: span, z: -3.75, fireAt: 7.5, opening: { range: 10 } },
			{ preset: 'big', x: 6.95, y: gallery, z: 7.6, fireAt: 9, opening: { range: 10 } },
		],
		zones: [
			{
				x: -6.45,
				y: span,
				z: -5.3,
				r: 2.15,
				preset: 'tall',
				// He waits for the stair that climbs towards him.
				opening: { range: 12, above: west },
				firstAt: 6,
				interval: 1,
				count: 1,
				waitForDefeat: false,
			},
			{
				x: -7.4,
				y: roof,
				z: 1.55,
				r: 2.85,
				preset: 'small',
				firstAt: 10,
				interval: 0.5,
				count: 2,
				waitForDefeat: true,
				// After the Puffers, the sentries you passed come up one by one.
				rally: { delay: 0.18, drop: { lift: 1.45, time: 0.8 } },
			},
		],
		// Cross the causeway, then the bridge over the gate to the west stair.
		// If a landing is under fire, the next quiet one still counts.
		checkpoint({ player: p, balls, jars, herons }, previous) {
			if (previous === 2 || !p.grounded || p.dash > 0) return
			const lower = p.z <= 12 && (p.y === 0 || p.y === tier || p.y === east)
			// The detached ochre roof to the west is level with the east gallery.
			const upper =
				(p.y === west && p.x <= -4.5 && p.z >= 5) || p.y === span || (p.y === gallery && p.x > 0)
			if (!upper && (!lower || previous)) return
			// Let go of the keys and the remaining stride must stop on stone.
			if (Math.hypot(p.vx, p.vz) / T.accel > T.radius) return
			if (balls.some((b) => b.owner === 'jar' && !b.bounced)) return
			const close = ({ x, y, z }) => Math.hypot(x - p.x, y - p.y, z - p.z) < T.melee
			if (herons.some((b) => b.downAt === null && (b.attackAt !== null || close(b)))) return
			if (jars.some((j) => j.alive && (j.windup > 0 || close(j)))) return
			if (supported(geometry, p.x, p.y, p.z, T.radius)) return upper ? 2 : 1
		},
		floors: [0, tier, 2 * tier, 3 * tier, span, gallery, roof],
		...geometry,
	}
}

// Through the potter's gate you look up at the south face of the next court.
// Move the whole aqueduct, including its ivory water tower, between the two views.
// The deck stays put; only the placed buildings on it follow the draft.
export function buildApproachCourt(
	level,
	buildings = levels[level - 1]?.buildings,
	connected = false,
) {
	if (level !== 1 && level !== 2) return
	const world = clayWorld()
	if (level === 1) {
		pottersYard(world, buildings)
		// In the World the real aqueduct stands across the bridge.
		if (!connected) {
			world.backdrop()
			aqueduct(world, -28, 4.5)
			// Seen across the gap: the next court's buildings as it was authored.
			placePieces(world, levels[1].buildings, { x: 0, y: 4.5, z: -28 })
		}
	} else {
		aqueduct(world, 0, 0, buildings, { skipChannel: connected })
	}
	return { approach: true, floors: [0], buildings, ...world.geometry }
}

// Split a horizontal kerb span around optional doorway gaps [centre, halfWidth].
export function kerbSpan(emit, start, end, gaps = [], minLength = 0.15) {
	let lo = start
	for (const [c, half] of [...gaps].sort((a, b) => a[0] - b[0])) {
		const a = Math.max(lo, c - half)
		if (a - lo > minLength) emit((lo + a) / 2, a - lo)
		lo = Math.max(lo, c + half)
	}
	if (end - lo > minLength) emit((lo + end) / 2, end - lo)
}

// The gate, the west arcade and the kiln are placed pieces; the yard and its kerbs are not.
export function pottersYard(world, buildings, { northGaps = [], eastGaps = [] } = {}) {
	const { block } = world
	block(ochre, -6, 4, 14, 17, -10, 0, 0.18)
	placePieces(world, buildings)
	// The potter keeps her warm kiln; the front of her gate takes the ferry's carp.
	for (const form of world.geometry.forms) {
		if (form.piece === 'gate' && form.clay === red) form.clay = white
		if (form.piece === 'arcade') form.clay = 'lagoon'
	}
	for (const [x, gaps] of [
		[-12.48, []],
		[0.48, eastGaps],
	])
		kerbSpan((z, d) => block(celadon, x, z, 0.42, d, -0.4, 0.65, 0.08), -4, 12, gaps)
	kerbSpan((x, w) => block(red, x, -3.95, w, 0.46, -0.4, 0.48, 0.09), -12.3, 0.3, northGaps)
	block(red, -6, 11.95, 12.6, 0.46, -0.4, 0.48, 0.09)
}

// The Aqueduct's ivory shaft, from the deck: a tall arch with three small windows above it.
export const waterTower = {
	x: -1.25,
	z: -9.4,
	w: 5.2,
	d: 2.55,
	low: -22,
	top: 12.85,
	radius: 1.06,
	spring: 7.4,
	options: {
		rise: 1.75,
		flare: 1.5,
		bow: -0.65,
		lights: [-1, 0, 1].map((x) => [x, 9.9, 0.29, 11.8, 0.32]),
	},
}

export function aqueduct(
	world,
	z,
	y,
	buildings = [],
	{
		southGaps = [],
		westGaps = [],
		eastGaps = [],
		northGaps = [],
		skipChannel = false,
		footedTower = false,
	} = {},
) {
	const { block, vault, backdrop } = world
	// Two sand walks either side of a flush celadon channel. The three abutting
	// slabs are also the walking surface, right out to the coping.
	block(pale, -11.375, z + 4.5, 9.75, 17, y - 0.9, y, 0.05)
	block(celadon, -5.5, z + 4.5, 2, 17, y - 0.9, y, 0.04)
	block(pale, 0.875, z + 4.5, 10.75, 17, y - 0.9, y, 0.05)
	kerbSpan(
		(cz, d) => block(celadon, -15.75, cz, 0.45, d, y - 0.5, y + 0.62, 0.09),
		z - 3.7,
		z + 12.7,
		westGaps,
	)
	kerbSpan(
		(cz, d) => block(celadon, 5.75, cz, 0.45, d, y - 0.5, y + 0.62, 0.09),
		z - 3.7,
		z + 12.7,
		eastGaps,
	)
	kerbSpan(
		(cx, w) => block(celadon, cx, z - 3.5, w, 0.48, y - 0.5, y + 0.42, 0.09),
		-15.55,
		5.55,
		northGaps,
	)
	kerbSpan(
		(cx, w) => block(celadon, cx, z + 12.5, w, 0.48, y - 0.5, y + 0.42, 0.09),
		-15.55,
		5.55,
		southGaps,
	)
	for (const x of [-12.5, -5, 2.5]) {
		vault(ochre, x, z + 4.5, 7.5, 16.6, y - 22, y - 0.82, 2.85, y - 5, { rise: 3.35, bevel: 0.16 })
	}
	placePieces(world, buildings)
	for (const form of world.geometry.forms) {
		if (form.piece !== 'gate') continue
		if (form.clay === red) form.clay = 'indigo'
		else if (form.clay === celadon) form.clay = white
	}

	backdrop()
	// The high channel continues behind the two spouts. Three little lights
	// and the crooked crown pick out the same tower from down in the yard.
	if (!skipChannel) {
		for (const x of [-20, -12.5, -5, 2.5, 10]) {
			vault('indigo', x, z - 11.8, 7.5, 2.5, y - 22, y + 3.3, 3, y - 1.05, { rise: 3.5 })
		}
		block(celadon, -5, z - 11.8, 37.5, 2.7, y + 3.24, y + 3.7, 0.1)
	}
	// In the World the tower is reachable from the deck, so its stone takes feet, and
	// aqueduct-tower.js raises the shaft itself around the room behind the lit window.
	if (footedTower) backdrop(false)
	else {
		const { x, z: tz, w, d, low, top, radius, spring, options } = waterTower
		vault(white, x, z + tz, w, d, y + low, y + top, radius, y + spring, liftLights(options, y))
	}
	block(white, -0.45, z - 9.4, 3.25, 2.18, y + 12.7, y + 13.95)
	block(white, -1.75, z - 7.8, 3.2, 1.15, y + 4.4, y + 4.82, 0.08)
}
