import * as THREE from 'three'
import { jarFigure } from '../../../core/creatures/jar-figure.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { recoil } from '../creatures/blow.js'
import { rebound, touch } from '../creatures/jar-pipe.js'
import { bump, clamp, easeOver } from '../creatures/motion.js'
import { createSnappers, snapperHeight, snapperPose, snapperRadius } from '../creatures/snapper.js'
import { snapperFigure } from '../creatures/snapper-figure.js'
import { weighed } from '../creatures/snapper-weight.js'
import { facing } from '../creatures/weight.js'
import { still, throwOf, yourBall } from '../creatures/your-throw.js'
import { createFloorsView } from '../floors-view.js'
import { playSound } from '../sound-uses.js'
import T from '../tune.js'
import { mirrorWorld } from './architecture.js'
import { moved } from './land-plan.js'

// A little copy of the far end of the yard. The Snapper has shut his teeth on air
// long before he reaches the pedestal. On plain paving he would stop well short.
const shelf = { x: -62.95, z: 40.78 }
const scale = 0.66
const home = { x: 4.65, z: 0 }
const pedestal = { x: -3.55, z: 0, halfX: 0.8, halfZ: 0.8, height: 1.8 }
const ledge = 0.38
const { sin, cos, PI, hypot } = Math

export function buildShelf(local, collision, y) {
	const w = mirrorWorld(local, collision)
	const { x, z } = shelf
	const top = y + ledge
	w.block('lagoon', x, z, 8.94, 1.76, y - 0.8, top - 0.13, 0.07)
	w.block('porcelain', x, z, 8.98, 1.82, top - 0.14, top, 0.04)
	const foot = x + scale * pedestal.x
	const width = 2 * scale * pedestal.halfX
	const cap = top + scale * pedestal.height
	w.block('porcelain', foot, z, width, width, top, cap - 0.14, 0.05)
	w.block('celadon', foot, z, width + 0.1, width + 0.1, cap - 0.14, cap, 0.04)
	for (const side of [-1, 1]) {
		w.block('lagoon', x + side * 4.24, z, 0.48, 1.8, top, y + 3.98, 0.06)
	}
	for (const bay of [-1, 0, 1])
		w.vault('celadon', x + bay * 2.92, z + 0.78, 2.92, 0.4, top, y + 3.98, 1.2, y + 2.52, {
			rise: 1.2,
		})
	w.block('porcelain', x, z + 0.78, 8.95, 0.55, y + 3.98, y + 4.18, 0.05)
	// Keep the south wall's walking limit. Only a ball fits through to the players.
	collision.geometry.stonework.push({
		x,
		z,
		halfX: 4,
		halfZ: 0.88,
		bottom: top,
		height: y + 3.98,
		ballsPass: true,
	})
}

// The spout stays pointed out at the gallery until his second wobble. Then he
// turns to see who did it, just as the culprit is making his way back.
function balance(jar, age) {
	const lean =
		0.71 * bump(age / 0.74) ** 0.58 -
		0.39 * bump((age - 0.74) / 0.38) +
		0.17 * bump((age - 1.12) / 0.23) -
		0.07 * bump((age - 1.35) / 0.15)
	const stare = easeOver(age, 0, 0.08) * (1 - easeOver(age, 1.25, 0.2))
	const look = easeOver(age, 1.3, 0.35) * (1 - easeOver(age, 3.05, 0.55))
	const yaw = PI - 0.13 - 0.94 * look
	jar.root.rotation.y = yaw
	jar.act({
		lean,
		toward: -PI / 2 - yaw,
		bail: 0.34 * Math.abs(lean) + 0.14 * bump((age - 1.5) / 0.22),
		loose: 0,
		stretch: -0.09 * bump(age / 0.15) + 0.07 * bump((age - 1.48) / 0.48),
		open: 1 + 1.85 * stare,
		pupil: stare,
		x: -stare,
		y: -0.7 * stare,
		bend: -0.22 * look,
	})
}

// The two furrows behind his heels linger just long enough to see where he came from.
function wake(stage, keep, size) {
	const streak = keep(new THREE.SphereGeometry(1, 10, 6))
	const foam = keep(new THREE.MeshBasicMaterial({ color: '#cbfff4' }))
	const trails = [-1, 1].map((side) => {
		const line = new THREE.Mesh(streak, foam)
		line.layers.set(FORWARD_LAYER)
		line.rotation.y = side * 0.09
		stage.add(line)
		return line
	})
	// The first lurch spills a mouthful out of the spout.
	const drops = Array.from({ length: 5 }, () => {
		const drop = new THREE.Mesh(streak, foam)
		drop.layers.set(FORWARD_LAYER)
		stage.add(drop)
		return drop
	})
	return (from, to, age, spill) => {
		for (const [i, drop] of drops.entries()) {
			const t = spill - i * 0.015
			drop.visible = t > 0 && t < 0.86
			if (!drop.visible) continue
			drop.position.set(
				pedestal.x - T.spout.x * size + (i * 1.72 - 4.1) * t,
				pedestal.height + T.spout.y * size + (6.2 - Math.abs(i - 2)) * t - 10.5 * t * t,
				-T.spout.z * size - t,
			)
			drop.rotation.z = Math.atan2(4.1 - i * 1.72, 6.2 - Math.abs(i - 2) - 21 * t)
			drop.scale.set(0.06, 0.14, 0.06).multiplyScalar(1 - easeOver(t, 0.48, 0.38))
		}

		const length = clamp(from - to, 0, 3.9) * (1 - easeOver(age, 0, 0.46))
		for (const line of trails) {
			line.visible = length > 0.01
			line.position.set(
				to + length / 2,
				0.12,
				-Math.sign(line.rotation.y) * (0.32 + length * 0.045),
			)
			line.scale.set(length / 2, 0.024, 0.06)
		}
	}
}

