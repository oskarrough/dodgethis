import * as THREE from 'three'
import { createPlayer } from './unit.js'
import { createProjectile } from './projectile.js'
import { validateRoster } from '../../core/roster.js'
import { createSnapshotBuffer } from '../../core/snapshot-buffer.js'
import { spawnPoint } from './arena.js'

const MAX_PROJECTILES = 1000
const vector = (v) => ({ x: v.x, y: v.y, z: v.z })
const numericId = (id) => Number.isSafeInteger(id) && id >= 0
const finite = (n, limit = 10000) => Number.isFinite(n) && Math.abs(n) <= limit
const validVector = (v) => !!v && finite(v.x) && finite(v.y) && finite(v.z)
const validQuaternion = (q) =>
	!!q &&
	validVector(q) &&
	finite(q.w) &&
	Math.abs(q.x ** 2 + q.y ** 2 + q.z ** 2 + q.w ** 2 - 1) < 0.001

const safeInt = (n) => Number.isSafeInteger(n) && n >= 0
const courtPoint = (p) =>
	p && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.x) <= 100 && Math.abs(p.z) <= 100
const identity = (value) =>
	value &&
	safeInt(value.id) &&
	['A', 'B'].includes(value.team) &&
	typeof value.isHuman === 'boolean'

// A gameplay fact a replica may present: known type, finite points, and the unit identities it names.
export function validFact(event) {
	if (
		!event ||
		!['shot', 'pickup', 'dash', 'land', 'impact', 'fall'].includes(event.type) ||
		!courtPoint(event.point) ||
		!Number.isFinite(event.point.y)
	)
		return false
	if (['shot', 'pickup', 'dash', 'land', 'impact'].includes(event.type) && !identity(event.source))
		return false
	if (
		event.type !== 'pickup' &&
		(!courtPoint(event.direction) || !Number.isFinite(event.direction.y))
	)
		return false
	if (event.outcome === 'eliminated' && !identity(event.target)) return false
	return true
}

// Dead players already removed their bodies. Never touch those Rapier handles.
export function snapshotRound(round) {
	return {
		units: round.units.map((unit) => ({
			id: unit.id,
			participant: { ...unit.participant },
			position: vector(unit.alive && unit.body ? unit.body.translation() : unit.position),
			aim: vector(unit.aim),
			yaw: unit.yaw,
			alive: unit.alive,
			velocity: unit.alive ? vector(unit.velocity) : { x: 0, y: 0, z: 0 },
			grounded: unit.grounded,
			dashTime: unit.dashTime,
			dashCooldown: unit.dashCooldown,
			dashDirection: unit.dashDirection,
			dashing: unit.dashing,
			dashReady: unit.dashReady,
			windup: unit.windup ?? 0,
			weapon: unit.weapon ?? 'bow',
			heldArrow: unit.heldArrow?.id ?? null,
		})),
		arrows: round.projectiles.map((projectile) => projectile.snapshot()),
	}
}

