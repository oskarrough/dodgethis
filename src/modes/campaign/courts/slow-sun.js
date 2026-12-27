import * as THREE from 'three'
import { lowSun } from './altamesa.js'

// In Altamesa's hollow the sun moves only when you do. The island's sun print leaves Gnomon's pin
// out, and the clay (light.js, PIN) lays the pin's shadow with a sun of its own that turns as you
// walk. The walls keep their printed shade, so the shadow shows only where daylight reaches the dial.

const STROLL = 180 // metres you walk in the hollow for one lap of the dial, so fifteen to a mark
const LAP = Math.PI * 2
const MARK = LAP / 12
const SWING = 7 // per second: how briskly a push carries the shadow to its new hour
const reach = Math.hypot(lowSun.x, lowSun.z) // metres of shadow for each metre of pin
const firstHour = Math.atan2(-lowSun.x, -lowSun.z)

// What the clay needs to know of the pin. The material reads these very vectors every frame.
export function pinShadow(x, z, half, top) {
	return { box: new THREE.Vector4(x, z, half, top), sun: lowSun.clone() }
}

export function createSlowSun({ box, sun }, hollow) {
	let turned = 0 // radians since the long mark, clockwise from above as on any sundial
	let owed = 0 // what a push has yet to carry it

	function turn(by) {
		turned += by
		const angle = firstHour - turned
		sun.set(-Math.sin(angle) * reach, 1, -Math.cos(angle) * reach)
	}
	const inside = (p) => p.x > hollow.x0 && p.x < hollow.x1 && p.z > hollow.z0 && p.z < hollow.z1

	return {
		half: box.z, // of the pin's side, in metres
		// Radians since the long mark; night.js tells the hour of the World by it.
		get turned() {
			return turned
		},
		// The same, once the last push has carried it all the way.
		get bound() {
			return turned + owed
		},
		// Where the shadow points on the floor: atan2(x, z), like a yaw.
		get angle() {
			return Math.atan2(-sun.x, -sun.z)
		},
		// Ground covered since the last frame. A wall in your way or a turn of the head is none.
		walk(fromX, fromZ, to) {
			if (inside(to)) turn((Math.hypot(to.x - fromX, to.z - fromZ) / STROLL) * LAP)
		},
		// One mark on, at a swing. Returns the hour it will show, 1 to 12, and whether it
		// reaches or passes a quarter of the dial on the way.
		push() {
			const before = turned + owed
			owed += MARK
			const marks = (angle) => Math.floor(angle / MARK + 1e-6)
			const now = marks(before + MARK)
			return {
				hour: now % 12 || 12,
				quarter: Math.floor(now / 3) > Math.floor(marks(before) / 3),
			}
		},
		step(dt) {
			if (!owed) return
			const by = owed < 0.002 ? owed : owed * (1 - Math.exp(-SWING * dt))
			owed -= by
			turn(by)
		},
		// Whether the pin's shadow lies on this point: the same measure the clay takes, which knows
		// nothing of the walls. Beyond the patch of daylight round the dial you can't see it.
		covers(x, y, z) {
			const dx = x - box.x
			const dz = z - box.y
			const side =
				(box.z * (Math.abs(sun.x) + Math.abs(sun.z)) - Math.abs(dx * sun.z - dz * sun.x)) / reach
			if (side <= 0) return false
			const entry = (d, s) => (-d - Math.sign(s) * box.z) / s
			const leave = (d, s) => (-d + Math.sign(s) * box.z) / s
			const near = Math.max(
				sun.x ? entry(dx, sun.x) : -Infinity,
				sun.z ? entry(dz, sun.z) : -Infinity,
				0,
			)
			const far = Math.min(sun.x ? leave(dx, sun.x) : Infinity, sun.z ? leave(dz, sun.z) : Infinity)
			return far > 0 && near < box.w - y
		},
	}
}
