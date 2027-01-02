import { ballGravity, ballRadius, profiles, spout, windup } from '../../core/creatures/measures.js'

// Campaign and Playground (`/play`): numbers in metres, seconds of world time and m/s unless noted.
const tinajaScale = 0.696
const botijoScale = 0.753
const gabanScale = 0.704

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
		levels: [2, 4, 5, 6, 7, 8, 9, 10, 11],
		pace: 7,
		stalk: 2.7, // a Heron does not hurry
		answer: 1.1, // game seconds the first ball is aloft when a fight opens beside a creature with no post
		// Until a level here is first won in the World, its fight comes one lesson at a time: the
		// resting creature alone (with `first` laid over it), then these `arrivals` once it has
		// fallen (`afterJars`), in place of the rest of the level's cast.
		lessons: {
			// Level 2: both Gabáns at once, throwing by turns, and nothing eased. While you aim at one, mind the
			// other. `earnest`: the glove forgives nothing, but the beaten are solid, a leap over the rim
			// costs nothing, and one you can't see calls this many seconds before he throws (`seen`).
			2: {
				firstFight: { earnest: 1.2 },
				first: {
					yields: -10.1, // beaten, he makes room and points at the other
					opening: { seen: true, pair: 0.1 },
				},
				arrivals: [
					{
						x: -0.15, // behind the gate's right pier, as in levels.json: step aside to reach him
						z: -1.2,
						r: 1.5,
						put: true,
						preset: 'gaban',
						firstAt: 0,
						interval: 1,
						count: 1,
						shotDelay: 4.8, // half his round of throws after the other's first
						opening: { seen: true, pair: 0.1 },
					},
				],
			},
		},
		// Which of its cast rests on a level until its first win, counted from 0. On Level 3 the bell's screen
		// hides the far Puffer from the west bridge, so the near one waits there.
		rests: { 3: 1 },
		// Where it waits until then, if not on the flagstone where its fight opens, and which way it faces:
		// on the island's own plan, in metres. Level 10's is behind a wall as you come off the bridge.
		waits: {
			// The thief waits straight ahead of the stair, not against the back wall where you play.
			6: { x: 27.5, z: -12.75, towards: { x: 21.5, z: -13.5 } },
			10: { x: -5.8, z: 3.4, towards: { x: 3, z: 5.5 } },
		},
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
					{
						from: { x: -3.2, z: 17.85 },
						at: { x: -0.65, z: 19.65 },
						look: { x: 4, y: 1.8, z: 14.9 },
					},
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
						at: { x: 22.3, z: -21 },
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
	sweep: 0.33, // how fast the court runs through a full sweep; in a level's fight a whirl runs it faster
	sweepSpeed: 2.35, // radians per real second for a full sweep
	rise: 22, // per second, toward whole time
	fall: 9, // per second, back toward idle
	burst: 0.18, // real seconds a catch or throw spends at whole time
	grabBurst: 0.06, // a swipe at empty air
	// Dodge a shot by a hair and even your own running is slow for
	// `time` real seconds, the last `ease` of them coming back to speed. Catching another
	// ball `within` that many seconds of the fight buys the same again to aim. A throw ends it.
	heartbeat: { scale: 0.22, time: 1.4, ease: 0.35, within: 1.5 },
	// Player
	speed: 4.55,
	accel: 14, // per second: how quickly she reaches the speed you ask for, and stops
	jump: 8.2,
	hang: { scale: 0.22, crest: 3.0, edge: 7.4, fallCrest: 2.6, fallEdge: 6.4 }, // world speed at the crest; rising and falling vertical speed thresholds in m/s
	gravity: 18,
	// On trial at `&hop` and `&hop=2` (hop.js). m/s each jump taken as you land adds to your run, and the
	// most they add up to; then the seconds you have on your feet to jump again, the seconds before landing
	// that a press already counts, and the m/s² the extra sheds once you walk on.
	hop: {
		subtle: { nudge: 0.25, cap: 0.75 },
		lively: { nudge: 0.4, cap: 1.4 },
		rhythm: 0.16,
		early: 0.12,
		bleed: 2.5,
	},
	dash: { speed: 19, time: 0.16, cooldown: 0.55 },
	radius: 0.45,
	height: 1.15,
	// Floors that change the price of a step (floors.js). Glaze: m/s² your feet push and the glide
	// sheds, and the share of speed a ball keeps at each touch. Sand: shares of the usual walk,
	// dash and jump. `skid`: m/s a Snapper leaves his charge with on glaze, and `heels` the m/s² that stop
	// him once he is off it.
	floors: {
		glaze: { push: 6, friction: 3, roll: 0.996, skid: 7 },
		sand: { speed: 0.42, dash: 0.45, jump: 0.72 },
		heels: 30,
	},
	// The hand
	grace: 0.1, // real seconds from an early press until the fingers close
	reach: 2.9, // a jar's ball this close to the hand can be caught
	// When a Snapper bites stone, a tooth springs `far` m back the way he came in `time` s. Step on it
	// (`underfoot` m) or click within `reach` m. He sits dizzy for `daze` s.
	snapperTeeth: { daze: 2.6, far: 3.4, time: 0.75, underfoot: 0.85, reach: 2.2 },
	catchAngle: (11 * Math.PI) / 180, // aim at the centre, or just graze the edge up close
	throwSpeed: 26,
	throwCore: 0.055, // metres of solid radius at a near edge
	throwReach: 0.1, // seconds after release before the whole ball catches an edge
	throwGravity: 5,
	// Shared lathe sections [radius, height] for drawing and orb contact.
	profiles: {
		...profiles,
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
	// The stance governs room to hop and the forward reach of a throw, independent of body size.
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
			stance: 0.765,
			mouth: 1.95 * tinajaScale,
			loft: [1, 0.32, 0.88], // gravity per throw as a share of normal: 1 lobs, low drives flat
			step: { stride: -2, lift: 0.24, time: 0.88, rest: 0.38 },
		},
		{
			preset: 'tall',
			id: 'botijo',
			scale: botijoScale,
			stance: 0.846,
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
	glare: 0.9, // seconds a Snapper or Heron struck by a pot's ball stands and stares at her (`crossfire`)
	spite: 0.72, // each broken jar multiplies the others' pause by this
	keepaway: {
		mark: 3.55, // within a glove's reach of the lane when he looks
		passes: 1, // completed passes before he raises the ball for a drive
		wait: 0.95,
		quick: 0.62, // seconds before passing, then with only two left
		flight: 1.15,
		fast: 0.85, // seconds from hand to hand
		hand: 1.27 * gabanScale,
		chest: 2.35 * gabanScale, // metres out in front of his coat, and up
		low: 0.36,
		high: 3.25, // metres above his hands, through the gap and over the wall
		slow: 0.22, // least share of world speed with a pass in reach
		aim: 0.85,
		warning: 0.38, // seconds overhead, and how much you must have seen
		flounce: 0.27,
		open: 1.3, // seconds of surprise, then of asking for it back
		loose: 0.6, // seconds before one of them claims a loose ball
		near: 3.8,
		run: 4.5,
		stride: 3, // where the last stops, his speed and radians per metre
		call: 1.5, // seconds between calls if he stands behind you
	},
	windup,
	zoneShotDelay: 0.65, // seconds after each arrival, including the windup
	ballSpeed: 11, // across the ground
	ballGravity,
	ballRadius,
	heldRadius: (ballRadius * 4) / 3,
	arcDots: 5, // steps of flight to show ahead of an incoming ball in slow time
	weave: 0.65, // seconds the jars remember a reversal
	melee: 3.5, // within this distance of the mouth, always intercept the player
	bounce: 0.45,
	linger: 2.2, // seconds a spent ball rolls before it is gone
	jarRadius: 1.15, // generous belly contact
	spout,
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
	// Taking over a lost replay (cut-in.js), in world seconds: on which level, how far apart its
	// checkpoints are and how many it keeps, how long before the blow you are put back at the
	// latest, and how far back once the film is over.
	cutIn: { level: 5, every: 0.05, most: 2400, lead: 0.45, back: 3 },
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
