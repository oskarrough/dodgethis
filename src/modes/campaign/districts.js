// The fights each land holds, in order. A level in none of them has no way in from the World.
export const districts = [
	{
		name: 'Water',
		clay: 'lagoon',
		trim: 'celadon',
		x: -72,
		y: 16,
		z: 79,
		levels: [1, 3, 16, 4, 5, 27, 17, 29],
	},
	{
		name: 'Mirrors',
		clay: 'indigo',
		trim: 'slate',
		x: -9,
		y: 19,
		z: 47,
		levels: [19, 2, 22, 7, 21, 8, 6, 30],
	},
	{
		name: 'Heltborg',
		clay: 'porcelain',
		trim: 'jade',
		x: 0,
		y: 32,
		z: 24,
		levels: [25, 18, 10, 20, 26, 11],
		arcade: [32], // a door in the Arcade only, until it has a way in from the World
	},
	{
		name: 'Altamesa',
		clay: 'sienna',
		trim: 'biscuit',
		x: 76,
		y: 18,
		z: 64,
		levels: [23, 14, 12, 24, 9, 13, 15, 28],
	},
]

// How many fights the World has to win.
export const fightCount = districts.flatMap(({ levels }) => levels).length

// Fights you start from a tiled ring in the paving, in the World's own coordinates.
export const marks = [
	{ level: 27, x: -75.9, y: 0.9, z: 88.4 },
	{ level: 29, x: -94, y: 0.9, z: 78.35 },
	{ level: 30, x: -113, y: 3.6, z: -6 },
	{ level: 28, x: 62.5, y: 3.6, z: 81.3 },
	{ level: 20, x: 4, y: 0, z: 42.6 },
]

// The king can be met without his ring. The others have no way in where the rings aren't laid.
export const ringOnlyCount = marks.filter(({ level }) => level !== 20).length
