import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { glaze, clayColors } from './light.js'
import { addSkyline } from './skyline.js'
import { addGarden } from './garden.js'
import { addInkCaps } from './inkcaps.js'
import { carveGate } from './heltborg-gate.js'
import { addMetreGrid } from '../range-view.js'

// Draw the principal opening as part of the outside contour; only the high
// apertures are holes. Trace the bowed jambs on both edges of the cut.
function vault({ feet, openings, bend, side, bevel, d }) {
	const shape = new THREE.Shape()
	shape.moveTo(-feet[0][0], feet[0][1])
	for (const [r, y, dx] of feet.slice(1)) shape.lineTo(dx - r, y)
	for (const [r, y, dx] of [...feet].reverse()) shape.lineTo(dx + r, y)
	for (const [i, [cx, sill, r, spring, rise]] of openings.entries()) {
		const path = i ? new THREE.Path() : shape
		if (i) path.moveTo(cx + r, sill)
		else path.lineTo(cx + r, sill)
		for (const [, y, dx] of feet) if (sill < y && y < spring) path.lineTo(cx + r + dx, y)
		for (let j = 0; j <= 18; j++) {
			const t = (Math.PI * j) / 18
			const y = spring + rise * Math.sin(t)
			path.lineTo(cx + r * Math.cos(t) + bend(y), y)
		}
		for (const [, y, dx] of [...feet].reverse())
			if (sill < y && y < spring) path.lineTo(cx - r + dx, y)
		path.lineTo(cx - r, sill)
		if (i) shape.holes.push(path)
	}
	const g = new THREE.ExtrudeGeometry(shape, {
		depth: d - 2 * bevel,
		bevelThickness: bevel,
		bevelSize: bevel,
		bevelOffset: -bevel,
		bevelSegments: bevel <= 0.14 ? 1 : 2,
	}).translate(0, 0, bevel - d / 2)
	if (side) g.rotateY(-Math.PI / 2)
	return g
}

// A slab stood on edge, cut from one outline.
function slab({ outline, holes, d, bevel, turn }) {
	const path = (points) => points.map(([x, y]) => new THREE.Vector2(x, y))
	const shape = new THREE.Shape(path(outline))
	shape.holes = holes.map((hole) => new THREE.Path(path(hole)))
	return new THREE.ExtrudeGeometry(shape, {
		depth: d - 2 * bevel,
		bevelThickness: bevel,
		bevelSize: bevel,
		bevelOffset: -bevel,
		bevelSegments: 1,
	})
		.translate(0, 0, bevel - d / 2)
		.rotateY(turn)
}

