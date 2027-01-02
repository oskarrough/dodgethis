import * as THREE from 'three'
import { clayWorld, kerbSpan, mirrorWorld, seatKerbs } from './architecture.js'
import { clayPalette } from './light.js'

const sun = new THREE.Vector3(...clayPalette.light.dir).divideScalar(clayPalette.light.dir[1])

// Compute a local sun-plate frame covering an island's forms with margin for cast shadows.
export function localPrint(forms, n = 320) {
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

// Keep slab tops off exact y = 0 so every step enters stoneware rather than base.
const safeY = (y) => (Math.abs(y) < 1e-4 ? 0.002 : y)

function kerbEdge(w, clay, y, axis, fixed, start, end, gaps) {
	const alongZ = axis === 'z'
	function strip(mid, span) {
		w.block(
			clay,
			alongZ ? fixed : mid,
			alongZ ? mid : fixed,
			alongZ ? 0.28 : span,
			alongZ ? span : 0.28,
			y - 0.35,
			safeY(y + 0.36),
			0.05,
		)
	}
	kerbSpan(strip, start, end, gaps, 0.16)
}

// The bridges between islands have wider arches and lower kerbs on the stairs.
const islandBridge = { width: 3.2, kerb: 'biscuit', stairKerb: 0.3, archSpan: 5.5, archDrop: 0.65 }
const route = { width: 3.4, kerb: 'celadon', stairKerb: 0.32, archSpan: 5.2, archDrop: 0.68 }

export function addBridge(local, collision, spec) {
	buildSpan(local, collision, islandBridge, spec)
}

export function addSpan(local, collision, spec) {
	buildSpan(local, collision, route, spec)
}

export function bridgeSteps(dy, stepHeight = 0.225) {
	return Math.abs(dy) < 1e-4 ? 0 : Math.max(1, Math.ceil(Math.abs(dy) / stepHeight))
}

// Stone bridge or stepped flight with side kerbs and oxide viaduct arches underneath.
function buildSpan(
	local,
	collision,
	style,
	{
		from,
		to,
		width = style.width,
		clay = 'sand',
		kerb = style.kerb,
		kerbTrimStart = 0,
		kerbTrimEnd = 0,
		southOpening,
		westOpening,
		stepHeight,
		arches = true,
		retreat,
	},
) {
	const [x0, y0, z0] = from
	const [x1, y1, z1] = to
	const alongZ = Math.abs(z1 - z0) >= Math.abs(x1 - x0)
	const len = alongZ ? Math.abs(z1 - z0) : Math.abs(x1 - x0)
	const dy = y1 - y0
	const steps = bridgeSteps(dy, stepHeight)
	const w = mirrorWorld(local, collision)
	const kerbW = 0.26
	const kerbOff = width / 2 + kerbW / 2

	if (steps === 0) {
		const cx = (x0 + x1) / 2
		const cz = (z0 + z1) / 2
		const top = safeY(y0)
		w.block(
			clay,
			cx,
			cz,
			alongZ ? width : len + 0.16,
			alongZ ? len + 0.16 : width,
			top - 0.85,
			top,
			0.06,
		)
		const kLen = Math.max(0.2, len - kerbTrimStart - kerbTrimEnd)
		const shift = (kerbTrimStart - kerbTrimEnd) / 2
		const dir = alongZ ? Math.sign(z1 - z0) : Math.sign(x1 - x0)
		const kcx = alongZ ? cx : cx + dir * shift
		const kcz = alongZ ? cz + dir * shift : cz
		for (const s of [-1, 1]) {
			if (alongZ && s === -1 && westOpening) {
				kerbEdge(w, kerb, y0, 'z', kcx - kerbOff, kcz - kLen / 2, kcz + kLen / 2, [westOpening])
				continue
			}
			w.block(
				kerb,
				alongZ ? kcx + s * kerbOff : kcx,
				alongZ ? kcz : kcz + s * kerbOff,
				alongZ ? kerbW : kLen,
				alongZ ? kLen : kerbW,
				top - 0.6,
				safeY(top + 0.34),
				0.05,
			)
		}
	} else {
		const tread = len / steps
		// Heltborg's last tread meets the landing flush. Only the flight beyond it leads away.
		const flight = retreat ? mirrorWorld(local, retreat) : w
		for (let i = 0; i < steps; i++) {
			const stone = i === steps - 1 ? w : flight
			const t = (i + 0.5) / steps
			const cx = x0 + (x1 - x0) * t
			const cz = z0 + (z1 - z0) * t
			const top = safeY(y0 + dy * ((i + 1) / steps))
			const slab = tread + 0.04
			stone.block(clay, cx, cz, alongZ ? width : slab, alongZ ? slab : width, top - 0.9, top, 0.035)
			if (i === 0 && kerbTrimStart >= tread) continue
			if (i === steps - 1 && kerbTrimEnd >= tread) continue
			for (const s of [-1, 1]) {
				if (s === 1 && southOpening && Math.abs(cx - southOpening) < 1.25 + tread / 2) continue
				stone.block(
					kerb,
					alongZ ? cx + s * kerbOff : cx,
					alongZ ? cz : cz + s * kerbOff,
					alongZ ? kerbW : slab,
					alongZ ? slab : kerbW,
					top - 0.65,
					safeY(top + style.stairKerb),
					0.04,
				)
			}
		}
	}

	if (!arches) return
	const spanCount = Math.max(1, Math.round(len / style.archSpan))
	const spanLen = len / spanCount
	local.backdrop()
	for (let i = 0; i < spanCount; i++) {
		const t = (i + 0.5) / spanCount
		const cx = x0 + (x1 - x0) * t
		const cz = z0 + (z1 - z0) * t
		const archTop =
			Math.min(y0, y1) +
			Math.abs(dy) * (dy >= 0 ? i / spanCount : (spanCount - 1 - i) / spanCount) -
			style.archDrop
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

// Terrace slab with deep masonry plinth and split-around-doorway perimeter kerbs.
export function addTerrace(
	local,
	collision,
	{ cx, cz, y, w: width, d: depth, clay = 'slate', kerb = 'celadon', gaps = {}, plinthDepth = 15 },
) {
	const mw = mirrorWorld(local, collision)
	const top = safeY(y)
	mw.block(clay, cx, cz, width, depth, top - plinthDepth, top, 0.12)
	const firstKerb = local.geometry.forms.length
	const x0 = cx - width / 2
	const x1 = cx + width / 2
	const z0 = cz - depth / 2
	const z1 = cz + depth / 2
	kerbEdge(mw, kerb, top, 'x', z0 + 0.14, x0, x1, gaps.north)
	kerbEdge(mw, kerb, top, 'x', z1 - 0.14, x0, x1, gaps.south)
	kerbEdge(mw, kerb, top, 'z', x0 + 0.14, z0, z1, gaps.west)
	kerbEdge(mw, kerb, top, 'z', x1 - 0.14, z0, z1, gaps.east)
	seatKerbs(top, local.geometry.forms.slice(firstKerb))
}

// Register solid collision for the existing skyline greatGate piers and soffit without drawing
// a duplicate mesh, so both walking and thrown balls meet the real arch stone physically.
function addGreatGateCollision(collision) {
	// Matches greatGate() in skyline.js: centre x=-30, z=-45..-36, opening r=24, spring=18, rise=45.
	collision.vault('porcelain', -30, -40.5, 68, 9.52, -18, 93, 23.76, 18, { rise: 44.76 })
	// Upper east step of greatGate() from y=93..105 (local x=-10..32 -> world x=-40..+2).
	collision.block('porcelain', -19, -40.5, 42.48, 9.52, 93, 105.24)
	// South-face projecting cornice at y=64 and flanking sandstone pilasters in skyline.js.
	collision.block('porcelain', -30, -36, 68, 3, 63.6, 64.4)
	collision.block('porcelain', -61, -36, 3, 6, -18, 90)
	collision.block('porcelain', -1, -36, 6, 8, -18, 76.5)
}

export function makeSegment(name, build, joins) {
	const local = clayWorld()
	build(local)
	return {
		name,
		...(joins && { joins }),
		level: 0,
		offset: { x: 0, y: 0, z: 0 },
		forms: local.geometry.forms,
		parts: [],
		print: localPrint(local.geometry.forms, 512),
	}
}

// Walkable route from L8's north door, sweeping past Heltborg's west flank, passing through
// the real skyline Great Gate (x = -30, z = -36..-45), and rising to a far Belvedere looking
// back through the arch at Heltborg.
export function buildArchRoute(collision, apart, tinaja) {
	addGreatGateCollision(collision)

	const approach = makeSegment('arch-route-approach', (local) => {
		const w = mirrorWorld(local, collision)

		// 1A. Descent out of L8's north doorway (y: 0.9 -> -0.9) into open air beside Heltborg.
		addSpan(local, collision, {
			from: [-29.5, 0.9, apart ? 24.85 : 26.75],
			to: [-29.5, -0.9, 17.4],
			width: 3.4,
			clay: 'sand',
			kerb: 'celadon',
		})

		// 1B. Cloud-lip turn landing facing Heltborg's west towers and the distant gate.
		addTerrace(local, collision, {
			cx: -29.5,
			cz: 14.6,
			y: -0.9,
			w: 5.6,
			d: 5.6,
			clay: 'slate',
			kerb: 'celadon',
			gaps: { south: [[-29.5, 1.75]], west: [[14.6, 1.65]] },
		})
		// Corner bastion pier anchoring the turn visually without obstructing the skyline.
		w.block('biscuit', -27.25, 12.35, 1.1, 1.1, -12, 1.25, 0.08)
		w.block('porcelain', -27.25, 12.35, 1.22, 1.22, 1.2, 1.48, 0.06)

		// 1C. Short westward span swinging clear of Heltborg's western cliff vaults.
		addSpan(local, collision, {
			from: [-32.3, -0.9, 14.6],
			to: [-39.0, -0.9, 14.6],
			width: 3.2,
			clay: 'sand',
			kerb: 'oxide',
		})

		// 1D. West knuckle landing turning north.
		addTerrace(local, collision, {
			cx: -41.4,
			cz: 14.6,
			y: -0.9,
			w: 4.8,
			d: 4.8,
			clay: 'slate',
			kerb: 'biscuit',
			gaps: { east: [[14.6, 1.65]], north: [[-41.4, 1.75]] },
		})

		// 1E. Long climbing viaduct running north past Heltborg's flank (y: -0.9 -> 1.8).
		addSpan(local, collision, {
			from: [-41.4, -0.9, 12.2],
			to: [-41.4, 1.8, -1.6],
			width: 3.4,
			clay: 'sand',
			kerb: 'celadon',
		})
	})

	const passage = makeSegment('arch-route-passage', (local) => {
		const w = mirrorWorld(local, collision)

		// 2A. Mid-way gatehouse terrace framing the Great Gate inside a small ceramic arch.
		addTerrace(local, collision, {
			cx: -41.4,
			cz: -5.2,
			y: 1.8,
			w: 6.4,
			d: 7.2,
			clay: 'slate',
			kerb: 'celadon',
			gaps: { south: [[-41.4, 1.75]], north: [[-41.4, 1.75]] },
		})
		w.vault('oxide', -41.4, -5.2, 6.4, 1.35, 1.72, 8.2, 2.05, 5.05, {
			rise: 1.95,
			flare: 0.24,
			bevel: 0.11,
		})
		w.block('celadon', -41.4, -5.2, 6.68, 1.56, 8.12, 8.5, 0.08)
		// Slender west lantern pier giving the viaduct a crisp silhouette from Heltborg and L2.
		w.block('porcelain', -44.85, -5.2, 2.2, 1.85, 1.72, 5.4, 0.08)
		w.vault('porcelain', -44.85, -5.2, 2.05, 1.75, 5.32, 11.4, 0.42, 8.85, {
			rise: 0.85,
			flare: 0.14,
			bow: -0.1,
			bevel: 0.08,
		})
		w.block('oxide', -44.85, -5.2, 1.75, 1.56, 11.3, 11.74, 0.06)
		w.dome('porcelain', -44.85, -5.2, 11.7, 0.64)

		// 2B. North-west gallery run clear of Heltborg's flank.
		addSpan(local, collision, {
			from: [-41.4, 1.8, -8.8],
			to: [-41.4, 1.8, -17.6],
			westOpening: tinaja && [tinaja.z, tinaja.width / 2],
			width: 3.4,
			clay: 'sand',
			kerb: 'biscuit',
		})

		if (tinaja)
			addBridge(local, collision, {
				from: [tinaja.x, tinaja.y, tinaja.z],
				to: [-43.1, 1.8, tinaja.z],
				clay: 'porcelain',
				kerb: 'jade',
			})

		// 2C. Turn-in landing facing back east across Heltborg's north cliff.
		addTerrace(local, collision, {
			cx: -41.4,
			cz: -20.2,
			y: 1.8,
			w: 5.2,
			d: 5.2,
			clay: 'slate',
			kerb: 'celadon',
			gaps: {
				south: [[-41.4, 1.75]],
				east: [[-20.2, 1.75]],
				west: [[-20.2, 1.3]],
				north: [[-42.3, 1.2]],
			}, // west to the Wheel, north to the kiln
		})

		// 2D. Broad eastward step-up onto the Great Gate's central axis (y: 1.8 -> 2.7).
		addSpan(local, collision, {
			from: [-38.8, 1.8, -20.2],
			to: [-32.0, 2.7, -20.2],
			width: 3.4,
			clay: 'sand',
			kerb: 'celadon',
		})

		// 2E. Gate forecourt terrace with flanking sentinel plinths lining up the arch opening.
		addTerrace(local, collision, {
			cx: -29.0,
			cz: -20.2,
			y: 2.7,
			w: 6.0,
			d: 6.4,
			clay: 'slate',
			kerb: 'celadon',
			gaps: { west: [[-20.2, 1.75]], north: [[-29.0, 1.85]], east: [[-20.2, 0.65]] }, // the workshop's door
		})
		for (const x of [-31.5, -26.5]) {
			w.block('biscuit', x, -22.95, 0.85, 0.85, 2.65, 3.95, 0.07)
			w.block('celadon', x, -22.95, 0.96, 0.96, 3.9, 4.18, 0.05)
		}

		// 2F. Approach span carrying straight to the south shadow-line of the Great Gate.
		addSpan(local, collision, {
			from: [-29.0, 2.7, -23.4],
			to: [-29.0, 2.7, -34.2],
			width: 3.6,
			clay: 'sand',
			kerb: 'celadon',
		})

		// 2G. Ceremonial entrance stair rising into the Great Gate opening (y: 2.7 -> 3.6).
		// Short return kerbs bridge the width change from 3.6 m span to 5.4 m stair.
		kerbEdge(w, 'celadon', 2.7, 'x', -34.2, -31.96, -26.04, [[-29.0, 1.85]])
		addSpan(local, collision, {
			from: [-29.0, 2.7, -34.2],
			to: [-29.0, 3.6, -38.2],
			width: 5.4,
			clay: 'porcelain',
			kerb: 'celadon',
			arches: false,
		})

		// Widened crossing hall directly beneath the 48 m x 63 m Great Gate vault (z = -36..-45).
		addTerrace(local, collision, {
			cx: -29.0,
			cz: -42.5,
			y: 3.6,
			w: 6.4,
			d: 8.6,
			clay: 'slate',
			kerb: 'celadon',
			gaps: { south: [[-29.0, 2.75]], north: [[-29.0, 1.75]], east: [[-45.4, 0.95]] }, // Ippo’s trail
		})
		// Low porcelain viewing plinths flanking the crossing inside the arch's scale.
		for (const x of [-31.65, -26.35]) {
			w.block('porcelain', x, -42.5, 0.56, 3.2, 3.55, 4.04, 0.06)
		}
		// Double-vaulted oxide undercroft beneath the crossing hall.
		for (const z of [-36.2, -40.5, -44.8]) {
			local.vault('oxide', -29.0, z, 4.4, 5.6, -15, 2.9, 1.55, 0.4, {
				side: true,
				rise: 1.65,
				bevel: 0.12,
			})
		}
	})

	const belvedere = makeSegment('arch-route-belvedere', (local) => {
		const w = mirrorWorld(local, collision)

		// 3A. North exit span stepping out past the Great Gate into the open cloud sea.
		addSpan(local, collision, {
			from: [-29.0, 3.6, -46.8],
			to: [-29.0, 3.6, -56.6],
			width: 3.4,
			clay: 'sand',
			kerb: 'biscuit',
		})

		// 3B. Broad west-shifting terrace setting up the look-back axis through the arch.
		addTerrace(local, collision, {
			cx: -32.2,
			cz: -59.5,
			y: 3.6,
			w: 9.6,
			d: 5.8,
			clay: 'slate',
			kerb: 'celadon',
			gaps: { south: [[-29.0, 1.75]], north: [[-34.5, 2.05]] },
		})

		// 3C. Final wide ceremonial climb (4 long terrace treads, y: 3.6 -> 4.5).
		addSpan(local, collision, {
			from: [-34.5, 3.6, -62.4],
			to: [-34.5, 4.5, -72.4],
			width: 4.0,
			clay: 'sand',
			kerb: 'celadon',
		})

		// 3D. Far Belvedere: open south terrace looking straight back through the Great Gate at Heltborg.
		addTerrace(local, collision, {
			cx: -34.5,
			cz: -77.6,
			y: 4.5,
			w: 11.4,
			d: 10.4,
			clay: 'slate',
			kerb: 'celadon',
			gaps: { south: [[-34.5, 2.05]] },
		})

		// Two-stepped north dais so the look-back rises cleanly above the south viewing kerb.
		w.block('sand', -34.5, -80.4, 8.4, 4.4, 4.42, 4.725, 0.05)
		w.block('porcelain', -34.5, -80.9, 7.4, 3.4, 4.68, 4.95, 0.05)

		// Open three-bay porcelain colonnade on the far north rim, framing sky behind the viewer.
		for (const x of [-37.1, -34.5, -31.9]) {
			w.vault('porcelain', x, -82.05, 2.6, 0.92, 4.9, 9.15, 0.95, 7.2, {
				rise: 1.05,
				bevel: 0.08,
			})
		}
		w.block('celadon', -34.5, -82.05, 8.4, 1.16, 9.1, 9.48, 0.07)
		w.block('oxide', -34.5, -82.05, 2.5, 1.02, 9.44, 10.18, 0.07)
		w.dome('porcelain', -34.5, -82.05, 10.14, 0.68)

		// Quiet stone bench along the west edge and low flanking bollards at the south arrival.
		w.block('biscuit', -39.2, -76.2, 1.15, 3.2, 4.45, 4.95, 0.06)
		w.block('celadon', -39.2, -76.2, 1.24, 3.3, 4.92, 5.06, 0.04)
		for (const x of [-36.95, -32.05]) {
			w.block('biscuit', x, -72.85, 0.72, 0.72, 4.45, 5.2, 0.06)
			w.block('celadon', x, -72.85, 0.82, 0.82, 5.16, 5.36, 0.05)
		}

		// Arched undercroft piers descending from the Belvedere into the clouds.
		for (const x of [-37.5, -34.5, -31.5]) {
			local.vault('oxide', x, -77.6, 3.0, 9.8, -15, 3.7, 1.05, 0.5, {
				rise: 1.35,
				bevel: 0.1,
			})
		}
	})

	return [approach, passage, belvedere]
}
