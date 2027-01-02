import * as THREE from 'three'
import { glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { catalogue } from '../catalogue.js'
import { easeOver } from '../creatures/motion.js'
import { createWheel } from '../wheel.js'
import { addWheel } from '../wheel-view.js'
import { addTerrace, makeSegment } from './arch-route.js'
import { mirrorWorld } from './architecture.js'
import { potClay } from './wheel-clay.js'
import { buildWareMast, wareLine } from './ware-line.js'
import { crown, lodger, paintedClay, tall, throwPot } from './wheel-pot.js'

const level = 18
const { encounter, island: id } = catalogue.get(level)

// The Wheel's home: a terrace west of the last turn before the potter's workshop. A pot as tall as
// a doorway goes round on it. Come near and it slows, and stops with its doorway to the path.
const wheelGap = [-20.2, 1.3] // the opening in the kerbs, centre and half width
const y = 1.8 // the path's own deck
const door = 90 // the bearing of the doorway: east, to the path
const pot = {
	x: -47.6,
	z: wheelGap[0],
	r: 2.35,
	rate: 1, // so that its clock is its angle
	ring: 1.6,
	thick: 0.36,
	height: 2.7,
	sill: 0.9,
	lintel: 1.92,
	windows: [
		{ at: door, wide: 62, sill: 0 },
		{ at: door + 120, wide: 42 },
		{ at: door + 240, wide: 42 },
	],
}
// You step out facing the path, or after a win facing the pot, to see what became of it.
const outside = { x: -44.4, y, z: pot.z, yaw: -Math.PI / 2, pitch: 0 }
const admiring = { ...outside, yaw: Math.PI / 2 }
const spin = 0.7 // radians a second with nobody by
const heed = { near: 6.5, far: 12 } // metres: still by the first, at full speed beyond the second

export function buildWheelTerrace(collision) {
	// The stone never turns. By the time you can touch the pot, its doorway has come round to match.
	// It is only for you: a ball meets the round clay as it is drawn (wheel-clay.js).
	for (const { x, z, r, bottom, height } of createWheel(pot).solids)
		collision.geometry.stonework.push({
			ballsPass: true,
			x,
			z,
			r,
			halfX: r,
			halfZ: r,
			bottom: bottom + y,
			height: height + y,
		})
	return makeSegment('wheel', (local) => {
		addTerrace(local, collision, {
			cx: -47.2,
			cz: pot.z,
			y,
			w: 6.4,
			d: 6.4,
			clay: 'porcelain',
			kerb: 'jade',
			gaps: { east: [wheelGap] },
		})
		buildWareMast(mirrorWorld(local, collision))
	})
}

export function wheelDoor(scene, signal, memory, pots, cleared, chime) {
	let won = memory[id] ?? false
	let angle = 0
	const owned = []
	const keep = (o) => (owned.push(o), o)
	const root = new THREE.Group()
	root.position.y = y
	scene.add(root)
	// Raw clay until you win. Then somebody has fired it, and it stands there in its glaze.
	const raw = new THREE.Group()
	const fired = new THREE.Group()
	root.add(raw, fired)
	// Only the drawing has a belly and a neck. The stone stays the plain ring it was.
	const thrown = { ...pot, height: tall, bend: throwPot }
	const turns = [
		// Lamplight on the inside of it, while there is somebody in.
		addWheel(raw, keep, { ...thrown, coat: paintedClay('terracotta', 'cream', 'ink', 'ammo') }),
		addWheel(fired, keep, { ...thrown, coat: paintedClay('seaTeal', 'cream', 'ink', 'seaTeal') }),
	]
	const jar = keep(lodger(root, { ...pot, y }))
	const kilnLit = () => cleared.has('island-level-25')
	const ware = wareLine(scene, keep, kilnLit, chime)
	const clay = potClay({ ...thrown, y }, jar.body)
	pots.push(clay)
	// A lamp in the middle of it shines out of the doorway and the windows as they go by.
	const lamp = new THREE.Mesh(
		keep(new THREE.SphereGeometry(0.2, 20, 14)),
		keep(makeStyleMaterial('ammo', { flat: true })),
	)
	lamp.position.set(pot.x, 1.1, pot.z)
	glows(lamp, '#ffb347')
	root.add(lamp)
	signal.addEventListener(
		'abort',
		() => {
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)
	return {
		id,
		level,
		way: { x: pot.x, y, z: pot.z, yaw: Math.PI / 2 }, // facing in
		tell(fact) {
			if (fact.kind === 'pot' && fact.pot === jar.body.id) jar.struck()
		},
		draw(dt, player, sim, fighting) {
			const away = Math.hypot(player.x - pot.x, player.y - y, player.z - pot.z)
			const pace = easeOver(away - heed.near, 0, heed.far - heed.near)
			const left = (2 * Math.PI - angle) % (2 * Math.PI) // to the doorway's place
			// Nearby it goes on round to its place and stops there, however late you noticed it.
			angle += pace > 0 ? spin * pace * dt : Math.min(left, (0.6 + 4 * left) * dt)
			angle %= 2 * Math.PI
			for (const turn of turns) turn(angle)
			clay.angle = angle
			clay.fired = won
			raw.visible = !won
			fired.visible = won
			// The lamp floats over her head and goes up with her, until there are pots for her to reach.
			// Once you have won it hangs there alone.
			const up = jar.draw(dt, player, !won, sim)
			const lift = kilnLit() ? 0 : up
			lamp.position.y = (won ? 1.1 : crown + 0.4 + lift) + 0.05 * Math.sin(angle * 2)
			ware(dt, player, jar.beat(), sim, fighting)
		},
		cross(p) {
			if (Math.abs(p.y - y) < 0.45 && Math.hypot(p.x - pot.x, p.z - pot.z) < 1) return 'enter'
		},
		round(touch, leave) {
			let passed = false
			return {
				level,
				ownSky: true,
				touch,
				encounter,
				tally(outcome, record) {
					passed = outcome === 'won'
					if (!passed) return
					won = memory[id] = true
					memory.remember?.({ ...record, [id]: true, at: admiring })
				},
				leave() {
					leave(passed ? admiring : outside, passed)
				},
			}
		},
	}
}
