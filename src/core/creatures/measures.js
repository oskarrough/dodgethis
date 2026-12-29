// What the shared creatures are made to, in metres and seconds, whichever mode they stand in.

// Each jar's outline from foot to mouth: [radius, height].
export const profiles = {
	tinaja: [
		[0.01, 0],
		[0.72, 0],
		[0.76, 0.05],
		[0.94, 0.16],
		[1.08, 0.33],
		[1.17, 0.56],
		[1.2, 0.8],
		[1.18, 1.04],
		[1.13, 1.2],
		[1.01, 1.34],
		[0.83, 1.46],
		[0.59, 1.54],
		[0.45, 1.57],
		[0.45, 1.61],
		[0.52, 1.77],
		[0.66, 1.84],
		[0.6, 1.94],
	],
	botijo: [
		[0.01, 0],
		[0.46, 0],
		[0.46, 0.11],
		[0.41, 0.15],
		[0.567, 0.27],
		[0.718, 0.5],
		[0.775, 0.84],
		[0.756, 1.2],
		[0.695, 1.44],
		[0.662, 1.56],
		[0.586, 1.68],
		[0.48, 1.78],
		[0.31, 1.84],
		[0.275, 1.9],
		[0.29, 2.24],
		[0.32, 2.29],
		[0.36, 2.38],
		[0.3, 2.46],
	],
}
// Tinaja's rolled lip, from the last point of her outline.
export const rim = { rimLow: -0.17, rimHigh: 0.02 }
// Botijo's forward lip in local space, and its lean in radians.
export const spout = { x: 0.44, y: 2.08, z: 0.75, radius: 0.22, tilt: [0.9, 0, -0.35] }
// Seconds a jar draws breath before it spits.
export const windup = 0.45
// The yellow ball, and how fast it falls.
export const ballRadius = 0.1377
export const ballGravity = 9
