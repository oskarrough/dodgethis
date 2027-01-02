import * as THREE from 'three'
import { blip } from '../../../core/audio.js'
import { barqueroHat } from '../../../core/creatures/barquero-hat.js'
import { straw } from '../../../core/creatures/barquero-cloth.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { seatKerbs } from './architecture.js'
import { pigment } from './architecture-view.js'
import { courtyardTree } from './courtyard.js'
import { clayColors } from './light.js'

// Barquero's own islet. From the Aqueduct quay you see his tower in its great straw hat, and no
// road goes there but his. The ferry's water runs in under his landing, over the floor and off the far side.
const quay = 0.9
const at = { x: -55, z: 104, halfX: 4.5, halfZ: 5.2 }
export const remansoQuay = { x: at.x + at.halfX, z: at.z }
const west = at.x - at.halfX
const spring = at.x + 0.9

// His spare hats, each on a post in the clay of one of the four lands.
const pegs = [
	{ clay: 'celadon', x: -52, z: 100.3, top: 2.05 },
	{ clay: 'slate', x: -53.8, z: 99.9, top: 2.5 },
	{ clay: 'porcelain', x: -55.6, z: 99.9, top: 2.95 },
	{ clay: 'oxide', x: -57.4, z: 100.3, top: 2.3 },
]
const tower = { x: -56.4, z: 107.1, top: 15 }
export const hatLine = (size) =>
	[
		[0, 0],
		[0.315, 0],
		[0.325, 0.027],
		[0.17, 0.077],
		[0.15, 0.143],
		[0.125, 0.154],
		[0, 0.154],
	].map(([r, y]) => new THREE.Vector2(r * size, y * size))
const notes = [659, 784, 988, 1175]
const crown = 0.92 // where a hat sits above the feet barqueroHat measures from

export const onRemanso = ({ x, y, z }) =>
	Math.abs(x - at.x) < at.halfX && Math.abs(z - at.z) < at.halfZ && y > quay - 0.3

export function buildRemanso({ block, vault }, parts) {
	block('slate', at.x, at.z, 2 * at.halfX, 2 * at.halfZ, -3.2, quay, 0.18)
	vault('celadon', at.x, at.z, 8.6, 9.2, -16, -3.1, 2.9, -8, { rise: 4 })
	const kerbs = [-1, 1].flatMap((side) => [
		block('celadon', at.x + at.halfX - 0.18, at.z + side * 3.25, 0.36, 3.8, 0.6, 1.26, 0.06),
		block('celadon', west + 0.18, at.z + side * 3.15, 0.36, 4, 0.6, 1.26, 0.06),
		block('celadon', at.x, at.z + side * (at.halfZ - 0.18), 8.2, 0.36, 0.6, 1.26, 0.06),
	])
	seatKerbs(quay, kerbs)
	// The arch over the outfall looks on to open cloud. A sill keeps your feet on the stone.
	vault('porcelain', west + 0.75, at.z, 4.4, 1, quay - 0.02, 5.6, 1.2, 3.2, { side: true })
	block('celadon', west + 0.75, at.z, 1.3, 4.7, 5.54, 5.86, 0.08)
	block('oxide', west + 0.75, at.z, 0.3, 2.4, 1.55, 1.75, 0.05)
	// Low enough to walk over on your way in.
	block('oxide', spring, at.z, 1.7, 1.7, quay - 0.05, 1.04, 0.05)
	block('celadon', spring, at.z, 1.2, 1.2, 1, 1.18, 0.05)
	// His house is one narrow room under a great deal of stair, and it wears his hat.
	const { x, z, top } = tower
	vault('biscuit', x, z, 2.7, 2.5, quay - 0.02, top, 0.66, 2.1, {
		rise: 0.66,
		flare: 0.35,
		lights: [[0, 11.6, 0.42, 12.9, 0.42]],
	})
	block('umber', x, z + 0.9, 1.5, 0.4, quay - 0.02, 3.1)
	block('celadon', x, z, 2.95, 2.75, 10.5, 10.8, 0.08)
	parts.push(
		pigment(
			new THREE.LatheGeometry(hatLine(9), 16).toNonIndexed().translate(x, top - 0.1, z),
			clayColors.sand,
		),
		pigment(
			new THREE.CylinderGeometry(1.62, 1.68, 0.3, 16).toNonIndexed().translate(x, top + 0.75, z),
			clayColors.umber,
		),
	)
	block('biscuit', at.x + 2.7, z + 0.2, 1.7, 1.7, 0.8, 1.5, 0.12)
	courtyardTree(parts, at.x + 2.7, z + 0.2, 1.5, 0.9)
	for (const { clay, x, z, top } of pegs) {
		block('umber', x, z, 0.7, 0.7, quay - 0.02, 1.2, 0.06)
		block(clay, x, z, 0.3, 0.3, 1.15, top, 0.05)
	}
}

// What moves there: the running water, and hats that fly when your ball finds them.
export function wakeRemanso(root, own, flow, cheer) {
	const along = flow.surface({
		cx: 0,
		width: 1.5,
		y: quay + 0.02,
		zStart: spring - 0.7,
		zEnd: west + 0.04,
		kind: 3,
	})
	const fall = flow.spill({
		cx: 0,
		width: 1.5,
		footWidth: 3,
		lipY: quay,
		lipR: 0.35,
		lipZ: west,
		throwZ: 1.1,
		dirZ: -1,
	})
	for (const water of [along, fall]) {
		water.rotation.y = Math.PI / 2
		water.position.z = at.z
	}
	const shape = own(new THREE.LatheGeometry(hatLine(1), 8))
	const weave = own(makeStyleMaterial('sand', { print: straw }))
	const hats = pegs.map(({ x, z, top }, i) => {
		const mesh = new THREE.Mesh(shape, weave)
		mesh.scale.setScalar(1.25)
		root.add(mesh)
		return { mesh, top, wits: barqueroHat(), feet: { x, y: top - crown, z }, note: notes[i] }
	})
	const still = { x: 0, z: 0 }
	let high = false
	return {
		flood(on) {
			along.visible = fall.visible = on
		},
		// The hat your ball knocked up, if it did.
		touch(ball, dt) {
			if (Math.abs(ball.x - at.x) > at.halfX + 1 || Math.abs(ball.z - at.z) > at.halfZ + 1)
				return false
			const hit = hats.find(({ wits, feet }) =>
				wits.touch(ball, dt, feet, still, still, false, { low: 0.72, high: 1.25, r: 0.42 }),
			)
			if (!hit) return false
			blip({ freq: hit.note, dur: 1.1, gain: 0.07 })
			blip({ freq: hit.note * 2.76, dur: 0.35, gain: 0.02 })
			return true
		},
		step(dt) {
			for (const { mesh, wits, feet, top } of hats) {
				wits.step(dt, false, false)
				// Nobody is under it to remember the last throw.
				if (!wits.pose.busy) wits.calm()
				mesh.position.set(feet.x, top + wits.pose.lift, feet.z)
				mesh.rotation.set(wits.pose.pitch, 0, wits.pose.roll)
			}
			const all = hats.every(({ wits }) => wits.pose.busy)
			if (all && !high) cheer()
			high = all
		},
		remove: () => root.remove(along, fall, ...hats.map(({ mesh }) => mesh)),
	}
}
