import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { glaze, clayColors } from './light.js'
import { addSkyline } from './skyline.js'
import { addGarden } from './garden.js'
import { addInkCaps } from './inkcaps.js'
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
		for (let j = 0; j <= 24; j++) {
			const t = (Math.PI * j) / 24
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
		bevelSegments: 3,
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
	const { w, d, low, top, radius, bevel } = form
	if (form.outline) return slab(form)
	if (form.feet) return vault(form)
	if (radius)
		return new THREE.SphereGeometry(radius, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)
			.toNonIndexed()
			.translate(0, low, 0)
	return new RoundedBoxGeometry(w, top - low, d, form.segments ?? 2, bevel).translate(
		0,
		(top + low) / 2,
		0,
	)
}

// Cut away the inward bottom bevel, then turn the actual wall contour out
// into the paving. Each grounded jamb gets its own loop, including the reveal.
function pressIntoFloor(g, bevel) {
	const { position, normal } = g.attributes
	const cut = bevel + 0.003
	const positions = [],
		normals = [],
		edges = []
	const directions = new Map()
	const emit = ({ p, n }) => {
		positions.push(p.x, p.y, p.z)
		normals.push(n.x, n.y, n.z)
	}
	const vertex = (i) => ({
		p: new THREE.Vector3().fromBufferAttribute(position, i),
		n: new THREE.Vector3().fromBufferAttribute(normal, i),
	})
	for (let i = 0; i < position.count; i += 3) {
		const face = [vertex(i), vertex(i + 1), vertex(i + 2)]
		const above = []
		let left, right
		for (let j = 0; j < 3; j++) {
			const a = face[j],
				b = face[(j + 1) % 3]
			const keep = a.p.y >= cut
			if (keep) above.push(a)
			const nextAbove = b.p.y >= cut
			if (keep === nextAbove) continue
			const t = (cut - a.p.y) / (b.p.y - a.p.y)
			const p = a.p.clone().lerp(b.p, t)
			const n = a.n.clone().lerp(b.n, t).normalize()
			// Adjacent facets must move their common corner in the same direction.
			const key = `${Math.round(p.x * 1e5)},${Math.round(p.z * 1e5)}`
			const out = directions.get(key) ?? new THREE.Vector3()
			directions.set(key, out.add(n))
			const point = { p, n, out }
			above.push(point)
			if (keep) left = point
			else right = point
		}
		for (let j = 2; j < above.length; j++) {
			emit(above[0])
			emit(above[j - 1])
			emit(above[j])
		}
		if (left) edges.push([left, right])
	}
	// Quadratic sweep: tangent to the wall at the start, then into the
	// floor by 3 mm so there's no coplanar edge. At most 6 cm wider.
	const spread = Math.min(0.06, bevel * 0.5)
	const turn = ({ p, n, out }, t) => {
		const y = cut * (1 - t) ** 2 - 0.003 * t
		const width = Math.max(1e-6, Math.hypot(out.x, out.z))
		// Continue the lean of a flared foot before adding the small outward curve.
		const lean = THREE.MathUtils.clamp(((cut - y) * out.y) / width, -0.035, 0.035)
		const reach = lean + spread * t * t
		const normal = n.clone().multiplyScalar(cut * (1 - t))
		normal.y += spread * t
		return {
			p: p
				.clone()
				.addScaledVector(out, reach / width)
				.setY(y),
			n: normal.normalize(),
		}
	}
	for (const [left, right] of edges) {
		let a = left,
			b = right
		for (const t of [0.4, 0.68, 0.86, 1]) {
			const c = turn(left, t),
				d = turn(right, t)
			for (const v of [a, c, d, a, d, b]) emit(v)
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
		const g = shape(form).translate(form.x, 0, form.z)
		if ((form.low ?? form.feet?.[0][1]) === 0 && !form.radius) pressIntoFloor(g, form.bevel)
		const glazeTop = form.clay === 'celadon' ? (form.top ?? form.feet.at(-1)[1]) : -1
		parts.push(pigment(g, clayColors[form.clay], glazeTop))
	}
	const geometry = mergeGeometries(parts)
	for (const part of parts) part.dispose()
	return geometry
}

export function addArchitecture(root, { forms, parts, range, approach }, time, island) {
	if (island?.towerStone) {
		root.add(...island.towerStone)
		return // The World still owns the materials and geometry.
	}
	const geometry = clayGeometry(forms, parts)
	// Let the ordinary ink pass supply depth, pen lines and its printed half-tone.
	const biscuit = makeStyleMaterial('courtShade', { flat: !!parts })
	const coat = glaze(geometry, island?.print, island?.surface)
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