export function createReplicaRound(ctx, { roster, localParticipantId }) {
	const participants = validateRoster(roster)
	if (!participants.some((p) => p.id === localParticipantId && p.controller === 'human'))
		throw new Error('localParticipantId must identify a human in the roster')
	const counts = { A: 0, B: 0 },
		indices = { A: 0, B: 0 }
	for (const p of participants) counts[p.team]++
	// Same meshes and spawn slots, deliberately no world/Rapier services at all.
	const units = participants.map((participant) =>
		createPlayer(ctx.scene, null, null, {
			participant,
			replica: true,
			position: spawnPoint(participant.team, indices[participant.team]++, counts[participant.team]),
			role: participant.team === 'A' ? 'teamA' : 'teamB',
		}),
	)
	const byParticipant = new Map(units.map((unit) => [unit.participantId, unit]))
	const localPlayer = byParticipant.get(localParticipantId)
	const projectiles = []
	const byProjectile = new Map()
	const buffer = createSnapshotBuffer({ delay: 0.08, size: 6 })
	let initialized = false
	let disposed = false
	const position = new THREE.Vector3()
	const aim = new THREE.Vector3()
	const quaternion = new THREE.Quaternion()
	const targetQuaternion = new THREE.Quaternion()

	function valid(snapshot) {
		if (
			!snapshot ||
			!Array.isArray(snapshot.units) ||
			snapshot.units.length !== units.length ||
			!Array.isArray(snapshot.arrows) ||
			snapshot.arrows.length > MAX_PROJECTILES
		)
			return false
		const seenParticipants = new Set(),
			seenUnits = new Map(),
			held = new Set()
		for (const state of snapshot.units) {
			const unit = byParticipant.get(state?.participant?.id)
			if (
				!unit ||
				seenParticipants.has(unit.participantId) ||
				!numericId(state.id) ||
				seenUnits.has(state.id)
			)
				return false
			const p = state.participant
			if (p.team !== unit.team || p.controller !== unit.controller) return false
			if (initialized && (unit.id !== state.id || (!unit.alive && state.alive))) return false
			if (
				!validVector(state.position) ||
				!validVector(state.aim) ||
				!validVector(state.velocity) ||
				!validVector(state.dashDirection) ||
				!finite(state.yaw)
			)
				return false
			if (
				typeof state.alive !== 'boolean' ||
				typeof state.grounded !== 'boolean' ||
				!finite(state.dashTime, 60) ||
				state.dashTime < 0 ||
				!finite(state.dashCooldown, 60) ||
				state.dashCooldown < 0
			)
				return false
			if (state.dashing !== state.dashTime > 0 || state.dashReady !== (state.dashCooldown === 0))
				return false
			if (!finite(state.windup, 1) || state.windup < 0 || !['bow', 'bowl'].includes(state.weapon))
				return false
			if (state.heldArrow !== null) {
				if (!state.alive || !numericId(state.heldArrow) || held.has(state.heldArrow)) return false
				held.add(state.heldArrow)
			}
			seenParticipants.add(unit.participantId)
			seenUnits.set(state.id, state)
		}
		const seenProjectiles = new Set()
		for (const projectile of snapshot.arrows) {
			if (!projectile || !numericId(projectile.id) || seenProjectiles.has(projectile.id))
				return false
			if (
				!['held', 'flying', 'grounded'].includes(projectile.state) ||
				!['arrow', 'bowl'].includes(projectile.kind) ||
				typeof projectile.perfect !== 'boolean'
			)
				return false
			if (projectile.state !== 'flying' && projectile.kind !== 'arrow') return false
			if (
				!validVector(projectile.position) ||
				!validQuaternion(projectile.quaternion) ||
				!validVector(projectile.velocity)
			)
				return false
			if (![null, 'A', 'B'].includes(projectile.ownerTeam)) return false
			if (projectile.source !== null) {
				const source = seenUnits.get(projectile.source?.id)
				if (
					!source ||
					projectile.source.team !== source.participant.team ||
					projectile.ownerTeam !== projectile.source.team ||
					projectile.source.isHuman !== (source.participant.controller === 'human')
				)
					return false
			} else if (projectile.ownerTeam !== null || projectile.state === 'flying') return false
			if ((projectile.state === 'held') !== held.has(projectile.id)) return false
			seenProjectiles.add(projectile.id)
		}
		for (const id of held) if (!seenProjectiles.has(id)) return false
		// A round's scarce pool can grow (infinite-ammo fixtures) but never loses ids.
		for (const projectile of projectiles) if (!seenProjectiles.has(projectile.id)) return false
		return true
	}

	function push(snapshot, nowSeconds) {
		if (disposed || !buffer.accepts(nowSeconds)) return false
		let copy
		try {
			copy = structuredClone(snapshot)
		} catch {
			return false
		}
		if (!valid(copy)) return false
		// No scene/entity mutations above this point: invalid packets are atomic no-ops.
		for (const state of copy.arrows) {
			let projectile = byProjectile.get(state.id)
			if (!projectile) {
				projectile = createProjectile(ctx.scene, null, null, { replica: true, id: state.id })
				byProjectile.set(state.id, projectile)
				projectiles.push(projectile)
			}
			projectile.applyReplicaState(state)
		}
		for (const state of copy.units) {
			const unit = byParticipant.get(state.participant.id)
			unit.id = state.id
			if (!initialized || !state.alive) {
				unit.place(state.position.x, state.position.y, state.position.z)
				unit.mesh.rotation.y = state.yaw
			}
			if (!initialized || unit !== localPlayer) unit.aim.copy(state.aim)
			unit.applyReplicaState(state)
			unit.heldArrow = byProjectile.get(state.heldArrow) ?? null
		}
		buffer.push(nowSeconds, {
			units: new Map(copy.units.map((unit) => [unit.id, unit])),
			projectiles: new Map(copy.arrows.map((projectile) => [projectile.id, projectile])),
		})
		initialized = true
		return true
	}

	function lateUpdate(nowSeconds) {
		const sample = !disposed && buffer.sample(nowSeconds)
		if (!sample) return
		const { before, after, blend, latest } = sample
		for (const unit of units) {
			if (!unit.alive) continue // death presentation owns its detached visual
			const a = before.units.get(unit.id),
				b = after.units.get(unit.id)
			unit.mesh.position.copy(a.position).lerp(b.position, blend)
			const angle = b.yaw - a.yaw
			unit.mesh.rotation.y = a.yaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * blend
			if (unit !== localPlayer) {
				aim.copy(a.aim).lerp(b.aim, blend)
				unit.aim.copy(aim.lengthSq() > 1e-6 ? aim.normalize() : b.aim)
			}
		}
		for (const projectile of projectiles) {
			const state = latest.projectiles.get(projectile.id)
			const a = before.projectiles.get(projectile.id),
				b = after.projectiles.get(projectile.id)
			// State changes snap: a newly grounded bowl must not remain visibly flying.
			const continuous =
				a &&
				b &&
				[a, b].every(
					(sample) =>
						sample.state === state.state &&
						sample.kind === state.kind &&
						sample.source?.id === state.source?.id,
				)
			if (continuous) {
				position.copy(a.position).lerp(b.position, blend)
				quaternion.copy(a.quaternion).slerp(targetQuaternion.copy(b.quaternion), blend)
				projectile.setReplicaPose(position, quaternion)
			} else projectile.setReplicaPose(state.position, state.quaternion)
		}
		for (const unit of units) {
			if (unit.alive && unit.heldArrow) unit.heldArrow.setHeldPose(unit.handPosition(), unit.aim)
		}
	}

	function dispose() {
		if (disposed) return
		disposed = true
		for (const unit of units) unit.dispose()
		for (const projectile of projectiles) projectile.dispose()
		units.length = 0
		projectiles.length = 0
		byParticipant.clear()
		byProjectile.clear()
		buffer.clear()
	}

	return {
		units,
		projectiles,
		arrows: projectiles, // game.round.arrows, as on the host.
		brains: [],
		roster: participants,
		localPlayer,
		human: localPlayer,
		localParticipantId,
		push,
		lateUpdate,
		dispose,
	}
}
