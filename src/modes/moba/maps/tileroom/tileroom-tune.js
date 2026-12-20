export default {
	// The tile room (tileroom-layout.js, tileroom-view.js): eight floor swatches in three rows on
	// Overthrow's isle, the hero spawning in the middle. All of it applies on restart.
	tileroom: {
		halfX: 29,
		halfZ: 22,
		swatchHalfX: 8,
		swatchHalfZ: 6,
		border: 0.18, // a worn kerb of darker stone around each swatch
		joints: 0.05, // the width of the joint between stones, unless a swatch sets its own
		wall: { x: 2.5, z: -4.2, halfX: 3, halfZ: 0.6 },
		pillar: { x: -4.5, z: 1.5, r: 0.8 },
		label: { z: 0.9, height: 1.1 }, // just beyond each swatch's far edge
		// Shared by every swatch: soft contact darkening at the foot of cover, the baked sun
		// shadow, and slow cloud shadows drifting over the floor.
		contact: { reach: 1.2, strength: 0.32 },
		shadow: 0.42,
		clouds: { scale: 22, speed: 0.6, strength: 0.07 },
		swatches: [
			{
				style: 'print',
				name: '1 Today: flat print',
				x: -18,
				z: -14,
				base: '#e9dcc4',
				joint: '#d8c8ad',
				accent: '#d8c8ad',
				size: 3,
				vary: 0.025,
			},
			{
				style: 'slabs',
				name: '2 Square slabs',
				x: 0,
				z: -14,
				joints: 0.02, // Oskar: borders too thick at 0.05
				base: '#ecdfc8',
				joint: '#cdbb9c',
				accent: '#e2d2b4',
				size: 1.6,
				vary: 0.06,
			},
			{
				style: 'flags',
				name: '3 Terracotta flagstones',
				x: 18,
				z: -14,
				joints: 0.035,
				base: '#dca37e',
				joint: '#b97d5c',
				accent: '#e5b493',
				size: 1.3,
				vary: 0.07,
			},
			{
				style: 'bricks',
				name: '4 Laid pavers',
				x: -18,
				z: 0,
				base: '#d9b9a3',
				joint: '#b8937c',
				accent: '#e4c8b4',
				size: 0.55,
				vary: 0.06,
			},
			{
				style: 'sand',
				name: '5 Drifted sand',
				x: 0,
				z: 0,
				base: '#efd9b4',
				joint: '#d9bd93',
				accent: '#f7e8cc',
				size: 0.9,
				vary: 0.05,
			},
			{
				style: 'dial',
				name: '6 Arena inlay: sundial',
				x: 18,
				z: 0,
				base: '#ebe0cb',
				joint: '#c9b799',
				accent: '#b8805e',
				size: 1.6,
				vary: 0.05,
			},
			// Tiles painted by the image model (public/tiles/), shown in their own colours.
			// Swatch 9 also takes any image dropped onto the game.
			{
				style: 'raw',
				name: '7 Painted slabs',
				image: '/tiles/slabs.webp',
				x: -18,
				z: 14,
				base: '#e8e0d4',
				joint: '#b9ab98',
				accent: '#b9ab98',
				size: 6.4,
				vary: 0.1,
			},
			{
				style: 'raw',
				name: '8 Painted flagstones, drawn',
				image: '/tiles/flags-drawn.webp',
				x: 0,
				z: 14,
				base: '#d58a6c',
				joint: '#a8604a',
				accent: '#a8604a',
				size: 5,
				vary: 0.1,
			},
			{
				style: 'raw',
				name: '9 Painted flagstones, real',
				image: '/tiles/flags-real.webp',
				drop: true,
				x: 18,
				z: 14,
				base: '#e3b08f',
				joint: '#c49072',
				accent: '#c49072',
				size: 5,
				vary: 0.1,
			},
		],
	},
}

// The dimension of each number above that its name alone does not settle (src/modes/moba/tune-units.js).
export const units = {
	tileroom: 'm',
	'tileroom.contact.strength': 'fraction',
	'tileroom.shadow': 'fraction',
	'tileroom.clouds.speed': 'm/s',
	'tileroom.clouds.strength': 'fraction',
}
