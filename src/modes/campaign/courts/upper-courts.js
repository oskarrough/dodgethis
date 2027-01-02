import { highBastion, tiledWalls } from './high-bastion.js'

const ivory = 'porcelain'
const red = 'oxide'
const ochre = 'biscuit'

// The box order is the authored plan: north, south, west, east, then the interior.
// Keep the full throwing volume clear. The upper storeys stand on the far side
// of the perimeter, never above the infield, even where an arch spans two lanes.
export function upperCourts(level, boxes, kit) {
	if (level === 6) sluice(boxes, kit)
	if (level === 7) orchard(boxes, kit)
	if (level === 8) belfry(boxes, kit)
	if (level === 9) highBastion(boxes, kit)
	if (level === 10) tiledWalls(boxes, kit)
}

// The Sluice's lookout: a teal door in the south wall, just east of the little bell's first corner,
// gives onto a kerbed landing over the valley. Nobody wired it for the bell. Its plate lies in the
// pocket behind the low head wall, the bell's favourite nook (creatures/little-bell.js), so the door
// stands open whenever the bell is hiding there and shuts the moment it is flushed out. Leave it be
// and walk round; a second plate on the landing lets you back in. Court coordinates, as in levels.json.
// Out there, in an iron cage, sits a smaller bell. That same plate sinks the cage door.
export const sluiceLookout = { x: 23.6, z: -7.75, width: 1.6, height: 2.75 } // the lintel's foot
export const sluiceLanding = { x: 23.5, z: -5.5, w: 4, d: 4 } // flush with the wall's outer face
export const sluiceCage = { x: 24.2, z: -4.6, half: 0.55, top: 1.15, id: 'sluice:cage-door' } // door on its west face
const nookPlate = { x: 33.45, z: -9.25 } // under the bell, hidden or peeking

export function sluiceLookoutDevices({ x, y, z }) {
	const id = 'sluice:lookout-door'
	const door = sluiceLookout
	return [
		{
			device: 'door',
			id,
			x: door.x + x,
			y,
			z: door.z + z,
			halfX: door.width / 2,
			halfZ: 0.25,
			height: door.height,
		},
		{ device: 'plate', x: nookPlate.x + x, y, z: nookPlate.z + z, to: [id] },
		{
			device: 'plate',
			x: door.x + x,
			y,
			z: door.z + 0.25 + 0.75 + z,
			to: [id, sluiceCage.id],
		}, // meets the door's outer face
		{
			device: 'door',
			id: sluiceCage.id,
			x: sluiceCage.x - sluiceCage.half + x,
			y,
			z: sluiceCage.z + z,
			halfX: 0.06,
			halfZ: sluiceCage.half - 0.04,
			height: sluiceCage.top,
		},
	]
}

// Bars you can see the captive through on three sides, and a rail round the top. `block` takes
// court coordinates, with heights from the deck.
export function buildSluiceCage(block) {
	const { x, z, half, top } = sluiceCage
	const bar = 0.07
	for (let i = 0; i <= 5; i++) {
		const u = -half + (2 * half * i) / 5
		block(red, x + u, z - half, bar, bar, -0.02, top, 0.02)
		block(red, x + u, z + half, bar, bar, -0.02, top, 0.02)
		block(red, x + half, z + u, bar, bar, -0.02, top, 0.02)
	}
	for (const side of [-1, 1]) {
		block(ochre, x, z + side * half, 2 * half + 0.12, 0.12, top, top + 0.1, 0.03)
		block(ochre, x + side * half, z, 0.12, 2 * half + 0.12, top, top + 0.1, 0.03)
	}
}

function sluice([north, south, west, east, left, right, tail, head], { wall, on }) {
	// The two lock cheeks stop exactly at the throat. Look straight past Botijo
	// through the high span to the needle across the valley.
	wall(left, 'indigo', { cap: 'slate', piers: 3.8 })
	wall(right, 'indigo', { cap: 'slate', piers: 3.8 })
	wall(head, 'slate', { cap: ivory })
	wall(tail, ivory)
	wall(north, 'slate', { piers: 4.5 })
	wall(south, 'indigo')
	wall(west, ivory)
	wall(east, ivory)

	on([north], ({ block, vault, dome }) => {
		block('slate', 27.5, -25.85, 16, 2.85, -0.3, 3.56)
		vault('indigo', 27.5, -25.6, 9.8, 1.65, 3.46, 11.28, 3.75, 6.26, { rise: 4.2, bevel: 0.17 })
		vault('indigo', 21.42, -25.85, 3.22, 2.78, 3.48, 14.2, 0.79, 8.9, {
			rise: 1.63,
			flare: 0.42,
			bow: -0.23,
			lights: [-0.46, 0.46].map((x) => [x, 11.56, 0.21, 13.42, 0.25]),
		})
		block(ivory, 21.88, -25.85, 2.25, 2.43, 14.08, 14.92)
		vault('indigo', 33.84, -25.83, 3.44, 2.72, 3.48, 9.54, 0.72, 7.3, { rise: 1.19 })
		dome(ivory, 33.84, -25.83, 9.49, 1.34)
	})

	// On the return, a recessed walk above the low lock and a tree on its landing.
	on([south], ({ block, vault, tree }) => {
		block('indigo', 30, -6.23, 8.64, 2.62, -0.3, 3.56)
		vault(ivory, 31.52, -6.16, 5.34, 1.75, 3.48, 7.35, 1.83, 5.02, { rise: 1.76 })
		tree(27.29, -6.2, 3.56, 0.61)
	})
}

