// The Orchard's loft. The stair by the west bridge climbs to the crown of the red arch, where an
// ivory arch stands at the north edge and frames a small house across the drop. A bell hangs behind
// its bars. Step on the plate at the other end of the crown and the ivory arch opens into the house
// instead, just past those bars: straight ahead is bare wall, and the bell is round the corner to
// the left. A throw off that wall rings it, and then the way stays open.
//
// A small chair lives in there, by the west window (creatures/chair.js). A ball going by sends it
// into the corner, where it lands on a plate and holds the way open too, until it has heard you walk
// a few steps. It cannot hear you jump. A third plate lies under the arch inside, so whoever is in
// the house can always leave. Nothing here is saved.
//
// World coordinates. The crown is the Orchard's roof in upper-courts.js, whose deck stands at -1.8.
import { makeSegment } from './arch-route.js'

const id = 'orchard:loft'
const y = 3.63
const middle = -30.64 // the crown's own middle, and the house's arch in line with it
const arch = 52.1
const balcony = { west: -32.3, east: -29.25, north: 51, south: 52.74 }
// The house's inner faces.
const room = { west: -34.4, east: -29.2, north: 42.3, south: 47 }
const mouth = 46.3 // 0.7 m off the south wall, so a walker's eye can cross it
const bars = { west: -34.1, east: -32.3, low: 0.55, high: 1.95 }
const view = { north: 42.75, south: 45.1, sill: 0.85, eaves: 1.95 } // too narrow for a walker
const ceiling = 2.75
const base = -11

export const loftChair = {
	home: { x: -32.2, y, z: 43.4 },
	hide: { x: -29.95, y, z: 43 },
}

// Append after every other world device so earlier ones keep their slots in saved frames.
export function loftDevices() {
	const to = [id]
	return [
		{ device: 'plate', x: middle, y, z: 56.85, to },
		{ device: 'plate', x: middle, y, z: mouth - 0.4, to },
		{ device: 'plate', x: -29.97, y, z: 43.07, to },
		{ device: 'target', x: -33.2, y, z: 45.75, r: 0.42, to, stays: true },
		{ device: 'portal', id, x: middle, y, z: arch, turn: 0 },
		{ device: 'portal', id, x: middle, y, z: mouth, turn: 2 },
	]
}

export function buildOrchardLoft(collision) {
	return makeSegment('orchard-loft', (local) => {
		const both = [local, collision]
		const box = (clay, x0, x1, z0, z1, low, top, bevel = 0.05) => {
			for (const w of both)
				w.block(clay, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y + low, y + top, bevel)
		}
		const vault = (clay, x, z, w, d, low, top, radius, spring, options) => {
			for (const to of both)
				to.vault(clay, x, z, w, d, y + low, y + top, radius, y + spring, options)
		}
		const frame = (z, deep) =>
			vault('porcelain', middle, z, 2.6, deep, 0, 2.5, 1, 1, { rise: 1.02, bevel: 0.05 })

		// The crown runs on a stride past the arch, on two corbels.
		const b = balcony
		box('sand', b.west, b.east, b.north, b.south, -0.42, 0)
		box('oxide', b.west + 0.25, b.east - 0.25, b.north + 0.45, b.south, -1, -0.42)
		box('oxide', b.west + 0.5, b.east - 0.5, b.north + 1, b.south, -1.7, -1)
		box('celadon', b.west, b.east, b.north, b.north + 0.24, -0.1, 0.34)
		for (const [x0, x1] of [
			[b.west, b.west + 0.24],
			[b.east - 0.24, b.east],
		])
			box('celadon', x0, x1, b.north, b.south, -0.1, 0.34)
		frame(arch, 0.4)

		// The house: floor, back wall, east wall, the west wall about its window, the front about its bars.
		const { west, east, north, south } = room
		const t = 0.4
		box('sand', west - t, east + t, north - t, south + t, -0.5, 0)
		box('biscuit', west - t, east + t, north - t, north, 0, ceiling)
		box('biscuit', east, east + t, north, south, 0, ceiling)
		box('biscuit', west - t, west, north, view.north, 0, ceiling)
		box('biscuit', west - t, west, view.south, south, 0, ceiling)
		box('biscuit', west - t, west, view.north, view.south, 0, view.sill)
		box('biscuit', west - t, west, view.north, view.south, view.eaves, ceiling)
		box('biscuit', west - t, bars.west, south, south + t, 0, ceiling)
		box('biscuit', bars.east, east + t, south, south + t, 0, ceiling)
		box('biscuit', bars.west, bars.east, south, south + t, 0, bars.low)
		box('biscuit', bars.west, bars.east, south, south + t, bars.high, ceiling)
		// A ball is 0.28 m across and the gaps are 0.2.
		const count = 7
		const pitch = (bars.east - bars.west) / count
		for (let i = 1; i < count; i++) {
			const x = bars.west + i * pitch
			box('umber', x - 0.03, x + 0.03, south + 0.17, south + 0.23, bars.low, bars.high, 0.01)
		}
		frame(mouth, 0.3)

		// The chair's table under the window.
		box('umber', west + 0.05, west + 0.6, 43.1, 43.7, 0.4, 0.47, 0.02)
		box('umber', west + 0.25, west + 0.4, 43.3, 43.5, 0, 0.4, 0.02)
		local.dome('oxide', west + 0.32, 43.42, y + 0.47, 0.1)

		box('porcelain', west - 0.6, east + 0.6, north - 0.6, south + 0.6, ceiling, ceiling + 0.28)
		const cx = (west + east) / 2
		const cz = (north + south) / 2
		box('oxide', cx - 1.7, cx + 1.7, cz - 1.5, cz + 1.5, ceiling + 0.28, ceiling + 0.75, 0.1)
		for (const w of both) w.dome('porcelain', cx, cz, y + ceiling + 0.7, 1.35)
		// It stands on a pier of its own, like the viaducts either side.
		vault('oxide', cx, cz, 5.2, 4.4, base - y, -0.45, 1.6, -3.6, { rise: 1.6, bevel: 0.1 })
	})
}
