import * as THREE from 'three'
import { FORWARD_LAYER } from '../../core/stylepass.js'
import { easeOver } from './creatures/motion.js'

// The side bell is the hard one: only her flat throw rings it, and only past a few flagstones.
// If it still hangs dull this long after the last bell rang, two footprints come up in the paving
// where you want to be standing. By then she has had about two flat throws at you.
const patience = 13 // seconds of world time
const stand = { x: -8.9, z: 0.9 }
const side = 1 // the side bell, in the encounter's order

function sole(mirror) {
	const shape = new THREE.Shape()
	shape.absellipse(0, 0.13, 0.1, 0.17, 0, Math.PI * 2)
	const heel = new THREE.Shape()
	heel.absellipse(-0.01 * mirror, -0.15, 0.075, 0.09, 0, Math.PI * 2)
	return new THREE.ShapeGeometry([shape, heel], 14).rotateX(-Math.PI / 2)
}

export function addBorrowedView(layout, keep, jar, wayOut) {
	const paint = keep(
		new THREE.MeshBasicMaterial({
			color: new THREE.Color(3.4, 2.1, 0.5),
			transparent: true,
			depthWrite: false,
		}),
	)
	const feet = new THREE.Group()
	feet.position.set(stand.x, 0.015, stand.z)
	feet.rotation.y = Math.atan2(stand.x - jar.x, stand.z - jar.z) // toes towards her open post
	for (const s of [-1, 1]) {
		const foot = new THREE.Mesh(keep(sole(s)), paint)
		foot.layers.set(FORWARD_LAYER)
		foot.position.x = 0.17 * s
		foot.rotation.y = -0.16 * s
		feet.add(foot)
	}
	feet.scale.setScalar(1.6) // seen low across the floor, true to size they are only a glint
	layout.add(feet)

	// The way back to the World is the one lit opening in the wall.
	if (wayOut) {
		const { x, z, half } = wayOut
		const glow = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.55, 0.62) }))
		const sheet = new THREE.Mesh(keep(new THREE.PlaneGeometry(half * 2, 2.5)), glow)
		sheet.layers.set(FORWARD_LAYER)
		sheet.rotation.y = Math.PI
		sheet.position.set(x, 1.25, z + 0.2)
		layout.add(sheet)
	}

	return {
		draw(devices, t) {
			const waiting = devices && !devices.targets[side]
			const last = Math.max(...(devices?.litAt ?? []))
			const age = waiting && Number.isFinite(last) ? t - last - patience : -1
			feet.visible = age > 0
			paint.opacity = easeOver(age, 0, 1.2) * (0.72 + 0.28 * Math.sin(age * 3))
		},
	}
}
