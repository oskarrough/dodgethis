import * as audio from '../../core/audio.js'
import { windup } from '../../core/creatures/measures.js'

// The files the built-in sounds below are made from.
const kept = (name) => `/sfx/kept/${name}.ogg`
const WOOD = kept('loose.hit--impact-wood-medium-001')
const POP = kept('warden.espejo.arrival--glass-light-003')
const WOOD_LIGHT = kept('loose.hit--impact-wood-light-002')
const THROW = kept('loose.shot--game-player-hit-throw-002')
const GLASS_LIGHT = kept('warden.espejo.arrival--glass-light-003')
const ARRIVE = kept('warden.tinaja-botijo.arrival--glass-heavy-002')
const BREAK = kept('warden.tinaja-botijo.fall--glass-heavy-004')
const SHARDS = [kept('ball-hit--impact-glass-heavy-003'), kept('ball-hit--impact-glass-heavy-004')]
const TICK = kept('tap--tick-004')
const TICK_HIGH = kept('tap--tick-005')
const POPUP = kept('camp--popup-popup-002')
const STRAIN = kept('rosca.strain--clay-003')
const CREAK = kept('rosca.creak--clay-003')
const BEAD = kept('graffiti.clink--bead-001')
const SLIDE = kept('warden.gnomon.fall--slide-rock')
const OWL = kept('rosca.offended--owl-004')
const DROP = kept('tinaja.windup--drop-002')
const JUG = kept('tinaja.shot--mouth-of-a-big-empty-jug-popped-004')
const CORK = kept('creature.shot--punchy-hollow-bottle-cork-pop-with-a-sho-001')
const WOOL = kept('gaban.shot--soft-heavy-001')
const PLANK = kept('heron.strike--plank-medium-005')
const WOOD_TAP = kept('loose.hit--impact-wood-light-001')
const SCUFF = kept('warden.gnomon.arrival--slide-rock')
let shards = 0

/**
 * A sound Oskar can swap in Studio → Sound: what makes it, when you hear it, and the built-in sound that plays when
 * no file is picked for it (src/core/sfx/kept.json) or the picked one won't load. It gets the gain with the distance
 * in it, and `how` with the rest: `spatial` for the pan, `rate`, `delay`.
 * @typedef {{ source: string, about: string, play: (a: typeof audio, point: any, gain: number, how?: any) => void, bus: string, was?: any }} Sound
 * @returns {Sound}
 */
export const sound = (source, about, play, bus = 'world') => ({
	source,
	about,
	play,
	bus,
})

/**
 * A new sound Oskar hasn't judged yet. `was` is what it replaces: the old `play`, or the id of a sound it borrowed.
 * The board plays Old and New next to each other until he has chosen; then take the wrapper off.
 */
export const trial = (now, was) => ({ ...now, was })

// One line per sound. Its id is `<what makes it>.<what happens>`, never a mode's name:
// 'heron.hit': sound('Heron', 'A ball thumps into a Heron', (a, point, gain) => a.sfx.thud(point, 9, 3 * gain)),
function pufferSkin(a, gain, { spatial, rate = 1 }) {
	a.blip({ spatial, freq: 570 * rate, slideTo: 105 * rate, dur: 0.105, gain: 0.22 * gain })
	a.blip({
		spatial,
		delay: 0.022,
		freq: 245 * rate,
		slideTo: 510 * rate,
		dur: 0.16,
		gain: 0.16 * gain,
	})
}

// A row of the Snapper's teeth meeting the other: hard enamel over a wooden jaw.
function teethMeet(a, gain, { spatial, rate = 1, delay = 0 }) {
	a.playSample(WOOD, { spatial, delay, gain: 0.95 * gain, rate: 1.5 * rate })
	a.playSample(BEAD, { spatial, delay, gain: 1.1 * gain, rate: 0.8 * rate })
}

function recording(source, about, url) {
	return sound(source, about, (a, point, gain, how) => a.playSample(url, { ...how, gain }))
}
function laugh(a, gain, { spatial, rate = 1 }, notes) {
	const base = 196 * rate
	for (let i = 0; i < notes; i++)
		a.blip({
			freq: base * (1 + 0.09 * i),
			slideTo: base * 0.8,
			dur: 0.13,
			delay: 0.12 * i,
			type: 'triangle',
			gain: 0.2 * gain,
			spatial,
		})
}

// Keep distance in spatial.gain so a Puffer across the water barely ducks the music.
function restingPuffer(about, play) {
	return sound('Resting Puffer', about, (a, point, gain, { spatial, rate = 1, force = 0.5 }) =>
		play(a, { spatial: { ...spatial, gain } }, rate, force),
	)
}

