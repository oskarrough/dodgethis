import * as THREE from 'three'
import { FORWARD_LAYER, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { jarActs } from '../../../core/creatures/jar-acting.js'
import { jarFigure } from '../../../core/creatures/jar-figure.js'
import { fumble, LASTS } from '../creatures/tinaja-fumble.js'
import T from '../tune.js'
import { addSpan, addTerrace } from './arch-route.js'
import { levelRound } from './level-door.js'

// What the potter throws on her wheel she fires here: a kiln straight ahead of the gallery, where the
// road turns east to her workshop. Tinaja stands in its mouth with a ball too hot to keep hold of.
const level = 25
const y = 1.8 // the landing's deck
const door = { x: -42.3, z: -28.4, r: 1.5, spring: y + 1.9 }
const outside = { x: door.x, y, z: door.z + 3.6, yaw: 0, pitch: 0 }
// After a win you come out looking along the line of pots to the Wheel (ware-line.js).
const homeward = { x: -40.2, y, z: -26.4, yaw: 2.05, pitch: 0.2 }
const chimney = { x: door.x, z: door.z - 2.5, top: y + 6.5 }
const toss = { every: 1.5, height: 0.75 } // seconds, metres over her rim
const linger = { near: 8.5, gone: 12, time: 2 } // metres, and seconds of watching before one gets away from her
const smoke = { puffs: 9, life: 7, rise: 4.2, drift: -2.6 }
export const kilnGap = [door.x, 1.2] // in the landing's north kerb, centre and half width

export function buildKilnYard(local, collision) {
	addSpan(local, collision, {
		from: [door.x, y, -22.8],
		to: [door.x, y, -24.6],
		width: 2.4,
		kerb: 'jade',
	})
	addTerrace(local, collision, {
		cx: door.x,
		cz: -28.8,
		y,
		w: 7,
		d: 8.4,
		clay: 'porcelain',
		kerb: 'jade',
		gaps: { south: [kilnGap] },
	})
	// A round-shouldered oven behind a white arch. The stone you meet is just behind her.
	local.block('umber', door.x, door.z - 0.95, 3.6, 0.5, y - 0.3, y + 3.6)
	collision.block('umber', door.x, door.z - 1.2, 3.6, 1.1, y - 0.3, y + 3.6)
	for (const w of [local, collision]) {
		w.block('oxide', door.x, door.z - 2.65, 5, 3.3, y - 0.2, y + 3.5, 0.9)
		w.vault('jade', door.x, door.z, 4.6, 1.3, y, y + 3.95, door.r + 0.15, door.spring, {
			bevel: 0.2,
		})
		w.vault('porcelain', door.x, door.z + 0.6, 3.9, 0.3, y, y + 3.7, door.r, door.spring, {
			bevel: 0.08,
		})
		w.block('oxide', chimney.x, chimney.z, 1.1, 1.1, y + 4.6, chimney.top - 0.3, 0.12)
		w.block('porcelain', chimney.x, chimney.z, 1.35, 1.35, chimney.top - 0.32, chimney.top, 0.08)
	}
	local.dome('oxide', door.x, door.z - 2.5, y + 3.25, 2.05)
	collision.block('oxide', door.x, door.z - 2.5, 3.2, 3, y + 3.4, y + 4.9)
	// Split logs, stacked dry against the wall.
	for (const [i, dz] of [0, 0.44, 0.88, 0.22, 0.66].entries())
		local.block(
			'umber',
			door.x + 2.9,
			door.z - 2.9 + dz,
			0.7,
			0.4,
			y + (i > 2 ? 0.36 : 0),
			y + (i > 2 ? 0.76 : 0.4),
			0.18,
		)
	collision.block('umber', door.x + 2.9, door.z - 2.46, 0.7, 1.3, y, y + 0.76)
}

export function kilnDoor(scene, signal, memory, cleared) {
	const id = `island-level-${level}`
	const owned = []
	const keep = (o) => (owned.push(o), o)
	const { scale, mouth } = T.shooters.find((s) => s.id === 'tinaja')
	const her = keep(jarFigure('tinaja'))
	her.fracture.visible = false
	her.root.position.set(door.x, y, door.z - 0.2)
	her.root.rotation.order = 'YXZ'
	const fire = new THREE.Mesh(
		keep(new THREE.PlaneGeometry(3.3, 3.6)),
		keep(makeStyleMaterial('gabanBand', { flat: true })),
	)
	fire.position.set(door.x, y + 1.8, door.z - 0.66)
	const ball = new THREE.Mesh(
		keep(new THREE.IcosahedronGeometry(T.ballRadius * 1.25, 2)),
		keep(makeStyleMaterial('portalSpicy')),
	)
	glows(ball, '#ff9a3c')
	const gold = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.05, 0.32) }))
	const iron = keep(new THREE.MeshBasicMaterial({ color: '#362d47' }))
	const lamp = new THREE.Mesh(keep(new THREE.SphereGeometry(0.24, 16, 12)), iron)
	lamp.layers.set(FORWARD_LAYER)
	lamp.position.set(door.x, y + 3.98, door.z + 0.72)
	const puff = keep(new THREE.IcosahedronGeometry(1, 1))
	const cream = keep(makeStyleMaterial('cream', { flat: true }))
	const puffs = Array.from({ length: smoke.puffs }, () => new THREE.Mesh(puff, cream))
	scene.add(her.root, fire, ball, lamp, ...puffs)
	signal.addEventListener(
		'abort',
		() => {
			ball.clear()
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)
	let t = 0
	let watched = 0 // seconds you have stood and looked at her, or Infinity once you have had your show
	let slip = null // seconds into it
	const watching = ({ x, z, yaw, held }, away) =>
		away < linger.near &&
		held !== null &&
		(door.x - x) * -Math.sin(yaw) + (door.z - z) * -Math.cos(yaw) > 0.8 * away
	return {
		id,
		level,
		way: { x: door.x, y, z: door.z, yaw: 0 },
		tell() {},
		draw(dt, player) {
			lamp.material = cleared.has(id) ? gold : iron
			const away = Math.hypot(player.x - door.x, player.z - door.z)
			// The smoke shows from Heltborg's side of the road; she needn't.
			const smoking = away < 70
			for (const mesh of puffs) mesh.visible = smoking
			const seen = away < 38
			her.root.visible = ball.visible = seen
			if (!smoking) return
			t += dt
			for (const [i, mesh] of puffs.entries()) {
				const k = (t / smoke.life + i / smoke.puffs) % 1
				mesh.position.set(
					chimney.x + smoke.drift * k * k + 0.12 * Math.sin(5 * k + i),
					chimney.top + smoke.rise * k,
					chimney.z,
				)
				mesh.scale.setScalar((0.16 + 0.42 * k) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * k)))
			}
			if (!seen) return
			if (away > linger.gone) watched = 0
			else if (watching(player, away)) watched += dt
			if (slip !== null) slip = slip + dt < LASTS ? slip + dt : null
			// Up it goes, down it comes, and it burns her every time.
			const u = (t % toss.every) / toss.every
			if (watched >= linger.time && watched < Infinity && u * toss.every < dt) {
				watched = Infinity
				slip = u * toss.every
			}
			const idle = jarActs.tinaja({ t, windup: 0 })
			const show = slip === null ? null : fumble(slip, idle)
			const [across, over] = show?.ball ?? [0, toss.height * 4 * u * (1 - u)]
			const ouch = show ? 0 : Math.max(0, 1 - Math.min(u, 1 - u) / 0.12)
			ball.position.set(door.x + across, y + mouth + 0.1 + over, door.z - 0.2)
			her.root.position.x = door.x + (show?.x ?? 0)
			her.root.scale.set(
				scale * (1 + 0.1 * ouch),
				scale * (1 - 0.12 * ouch),
				scale * (1 + 0.1 * ouch),
			)
			her.root.rotation.y = Math.atan2(player.x - door.x, player.z - door.z + 0.2) * 0.6
			her.act(show?.pose ?? idle)
		},
		cross(p) {
			if (
				p.grounded &&
				Math.abs(p.y - y) < 0.45 &&
				Math.abs(p.x - door.x) < door.r - 0.25 &&
				p.z < door.z + 1.35 &&
				p.z > door.z - 0.6
			)
				return 'enter'
		},
		// Walk in on her and the show is over. Come out again and she may have another accident.
		enter() {
			slip = null
			watched = 0
		},
		round: levelRound(level, {
			cleared,
			memory,
			back: (won) => (won ? homeward : outside),
		}),
	}
}
