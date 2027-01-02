// Copy replaces the starting point with your current position but keeps the scene around it.
export const worldOptions = [
	'deck',
	'friends',
	'night',
	'voyage',
	'look',
	'inked',
	'king',
	'little',
	'owl',
]

export const guestOptions = ['at', 'start', ...worldOptions]

// A camera on a level uses its local floor plan. Outlying subjects like the
// race bridge follow a district move, not the nearest level to the camera.
export const worldViews = new Map([
	['baths', { level: 5, at: [-8, 0, -19.6, -0.78, -0.04] }],
	['sky', { at: [-7.9, 21.7, 2.5, 3.14, 0.05], defaults: { night: '4', sky: 'crayon' } }],
	['kiln', { at: [-22.3, 2.7, -18.03, 1.5708, -0.33] }],
	['workshop', { at: [-25.3, 2.7, -20.6, -1.6, 0.12], defaults: { night: '' } }],
	['teeth', { level: 4, at: [-10.5, 0, 2, 3.14, -0.05], defaults: { friends: '1,2,3' } }],
	['race', { district: 'race', at: [-28, 0.9, 76.5, 1.57, 0], defaults: { friends: '1,2,3' } }],
	['mural', { district: 'altamesa', at: [76.9, 1.8, 63.3, 0, 0.2] }],
	['water', { at: [-79.45, -1.8, 61.1, -1.06, 0.22] }],
	['mirrors', { at: [-5.8, 0, 56.6, -1.07, 0.185] }],
	['sopor', { at: [-4.85, 0, 55.35, 1.57, -0.44] }],
	['altamesa', { district: 'altamesa', at: [73.6, 4.5, 69.65, -0.98, -0.2] }],
	['skimmer', { district: 'altamesa', at: [72.9, 1.8, 55.4, -0.85, 0.1] }],
	['heltborg', { level: 11, at: [1.8, 0, 20.55, 0.19, 0.354] }],
	['ippo', { at: [-28.2, 3.6, -44.7, -1.27, 0] }],
	[
		'momo',
		{ level: 10, at: [1.125, 0, 5, 3.14, -0.2], defaults: { friends: '1,2,3,4,5,6,7,8,9,10,11' } },
	],
])

export function viewPosition(world, view) {
	const offset = view.level
		? world.islands.find((island) => island.level === view.level).offset
		: world.moves[view.district]
	if (!offset) return view.at
	const [x, y, z, yaw, pitch] = view.at
	return [x + offset.x, y + (offset.y ?? 0), z + offset.z, yaw, pitch]
}
