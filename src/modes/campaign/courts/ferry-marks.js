import * as THREE from 'three'
import { straw } from '../../../core/creatures/barquero-cloth.js'
import { clamp } from '../../../core/creatures/motion.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { hatLine } from './remanso.js'

// Two marks stand on the ferry's bow: his straw hat on the side Remanso lies, and a little spout for
// the falls at Water. Face one and it rises, and that is where he takes you.
const bow = { x: -2.36, y: 0.66, z: 0.95 }
const sides = { remanso: 1, water: -1 }
const slack = 0.05 // radians you must look past the middle before the choice changes

function spoutShape() {
	const arch = new THREE.Shape()
	arch.moveTo(-0.21, 0)
	arch.lineTo(0.21, 0)
	arch.lineTo(0.21, 0.5)
	arch.lineTo(-0.21, 0.5)
	arch.closePath()
	const opening = new THREE.Path()
	opening.moveTo(-0.12, 0.02)
	opening.lineTo(0.12, 0.02)
	opening.lineTo(0.12, 0.28)
	opening.absarc(0, 0.28, 0.12, 0, Math.PI, false)
	opening.closePath()
	arch.holes.push(opening)
	return new THREE.ExtrudeGeometry(arch, { depth: 0.16, bevelEnabled: false })
		.translate(0, 0, -0.08)
		.rotateY(Math.PI / 2)
}

export function ferryMarks(vessel, own) {
	const wood = own(makeStyleMaterial('driftwood'))
	const stick = own(new THREE.CylinderGeometry(0.03, 0.035, 0.75, 6).translate(0, -0.375, 0))
	const part = (parent, geometry, material) => {
		const mesh = new THREE.Mesh(own(geometry), material)
		parent.add(mesh)
		return mesh
	}
	const mark = (to) => {
		const root = new THREE.Group()
		root.position.set(bow.x, bow.y, bow.z * sides[to])
		const head = new THREE.Group()
		root.add(new THREE.Mesh(stick, wood), head)
		vessel.add(root)
		return { to, root, head, up: 0 }
	}
	const hat = mark('remanso')
	part(
		hat.head,
		new THREE.LatheGeometry(hatLine(1), 8),
		own(makeStyleMaterial('sand', { print: straw })),
	)
	const falls = mark('water')
	part(falls.head, spoutShape(), own(makeStyleMaterial('cream')))
	part(
		falls.head,
		new THREE.BoxGeometry(0.24, 0.07, 0.5).translate(0, 0.53, 0),
		own(makeStyleMaterial('seaTeal')),
	)
	const water = part(
		falls.head,
		new THREE.BoxGeometry(0.03, 0.34, 0.17).translate(0.1, 0.17, 0),
		own(new THREE.MeshBasicMaterial({ color: '#8fd3d2' })),
	)
	water.layers.set(FORWARD_LAYER)
	const marks = [hat, falls]
	const at = new THREE.Vector3()
	let chosen = 'remanso'
	let time = 0
	// How far round you would turn to face a mark.
	function off({ root }, p) {
		root.getWorldPosition(at)
		const turn = Math.atan2(p.x - at.x, p.z - at.z) - (p.yaw ?? 0)
		return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
	}
	return {
		get chosen() {
			return chosen
		},
		// With nobody aboard to choose, `p` is null and both marks rest.
		step(dt, p) {
			time += dt
			if (p) {
				const lean = off(falls, p) - off(hat, p)
				if (Math.abs(lean) > slack) chosen = lean > 0 ? 'remanso' : 'water'
			}
			for (const each of marks) {
				each.up = clamp(each.up + (p && each.to === chosen ? dt / 0.18 : -dt / 0.25))
				const k = each.up * each.up * (3 - 2 * each.up)
				each.root.position.y = bow.y + 0.22 + k * (0.34 + 0.025 * Math.sin(time * 5))
				each.head.scale.setScalar(1 + 0.45 * k)
			}
		},
	}
}
