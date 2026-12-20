import * as THREE from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'

// Broad bevels and unequal corner bites, as on the flower walls.
export function sandstone(width, height, depth, chip = 0) {
	const bevel = Math.min(0.12, width / 5, height / 4, depth / 5)
	const points = []
	for (const [y, inset] of [
		[-height / 2, bevel],
		[-height / 2 + bevel, 0],
		[height / 2 - bevel, 0],
		[height / 2, bevel],
	]) {
		const x = width / 2 - inset
		const z = depth / 2 - inset
		for (const [sx, sz] of [
			[1, 1],
			[-1, 1],
			[-1, -1],
			[1, -1],
		]) {
			const cut = Math.min(bevel * (sx === sz ? 1 : 2) + chip, x * 0.4, z * 0.4)
			points.push(new THREE.Vector3(sx * (x - cut), y, sz * z))
			points.push(new THREE.Vector3(sx * x, y, sz * (z - cut)))
		}
	}
	if (chip > 0.12) {
		for (const point of points) {
			point.y += Math.sin(point.x * 4.7 + point.z * 2.3) * chip
			point.x += Math.sin(point.z * 3.2) * chip * 2
		}
	}
	return new ConvexGeometry(points)
}
