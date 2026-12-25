import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Three little clay houses, each with a chimney and a small wooden door, on quiet kerbs beside the World's
// roads, clear of every Challenge. The door is shut, and only rattles if you knock. Their owner is the stick owl (creatures/stick-owl.js), who is seldom met. What he
// leaves behind stands by his door for good: up to three sticks, which take root and flower.

// `face` is the way the door looks: along the kerb, towards whoever comes down the road.
export const burrows = [
	// The bridge south of the Aqueduct's east quay, well off the sparks that lead to Nido's door.
	{ name: 'quay', x: 18.2, y: 0.9, z: 91, face: Math.PI },
	// In the south-west corner of West Glass, let into the slanting kerb (`cornerKerb`).
	{ name: 'landing', x: -6.873, y: 0, z: 57.815, face: 2.527 },
	{ name: 'terrace', x: -36, y: -0.9, z: 15.2, face: Math.PI / 2 }, // below the potter's workshop
]
export const DOOR = 0.62 // from the middle of the house to its threshold
const HOLE = { half: 0.32, high: 0.94 }
const FRONT = { half: 0.6, high: 1.22 }

// Upright boxes for a wall that stands at an angle: `w` wide and `d` deep about its middle, turned by `face`.
// Cut across x into slices thin enough to slide along.
function slices({ x, z, w, d, face, bottom, height }) {
	const s = Math.sin(face)
	const c = Math.cos(face)
	if (Math.abs(s * c) < 1e-6) {
		const across = Math.abs(s) > 0.5
		return [{ x, z, halfX: (across ? d : w) / 2, halfZ: (across ? w : d) / 2, bottom, height }]
	}
	const reach = (Math.abs(w * c) + Math.abs(d * s)) / 2
	const count = Math.ceil((2 * reach) / 0.08)
	const halfX = reach / count
	return Array.from({ length: count }, (_, i) => {
		const dx = (2 * i + 1) * halfX - reach
		// Where the line at `dx` goes through the two pairs of sides.
		const a = [(-w / 2 - dx * c) / -s, (w / 2 - dx * c) / -s].sort((p, q) => p - q)
		const b = [(-d / 2 - dx * s) / c, (d / 2 - dx * s) / c].sort((p, q) => p - q)
		const from = Math.max(a[0], b[0])
		const to = Math.min(a[1], b[1])
		return { x: x + dx, z: z + (from + to) / 2, halfX, halfZ: (to - from) / 2, bottom, height }
	}).filter((o) => o.halfZ > 0)
}

export const burrowSolids = burrows.flatMap(({ x, y, z, face }) =>
	slices({ x, z, w: 1.16, d: 1.16, face, bottom: y, height: y + FRONT.high }),
)

// The kerb that cuts off the corner of West Glass, in two lengths with the landing's house between them, so
// that whoever leans on it slides along to the stair.
export function cornerKerb(local, collision) {
	const { x, z, face } = burrows[1]
	const [thick, low, top] = [0.28, -0.05, 0.362]
	for (const [from, to] of [
		[-2.42, -0.56],
		[0.56, 1.95],
	]) {
		const mid = (from + to) / 2
		const out = 0.6 - thick / 2 // its face in line with the house's
		const at = {
			x: x + mid * Math.cos(face) + out * Math.sin(face),
			z: z - mid * Math.sin(face) + out * Math.cos(face),
		}
		const half = (to - from) / 2
		local.geometry.forms.push({
			clay: 'celadon',
			...at,
			w: 2 * half,
			d: thick,
			low,
			top,
			bevel: 0.05,
			turn: face,
			outline: [
				[-half, low],
				[half, low],
				[half, top],
				[-half, top],
			],
			holes: [],
		})
		const box = { ...at, w: 2 * half, d: thick, face, bottom: low, height: top }
		collision.geometry.stonework.push(...slices(box))
	}
}

// Where each stick takes root, seen from the house: one either side of the door, then one round the corner.
export const beds = [
	{ x: 0.86, z: 0.34, lean: -0.1 },
	{ x: -0.86, z: 0.3, lean: 0.12 },
	{ x: 0.8, z: -0.4, lean: 0.06 },
]
// With all three taken, a stick goes down the chimney.
export const chimney = { x: 0.22, y: 1.35, z: -0.22 }

const arch = (half, high) => {
	const s = new THREE.Shape()
	s.moveTo(-half, 0)
	s.lineTo(half, 0)
	s.lineTo(half, high - half)
	s.absarc(0, high - half, half, 0, Math.PI, false)
	s.lineTo(-half, 0)
	return s
}

export function buildBurrow(part, root) {
	const slab = (half, high, depth) =>
		new THREE.ExtrudeGeometry(arch(half, high), { depth, bevelEnabled: false, curveSegments: 9 })
	part(
		new THREE.SphereGeometry(0.62, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.75, 1),
		'terracotta',
		root,
		0,
		0,
		-0.02,
	)
	part(slab(FRONT.half, FRONT.high, 0.3), 'terracotta', root, 0, 0, DOOR - 0.34)
	part(slab(HOLE.half + 0.1, HOLE.high + 0.1, 0.05), 'cream', root, 0, 0, DOOR - 0.05)
	part(
		new THREE.ShapeGeometry(arch(HOLE.half, HOLE.high), 9),
		'hole',
		root,
		0,
		0,
		DOOR + 0.004,
		true,
	)
	part(new THREE.CylinderGeometry(0.1, 0.13, 0.42, 8), 'seaTeal', root, chimney.x, 1.1, chimney.z)
	part(new THREE.CylinderGeometry(0.135, 0.135, 0.07, 8), 'cream', root, chimney.x, 1.33, chimney.z)
}