/** @type {Record<string, Sound>} */
export const sounds = {
	// `force` is how hard the blow was, 0 to 1; `small` marks the little bounces after the first landing.
	'ball.bounce': sound(
		'Thrown ball',
		'A ball lands on the paving: loud the first time, then thinner as it rolls out',
		(a, point, gain, { spatial, force = 0.6, small, rate = 1 }) => {
			a.playSample(WOOD_LIGHT, {
				spatial,
				gain: 0.75 * gain,
				rate: (small ? 2.7 : 2.3) * rate,
				rateJitter: small ? 0.05 : 0.04,
			})
			if (small) return
			// The low blip sfx.thud makes, placed in the world.
			const speed = 4 + 3 * force
			a.blip({
				spatial,
				freq: Math.max(70, Math.min(140, 140 - speed * 4)) * rate,
				type: 'triangle',
				dur: 0.07,
				gain:
					((0.05 + 0.07 * Math.min(1, speed / 12)) * (0.5 + 0.7 * force) * 0.75 * gain) /
					(0.35 + 0.4 * force),
			})
		},
	),
	'ball.wall': sound(
		'Thrown ball',
		'A ball strikes a wall',
		(a, point, gain, { spatial, force = 0.6 }) => {
			const level = (0.8 * gain) / (0.3 + 0.5 * force)
			a.playSample(WOOD, {
				spatial,
				gain: 0.8 * gain,
				rate: 0.7 + 0.25 * force,
				rateJitter: 0.05,
			})
			a.noise({
				spatial,
				from: 900,
				to: 380,
				dur: 0.05,
				gain: (0.05 + 0.09 * force) * level,
				q: 0.7,
			})
		},
	),
	'ball.throw': sound('Thrown ball', 'You throw, or gently toss, a ball', (a, point, gain) =>
		a.playSample(THROW, { gain: 0.8 * gain, rateJitter: 0.06 }),
	),
	'glove.return': sound('Glove', 'You fire a hard catch straight back', (a, point, gain) =>
		a.playSample(kept('glove.catch--loud-baseball-caught-hard-in-a-leather-c-002'), {
			gain: 0.48 * gain,
			rate: 1.65,
		}),
	),
	'glove.catch': sound(
		'Glove',
		'You catch a ball: soft when you scoop it, a full smack when it was coming at you',
		(a, point, gain, { force = 1 }) => {
			const level = (0.9 * gain) / (0.35 + 0.55 * force)
			a.sfx.thud(null, 3 + 4 * force, (0.5 + 0.9 * force) * level)
			a.playSample(WOOD, {
				gain: 0.9 * gain,
				rate: 0.85 + 0.15 * force,
				rateJitter: 0.05,
			})
		},
	),
	'glove.call': sound('Glove', 'A ball you called back pats into the glove', (a, point, gain) => {
		a.playSample(WOOD, { gain: 0.17 * gain, rate: 0.62, rateJitter: 0.03 })
		a.noise({ from: 520, to: 210, dur: 0.06, gain: 0.05 * gain, q: 0.6 })
	}),
	'glove.scorch': sound(
		'Glove',
		'A step with a ball from the kiln: your glove hisses, higher each time',
		(a, point, gain, { burn = 0.67 }) =>
			a.noise({
				from: 1500 + 2600 * burn,
				to: 700 + 1600 * burn,
				dur: 0.16 + 0.14 * burn,
				gain: (0.05 + 0.1 * burn) * gain,
				q: 1.1,
			}),
	),
	'glove.drop': sound('Glove', 'The ball is too hot to hold, and you drop it', (a, point, gain) => {
		a.noise({ from: 5200, to: 500, dur: 0.38, gain: 0.16 * gain, q: 0.8 })
		a.playSample(POP, { gain: 0.3 * gain, rate: 0.62 })
	}),
	'glove.cheer': sound(
		'Glove',
		'You won: your glove gives a thumb up, pumps a fist or catches the ball it tossed',
		(a, point, gain) => {
			a.playSample(WOOD, { gain: 0.3 * gain, rate: 0.75, rateJitter: 0.03 })
			for (const [i, freq] of [1047, 1568].entries())
				a.blip({ freq, type: 'triangle', dur: 0.16, gain: 0.13 * gain, delay: 0.09 * i })
		},
	),
	'you.land': sound('Movement', 'You land from a jump, softly', () => {}),
	'creature.windup': sound(
		'Creatures',
		'The breath that creatures without a warning of their own draw before they attack',
		(a, point, gain, { spatial, rate = 1 }) =>
			a.noise({
				spatial,
				from: 720 * rate,
				to: 1650 * rate,
				attack: 0.025,
				dur: 0.16,
				gain: 0.18 * gain,
				q: 0.45,
			}),
	),
	'creature.shot': sound(
		'Creatures',
		'The shot of every creature without one of its own: the moment to dodge',
		(a, point, gain, { spatial, rate = 1 }) =>
			a.playSample(WOOD_LIGHT, {
				spatial,
				gain: 0.68 * gain,
				rate,
				rateJitter: 0.025,
			}),
	),
	'jar.arrive': sound(
		'Jars',
		'A jar sets its foot on the paving',
		(a, point, gain, { spatial, rate = 1 }) => {
			// The rim ticks first, then the hollow belly rings as the foot meets the floor.
			const belly = { spatial, delay: 0.075 }
			a.playSample(ARRIVE, { spatial, gain: 0.52 * gain, rate: 1.86 * rate })
			a.blip({
				...belly,
				freq: 350 * rate,
				slideTo: 265 * rate,
				dur: 0.29,
				gain: 0.22 * gain,
			})
			a.blip({
				...belly,
				freq: 835 * rate,
				slideTo: 810 * rate,
				dur: 0.17,
				gain: 0.1 * gain,
			})
		},
	),
	'jar.crack': sound(
		'Jars',
		'A ball cracks a jar without breaking it',
		(a, point, gain, { square = 1 }) => {
			// A graze ticks off the glaze; a square blow gets the hollow belly behind it.
			const level = (0.6 * gain) / (0.35 + 0.25 * square)
			a.playSample(GLASS_LIGHT, {
				gain: 0.6 * gain,
				rate: 1.15 - 0.5 * square,
			})
			a.sfx.thud(null, 2 + 4 * square, 1.15 * level)
			a.blip({
				freq: 262 - 70 * square,
				slideTo: 176 - 42 * square,
				type: 'triangle',
				dur: 0.12 + 0.12 * square,
				gain: (0.06 + 0.16 * square) * level,
			})
		},
	),
	'jar.shatter': sound('Jars', 'A jar bursts', (a, point, gain) => {
		a.playSample(BREAK, { gain: 1.1 * gain, rateJitter: 0.08 })
		a.playSample(SHARDS[shards++ % 2], {
			gain: 0.8 * gain,
			rate: 0.8,
			rateJitter: 0.1,
		})
	}),
	'tinaja.windup': sound(
		'Tinaja',
		'Water gulps up her belly, higher each time, about to spit a ball at you',
		(a, point, gain, { spatial, rate = 1 }) => {
			for (const [i, delay] of [0, 0.13, 0.24, 0.33].entries()) {
				const freq = 125 * 1.28 ** i * rate
				const level = (0.55 + 0.15 * i) * gain
				a.blip({ spatial, delay, freq, slideTo: 2.1 * freq, dur: 0.11, gain: 0.34 * level })
				a.playSample(DROP, {
					spatial,
					delay: delay + 0.03,
					gain: 0.22 * level,
					rate: 0.5 * 1.2 ** i * rate,
				})
			}
		},
	),
	'tinaja.shot': sound(
		'Tinaja',
		'She spits it with a deep, round pop: the moment to dodge',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.playSample(JUG, { spatial, gain: 0.9 * gain, rate: 0.55 * rate })
			a.blip({ spatial, freq: 210 * rate, slideTo: 80 * rate, dur: 0.2, gain: 0.5 * gain })
			// The water she has left closes behind the ball.
			a.blip({
				spatial,
				delay: 0.09,
				freq: 110 * rate,
				slideTo: 260 * rate,
				dur: 0.18,
				gain: 0.4 * gain,
			})
		},
	),
	'botijo.windup': sound(
		'Botijo',
		'Air whistles over his thin spout, two notes going up, about to spit a ball at you',
		(a, point, gain, { spatial, rate = 1 }) => {
			for (const [delay, dur, freq, level] of [
				[0, 0.17, 880, 0.7],
				[0.17, 0.27, 1175, 1],
			]) {
				const note = { spatial, delay, dur, attack: 0.45 * dur }
				a.blip({
					...note,
					freq: 0.96 * freq * rate,
					slideTo: freq * rate,
					gain: 0.13 * level * gain,
				})
				a.noise({
					...note,
					from: 0.96 * freq * rate,
					to: freq * rate,
					gain: 0.5 * level * gain,
					q: 7,
				})
			}
		},
	),
	'botijo.shot': sound(
		'Botijo',
		'He spits it with a dry cork pop: the moment to dodge',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.playSample(CORK, { spatial, gain: 0.9 * gain, rate: 1.9 * rate })
			a.playSample(TICK, { spatial, gain: 0.8 * gain, rate: rate })
		},
	),
	'puffer.arrive': sound(
		'Puffer',
		'He swells up and settles in his place',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.blip({ spatial, freq: 330 * rate, slideTo: 890 * rate, dur: 0.13, gain: 0.15 * gain })
			a.blip({
				spatial,
				delay: 0.075,
				freq: 535 * rate,
				slideTo: 1210 * rate,
				dur: 0.14,
				gain: 0.11 * gain,
			})
		},
	),
	'puffer.windup': sound(
		'Puffer',
		'He sucks in air through his small mouth, about to spit',
		(a, point, gain, { spatial, rate = 1 }) =>
			a.noise({
				spatial,
				from: 1450 * rate,
				to: 2850 * rate,
				attack: 0.018,
				dur: 0.115,
				gain: 0.51 * gain,
				q: 0.5,
			}),
	),
	'puffer.shot': sound(
		'Puffer',
		'He spits the ball, a wet burst: the moment to dodge',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.noise({ spatial, from: 3100 * rate, to: 460 * rate, dur: 0.14, gain: 0.24 * gain, q: 0.5 })
			a.blip({ spatial, freq: 1140 * rate, slideTo: 205 * rate, dur: 0.095, gain: 0.17 * gain })
			a.blip({
				spatial,
				delay: 0.032,
				freq: 550 * rate,
				slideTo: 1190 * rate,
				dur: 0.09,
				gain: 0.11 * gain,
			})
		},
	),
	'puffer.hit': sound('Puffer', 'A ball smacks his tight skin', (a, point, gain, how) =>
		pufferSkin(a, gain, how),
	),
	'puffer.beaten': sound(
		'Puffer',
		'A ball lets the air out of him',
		(a, point, gain, { spatial, rate = 1, precise }) => {
			pufferSkin(a, gain, { spatial, rate })
			if (precise) {
				// Caught full in the lips: a tight rubber squeal over a deeper pop.
				a.blip({ spatial, freq: 165 * rate, slideTo: 52 * rate, dur: 0.2, gain: 0.3 * gain })
				a.blip({
					spatial,
					type: 'triangle',
					delay: 0.03,
					freq: 610 * rate,
					slideTo: 1720 * rate,
					dur: 0.13,
					gain: 0.17 * gain,
				})
			}
			// The lip flaps more slowly as the last of the air escapes.
			for (let i = 0; i < 6; i++) {
				const freq = (460 - 59 * i) * rate
				a.blip({
					spatial,
					type: 'sawtooth',
					delay: 0.065 + i * (0.025 + i * 0.003),
					freq,
					slideTo: freq * 0.57,
					dur: 0.095,
					gain: (0.081 - i * 0.008) * gain,
				})
			}
		},
	),
	'gaban.windup': sound(
		'Gabán',
		'He hums with his mouth shut, higher and higher, about to throw at you',
		// It takes over from `gaban.heave`, which is still climbing when this starts.
		(a, point, gain, { spatial, rate = 1 }) => {
			const hum = { spatial, attack: 0.3, dur: 0.45 }
			for (const [part, type, level] of [
				[1, 'triangle', 0.3],
				[1.012, 'sawtooth', 0.06],
				[2, 'triangle', 0.1],
			])
				a.blip({
					...hum,
					type,
					freq: 130 * part * rate,
					slideTo: 275 * part * rate,
					gain: level * gain,
				})
			a.noise({ ...hum, from: 300 * rate, to: 620 * rate, gain: 0.2 * gain, q: 2 })
		},
	),
	'gaban.shot': sound(
		'Gabán',
		'He throws with a grunt and a heavy flap of wool: the moment to dodge',
		(a, point, gain, { spatial, rate = 1 }) => {
			for (const [part, type, level] of [
				[1, 'triangle', 0.5],
				[1.02, 'sawtooth', 0.12],
			])
				a.blip({
					spatial,
					type,
					attack: 0.015,
					freq: 260 * part * rate,
					slideTo: 105 * part * rate,
					dur: 0.2,
					gain: level * gain,
				})
			a.playSample(WOOL, { spatial, gain: 0.95 * gain, rate: 1.3 * rate })
			for (const [delay, level] of [
				[0.02, 0.8],
				[0.11, 0.45],
			])
				a.noise({
					spatial,
					delay,
					attack: 0.02,
					from: 1300 * rate,
					to: 320 * rate,
					dur: 0.1,
					gain: level * gain,
					q: 0.6,
				})
		},
	),
	'gaban.hit': sound('Gabán', 'A ball thumps into his bare belly', (a, point, gain) => {
		a.sfx.thud(null, 5, 0.9 * gain)
		a.blip({
			freq: 210,
			slideTo: 120,
			type: 'triangle',
			dur: 0.16,
			gain: 0.2 * gain,
		})
	}),
	'gaban.beaten': sound('Gabán', 'He sits down with a thump', (a, point, gain) => {
		a.sfx.thud(null, 6, gain)
		a.blip({
			freq: 250,
			slideTo: 95,
			type: 'triangle',
			dur: 0.4,
			gain: 0.24 * gain,
		})
		a.noise({
			from: 420,
			to: 90,
			dur: 0.24,
			gain: 0.5 * gain,
			q: 0.5,
			delay: 0.3,
		})
		a.blip({
			freq: 92,
			slideTo: 44,
			dur: 0.24,
			gain: 0.5 * gain,
			delay: 0.3,
		})
	}),
	'gaban.heave': sound(
		'Gabán',
		'He heaves a ball up with every arm he has',
		(a, point, gain, how) =>
			a.blip({
				...how,
				type: 'triangle',
				freq: 95,
				slideTo: 230,
				dur: 0.6,
				gain: 0.34 * gain,
			}),
	),
	'gaban.guard': sound('Gabán', 'He folds his arms again', (a, point, gain, how) =>
		a.noise({ ...how, from: 500, to: 200, dur: 0.14, gain: 0.35 * gain }),
	),
	'gaban.inspect': sound(
		'Gabán',
		'He catches your ball and looks it over',
		(a, point, gain, how) => {
			a.noise({ ...how, from: 600, to: 220, dur: 0.1, gain: 0.7 * gain })
			a.blip({
				...how,
				type: 'triangle',
				freq: 165,
				slideTo: 205,
				dur: 0.3,
				gain: 0.26 * gain,
				delay: 0.3,
			})
		},
	),
	'gaban.lob': sound('Gabán', 'He hands your ball back', (a, point, gain, how) =>
		a.blip({
			...how,
			type: 'triangle',
			freq: 180,
			slideTo: 270,
			dur: 0.24,
			gain: 0.26 * gain,
		}),
	),
	'gaban.no': sound(
		'Gabán',
		'Not here: he wags a hand and slaps his folded arms',
		(a, point, gain, how) => {
			a.blip({ ...how, type: 'triangle', freq: 190, slideTo: 160, dur: 0.16, gain: 0.28 * gain })
			a.blip({
				...how,
				type: 'triangle',
				freq: 165,
				slideTo: 130,
				dur: 0.2,
				gain: 0.28 * gain,
				delay: 0.24,
			})
			for (const delay of [0.55, 0.97])
				a.noise({ ...how, from: 420, to: 180, dur: 0.08, gain: 0.5 * gain, delay })
		},
	),
	'gaban.taunt': sound('Gabán', 'He calls and waves your ball at you', (a, point, gain, how) =>
		[0, 0.17, 0.34].forEach((delay, i) =>
			a.blip({
				...how,
				type: 'triangle',
				freq: [250, 310, 250][i],
				slideTo: [330, 400, 190][i],
				dur: i === 2 ? 0.3 : 0.14,
				gain: 0.42 * gain,
				delay,
			}),
		),
	),
	'gaban.startle': sound('Gabán', 'You have caught his ball', (a, point, gain, how) =>
		a.blip({
			...how,
			type: 'triangle',
			freq: 230,
			slideTo: 410,
			dur: 0.12,
			gain: 0.3 * gain,
		}),
	),
	'gaban.beg': sound('Gabán', 'He asks for it with all six hands', (a, point, gain, how) =>
		[0, 0.2, 0.4].forEach((delay, i) =>
			a.blip({
				...how,
				type: 'triangle',
				freq: 290 + 45 * i,
				slideTo: 400 + 45 * i,
				dur: 0.16,
				gain: 0.3 * gain,
				delay,
			}),
		),
	),
	'level.won': sound('Levels', 'You clear a level', (a) => a.sfx.win()),
	'level.lost': sound('Levels', 'You are knocked out', (a) => a.sfx.fall()),
	'heron.windup': sound(
		'Heron',
		'His bill clacks twice and he draws a breath through reed, about to strike',
		(a, point, gain, { spatial, rate = 1 }) => {
			for (const [i, delay] of [0, 0.11].entries()) {
				a.playSample(WOOD_LIGHT, {
					spatial,
					delay,
					gain: 0.4 * gain,
					rate: (1.7 + 0.25 * i) * rate,
				})
				a.playSample(BEAD, { spatial, delay, gain: 0.2 * gain, rate: (0.6 + 0.1 * i) * rate })
			}
			const breath = { spatial, delay: 0.2, attack: 0.25, dur: 0.38 }
			a.noise({ ...breath, from: 700 * rate, to: 1500 * rate, gain: 0.8 * gain, q: 2.5 })
			a.blip({
				...breath,
				type: 'sawtooth',
				freq: 175 * rate,
				slideTo: 300 * rate,
				gain: 0.07 * gain,
			})
		},
	),
	'heron.strike': sound(
		'Heron',
		'He misses, and his bill knocks into the paving and quivers there: your turn',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.playSample(PLANK, { spatial, gain: 0.9 * gain, rate: 1.25 * rate })
			a.playSample(BEAD, { spatial, gain: 0.7 * gain, rate: 0.5 * rate })
			for (let i = 0; i < 7; i++)
				a.blip({
					spatial,
					delay: 0.05 + 0.045 * i,
					type: 'triangle',
					freq: (i % 2 ? 350 : 310) * rate,
					dur: 0.05,
					gain: 0.24 * 0.72 ** i * gain,
				})
		},
	),
	'heron.slap': sound(
		'Heron',
		'The vain Heron stabs at his reflection and his bill slaps the water',
		(a, point, gain, how) =>
			a.noise({ ...how, from: 2100, to: 480, dur: 0.13, gain: 0.24 * gain, q: 1.4, attack: 0.003 }),
	),
	'heron.hit': sound('Heron', 'A ball thumps into a Heron', (a, point, gain, how) => {
		a.blip({ ...how, freq: 150, slideTo: 52, dur: 0.13, gain: 0.5 * gain })
		a.noise({
			...how,
			from: 620,
			to: 180,
			dur: 0.1,
			gain: 0.25 * gain,
			q: 0.5,
		})
	}),
	'heron.feathers': sound(
		'Heron',
		'The feathers it knocks out of him: faint on a body blow, full on a precise one',
		(a, point, gain, how) =>
			a.noise({
				...how,
				from: 950,
				to: 260,
				dur: 0.12,
				gain: 0.3 * gain,
				q: 0.5,
			}),
	),
	'heron.squawk': sound(
		'Heron',
		'What the Heron has to say about it, a moment after the blow',
		(a, point, gain, how) =>
			a.blip({
				...how,
				type: 'sawtooth',
				freq: 345,
				slideTo: 190,
				dur: 0.16,
				gain: 0.2 * gain,
			}),
	),
	'ball.near-miss': sound('Thrown ball', 'A shot just misses you', (a, point, gain, { spatial }) =>
		a.noise({
			spatial,
			from: 1900,
			to: 420,
			dur: 0.24,
			gain: 0.45 * gain,
			q: 0.9,
		}),
	),
	'floor.glaze': sound('Floors', 'You step onto slippery glaze', (a, point, gain, how) => {
		a.noise({
			...how,
			from: 2400,
			to: 900,
			attack: 0.03,
			dur: 0.38,
			gain: 0.16 * gain,
			q: 1.2,
		})
		a.blip({
			...how,
			freq: 1180,
			slideTo: 1560,
			dur: 0.14,
			gain: 0.05 * gain,
		})
	}),
	'floor.sand': sound('Floors', 'You step into slow sand', (a, point, gain, how) =>
		a.noise({
			...how,
			from: 900,
			to: 260,
			attack: 0.02,
			dur: 0.3,
			gain: 0.3 * gain,
			q: 0.5,
		}),
	),
	'you.fall': sound('You', 'You go over the edge of a court', (a, point, gain, how) =>
		a.blip({ ...how, freq: 180, slideTo: 35, dur: 0.5, gain: 0.3 * gain }),
	),
	'you.caught': sound('You', 'The wind under the World catches you', (a, point, gain, how) =>
		a.noise({
			...how,
			from: 300,
			to: 900,
			attack: 0.05,
			dur: 0.5,
			gain: 0.4 * gain,
			q: 0.6,
		}),
	),
	'you.gust': sound('You', 'A gust carries you back up to the edge', (a, point, gain, how) =>
		a.noise({
			...how,
			from: 400,
			to: 1600,
			attack: 0.2,
			dur: 1.1,
			gain: 0.35 * gain,
			q: 0.6,
		}),
	),
	'snapper.step': sound('Snapper', 'His feet as he comes for you', (a, point, gain, how) =>
		a.playSample(WOOD_LIGHT, { ...how, gain: 0.19 * gain, rate: 1.9 * (how.rate ?? 1) }),
	),
	'snapper.windup': sound(
		'Snapper',
		'His stalk creaks like wet rope as he leans back, about to bite',
		// As long as he draws back (0.43 s): the creak climbs, and the fibres slip faster and higher under it.
		(a, point, gain, { spatial, rate = 1 }) => {
			a.playSample(STRAIN, { spatial, gain: 0.3 * gain, rate: 1.75 * rate })
			let delay = 0
			for (let i = 0; i < 10; i++) {
				const freq = 210 * 1.1 ** i * rate
				a.blip({
					spatial,
					delay,
					type: 'triangle',
					freq: 1.5 * freq,
					slideTo: freq,
					dur: 0.05,
					gain: (0.07 + 0.012 * i) * gain,
				})
				delay += 0.062 * 0.92 ** i
			}
		},
	),
	'snapper.bite': sound(
		'Snapper',
		'His two rows of teeth clap shut, on air or on stone, and he has missed you',
		(a, point, gain, { spatial, rate = 1 }) => {
			teethMeet(a, gain, { spatial, rate })
			teethMeet(a, 0.7 * gain, { spatial, rate: 1.3 * rate, delay: 0.045 })
		},
	),
	'snapper.stone': sound(
		'Snapper',
		'He has bitten a wall, a pot or a friend: a knock in his jaw, a tooth rattles loose and his stalk settles',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.playSample(WOOD, { spatial, gain: 0.85 * gain, rate: 0.75 * rate })
			for (const [i, delay] of [0.08, 0.15, 0.2, 0.235].entries())
				a.playSample(BEAD, {
					spatial,
					delay,
					gain: (0.5 - 0.09 * i) * gain,
					rate: [1.1, 0.95, 1.2, 1.05][i] * rate,
				})
			a.playSample(CREAK, { spatial, delay: 0.1, gain: 0.06 * gain, rate: 0.85 * rate })
		},
	),
	'snapper.bump': sound(
		'Snapper',
		'You walk into him: his thick stalk knocks you back and creaks',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.playSample(WOOD, { spatial, gain: 0.8 * gain, rate: 0.8 * rate })
			a.playSample(CREAK, { spatial, delay: 0.03, gain: 0.09 * gain, rate: 0.9 * rate })
		},
	),
	'snapper.bricks': sound(
		'Snapper',
		'He bites through the bricks in the kiln door',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.playSample(SLIDE, { spatial, gain: 0.9 * gain, rate: 1.25 * rate })
			a.playSample(SHARDS[1], { spatial, gain: 0.5 * gain, rate: 0.6 * rate })
		},
	),
	'snapper.hit': sound('Snapper', 'A ball smacks a Snapper', (a, point, gain, how) => {
		a.blip({ ...how, freq: 190, slideTo: 60, dur: 0.09, gain: 0.45 * gain })
		a.noise({
			...how,
			from: 1700,
			to: 420,
			dur: 0.08,
			gain: 0.2 * gain,
			q: 0.5,
		})
	}),
	'rosca.sigh': sound(
		'Rosca',
		'Rosca sighs as it unwinds',
		(a, point, gain, { spatial, rate = 1 }) =>
			a.noise({
				from: 1500 * rate,
				to: 420 * rate,
				attack: 0.05,
				dur: 0.5,
				gain: 0.3,
				spatial: { ...spatial, gain },
			}),
	),
	'rosca.tick': sound(
		'Rosca',
		'Rosca winds one notch tighter, higher every time',
		(a, point, gain, how) =>
			a.blip({
				...how,
				type: 'square',
				freq: 520 * (how?.rate ?? 1),
				dur: 0.03,
				gain: 0.2 * gain,
			}),
	),
	'rosca.creak': sound('Rosca', 'The clay creaks as it winds', (a, point, gain, how) =>
		a.noise({
			...how,
			from: 900,
			to: 1700,
			dur: 0.16,
			gain: 0.3 * gain,
			q: 6,
		}),
	),
	'rosca.strain': sound('Rosca', 'Wound as far as it goes, about to burst', (a, point, gain, how) =>
		a.noise({
			...how,
			from: 500,
			to: 2200,
			attack: 0.1,
			dur: 0.6,
			gain: 0.4 * gain,
			q: 5,
		}),
	),
	'rosca.pop': sound('Rosca', 'The lid flies off', (a, point, gain, how) =>
		a.blip({ ...how, freq: 300, slideTo: 900, dur: 0.12, gain: 0.4 * gain }),
	),
	'rosca.flutter': sound(
		'Rosca',
		'The little owl flutters up out of the pot',
		(a, point, gain, how) =>
			a.noise({
				...how,
				from: 900,
				to: 500,
				attack: 0.05,
				dur: 0.3,
				gain: 0.3 * gain,
			}),
	),
	'rosca.offended': sound(
		'Rosca',
		'The owl, woken by day, tells you what it thinks',
		(a, point, gain, how) =>
			a.blip({
				...how,
				type: 'triangle',
				freq: 1000,
				slideTo: 640,
				dur: 0.3,
				gain: 0.3 * gain,
			}),
	),
	'rosca.delighted': sound(
		'Rosca',
		'The owl, awake at night, is overjoyed to have company',
		(a, point, gain, how) => {
			a.blip({
				...how,
				type: 'triangle',
				freq: 620,
				slideTo: 900,
				dur: 0.14,
				gain: 0.3 * gain,
			})
			a.blip({
				...how,
				type: 'triangle',
				freq: 800,
				slideTo: 1200,
				dur: 0.2,
				gain: 0.3 * gain,
			})
		},
	),
	'rosca.shut': sound('Rosca', 'The lid lands, and is pulled shut', (a, point, gain, how) =>
		a.noise({ ...how, from: 700, to: 250, dur: 0.09, gain: 0.5 * gain }),
	),
	'rosca.clink': sound('Rosca', 'The glaze rings after the lid shuts', (a, point, gain, how) =>
		a.blip({ ...how, freq: 1700, dur: 0.12, gain: 0.12 * gain }),
	),
	'ippo.bell': sound('Ippo', "The goat's bell on his chimney", (a, point, gain, how) => {
		a.blip({ ...how, freq: 1480, type: 'triangle', dur: 0.5, gain: 0.16 * gain })
		a.blip({ ...how, freq: 2230, dur: 0.3, gain: 0.08 * gain, delay: 0.02 })
		a.blip({ ...how, freq: 1320, type: 'triangle', dur: 0.4, gain: 0.1 * gain, delay: 0.19 })
	}),
	'momo.yawn': sound(
		'Momo',
		'The old dogfish groans at the top of his yawn',
		(a, point, gain, how) => {
			a.blip({ ...how, type: 'triangle', freq: 128, slideTo: 74, dur: 1.25, gain: 0.3 * gain })
			a.blip({ ...how, freq: 193, slideTo: 109, dur: 1.05, gain: 0.14 * gain })
		},
	),
	'momo.smack': sound('Momo', 'His lips meet again after a yawn', (a, point, gain, how) =>
		a.blip({ ...how, type: 'triangle', freq: 210, slideTo: 90, dur: 0.07, gain: 0.25 * gain }),
	),
	'jar.stifle': sound(
		'Jars',
		'A jar holds back a yawn she caught from you',
		(a, point, gain, how) =>
			a.blip({ ...how, freq: 240, slideTo: 420, dur: 1.1, gain: 0.12 * gain }),
	),
	'jar.sigh': sound('Jars', 'The yawn gets out of her after all', (a, point, gain, how) =>
		a.blip({ ...how, freq: 390, slideTo: 170, dur: 0.6, gain: 0.2 * gain }),
	),
	'jar.swallow': sound(
		'Jars',
		'A jar at rest in the World swallows your ball',
		(a, point, gain, how) => a.playSample(WOOD, { ...how, gain }),
	),
	'jar.spit': sound('Jars', 'A jar at rest spits your ball back', (a, point, gain, how) =>
		a.playSample(POPUP, { ...how, gain }),
	),
	'jar.tick': sound(
		'Jars',
		'A small tick of clay: a jar at rest hiccups, or jolts as your ball goes down',
		(a, point, gain, how) => a.playSample(TICK_HIGH, { ...how, gain }),
	),
	'jar.clink': sound(
		'Jars',
		'Her clay clinks: a ball strikes a jar at rest, or she hops for joy',
		(a, point, gain, how) => a.playSample(SHARDS[0], { ...how, gain }),
	),
	'jar.gurgle': sound(
		'Jars',
		'One of five bubbles as your ball travels underground from one jar to the other',
		(a, point, gain, { spatial, delay, rate = 1 }) =>
			a.blip({
				spatial,
				delay,
				freq: 200 * rate,
				slideTo: 380 * rate,
				dur: 0.09,
				gain: 0.2 * gain,
			}),
	),
	'tinaja.gulp': sound(
		'Tinaja',
		'She swallows a ball: it knocks her lip, plunges into the water and two bubbles come up',
		(a, point, gain, { spatial, rate = 1 }) => {
			a.playSample(WOOD, { spatial, gain: 0.9 * gain, rate: 0.65 * rate })
			a.blip({
				spatial,
				delay: 0.04,
				attack: 0.02,
				freq: 260 * rate,
				slideTo: 80 * rate,
				dur: 0.2,
				gain: 0.5 * gain,
			})
			a.playSample(DROP, { spatial, delay: 0.06, gain: 0.35 * gain, rate: 0.45 * rate })
			for (const [delay, freq, level] of [
				[0.21, 130, 0.36],
				[0.29, 175, 0.22],
			]) {
				a.blip({
					spatial,
					delay,
					freq: freq * rate,
					slideTo: 2.1 * freq * rate,
					dur: 0.1,
					gain: level * gain,
				})
				a.playSample(DROP, {
					spatial,
					delay: delay + 0.03,
					gain: 0.4 * level * gain,
					rate: (freq / 260) * rate,
				})
			}
		},
	),
	'king.snatch': sound('The king', 'He snatches your ball for his crown', (a, point, gain, how) =>
		a.playSample(POPUP, { ...how, gain: 0.9 * gain, rate: 0.8 }),
	),
	'king.gloat': sound('The king', 'He gloats over his jewel', (a, point, gain, how) =>
		a.playSample(OWL, { ...how, gain: 0.7 * gain, rate: 1.25 }),
	),
	'king.beckon': sound('The king', 'He beckons for another ball', (a, point, gain, how) =>
		a.playSample(OWL, { ...how, gain: 0.4 * gain, rate: 1.6 }),
	),
	'king.come': sound('The king', 'He sets off to sit on you', (a, point, gain, how) =>
		a.blip({
			...how,
			type: 'triangle',
			freq: 140,
			slideTo: 210,
			dur: 0.5,
			gain: 0.3 * gain,
		}),
	),
	'king.wiggle': sound(
		'The king',
		'He is right above you and wiggles his bottom: walk away, or call the ball',
		(a, point, gain, how) =>
			[0, 0.24, 0.48, 0.72, 0.96].forEach((delay, i) =>
				a.blip({
					...how,
					delay,
					freq: i % 2 ? 420 : 310,
					slideTo: i % 2 ? 310 : 420,
					dur: 0.16,
					gain: 0.35 * gain,
				}),
			),
	),
	'king.drop': sound('The king', 'He drops', (a, point, gain, how) =>
		a.blip({ ...how, freq: 900, slideTo: 180, dur: 0.38, gain: 0.35 * gain }),
	),
	'king.bump': sound('The king', 'He misses you and bumps the floor', (a, point, gain) =>
		a.sfx.thud(point, 11, 1.4 * gain),
	),
	'king.tug': sound('The king', 'Your call jerks his crown', (a, point, gain, how) =>
		a.blip({
			...how,
			type: 'square',
			freq: 240,
			slideTo: 620,
			dur: 0.12,
			gain: 0.2 * gain,
		}),
	),
	'king.yank': sound('The king', 'The crown drags him out of the sky', (a, point, gain, how) =>
		a.blip({
			...how,
			type: 'sawtooth',
			freq: 760,
			slideTo: 150,
			dur: 0.75,
			gain: 0.16 * gain,
		}),
	),
	'king.flop': sound('The king', 'He lands on his back', (a, point, gain) =>
		a.sfx.thud(point, 11, 1.4 * gain),
	),
	'king.snap': sound('The king', 'A point breaks off his crown', (a, point, gain, how) =>
		a.playSample(GLASS_LIGHT, { ...how, gain: 0.9 * gain, rate: 1.2 }),
	),
	'king.bare': sound('The king', 'You have knocked the crown off him', (a, point, gain, how) =>
		a.playSample(OWL, { ...how, gain: 0.8 * gain, rate: 0.6 }),
	),
	'king.sulk': sound(
		'The king',
		'He lies down to sulk, with room on his back',
		(a, point, gain, how) => a.playSample(OWL, { ...how, gain: 0.6 * gain, rate: 0.5 }),
	),
	'king.grumble': sound('The king', 'He grumbles at having to carry you', (a, point, gain, how) =>
		a.playSample(OWL, { ...how, gain: 0.5 * gain, rate: 0.72 }),
	),
	'barquero.hello': sound(
		'The ferryman',
		'He whistles for you to come over',
		(a, point, gain, how) => {
			a.blip({
				...how,
				freq: 1320,
				slideTo: 1760,
				dur: 0.16,
				gain: 0.05 * gain,
			})
			a.blip({
				...how,
				delay: 0.2,
				freq: 1480,
				slideTo: 2093,
				dur: 0.22,
				gain: 0.05 * gain,
			})
		},
	),
	'barquero.no': sound(
		'The ferryman',
		'He shakes his head: she won’t float yet',
		(a, point, gain, how) => {
			for (const [i, freq] of [440, 349, 294].entries())
				a.blip({
					...how,
					type: 'triangle',
					delay: 0.04 + i * 0.4,
					freq,
					slideTo: freq * 0.86,
					dur: 0.24,
					gain: 0.13 * gain,
				})
		},
	),
	'barquero.unlit': sound(
		'The ferryman',
		'He counts a lantern still folded: dry paper and wood',
		(a, point, gain, how) =>
			a.playSample(WOOD_LIGHT, {
				...how,
				gain: 0.5 * gain,
				rate: 1.5 * (how?.rate ?? 1),
			}),
	),
	'barquero.lit': sound('The ferryman', 'He counts a lantern that burns', (a, point, gain, how) =>
		a.playSample(GLASS_LIGHT, {
			...how,
			gain: 0.35 * gain,
			rate: 1.6 * (how?.rate ?? 1),
		}),
	),
	'barquero.throw': sound(
		'The ferryman',
		'He throws a ball that isn’t there, to show you',
		(a, point, gain, how) => a.playSample(THROW, { ...how, gain: 0.4 * gain, rate: 1.25 }),
	),
	'barquero.catch': sound('The ferryman', 'Your ball smacks into his palm', (a, point, gain, how) =>
		a.playSample(WOOD_LIGHT, { ...how, gain: 0.8 * gain, rate: 0.8 }),
	),
	'barquero.toss': sound('The ferryman', 'He lobs your ball back to you', (a, point, gain, how) =>
		a.playSample(THROW, { ...how, gain: 0.45 * gain, rate: 0.85 }),
	),
	'barquero.glad': sound(
		'The ferryman',
		'A lantern opens and he hops for joy',
		(a, point, gain, how) => {
			for (const [i, freq] of [1175, 1480, 1976].entries())
				a.blip({
					...how,
					delay: i * 0.1,
					freq,
					slideTo: freq * 1.15,
					dur: 0.13,
					gain: 0.045 * gain,
				})
		},
	),
	'barquero.leap': sound('The ferryman', 'She floats, and he leaps aboard', (a, point, gain, how) =>
		a.blip({
			...how,
			freq: 988,
			slideTo: 2349,
			dur: 0.5,
			gain: 0.055 * gain,
		}),
	),
	'barquero.land': sound('The ferryman', 'He lands on the planks', (a, point, gain, how) =>
		a.playSample(WOOD, { ...how, gain: 0.7 * gain, rate: 0.9 }),
	),
	'stickOwl.step': sound('Stick owl', 'His feet patter on the paving', (a, point, gain, how) =>
		a.playSample(TICK, { ...how, gain: 0.35 * gain, rate: 1.7 * (how?.rate ?? 1) }),
	),
	'stickOwl.bonk': sound(
		'Stick owl',
		'His stick strikes both doorposts at once',
		(a, point, gain, how) => {
			a.playSample(WOOD, { ...how, gain: 0.9 * gain, rate: 1.35 })
			a.playSample(WOOD_LIGHT, { ...how, delay: 0.05, gain: 0.6 * gain, rate: 0.8 })
		},
	),
	'stickOwl.sit': sound('Stick owl', 'He lands on his bottom', (a, point, gain, how) =>
		a.playSample(WOOD_LIGHT, { ...how, gain: 0.5 * gain, rate: 0.65 }),
	),
	'stickOwl.ask': sound(
		'Stick owl',
		'He shows you the stick, and does not understand it',
		(a, point, gain, how) => a.playSample(OWL, { ...how, gain: 0.4 * gain, rate: 1.15 }),
	),
	'stickOwl.snap': sound('Stick owl', 'Your ball breaks his stick', (a, point, gain, how) => {
		a.playSample(WOOD_LIGHT, { ...how, gain: gain, rate: 1.9 })
		a.noise({ ...how, from: 3200, to: 900, dur: 0.07, gain: 0.4 * gain, q: 0.7 })
	}),
	'stickOwl.root': sound(
		'Stick owl',
		'The other half sticks in the ground',
		(a, point, gain, how) => a.playSample(WOOD, { ...how, gain: 0.7 * gain, rate: 0.75 }),
	),
	'stickOwl.glad': sound(
		'Stick owl',
		'He sees that he can get in, or that you helped him',
		(a, point, gain, how) =>
			a.playSample(OWL, { ...how, gain: 0.6 * gain, rate: 1.7 * (how?.rate ?? 1) }),
	),
	'stickOwl.knock': sound(
		'Stick owl',
		'You knock at his shut door, and it rattles',
		(a, point, gain, how) => {
			a.playSample(WOOD_LIGHT, { ...how, gain: 0.8 * gain, rate: 1.1 * (how?.rate ?? 1) })
			a.playSample(WOOD_LIGHT, {
				...how,
				delay: 0.11,
				gain: 0.4 * gain,
				rate: 1.35 * (how?.rate ?? 1),
			})
		},
	),
	'stickOwl.peep': sound(
		'Stick owl',
		'He looks out of his flap or his chimney, woken',
		(a, point, gain, how) => a.playSample(OWL, { ...how, gain: 0.4 * gain, rate: 0.8 }),
	),
	'stickOwl.shut': sound('Stick owl', 'His door shuts, or the flap in it', (a, point, gain, how) =>
		a.playSample(WOOD_LIGHT, { ...how, gain: 0.6 * gain, rate: 0.8 * (how?.rate ?? 1) }),
	),
	'stickOwl.flower': sound('Stick owl', 'A flower opens on the stick', (a, point, gain, how) =>
		a.blip({
			...how,
			type: 'triangle',
			freq: 660 * (how?.rate ?? 1),
			slideTo: 990 * (how?.rate ?? 1),
			dur: 0.16,
			gain: 0.12 * gain,
		}),
	),
	'guacharo.click': sound(
		'Guácharo',
		'It clicks its way through the dark, in twos and threes',
		(a, point, gain, how) => a.playSample(TICK, { ...how, gain: 0.8 * gain }),
	),
	'guacharo.gulp': sound('Guácharo', 'It snaps up your ball', (a, point, gain, how) =>
		a.playSample(WOOD, { ...how, gain: 0.9 * gain, rate: 0.7 }),
	),
	'guacharo.spit': sound('Guácharo', 'It spits your ball back', (a, point, gain, how) =>
		a.playSample(POPUP, { ...how, gain: 0.9 * gain }),
	),
	'guacharo.glad': sound('Guácharo', 'You caught it, and it is delighted', (a, point, gain, how) =>
		a.playSample(OWL, {
			...how,
			gain: 0.7 * gain,
			rate: 1.5 * (how?.rate ?? 1),
		}),
	),
	'guacharo.shrug': sound('Guácharo', 'You missed, and it does not mind', (a, point, gain, how) =>
		a.playSample(OWL, { ...how, gain: 0.5 * gain, rate: 0.75 }),
	),
	// The ball's own tick on the water, run backwards: it swells and shuts.
	'carp.echo': sound(
		'Carp',
		'A ring on the ferry current closes up again under your ball’s mark',
		(a, point, gain, how) =>
			a.noise({
				...how,
				from: 420,
				to: 1500,
				dur: 0.14,
				gain: 0.13 * gain,
				q: 2.2,
				attack: 0.11,
			}),
	),
	'carp.leap': sound('Carp', 'It leaps out of the current', (a, point, gain, how) =>
		a.noise({ ...how, from: 500, to: 1900, dur: 0.22, gain: 0.14 * gain, q: 1.4, attack: 0.02 }),
	),
	'carp.flop': sound('Carp', 'It lands flat in front of you', (a, point, gain, how) => {
		a.noise({ ...how, from: 1300, to: 260, dur: 0.26, gain: 0.3 * gain, q: 1.1, attack: 0.003 })
		a.blip({ ...how, freq: 150, slideTo: 80, dur: 0.12, gain: 0.12 * gain })
	}),
	'skimmer.rise': sound(
		'Skimmer',
		'It opens its ears and goes up on the end of its tail',
		(a, point, gain, how) =>
			a.noise({
				...how,
				from: 260,
				to: 900,
				dur: 0.7,
				gain: 0.16 * gain,
				attack: 0.25,
			}),
	),
	'skimmer.go': sound('Skimmer', 'It is off behind your ball', (a, point, gain, how) => {
		a.noise({
			...how,
			from: 500,
			to: 2400,
			dur: 0.5,
			gain: 0.22 * gain,
			attack: 0.05,
		})
		a.playSample(TICK, { ...how, gain: 0.4 * gain, rate: 0.7 })
	}),
	'skimmer.tumble': sound(
		'Skimmer',
		'You called the ball home from under it',
		(a, point, gain, how) =>
			a.blip({
				...how,
				type: 'triangle',
				freq: 1250,
				slideTo: 520,
				dur: 0.28,
				gain: 0.2 * gain,
			}),
	),
	'skimmer.drum': sound(
		'Skimmer',
		'It drums a hind foot on the kerb, for another go',
		(a, point, gain, how) =>
			a.playSample(WOOD, {
				...how,
				gain: 0.7 * gain,
				rate: 0.62 * (how?.rate ?? 1),
			}),
	),
	'doorkeeper.hop': recording(
		'Doorkeeper',
		'He lands on the slab',
		kept('jar.arrive--a-big-hollow-clay-jar-hops-down-and-sets-001'),
	),
	'doorkeeper.strain': recording('Doorkeeper', 'He opens wide', STRAIN),
	'doorkeeper.grind': recording('Doorkeeper', 'The door grinds up', SCUFF),
	'doorkeeper.slam': recording('Doorkeeper', 'The door falls shut', WOOD),
	'doorkeeper.sigh': recording(
		'Doorkeeper',
		'He sighs',
		kept('creature.windup--loud-quick-hoarse-breath-sucked-in-throu-002'),
	),
	'doorkeeper.knock': recording(
		'Doorkeeper',
		'The ball knocks against the clay',
		kept('rosca.pop--ceramic-lid-003'),
	),
	'doorkeeper.cork': recording('Doorkeeper', 'The ball pops out', CORK),
	'doorkeeper.cheer': recording(
		'Doorkeeper',
		'The little ones cheer',
		kept('rosca.delighted--owl-001'),
	),
	'chair.scrape': recording('Chair', 'It scrapes back', SCUFF),
	'chair.left': recording('Chair', 'It bolts, one foot down', WOOD_TAP),
	'chair.right': recording('Chair', 'The other foot follows', WOOD_LIGHT),
	'chair.tiptoe': recording('Chair', 'It steals back', TICK),
	'chair.bump': recording('Chair', 'Its back knocks the table', WOOD),
	'chair.trap': recording('Chair', 'It sets a foot on your ball', WOOD_TAP),
	'chair.ponder': recording('Chair', 'It creaks as it looks you over', CREAK),
	'chair.nudge': recording('Chair', 'It knocks the ball back to you', WOOD_LIGHT),
	'mirror-twins.tap': recording('Mirror Twins', 'The far twin lands on the post', WOOD_TAP),
	'mirror-twins.clink': recording(
		'Mirror Twins',
		'The reflection slips back into place',
		SHARDS[0],
	),
	'stone-follower.scuff': recording('Stone Follower', 'The statue scrapes along the paving', SCUFF),
	'little-bell.voice': recording(
		'Little Bell',
		'It rings as it runs',
		kept('warden.carillon.arrival--bell-heavy-004'),
	),
	'copycat.step': recording('Copycat', 'It trots along the kerb', WOOD_TAP),
	'copycat.spot': recording('Copycat', 'It spots you', TICK),
	'copycat.thump': recording('Copycat', 'It lands flat on the paving', WOOD),
	'copycat.hop': recording('Copycat', 'It jumps', WOOD_LIGHT),
	'copycat.skid': recording('Copycat', 'It skids to a halt', SCUFF),
	'copycat.tiptoe': recording('Copycat', 'It tiptoes back', TICK),
	'copycat.joy': recording('Copycat', 'It celebrates', WOOD_LIGHT),
	'copycat.bop': recording('Copycat', 'Your ball catches it', WOOD),
	'copycat.throw': recording('Copycat', 'It throws the ball back', WOOD_TAP),
	'copycat.tick': recording('Copycat', 'The watch ticks', TICK),
	'copycat.win': recording(
		'Copycat',
		'The bell rings when you win',
		kept('ball-hit--impact-bell-heavy-004'),
	),
	'copycat.left': recording('Copycat', 'You sprint, left foot down', WOOD_TAP),
	'copycat.right': recording('Copycat', 'You sprint, right foot down', WOOD_LIGHT),
	'lasagna.catch': recording('Lasagna', 'She catches you in the air', GLASS_LIGHT),
	'lasagna.crown': recording('Lasagna', 'The ball strikes the crown', GLASS_LIGHT),
	'lasagna.chuckle': sound('Lasagna', 'You walk over her ticklish spot', (a, point, gain, how) =>
		laugh(a, gain, how, 2),
	),
	'lasagna.laugh': sound('Lasagna', 'She laughs higher with each bounce', (a, point, gain, how) =>
		laugh(a, gain, how, 3),
	),
	'lasagna.proud': sound(
		'Lasagna',
		'The crown settles on her head',
		(a, point, gain, { spatial, rate = 1 }) =>
			a.blip({ freq: 98 * rate, slideTo: 131 * rate, dur: 0.9, gain, type: 'triangle', spatial }),
	),
	'lasagna.breath': sound('Lasagna', 'She breathes out', (a, point, gain, { spatial, rate = 1 }) =>
		a.noise({ from: 420 * rate, to: 130 * rate, dur: 2.6, attack: 0.9, gain, q: 0.6, spatial }),
	),
	'resting-puffer.notice': restingPuffer('He notices you', (a, at, rate) =>
		a.blip({ ...at, freq: 520 * rate, slideTo: 880 * rate, dur: 0.09, gain: 0.13 }),
	),
	'resting-puffer.ask': restingPuffer('He calls you over', (a, at, rate) => {
		a.blip({ ...at, freq: 360 * rate, slideTo: 620 * rate, dur: 0.16, gain: 0.2 })
		a.blip({ ...at, delay: 0.24, freq: 440 * rate, slideTo: 860 * rate, dur: 0.26, gain: 0.22 })
	}),
	'resting-puffer.gulp': restingPuffer('He gulps air', (a, at, rate) => {
		a.noise({
			...at,
			from: 700 * rate,
			to: 2900 * rate,
			attack: 0.05,
			dur: 0.24,
			gain: 0.2,
			q: 0.6,
		})
		a.blip({ ...at, freq: 210 * rate, slideTo: 640 * rate, dur: 0.38, gain: 0.17 })
		a.blip({ ...at, delay: 0.4, freq: 330 * rate, slideTo: 250 * rate, dur: 0.07, gain: 0.14 })
	}),
	'resting-puffer.snatch': restingPuffer('He snatches the ball', (a, at, rate) => {
		a.noise({
			...at,
			from: 900 * rate,
			to: 3200 * rate,
			attack: 0.02,
			dur: 0.14,
			gain: 0.2,
			q: 0.6,
		})
		a.blip({ ...at, freq: 380 * rate, slideTo: 760 * rate, dur: 0.15, gain: 0.13 })
	}),
	'resting-puffer.squeak': restingPuffer('His skin stretches tighter', (a, at, rate, k) => {
		const freq = 700 + 900 * k
		a.blip({
			...at,
			type: 'triangle',
			freq: freq * rate,
			slideTo: freq * 1.35 * rate,
			dur: 0.07,
			gain: 0.12,
		})
		a.blip({
			...at,
			type: 'triangle',
			delay: 0.08,
			freq: freq * 1.3 * rate,
			slideTo: freq * rate,
			dur: 0.1,
			gain: 0.1,
		})
	}),
	'resting-puffer.pff': restingPuffer('A little air escapes', (a, at, rate, k) => {
		a.noise({
			...at,
			from: 1900 * rate,
			to: 420 * rate,
			attack: 0.03,
			dur: 0.25,
			gain: 0.16 + 0.1 * k,
			q: 0.5,
		})
		a.blip({ ...at, delay: 0.06, freq: 420 * rate, slideTo: 170 * rate, dur: 0.4, gain: 0.08 })
	}),
	'resting-puffer.off': restingPuffer('He takes off', (a, at, rate) => {
		a.noise({ ...at, from: 3100 * rate, to: 900 * rate, dur: 0.24, gain: 0.26, q: 0.5 })
		a.blip({ ...at, freq: 1140 * rate, slideTo: 420 * rate, dur: 0.12, gain: 0.17 })
	}),
	'resting-puffer.flap': restingPuffer('His lip flaps as he deflates', (a, at, rate, k) => {
		const freq = (640 - 430 * k) * (1 + 0.12 * Math.sin(k * 40))
		a.blip({
			...at,
			type: 'sawtooth',
			freq: freq * rate,
			slideTo: freq * 0.62 * rate,
			dur: 0.075,
			gain: 0.085 - 0.035 * k,
		})
	}),
	'resting-puffer.bump': restingPuffer('He hits the ground', (a, at, rate) => {
		a.blip({ ...at, freq: 190 * rate, slideTo: 85 * rate, dur: 0.12, gain: 0.26 })
		a.blip({ ...at, delay: 0.1, freq: 900 * rate, slideTo: 1250 * rate, dur: 0.08, gain: 0.08 })
	}),
	'resting-puffer.dizzy': restingPuffer('His head spins', (a, at, rate) => {
		for (let i = 0; i < 4; i++)
			a.blip({
				...at,
				delay: i * 0.17,
				freq: (i % 2 ? 560 : 690) * rate,
				slideTo: (i % 2 ? 690 : 560) * rate,
				dur: 0.16,
				gain: 0.07,
			})
	}),
	'resting-puffer.hop': restingPuffer('He hops home', (a, at, rate) =>
		a.blip({ ...at, freq: 340 * rate, slideTo: 520 * rate, dur: 0.07, gain: 0.1 }),
	),
	'resting-puffer.whistle': restingPuffer('He whistles innocently', (a, at, rate) => {
		for (const [i, freq] of [980, 1180, 880].entries())
			a.blip({
				...at,
				delay: 0.08 + i * 0.17,
				freq: freq * rate,
				slideTo: freq * 1.04 * rate,
				dur: 0.14,
				gain: 0.05,
			})
	}),
	'resting-puffer.preen': restingPuffer('He preens', (a, at, rate) =>
		a.noise({ ...at, from: 600 * rate, to: 1500 * rate, attack: 0.05, dur: 0.25, gain: 0.08 }),
	),
	'resting-puffer.boing': restingPuffer('You bounce off him', (a, at, rate, k) => {
		const freq = 300 - 130 * k
		a.blip({ ...at, freq: freq * rate, slideTo: freq * 2.1 * rate, dur: 0.1, gain: 0.24 })
		a.blip({
			...at,
			delay: 0.09,
			freq: freq * 1.9 * rate,
			slideTo: freq * 1.2 * rate,
			dur: 0.12,
			gain: 0.12,
		})
	}),
}

