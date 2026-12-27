import * as THREE from 'three'
import { tune } from '../../tune.js'
import { createEncounterStage } from '../encounter-stage.js'

// The hands as rings on the sand that fill grey while held and burn blue while lit, the door's
// posts until it opens, the Tiestos' pots, and each shard: a red ring where it will land and the
// shard itself on its arc.
export function view(scene) {
	const g = () => tune.encounters.manos
	const v = () => g().view
	const stage = createEncounterStage(scene, 'manos')
	const { root } = stage
	const ink = stage.material('ink')
	const light = stage.material('teamA')
	const clay = stage.material('teamB')
	const stone = stage.material('scenery')
	const flat = (m, x, z) => {
		stage.flat(m).position.set(x, stage.floorY(), z)
		return m
	}
	let built = null
	let released = false
	let lastTick = -1
	function build(fight, spot) {
		const r = g().radius
		const hands = fight.hands.map((hand) => {
			flat(stage.mesh(stage.band(r), ink), hand.x, hand.z)
			const fill = flat(
				stage.mesh(new THREE.CircleGeometry(r - v().rim, v().segments), stone),
				hand.x,
				hand.z,
			)
			return { hand, fill }
		})
		const door = g().door.posts.map((z) => {
			const post = stage.mesh(
				new THREE.CylinderGeometry(g().door.radius, g().door.radius, g().door.height, v().segments),
				stone,
			)
			post.position.set(spot.x + g().door.x, g().door.height / 2, spot.z + z)
			return post
		})
		for (const pot of fight.tiestos)
			stage
				.mesh(new THREE.CylinderGeometry(v().potTop, v().pot, v().potHeight, v().segments), clay)
				.position.set(pot.x, v().potHeight / 2, pot.z)
		const shardGeometry = new THREE.SphereGeometry(v().shard, v().shardSegments, v().shardSegments)
		const warnGeometry = stage.band(g().splash)
		stage.own(shardGeometry)
		stage.own(warnGeometry)
		return { hands, door, shards: new Map(), shardGeometry, warnGeometry }
	}
	return {
		get markerPosition() {
			return null
		},
		present(fact) {
			if (fact.type === 'encounter' && fact.id === 'manos') released = fact.result === 'killed'
		},
		update(sim, blend) {
			const fight = stage.fight(sim)
			if (!fight) return
			if (sim.tick < lastTick) released = false
			lastTick = sim.tick
			const cleared = fight.killed || released
			built ??= build(fight, fight.spot)
			const t = sim.tick + blend
			for (const { hand, fill } of built.hands) {
				const share = cleared || t < hand.litUntil ? 1 : hand.fill
				fill.scale.setScalar(Math.max(0.001, share))
				fill.material = !cleared && t < hand.litUntil ? light : stone
			}
			for (const post of built.door) post.visible = !fight.state.open && !cleared
			const live = new Set()
			for (const shard of fight.state.shards) {
				live.add(shard.id)
				let drawn = built.shards.get(shard.id)
				if (!drawn) {
					const from = fight.tiestos.find((p) => p.id === shard.from)
					drawn = {
						from,
						warn: flat(new THREE.Mesh(built.warnGeometry, clay), shard.x, shard.z),
						shard: new THREE.Mesh(built.shardGeometry, clay),
					}
					root.add(drawn.warn, drawn.shard)
					built.shards.set(shard.id, drawn)
				}
				const k = Math.min(1, (t - shard.thrown) / (shard.lands - shard.thrown))
				drawn.shard.position.set(
					drawn.from.x + (shard.x - drawn.from.x) * k,
					v().potHeight + Math.sin(k * Math.PI) * v().arc,
					drawn.from.z + (shard.z - drawn.from.z) * k,
				)
			}
			for (const [id, drawn] of built.shards)
				if (!live.has(id)) {
					root.remove(drawn.warn, drawn.shard)
					built.shards.delete(id)
				}
		},
		dispose() {
			stage.dispose()
		},
	}
}
