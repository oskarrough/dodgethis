import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glows, makeStyleMaterial } from '../../core/stylepass.js'
import { glowMaterial } from '../../core/marks.js'
import { hex } from '../../core/style.js'
import { sandstone } from '../../core/sandstone.js'
import { paintWaterDoor } from './courts/water-gate.js'
import { lever, plateHalf, socket, target } from './devices.js'

// Plates sit a hand's breadth proud of the paving and settle when weighed. A bell
// glows gold while it is on, and goes dull again with the next blow. A door is glazed teal, so it never passes for plain wall,
// and sinks into a dark slot.
const plateTop = 0.07
const pressed = 0.02

// The first swing follows the blow. The bell rocks back along the same line.
const shiver = { time: 0.7, tilt: 0.42, hz: 5 }
// A bell that calls for you sways slowly instead, as if somebody had leant on it.
const sway = { time: 1.6, tilt: 0.3, swings: 2 }
function rock(bell, age, called, recoil = 0) {
	bell.rotation.set(0, 0, 0)
	if (called >= 0 && called < sway.time) {
		const k = called / sway.time
		bell.rotation.x = bell.rotation.z =
			sway.tilt * (1 - k) * Math.sin(k * sway.swings * Math.PI * 2)
	}
	if (!(age >= 0 && age < shiver.time)) return // at rest, or never struck
	const tilt = shiver.tilt * (1 - age / shiver.time) ** 2
	// The flared lip is below its pivot; the round head is above the post.
	const swing = tilt * Math.sin(age * shiver.hz * Math.PI * 2) * (bell.pivot ? -1 : 1)
	bell.rotation.x = swing * Math.cos(recoil)
	bell.rotation.z = -swing * Math.sin(recoil)
}

// A bell with a waist, a flared lip and a clapper, inside the round one's radius. For where a round
// one would pass for a ball.
export function flaredBell(r) {
	const profile = [
		[0, 1],
		[0.2, 0.97],
		[0.42, 0.8],
		[0.52, 0.45],
		[0.6, 0],
		[0.76, -0.38],
		[1, -0.62],
		[0.94, -0.72],
		[0.7, -0.6],
	].map(([x, y]) => new THREE.Vector2(x * r, y * r))
	const parts = [
		new THREE.LatheGeometry(profile.reverse(), 28),
		new THREE.SphereGeometry(r * 0.2, 14, 10).translate(0, -r * 0.8, 0),
	]
	const bell = mergeGeometries(parts)
	for (const part of parts) part.dispose()
	return bell
}

