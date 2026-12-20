import * as THREE from 'three'
import { pigment } from './architecture-view.js'
import { clayColors, clayPalette } from './light.js'

// Keep the hour on Gnomon's dial, but let the sun in low through the western face.
export const lowSun = new THREE.Vector3(...clayPalette.light.dir).multiplyScalar(2).setY(1)

// Each end of a stone has its own bounds in the YZ plane. The channel and the thin
// vanes across its mouth follow the same rays as the island's sun print.
function sunWindow(parts, { altamesa, hollow, gnomon }, base) {
	const { x0, z0, z1, rim } = altamesa
	const stone = (colour, bounds) => {
		const g = new THREE.BoxGeometry().toNonIndexed()
		const p = g.attributes.position
		for (let i = 0; i < p.count; i++) {
			const x = p.getX(i) < 0 ? x0 : hollow.x0
			const rise = (x - gnomon.x) / lowSun.x
			const [bottom, top, left, right] = bounds(gnomon.y + rise, gnomon.z + lowSun.z * rise)
			p.setXYZ(i, x, p.getY(i) < 0 ? bottom : top, p.getZ(i) < 0 ? left : right)
		}
		g.computeVertexNormals()
		parts.push(pigment(g, colour))
	}
	stone(clayColors.oxide, (y) => [base, y - 1.08, z0, z1])
	stone(clayColors.oxide, (y) => [y + 1.08, rim - 0.02, z0, z1])
	stone(clayColors.oxide, (y, z) => [y - 1.08, y + 1.08, z0, z - 1.9])
	stone(clayColors.oxide, (y, z) => [y - 1.08, y + 1.08, z + 1.9, z1])
	for (const offset of [-0.74, -0.37, 0.37, 0.74])
		stone(clayColors.sand, (y, z) => [y + offset - 0.033, y + offset + 0.033, z - 1.9, z + 1.9])
}

// A setting sun carved twice. The small one has sunk into the paving; from
// the Sluice you can see how far below your feet the other one continues.
function hours(parts, x, y, z, radius, outside) {
	const lay = (geometry, colour, depth) => {
		geometry
			.scale(radius, radius, 1)
			.translate(0, 0, depth)
			.rotateY(-Math.PI / 2)
			.translate(x, y, z)
		parts.push(pigment(geometry.index ? geometry.toNonIndexed() : geometry, colour))
	}
	const arc = outside ? Math.PI * 2 : Math.PI
	const band = (a, b, colour, depth) =>
		lay(new THREE.RingGeometry(a, b, 64, 1, 0, arc), colour, depth)
	const bronze = '#713a3a'
	band(0.38, 1, bronze, 0.045)
	band(0.69, 0.96, '#b7583c', 0.06)
	band(0.94, 0.966, clayColors.biscuit, 0.07)
	band(0.65, 0.68, clayColors.sand, 0.07)
	const ray = new THREE.Shape()
	ray.moveTo(0, 0.38)
	ray.lineTo(-0.094, 0.73)
	ray.lineTo(0, 0.9)
	ray.lineTo(0.094, 0.73)
	for (let i = 0; i < (outside ? 24 : 13); i++) {
		const angle = ((i - 6) * Math.PI) / 12
		const stone = new THREE.ExtrudeGeometry(ray, { depth: 0.075, bevelEnabled: false })
		if (i % 2) stone.scale(0.54, 0.52, 1).translate(0, 0.42, 0)
		lay(stone.rotateZ(angle), i % 2 ? clayColors.biscuit : clayColors.sand, 0.075)
	}
	band(0, 0.39, bronze, 0.06)
	band(0.33, 0.36, clayColors.biscuit, 0.08)
	band(0, 0.29, clayColors.sand, 0.09)
}

// An iron seam folded into the stone, with a thin pale bed above it.
function strata(parts, x, z, length, turn, height) {
	const beds = [0, 0.63, 0.9, 1]
	for (const [j, colour] of ['#953c3d', '#b65642', '#e58457'].entries()) {
		const g = new THREE.PlaneGeometry(length - 0.49, 1, 7)
		const p = g.attributes.position
		for (let i = 0; i < p.count; i++) {
			const u = p.getX(i)
			const t = beds[p.getY(i) > 0 ? j + 1 : j]
			const seam = 0.21 * Math.sin(u * 0.8 + x) + 0.12 * Math.sin(u * 1.83 + z)
			p.setY(i, height + seam + t * (1.42 + 0.51 * Math.sin(u * 0.63 + z)))
		}
		g.translate(0, 0, 0.015).rotateY(turn).translate(x, 0, z)
		parts.push(pigment(g.toNonIndexed(), colour))
	}
}

export function cutAltamesa(parts, places, base, exit) {
	const { altamesa: a, hollow: h, gnomon: pin } = places
	const centre = (h.z0 + h.z1) / 2
	const west = -Math.PI / 2
	sunWindow(parts, places, base)
	strata(parts, a.x0, centre, a.z1 - a.z0, west, 0.5)
	strata(parts, h.x1, centre, h.z1 - h.z0, west, 3.55)
	strata(parts, (h.x0 + exit.x0) / 2, h.z0, exit.x0 - h.x0, 0, 3.55)
	strata(parts, (exit.x1 + h.x1) / 2, h.z0, h.x1 - exit.x1, 0, 3.55)
	strata(parts, (h.x1 + h.x0) / 2, h.z1, h.x1 - h.x0, Math.PI, 3.55)
	hours(parts, a.x0, -2.7, centre, 6.7, true)
	hours(parts, h.x1, a.floor - 0.12, centre, 4.96, false)
	// A keystone of the same pale clay over the north passage.
	const key = new THREE.CylinderGeometry(0.54, 0.65, 0.18, 12).toNonIndexed()
	key.rotateX(Math.PI / 2).translate((exit.x0 + exit.x1) / 2, a.rim - 1.33, h.z0)
	parts.push(pigment(key, clayColors.sand))
	// The same pale stone takes the shadow at the foot of the stairs. Keep the
	// surface below the twelve original marks so the long one still tells the hour.
	const paving = new THREE.CircleGeometry(pin.radius + 0.16, 48).toNonIndexed()
	paving.rotateX(-Math.PI / 2).translate(pin.x, pin.y + 0.006, pin.z)
	parts.push(pigment(paving, clayColors.sand))
}
