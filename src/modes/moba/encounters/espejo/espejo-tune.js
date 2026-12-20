export default {
	ceremony: {
		name: 'Espejo',
		title: 'The borrowed face',
		arrival:
			'The mirror knows every blow you bring. Give it one face to watch, and strike from behind.',
		fall: 'You carry Azogue from the broken mirror. Where it goes, Gnomon’s shadow falls short.',
		color: 'scenery',
	},
	// Espejo (`espejo-fight.js`): a Warden of `hp` with a mirror for a face, striking at `damage`
	// of a Warden's blows. Its face turns toward the hero it hates most at `turn` degrees a second.
	// A blow struck from within `cone` degrees of where it faces lands at only `front`, and `back`
	// of it is thrown back at the striker. Every `every` s of the fight it stops for `polish` s to
	// polish its face, taking every blow whole, then forgets every grudge and turns on the nearest.
	hp: 8500,
	damage: 0.35,
	turn: 90,
	cone: 120,
	front: 0.5,
	back: 0.25,
	every: 12,
	polish: 3,
	// Bots that are not its target stand `behind` m at its back.
	behind: 2.2,
	// The drawing: the mirror's arc in front of Espejo, and a ring while it polishes.
	view: {
		reach: 2.2,
		rim: 0.16,
		segments: 32,
		lift: 0.004,
		// The hall's polished floor (mirror.js): `size` m square at height `y`, mirroring the fight at
		// `scale` of the screen's resolution. `strength` of the reflection shows through the pale
		// `tint`; joints every `grid` m, `line` m wide; `ripple` shimmers it (a share of the screen).
		floor: {
			size: 14,
			y: 0.011,
			scale: 0.5,
			tint: '#ece4e6',
			strength: 0.4,
			grid: 3.5,
			line: 0.04,
			ripple: 0.003,
		},
	},
}

// The dimension of each number above that its name alone does not settle (src/modes/moba/tune-units.js).
export const units = {
	'espejo.damage': 'multiplier',
	'espejo.turn': 'deg/s',
	'espejo.cone': 'deg',
	'espejo.front': 'multiplier',
	'espejo.back': 'fraction',
	'espejo.every': 's',
	'espejo.polish': 's',
	'espejo.behind': 'm',
	'espejo.view.floor.scale': 'fraction',
	'espejo.view.floor.strength': 'fraction',
	'espejo.view.floor.ripple': 'fraction',
}