const orchardTerrace = 3.26
const orchardRoof = 5.43

function orchard([north, south, west, east, hurdle, near, far], { wall, on }) {
	// One unbroken saddle for the chase. All the planting is beyond the parapet.
	wall(hurdle, 'slate', { cap: ivory })
	// The two tree guards are bound like the trunks of the orchard.
	for (const guard of [near, far]) {
		wall(guard, 'indigo', { cap: 'slate' })
		on([guard], ({ block }) => {
			for (const y of [0.53, 0.66, 1.98])
				block(ivory, guard.x, guard.z, 0.98, 3.98, y, y + 0.06, 0.02)
		})
	}
	wall(north, ivory)
	wall(south, 'slate')
	wall(west, ivory)
	wall(east, 'slate')

	// Leave the notch northwest of the two trees open to the distant gate (and clear of the World stair).
	on([north], ({ block, vault, dome, tree }) => {
		block('slate', -8.67, 10.96, 4.95, 3.2, -0.25, 2.37)
		tree(-7.68, 11.94, 2.37, 0.48)
		tree(-7.45, 10.48, 2.37, 0.82)
		block('indigo', -3.72, 10.66, 5.04, 3.84, -0.25, 3.4)
		vault(ivory, -3.67, 10.43, 4.24, 2.52, 3.34, 7, 1.46, 5, { rise: 1.34, flare: 0.23 })
		dome('indigo', -3.67, 10.43, 6.94, 1.25)
		block('slate', 0.18, 11.14, 2.83, 2.82, -0.25, 2.78)
		tree(0.24, 11.03, 2.78, 0.61)
	})

	// A lower, open side pavilion and its shaded terrace come into view on the turn.
	on([west], ({ block, vault, tree }) => {
		block(ivory, -16.12, 19.25, 3.38, 9.25, -0.25, 2.36)
		vault('indigo', -16.14, 17.26, 5.08, 2.54, 2.31, orchardRoof, 1.88, 3.39, {
			side: true,
			rise: 1.54,
			bevel: 0.13,
		})
		block('slate', -16.16, 22.06, 3.27, 3.66, 2.28, orchardTerrace)
		tree(-16.1, 21.97, orchardTerrace, 0.79)
	})
	on([east], ({ block, tree }) => {
		block('indigo', 2.72, 18.46, 2.56, 6.16, -0.25, 2.35)
		tree(2.56, 17.18, 2.35, 0.58)
		tree(2.87, 19.54, 2.35, 0.41)
	})
}

// In the World the bridge runs through the pavilion. Turn south before the door,
// climb to the tree, then turn back onto the crown of the indigo arch.
export function buildOrchardStair({ block, vault }) {
	// The bridge's south kerb is the second riser. Give it a full tread without
	// cutting the kerb or narrowing the level way through the west door.
	const foot = -20.45
	block('sand', foot, 18.15, 1.82, 0.5, -0.03, 0.17, 0.035)
	block('slate', foot, 18.775, 1.82, 0.23, -0.35, 0.34, 0.035)
	vault(ivory, foot, 19.03, 2.32, 0.72, -11, orchardRoof, 0.95, 2.44, {
		rise: 1.54,
		bevel: 0.065,
		lights: [-0.52, 0, 0.52].map((x) => [x, 4.23, 0.16, 4.88, 0.28]),
	})

	// Two flights of half-metre treads hang between the arch and the far turn.
	const rise = (orchardTerrace - 0.34) / 13
	for (let i = 0; i < 10; i++) {
		const top = 0.34 + (i + 1) * rise
		block('sand', foot, 19.14 + i / 2, 1.82, 0.5, top - 0.62, top, 0.045)
	}
	vault('indigo', -18.47, 24.89, 5.6, 1.76, -11, 2.5, 2.3, -1.32, { rise: 3.32, flare: 0.28 })
	block('sand', foot, 24.89, 1.82, 2, 2.48, orchardTerrace - 2 * rise, 0.05)
	block('sand', -19.29, 24.89, 0.5, 2, 2.48, orchardTerrace - rise, 0.05)
	block('slate', -17.31, 24.89, 3.46, 2, 2.48, orchardTerrace, 0.09)
	block(ivory, -18.47, 25.75, 5.72, 0.22, 2.74, orchardTerrace + 0.34, 0.055)

	for (let i = 0; i < 9; i++) {
		const top = orchardTerrace + ((i + 1) * (orchardRoof - orchardTerrace)) / 10
		block('sand', -18.66, 23.64 - i / 2, 1.76, 0.5, top - 0.62, top, 0.045)
	}
	block(ivory, -18.35, 18.39, 1.88, 2, orchardRoof - 0.48, orchardRoof, 0.09)
}

