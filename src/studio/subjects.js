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
import { jarFigure } from '../modes/campaign/creatures/jar-figure.js'
import { pufferFigure } from '../modes/campaign/creatures/puffer-figure.js'
import { snapperPose } from '../modes/campaign/creatures/snapper.js'
import { snapperFigure } from '../modes/campaign/creatures/snapper-figure.js'
import { createHeron, heronPose } from '../modes/campaign/creatures/heron.js'
import { heronFigure } from '../modes/campaign/creatures/heron-figure.js'
import { createReplaySalvia } from '../modes/campaign/replay/salvia.js'

// Studio's sitters. Each one is a real game figure driven by its real pose function at
// an absolute time, so the scrubber can seek anywhere and the figure answers exactly.
// `build(holder)` → { draw(t, action), dispose() }; every action is a short clip from 0 to `end`.
// `facing` is the yaw a sitter looks along, when it is not +z.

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

function jar(id) {
	const spec = T.shooters.find((j) => j.id === id)
	const { lift, time, rest } = spec.step
	const spitAt = lead + T.windup
	const hop = rest + time
	return {
		id,
		group: 'campaign',
		actions: [
			clip('spit', 'Spit', spitAt + 1, [{ t: spitAt, kind: 'spit' }]),
			clip('hop', 'Hop', lead + hop * 2, [
				{ t: lead + hop, kind: 'arrive' },
				{ t: lead + hop * 2, kind: 'arrive' },
			]),
			clip('break', 'Break', lead + 0.9, [{ t: lead, kind: 'shatter' }]),
		],
		build(holder) {
			const figure = jarFigure(id)
			const body = new THREE.Group()
			body.scale.setScalar(spec.scale)
			body.add(figure.root)
			holder.add(body)
			return {
				draw(t, action) {
					figure.fracture.visible = action === 'break' && t >= lead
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
					} else if (action === 'hop' && t >= lead) {
						const u = (t - lead) % hop
						if (u < rest) crouch = Math.sin((u / rest) * Math.PI)
						else y = lift * Math.sin(((u - rest) / time) * Math.PI)
					}
					const { tilt, width, height } = jarPose(windup, crouch)
					figure.root.rotation.x = tilt
					figure.root.scale.set(width, height, width)
					body.position.y = y
				},
				dispose() {
					figure.dispose()
					body.removeFromParent()
				},
			}
		},
	}
}

function puffer() {
	const spitAt = lead + T.windup
	return {
		id: 'puffer',
		group: 'campaign',
		actions: [
			clip('spit', 'Spit', spitAt + 1.2, [{ t: spitAt, kind: 'spit' }]),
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

function snapper() {
	const pace = (2.6 * Math.PI) / 1.15 // stride per second at a trot
	const biteAt = lead
	return {
		id: 'snapper',
		group: 'campaign',
		actions: [
			clip('hop', 'Hop', 2.4),
			clip('bite', 'Bite', biteAt + 1.6, [{ t: biteAt + 0.43 + 0.14, kind: 'knock' }]),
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
					figure.draw(snapperPose(s, t), t)
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

function heron() {
	const pace = (1.2 * Math.PI) / 1.05
	const strikeAt = lead
	return {
		id: 'heron',
		group: 'campaign',
		actions: [
			clip('stalk', 'Stalk', 2.6),
			clip('strike', 'Strike', strikeAt + 0.84 + 1.65 + 0.48 + 0.4, [
				{ t: strikeAt + 0.84, kind: 'pin' },
			]),
			clip('fall', 'Fall', lead + 1.6, [{ t: lead, kind: 'crack' }]),
		],
		build(holder) {
			const figure = heronFigure(0)
			holder.add(figure.root)
			const bird = createHeron(0, 0, 0)
			return {
				draw(t, action) {
					bird.stride = action === 'stalk' ? t * pace : 0
					bird.attackAt = action === 'strike' ? strikeAt : null
					bird.downAt = action === 'fall' && t >= lead ? lead : null
					figure.draw(heronPose(bird, t), t)
				},
				dispose: () => figure.dispose(),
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
		group: 'campaign',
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
						if (left > 0) unit.cast = { ability: cast.ability.id, slot: cast.slot, left, total }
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
			holder.add(figure.root)
			return {
				draw(t, action) {
					if (breaks) figure.breakApart(action === 'break' ? clamp01((t - lead) / 0.6) : 0)
				},
				dispose: () => figure.dispose(),
			}
		},
	}
}

const names = {
	tinaja: 'Tinaja',
	botijo: 'Botijo',
	puffer: 'Puffer',
	snapper: 'Snapper',
	heron: 'Heron',
	salvia: 'Salvia',
}

const heroes = listedHeroes({ debug: true })

export const groups = [
	['campaign', 'Campaign'],
	['heroes', 'Heroes'],
	['altamesa', 'Altamesa'],
]

export const subjects = [
	jar('tinaja'),
	jar('botijo'),
	puffer(),
	snapper(),
	heron(),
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
