import * as THREE from 'three'
import { STEP } from '../core/app.js'
import { createBody } from '../core/body.js'
// Heroes before their views: the ability registry must settle first.
import { heroDefinition, listedHeroes } from '../modes/moba/heroes.js'
import { dressHero } from '../modes/moba/hero-view.js'
import { animate as animateSalvia } from '../modes/moba/heroes/salvia/salvia-view.js'
import { wardenFigure } from '../modes/moba/mechanics/dungeon/dungeon-figures.js'
import T from '../modes/campaign/tune.js'
import { jarPose, pufferPose } from '../modes/campaign/sim.js'
import { jarFigure } from '../core/creatures/jar-figure.js'
import { CLAP, POP, TOSS } from '../core/creatures/botijo-acting.js'
import { jarActs } from '../core/creatures/jar-acting.js'
import { gabanFigure } from '../modes/campaign/creatures/gaban-figure.js'
import { G } from '../modes/campaign/creatures/gaban.js'
import { pufferBreath } from '../modes/campaign/creatures/puffer-breath.js'
import { pufferFigure, SHADES } from '../modes/campaign/creatures/puffer-figure.js'
import { drawBreath } from '../modes/campaign/creatures/resting-puffer.js'
import { night } from '../modes/campaign/courts/night.js'
import { IPPO, ippoFigure } from '../modes/campaign/creatures/ippo.js'
import { roscaFigure } from '../modes/campaign/creatures/rosca.js'
import { snapperPose } from '../modes/campaign/creatures/snapper.js'
import { rooms } from '../modes/campaign/creatures/fetching-snapper.js'
import { snapperFigure } from '../modes/campaign/creatures/snapper-figure.js'
import { createHeron, heronPose } from '../modes/campaign/creatures/heron.js'
import { affronted } from '../modes/campaign/creatures/blow.js'
import { SULK } from '../modes/campaign/creatures/heron-sulk.js'
import { sulking } from '../modes/campaign/creatures/heron-sulk-pose.js'
import { fetchScenes, playFetch } from '../modes/campaign/creatures/snapper-scenes.js'
import { pipeScenes, playPipe } from '../modes/campaign/creatures/jar-pipe-scenes.js'
import { hunting } from './hunts.js'
import { studioKing } from './king.js'
import { studioLasagna, studioLasagnaHead } from './lasagna.js'
import { pocketPuffer } from './pocket.js'
import { studioTwins } from './mirror-twins.js'
import { studioOwl } from './stick-owl.js'
import { studioBell } from './little-bell.js'
import { studioChair } from './chair.js'
import { studioDoorkeeper } from './doorkeeper.js'
import { studioSopor } from './sopor.js'
import { studioLampMoth } from './lamp-moth.js'
import { weighed } from '../modes/campaign/creatures/snapper-weight.js'
import { alfilFigure } from '../modes/campaign/creatures/alfil-figure.js'
import { ALFIL, alfilPose, createAlfil } from '../modes/campaign/creatures/alfil.js'
import { heronFigure } from '../modes/campaign/creatures/heron-figure.js'
import {
	heronAtWater,
	heronSpot,
	studioExit,
	studioFling,
	studioPreen,
	studioSpot,
	studioSpotLost,
	studioVisits,
} from '../modes/campaign/creatures/vain-heron.js'
import { createBarquero } from '../core/creatures/barquero.js'
import { momoFigure } from '../modes/campaign/creatures/momo-figure.js'
import { momoPose, YAWN } from '../modes/campaign/creatures/momo-acting.js'
import { followerFigure } from '../modes/campaign/creatures/stone-follower-figure.js'
import { guacharoFigure } from '../modes/campaign/creatures/guacharo-figure.js'
import {
	lizardAt,
	lizardPose,
	lizardTrick,
	looseTail,
} from '../modes/campaign/creatures/sun-lizard.js'
import { sunLizardFigure } from '../modes/campaign/creatures/sun-lizard-figure.js'
import { skimmerFigure } from '../modes/campaign/creatures/skimmer-figure.js'
import { copycatFigure, standing } from '../modes/campaign/creatures/copycat-figure.js'
import { adorePose, kerbPose } from '../modes/campaign/creatures/copycat-poses.js'
import { bridge, ledge } from '../modes/campaign/creatures/copycat-mind.js'
import { copycatScenes, playScene } from '../modes/campaign/creatures/copycat-scenes.js'
import { studioSlip, studioSundial } from '../modes/campaign/creatures/sundial-botijo.js'
import { studioWelcome } from '../modes/campaign/creatures/tinaja-welcome.js'
import { bathsPool, stillWater } from '../modes/campaign/courts/still-water.js'
import { clayPalette } from '../modes/campaign/courts/light.js'
import { makeStyleMaterial } from '../core/stylepass.js'
import { createReplaySalvia } from '../modes/campaign/replay/salvia.js'

// Studio's sitters. Each one is a real game figure driven by its real pose function at
// an absolute time, so the scrubber can seek anywhere and the figure answers exactly.
// `build(holder)` → { draw(t, action), dispose() }; every action is a short clip from 0 to `end`.
// `warns` is from when until when a clip warns you of a blow, and `poses` that he holds still on purpose
// (scripts/check-motion.js).
// `facing` is the yaw a sitter looks along, when it is not +z.
// `of` makes a sitter another `scene` of that creature, which has the one place in the roster.
// `follow` is the room to frame about a sitter that runs, whose own `follow(t, action)` says where
// it is and the way back to your eye. `fov` is a lens of its own, in degrees.

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const lead = 0.3 // a beat of stillness before anything happens
const clip = (id, name, end, markers = []) => ({ id, name, end, markers })

// Countdown to a spit at `at`, then the puffer's own linger and sink, as the sim counts it.
function windupAt(t, at) {
	if (t < at - T.windup) return 0
	if (t < at) return at - t
	const age = t - at
	return age < 0.22 + 0.35 ? -Math.max(0.001, age) : 0
}