export function createDeviceView(parent, keep, shotMesh) {
	const group = new THREE.Group()
	group.name = 'devices'
	let plates = [],
		bells = [],
		levers = [],
		sockets = [],
		doors = []

	// The layout clears its children before each set; hang the group back on it.
	function set(list = [], { flared = false } = {}) {
		group.clear()
		parent.add(group)
		plates = []
		bells = []
		levers = []
		sockets = []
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
		const bell = keep(new THREE.SphereGeometry(target.r, 24, 16))
		const cup = flared ? keep(flaredBell(target.r)) : bell
		const band = keep(new THREE.TorusGeometry(target.r * 1.02, 0.03, 8, 32))
		const staticClay = []
		const staticSand = []
		const staticTeal = []
		const staticSlots = []
		const pushMerged = (parts, material) => {
			if (!parts.length) return
			const geo = keep(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))))
			for (const g of parts) g.dispose()
			group.add(new THREE.Mesh(geo, material))
		}

		// Both fittings rise from a cut stone foot. The upper work turns about the pin or the ball.
		function stand(d, spec, height) {
			const y0 = d.y ?? 0
			const head = new THREE.Group()
			head.position.set(d.x, y0 + spec.y, d.z)
			const width = spec.post * 2
			staticSand.push(sandstone(width, height, width).translate(d.x, y0 + height / 2, d.z))
			staticClay.push(sandstone(0.52, 0.14, 0.52).translate(d.x, y0 + 0.07, d.z))
			group.add(head)
			return head
		}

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
				const bronze = new THREE.Group()
				const size = (d.r ?? target.r) / target.r
				const middle = d.centre ?? target.y
				const stem = middle - target.r * size * 0.6
				bronze.position.y = stem
				const centre = middle - stem
				if (flared) bronze.pivot = new THREE.Vector3(0, centre, 0)
				const head = new THREE.Mesh(cup, cream)
				head.position.y = centre
				head.scale.setScalar(size)
				const girdle = new THREE.Mesh(band, clay)
				girdle.position.y = centre
				girdle.scale.setScalar(size * (flared ? 0.62 : 1))
				girdle.rotation.x = Math.PI / 2
				const lit = new THREE.Mesh(cup, halo)
				lit.position.y = centre
				lit.scale.setScalar(1.35 * size)
				glows(lit, hex('ammo'))
				bronze.add(head, girdle, lit)
				staticClay.push(
					sandstone(target.post * 2, postHeight, target.post * 2)
						.translate(0, postHeight / 2, 0)
						.scale(1, stem / postHeight, 1)
						.translate(d.x, d.y ?? 0, d.z),
				)
				root.add(bronze)
				group.add(root)
				bells.push({ bronze, head, lit, cream, gold })
			} else if (d.device === 'lever') {
				const pivot = stand(d, lever, lever.y)
				staticTeal.push(
					new THREE.CylinderGeometry(0.13, 0.13, 0.43, 12)
						.rotateX(Math.PI / 2)
						.translate(d.x, (d.y ?? 0) + lever.y, d.z),
				)
				const arm = new THREE.Group()
				const rod = new THREE.Mesh(keep(sandstone(0.11, lever.length, 0.11)), teal)
				rod.position.y = lever.length / 2
				const grip = new THREE.Mesh(keep(sandstone(0.23, 0.21, 0.45)), clay)
				grip.position.y = lever.length
				arm.add(rod, grip)
				pivot.add(arm)
				levers.push({ arm, grip, clay, gold })
			} else if (d.device === 'socket') {
				const seat = stand(d, socket, socket.stem)
				// Leave the throat open above the ball and tip the rim back in profile.
				const arc = Math.PI * 1.4
				const rim = new THREE.Mesh(
					keep(new THREE.TorusGeometry(socket.r - 0.06, 0.065, 10, 32, arc)),
					teal,
				)
				rim.rotation.z = -(Math.PI + arc) / 2
				rim.rotation.x = 0.4
				for (const angle of [0, arc]) {
					const tip = new THREE.Mesh(bell, cream)
					tip.scale.setScalar(0.28)
					tip.position.set(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(socket.r - 0.06)
					rim.add(tip)
				}
				const ball = shotMesh()
				seat.add(rim, ball)
				sockets.push({ rim, ball, teal, gold })
			} else if (d.device === 'door') {
				// The Water pool has its own surface. Keep its slot among the door lifts.
				if (d.bare) {
					doors.length++
					continue
				}
				const shutter = new THREE.Mesh(keep(sandstone(d.halfX * 2, d.height, d.halfZ * 2)), teal)
				if (d.id === 'water:gate') paintWaterDoor(shutter, keep)
				staticSlots.push(
					new THREE.PlaneGeometry(d.halfX * 2, d.halfZ * 2)
						.rotateX(-Math.PI / 2)
						.translate(d.x, (d.y ?? 0) + 0.012, d.z),
				)
				group.add(shutter)
				doors.push({ shutter, d })
			}
		}
		pushMerged(staticClay, clay)
		pushMerged(staticSand, sand)
		pushMerged(staticTeal, teal)
		pushMerged(staticSlots, slot)
		draw()
	}

	function draw(state, t = 0) {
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
			const since = (times) => t - (times?.[i] ?? -Infinity)
			rock(b.bronze, since(state?.struckAt), since(state?.calledAt), state?.recoil?.[i])
		})
		levers.forEach(({ arm, grip, clay, gold }, i) => {
			const on = !!state?.levers[i]
			arm.rotation.z = on ? -lever.tilt : lever.tilt
			grip.material = on ? gold : clay
		})
		sockets.forEach(({ rim, ball, teal, gold }, i) => {
			ball.visible = !!state?.sockets[i]
			rim.material = ball.visible ? gold : teal
		})
		doors.forEach(({ shutter, d }, i) => {
			const lift = state?.doors[i] ?? 0
			shutter.position.set(d.x, (d.y ?? 0) + d.height / 2 - lift * (d.height + 0.05), d.z)
			shutter.visible = lift < 1
		})
	}

	return { set, draw }
}
