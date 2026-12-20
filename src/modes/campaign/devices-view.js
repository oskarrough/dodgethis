import * as THREE from 'three'
import { glows, makeStyleMaterial } from '../../core/stylepass.js'
import { glowMaterial } from '../../core/marks.js'
import { hex } from '../../core/style.js'
import { sandstone } from '../../core/sandstone.js'
import { plateHalf, target } from './devices.js'

// Plates sit a hand's breadth proud of the paving and settle when weighed. A bell
// glows gold while it is on, and goes dull again with the next blow. A door is glazed teal, so it never passes for plain wall,
// and sinks into a dark slot.
const plateTop = 0.07
const pressed = 0.02

export function createDeviceView(parent, keep) {
	const group = new THREE.Group()
	group.name = 'devices'
	let plates = [],
		bells = [],
		doors = []

	// The layout clears its children before each set; hang the group back on it.
	function set(list = []) {
		group.clear()
		parent.add(group)
		plates = []
		bells = []
		doors = []
		if (!list.length) return
		const clay = keep(makeStyleMaterial('terracotta'))
		const sand = keep(makeStyleMaterial('sand'))
		const cream = keep(makeStyleMaterial('cream'))
		const gold = keep(makeStyleMaterial('ammo'))
		const teal = keep(makeStyleMaterial('seaTeal'))
		const slot = keep(glowMaterial(hex('ink'), 0.55))
		const halo = keep(glowMaterial(hex('ammo'), 0.5))
		const slab = keep(
			sandstone(plateHalf * 2, plateTop, plateHalf * 2).translate(0, -plateTop / 2, 0),
		)
		const inlay = keep(new THREE.CylinderGeometry(plateHalf * 0.55, plateHalf * 0.55, 0.012, 28))
		const ring = keep(
			new THREE.RingGeometry(plateHalf * 0.62, plateHalf * 0.78, 32).rotateX(-Math.PI / 2),
		)
		const postHeight = target.y - target.r * 0.6
		const post = keep(
			sandstone(target.post * 2, postHeight, target.post * 2).translate(0, postHeight / 2, 0),
		)
		const bell = keep(new THREE.SphereGeometry(target.r, 24, 16))
		const band = keep(new THREE.TorusGeometry(target.r * 1.02, 0.03, 8, 32))
		const flat = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))

		for (const d of list) {
			if (d.device === 'plate') {
				const root = new THREE.Group()
				root.position.set(d.x, (d.y ?? 0) + plateTop, d.z)
				const top = new THREE.Mesh(inlay, cream)
				top.position.y = 0.006
				const lit = new THREE.Mesh(ring, halo)
				lit.position.y = 0.014
				glows(lit, hex('ammo'))
				root.add(new THREE.Mesh(slab, sand), top, lit)
				group.add(root)
				plates.push({ root, top, lit, cream, gold, base: d.y ?? 0 })
			} else if (d.device === 'target') {
				const root = new THREE.Group()
				root.position.set(d.x, d.y ?? 0, d.z)
				const head = new THREE.Mesh(bell, cream)
				head.position.y = target.y
				const girdle = new THREE.Mesh(band, clay)
				girdle.position.y = target.y
				girdle.rotation.x = Math.PI / 2
				const lit = new THREE.Mesh(bell, halo)
				lit.position.y = target.y
				lit.scale.setScalar(1.35)
				glows(lit, hex('ammo'))
				root.add(new THREE.Mesh(post, clay), head, girdle, lit)
				group.add(root)
				bells.push({ head, lit, cream, gold })
			} else if (d.device === 'door') {
				const shutter = new THREE.Mesh(keep(sandstone(d.halfX * 2, d.height, d.halfZ * 2)), teal)
				const mouth = new THREE.Mesh(flat, slot)
				mouth.scale.set(d.halfX * 2, 1, d.halfZ * 2)
				mouth.position.set(d.x, (d.y ?? 0) + 0.012, d.z)
				group.add(shutter, mouth)
				doors.push({ shutter, d })
			}
		}
		draw()
	}

	function draw(state) {
		plates.forEach((p, i) => {
			const down = !!state?.plates[i]
			p.root.position.y = p.base + (down ? pressed : plateTop)
			p.top.material = down ? p.gold : p.cream
			p.lit.visible = down
		})
		bells.forEach((b, i) => {
			const on = !!state?.targets[i]
			b.head.material = on ? b.gold : b.cream
			b.lit.visible = on
		})
		doors.forEach(({ shutter, d }, i) => {
			const lift = state?.doors[i] ?? 0
			shutter.position.set(d.x, (d.y ?? 0) + d.height / 2 - lift * (d.height + 0.05), d.z)
			shutter.visible = lift < 1
		})
	}

	return { set, draw }
}
