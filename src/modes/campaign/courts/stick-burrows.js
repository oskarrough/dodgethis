import * as THREE from 'three'

// Three little clay houses, each with a chimney and a hole for a door, on quiet kerbs beside the World's
// roads, clear of every Challenge. Nobody is in. Their owner is the stick owl (creatures/stick-owl.js), who is seldom met. What he
// leaves behind stands by his door for good: up to three sticks, which take root and flower.

// `face` is the way the door looks: along the kerb, towards whoever comes down the road.
export const burrows = [
	{ name: 'quay', x: 15.6, y: 0.9, z: 85.25, face: -Math.PI / 2 }, // the Aqueduct's east quay
	{ name: 'landing', x: -6.9, y: 0, z: 58.25, face: Math.PI }, // west landing, south of Heltborg's forecourt
	{ name: 'terrace', x: -36, y: -0.9, z: 15.2, face: Math.PI / 2 }, // below the potter's workshop
]
export const DOOR = 0.62 // from the middle of the house to its threshold
const HOLE = { half: 0.32, high: 0.94 }
const FRONT = { half: 0.6, high: 1.22 }

export const burrowSolids = burrows.map(({ x, y, z }) => ({
	x,
	z,
	halfX: 0.58,
	halfZ: 0.58,
	bottom: y,
	height: y + FRONT.high,
}))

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
