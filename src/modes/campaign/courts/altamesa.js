import * as THREE from 'three'
import { muralPlaster } from './altamesa-mural.js'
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

// A raised band worked into the face of the arch, broad at the feet and
// drawn to a fine line over the stair. Its inner edge follows the cut.
const arch = { x: 73, z: 73.55, depth: 1.16, radius: 5.14, spring: 8.85, rise: 6.05 }
function archBand(parts, floor) {
	const { x, z, depth, radius, spring, rise } = arch
	const band = new THREE.Shape()
	band.moveTo(radius + 0.72, floor)
	band.absellipse(0, spring, radius + 0.43, rise + 0.32, 0, Math.PI, false)
	band.lineTo(-radius - 0.72, floor)
	band.lineTo(-radius - 0.18, floor)
	band.absellipse(0, spring, radius + 0.18, rise + 0.18, Math.PI, 0, true)
	band.lineTo(radius + 0.18, floor)
	const g = new THREE.ExtrudeGeometry(band, {
		depth: 0.12,
		bevelThickness: 0.04,
		bevelSize: 0.035,
		bevelSegments: 2,
	})
	parts.push(pigment(g.translate(x, 0, z - depth / 2 - 0.08), clayColors.biscuit))
}

const eastWallEnd = 72.3

// Keep the half sun backed by solid rock. Beyond its last ray the rim stands on
// three arches, with another walk in their shade, level with the dial.
function gallery(w, { altamesa: a, hollow: h }, base, walk, edge) {
	const { z0, z1, floor, rim } = a
	w.block('oxide', 80.5, (z0 + eastWallEnd) / 2, 3, eastWallEnd - z0, base, rim, 0.16)
	w.block('oxide', 73, (h.z1 + z1) / 2, 12, z1 - h.z1, base, floor, 0.1)
	w.block('oxide', 80.5, (eastWallEnd + z1) / 2, 3, z1 - eastWallEnd, base, floor, 0.1)
	w.vault('umber', 73, (z1 + edge) / 2, 18, edge - z1, base, floor - 0.6, 6.7, -6.5, {
		rise: 6.85,
		bevel: 0.22,
	})
	w.block('biscuit', 73, (z1 + edge) / 2, 18, edge - z1, floor - 0.69, floor, 0.1)
	w.vault('oxide', 65.5, (z1 + edge) / 2, edge - z1, 3, floor, rim, 2.6, 3.65, {
		side: true,
		rise: 2.35,
	})
	w.vault('oxide', 80.5, (eastWallEnd + edge) / 2, edge - eastWallEnd, 3, floor, rim, 4.65, 3.1, {
		side: true,
		rise: 3.05,
	})
	w.vault('biscuit', 73, (walk + edge) / 2, 12, edge - walk, floor, rim, 5.2, 3.75, {
		rise: 2.65,
	})
	// Low sills keep a visitor who has come to look out from going over the brink.
	w.block('sand', 64.18, 79.6, 0.32, 5.4, floor, floor + 0.45, 0.06)
	w.block('sand', 81.82, 77.7, 0.32, 9.5, floor, floor + 0.45, 0.06)
	w.block('sand', 73, edge - 0.18, 10.6, 0.32, floor, floor + 0.45, 0.06)

	// Two windows in the eastern shoulder, clear of the arch below.
	const { x, z, depth, radius, spring, rise } = arch
	w.vault('oxide', x, z, 11.84, depth, floor, 15.65, radius, spring, {
		rise,
		bevel: 0.14,
		flare: 0.18,
		lights: [
			[3.96, 13.95, 0.26, 14.72, 0.35],
			[4.9, 12.55, 0.29, 14.72, 0.38],
		],
	})

	// At the east corner the taller arch leans north. Leave the walk
	// on the inside of both shells free all the way round the turn.
	w.vault('biscuit', 81.67, 73.9, 4.9, 0.76, rim, 18.4, 1.67, 14.9, {
		side: true,
		rise: 2.95,
		bow: -0.38,
		flare: 0.38,
	})
	w.vault('oxide', 81.51, 78.76, 4.72, 0.8, rim, 13.8, 1.77, 9.86, {
		side: true,
		rise: 1.72,
		lights: [-1.04, 0, 1.04].map((z) => [z, 12.06, 0.3, 13.03, 0.36]),
	})
}

export function cutAltamesa(parts, places, { base, exit, walk, edge, local, collision }) {
	const { altamesa: a, hollow: h, gnomon: pin } = places
	const centre = (h.z0 + h.z1) / 2
	const west = -Math.PI / 2
	sunWindow(parts, places, base)
	archBand(parts, a.floor)
	muralPlaster(parts)
	for (const w of [local, collision]) gallery(w, places, base, walk, edge)
	strata(parts, a.x0, centre, a.z1 - a.z0, west, 0.5)
	strata(parts, h.x1, (eastWallEnd + h.z0) / 2, eastWallEnd - h.z0, west, 3.55)
	strata(parts, (h.x0 + exit.x0) / 2, h.z0, exit.x0 - h.x0, 0, 3.55)
	strata(parts, (exit.x1 + h.x1) / 2, h.z0, h.x1 - exit.x1, 0, 3.55)
	strata(parts, (h.x1 + h.x0) / 2, a.z1, h.x1 - h.x0, 0, -3.2)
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
