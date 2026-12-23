import { KIND } from './workshop-light.js'
import { room } from './workshop.js'

const plaster = '#e9cdb6'
const frame = '#d6bfae'
const reveal = '#dcc3b0'

// The lining of the room, a finger's breadth inside its clay walls, with every opening framed.
export function lineRoom({ box, sheet }) {
	const { x0, x1, north, south, ceiling, door, window, side, garden, wall } = room
	const thin = 0.015
	const back = north - wall
	const { plaster: skin, wood } = KIND

	sheet('+y', x0, x1, north, south, thin / 2, '#8f7f8e', KIND.concrete)
	sheet('+y', door.x - door.half, door.x + door.half, south, 0, thin / 2, '#8f7f8e', KIND.concrete)
	sheet('-y', x0, x1, north, south, ceiling - thin, '#d9c4b8', KIND.tile)

	// The window wall, then the door wall, cut round their openings.
	const pierced = (axis, at, hole, low, top) => {
		sheet(axis, x0, hole[0], 0, ceiling, at, plaster, skin)
		sheet(axis, hole[1], x1, 0, ceiling, at, plaster, skin)
		if (low > 0) sheet(axis, hole[0], hole[1], 0, low, at, plaster, skin)
		sheet(axis, hole[0], hole[1], top, ceiling, at, plaster, skin)
	}
	pierced('+z', north + thin, [window.x0, window.x1], window.low, window.top)
	pierced('-z', south - thin, [door.x - door.half, door.x + door.half], 0, door.top)
	sheet('-x', north, south, 0, ceiling, x1 - thin, plaster, skin)
	const left = x0 + thin
	sheet('+x', north, side.z0, 0, ceiling, left, plaster, skin)
	sheet('+x', side.z1, south, 0, ceiling, left, plaster, skin)
	sheet('+x', side.z0, side.z1, 0, side.low, left, plaster, skin)
	sheet('+x', side.z0, side.z1, side.top, ceiling, left, plaster, skin)

	// Deep reveals round the big window, a wide board for its sill and a plain square frame.
	const { x0: a, x1: b, low, top } = window
	sheet('+x', back, north, low, top, a + thin, reveal, skin)
	sheet('-x', back, north, low, top, b - thin, reveal, skin)
	sheet('-y', a, b, back, north, top - thin, reveal, skin)
	box(a - 0.08, b + 0.08, low - 0.05, low + 0.02, back + 0.02, north + 0.09, '#c9925f', wood)
	const f = 0.07
	const [near, far] = [back + 0.14, back + 0.04]
	box(a, a + f, low, top, far, near, frame)
	box(b - f, b, low, top, far, near, frame)
	box(a + f, b - f, low, low + f, far, near, frame)
	box(a + f, b - f, top - f, top, far, near, frame)
	// The blind, rolled up under the head.
	box(a + 0.04, b - 0.04, top - 0.1, top - 0.03, near + 0.03, near + 0.1, '#8d7d84')

	// The small window over the heavy table: two casements of six panes.
	const { z0, z1, low: sill, top: head } = side
	const [out, inner] = [x0 - wall + 0.04, x0 - wall + 0.12]
	sheet('+z', x0 - wall, x0, sill, head, z0 + thin, reveal, skin)
	sheet('-z', x0 - wall, x0, sill, head, z1 - thin, reveal, skin)
	sheet('-y', x0 - wall, x0, z0, z1, head - thin, reveal, skin)
	box(x0 - wall + 0.02, x0 + 0.07, sill - 0.03, sill + 0.02, z0 - 0.05, z1 + 0.05, '#c9925f', wood)
	const middle = (z0 + z1) / 2
	for (const [m0, m1] of [
		[z0, z0 + 0.06],
		[middle - 0.045, middle + 0.045],
		[z1 - 0.06, z1],
	])
		box(out, inner, sill, head, m0, m1, frame)
	for (let i = 0; i <= 3; i++) {
		const y = sill + 0.025 + ((head - sill - 0.05) * i) / 3
		box(out + 0.015, inner - 0.01, y - 0.022, y + 0.022, z0 + 0.06, z1 - 0.06, frame)
	}
	for (const z of [(z0 + middle) / 2, (z1 + middle) / 2])
		box(out + 0.02, inner - 0.02, sill, head, z - 0.014, z + 0.014, frame)

	// The door stands off its hinges somewhere; only the frame is left.
	const { x, half, top: lintel } = door
	const lip = 0.07
	for (const [face, depth] of [
		[south - 0.045, south + 0.02],
		[-0.03, 0.035],
	]) {
		box(x - half - lip, x - half + 0.015, 0, lintel + lip, face, depth, frame)
		box(x + half - 0.015, x + half + lip, 0, lintel + lip, face, depth, frame)
		box(x - half + 0.015, x + half - 0.015, lintel - 0.015, lintel + lip, face, depth, frame)
	}
	sheet('+x', south, 0, 0, lintel, x - half + thin, reveal, skin)
	sheet('-x', south, 0, 0, lintel, x + half - thin, reveal, skin)
	sheet('-y', x - half, x + half, south, 0, lintel - thin, reveal, skin)

	sheet('+y', -garden.half, garden.half, garden.north, back, garden.y, '#a9b765', KIND.grass)
}
