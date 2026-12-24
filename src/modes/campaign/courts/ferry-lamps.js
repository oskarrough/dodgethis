import * as THREE from 'three'
import { FORWARD_LAYER, clearGlows, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { bump, clamp, ease } from '../creatures/motion.js'
import { nightLamp } from './night.js'

// Three paper lanterns hang side by side from a yard across the ferry's mast, one for each deed she waits
// for. In the dry dock they are level with your eyes on the quay; afloat they pass over your head. Until
// it is earned a lantern is folded flat and dull. Then it drops open and burns, by day in its colour and
// by night with its light.

export const yard = { x: -0.8, y: 2.96, z: 0.22 }
const APART = 0.84
const FLAT = 0.16
const TALL = 0.56
const OPEN = 0.55 // seconds

export function ferryLamps(vessel, own, count) {
	const dull = own(makeStyleMaterial('enamelViolet'))
	const paper = own(makeStyleMaterial('portalSpicy'))
	const wood = own(makeStyleMaterial('driftwood'))
	const beam = new THREE.Mesh(own(new THREE.CylinderGeometry(0.04, 0.05, 2.72, 6)), wood)
	beam.rotation.x = Math.PI / 2
	beam.position.set(yard.x, yard.y + 0.16, yard.z - 0.18)
	const cord = own(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 5).translate(0, 0.08, 0))
	vessel.add(beam)
	// Ribbed like a bellows, and hung by its top so it opens downwards.
	const ribs = []
	for (let i = 0; i <= 8; i++) {
		const v = i / 8
		ribs.push(
			new THREE.Vector2(0.14 + 0.13 * Math.sin(Math.PI * v) - (i % 2 ? 0.024 : 0), -TALL * v),
		)
	}
	const body = own(new THREE.LatheGeometry(ribs.reverse(), 10))
	const cap = own(new THREE.CylinderGeometry(0.12, 0.16, 0.06, 8))
	const flame = own(new THREE.MeshBasicMaterial({ color: '#f58a3a' }))
	const printed = nightLamp(flame)
	const lamps = Array.from({ length: count }, (_, i) => {
		const root = new THREE.Group()
		root.position.set(yard.x, yard.y, yard.z + ((count - 1) / 2 - i) * APART)
		const shade = new THREE.Mesh(body, dull)
		shade.position.y = -0.09
		const light = new THREE.Mesh(body, flame)
		light.layers.set(FORWARD_LAYER)
		light.onBeforeRender = printed
		light.visible = false
		shade.add(light)
		const lid = new THREE.Mesh(cap, wood)
		lid.position.y = -0.06
		const base = new THREE.Mesh(cap, wood)
		root.add(new THREE.Mesh(cord, wood), shade, lid, base)
		root.scale.setScalar(1.25)
		vessel.add(root)
		return {
			root,
			shade,
			light,
			base,
			lit: false,
			age: Infinity,
			shaken: Infinity,
		}
	})
	function light(lamp, lit) {
		if (lamp.lit === lit) return
		lamp.lit = lamp.light.visible = lit
		lamp.shade.material = lit ? paper : dull
		if (lit) glows(lamp.light, '#8a3a10')
		else clearGlows(lamp.light)
	}
	let time = 0
	function draw(dt) {
		time += dt
		for (const [i, lamp] of lamps.entries()) {
			lamp.age += dt
			lamp.shaken += dt
			const u = clamp(lamp.age / OPEN)
			const tall = lamp.lit ? FLAT + (1 - FLAT) * (ease(u * 1.6) + 0.22 * bump(u)) : FLAT
			lamp.shade.scale.set(1, tall, 1)
			lamp.base.position.y = -0.09 - TALL * tall - 0.02
			const swing = lamp.shaken < 1.2 ? Math.sin(lamp.shaken * 19) * (1 - lamp.shaken / 1.2) : 0
			lamp.root.rotation.z = 0.04 * Math.sin(time * 1.3 + i * 1.9) + 0.1 * swing
			lamp.root.rotation.x = 0.5 * swing
		}
	}
	draw(0)
	return {
		draw,
		// As it already is, without a show.
		set(n) {
			for (const [i, lamp] of lamps.entries()) light(lamp, i < n)
		},
		open(i) {
			if (!lamps[i]) return
			light(lamps[i], true)
			lamps[i].age = 0
			lamps[i].shaken = 0
		},
		shake(i) {
			if (lamps[i]) lamps[i].shaken = 0
		},
		dispose: () => lamps.forEach((lamp) => clearGlows(lamp.light)),
	}
}
