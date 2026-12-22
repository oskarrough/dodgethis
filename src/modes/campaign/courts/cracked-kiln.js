import { clayWorld } from './architecture.js'
import { placeDrawing } from './pieces.js'

// Potter's Yard keeps a secret in its kiln. The doorway is bricked up, and through the crack you can
// see an unfired pot standing in a roofless shaft behind. Once the bricks are gone the shaft's two
// ledges lead to the kiln's roof, the gate and the arcade. World only: Level 1's own court is as it was.
//
// Everything here is drawn about the kiln's own origin, or the gate's, so it goes where they go.
const ochre = 'biscuit',
	red = 'oxide',
	pale = 'sand'

const COURSE = 0.43 // metres high
const DOOR = 1.1 // half the doorway, and a little into each jamb
// The crack wanders up the wall, a course at a time: its middle, and half its width.
const CRACK = [
	[0, 0.09],
	[0.09, 0.15],
	[-0.05, 0.2],
	[0.06, 0.19],
	[-0.07, 0.13],
	[0.02, 0.08],
]
const WALL = { x: -0.9, depth: 0.3 }

// How wide the shaft stands open to the Yard, for the kerb that would cross its entrance.
export const shaftMouth = { x: 1.43, half: 2.3 }

function shaft({ block }) {
	// Butt the floor against the Yard's own slab.
	block(ochre, 2.96, 0.05, 2.5, 5.3, -10, 0, 0.1)
	block(red, 4.05, 0.05, 0.3, 5.3, 0, 3.65, 0.06)
	for (const z of [-2.45, 2.45]) block(red, 2.725, z, 2.95, 0.3, 0, 3.65, 0.06)
	block(pale, 2.775, 1.65, 2.25, 1.3, 0, 1.25, 0.05)
	block(pale, 2.775, -1.7, 2.25, 1.2, 0, 2.5, 0.05)
	// From the kiln's shoulder up to the gate.
	block(red, 0.8, -2.75, 0.9, 0.9, 0, 5.3, 0.06)
}

function brickwork({ block }) {
	for (const [i, [middle, half]] of CRACK.entries()) {
		const low = i * COURSE
		for (const side of [-1, 1]) {
			const from = middle + side * half
			const to = side * DOOR
			// Two bricks to a side, the joint staggered from course to course.
			const joint = from + (to - from) * (i % 2 ? 0.4 : 0.62)
			for (const [n, a, b] of [
				[0, from, joint],
				[1, joint, to],
			])
				block(
					(i + n) % 3 ? ochre : pale,
					WALL.x,
					(a + b) / 2,
					WALL.depth,
					Math.abs(b - a),
					low,
					low + COURSE,
					0.025,
				)
		}
	}
}

// The gate's two small eastern windows would let a dash from the Aqueduct stair reach the kiln's roof.
// Close-set clay bars stop a traveller and let the sky, and a ball, through.
function windowBars({ block }) {
	for (const [x, low, top] of [
		[3.26, 5, 6.19],
		[4.18, 3.8, 6.28],
		[4.52, 3.8, 6.28],
	])
		block('celadon', x, -1.05, 0.12, 0.74, low - 0.02, top, 0.02)
}

// `world` is the Yard's; `bricks` a clay world of their own, so the wall can come down on its own.
export function buildCrackedKiln(world, bricks, { kiln, gate }) {
	placeDrawing(world, shaft, kiln)
	placeDrawing(bricks, brickwork, kiln)
	if (gate) placeDrawing(world, windowBars, gate)
}

// The unfired pot, faceless and still soft. The belly is a true sphere, so a ball touches the very
// clay you see; the neck is a smaller one inside it. `foot` and `top` are heights above its floor.
export const potSize = { belly: { y: 0.6, r: 0.55 }, neck: { y: 0.94, r: 0.29 }, top: 1.2 }
const POT = { id: 'kiln-pot', x: 3.25, z: 0 }

// Where the secret stands in the world: the doorway's middle at the bricks' outer face, the way out
// of it, and the pot. `offset` is the Yard's.
export function crackedKilnSpots({ kiln }, offset) {
	const yard = clayWorld()
	const spot = (x, z) => {
		placeDrawing(yard, ({ block }) => block(ochre, x, z, 0, 0, 0, 0), kiln)
		const p = yard.geometry.forms.at(-1)
		return { x: p.x + offset.x, y: (kiln.y ?? 0) + offset.y, z: p.z + offset.z }
	}
	const door = spot(WALL.x - WALL.depth / 2, 0)
	const before = spot(WALL.x - 2.2, 0)
	const out = {
		x: Math.sign(Math.round(before.x - door.x)),
		z: Math.sign(Math.round(before.z - door.z)),
	}
	const at = spot(POT.x, POT.z)
	const { belly, neck, top } = potSize
	return {
		door,
		before,
		out,
		// Behind the bricks: the passage and the shaft, as a box on the plan.
		inside: (p) => {
			const deep = (door.x - p.x) * out.x + (door.z - p.z) * out.z
			const across = (p.x - door.x) * out.z - (p.z - door.z) * out.x
			return deep > -0.3 && deep < 5 && Math.abs(across) < 2.3 && p.y < door.y + 2.45
		},
		pot: {
			id: POT.id,
			...at,
			yaw: Math.atan2(out.x, out.z), // its front, towards the doorway
			belly: { x: at.x, y: at.y + belly.y, z: at.z, r: belly.r },
			neck: { x: at.x, y: at.y + neck.y, z: at.z, r: neck.r },
			// What a traveller bumps into. Balls meet the round clay instead (`pot` marks it for them).
			solid: {
				pot: POT.id,
				x: at.x,
				z: at.z,
				halfX: 0.42,
				halfZ: 0.42,
				bottom: at.y,
				height: at.y + top,
			},
		},
	}
}
