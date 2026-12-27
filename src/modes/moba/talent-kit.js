import { tune } from './tune.js'

// Small verbs the talent trees share (heroes/<id>/<id>-talents.js). Nothing here touches the page.

// Which cooldown slot holds an ability for this hero: 0 for slot1, -1 when it isn't in the kit.
export const slotOf = (hero, abilityId) =>
	Object.values(hero.definition.abilities).findIndex((ability) => ability?.id === abilityId)

export const svg = (body) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`

export function quicken(hero, abilityId, ticks) {
	const slot = slotOf(hero, abilityId)
	if (slot >= 0) hero.cd[slot] = Math.max(0, hero.cd[slot] - ticks)
}

export function ready(hero, abilityId) {
	const slot = slotOf(hero, abilityId)
	if (slot >= 0) hero.cd[slot] = 0
	return slot >= 0
}

// A hit event from the hero's own basic attack, or from one of its abilities. A talent's own
// strikes don't count, so they never set each other off.
export const ownPrimary = (event, hero) =>
	event.source === hero && event.shot?.slot === 'primary' && !event.shot.talent
export const ownShot = (event, hero, abilityId) =>
	event.source === hero && event.shot?.ability === abilityId && !event.shot.talent

export function nth(state, n) {
	state.count = ((state.count ?? 0) + 1) % n
	return state.count === 0
}

export const slow = (sim, hero, unit, key, numbers) =>
	sim.apply(unit, key, { source: hero.id, mag: 1 - numbers.slow, duration: numbers.duration })

// Put the hero `margin` ahead of everyone on a foe's threat table, if it keeps one.
export function taunt(sim, hero, unit, margin) {
	const threat = unit?.threat
	if (!threat) return
	const top = Math.max(0, ...Object.values(threat))
	sim.dungeon?.addThreat(hero.id, top - (threat[hero.id] ?? 0) + margin, unit)
}

// An amount at the hero's level, grown as ability damage grows.
export const scaled = (hero, amount) => amount * (1 + tune.levels.growth * ((hero.level ?? 1) - 1))

// Foes whose edge is within `radius` of a point, as targeting.js lists them ({ unit, id, x, z, radius, hero }).
export const foesNear = (sim, hero, point, radius) =>
	sim
		.enemiesOf(hero.team)
		.filter((e) => !e.unit.dead && Math.hypot(e.x - point.x, e.z - point.z) <= radius + e.radius)

// Strike one foe from a talent as the hero's own ability would.
export function strike(
	sim,
	hero,
	foe,
	{ ability, slot, damage, from = hero.body.position, ...extra },
) {
	const dx = foe.x - from.x
	const dz = foe.z - from.z
	const length = Math.hypot(dx, dz) || 1
	sim.hit(
		{
			owner: hero.id,
			team: hero.team,
			ability,
			slot,
			damage,
			dx: dx / length,
			dz: dz / length,
			isAbility: true,
			from: { x: from.x, z: from.z },
			...extra,
		},
		foe,
		{ x: foe.x, z: foe.z },
	)
}

// Push a unit `distance` straight away from a point over `time`.
export function shove(sim, unit, from, distance, time) {
	const p = unit.body.position
	const dx = p.x - from.x
	const dz = p.z - from.z
	const length = Math.hypot(dx, dz) || 1
	return sim.displace(
		unit,
		{ x: p.x + (dx / length) * distance, z: p.z + (dz / length) * distance },
		time,
		{},
	)
}

// An active status of `key` on a unit, optionally from one source.
export const statusOn = (unit, key, tick, source = null) =>
	(unit.statuses ?? []).find(
		(status) =>
			status.key === key &&
			!status.removed &&
			(source == null || status.src === source) &&
			(status.until == null || status.until > tick),
	)
