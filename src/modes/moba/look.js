// MOBA presentation numbers: views, sounds and juice. Nothing here changes a match, so the sim's
// tune hash ignores it. Values read live, like tune.js.
export const look = {
	onboarding: {
		goalLift: { tower: 4.5, core: 7.5 },
		towerWarning:
			'This tower shoots the nearest foe in its ring. Step back and let your minions walk in first.',
		towerWarningWidth: 260,
		walkDistance: 10,
		arrowFade: 0.8,
		arrowY: 0.2,
		arrowOffset: 1.5,
		arrowLength: 2.5,
		arrowWidth: 0.7,
		arrowHead: 0.8,
		stipplePixels: 2,
		pointerMargin: 64,
		pointerTop: 115,
		pointerBottom: 180,
		// Readouts, not buttons: a thin line and a soft shadow's opacity (look.md, Frame means press).
		stickerBorder: 1.5,
		stickerShadow: 0.22,
		stickerCorner: 999,
		stickerPadding: 8,
		font: 16,
	},
	pips: {
		inset: 0.92,
		size: 12,
		height: 1.1,
		markerMargin: 48,
		markerFont: 14,
		markerBorder: 2,
		markerCorner: 8,
		markerPadding: 4,
	},
	ballConfetti: {
		count: 96,
		size: 0.16,
		life: 1.4,
		speed: 9,
		speedMin: 0.25,
		lift: 8,
		liftMin: 0.35,
		gravity: 9,
		spin: 8,
	},
	// Screen-space health bars: CSS pixels except lift (world metres).
	healthBars: {
		heroWidth: 88,
		structureWidth: 150,
		minorWidth: 42,
		height: 10,
		minorHeight: 6,
		border: 2,
		lift: 0.15,
		gap: 7,
		font: 12,
		tickMinGap: 4,
	},
	// Bloom (core/stylepass.js `glows`): the colour each light source adds over the frame,
	// already dimmed; the pass blurs it at quarter size. Team crystals glow in their own hue,
	// the only scenery-sized glow allowed one (look.md, Structures).
	glow: {
		strength: 1,
		radius: 1.6,
		crystalA: 0x3f8fd0,
		crystalB: 0xc84a4a,
		ball: 0xb89a40,
	},
	laneView: {
		// Overthrow's stone structures (lane-view.js); metres from the structure's foot.
		stone: {
			sides: 10,
			drum: 1.1,
			shaft: 2.3,
			shaftTop: 0.62,
			shaftBottom: 0.78,
			crown: 0.86,
			crownHeight: 0.55,
			crenels: 6,
			crenelSize: 0.38,
			tip: 0.65,
			tipAspect: 1.7,
			bannerWidth: 0.75,
			bannerHeight: 1.5,
			bannerDepth: 0.08,
			plinth: 0.9,
			step: 0.78,
			stepShift: [0.22, -0.14], // the upper step sits off-centre, x and z
			bevel: 0.14, // the rim's chamfer
			chip: 0.2, // how deep a chipped rim notch goes
			chipChance: 0.35,
			jitter: 0.05, // every stone vertex wanders this far
			cracks: 4, // ink cracks on the plinth's camera-facing faces
			crackWidth: 0.08,
			seed: 7, // all clients chip and crack the same stone
			shadowY: 0.012, // between the court's inlays (0.01) and road prints (0.015)
			carving: {
				petals: 8,
				petalSides: 8,
				petalWidth: 0.28,
				flowerHeart: 0.2,
				relief: 0.13,
				panelBorder: 0.055,
				bevel: 0.055,
				chip: 0.045,
			},
			damageLean: 0.035, // radians at 66%; the tower turns about its foot
			damageLastLean: 0.12, // radians at 33%
			damageCrack: 0.055, // width of the two staged splits in the stone
		},
		rubbleRadius: 0.7,
		rubbleHeight: 0.35,
		// Flagfall's laser gate: two emitter posts and a hologram beam sheet between them.
		laser: {
			post: 0.45, // the posts' half-width
			cap: 0.35, // the team-coloured emitter on top
			stub: 0.6, // what's left of a post once the gate falls
			beamInset: 0.15, // the sheet's gap above the ground and below the caps
			opacity: 1.3,
			lines: 6,
			flicker: 0.6,
		},
		shatterLife: 0.8,
		shatterSpread: 2,
		shatterLift: 1.5,
		shatterPieces: 5,
		shatterSize: 0.5,
		shatterSpin: 3,
		domeSegments: 16,
		domeWidth: 0.045,
		// The invulnerability dome: dashed horizontal rings on a dome over the structure, never meridians
		// (seen edge-on from the match camera a meridian reads as a pole through the crystal).
		domeRings: [0, 0.45], // a third, higher ring crossed the crystal and was too loud
		domeReach: 0.9, // past the structure's radius at the ground
		domeLift: 0.6, // over the structure's height
		domeDash: 0.1, // a dash's thickness; thinner and the style pass inks it grey
		crenels: 8,
		coreSpin: 0.4,
		coreWidth: 0.64,
		coreAspect: 1.7,
		coreLower: 0.72, // the lower half is shorter than the upper
		coreJitter: 0.06, // facet vertices wander this far (× width)
		coreLean: [0.035, 0.012], // ~2° about z and a touch about x
		coreGap: 0.6, // the crystal floats this far over the plinth
		coreBob: 0.12,
		coreBobSpeed: 1.1,
		shieldLife: 0.3,
		shieldPulse: 0.08,
		coreCrack: 1 / 3,
		corePose: 0.3,
		minionHeight: 1.26,
		bruteRadius: 0.45,
		bruteHeight: 2.1,
		brutePose: 0.6,
		drumHeight: 0.8,
		shaftTop: 0.45,
		shaftBottom: 0.7,
		shaftHeight: 2.4,
		shaftY: 0,
		flagRadius: 0.6,
		flagHeight: 0.8,
		flagY: 1.6,
		flagSides: 4,
		segments: 12,
		capSegments: 4,
		footWidth: 0.5,
		footHeight: 0.12,
		footDepth: 0.4,
		// One role prop each, read from above: melee a kite shield tipped back toward the sky,
		// ranged a tall staff with a gem past the head, wizard a dark horned hood, brute a stone helm.
		shieldWidth: 0.5,
		shieldHeight: 0.62,
		shieldTilt: 0.6,
		staffRadius: 0.045,
		staffHeight: 1.75,
		staffGem: 0.15,
		staffOut: 0.16,
		hoodRadius: 0.32,
		hoodHeight: 0.55,
		hornLength: 0.5,
		hornRadius: 0.09,
		helmRadius: 0.5,
		helmHeight: 0.5,
		helmBrow: 0.12,
		aggroLife: 0.5,
		aggroWidth: 6,
		aggroPing: 1.3,
		towerCharge: 0.15,
		fortPose: 0.15,
		meleePose: 0.5,
		rangedPose: 0.4,
		wizardPose: 0.35,
		// Minion swings: the windup peaks at windupHold of the tell and hangs there; the strike overshoots and decays.
		windupHold: 0.65,
		windupSquash: 0.2,
		strikeReach: 0.8,
		strikeDecay: 10,
		strikeFrom: 0.6,
		ringWidth: 0.06,
		ringSegments: 64,
		ringY: 0.09,
		globeRing: 0.06, // the health globe's pickup ring, drawn at tune.globes.pickup
		globeRingY: 0.03,
		globeBob: 0.1,
		globeBobSpeed: 2.5,
		tetherWidth: 0.04,
		tetherHeight: 0.04,
		tetherY: 1.3,
		orbScale: 1.5,
		labelHeight: 0.75,
		feedbackDecay: 12,
	},
	damageNumbers: {
		enabled: true,
		font: 56,
		family: "'Sniglet', 'Josefin Sans', sans-serif", // canvas: no CSS vars
		outline: 7,
		spacing: 4, // px between digits, so the outlines don't fuse them
		height: 0.7,
		y: 2,
		life: 0.85,
		fade: 0.35,
		rise: 1,
		drift: 0.3,
		popIn: 0.16,
		overshoot: 2.2,
		spread: 0.5,
		crit: { life: 1.15, punch: 1.8, tilt: 0.14 },
		sizing: { min: 0.65, max: 1.15, growth: 0.17, crit: 1.25, xp: 0.5, overheal: 0.45 },
		colors: {
			damage: '#ff9a2e',
			crit: '#c77dff',
			xp: '#ffd76a',
			heal: '#5cf07a',
			healCrit: '#b6ff5c',
			overheal: '#5cf07a80',
			outline: '#000',
		},
	},
	// Silhouettes and costume geometry apply on restart. The collision disc stays 0.45 m.
	silhouettes: {
		segments: 24,
		bodyRadius: 0.29,
		bodyHalfHeight: 0.6,
		discY: 0.08,
		discBorder: 0.06,
		quiverRadius: 0.14,
		quiverHeight: 0.8,
		quiverY: 0.15,
		quiverZ: 0.38,
		arrowCount: 3,
		arrowSpacing: 0.22,
		arrowFan: 0.42,
		arrowTilt: (35 * Math.PI) / 180,
		finCount: 2,
		arrowRadius: 0.045,
		arrowHeight: 1.1,
		arrowY: 0.55,
		fletchingRadius: 0.17,
		fletchingHeight: 0.3,
		kappaWidth: 0.9,
		kappaDepth: 0.8,
		kappaHeight: 0.8,
		corner: 0.16,
		gloveWidth: 0.65,
		gloveDepth: 0.5,
		gloveX: 0.55,
		gloveZ: -0.25,
		fingerRadius: 0.16,
		fingerCount: 4,
		fingerSpacing: 0.14,
		mandadorWidth: 1.3,
		mandadorDepth: 0.25,
		mandadorHeight: 1.5,
		megaphoneRadius: 0.28,
		megaphoneMouth: 0.2,
		megaphoneLength: 0.65,
		megaphoneZ: -0.6,
		megaphoneY: 0.25,
		// The team foot disc reaches past the body by this much, so the accent reads from the match camera.
		discReach: 0.16,
		discOpacity: 0.22, // the disc's team wash over the ground
		rimOpacity: 0.85, // and its thin team rim
		// Your own hero only: a cream ring outside the disc's ink rim, then a thin ink edge.
		yoursGap: 0.02,
		yoursWidth: 0.12,
	},
	// How units meet the ground (core/shadows.js): a dark contact shadow underfoot, reaching
	// `contactReach` times the unit's radius plus `contactPad` m so it shows past the foot disc,
	// and a cast shadow `castWidth` times as wide and at most `castMax` times the unit's height.
	unitShadows: {
		contact: 0.8,
		contactReach: 1.3,
		contactPad: 0.35,
		cast: 0.7,
		castWidth: 1,
		castMax: 1.2,
	},
	abilityView: {
		bouncedAimRadius: 0.06,
		bouncedAimSpacing: 0.3,
		bouncedAimTipScale: 0.5,
		tellY: 0.087, // above the map's print layers, under the cursor markers
		fillLift: 0.001,
		castLife: 0.15,
		streakLife: 0.25,
		drawLean: 0.14,
		drawTurn: 0.18,
		drawPull: 0.48,
		drawReach: 0.28, // fraction of cast spent reaching into the quiver
		drawSnap: 0.05,
		drawRecover: 0.18,
		drawRecoil: 0.24,
		bowX: -0.38,
		bowY: 0.08,
		bowZ: -0.52,
		bowHeight: 0.95,
		bowCurve: 0.22,
		bowRadius: 0.035,
		bowSegments: 12,
		bowFlex: 0.1,
		handRadius: 0.1,
		handX: 0.24,
		handY: 0.12,
		armRadius: 0.055,
		// E, Rain: `arrows` drop from `height` m, staggered over the delay so all land on the beat.
		// They stick `buried` m deep for `stickLife` s, then sink over `sink` s. On landing the
		// zone flashes for `flashLife` s and an ink ring snaps out `shockGrow` × the radius.
		rain: {
			arrows: 10,
			height: 7,
			stagger: 0.45,
			shaft: 0.8,
			buried: 0.25,
			stickLife: 1.5, // as long as the slow lasts
			sink: 0.25,
			flashLife: 0.12,
			shockLife: 0.3,
			shockGrow: 0.35,
		},
	},
	// The sparring dummies' own body: a burlap sack on a coil spring, all sizes in metres from the disc.
	dummyView: {
		segments: 20,
		springRadius: 0.11,
		springTube: 0.035,
		springTurns: 3,
		springHeight: 0.3,
		sackRadius: 0.38,
		sackHalfHeight: 0.46,
		targetRings: [0.62, 0.42, 0.2], // outer red, cream, bullseye: cap angles in radians
		targetLift: 0.12, // radians the target tilts up from the sack's equator
		seamStitches: 5,
		stitchLength: 0.1,
		stitchWidth: 0.025,
		neckRadius: 0.13,
		neckTube: 0.035,
		headRadius: 0.24,
		eyeX: 0.085,
		eyeY: 0.04,
		eyeSize: 0.11,
		buttonRadius: 0.05,
		mouthY: -0.09,
		mouthWidth: 0.15,
		strawCount: 3,
		strawLength: 0.2,
		strawRadius: 0.035,
		strawFan: 0.5,
		armRadius: 0.085,
		armLength: 0.34,
		armDroop: 0.35, // radians below horizontal at rest
		armY: 0.8, // shoulder height, as a fraction of the sack's height
		wobbleFrequency: 9, // rad/s of the spring wobble
		wobbleDamping: 0.16, // fraction of critical: low rings for longer
		wobbleHit: 4.5, // rad/s a hit throws the top away from the shot
		wobbleRelease: 3.5, // rad/s the lurch that throws a Loose back
		wobbleMax: 0.6, // radians, tilt never exceeds this
		armFlail: 0.5, // arm swing per rad/s of wobble
		hopHeight: 0.12, // metres of each strafing hop at full speed
		hopStride: 1.1, // metres travelled per hop
		hopRock: 0.12, // radians of side-to-side rock per hop
		castLean: 0.35, // radians the dummy rears back during its Loose tell
		castArms: 1.1, // radians the arms rise during the tell
	},
	sounds: {
		slapWindup: { freq: 140, slideTo: 250, type: 'triangle', dur: 0.15, gain: 0.1 },
		slap: { freq: 100, slideTo: 55, type: 'square', dur: 0.1, gain: 0.18 },
		tossWindup: { freq: 180, slideTo: 350, type: 'triangle', dur: 0.12, gain: 0.12 },
		toss: { freq: 440, slideTo: 100, type: 'triangle', dur: 0.09, gain: 0.2 },
		tossHit: { freq: 160, slideTo: 45, type: 'triangle', dur: 0.1, gain: 0.24 },
		catch: { freq: 430, slideTo: 900, type: 'sine', dur: 0.18, gain: 0.14 },
		dive: { freq: 130, slideTo: 580, type: 'sawtooth', dur: 0.2, gain: 0.13 },
		boardExpired: { freq: 950, slideTo: 420, type: 'triangle', dur: 0.18, gain: 0.08 },
		nock: { freq: 180, slideTo: 480, type: 'triangle', dur: 0.08, gain: 0.12 },
		returnNock: { freq: 300, slideTo: 500, type: 'sine', dur: 0.12, gain: 0.12 },
		returnShot: { freq: 540, slideTo: 120, type: 'triangle', dur: 0.1, gain: 0.22 },
		returnHit: { freq: 200, slideTo: 45, type: 'triangle', dur: 0.14, gain: 0.27 },
		caught: { freq: 850, slideTo: 240, type: 'sine', dur: 0.16, gain: 0.16 },
		catchExpired: { freq: 280, slideTo: 120, type: 'sine', dur: 0.1, gain: 0.08 },
		channelCancelled: { freq: 210, slideTo: 100, type: 'triangle', dur: 0.12, gain: 0.1 },
		channelEnd: { freq: 520, slideTo: 700, type: 'triangle', dur: 0.12, gain: 0.12 },
		recallStart: { freq: 260, slideTo: 880, type: 'sine', dur: 0.7, gain: 0.09 },
		recallOpen: { freq: 660, slideTo: 990, type: 'sine', dur: 0.35, gain: 0.08 },
		recallEnter: { freq: 520, slideTo: 1400, type: 'sine', dur: 0.25, gain: 0.11 },
		recallCancelled: { freq: 620, slideTo: 130, type: 'sine', dur: 0.28, gain: 0.1 },
		recallEnd: { freq: 880, slideTo: 1760, type: 'triangle', dur: 0.32, gain: 0.12 },
		ballContested: { freq: 650, slideTo: 350, type: 'triangle', dur: 0.25, gain: 0.16 },
		ballWarn: { freq: 1800, slideTo: 2100, type: 'sine', dur: 0.5, gain: 0.24 },
		ballSpawn: { freq: 200, slideTo: 1000, type: 'triangle', dur: 0.35, gain: 0.25 },
		ballChannel: { freq: 360, slideTo: 540, type: 'sine', dur: 0.2, gain: 0.1 },
		ballPickup: { freq: 800, slideTo: 1600, type: 'triangle', dur: 0.25, gain: 0.2 },
		ballWindup: { freq: 120, slideTo: 300, type: 'sawtooth', dur: 0.3, gain: 0.13 },
		ballThrow: { freq: 1000, slideTo: 80, type: 'sawtooth', dur: 0.2, gain: 0.22 },
		ballGoal: { freq: 440, slideTo: 1320, type: 'triangle', dur: 0.45, gain: 0.3 },
		ballHit: { freq: 70, slideTo: 600, type: 'square', dur: 0.3, gain: 0.3 },
		ballBounce: { freq: 250, slideTo: 130, type: 'triangle', dur: 0.16, gain: 0.2 },
		ballDrop: { freq: 180, slideTo: 90, type: 'sine', dur: 0.14, gain: 0.12 },
		ballPop: { freq: 1200, slideTo: 40, type: 'square', dur: 0.12, gain: 0.2 },
		ballInterrupted: { freq: 420, slideTo: 180, type: 'square', dur: 0.1, gain: 0.1 },
		ballDenied: { freq: 95, slideTo: 65, type: 'triangle', dur: 0.08, gain: 0.1 },
		core: { freq: 350, slideTo: 70, type: 'sine', dur: 0.25, gain: 0.22 },
		shielded: { freq: 1400, slideTo: 700, type: 'triangle', dur: 0.12, gain: 0.12 },
		levelUp: { freq: 600, slideTo: 1500, type: 'sine', dur: 0.35, gain: 0.2 },
		globe: { freq: 450, slideTo: 950, type: 'sine', dur: 0.22, gain: 0.16 },
		matchOver: { freq: 220, slideTo: 880, type: 'triangle', dur: 0.6, gain: 0.3 },
		tower: { freq: 160, slideTo: 500, type: 'square', dur: 0.18, gain: 0.18 },
		brute: { freq: 120, slideTo: 45, type: 'sawtooth', dur: 0.18, gain: 0.1 },
		melee: { freq: 200, slideTo: 90, type: 'triangle', dur: 0.07, gain: 0.08 },
		ranged: { freq: 510, slideTo: 220, type: 'sine', dur: 0.1, gain: 0.08 },
		wizard: { freq: 880, slideTo: 440, type: 'sine', dur: 0.14, gain: 0.09 },
		xp: { freq: 900, slideTo: 1200, type: 'sine', dur: 0.1, gain: 0.08 },
		structureDown: { freq: 100, slideTo: 30, type: 'sawtooth', dur: 0.4, gain: 0.3 },
		blocked: { freq: 135, slideTo: 55, type: 'square', dur: 0.09, gain: 0.16 },
		attack: { freq: 620, slideTo: 280, type: 'triangle', dur: 0.08, gain: 0.12 },
		attackHit: { freq: 310, slideTo: 120, type: 'triangle', dur: 0.09, gain: 0.18 },
		loose: { freq: 760, slideTo: 190, type: 'sawtooth', dur: 0.14, gain: 0.14 },
		looseHit: { freq: 240, slideTo: 45, type: 'square', dur: 0.18, gain: 0.24 },
		rain: { freq: 90, slideTo: 480, type: 'sine', dur: 0.3, gain: 0.23 },
		vault: { freq: 180, slideTo: 720, type: 'triangle', dur: 0.12, gain: 0.12 },
		// The ref's pea whistle: tweets warble between freq and slideTo; dur is the long final blast.
		whistle: { freq: 2250, slideTo: 2400, type: 'sine', dur: 0.34, gain: 0.07 },
		cardSlap: { freq: 150, slideTo: 55, type: 'square', dur: 0.07, gain: 0.13 },
		squeak: { freq: 1250, slideTo: 2150, type: 'triangle', dur: 0.07, gain: 0.05 },
		shove: { freq: 260, slideTo: 140, type: 'triangle', dur: 0.14, gain: 0.12 },
		plunk: { freq: 140, slideTo: 48, type: 'sine', dur: 0.32, gain: 0.3 },
	},
	// Hero takedowns leave a small crossed-disc print under the victim, with the ref's whistle.
	out: {
		stampY: 0.045, // its own print height, above juice marks (0.03) and below tells
		width: 1.35, // m; square symbol footprint
		slam: 0.12, // s from slamScale down to 1
		slamScale: 1.15,
		squish: 0.03, // slight give as the symbol settles
		tilt: 7, // degrees either way
		opacity: 0.72,
		life: 2, // s until the print has faded away
		hold: 0.2, // fraction of life printed at full strength
		max: 8, // prints kept; the oldest is reused
		streak: 6, // s between takedowns by one team that still count as a streak
		tweet: 0.09, // s per short tweet; one per streak step, up to 3, before the long blast
		warble: 0.03, // s per warble half
		kick: 1.5, // camera kick when your own stamp lands
		splat: { count: 12, speed: 2.4, life: 0.35, size: 0.09 },
	},
	// Every unit death tips over like a cardboard standee (s, except flat, rebound and tint).
	card: {
		fall: 0.24,
		bounce: 0.14,
		press: 0.1,
		hold: 0.7,
		fade: 0.4,
		flat: 0.2,
		rebound: 0.08,
		tint: 0.45,
	},
	// Your sneakers squeak when you reverse at a run; capped so dodging back and forth stays quiet.
	squeak: {
		turn: 125, // degrees of direction change between ticks
		speed: 0.75, // fraction of top speed you must be running at
		window: 0.25, // s a run is remembered through the near stop of a reversal
		cooldown: 0.7, // s between squeaks
		fatigue: 3, // s window; each squeak inside it makes the next one quieter
		quieter: 0.5, // gain multiplier per recent squeak
	},
	juice: {
		slap: { count: 5, speed: 1.2, life: 0.2, size: 0.13 },
		toss: { count: 6, speed: 2.4, life: 0.18, size: 0.1 },
		tossHit: { count: 12, speed: 3.2, life: 0.22, size: 0.13 },
		returnShot: { count: 8, speed: 2.8, life: 0.2, size: 0.11 },
		returnHit: { count: 16, speed: 3.6, life: 0.25, size: 0.14 },
		catch: { count: 6, speed: 0.7, life: 0.35, size: 0.08 },
		dive: { count: 10, speed: 2.4, life: 0.35, size: 0.07, streak: true },
		boardExpired: { count: 6, speed: 0.9, life: 0.5, size: 0.08 },
		caught: { count: 10, speed: 1.8, life: 0.4, size: 0.1 },
		catchExpired: { count: 3, speed: 0.6, life: 0.3, size: 0.06 },
		channelCancelled: { count: 5, speed: 1.1, life: 0.25, size: 0.09 },
		channelEnd: { count: 8, speed: 2, life: 0.35, size: 0.08 },
		recallEnd: { count: 14, speed: 2.4, life: 0.45, size: 0.08 },
		ballGoal: {
			shake: 0.7,
			kick: 1.5,
			rumbleLow: 0.4,
			rumbleHigh: 0.6,
			rumbleMs: 100,
		},
		ballBurst: { count: 16, speed: 2.5, life: 0.45, size: 0.12 },
		ballDrop: { count: 4, speed: 0.8, life: 0.25, size: 0.08 },
		levelUp: { count: 14, speed: 2, life: 0.5, size: 0.1 },
		globe: { count: 8, speed: 1, life: 0.4, size: 0.08 },
		matchOver: { count: 40, speed: 5, life: 1, size: 0.25 },
		structureShake: 0.6,
		structureKick: 3,
		winKick: 5,
		structureDown: { count: 25, speed: 4, life: 0.8, size: 0.2 },
		blocked: { count: 7, speed: 0.9, life: 0.22, size: 0.08 },
		attackSquash: 0.1,
		castSquash: -0.08,
		vaultSquash: 0.16,
		rainSquash: -0.16,
		flash: 0.07,
		shakeTaken: 0.15,
		shakeRain: 0.12, // your rain landing on someone
		rain: { count: 36, speed: 4.5, life: 0.45, size: 0.12 }, // the landing, not the cast
		shakeTakedown: 0.3,
		// The hit kit (effects.js createImpacts), all presentation. `impact` scales its light, weight and camera
		// parts (0 is off); `strike` is what every hero's blow gets, and an ability's `impact` recipe overrides it.
		impact: 1,
		takedownFrame: 3, // frames of two-tone impact frame on your own takedowns; 0 is off
		strike: {
			flare: { size: 1.9, streak: 3.6, life: 0.24, color: '#fff1c9' },
			ripples: { count: 2, from: 0.5, to: 1.4, life: 0.32, gap: 0.07, width: 0.08 },
			skid: 0.3,
			hold: 0.045,
			nudge: { amount: 0.25, range: 10 },
		},
		// A heal landing: a soft pale-green bloom and one ring, never a skid or a pause.
		heal: {
			flare: { size: 1.6, streak: 0, life: 0.34, color: '#d8ffe4', y: 1.1 },
			ripples: { count: 1, from: 0.4, to: 1.2, life: 0.4, width: 0.06, color: '#e6ffe9' },
		},
	},
}