// Who attacks in a fight: the sound that warns you, the one the attack makes, and the seconds between them.
// Each must be known by ear from all the others; scripts/check-creature-sounds.js listens.
export const attacks = {
	tinaja: { warning: 'tinaja.windup', blow: 'tinaja.shot', after: windup },
	botijo: { warning: 'botijo.windup', blow: 'botijo.shot', after: windup },
	puffer: { warning: 'puffer.windup', blow: 'puffer.shot', after: windup },
	gaban: { warning: 'gaban.windup', blow: 'gaban.shot', after: windup },
	heron: { warning: 'heron.windup', blow: 'heron.strike', after: 0.84 },
	snapper: { warning: 'snapper.windup', blow: 'snapper.bite', after: 0.78 },
	king: { warning: 'king.wiggle', blow: 'king.drop', after: 1.6 },
}

// `how` takes playSample's options: spatial, gain, rate, rateJitter, delay, and whatever the built-in sound reads
// besides. Plays on the caller's bus (`onBus`).
/** @param {{ spatial?: { pan: number, gain: number }, gain?: number, rate?: number, rateJitter?: number, delay?: number, force?: number, small?: boolean, square?: number, precise?: boolean }} [how] */
export function playSound(id, how = {}) {
	audio.playUseOr(id, how, () => playBuiltIn(id, how))
}
export function playBuiltIn(id, how = {}) {
	recipe(sounds[id].play, how)
}
// What a sound on trial replaces.
export function playOld(id, how = {}) {
	const { was } = sounds[id]
	if (typeof was === 'string') playSound(was, how)
	else recipe(was, how)
}
function recipe(play, how) {
	// The distance goes into the gain, so a built-in sound that can't pan still fades; `spatial` keeps the pan.
	const { gain = 1, spatial = { pan: 0, gain: 1 } } = how
	play(audio, null, gain * spatial.gain, { ...how, spatial: { ...spatial, gain: 1 } })
}
