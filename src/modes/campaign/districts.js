// The fights each land holds, in order. A level in none of them has no way in from the World.
export const districts = [
	{
		name: 'Water',
		clay: 'lagoon',
		trim: 'celadon',
		x: -72,
		y: 16,
		z: 79,
		levels: [1, 3, 16, 4, 5, 27, 17],
	},
	{
		name: 'Mirrors',
		clay: 'indigo',
		trim: 'slate',
		x: -9,
		y: 19,
		z: 47,
		levels: [19, 2, 22, 7, 21, 8, 6],
	},
	{
		name: 'Heltborg',
		clay: 'porcelain',
		trim: 'jade',
		x: 0,
		y: 32,
		z: 24,
		levels: [25, 18, 10, 20, 26, 11],
	},
	{
		name: 'Altamesa',
		clay: 'sienna',
		trim: 'biscuit',
		x: 76,
		y: 18,
		z: 64,
		levels: [23, 14, 12, 24, 9, 13, 15],
	},
]

// How many fights the World has to win.
export const fightCount = districts.flatMap(({ levels }) => levels).length

export const marks = [
	{ level: 27, x: -75.9, y: 0.9, z: 88.4 },
	{ level: 20, x: 4, y: 0, z: 42.6 },
]
