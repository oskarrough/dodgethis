// Architecture an author can place, move and remove on the ceramic courts. Each piece
// is drawn once, about its own origin on the floor it stands on; the same clay calls
// cut its collision, so what you see is what stops you. `turn` is in quarter turns.
const ochre = 'biscuit',
	red = 'oxide',
	celadon = 'celadon'

export const pieces = {
	// The potter's gate: a thin glazed arch shows around the inside of the warm red one.
	gate({ vault }) {
		vault(red, 0, 0, 11.6, 1.4, 0, 6.95, 3.85, 2.85, { rise: 3.25, flare: 0.5, bevel: 0.16 })
		vault(celadon, 0, -1.05, 10.4, 0.76, 0, 6.65, 3.5, 2.75, { rise: 3.05 })
	},
	// A long biscuit arcade, open along its length.
	arcade({ vault }) {
		vault(ochre, 0, 0, 10.1, 1.15, 0, 4.55, 3.8, 1.4, { side: true, rise: 2.5 })
	},
	// A cold kiln with its dome and flue.
	kiln({ block, vault, dome }) {
		vault(red, 0, 0, 4.6, 2.65, 0, 3.65, 1.05, 1.52, { side: true, flare: 0.3 })
		dome(ochre, 0, 0, 3.63, 1.3)
		block(red, 0.55, 1.85, 1, 0.9, 3.45, 5.85)
		block(ochre, 0.55, 1.85, 1.2, 1.1, 5.74, 6.05, 0.07)
	},
	// Heltborg's three red piers on the rear walk: cover from the exposed span.
	piers({ vault }) {
		for (const x of [-3.35, 0, 3.35]) vault(red, x, 0, 3.36, 0.84, 0, 7.3, 1.24, 4.85)
	},
}

export const pieceNames = Object.keys(pieces)

// A quarter turn sends local +x to world +z and local +z to world -x, the same
// sense the view uses to stand a vault on its side.
function turnOnce({ x, z }) {
	return { x: -z, z: x }
}

function place(world, { piece, x = 0, y = 0, z = 0, turn = 0 }, offset) {
	const turns = ((Math.round(turn) % 4) + 4) % 4
	const at = (lx, lz) => {
		let p = { x: lx, z: lz }
		for (let i = 0; i < turns; i++) p = turnOnce(p)
		return [x + offset.x + p.x, z + offset.z + p.z]
	}
	const lift = y + offset.y
	const before = world.geometry.forms.length
	const solids = world.geometry.stonework.length
	pieces[piece]({
		block(clay, bx, bz, w, d, low, top, bevel) {
			const odd = turns % 2
			world.block(clay, ...at(bx, bz), odd ? d : w, odd ? w : d, low + lift, top + lift, bevel)
		},
		dome(clay, dx, dz, low, radius) {
			world.dome(clay, ...at(dx, dz), low + lift, radius)
		},
		vault(clay, vx, vz, w, d, low, top, radius, spring, options = {}) {
			let { side = false, bow = 0, lights = [] } = options
			// A vault along x becomes one along z unchanged; one along z comes back along
			// -x, so its openings and its bow mirror.
			for (let i = 0; i < turns; i++) {
				if (side) {
					bow = -bow
					lights = lights.map(([cx, ...rest]) => [-cx, ...rest])
				}
				side = !side
			}
			const raise = ([cx, sill, r, shoulder, h]) => [cx, sill + lift, r, shoulder + lift, h]
			world.vault(clay, ...at(vx, vz), w, d, low + lift, top + lift, radius, spring + lift, {
				...options,
				side,
				bow,
				lights: lights.map(raise),
			})
		},
	})
	for (const form of world.geometry.forms.slice(before)) {
		form.piece = piece
		form.turn = turns
	}
	for (const solid of world.geometry.stonework.slice(solids)) solid.piece = piece
}

// Draw a draft's buildings into a clay world. An unknown piece is skipped, not fatal,
// so an old draft never breaks a court.
export function placePieces(world, buildings = [], offset = { x: 0, y: 0, z: 0 }) {
	for (const b of buildings) if (Object.hasOwn(pieces, b.piece)) place(world, b, offset)
}
