import * as THREE from 'three'
import { FORWARD_LAYER, glows } from '../../../core/stylepass.js'
import { pigment } from './architecture-view.js'
import { clayColors } from './light.js'
import { nightLamp } from './night.js'

// Two glazed hoops stand crossed on a porcelain mast above the white tower, with a lamp hung
// where they meet. The mast lifts them into the strip of sky that Potter's Yard sees between
// the Aqueduct's wall and the soffit of its own gate. Every arch on the mesas is half a circle; only Heltborg wears a whole one,
// and the crossing keeps it round from whichever island you look back from.
export const crown = {
	x: 8.22,
	z: 10.18,
	foot: 30.4,
	mast: 5.5,
	radius: 2.3,
	tube: 0.2,
	jade: '#3d817c',
}
export const centre = crown.foot + crown.mast + crown.tube + crown.radius

// Clay for the tower's own mesh, so the hoops take its glaze, ink and sun print.
export function heltborgCrown() {
	const hoops = [0, Math.PI / 2].map((turn) =>
		pigment(
			new THREE.TorusGeometry(crown.radius, crown.tube, 10, 48)
				.toNonIndexed()
				.rotateY(turn)
				.translate(crown.x, centre, crown.z),
			crown.jade,
			centre + crown.radius + crown.tube,
		),
	)
	const mast = pigment(
		new THREE.CylinderGeometry(0.2, 0.42, crown.mast + 0.3, 10)
			.toNonIndexed()
			.translate(crown.x, crown.foot + crown.mast / 2, crown.z),
		clayColors.porcelain,
	)
	// The same gilt and jade binding as the king's stools.
	const cuffs = [crown.jade, '#efb875', crown.jade].map((tint, i) =>
		pigment(
			new THREE.CylinderGeometry(0.45, 0.45, 0.28, 16)
				.toNonIndexed()
				.translate(crown.x, crown.foot + 0.58 + i * 0.28, crown.z),
			tint,
		),
	)
	return [...hoops, mast, ...cuffs]
}

// The lamp rides on the tower's wash, so it is drawn back and lent out with the stone.
export function addCrownLamp(stone) {
	const geometry = new THREE.SphereGeometry(0.4, 16, 10)
	const material = new THREE.MeshBasicMaterial({ color: '#fff0cc' })
	const lamp = new THREE.Mesh(geometry, material)
	lamp.layers.set(FORWARD_LAYER)
	lamp.position.set(crown.x, centre, crown.z)
	glows(lamp, '#ffe9a8')
	lamp.onBeforeRender = nightLamp(material)
	stone.add(lamp)
	return () => {
		lamp.clear()
		lamp.removeFromParent()
		geometry.dispose()
		material.dispose()
	}
}
