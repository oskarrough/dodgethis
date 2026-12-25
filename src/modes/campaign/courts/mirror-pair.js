// The paired mirror arches on West Glass and East Glass, mirrored across Heltborg's axis (x = 0).
// Each arch stands on its terrace's inner edge, in line with the kerb, leaving the 4.8 m void
// open between them so Heltborg still reads down the middle from the Aqueduct.
//
// Facing east into the West Arch looks straight onto East Glass at 1:1 reflection distance (and
// back again from East to West), because the two terraces are already mirrored across x = 0.
// West Glass holds a ball socket on its north cheek and a bare post on its south; East Glass
// holds a bell on its south cheek and its own bare post in the kerb's corner behind the bell,
// where the arches hide neither post from someone standing by the other. Seat your ball on
// West Glass to wake the reflection and cross onto East Glass, recall your ball, and ring the
// East bell to latch the glass open both ways — or spot that bell across the drop and ring it
// from West Glass. Striking the bell again shuts the glass.

import { makeSegment } from './arch-route.js'

const floorY = 0.002 // matches addTerrace's safeY(0) paving top
const embed = -0.08 // buries grounded bottom bevels into the terrace slab
const zMid = 55
const portalX = 3.38 // 0.70 m off the inner mirror-plate (2.68), so a 0.45 m walker crosses cleanly
export const glassId = 'mirrors:glass'

// Exact strip bounds agreed with regions.js: x in ±[2.4, 3.9], z in [52.5, 57.5].
export const mirrorPair = {
	id: glassId,
	westMouth: { x: -portalX, y: floorY, z: zMid, turn: 1 },
	eastMouth: { x: portalX, y: floorY, z: zMid, turn: 3 },
	// On the kerb, out of the way of whoever slides along it. So is the west post.
	socket: { x: -2.5, y: 0.362, z: 52.7 },
	bell: { x: 3.58, y: floorY, z: 57.15 },
	// The bare posts, where creatures/mirror-twins.js stand.
	westPost: { x: -2.46, z: 57.15 },
	eastPost: { x: 2.98, z: 58.4 },
}

function solid(local, collision) {
	return {
		block(clay, x, z, w, d, low, top, bevel) {
			local.block(clay, x, z, w, d, low, top, bevel)
			collision.block(clay, x, z, w, d, low, top, bevel)
		},
		vault(clay, x, z, w, d, low, top, radius, spring, options) {
			local.vault(clay, x, z, w, d, low, top, radius, spring, options)
			collision.vault(clay, x, z, w, d, low, top, radius, spring, options)
		},
		dome(clay, x, z, y, radius) {
			local.dome(clay, x, z, y, radius)
		},
	}
}

// A shallow frame round the glass. To the walker it is one flat wall in line with the kerb, so that whoever
// comes up from Level 7 and leans on it slides along to the stair and is never caught behind a jamb.
function buildArch(local, collision, side) {
	const sx = (u) => side * u
	// 2.32 m clear opening (z 53.84..56.16) frames the 1.84 m portal tear.
	local.vault('porcelain', sx(2.72), zMid, 3.4, 0.08, embed, 3.72, 1.16, 1.98, {
		side: true,
		rise: 1.16,
		flare: 0.08,
		bevel: 0.03,
	})
	// Outer back flush with the terrace kerb (u 2.40..2.58) and dark quicksilver recess (2.58..2.68).
	local.block('porcelain', sx(2.49), zMid, 0.18, 3.4, embed, 3.72, 0.05)
	local.block('umber', sx(2.63), zMid, 0.1, 3.3, embed, 3.7, 0.03)
	collision.block('porcelain', sx(2.54), zMid, 0.28, 3.5, embed, 3.72, 0.05)
	// Low glazed celadon cornice and crest, keeping Heltborg clear between the pair.
	const w = solid(local, collision)
	w.block('celadon', sx(2.64), zMid, 0.56, 3.6, 3.68, 3.94, 0.06)
	w.block('oxide', sx(2.64), zMid, 0.42, 1.12, 3.9, 4.18, 0.06)
	w.dome('porcelain', sx(2.64), zMid, 4.16, 0.24)
}

function buildEmptyPedestal(w, x, z, foot, stem) {
	w.block('oxide', x, z, foot, foot, embed, 0.16, 0.04)
	w.block('sand', x, z, stem, stem, 0.14, 0.62, 0.04)
}

export function buildMirrorPair(collision) {
	// Named 'mirrors' so placeName and regionMusic keep recognising this stone as Mirrors.
	const island = makeSegment('mirrors', (local) => {
		const w = solid(local, collision)
		buildArch(local, collision, -1)
		buildArch(local, collision, 1)
		buildEmptyPedestal(w, mirrorPair.westPost.x, mirrorPair.westPost.z, 0.44, 0.24)
		buildEmptyPedestal(w, mirrorPair.eastPost.x, mirrorPair.eastPost.z, 0.52, 0.3)
	})

	island.mirrorArches = island.forms.filter((form) => form.openings)

	const devices = [
		{ device: 'socket', ...mirrorPair.socket, to: [glassId] },
		{ device: 'target', ...mirrorPair.bell, to: [glassId] },
		{ device: 'portal', id: glassId, ...mirrorPair.westMouth },
		{ device: 'portal', id: glassId, ...mirrorPair.eastMouth },
	]

	return { islands: [island], devices, portals: [] }
}