export function shelfPlay(scene, keep, y, shift, navigation) {
	const { x, z } = moved(shelf, shift)
	const ground = y + ledge
	const stage = new THREE.Group()
	stage.position.set(x, ground, z)
	stage.scale.setScalar(scale)
	scene.add(stage)
	const jar = keep(jarFigure('botijo'))
	const snapper = keep(snapperFigure())
	const size = T.shooters.find((s) => s.id === 'botijo').scale
	jar.root.scale.setScalar(size)
	jar.root.position.set(pedestal.x, pedestal.height, 0)
	stage.add(jar.root, snapper.root)
	const glaze = { kind: 'glaze', x, y: ground, z, halfX: 3.87, halfZ: 0.79, round: 0.42 }
	createFloorsView(scene, keep, [glaze])

	const water = wake(stage, keep, size)
	let time = 0,
		skidFrom = 0,
		impactAt = -Infinity,
		wobbleAt = -Infinity,
		rest = 0.4,
		touched,
		listener
	const sound = (id, at, gain) => {
		const dx = x + scale * at.x - listener.x,
			dz = z - listener.z
		const distance = hypot(dx, dz)
		if (distance > 12) return
		const pan = clamp(
			(dx * cos(listener.yaw) - dz * sin(listener.yaw)) / Math.max(1, distance),
			-0.9,
			0.9,
		)
		playSound(id, {
			spatial: { pan, gain: gain * (1 - easeOver(distance, 6, 6)) },
			rate: 1.15,
		})
	}
	// His quarry is a place three paces ahead of him. Nobody on the walk
	// can be bitten, even standing with their nose against the shelf.
	const pack = createSnappers([home], { x: home.x - 3, y: 0, z: 0 }, [pedestal], [], {
		navigation,
		floors: { at: () => glaze.kind },
		touches: () => null,
		supported: () => true,
		calm: () => rest > 0,
		goal: (s) => (s.x < home.x - 0.01 ? home : s),
		emit(kind, at) {
			if (kind === 'footing') {
				skidFrom = at.x
				sound('floor.glaze', at, 0.52)
			}
		},
		struck(s) {
			impactAt = wobbleAt = s.dizzyAt = time
			s.wakesAt = time + 1.3
			rest = 2.3
			sound('snapper.stone', s, 0.55)
		},
	})
	const [s] = pack.snappers
	return (elapsed, player, sim) => {
		const dt = Math.min(elapsed, 1 / 30) // same as the walk and the ball
		const distance = hypot(x - player.x, y - player.y, z - player.z)
		stage.visible = distance < 22
		if (!stage.visible || !dt) return
		listener = player
		const watching =
			distance < 8 &&
			player.z < z &&
			(player.x - x) * sin(player.yaw) + (player.z - z) * cos(player.yaw) > 0.5 * distance
		for (let left = dt; left > 0;) {
			const step = Math.min(left, 1 / 90)
			left -= step
			time += step
			if (s.x >= home.x - 0.01 && watching) rest -= step
			pack.step(time, step)
		}
		water(skidFrom, s.x, s.sliding ? 0 : time - impactAt, time - wobbleAt)
		snapper.root.position.x = s.x
		snapper.root.rotation.y = facing(s)
		const pose = weighed(recoil(snapperPose(s, time), s, time), s, time)
		if (s.dizzyAt != null) pose.turn = -0.85
		snapper.draw(pose, time)
		balance(jar, time - wobbleAt)

		const ball = yourBall(sim.balls)
		if (!ball || still(touched, ball)) return
		for (const [actor, base, radius, height] of [
			[s, 0, snapperRadius, snapperHeight],
			[pedestal, pedestal.height, 0.78 * size, jar.mouth * size],
		]) {
			const body = {
				x: x + scale * actor.x,
				z,
				ground: ground + scale * base,
				lip: ground + scale * (base + height),
				r: radius * scale,
			}
			const hit = touch(ball, body, dt)
			if (!hit) continue
			touched = throwOf(ball)
			rebound(ball, body, hit, sim.t)
			if (actor === s) {
				s.blow = { t: time, x: s.x, z: 0, push: { x: 0, z: 1 }, square: 1 }
				rest = Math.min(rest, 0.28)
				sound('snapper.hit', s, 0.65)
			} else {
				wobbleAt = time
				sound('jar.crack', pedestal, 0.34)
			}
			break
		}
	}
}