function belfry([north, south, west, east, pier, left, right, parapet], { wall, on }) {
	wall(pier, 'indigo', { cap: ivory })
	on([pier], ({ block }) => {
		// The bell rope splits round the head of the well.
		for (const side of [-1, 1])
			block('slate', pier.x + side * 0.66, pier.z + 0.57, 0.105, 0.1, 0, 3.86, 0.035)
	})
	wall(left, 'indigo', { cap: ivory, rolled: true, piers: 3.5 })
	wall(right, 'indigo', { cap: ivory, rolled: true, piers: 3.5 })
	wall(north, 'slate')
	wall(south, ivory)
	wall(west, 'slate')
	wall(east, 'slate')
	// Roll the clay down from the lip. Botijo has only a spout's breadth to spare.
	wall(parapet, 'indigo', { cap: ivory, rolled: true })

	// Carry the central spine back through the wall. Its narrow crown leaves the
	// western lantern and eastern aqueduct visible on either side of it.
	const { x } = pier
	on([north, pier], ({ block, vault, dome }) => {
		const z = -27.82
		block(ivory, x, z, 2.76, 2.88, -0.35, 5.94)
		vault(ivory, x, z, 2.43, 1.75, 5.83, 10.72, 0.83, 8.45, {
			rise: 1.48,
			flare: 0.16,
			bevel: 0.08,
		})
		block('indigo', x, z, 2.14, 1.57, 10.6, 11.26)
		dome(ivory, x, z, 11.22, 0.75)
		// Hang the clapper high on the spine so it still reads against the sky.
		block('umber', x, z, 0.13, 0.16, 9.37, 10.04, 0.04)
		dome(ochre, x, z, 8.94, 0.52)
		block(ochre, x, z, 1.09, 0.93, 8.68, 9, 0.14)
		block('umber', x, z, 0.24, 0.24, 8.45, 8.77, 0.1)
	})

	// The two arcades run down the outside of the long walls, not across the firing lanes.
	for (const side of [-1, 1]) {
		on([side < 0 ? west : east], ({ block, vault, tree }) => {
			const end = x + side * 11.74
			block('slate', end, -20.15, 2.62, 11.62, -0.35, 3.96)
			vault('indigo', end, -21.82, 8.09, 1.88, 3.86, 9.1, 3.16, 5.42, {
				side: true,
				rise: 2.91,
				bevel: 0.17,
			})
			tree(end, -15.87, 3.96, 0.53)
		})
	}
}

export function gabanPosts([left, right, porch], { wall, on }) {
	// The porch he keeps in the World stands at his back, and its six stone arms copy his own.
	wall(porch, 'indigo', { cap: 'slate' })
	on([porch], ({ block, vault, dome }) => {
		const { x } = porch
		const front = porch.z + porch.halfZ
		block('biscuit', x, front + 0.02, 3.7, 0.1, 0, 2.5, 0.03)
		vault('porcelain', x, front + 0.06, 4.5, 0.2, -0.1, 4.3, 1.75, 2.3, { bevel: 0.05 })
		block('slate', x, porch.z, 7.1, 1.1, 4.6, 4.86, 0.06)
		for (const side of [-1, 1]) {
			for (const [out, y] of [
				[3.75, 1.3],
				[3.95, 2.5],
				[3.6, 3.7],
			]) {
				block('indigo', x + side * (out - 0.3), porch.z, 1, 0.42, y - 0.3, y, 0.12)
				block('porcelain', x + side * out, porch.z, 0.66, 0.6, y - 0.04, y + 0.1, 0.05)
				dome('sand', x + side * out, porch.z, y + 0.1, 0.27)
			}
		}
	})
	for (const post of [left, right]) {
		wall(post, 'indigo', { cap: 'porcelain' })
		// Three silver cuffs for the three hands on each side of the door.
		on([post], ({ block }) => {
			for (const y of [0.5, 0.69, 0.88])
				block('slate', post.x, post.z, 0.98, 0.98, y, y + 0.075, 0.03)
		})
	}
}
