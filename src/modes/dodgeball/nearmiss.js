import { tune } from './tune.js'

// Tracks each flying projectile's closest pass to every live opposing unit and presents one `nearMiss` impact when the pass recedes or the projectile stops flying; the hit itself never counts.

const ABOVE_LIMIT = 3 // ignore projectiles flying this far above a unit's center (m)
const HIT_SLACK = 0.1 // grounded-at-contact tolerance on top of the two collider radii (m)
const PAIR_STRIDE = 4096 // projectile id * stride + unit id → one Map key per pair

function contactDistance(projectile) {
	const ammo = projectile.kind === 'bowl' ? tune.weapons.bowlRadius : 0.06
	return tune.player.radius + ammo + HIT_SLACK
}

export function createNearMissTracker({ radius = tune.arrow.nearMiss } = {}) {
	const pending = new Map() // pair key → entry (reused from `pool`)
	const pool = []

	function take(projectile, unit) {
		const e = pool.pop() || {
			projectile: null,
			unit: null,
			min: 0,
			last: 0,
			snapshot: null,
			done: false,
		}
		e.projectile = projectile
		e.unit = unit
		e.min = Infinity
		e.last = Infinity
		e.snapshot = null
		e.done = false // presented already; the pair stays parked until the projectile leaves the radius
		return e
	}

	function drop(key, e) {
		pending.delete(key)
		e.projectile = null
		e.unit = null
		e.snapshot = null
		pool.push(e)
	}

	// Present the pass only once, and only for a live target the projectile did not actually strike.
	function emit(e, present, hit) {
		const { unit, snapshot } = e
		if (!e.done && unit.alive && !hit && snapshot && e.min < radius) {
			present({
				...snapshot,
				type: 'impact',
				outcome: 'nearMiss',
				target: { id: unit.id, team: unit.team, isHuman: unit.isHuman },
				distance: e.min,
			})
		}
		e.done = true
	}

	// A stopped projectile resting inside the contact distance of its target was a hit (or a deflect), not a whiff.
	function settle(projectile, present) {
		for (const [key, e] of pending) {
			if (e.projectile !== projectile) continue
			const p = projectile.position
			const u = e.unit.position
			const grounded = Math.hypot(p.x - u.x, p.z - u.z)
			const reach = contactDistance(projectile)
			emit(e, present, e.last < reach || grounded < reach)
			drop(key, e)
		}
	}

	function scan(projectiles, units, present) {
		for (const projectile of projectiles) {
			if (projectile.state !== 'flying') {
				if (pending.size) settle(projectile, present)
				continue
			}
			const p = projectile.position
			for (const unit of units) {
				if (!unit.alive || unit.team === projectile.ownerTeam) continue
				const u = unit.position
				const dx = p.x - u.x
				const dy = p.y - u.y
				const dz = p.z - u.z
				const d = dy > ABOVE_LIMIT ? Infinity : Math.sqrt(dx * dx + dy * dy + dz * dz)
				const key = projectile.id * PAIR_STRIDE + unit.id
				let e = pending.get(key)
				if (d < radius) {
					if (!e) {
						e = take(projectile, unit)
						pending.set(key, e)
					}
					if (!e.done && d < e.min) {
						e.min = d
						e.snapshot = projectile.snapshotImpact()
					} else if (d > e.min + 1e-3) {
						// Receding again while still flying: the closest point is behind us and it was no hit.
						emit(e, present, false)
					}
					e.last = d
				} else if (e) {
					emit(e, present, false)
					drop(key, e)
				}
			}
		}
	}

	function reset() {
		for (const [key, e] of pending) drop(key, e)
	}

	return { scan, reset }
}
