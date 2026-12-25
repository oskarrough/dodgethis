// Campaign and Playground (`?mode=jars`): numbers in metres, seconds of world time and m/s unless noted.
const tinajaScale = 0.765
const botijoScale = 0.846
const gabanScale = 0.88
const ballRadius = 0.1377

export default {
	// Tagoror, Altamesa's central court, between its four council pillars, looking north into the shade wing.
	spawn: { x: -6, z: 8 },
	sun: { x: -0.85, y: 0.4, z: -0.45 }, // where the drawn sun hangs; lower than the light, so you can see it
	ferry: {
		// Distinct deeds, seconds to fill and cross, metres from the dock.
		acts: 3,
		fill: 3.3,
		voyage: 5.2,
		approach: 8,
		// A flat throw on the full current: share of speed kept, first lift in m/s and what each
		// later lift keeps of it, slowest m/s and steepest fall that still skip, ring metres and seconds.
		skip: {
			keep: 0.65,
			lift: 3.2,
			fade: 0.75,
			slowest: 6,
			steepest: 0.3,
			ring: 0.5,
			fadeTime: 0.7,
			tick: 0.1, // loudness of the first skip's water tick
			earshot: 18, // metres; it falls silent at twice this
		},
	},
	portalRadius: 1.35, // metres from the paving to the centre of a World portal
	leverReach: 2, // metres from the eye to the handle
	beckonBeat: 0.6, // real seconds until the fingers curl and the ball or challenger answers
	challengeReach: 3, // metres beyond a resting creature's own size that it hears a challenge
	// On these levels the creature rests on the flagstone where its fight opens. Challenged, it goes to
	// its post at `pace` m/s and takes `settle` s to turn round, while you are drawn into its place at
	// `stride` m/s, turning at `turn` rad/s. It passes no nearer than `berth` m to your skin.
	// A wall no higher than `vault` m is gone over, with `clearance` m to spare.
	post: {
		levels: [2, 4, 5, 6, 8, 9, 10, 11],
		pace: 7,
		stalk: 2.7, // a Heron does not hurry
		answer: 1.1, // game seconds the first ball is aloft when a fight opens beside a creature with no post
		// Until a level here is first won in the World, its fight comes one lesson at a time: the
		// resting creature alone (with `first` laid over it), then these `arrivals` once it has
		// fallen (`afterJars`), in place of the rest of the level's cast.
		// Level 4: one Snapper, and a wall at your back for him to bite; then two more, one at a time,
		// from the far end of the same corridor, where they doze in view until their turn.
		// Level 5: one Puffer, then one more, and the beaten one floats belly up in view.
		// Level 6: Gabán, then the Puffer, then the jar, each after the last is beaten (`after`) and all on
		// the terms of a `firstFight`. Those still to come look on over the back wall.
		// The first ball of each drops into your empty hand by itself.
		// Each drops down where Gabán stood, in the middle of the view you began with, and stays `put`.
		// Level 7: the jar, then two Snappers, one at a time, who look on over the hurdle until their turn.
		lessons: {
			// Level 2: one Gabán, while the other waits his turn in the arch behind him. Every ball comes low
			// and floats, so you see it all the way.
			2: {
				// As in the Yard, and a ball of yours that comes back to your feet rolls into your empty hand.
				firstFight: { mercy: 1, reaches: true, rolls: 2.6 }, // metres from the glove
				first: {
					yields: -10.1, // beaten, he makes room and points at the other
					opening: { flight: 1.4, loft: 0.15, lesson: true, patient: true, soft: true, seen: true },
				},
				arrivals: [
					{
						x: -5.5,
						z: -1.2,
						r: 1.5,
						put: true,
						preset: 'gaban',
						firstAt: 1.7,
						interval: 1,
						count: 1,
						waitForDefeat: true,
						afterJars: true,
						bench: { opens: 1, seats: [[-5.5, -1.2]] }, // he fights from where he waited
						shotDelay: 2.6,
						opening: {
							flight: 1.4,
							loft: 0.15,
							lesson: true,
							patient: true,
							soft: true,
							seen: true,
						},
					},
				],
			},
			// Level 3: the near Puffer, then the other, who waits in view beside the bell's screen and fights
			// from there. Their balls come low and slow, and only at someone who can see who throws (`seen`).
			3: {
				// Stand still and he throws after `patience` real seconds, not the usual three.
				firstFight: { mercy: 1, reaches: true, rolls: 2.6, patience: 1 },
				first: {
					fireAt: 1.2,
					opening: { flight: 1.4, loft: 0.15, gentle: true, patient: true, soft: true, seen: true },
					holds: 3,
				},
				arrivals: [
					{
						x: -7.2,
						z: 1.1,
						r: 1.5,
						put: true,
						preset: 'small',
						firstAt: 1.7,
						interval: 1,
						count: 1,
						waitForDefeat: true,
						afterJars: true,
						bench: { opens: 1, seats: [[-7.2, 1.1]] },
						shotDelay: 2.6,
						opening: {
							flight: 1.4,
							loft: 0.15,
							gentle: true,
							patient: true,
							soft: true,
							seen: true,
						},
						holds: 3,
					},
				],
			},
			// Level 4: step aside and he bites the wall. He never pulls up short of it, he leaves his teeth there
			// and sits down dizzy, and the next waits until you have seen him. Seconds: his wind-up on your
			// first try and after a loss, when his shadow also runs ahead of him along his path; how long you
			// must have had the beaten one before you, and the longest anyone waits for that.
			4: {
				bitesStone: { windup: 0.55, again: 0.9, seen: 0.9, wait: 3.5 },
				arrivals: [
					{
						x: -10.5,
						z: -3.6,
						r: 1.5,
						preset: 'snapper',
						firstAt: 1.5,
						interval: 1.5,
						count: 2,
						waitForDefeat: true,
						afterJars: true,
						// Where those still to come doze in view, and how many of their kind open the fight.
						bench: {
							opens: 1,
							seats: [
								[-12.9, -4.7],
								[-8.1, -4.7],
							],
						},
					},
				],
			},
			5: {
				// Two Puffers, each fought in the middle of the row, straight ahead of you. The first
				// ball floats into your empty hand and is yours from then on: thrown, it comes home,
				// and nobody throws another, so he only swells and waits for it. Stand still and
				// that first ball comes all the same.
				firstFight: { mercy: 1, patience: 0.8 },
				ballHome: true,
				pitch: 0.1, // the fight opens with your eye on him, over the lip, not on the lip
				first: {
					x: -10,
					fireAt: 0.6,
					opening: { flight: 1.4, gentle: true, soft: true },
					holds: 3,
				},
				arrivals: [
					{
						x: -10,
						z: -24.25,
						r: 1.5,
						put: true,
						preset: 'small',
						firstAt: 1.5,
						interval: 1.5,
						count: 1,
						waitForDefeat: true,
						afterJars: true,
						bench: { opens: 1, seats: [[-13, -24.25]] },
						shotDelay: 0.9,
						opening: { flight: 1.4, gentle: true, soft: true },
						holds: 3,
					},
				],
			},
			6: {
				firstFight: { mercy: 1 }, // one loss, and from then on every ball drops into your empty hand
				first: {
					yields: 29.25, // beaten, he shuffles over to here and points at whoever comes next
					opening: { flight: 1.4, loft: 0.15, lesson: true, patient: true, soft: true },
				},
				arrivals: [
					{
						x: 27.5,
						z: -18.6,
						r: 1.9,
						put: true,
						preset: 'small',
						firstAt: 1.7,
						drop: { lift: 2.6, time: 0.9 },
						interval: 1,
						count: 1,
						waitForDefeat: true,
						afterJars: true,
						bench: { opens: 1, over: 3.6, seats: [[25.2, -25.4]] },
						shotDelay: 1.6,
						opening: { flight: 1.4, loft: 0.15, gentle: true, soft: true },
						holds: 3,
					},
					{
						x: 27.5,
						z: -18.6,
						r: 2.2,
						put: true,
						preset: 'big',
						firstAt: 1.7,
						drop: { lift: 2.6, time: 0.9 },
						interval: 1,
						count: 1,
						waitForDefeat: true,
						after: 0,
						bench: { opens: 2, over: 3.6, seats: [[29.8, -25.4]] },
						shotDelay: 1.6,
						opening: { flight: 1.4, loft: 0.15, gentle: true, soft: true },
					},
				],
			},
			// Level 9: Tinaja in front of you, her first ball a gift; then the Snapper who dozed behind
			// her; then the Puffer who watched from the other corner. Nobody comes from an alley.
			9: {
				// One loss, and from then on every ball drops into your empty hand. Stand still for
				// `patience` real seconds and she throws all the same.
				firstFight: { mercy: 1, patience: 0.8 },
				// Once you have had a ball it is yours: spent, it comes home; until it has, nobody
				// arrives or attacks; and the Snapper bites only from in front of you.
				ballHome: true,
				first: { fireAt: 0.6, opening: { flight: 1.25, gentle: true, soft: true } },
				arrivals: [
					{
						x: 26.25,
						z: -13.2,
						r: 1.6,
						preset: 'snapper',
						firstAt: 1.5,
						interval: 1,
						count: 1,
						waitForDefeat: true,
						afterJars: true,
						bench: { opens: 0, seats: [[29.2, -15.1]] },
					},
					{
						x: 26.25,
						z: -13.6,
						r: 1.8,
						preset: 'small',
						firstAt: 1.5,
						interval: 1,
						count: 1,
						waitForDefeat: true,
						after: 0,
						shotDelay: 0.9,
						opening: { flight: 1.3, gentle: true, soft: true },
						holds: 2.5,
						bench: { opens: 1, seats: [[23.4, -15.1]] },
					},
				],
			},
			7: {
				// The jar's one ball is yours to keep, as on Level 9. Then each Snapper comes round the hurdle
				// from where his teeth showed over it, and holds his mouth wide open before he bites. Seconds
				// he holds it, on your first try and after a loss.
				firstFight: { mercy: 1, patience: 0.8 },
				ballHome: true,
				gapes: { windup: 0.9, again: 1.5 },
				// She stands a step aside, so that you see both of them past her from the start.
				first: { x: -11.2, fireAt: 0.6, opening: { flight: 1.25, gentle: true, soft: true } },
				arrivals: [
					{
						x: -8.2,
						z: 20.4,
						r: 0.8,
						put: true,
						preset: 'snapper',
						firstAt: 0.4, // while her pieces are still falling
						interval: 1,
						count: 1,
						waitForDefeat: true,
						afterJars: true,
						bench: { opens: 0, behind: true, seats: [[-8.2, 20.4]] },
					},
					{
						x: -10.3,
						z: 20.4,
						r: 0.8,
						put: true,
						preset: 'snapper',
						firstAt: 0.5, // at once: he has just seen the other beaten
						interval: 1,
						count: 1,
						waitForDefeat: true,
						after: 0,
						bench: { opens: 1, behind: true, seats: [[-10.3, 20.4]] },
					},
				],
			},
		},
		// Which of its cast rests on a level until its first win, counted from 0. On Level 3 the bell's screen
		// hides the far Puffer from the west bridge, so the near one waits there.
		rests: { 3: 1 },
		// Where it waits until then, if not on the flagstone where its fight opens, and which way it faces:
		// on the island's own plan, in metres. Level 10's is behind a wall as you come off the bridge.
		waits: { 10: { x: -5.8, z: 3.4, towards: { x: 3, z: 5.5 } } },
		// Between the wins of Level 10 and Heltborg the Heron stands on the bridge, straight ahead as you come out
		// of Level 10. Level 8's jar, up the steps beyond him, looks away `to` her sister, and hit, sends you to him.
		meets: {
			x: 1.5,
			z: 42.2,
			// The straight line from the bridge to his level's flagstone crosses the drop: go by one of these.
			by: [
				{ x: 4, z: 41 },
				{ x: 2.5, z: 40 },
				{ x: -1, z: 41 },
			],
			// Go by him onto the castle bridge (z under `gone`) and he runs to wait at his post, until you are back
			// off it (z over `home`). `lane` is how far from its middle he passes you, `past` your way by him there.
			gone: 38.5,
			home: 40,
			post: { x: -1.45, z: 26 },
			lane: 2.3,
			pace: 9, // m/s
			past: { x: 1.7, y: 0, z: 26 },
			back: { x: 5, y: 0, z: 42.1 }, // a save made at his feet opens here
			towards: { x: 23, z: 41 },
			sender: { level: 8, to: { x: -24.5, z: 46 } },
		},
		// Win a level for the first time in the World and you come back at `from`, looking along the way out to
		// the next fight not yet won, in this order: the nearest first, and Heltborg last. The beaten one is `at`
		// its side and shows you the way (creatures/way-on.js). `look` is what you see, or else the next
		// creature itself. On the island's own plan, in metres.
		wayOn: {
			order: [2, 3, 4, 5, 8, 7, 6, 9, 10, 11],
			exits: {
				// Walk at the Puffer from Level 2 and you cross the middle of the west bridge. The Snapper of
				// Level 4 sits by the stairs until Level 5 is won, and otherwise keeps to his ring.
				2: [
					{ to: [3], from: { x: -7, z: 5.6 }, at: { x: -13, z: 8.1 } },
					{
						to: [4, 5],
						from: { x: -7, z: 5.6 },
						at: { x: -13, z: 8.1 },
						look: { x: -17, y: 1.7, z: 4.5 },
					},
					{
						to: [6, 9],
						from: { x: -4, z: 6.5 },
						at: { x: 0, z: 9.5 },
						look: { x: 7, y: 1.9, z: 5 },
					},
					{ from: { x: -7, z: 5.5 }, at: { x: -5.3, z: 0.3 }, look: { x: -8, y: 1.7, z: -4.5 } },
				],
				3: [
					{
						to: [4, 5],
						from: { x: -5, z: 1.8 },
						at: { x: -9.9, z: -0.7 },
						look: { x: -15, y: 1.8, z: 1.3 },
					},
					{ from: { x: -5.5, z: -2.3 }, at: { x: -1.4, z: 1.4 }, look: { x: 4, y: 1.8, z: 0.8 } },
				],
				4: [
					{
						to: [5],
						from: { x: -10, z: 2.6 },
						at: { x: -6.6, z: -4.2 },
						look: { x: -10, y: 2.4, z: -6 },
					},
					{ to: [3, 2, 6, 9], from: { x: -10, z: 6.5 }, look: { x: -10.2, y: 2.6, z: 12 } },
					{ from: { x: -3.5, z: 0.5 }, look: { x: 5.5, y: 1.8, z: -1 } },
				],
				5: [
					{
						to: [4, 3],
						from: { x: -10.5, z: -17.7 },
						at: { x: -13.4, z: -13.6 },
						look: { x: -12.6, y: 1.2, z: -7 },
					},
					{
						from: { x: -9.5, z: -21.7 },
						at: { x: -5.7, z: -17.8 },
						look: { x: -0.2, y: 1.6, z: -18 },
					},
				],
				6: [
					{
						to: [9, 10],
						from: { x: 23, z: -18.7 },
						at: { x: 27.6, z: -16.8 },
						look: { x: 36.5, y: 1.8, z: -19 },
					},
					{
						from: { x: 26.5, z: -12.4 },
						at: { x: 22.1, z: -14.6 },
						look: { x: 15.5, y: 1, z: -12 },
					},
				],
				7: [
					{
						to: [8, 10, 11],
						from: { x: -12.5, z: 18 },
						at: { x: -9, z: 14.4 },
						look: { x: -10, y: 2.6, z: 10 },
					},
					{
						to: [4, 5],
						from: { x: -7.5, z: 17.5 },
						at: { x: -12.6, z: 15.4 },
						look: { x: -21.5, y: 2, z: 18 },
					},
					// Round the corner already, before the stair up to the bridge. From the court you see only
					// the wall beside it.
					{ from: { x: -2.7, z: 17.4 }, at: { x: -0.1, z: 14.1 }, look: { x: 4, y: 1.8, z: 14.9 } },
				],
				8: [
					{
						to: [5, 4],
						from: { x: -7, z: -16.25 },
						at: { x: -11.5, z: -14.25 },
						look: { x: -18, y: 1.5, z: -19.25 },
					},
					{
						to: [11, 10, 9],
						from: { x: -3.5, z: -18.5 },
						at: { x: -0.5, z: -13.8 },
						look: { x: 5, y: 1.7, z: -13 },
					},
					{
						from: { x: -4.5, z: -19 },
						at: { x: -7.6, z: -14.4 },
						look: { x: -6.2, y: 1.3, z: -9.3 },
					},
				],
				9: [
					{
						to: [6, 2, 3],
						from: { x: 26.8, z: -10 },
						at: { x: 24.2, z: -6.3 },
						look: { x: 26.1, y: 1.7, z: -3.5 },
					},
					// Square before the doorway in the west wall, clear of the pillar beside it.
					{
						from: { x: 29.5, z: -18.4 },
						at: { x: 23.8, z: -21.2 },
						look: { x: 20.5, y: 1.6, z: -18.5 },
					},
				],
				10: [
					{
						to: [9, 6],
						from: { x: -7.5, z: 4 },
						at: { x: -2.6, z: 6.6 },
						look: { x: 2, y: 1.8, z: 4.6 },
					},
					{ from: { x: -6, z: 1 }, at: { x: -11.2, z: -0.7 }, look: { x: -16, y: 1.6, z: 1.6 } },
				],
			},
		},
		// Until Level 8 is first won in the World, the jar you challenge hands you over: she leads you to
		// `at`, right in front of Gabán, and leaps aside from there to her own post. He fights alone, his
		// every ball slow and his belly bare for as long as you hold one, and when he sits down you have won.
		handover: {
			8: {
				at: { x: -5.3, z: -17 },
				leap: { lift: 1.2, time: 0.8 },
				beside: 2.4, // his fall bounces her this far to the side of your line to him
				openings: {
					gaban: { flight: 1.4, loft: 0.15, lesson: true, patient: true, soft: 'mercy' },
				},
			},
		},
		stride: 4.4,
		turn: 3.6,
		least: 0.8,
		settle: 0.35,
		berth: 1.1,
		vault: 1.6,
		clearance: 0.45,
	},
	resetGuard: 0.35, // real seconds before R resets the walk after a winning replay
	eye: 1.05,
	look: 0.0022, // radians per pixel of mouse
	// Radians per CSS pixel of drag, pixels from the stick's centre to its rim, share of the rim that
	// still counts as rest, and pixels a thumb on a button slides before it steers the eye.
	touch: { look: 0.0055, stick: 52, deadzone: 0.18, slop: 8 },
	arrow: { tap: 0.014, speed: 2.85, ramp: 0.34 }, // radians, radians/s, real seconds to full speed
	// Time: standing still runs the world at `idle`; movement runs it whole except at the crest of a jump.
	idle: 0.06,
	sweep: 0.33, // fastest the court runs from looking around alone
	sweepSpeed: 2.35, // radians per real second for a full sweep
	rise: 22, // per second, toward whole time
	fall: 9, // per second, back toward idle
	burst: 0.18, // real seconds a catch or throw spends at whole time
	grabBurst: 0.06, // a swipe at empty air
	// Player
	speed: 4.55,
	accel: 14, // per second: how quickly she reaches the speed you ask for, and stops
	jump: 8.2,
	hang: { scale: 0.22, crest: 1.5, edge: 4.7 }, // world speed at the crest; vertical speed thresholds in m/s
	gravity: 18,
	dash: { speed: 19, time: 0.16, cooldown: 0.55 },
	radius: 0.45,
	height: 1.15,
	// Floors that change the price of a step (floors.js). Glaze: m/s² your feet push and the glide
	// sheds, and the share of speed a ball keeps at each touch. Sand: shares of the usual walk,
	// dash and jump.
	floors: {
		glaze: { push: 6, friction: 3, roll: 0.996 },
		sand: { speed: 0.42, dash: 0.45, jump: 0.72 },
	},
	// The hand
	grace: 0.1, // real seconds from an early press until the fingers close
	reach: 2.9, // a jar's ball this close to the hand can be caught
	catchAngle: (11 * Math.PI) / 180, // aim at the centre, or just graze the edge up close
	throwSpeed: 26,
	throwGravity: 5,
	// Shared lathe sections [radius, height] for drawing and orb contact.
	profiles: {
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
			[0.6, 0.27],
			[0.76, 0.5],
			[0.82, 0.84],
			[0.8, 1.2],
			[0.735, 1.44],
			[0.7, 1.56],
			[0.62, 1.68],
			[0.48, 1.78],
			[0.31, 1.84],
			[0.275, 1.9],
			[0.29, 2.24],
			[0.32, 2.29],
			[0.36, 2.38],
			[0.3, 2.46],
		],
		// His whole body and head. The arms stand outside it.
		gaban: [
			[0.01, 0.02],
			[0.62, 0.02],
			[0.84, 0.24],
			[1.02, 0.5],
			[1.08, 0.8],
			[1.04, 1.1],
			[0.97, 1.36],
			[0.86, 1.56],
			[0.68, 1.7],
			[0.59, 1.8],
			[0.6, 1.98],
			[0.56, 2.16],
			[0.42, 2.3],
			[0.2, 2.37],
			[0.01, 2.38],
		],
	},
	// Tinaja wanders between throws. Botijo leaps clear of the return once per spit.
	// The signed stride runs from home to the first end, then hops cross the whole path.
	// Presets are the keys used by saved encounters. Use the creature's id in play.
	// Tinaja's first fight in the World, until you have won it once, and Gabán's on Level 8.
	firstFight: {
		cone: (55 * Math.PI) / 180, // the glove finds her ball anywhere in view, not just at the reticle
		early: 0.5, // s of the round that a press too soon still counts
		late: 0.2, // s the ball may be upon you before you fall
		daze: 1.8, // s she reels from her first crack
		patience: 3, // real seconds you may stand still with an empty hand before she stops waiting
		mercy: 2, // losses in a row before her throws land in an empty hand by themselves
		// In the Yard one loss is enough, and the glove goes out to meet a ball it will catch for you.
		yard: { mercy: 1, reaches: true },
	},
	shooters: [
		{
			preset: 'big',
			id: 'tinaja',
			scale: tinajaScale,
			mouth: 1.95 * tinajaScale,
			loft: [1, 0.32, 0.88], // gravity per throw as a share of normal: 1 lobs, low drives flat
			step: { stride: -2, lift: 0.24, time: 0.88, rest: 0.38 },
		},
		{
			preset: 'tall',
			id: 'botijo',
			scale: botijoScale,
			mouth: 2.45 * botijoScale,
			loft: [0.16, 0.24, 0.86],
			step: { stride: -2.7, lift: 0.85, time: 0.48, afterSpit: 0.04 },
		},
		{
			preset: 'small',
			id: 'puffer',
			scale: 0.8,
			mouth: 2.02,
			loft: [0.38, 1, 0.2, 0.7],
		},
		{
			preset: 'gaban',
			id: 'gaban',
			scale: gabanScale,
			mouth: 2.62 * gabanScale, // over his head, where he throws from
			loft: [1, 0.7],
		},
	],
	every: [2.6, 3.6], // the pause between throws, drawn between these
	spite: 0.72, // each broken jar multiplies the others' pause by this
	windup: 0.45,
	zoneShotDelay: 0.65, // seconds after each arrival, including the windup
	ballSpeed: 11, // across the ground
	ballGravity: 9,
	ballRadius,
	heldRadius: (ballRadius * 4) / 3,
	arcDots: 5, // steps of flight to show ahead of an incoming ball in slow time
	weave: 0.65, // seconds the jars remember a reversal
	melee: 3.5, // within this distance of the mouth, always intercept the player
	bounce: 0.45,
	linger: 2.2, // seconds a spent ball rolls before it is gone
	jarRadius: 1.15, // generous belly contact
	spout: { x: 0.44, y: 2.08, z: 0.75, radius: 0.22, tilt: [0.9, 0, -0.35] }, // Botijo's forward lip in local space, and its lean in radians
	rimHold: 0.065, // real seconds on a clean mouth hit
	// After the end
	beat: 1.1, // real seconds of slow motion before the replay
	won: { beat: 2.7, iris: 0.4, cheer: [0.45, 0.9] }, // after a win you watch the beaten one for `beat`, then the picture shuts and opens on the replay; the glove celebrates as soon as it is free between the two `cheer` times
	sat: { tilt: 0.95, drop: 0.2, beat: 1.9 }, // the king on top of you: how far up you look, how fast you are squashed, how long he stays
	impact: 0.05, // one held drawing on a direct hit
	drop: 0.46, // eyes to the tiles
	rebound: 0.66, // world seconds for the offending ball to touch down
	aftermath: 0.52, // watch it hop before cutting to the replay
	replayTail: 1.2,
	// Time history, fine-seeking vernier and independent camera
	time: {
		horizon: 120, // world seconds kept in the sliding window
		maxFrames: 9600,
		maxFacts: 4096,
		sampleStep: 1 / 90, // world seconds between regular pose samples
		fineStart: 22, // pixels pulled off the track before vernier gearing engages
		fineScale: 50, // pixels per gear octave as you pull further out
		minGear: 1 / 32, // finest vernier ratio
		magnetWindow: 0.042, // world seconds around an impact detent in fine gear
		magnetPull: 0.38,
		wheelFriction: 13, // per real second, flywheel coast decay after a flick
		resumeZip: 0.15, // real seconds to reel back to the live edge on resume
		orbitDistance: 4.2, // metres from the player in third person
		flySpeed: 9.5, // metres per real second for free camera flight
	},
}