// A jar's ways of finding out, against a player who stands off to the front of it.
const exchanges = (() => {
	const spitAt = lead + T.windup
	const told = spitAt + 0.55
	const next = spitAt + 3.2
	const winding = (t) =>
		t < spitAt ? windupAt(t, spitAt) : t < next ? 0 : windupAt(t, next + T.windup)
	const smooth = THREE.MathUtils.smoothstep
	const scene = (facts, more) => (t) => {
		const beat = { spitAt, next }
		// Only what has happened by now.
		for (const [key, at] of Object.entries(facts)) if (t >= at) beat[key] = at
		if (beat.missAt) beat.side = 1
		return {
			windup: Math.max(0, winding(t)),
			beat: t < spitAt ? undefined : beat,
			...more(t),
		}
	}
	const spit = { t: spitAt, kind: 'spit' }
	return [
		{
			// Aimed at, spared, and aimed at again.
			clip: clip('caught', 'Caught', next + 0.2, [spit, { t: told, kind: 'catch' }]),
			scene: scene({ catchAt: told }, (t) => ({
				hand: [0.1, -0.15],
				aimed: 1 - smooth(t, told + 0.85, told + 0.95) + smooth(t, told + 1.4, told + 1.48),
			})),
		},
		{
			clip: clip('dodged', 'Dodged', next + 0.2, [spit, { t: told, kind: 'dash' }]),
			scene: scene({ missAt: told }, (t) => ({
				ball: [0.45 * smooth(t, spitAt, told + 0.2), 0],
			})),
		},
		{
			clip: clip('beside', 'Neighbour falls', told + 2.2, [spit, { t: told, kind: 'shatter' }]),
			scene: scene({}, (t) => ({
				ball: [0.45 * smooth(t, spitAt, told), 0],
				fallen: t >= told ? { at: told, look: [1.2, -0.05] } : undefined,
			})),
		},
		{
			clip: clip('hit', 'Hit', told + 1.7, [spit, { t: told, kind: 'knock' }]),
			scene: scene({ hitAt: told }, () => ({})),
			pride: [
				{ t: told + POP, kind: 'pop' },
				{ t: told + CLAP, kind: 'catch' },
				{ t: told + TOSS, kind: 'throw' },
			],
		},
		{
			// The last bell, off to one side, and the gate behind her.
			only: 'tinaja',
			clip: clip('realise', 'Realises', told + 5, [spit, { t: told, kind: 'bell' }]),
			scene: (t) => ({
				windup: Math.max(0, windupAt(t, spitAt)),
				beat: t < spitAt ? undefined : { spitAt, next: Infinity },
				news: t >= told ? { at: told, bell: [-0.5, -0.05], gate: [2.4, 0] } : undefined,
			}),
		},
		{
			only: 'tinaja',
			clip: clip('gulp', 'Swallows', lead + 1.2, [{ t: lead, kind: 'pop' }]),
			scene: (t) => ({ windup: 0, gulpAt: t >= lead ? lead : undefined }),
		},
	]
})()
const exchangesOf = (id) =>
	id === 'tinaja'
		? exchanges
		: exchanges
				.filter((e) => !e.only)
				.map((e) =>
					e.pride
						? {
								...e,
								clip: { ...e.clip, markers: [...e.clip.markers, ...e.pride] },
							}
						: e,
				)

// A plain dial like the one in Altamesa's hollow, with a shadow you can turn, and your ball.
function smallDial({ at, half, top }) {
	const root = new THREE.Group()
	const owned = []
	function part(geometry, role, x, y, z, parent = root) {
		const material = makeStyleMaterial(role, { flat: true })
		const mesh = new THREE.Mesh(geometry, material)
		mesh.position.set(x, y, z)
		owned.push(geometry, material)
		parent.add(mesh)
		return mesh
	}
	const paved = 1.66
	const floor = part(new THREE.CylinderGeometry(paved, paved, 0.02, 48), 'sand', at.x, 0.01, at.z)
	part(new THREE.BoxGeometry(2 * half, top, 2 * half), 'scenery', at.x, top / 2, at.z)
	const shadow = new THREE.Group()
	floor.add(shadow)
	part(new THREE.BoxGeometry(2 * half, 0.012, paved), 'ink', 0, 0.014, paved / 2, shadow)
	const ball = part(new THREE.IcosahedronGeometry(T.ballRadius, 2), 'ammo', 0, 0, 0)
	return {
		root,
		show(scene) {
			shadow.rotation.y = scene.shadow
			ball.visible = !!scene.ball
			if (scene.ball) ball.position.copy(scene.ball)
		},
		dispose() {
			for (const thing of owned) thing.dispose()
			root.removeFromParent()
		},
	}
}

function jar(id) {
	const spec = T.shooters.find((j) => j.id === id)
	const { lift, time, rest, afterSpit } = spec.step
	const mine = exchangesOf(id)
	const spitAt = lead + T.windup
	const hop = rest + time
	const movements = [
		{
			...clip('spit', 'Spit', spitAt + 1, [{ t: spitAt, kind: 'spit' }]),
			warns: [lead, spitAt],
		},
		// Botijo only hops after a spit.
		...(rest === undefined
			? []
			: [
					clip('hop', 'Hop', lead + hop * 2, [
						{ t: lead + hop, kind: 'arrive' },
						{ t: lead + hop * 2, kind: 'arrive' },
					]),
				]),
		clip('break', 'Break', lead + 0.9, [{ t: lead, kind: 'shatter' }]),
		...mine.map((e) => e.clip),
	]
	// What each does in the World, once beaten.
	const worldly =
		id === 'botijo'
			? [
					clip('sundial', 'Sundial', studioSundial.end, studioSundial.markers),
					clip('slip', 'Slip', studioSlip.end, studioSlip.markers),
				]
			: [
					clip('welcome', 'Welcome', studioWelcome.welcome.end, studioWelcome.welcome.markers),
					clip('missing', 'Missing you', studioWelcome.missing.end, studioWelcome.missing.markers),
					clip('proud', 'Proud of you', studioWelcome.proud.end, studioWelcome.proud.markers),
				]
	return {
		id,
		group: 'world',
		// How each draws breath to spit.
		takes: [
			{ id: 'before', name: 'Before' },
			{ id: 'now', name: 'Now' },
		],
		// The dial must not push the camera back from his other movements.
		frameActions: id === 'botijo' ? movements : [...movements, ...worldly],
		actions: [...movements, ...worldly],
		build(holder) {
			const figure = jarFigure(id)
			let dial
			const body = new THREE.Group()
			body.scale.setScalar(spec.scale)
			body.add(figure.root)
			holder.add(body)
			return {
				draw(t, action, take) {
					const before = take === 'before'
					figure.fracture.visible = action === 'break' && t >= lead
					figure.act(jarActs[id]({ t, windup: 0 }))
					// The sundial's own pose has his scale and height in it.
					const told = { sundial: studioSundial, slip: studioSlip }[action]
					body.scale.setScalar(told ? 1 : spec.scale)
					if (told) {
						dial ??= smallDial(studioSundial)
						holder.add(dial.root)
						figure.crack(0)
						body.position.y = 0
						return dial.show(told.draw(figure, t))
					}
					dial?.root.removeFromParent()
					figure.root.rotation.y = 0
					figure.root.position.y = 0
					figure.root.children[0].scale.setScalar(1)
					if (id === 'tinaja' && studioWelcome[action]) {
						figure.crack(0)
						figure.root.rotation.x = 0
						figure.root.scale.setScalar(1)
						body.position.y = studioWelcome[action].draw(figure, t) * spec.scale
						return
					}
					if (action === 'break') {
						const broke = clamp01((t - lead) * 5)
						figure.root.rotation.x = 0
						figure.root.scale.set(1, 1, 1)
						figure.crack(t < lead ? 0 : 1 - (1 - broke) ** 3)
						body.position.y = 0
						return
					}
					figure.crack(0)
					let windup = 0,
						crouch = 0,
						y = 0
					if (action === 'spit') {
						const w = windupAt(t, spitAt)
						windup = w > 0 ? w : 0
						const beat = t < spitAt ? undefined : { spitAt, next: Infinity }
						figure.act(jarActs[id]({ t, windup, beat, before }))
					} else if (action !== 'hop') {
						const at = mine.find((e) => e.clip.id === action).scene(t)
						windup = at.windup
						figure.act(jarActs[id]({ t, ...at, before }))
						if (afterSpit !== undefined && t >= spitAt && at.beat) {
							// He leaps clear after every spit, and is down again before he hears how it went.
							const k = clamp01((t - spitAt - afterSpit) / time)
							crouch = Math.max(0, 1 - Math.abs(t - spitAt - afterSpit) / 0.12)
							y = lift * 4 * k * (1 - k)
						}
					} else if (t >= lead) {
						const u = (t - lead) % hop
						if (u < rest) crouch = Math.sin((u / rest) * Math.PI)
						else y = lift * Math.sin(((u - rest) / time) * Math.PI)
					}
					// He is a moment coming up again after the ball has left him.
					if (action !== 'hop' && t >= spitAt && !windup) windup = windupAt(t, spitAt)
					const { tilt, width, height } = jarPose(windup, crouch, before ? undefined : id)
					figure.root.rotation.x = tilt
					figure.root.scale.set(width, height, width)
					body.position.y = y
				},
				dispose() {
					dial?.dispose()
					figure.dispose()
					body.removeFromParent()
				},
			}
		},
	}
}

