import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { clayWorld } from './tower.js'
import { clayGeometry, pigment } from './tower-view.js'
import { glaze } from './tower-light.js'
import { lowerCourts } from './lower-courts.js'
import { upperCourts } from './upper-courts.js'
import levels from './jars-levels.json'

export const hasCourtyard = (level) => level >= 3 && level <= 8

// Upper storeys rest on specific walls. Never leave them standing over a lane
// the editor opened, or replace a moved wall with the one from the campaign.
function originalPlan(level, boxes) {
	const plan = levels[level - 1].boxes
	return (
		boxes.length === plan.length &&
		boxes.every((box, i) =>
			['x', 'z', 'halfX', 'halfZ', 'height'].every((key) => box[key] === plan[i][key]),
		)
	)
}

export function addCourtyard(layout, keep, level, boxes, light) {
	const {
		block,
		vault,
		dome,
		backdrop,
		geometry: { forms },
	} = clayWorld()
	backdrop() // The editable encounter remains the sole owner of collision.
	const parts = []
	const bare = new Set(boxes)

	// The plinth and coping describe the exact box. Recess the slip between
	// the piers rather than growing columns out into the player's dash.
	function wall(box, clay, { cap = clay, piers } = {}) {
		bare.delete(box)
		const { x, z, halfX, halfZ, height: h } = box
		const along = halfZ > halfX
		const span = 2 * Math.max(halfX, halfZ)
		const depth = 2 * Math.min(halfX, halfZ)
		const lip = Math.min(0.24, h * 0.12, depth * 0.38)
		const foot = Math.min(0.45, h * 0.16)
		const inset = Math.min(0.085, depth * 0.1)
		block(clay, x, z, halfX * 2, halfZ * 2, -0.07, foot, Math.min(foot * 0.3, inset))
		block(clay, x, z, halfX * 2 - inset, halfZ * 2 - inset, foot * 0.65, h - lip * 0.6, inset)
		block(cap, x, z, halfX * 2, halfZ * 2, h - lip, h, lip * 0.37)
		if (!piers || span < 2) return
		const bays = Math.max(1, Math.round(span / piers))
		const width = Math.min(0.59, span / 5)
		for (let i = 0; i <= bays; i++) {
			const offset = (span - width - inset * 0.3) * (i / bays - 0.5)
			block(
				clay,
				x + (along ? 0 : offset),
				z + (along ? offset : 0),
				along ? depth - inset * 0.3 : width,
				along ? width : depth - inset * 0.3,
				foot * 0.78,
				h - lip * 0.74,
				inset,
			)
		}
	}

	function tree(x, z, y, size = 1) {
		const trunk = new THREE.CylinderGeometry(0.12, 0.23, 2.6, 6).toNonIndexed()
		parts.push(pigment(trunk.scale(size, size, size).translate(x, y + 1.28 * size, z), '#874f49'))
		for (const [dx, dy, dz, r, color] of [
			[-0.76, 2.39, 0.15, 1, '#d87739'],
			[0.54, 2.24, -0.33, 0.95, '#96a05e'],
			[0.74, 2.75, 0.31, 1.06, '#ee8d35'],
			[-0.12, 3.26, -0.05, 1.24, '#ffb24c'],
		]) {
			const crown = new THREE.IcosahedronGeometry(r * size, 1).scale(1, 1.06, 0.92)
			parts.push(pigment(crown.translate(x + dx * size, y + dy * size, z + dz * size), color))
		}
	}

	if (originalPlan(level, boxes)) {
		const build = level <= 5 ? lowerCourts : upperCourts
		build(level, boxes, { wall, block, vault, dome, tree })
	}
	for (const box of bare) wall(box, 'biscuit')
	for (const form of forms) form.segments = 1

	// One sheet above the mesa print and below the spawn marks and ball shadows.
	const bounds = new THREE.Box2()
	for (const { x, z, halfX, halfZ } of boxes) {
		bounds.expandByPoint(new THREE.Vector2(x - halfX, z - halfZ))
		bounds.expandByPoint(new THREE.Vector2(x + halfX, z + halfZ))
	}
	const centre = bounds.getCenter(new THREE.Vector2())
	const size = bounds.getSize(new THREE.Vector2())
	const floor = new THREE.PlaneGeometry(size.x, size.y).toNonIndexed()
	floor.rotateX(-Math.PI / 2).translate(centre.x, 0.018, centre.y)
	parts.push(pigment(floor, level === 5 ? '#eddcc8' : '#f1cc9e', -2))

	const geometry = keep(clayGeometry(forms, parts))
	const sun = new THREE.Vector3(...light).divideScalar(light[1])
	const width = Math.max(size.x, size.y) + 10
	const coat = keep(
		glaze(geometry, {
			n: 320,
			width,
			x: centre.x - width / 2,
			z: centre.y - width / 2,
			sun,
		}),
	)
	const wash = new THREE.Mesh(geometry, coat)
	wash.layers.set(FORWARD_LAYER)
	wash.renderOrder = -5
	layout.add(new THREE.Mesh(geometry, keep(makeStyleMaterial('courtShade', { flat: true }))), wash)
}
