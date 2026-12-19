// The jar court (`?mode=jars`): numbers in metres, seconds of world time and m/s unless noted.
const bigScale = 0.765
const tallScale = 0.846
const ballRadius = 0.1377

export default {
	// Tagoror, Altamesa's central court, between its four council pillars, looking north into the shade wing.
	map: 'altamesa',
	spawn: { x: -6, z: 8 },
	sun: { x: -0.85, y: 0.4, z: -0.45 }, // where the drawn sun hangs; lower than the light, so you can see it
	eye: 1.05,
	look: 0.0022, // radians per pixel of mouse
	arrow: { tap: 0.014, speed: 2.85, ramp: 0.34 }, // radians, radians/s, real seconds to full speed
	// Time: standing still runs the world at `idle`; movement runs it whole except at the crest of a jump.
	idle: 0.06,
	sweep: 0.33, // fastest the court runs from looking around alone
	sweepSpeed: 2.35, // radians per real second for a full sweep
	rise: 22, // per second, toward whole time
	fall: 9, // per second, back toward idle
	burst: 0.18, // real seconds a catch or throw spends at whole time
	grabBurst: 0.06, // a swipe at empty air
	// Kappa
	speed: 4.55,
	accel: 14, // per second: how quickly she reaches the speed you ask for, and stops
	jump: 8.2,
	hang: { scale: 0.22, crest: 1.5, edge: 4.7 }, // world speed at the crest; vertical speed thresholds in m/s
	gravity: 18,
	dash: { speed: 19, time: 0.16, cooldown: 0.55 },
	radius: 0.45,
	height: 1.15,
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
	},
	// Separate east-west paths between the pillars. The signed stride runs from home to
	// the first end of the path; subsequent hops cross the whole path in the same time.
	jars: [
		{
			preset: 'big',
			id: 'tinaja',
			x: -11,
			z: -3,
			scale: bigScale,
			mouth: 1.95 * bigScale,
			loft: [1, 0.32, 0.88], // gravity per throw as a share of normal: 1 lobs, low drives flat
			step: { stride: -2, lift: 0.24, time: 0.88, rest: 0.38, first: 0.38 },
		},
		{
			preset: 'tall',
			id: 'botijo',
			x: -6,
			z: -6,
			scale: tallScale,
			mouth: 2.45 * tallScale,
			loft: [0.16, 0.24, 0.86],
			step: { stride: -2.2, lift: 0.38, time: 0.72, rest: 0.29, first: 0.05 },
		},
		{
			preset: 'small',
			id: 'puffer',
			x: -1,
			z: -3,
			scale: 0.8,
			mouth: 2.02,
			loft: [0.38, 1, 0.2, 0.7],
		},
	],
	opening: [0.3, 0.9, 1.5], // first windups in freeplay, one per jar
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
	melee: 3.5, // within this distance of the mouth, always intercept Kappa
	bounce: 0.45,
	linger: 2.2, // seconds a spent ball rolls before it is gone
	jarRadius: 1.15, // generous belly contact
	spout: { x: 0.44, y: 2.08, z: 0.75, radius: 0.22 }, // Botijo's forward lip in local space
	rimHold: 0.065, // real seconds on a clean mouth hit
	// After the end
	beat: 1.1, // real seconds of slow motion before the replay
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
		maxSteps: 32768,
		checkpointEvery: 0.5, // world seconds between reversible sim snapshots
		sampleStep: 1 / 90, // world seconds between regular pose samples
		fineStart: 22, // pixels pulled off the track before vernier gearing engages
		fineScale: 50, // pixels per gear octave as you pull further out
		minGear: 1 / 32, // finest vernier ratio
		magnetWindow: 0.042, // world seconds around an impact detent in fine gear
		magnetPull: 0.38,
		wheelFriction: 13, // per real second, flywheel coast decay after a flick
		resumeZip: 0.15, // real seconds to reel back to the live edge on resume
		orbitDistance: 4.2, // metres from Kappa when stepping out of her eyes
		flySpeed: 9.5, // metres per real second for free camera flight
	},
}