function shape(form) {
	const { x, z, w, d, low, top, radius, bevel } = form
	if (form.outline) return slab(form).translate(x, 0, z)
	if (form.feet) return vault(form).translate(x, 0, z)
	if (radius)
		return new THREE.SphereGeometry(radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
			.toNonIndexed()
			.translate(x, low, z)
	const segments = form.segments ?? (bevel <= 0.14 ? 1 : 2)
	return new RoundedBoxGeometry(w, top - low, d, segments, bevel).translate(x, (top + low) / 2, z)
}

// Cut away the inward bottom bevel, then turn the actual wall contour out
// into the paving. Each grounded jamb gets its own loop, including the reveal.
function pressIntoFloor(g, bevel) {
	const pos = g.attributes.position.array
	const nrm = g.attributes.normal.array
	const cut = bevel + 0.003
	const positions = []
	const normals = []
	const edges = []
	const directions = new Map()
	const above = []
	const emit = (px, py, pz, nx, ny, nz) => {
		positions.push(px, py, pz)
		normals.push(nx, ny, nz)
	}
	for (let i = 0, len = pos.length; i < len; i += 9) {
		const y0 = pos[i + 1],
			y1 = pos[i + 4],
			y2 = pos[i + 7]
		// Fast path: triangles wholly above the cut copy straight through.
		if (y0 >= cut && y1 >= cut && y2 >= cut) {
			positions.push(pos[i], y0, pos[i + 2], pos[i + 3], y1, pos[i + 5], pos[i + 6], y2, pos[i + 8])
			normals.push(
				nrm[i],
				nrm[i + 1],
				nrm[i + 2],
				nrm[i + 3],
				nrm[i + 4],
				nrm[i + 5],
				nrm[i + 6],
				nrm[i + 7],
				nrm[i + 8],
			)
			continue
		}
		if (y0 < cut && y1 < cut && y2 < cut) continue
		above.length = 0
		let left = null,
			right = null
		for (let j = 0; j < 3; j++) {
			const ai = i + j * 3
			const bi = i + ((j + 1) % 3) * 3
			const ay = pos[ai + 1],
				by = pos[bi + 1]
			const keep = ay >= cut
			if (keep) above.push([pos[ai], ay, pos[ai + 2], nrm[ai], nrm[ai + 1], nrm[ai + 2]])
			if (keep === by >= cut) continue
			const t = (cut - ay) / (by - ay)
			const px = pos[ai] + (pos[bi] - pos[ai]) * t
			const pz = pos[ai + 2] + (pos[bi + 2] - pos[ai + 2]) * t
			let nx = nrm[ai] + (nrm[bi] - nrm[ai]) * t
			let ny = nrm[ai + 1] + (nrm[bi + 1] - nrm[ai + 1]) * t
			let nz = nrm[ai + 2] + (nrm[bi + 2] - nrm[ai + 2]) * t
			const nl = Math.hypot(nx, ny, nz) || 1
			nx /= nl
			ny /= nl
			nz /= nl
			// Adjacent facets must move their common corner in the same direction.
			const key = `${Math.round(px * 1e5)},${Math.round(pz * 1e5)}`
			let out = directions.get(key)
			if (!out) {
				out = [0, 0, 0]
				directions.set(key, out)
			}
			out[0] += nx
			out[1] += ny
			out[2] += nz
			const point = [px, cut, pz, nx, ny, nz, out]
			above.push(point)
			if (keep) left = point
			else right = point
		}
		const a0 = above[0]
		for (let j = 2; j < above.length; j++) {
			const a1 = above[j - 1],
				a2 = above[j]
			emit(a0[0], a0[1], a0[2], a0[3], a0[4], a0[5])
			emit(a1[0], a1[1], a1[2], a1[3], a1[4], a1[5])
			emit(a2[0], a2[1], a2[2], a2[3], a2[4], a2[5])
		}
		if (left) edges.push([left, right])
	}
	// Quadratic sweep: tangent to the wall at the start, then into the
	// floor by 3 mm so there's no coplanar edge. At most 6 cm wider.
	const spread = Math.min(0.06, bevel * 0.5)
	const turn = (pt, t) => {
		const out = pt[6]
		const y = cut * (1 - t) ** 2 - 0.003 * t
		const width = Math.max(1e-6, Math.hypot(out[0], out[2]))
		const lean = THREE.MathUtils.clamp(((cut - y) * out[1]) / width, -0.035, 0.035)
		const reach = (lean + spread * t * t) / width
		const s = cut * (1 - t)
		let nx = pt[3] * s,
			ny = pt[4] * s + spread * t,
			nz = pt[5] * s
		const nl = Math.hypot(nx, ny, nz) || 1
		return [pt[0] + out[0] * reach, y, pt[2] + out[2] * reach, nx / nl, ny / nl, nz / nl]
	}
	for (const [left, right] of edges) {
		let a = left,
			b = right
		for (const t of [0.4, 0.68, 0.86, 1]) {
			const c = turn(left, t),
				d = turn(right, t)
			emit(a[0], a[1], a[2], a[3], a[4], a[5])
			emit(c[0], c[1], c[2], c[3], c[4], c[5])
			emit(d[0], d[1], d[2], d[3], d[4], d[5])
			emit(a[0], a[1], a[2], a[3], a[4], a[5])
			emit(d[0], d[1], d[2], d[3], d[4], d[5])
			emit(b[0], b[1], b[2], b[3], b[4], b[5])
			a = c
			b = d
		}
	}
	g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
}

export function pigment(g, tint, glazeTop = -1) {
	g.deleteAttribute('uv')
	const count = g.attributes.position.count
	const color = new THREE.Color(tint)
	const colors = new Float32Array(count * 3)
	for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i)
	g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
	g.setAttribute('glazeTop', new THREE.BufferAttribute(new Float32Array(count).fill(glazeTop), 1))
	return g
}

export function clayGeometry(forms, parts = []) {
	for (const form of forms) {
		const g = shape(form)
		if ((form.low ?? form.feet?.[0][1]) === 0 && !form.radius) pressIntoFloor(g, form.bevel)
		const top = form.top ?? form.feet?.at(-1)[1] ?? form.low + form.radius
		const glazeTop = form.clay === 'celadon' ? top : -1
		parts.push(pigment(g, clayColors[form.clay], glazeTop))
		if (form.carving) carveGate(form, (cut, tint) => parts.push(pigment(cut, tint)))
	}
	const geometry = mergeGeometries(parts)
	for (const part of parts) part.dispose()
	return geometry
}

export function addArchitecture(
	root,
	{ forms, parts, range, approach },
	time,
	island,
	surface = island?.surface,
) {
	if (island?.towerStone) {
		root.add(...island.towerStone)
		return // The World still owns the materials and geometry.
	}
	const geometry = clayGeometry(forms, parts)
	// Let the ordinary ink pass supply depth, pen lines and its printed half-tone.
	const biscuit = makeStyleMaterial('courtShade', { flat: !!parts })
	const coat = glaze(geometry, island?.print, surface)
	const wash = new THREE.Mesh(geometry, coat)
	wash.layers.set(FORWARD_LAYER)
	wash.renderOrder = -5
	root.add(new THREE.Mesh(geometry, biscuit), wash)
	const clearGrid = range ? addMetreGrid(root, geometry) : null
	const clearSkyline = island ? null : addSkyline(root)
	const biome = new URLSearchParams(location.search).get('biome')
	const clearGarden = island ? null : addGarden(root, biome, forms, coat.uniforms, time)
	const clearInkCaps =
		island || approach || biome === 'dry' ? null : addInkCaps(root, forms, coat.uniforms)
	return () => {
		clearGrid?.()
		clearInkCaps?.()
		clearGarden?.()
		clearSkyline?.()
		geometry.dispose()
		biscuit.dispose()
		coat.dispose()
	}
}
