// The jar court (`?mode=jars`): numbers in metres, seconds of world time and m/s unless noted.
export default {
	// Tagoror, Altamesa's central court, between its four council pillars, looking north into the shade wing.
	map: 'altamesa',
	spawn: { x: -6, z: 8 },
	sun: { x: -0.85, y: 0.4, z: -0.45 }, // where the drawn sun hangs; lower than the light, so you can see it
	eye: 1.05,
	look: 0.0022, // radians per pixel of mouse
	arrow: { tap: 0.014, speed: 2.85, ramp: 0.34 }, // radians, radians/s, real seconds to full speed
	// Time: standing still runs the world at `idle`; moving, jumping, dashing and the hand run it whole.
	idle: 0.06,
	sweep: 0.33, // fastest the court runs from looking around alone
	sweepSpeed: 2.35, // radians per real second for a full sweep
	rise: 22, // per second, toward whole time
	fall: 9, // per second, back toward idle
	burst: 0.28, // real seconds a catch or throw spends at whole time
	// Kappa
	speed: 4.55,
	accel: 14, // per second: how quickly she reaches the speed you ask for, and stops
	jump: 8.2,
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
	assist: 0.11, // radians: a throw this near a live jar flies true to it
	// Separate east-west paths between the pillars. The signed stride runs from home to
	// the first end of the path; subsequent hops cross the whole path in the same time.
	jars: [
		{
			preset: 'big',
			id: 'tinaja',
			x: -11,
			z: -3,
			scale: 1,
			mouth: 1.95,
			loft: [1, 0.32, 0.88], // gravity per throw as a share of normal: 1 lobs, low drives flat
			step: { stride: -2, lift: 0.24, time: 0.88, rest: 0.38, first: 0.38 },
		},
		{
			preset: 'tall',
			id: 'botijo',
			x: -6,
			z: -6,
			scale: 1,
			mouth: 2.45,
			loft: [0.16, 0.24, 0.86],
			step: { stride: -2.2, lift: 0.38, time: 0.72, rest: 0.29, first: 0.05 },
		},
		{
			preset: 'small',
			id: 'tinaja',
			x: -1,
			z: -3,
			scale: 0.8,
			mouth: 1.55,
			loft: [0.38, 1, 0.2, 0.7],
			step: { stride: 2.4, lift: 0.52, time: 0.59, rest: 0.22, first: 0.57 },
		},
	],
	opening: [0.3, 0.9, 1.5], // first windups in freeplay, one per jar
	every: [2.6, 3.6], // the pause between throws, drawn between these
	spite: 0.72, // each broken jar multiplies the others' pause by this
	windup: 0.45,
	ballSpeed: 11, // across the ground
	ballGravity: 9,
	ballRadius: 0.162,
	heldRadius: 0.216,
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
}