const flat = (geometry, x, y, z) => {
	const g = geometry.index ? geometry.toNonIndexed() : geometry
	if (g !== geometry) geometry.dispose()
	return g.translate(x, y, z)
}
const together = (list) => {
	const g = mergeGeometries(list)
	for (const o of list) o.dispose()
	return g
}
const SLOT = { half: 0.2, high: 0.17, y: 0.56 }

// The door in the arch, hung on its left, with a letter flap at an owl's height.
export function buildDoor(part, root) {
	const { half, high } = HOLE
	const door = new THREE.Group()
	door.position.set(-half, 0, DOOR)
	root.add(door)
	const face = 0.04
	const panel = new THREE.ExtrudeGeometry(arch(half - 0.012, high - 0.012), {
		depth: 0.03,
		bevelEnabled: false,
		curveSegments: 9,
	})
	part(panel, 'driftwood', door, half, 0, 0.01)
	const plank = (x) => flat(new THREE.PlaneGeometry(0.016, 0.8), x, 0.41, face + 0.004)
	const slot = flat(new THREE.PlaneGeometry(2 * SLOT.half, SLOT.high), half, SLOT.y, face + 0.016)
	part(together([plank(half - 0.11), plank(half + 0.11), slot]), 'hole', door, 0, 0, 0, true)
	const rim = new THREE.PlaneGeometry(2 * SLOT.half + 0.06, SLOT.high + 0.06)
	const knob = new THREE.SphereGeometry(0.036, 8, 6)
	const trim = [flat(rim, half, SLOT.y, face + 0.01), flat(knob, half + 0.22, 0.33, face + 0.03)]
	part(together(trim), 'cream', door)
	const flap = part(
		new THREE.BoxGeometry(2 * SLOT.half, SLOT.high, 0.014).translate(0, -SLOT.high / 2, 0),
		'terracotta',
		door,
		half,
		SLOT.y + SLOT.high / 2,
		face + 0.032,
	)
	return {
		// `shut` from 0, out of sight indoors, to 1; `rattle` how far it jumps from its frame; `lift` the flap.
		draw(shut, rattle, lift) {
			door.visible = shut > 0
			door.scale.x = Math.max(1e-3, Math.sin((shut * Math.PI) / 2))
			door.rotation.y = -rattle
			flap.rotation.x = -2.3 * lift
		},
		seat: (eyes) => {
			door.add(eyes)
			eyes.position.set(half, SLOT.y, face + 0.018)
		},
	}
}

// His two eyes, for the flap or the chimney: crossed and glaring, or half asleep.
export function buildEyes(part) {
	const eyes = new THREE.Group()
	const pair = (make) => together([-1, 1].map((side) => make(side)))
	const disc = (radius, x, y, z) => flat(new THREE.CircleGeometry(radius, 14), x, y, z)
	const whites = pair((side) => disc(0.08, side * 0.095, 0, 0))
	part(whites, 'ammo', eyes, 0, 0, 0, true)
	const pupils = [-1, 1].map(() =>
		part(new THREE.CircleGeometry(0.036, 14), 'hole', eyes, 0, 0, 0.003, true),
	)
	const brows = part(
		pair((side) =>
			flat(new THREE.PlaneGeometry(0.2, 0.07).rotateZ(side * 0.42), side * 0.1, 0.066, 0),
		),
		'hole',
		eyes,
		0,
		0,
		0.007,
		true,
	)
	// Each lid hangs from the top of its eye.
	const lids = part(
		pair((side) => flat(new THREE.PlaneGeometry(0.18, 0.166), side * 0.095, -0.083, 0)),
		'terracotta',
		eyes,
		0,
		0.083,
		0.005,
		true,
	)
	eyes.visible = false
	// `x` and `y` from -1 to 1 are where he looks; `lid` is 0 open to 1 shut.
	const look = (x, y, { crossed = false, cross = false, lid = 0 } = {}) => {
		pupils.forEach((pupil, i) => {
			const side = 2 * i - 1
			pupil.position.x = side * (crossed ? 0.052 : 0.095) + 0.036 * x
			pupil.position.y = 0.038 * y
		})
		brows.visible = cross
		lids.visible = lid > 0
		lids.scale.y = Math.max(1e-3, lid)
	}
	const glare = () => look(0, -0.53, { crossed: true, cross: true })
	glare()
	return { root: eyes, look, glare }
}

// The top of his head, to come up out of the chimney for whoever stands where the door can't be seen.
export function buildCrown(part) {
	const crown = new THREE.Group()
	crown.rotation.order = 'YXZ'
	part(new THREE.SphereGeometry(0.125, 12, 9), 'hole', crown, 0, 0, 0, true)
	const mount = new THREE.Group()
	mount.scale.setScalar(0.72)
	mount.position.z = 0.127
	crown.add(mount)
	crown.visible = false
	return {
		root: crown,
		// `up` from 0, down the pot, to 1; `yaw` the way he looks.
		draw(up, yaw) {
			crown.visible = up > 0
			crown.position.set(chimney.x, 1.23 + 0.26 * up, chimney.z)
			crown.rotation.set(0.2, yaw, 0)
			crown.scale.setScalar(0.45 + 0.55 * up) // small enough to fit the pot
		},
		seat: (eyes) => {
			mount.add(eyes)
			eyes.position.set(0, 0, 0)
		},
	}
}