// Gabán from one mode into the next, on the clock of his own rules. Each clip is a list of modes and when
// they begin.
function gaban() {
	const thrownAt = lead + G.heave
	const clips = {
		guard: { name: 'Guard', end: 3, modes: [] },
		throw: {
			name: 'Throw',
			warns: [lead, thrownAt],
			end: thrownAt + G.open + 0.9,
			modes: [
				[lead, 'heave'],
				[thrownAt, 'open'],
				[thrownAt + G.open, 'guard'],
			],
		},
		ask: {
			name: 'Ask',
			end: lead + G.startle + 3,
			modes: [
				[lead, 'startle'],
				[lead + G.startle, 'beg'],
				[lead + G.startle + 2.2, 'guard'],
			],
		},
		hand: {
			name: 'Hand it back',
			end: lead + G.look + 1.2,
			modes: [
				[lead, 'inspect'],
				[lead + G.look, 'guard'],
			],
		},
		hit: {
			name: 'Hit',
			end: lead + G.hurt + 1.4,
			modes: [
				[0, 'beg'],
				[lead, 'hurt'],
				[lead + G.hurt, 'guard'],
			],
		},
		break: { name: 'Beaten', end: lead + 2.6, modes: [[0, 'beg']] },
	}
	return {
		id: 'gaban',
		group: 'world',
		actions: Object.entries(clips).map(([id, { name, end, warns }]) => ({
			...clip(id, name, end),
			warns,
		})),
		build(holder) {
			const figure = gabanFigure()
			holder.scale.setScalar(T.shooters.find((j) => j.id === 'gaban').scale)
			holder.add(figure.root)
			return {
				draw(t, action) {
					const { modes } = clips[action]
					const i = modes.findLastIndex(([at]) => at <= t)
					const [since, mode] = modes[i] ?? [-9, 'guard']
					const coat = { mode, since, was: modes[i - 1]?.[1] ?? 'guard' }
					const windup = action === 'throw' ? Math.max(0, windupAt(t, thrownAt)) : 0
					const cracked = action === 'break' || (action === 'hit' && t >= lead)
					figure.draw({
						t,
						windup,
						coat,
						cracked,
						beaten: action === 'break' ? t - lead : -1,
					})
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

function puffer() {
	const spitAt = lead + T.windup
	return {
		id: 'puffer',
		group: 'world',
		actions: [
			{
				...clip('spit', 'Spit', spitAt + 1.2, [{ t: spitAt, kind: 'spit' }]),
				warns: [lead, spitAt],
			},
			clip('pop', 'Pop', lead + 1, [{ t: lead, kind: 'pop' }]),
		],
		build(holder) {
			const figure = pufferFigure(0, null)
			holder.add(figure.root)
			return {
				draw(t, action) {
					if (action === 'pop') {
						const flight = Math.max(0, t - lead)
						figure.draw(t, 0, pufferPose(-0.001), t >= lead, t >= lead ? flight : 0)
						return
					}
					const windup = windupAt(t, spitAt)
					figure.draw(t, windup, pufferPose(windup), false, 0)
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

// The four yellows a Puffer comes in, side by side from palest to deepest, resting and then spitting together.
function pufferShades() {
	const spitAt = lead + T.windup
	return {
		id: 'puffer-shades',
		of: 'puffer',
		scene: 'Shades',
		name: 'Puffer shades',
		group: 'world',
		actions: [clip('spit', 'Spit', spitAt + 1.2, [{ t: spitAt, kind: 'spit' }])],
		build(holder) {
			const figures = SHADES.map((shade, i) => {
				const figure = pufferFigure(i, null, shade)
				const stand = new THREE.Group()
				stand.position.x = (i - 1.5) * 2.2
				stand.add(figure.root)
				holder.add(stand)
				return figure
			})
			return {
				draw(t) {
					const windup = windupAt(t, spitAt)
					for (const figure of figures) figure.draw(t, windup, pufferPose(windup), false, 0)
				},
				dispose: () => figures.forEach((figure) => figure.dispose()),
			}
		},
	}
}

// The Puffer who rests in the World, holding his breath at you from in front. Each clip is cut from his
// real behaviour, kept frame by frame so that the scrubber can go anywhere in it. `from` is the mode it
// opens on, `aside` the seconds of it in which you look away, and `go` which of his flights it shows.
const breathClips = [
	{ id: 'swell', name: 'Swell', from: 'notice', end: 5.6 },
	{ id: 'let-go', name: 'Let go', from: 'hold', end: 6, aside: [2.4, 4] },
	{ id: 'flight', name: 'Flight', from: 'brink', end: 3.6 },
	{ id: 'flight-2', name: 'Another flight', from: 'brink', end: 3.6, go: 2 },
	{ id: 'flight-3', name: 'And another', from: 'brink', end: 3.6, go: 3 },
	{ id: 'return', name: 'Return', from: 'bump', end: 4 },
]

function playBreath({ from, end, aside = [0, 0], go = 1 }) {
	const breath = pufferBreath(7)
	let t = null
	const you = {
		x: 0,
		z: 3.4,
		yaw: 0,
		watching: () => !(t >= aside[0] && t < aside[1]),
	}
	const yard = { clear: () => true, floor: () => true }
	const frames = []
	while (frames.length <= end * 60) {
		breath.step(1 / 60, you, yard)
		if (t !== null) t += 1 / 60
		else if (breath.mode === from && breath.tries >= (from === 'notice' ? 0 : go)) t = 0
		if (t !== null) frames.push({ before: breath.pose, now: breath.drawn })
	}
	return (at) => frames[Math.min(frames.length - 1, Math.max(0, Math.floor(at * 60 + 1e-6)))]
}

function restingPuffer() {
	return {
		id: 'puffer-breath',
		of: 'puffer',
		scene: 'Breath',
		name: 'Puffer holding his breath',
		group: 'world',
		// By the rules alone, and as he is drawn.
		takes: [
			{ id: 'before', name: 'Before' },
			{ id: 'now', name: 'Now' },
		],
		actions: breathClips.map(({ id, name, end }) => clip(id, name, end)),
		build(holder) {
			const figure = pufferFigure(0, null)
			figure.root.rotation.order = 'YXZ'
			holder.add(figure.root)
			const played = {}
			const home = { x: 0, y: 0, z: 0 }
			return {
				draw(t, action, take = 'now') {
					played[action] ??= playBreath(breathClips.find(({ id }) => id === action))
					const pose = played[action](t)[take]
					drawBreath(figure, { ...pose, yaw: pose.yaw ?? 0 }, home)
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

// The ferryman and his hat, as you see him from the middle of the boat. `throws` are when your ball
// arrives, and `eyed` when you stand with it in your hand and look at him.
const hatClips = {
	caught: { throws: [lead], eyed: [Infinity, 0] },
	ready: { throws: [lead, 4.6], eyed: [3.6, 4.6] },
	blind: { throws: [lead], eyed: [Infinity, 0], sailing: true },
	notyet: { throws: [], eyed: [Infinity, 0], ashore: true },
	glad: { throws: [], eyed: [Infinity, 0], ashore: true, glad: lead },
}

function ferryman() {
	return {
		id: 'ferryman',
		name: 'Barquero',
		group: 'world',
		facing: Math.PI,
		actions: [
			clip('caught', 'Loses his hat', 3.6, [{ t: lead, kind: 'knock' }]),
			clip('ready', 'Holds on to it', 6.8, [
				{ t: lead, kind: 'knock' },
				{ t: 4.6, kind: 'knock' },
			]),
			clip('blind', 'Poles on blind', 3.4, [{ t: lead, kind: 'knock' }]),
			clip('notyet', 'Not yet', 9),
			clip('glad', 'A lantern opens', lead + 1.4),
		],
		build(holder) {
			const figure = createBarquero()
			holder.add(figure.root)
			const you = { x: -0.5, z: -0.96 }
			const quay = {
				boat: { x: -1.4, z: -2.8 },
				lamps: { x: -1, z: -3.8 },
				goal: { x: 3, z: -1 },
			}
			return {
				// He remembers, so every moment is played from the start.
				draw(t, action) {
					const { throws, eyed, sailing = false, ashore, glad } = hatClips[action]
					figure.rewind()
					for (let i = 0; i <= Math.floor(t * 60 + 1e-6); i++) {
						const now = i / 60
						if (throws.some((at) => Math.round(at * 60) === i)) figure.knock(sailing)
						if (glad && Math.round(glad * 60) === i) figure.glad()
						figure.update(
							i ? 1 / 60 : 0,
							ashore ? 0 : 1,
							!ashore,
							sailing,
							you,
							now > eyed[0] && now < eyed[1],
							ashore ? { ...quay, near: !glad } : null,
						)
						figure.cues()
					}
					figure.root.position.y = ashore ? figure.hop : 0
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

function snapper() {
	const pace = (2.6 * Math.PI) / 1.15 // stride per second at a trot
	const biteAt = lead
	return {
		id: 'snapper',
		group: 'world',
		actions: [
			clip('hop', 'Hop', 2.4),
			{
				...clip('bite', 'Bite', biteAt + 1.6, [{ t: biteAt + 0.43 + 0.14, kind: 'knock' }]),
				warns: [biteAt, biteAt + 0.43],
			},
			clip('fall', 'Fall', lead + 1.4, [{ t: lead, kind: 'crack' }]),
		],
		build(holder) {
			const figure = snapperFigure(0)
			holder.add(figure.root)
			return {
				draw(t, action) {
					const s = {
						stride: action === 'hop' ? t * pace : 0,
						attackAt: action === 'bite' ? biteAt : null,
						downAt: action === 'fall' && t >= lead ? lead : null,
					}
					const pose = snapperPose(s, t)
					// On his plinth he only treads or stands, so there is no start or turn to feel.
					s.yaw = 0
					s.weight = {
						face: 0,
						spin: 0,
						look: 0,
						go: action === 'hop' ? 1 : 0,
						rock: 0,
						rocking: 0,
						shuffle: 0,
					}
					figure.draw(weighed(pose, s, t), t)
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

// The beaten Snapper on his own floor, with your ball. Seen from beside the line between you.
function snapperFetching() {
	return {
		id: 'snapper-fetch',
		of: 'snapper',
		scene: 'Fetch',
		name: 'Snapper playing fetch',
		group: 'world',
		actions: fetchScenes.map(({ id, name, end }) => clip(id, name, end)),
		follow: new THREE.Vector3(2.4, 2.2, 2.4),
		build(holder) {
			const figure = snapperFigure(0)
			const owned = []
			const add = (geometry, material) => {
				owned.push(geometry, material)
				const mesh = new THREE.Mesh(geometry, material)
				holder.add(mesh)
				return mesh
			}
			// His floor, and the joints of it, which show how fast he goes.
			for (const { west, east, north, south } of rooms) {
				const slab = add(
					new THREE.BoxGeometry(east - west, 0.1, south - north),
					makeStyleMaterial('sand'),
				)
				slab.position.set((west + east) / 2, -0.05, (north + south) / 2)
				for (let x = west + 1; x < east; x += 1.5)
					add(
						new THREE.BoxGeometry(0.04, 0.012, south - north),
						makeStyleMaterial('hole'),
					).position.set(x, 0, (north + south) / 2)
			}
			const ball = add(new THREE.SphereGeometry(T.ballRadius, 20, 14), makeStyleMaterial('ink'))
			holder.add(figure.root)
			const played = {}
			const sceneOf = (id) =>
				(played[id] ??= playFetch(
					fetchScenes.find((s) => s.id === id),
					figure,
				))
			const seen = { center: new THREE.Vector3(), yaw: 0, pitch: 0.16 }
			return {
				follow(t, action) {
					const scene = sceneOf(action)
					seen.center.set(0, 0.85, 0)
					for (let i = -4; i <= 4; i++) {
						const { x, z } = scene.at(Math.max(0, t + i / 20))
						seen.center.x += x / 9
						seen.center.z += z / 9
					}
					seen.yaw = scene.seenFrom
					return seen
				},
				draw(t, action) {
					const { x, y, z, yaw, pose, clock, ball: at } = sceneOf(action).at(t)
					figure.root.position.set(x, y, z)
					figure.root.rotation.set(0, yaw, 0)
					figure.draw(pose, clock)
					ball.visible = !!at
					if (at) ball.position.copy(at)
				},
				dispose() {
					figure.dispose()
					for (const thing of owned) thing.dispose()
				},
			}
		},
	}
}

// The jars of Levels 7 and 8, brought together. You threw into the one on the left.
function joinedJars() {
	return {
		id: 'jar-pipe',
		of: 'tinaja',
		scene: 'Two jars',
		name: 'Jars joined underneath',
		group: 'world',
		actions: pipeScenes.map(({ id, name, end }) => clip(id, name, end)),
		follow: new THREE.Vector3(0, 2.4, 7.6),
		build(holder) {
			const figures = [0, 1].map(() => jarFigure('tinaja'))
			const resting = jarActs.tinaja({ t: 0, windup: 0 })
			const floor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.1, 5), makeStyleMaterial('sand'))
			floor.position.y = -0.05
			const ball = new THREE.Mesh(
				new THREE.SphereGeometry(T.ballRadius, 20, 14),
				makeStyleMaterial('ink'),
			)
			holder.add(floor, ball, ...figures.map(({ root }) => root))
			const played = {}
			const seen = {
				center: new THREE.Vector3(0, 1.3, 0),
				yaw: 0,
				pitch: 0.12,
			}
			return {
				follow: () => seen,
				draw(t, action) {
					const scene = pipeScenes.find(({ id }) => id === action)
					const now = (played[action] ??= playPipe(scene, figures))(t)
					now.jars.forEach(({ x, y, scale, pose }, i) => {
						const { root, act } = figures[i]
						root.position.set(x, y, -1)
						root.rotation.set(0, 0, 0)
						root.scale.copy(scale)
						act(pose ?? resting)
					})
					ball.visible = !!now.ball
					if (now.ball) ball.position.copy(now.ball)
				},
				dispose() {
					for (const figure of figures) figure.dispose()
					for (const { geometry, material } of [floor, ball]) {
						geometry.dispose()
						material.dispose()
					}
				},
			}
		},
	}
}

// The Baths' own water on its paving, with the heron at the origin as he stands in it.
function heronBasin() {
	const root = new THREE.Group()
	const time = { value: 0 }
	const plate = new THREE.DataTexture(
		new Float32Array([-40]), // no stone overhead: the sun reaches all of it
		1,
		1,
		THREE.RedFormat,
		THREE.FloatType,
	)
	plate.needsUpdate = true
	const light = {
		plate: { value: plate },
		frame: { value: new THREE.Vector4(-50, -50, 100, 1) },
		sun: { value: new THREE.Vector3(...clayPalette.light.dir) },
	}
	// The same water, moved so that the heron's place in it is the origin.
	const { x, z } = heronSpot
	const { lip } = bathsPool
	const north = bathsPool.north - z,
		east = bathsPool.east - x,
		west = bathsPool.west - x,
		south = bathsPool.south - z
	const outline = {
		north,
		east,
		west,
		south,
		lip: { ...lip, x: lip.x - x, z: lip.z - z },
	}
	const pool = stillWater(light, time, outline, 0, root.position)
	const materials = ['sand', 'scenery'].map((role) => makeStyleMaterial(role, { flat: true }))
	const stones = []
	function stone(x0, x1, z0, z1, top, material) {
		const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, top + 0.08, z1 - z0), material)
		mesh.position.set((x0 + x1) / 2, (top - 0.08) / 2, (z0 + z1) / 2)
		stones.push(mesh)
	}
	const [paving, clay] = materials
	const far = west - 0.9
	const near = south + 0.9
	stone(far, east, north, near, 0.018, paving)
	// Only the foot of each wall, so you can see over it.
	stone(far, east + 0.2, north - 0.2, north, 0.22, clay)
	stone(east, east + 0.2, north, near, 0.22, clay)
	const { lip: edge } = outline
	stone(far, edge.x + edge.halfX, edge.z - edge.halfZ, edge.z + edge.halfZ, 0.22, clay)
	// He leaves through the north wall, which must be there to hide him.
	const wall = new THREE.Mesh(new THREE.BoxGeometry(east + 0.2 - far, 5.1, 0.5), clay)
	wall.position.set((far + east + 0.2) / 2, 2.55, north - 0.25)
	stones.push(wall)
	const bird = heronAtWater(pool)
	const skin = makeStyleMaterial('ammo')
	materials.push(skin)
	const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(T.ballRadius, 2), skin)
	root.add(...stones, pool.mesh, bird.root, ball)
	return {
		root,
		draw(t, action, take) {
			time.value = t
			bird.wear(null)
			bird.enliven(take !== 'before')
			const flings = {
				fling: studioFling,
				spot: studioSpot,
				lost: studioSpotLost,
			}
			const at = flings[action]?.draw(bird, t)
			if (action === 'admire') bird.draw(t, studioVisits.onlooker(t))
			if (action === 'leave') studioExit.draw(bird, t)
			if (action === 'preen') studioPreen.draw(bird, t)
			wall.visible = action === 'leave'
			ball.visible = !!at
			if (at) ball.position.copy(at)
		},
		dispose() {
			bird.dispose()
			pool.dispose()
			plate.dispose()
			ball.geometry.dispose()
			for (const { geometry } of stones) geometry.dispose()
			for (const material of materials) material.dispose()
			root.removeFromParent()
		},
	}
}

function heron() {
	const pace = (1.2 * Math.PI) / 1.05
	const strikeAt = lead
	const sulkAt = strikeAt + 0.84
	const movements = [
		clip('stalk', 'Stalk', 2.6),
		{
			...clip('strike', 'Strike', strikeAt + 0.84 + 1.65 + 0.48 + 0.4, [
				{ t: strikeAt + 0.84, kind: 'pin' },
			]),
			warns: [strikeAt, strikeAt + 0.62],
		},
		clip('sulk', 'A pot had it', sulkAt + SULK.end + 0.6, [
			{ t: sulkAt, kind: 'pin' },
			{ t: sulkAt + SULK.turn, kind: 'crack' },
		]),
		clip('fall', 'Fall', lead + 1.6, [{ t: lead, kind: 'crack' }]),
	]
	return {
		id: 'heron',
		group: 'world',
		// How he holds himself at the water. On the causeway he moves the same in both.
		takes: [
			{ id: 'before', name: 'Before' },
			{ id: 'now', name: 'Now' },
		],
		// The basin is wider than any of his movements, and must not push the camera back from them.
		frameActions: movements,
		actions: [
			...movements,
			clip('admire', 'Admire', studioVisits.end, studioVisits.markers),
			clip('fling', 'Fling', studioFling.end, studioFling.markers),
			clip('leave', 'Leave', studioExit.end, studioExit.markers),
			clip('preen', 'Preen', studioPreen.end, studioPreen.markers),
			clip('spot', 'Beauty spot', studioSpot.end, studioSpot.markers),
			clip('lost', 'Beauty spot lost', studioSpotLost.end, studioSpotLost.markers),
		],
		build(holder) {
			const figure = heronFigure(0)
			holder.add(figure.root)
			const bird = createHeron(0, 0, 0)
			let basin
			return {
				draw(t, action, take) {
					const wading = ['admire', 'fling', 'leave', 'preen', 'spot', 'lost'].includes(action)
					figure.root.visible = !wading
					if (wading) {
						basin ??= heronBasin()
						holder.add(basin.root)
						return basin.draw(t, action, take)
					}
					basin?.root.removeFromParent()
					bird.stride = action === 'stalk' ? t * pace : 0
					bird.attackAt = action === 'strike' ? strikeAt : null
					bird.downAt = action === 'fall' && t >= lead ? lead : null
					if (action === 'sulk') {
						// Shown where he ends up, over the pieces, with you across from him.
						const gone = t >= sulkAt + 0.5 + 0.48
						Object.assign(bird, { pinned: 0.5, reach: 3, gaze: 0.3 })
						bird.attackAt = gone ? null : strikeAt
						bird.sulk = t >= sulkAt ? { at: sulkAt } : null
						return figure.draw(affronted(sulking(heronPose(bird, t), bird, t), bird, t), t)
					}
					Object.assign(bird, { pinned: undefined, reach: 3, sulk: null })
					figure.draw(heronPose(bird, t), t)
				},
				dispose() {
					basin?.dispose()
					figure.dispose()
				},
			}
		},
	}
}

// Keep the replay figure on the plinth even for the hero's casts.
function traveller() {
	const casts = heroCasts(heroDefinition('salvia'))
	const at = lead
	const movements = [
		clip('stand', 'Stand', 2),
		clip('run', 'Run', 2),
		clip('catch', 'Catch', at + 1.2, [{ t: at, kind: 'catch' }]),
		clip('throw', 'Throw', at + 1.2, [{ t: at, kind: 'throw' }]),
	]
	return {
		id: 'salvia',
		group: 'world',
		facing: Math.PI,
		// The longer reach of a cast shouldn't pull the camera back from the traveller.
		frameActions: movements,
		actions: [...movements, ...casts],
		build(holder) {
			const figure = createReplaySalvia()
			figure.root.visible = true
			holder.add(figure.root)
			const still = { vx: 0, vy: 0, vz: 0 }
			const running = { vx: 0, vy: 0, vz: -T.speed }
			return {
				draw(t, action) {
					const cast = casts.find((c) => c.id === action)
					if (cast) {
						figure.held.visible = false
						const pose = cast.ability.effects.pose
						const hit = at + cast.castTime
						animateSalvia(null, figure.rig, {
							time: t / STEP,
							pose: t >= at && t < hit ? pose : null,
							progress: clamp01((t - at) / cast.castTime),
							impact: t >= hit ? { pose, tick: hit / STEP } : null,
						})
						return
					}
					const kind = action === 'catch' || action === 'throw' ? action : null
					const held =
						action === 'catch' ? (t >= at ? 0 : null) : action === 'throw' && t < at ? 0 : null
					figure.draw({
						t,
						p: [0, 0, 0, 0, 0],
						velocity: action === 'run' ? running : still,
						grounded: true,
						landAge: Infinity,
						held,
						playerAction: kind && t >= at ? { kind, age: t - at } : null,
					})
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

function heroCasts(definition) {
	return Object.entries(definition.abilities)
		.filter(([, a]) => a?.effects?.pose)
		.map(([slot, a]) => {
			const castTime = Math.max(0.3, a.stats?.castPoint ?? 0)
			const hit = lead + castTime
			return {
				...clip(a.id, nameOf(a), hit + 1, [{ t: hit, kind: 'throw' }]),
				slot,
				ability: a,
				castTime,
			}
		})
}

// Heroes wear their real costume on a replica body; casts run through the real pose code.
function hero(definition) {
	const casts = heroCasts(definition)
	return {
		id: `hero-${definition.id}`,
		name: definition.name,
		group: 'heroes',
		facing: Math.PI,
		actions: [clip('stand', 'Stand', 2), ...casts],
		build(holder) {
			const body = createBody(holder, null, null, {
				profile: definition.base,
				position: [0, 0, 0],
				role: 'teamA',
				replica: true,
			})
			const undress = dressHero(body, definition.id, 'A')
			body.setYours?.(false)
			const unit = {
				id: definition.id,
				definition,
				team: 'A',
				dead: false,
				cast: null,
				attack: null,
				channel: null,
				stance: null,
				statuses: [],
				abilityState: {},
				maxHp: 1000,
				body: { dashing: false, position: body.mesh.position },
			}
			return {
				draw(t, action) {
					const tick = Math.floor(t / STEP)
					const alpha = t / STEP - tick
					const cast = casts.find((c) => c.ability.id === action)
					body.resetAbilityPose()
					body.poseAbility(null, 0, unit, 0)
					unit.cast = null
					if (cast && t >= lead) {
						const total = Math.max(1, Math.round(cast.castTime / STEP))
						const castTick = Math.round(lead / STEP)
						const left = castTick + total - tick
						if (left > 0)
							unit.cast = {
								ability: cast.ability.id,
								slot: cast.slot,
								left,
								total,
							}
						else body.releaseAbilityPose(cast.ability.effects.pose, castTick + total)
					}
					body.poseAbility(unit.cast, alpha, unit, tick)
				},
				dispose() {
					undress()
					body.dispose()
				},
			}
		},
	}
}

function nameOf(ability) {
	if (ability.name) return ability.name
	const words = ability.id.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
	return words[0].toUpperCase() + words.slice(1)
}

// The keepers of Altamesa, as their sculpted bodies stand in the dungeon.
function warden(id, name) {
	const breaks = ['tinaja', 'botijo', 'espejo'].includes(id)
	return {
		id: `warden-${id}`,
		name,
		group: 'altamesa',
		actions: [
			clip('stand', 'Stand', 1),
			...(breaks ? [clip('break', 'Break', lead + 1, [{ t: lead, kind: 'shatter' }])] : []),
		],
		build(holder) {
			const figure = wardenFigure(id)
			if (id === 'tinaja' || id === 'botijo') figure.root.rotation.y = Math.PI
			holder.add(figure.root)
			return {
				draw(t, action) {
					figure.pose(t)
					if (breaks) figure.breakApart(action === 'break' ? clamp01((t - lead) / 0.6) : 0)
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

// The Copycat's moments on its own bridge, seen close to from where your eyes would be.
function copycatBridge() {
	return {
		id: 'copycat-bridge',
		of: 'copycat',
		scene: 'Bridge',
		name: 'Copycat on its bridge',
		group: 'world',
		actions: copycatScenes.map(({ id, name, end }) => clip(id, name, end)),
		follow: new THREE.Vector3(1.5, 1.5, 1.5),
		build(holder) {
			const figure = copycatFigure()
			const owned = []
			const block = (w, h, d, role, x, y, z) => {
				const geometry = new THREE.BoxGeometry(w, h, d)
				const material = makeStyleMaterial(role)
				owned.push(geometry, material)
				const mesh = new THREE.Mesh(geometry, material)
				mesh.position.set(x, y, z)
				holder.add(mesh)
			}
			// The bridge runs west, to -x, with a landing at either end. The joints show how fast it goes.
			const { length } = bridge
			block(length + 10, 0.1, 3.2, 'sand', -length / 2, -0.05, 0)
			for (const side of [-1, 1]) block(length, 0.44, 0.26, 'sand', -length / 2, 0.12, side * 1.73)
			const edges = [ledge.ends[0], ...ledge.gaps.flat(), ledge.ends[1]]
			const top = ledge.y - bridge.y
			for (let i = 0; i < edges.length; i += 2)
				block(
					edges[i + 1] - edges[i],
					top,
					ledge.wide,
					'celadon',
					-(edges[i] + edges[i + 1]) / 2,
					top / 2,
					ledge.z - bridge.z,
				)
			block(
				0.7,
				0.42,
				ledge.wide,
				'porcelain',
				-length / 2,
				top + ledge.opening + 0.21,
				ledge.z - bridge.z,
			)
			for (let x = 0; x >= -length; x -= length / 10) block(0.05, 0.012, 3.2, 'hole', x, 0, 0)
			holder.add(figure.root)
			const played = {}
			const sceneOf = (id) => (played[id] ??= playScene(copycatScenes.find((s) => s.id === id)))
			const seen = { center: new THREE.Vector3(), yaw: 0, pitch: 0 }
			return {
				// Your eye, brought near. Half a second's worth of both of you, so that a start and a stop
				// still show, and the view doesn't whip round as you pass each other.
				follow(t, action) {
					const scene = sceneOf(action)
					seen.center.set(0, 0.5, 0)
					let dx = 0,
						dz = 0
					for (let i = -4; i <= 4; i++) {
						const { x, z, you } = scene.at(Math.max(0, t + i / 16))
						seen.center.x += (x - bridge.x) / 9
						seen.center.z += (z - bridge.z) / 9
						dx += (you.x - x) / 9
						dz += (you.z - z) / 9
					}
					seen.yaw = Math.atan2(dx, dz)
					seen.pitch = Math.min(0.3, Math.atan2(0.55, Math.hypot(dx, dz)))
					return seen
				},
				draw(t, action) {
					const { x, y, z, yaw, pose } = sceneOf(action).at(t)
					figure.root.position.set(x - bridge.x, y - bridge.y, z - bridge.z)
					figure.root.rotation.y = yaw
					figure.draw(pose)
				},
				dispose() {
					figure.dispose()
					for (const thing of owned) thing.dispose()
				},
			}
		},
	}
}

// Rosca as you see it while you walk round it: the camera is the walker, so it is the feet that turn. `from`
// is how long you have walked when the clip opens, and `back` when you turn round and unwind it.
const windings = [
	{ id: 'wind', name: 'Wind it up', from: 0, end: 8.5 },
	{ id: 'unwind', name: 'Let it unwind', from: 0, end: 3.5, back: 1.25 },
	{ id: 'struck', name: 'Struck on the head', from: 0, end: 6, hit: 0.6 },
	{ id: 'wound', name: 'Wound', from: 1.4, end: 0.45 },
	{ id: 'straining', name: 'Straining', from: 1.8, end: 0.8 },
	{ id: 'popped', name: 'Popped', from: 2.6, end: 1.5 },
	{ id: 'offended', name: 'Offended', from: 4.15, end: 2.6 },
	{ id: 'night', name: 'Delighted, by night', from: 2.6, end: 20, dark: true },
]

function rosca() {
	const AWAY = 1.6 // metres, and once round in a little under three seconds
	return {
		id: 'rosca',
		name: 'Rosca',
		group: 'world',
		actions: windings.map(({ id, name, end }) => clip(id, name, end)),
		build(holder) {
			const leaving = new AbortController()
			const turning = new THREE.Group()
			const ground = new THREE.Group()
			turning.add(ground)
			holder.add(turning)
			const figure = roscaFigure(
				ground,
				{ islands: [{ level: 9, offset: { y: 0 } }] },
				leaving.signal,
			)
			const { x, z } = figure.solid
			ground.position.set(-x, 0, -z)
			// Without its ring of dust, which would have the camera stand a street away.
			ground.remove(figure.dust)
			let shown, frame, angle
			return {
				draw(t, action) {
					const {
						from,
						back = Infinity,
						dark = false,
						hit,
					} = windings.find(({ id }) => id === action)
					const want = Math.round((from + t) * 60)
					if (shown !== action || want < frame) {
						figure.reset()
						shown = action
						frame = 0
						angle = 0
					}
					for (; frame < want; frame++) {
						const walked = frame / 60
						// You stop to look when the lid goes.
						if (frame === hit * 60) figure.tell({ kind: 'wall', x: x + 0.22, y: 0.7, z, speed: 20 })
						if (
							hit === undefined &&
							walked > 0.7 &&
							!['popped', 'abroad'].includes(figure.state().mode)
						)
							angle += (walked < back ? 2.4 : -2.4) / 60
						const hour = night.value
						night.value = dark ? 1 : 0
						figure(
							1 / 60,
							{
								x: x + Math.sin(angle) * AWAY,
								y: 0,
								z: z + Math.cos(angle) * AWAY,
								yaw: angle,
							},
							null,
						)
						night.value = hour
					}
					turning.rotation.y = -angle
				},
				dispose: () => leaving.abort(),
			}
		},
	}
}

// The small thing on the west bridge, on open ground.
function copycat() {
	const poses = {
		stand: () => standing,
		kerb: kerbPose,
		adore: adorePose,
	}
	return {
		id: 'copycat',
		name: 'Copycat',
		group: 'world',
		actions: [
			clip('stand', 'Stand', 1),
			clip('kerb', 'Walk the kerb', 6),
			clip('adore', 'Adore', 4),
		],
		build(holder) {
			const figure = copycatFigure()
			holder.add(figure.root)
			return {
				draw: (t, action) => figure.draw(poses[action](t)),
				dispose: () => figure.dispose(),
			}
		},
	}
}

function momo() {
	return {
		id: 'momo',
		name: 'Momo',
		group: 'world',
		actions: [clip('yawn', 'Yawn', YAWN.over), clip('sleep', 'Sleep', (2 * Math.PI) / 1.5)],
		build(holder) {
			const figure = momoFigure(holder, { x: 0, y: 0, z: -0.8, face: 0 })
			return {
				draw(t, action) {
					figure.pose(momoPose(t, { yawn: action === 'yawn' ? t : null, aside: -1 }))
				},
				dispose: figure.dispose,
			}
		},
	}
}

// The night flyer, on the spot.
const wingbeat = (t, rate) => 0.5 - 0.5 * Math.cos(t * rate)
function guacharo() {
	const poses = {
		drawn: () => ({}),
		fly: (t) => ({
			beat: 0.8 * wingbeat(t, 9),
			gaze: [Math.sin(t * 1.5), 0],
			drift: [0.25, 0],
		}),
		full: (t) => ({ beat: 0.8 * wingbeat(t, 11), full: 1 }),
		gape: (t) => ({ beat: 0.8 * wingbeat(t, 9), gape: wingbeat(t, 3) }),
		shrug: (t) => ({ beat: 0.1, shrug: wingbeat(t, 3), open: 0.5 }),
	}
	return {
		id: 'guacharo',
		name: 'Guácharo',
		group: 'world',
		actions: [
			clip('drawn', 'As drawn', 1),
			clip('fly', 'Fly', 4),
			clip('full', 'Your ball in its cheeks', 4),
			clip('gape', 'Hoping for the ball', 2.1),
			clip('shrug', 'Shrug', 2.1),
		],
		build(holder) {
			const figure = guacharoFigure()
			figure.root.position.y = 1.4
			holder.add(figure.root)
			return {
				draw: (t, action) => figure.draw({ t, ...poses[action](t) }),
				dispose: () => figure.dispose(),
			}
		},
	}
}

// The skimmer, on the kerb's height and off it.
function skimmer() {
	const poses = {
		sit: () => ({}),
		coil: () => ({ coil: 1, lay: 0.8 }),
		kite: (t) => ({
			at: [0, 1.5 + 0.1 * Math.sin(t * 2), -0.6],
			pitch: 0.4,
			roll: 0.12 * Math.sin(t * 1.4),
			air: 0.75,
			sail: 0.85,
			gust: 1,
			grip: [0, 0, -0.9],
			hold: 1,
		}),
		glide: (t) => ({
			at: [0, 1.2, 0],
			roll: 0.4 * Math.sin(t),
			air: 1,
			sail: 1,
			gust: 1,
		}),
		comb: () => ({ comb: 1, shut: 0.7 }),
		drum: (t) => ({ drum: Math.max(0, Math.sin(t * 14)), look: [0.8, 0.1] }),
	}
	return {
		id: 'skimmer',
		name: 'Skimmer',
		group: 'world',
		actions: [
			clip('sit', 'On its haunches', 4),
			clip('coil', 'About to go', 2),
			clip('kite', 'Flying itself by the tail', 4.5),
			clip('glide', 'Gliding home', 6.3),
			clip('comb', 'Eating what its ears caught', 3),
			clip('drum', 'Again', 1.8),
		],
		build(holder) {
			const figure = skimmerFigure()
			holder.add(figure.root)
			return {
				draw: (t, action) => figure.draw({ t, ...poses[action](t) }),
				dispose: () => figure.dispose(),
			}
		},
	}
}

// The sun lizard on its stone, and what becomes of its tail.
// A statue, and it stands still while you look (stone-follower.js).
function stoneFollower() {
	const still = (id, name) => ({ ...clip(id, name, 2), poses: true })
	return {
		id: 'stone-follower',
		name: 'Stone Follower',
		group: 'world',
		actions: [still('home', 'In its corner'), still('follow', 'Behind you')],
		build(holder) {
			const figure = followerFigure()
			holder.add(figure.root)
			return {
				draw: (_, action) => figure.pose(action === 'follow'),
				dispose: () => figure.dispose(),
			}
		},
	}
}

function sunLizard() {
	return {
		id: 'sun-lizard',
		name: 'Sun lizard',
		group: 'world',
		actions: [
			clip('bask', 'In the sun', 7.5),
			clip('tail', 'A ball too close', lead + lizardTrick),
		],
		build(holder) {
			const figure = sunLizardFigure()
			holder.add(figure.root)
			return {
				draw(t, action) {
					const since = action === 'tail' ? t - lead : -1
					const { act, age, shed } = since < 0 ? { act: 'bask', age: t } : lizardAt(since)
					const pose = lizardPose(act, age, t)
					if (shed) {
						const tail = looseTail(since)
						figure.drop(tail)
						pose.wag = tail.wag
					} else figure.wear()
					figure.draw(pose)
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

const names = {
	tinaja: 'Tinaja',
	botijo: 'Botijo',
	gaban: 'Gabán',
	puffer: 'Puffer',
	snapper: 'Snapper',
	heron: 'Heron',
	salvia: 'Salvia',
}

const heroes = listedHeroes({ debug: true })

function alfil() {
	const windupAt = lead
	const throwAt = windupAt + ALFIL.windup
	const staggerAt = lead
	const fallAt = lead
	return {
		id: 'alfil',
		name: 'Alfil',
		group: 'world',
		actions: [
			clip('rest', 'Guard', 2.4),
			{
				...clip('throw', 'Throw', throwAt + ALFIL.follow + 0.45, [
					{ t: windupAt, kind: 'windup' },
					{ t: throwAt, kind: 'spit' },
				]),
				warns: [windupAt, throwAt],
			},
			clip('stagger', 'Torso hit', staggerAt + ALFIL.stagger + 0.45, [
				{ t: staggerAt, kind: 'crack' },
			]),
			clip('fall', 'Headshot', fallAt + 0.85, [{ t: fallAt, kind: 'pop' }]),
		],
		build(holder) {
			const figure = alfilFigure()
			holder.add(figure.root)
			const actor = createAlfil({ x: 0, z: 0 }, 0)
			return {
				draw(t, action) {
					actor.hurt = action === 'stagger' && t >= staggerAt
					actor.headshot = action === 'fall'
					actor.downAt = action === 'fall' && t >= fallAt ? fallAt : null
					if (action === 'throw') {
						if (t < windupAt) {
							actor.mode = 'guard'
							actor.since = 0
						} else if (t < throwAt) {
							actor.mode = 'windup'
							actor.since = windupAt
						} else {
							actor.mode = 'follow'
							actor.since = throwAt
						}
					} else if (action === 'stagger' && t >= staggerAt) {
						actor.mode = 'stagger'
						actor.since = staggerAt
					} else {
						actor.mode = 'guard'
						actor.since = 0
					}
					figure.draw(alfilPose(actor, t))
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

export const groups = [
	['world', 'World'],
	['heroes', 'Heroes'],
	['altamesa', 'Altamesa'],
]

export const subjects = [
	jar('tinaja'),
	{
		id: 'tinaja-rug',
		of: 'tinaja',
		scene: 'On her rug',
		name: 'Tinaja on her rug',
		group: 'world',
		takes: [
			{ id: 'slump', name: 'Slump' },
			{ id: 'now', name: 'Empty lob' },
		],
		actions: [clip('empty', 'Empty lob', studioWelcome.empty.end)],
		build(holder) {
			const figure = jarFigure('tinaja')
			holder.add(figure.root)
			return {
				draw: (t, action, take) => studioWelcome.empty.draw(figure, t, take),
				dispose: () => figure.dispose(),
			}
		},
	},
	joinedJars(),
	jar('botijo'),
	gaban(),
	puffer(),
	pufferShades(),
	restingPuffer(),
	pocketPuffer(),
	rosca(),
	{
		id: 'ippo',
		name: 'Ippo',
		group: 'world',
		actions: [clip('stroll', 'Sleepwalking', 6.2 / IPPO.pace)],
		build(holder) {
			const figure = ippoFigure()
			holder.add(figure.root)
			return {
				draw(t) {
					figure.draw({
						step: (t * IPPO.pace) / 0.62,
						gait: 1,
						open: 0,
						nod: 0.26 + 0.05 * Math.sin(t * 1.1),
						turn: 0,
						tilt: 0.14 * Math.sin(t * 0.8),
						let: 0,
						curl: 0,
						pricked: 0,
						flat: 0,
						breath: t,
						reach: 0,
					})
				},
				dispose: figure.dispose,
			}
		},
	},
	snapper(),
	hunting('snapper', 'Snapper hunting'),
	snapperFetching(),
	heron(),
	hunting('heron', 'Heron hunting'),
	alfil(),
	studioKing(),
	studioLasagna(),
	studioLasagnaHead(),
	ferryman(),
	copycat(),
	copycatBridge(),
	momo(),
	guacharo(),
	skimmer(),
	sunLizard(),
	studioOwl(),
	studioBell(),
	studioChair(),
	studioDoorkeeper(),
	studioSopor(),
	studioLampMoth(),
	studioTwins(),
	stoneFollower(),
	traveller(),
	...heroes.filter((h) => h.id !== 'salvia').map(hero),
	warden('manos', 'Manos'),
	warden('tinaja', 'Tinaja'),
	warden('botijo', 'Botijo'),
	warden('fornax', 'Fornax'),
	warden('barquero', 'Barquero'),
	warden('carillon', 'Carillon'),
	warden('espejo', 'Espejo'),
	warden('gnomon', 'Gnomon'),
].map((s) => ({ name: names[s.id], ...s }))
