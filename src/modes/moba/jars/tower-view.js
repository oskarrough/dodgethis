import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { glaze, clayColors } from './tower-light.js'
import { addSkyline } from './tower-skyline.js'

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

function shape(form) {
	const { w, d, low, top, radius, bevel } = form
	if (form.feet) return vault(form)
	if (radius)
		return new THREE.SphereGeometry(radius, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)
			.toNonIndexed()
			.translate(0, low, 0)
	return new RoundedBoxGeometry(w, top - low, d, 2, bevel).translate(0, (top + low) / 2, 0)
}

export function addTower(root, forms) {
	const parts = forms.map((form) => {
		const g = shape(form).translate(form.x, 0, form.z)
		g.deleteAttribute('uv')
		const color = new THREE.Color(clayColors[form.clay])
		const pigment = new Float32Array(g.attributes.position.count * 3)
		for (let i = 0; i < pigment.length; i += 3) color.toArray(pigment, i)
		g.setAttribute('color', new THREE.BufferAttribute(pigment, 3))
		return g
	})
	const geometry = mergeGeometries(parts)
	for (const part of parts) part.dispose()
	// Let the ordinary ink pass supply depth, pen lines and its printed half-tone.
	const biscuit = makeStyleMaterial('courtShade')
	const coat = glaze(geometry)
	const wash = new THREE.Mesh(geometry, coat)
	wash.layers.set(FORWARD_LAYER)
	wash.renderOrder = -5
	root.add(new THREE.Mesh(geometry, biscuit), wash)
	const clearSkyline = addSkyline(root)
	return () => {
		clearSkyline()
		geometry.dispose()
		biscuit.dispose()
		coat.dispose()
	}
}
