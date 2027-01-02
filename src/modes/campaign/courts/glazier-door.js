import { moved } from './land-plan.js'
import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { createFloorsView } from '../floors-view.js'
import { catalogue } from '../catalogue.js'
import { addTerrace } from './arch-route.js'
import { buildShelf, shelfPlay } from './glazier-shelf.js'

const level = 17
const { encounter, island: id } = catalogue.get(level)

// The way into the glazier's yard: a walled porch behind the Baths' west wall. He poured some
// glaze on its paving, so you have slid once before you reach his arch. The tile in the arch
// shows what lies behind it, glaze on the left and sand on the right. The
// lamp on top can be seen over the wall from the Baths, and burns once you have beaten him.
const y = 1.8
const middle = 36.45
const doorway = { x: -66.4, z: middle }
const porch = { x0: -67.4, x1: -58.95, z0: 32.6, z1: 40.3 }
const lamp = { x: -65.98, y: y + 5.2, z: middle }

// The doorway in the Baths' wall, read by archipelago.js.
export const glazierGap = { axis: 'z', x: -58.25, z: middle, width: 3.4 }
export const pouredGlaze = {
	kind: 'glaze',
	x: -61.9,
	y,
	z: middle,
	halfX: 1.8,
	halfZ: 1.9,
	round: 0.9,
}
// Until you have won here once, he jumps up before each of his first two balls and they come slowly, down your
// line of sight. Those after it stay in the air long enough to walk clear of, even out of the sand.
const eased = {
	patience: 1, // stand still empty-handed this many real seconds and his ball comes to you
	aloft: 1.8,
	farBall: true, // and you can make it out from the far end (view.js)
	jars: encounter.jars.map((jar) => ({
		...jar,
		opening: { throws: 2, flight: 2.6, loft: 0.12, patient: true, leaps: { lift: 1.4, time: 0.9 } },
	})),
}
const outside = { x: -64.6, y, z: middle, yaw: -Math.PI / 2, pitch: 0 }

export function buildGlazierPorch(local, collision) {
	const { x0, x1, z0, z1 } = porch
	addTerrace(local, collision, {
		cx: (x0 + x1) / 2,
		cz: middle,
		y,
		w: x1 - x0,
		d: z1 - z0,
		clay: 'sand',
		kerb: 'biscuit',
		gaps: { east: [[middle, (z1 - z0) / 2]] },
	})
	buildShelf(local, collision, y)
	for (const w of [local, collision]) {
		// As high as the walls inside: no leap off the glaze clears them.
		const wall = (x, z, wide, deep) => {
			w.block(z > middle ? 'lagoon' : 'biscuit', x, z, wide, deep, y - 0.3, y + 2.5, 0.05)
			w.block('celadon', x, z, wide + 0.12, deep + 0.12, y + 2.5, y + 2.66, 0.05)
		}
		// Let the porcelain project past the kerbs and deck on all three outer faces.
		// Keep the inside edge and the solid walls where they were.
		const lip = w === local ? 0.03 : 0
		const west = x0 - lip
		const long = -58.5 - west
		wall(west + long / 2, z0 + 0.2 - lip / 2, long, 0.4 + lip)
		for (const s of [-1, 1]) {
			const from = 2.05
			const to = (z1 - z0) / 2 - 0.4
			wall(x0 + 0.2 - lip / 2, middle + (s * (from + to)) / 2, 0.4 + lip, to - from)
		}
		w.block('umber', doorway.x - 0.36, doorway.z, 0.72, 4.1, y, y + 4.35)
		w.vault('celadon', doorway.x + 0.42, doorway.z, 4.1, 0.92, y, y + 4.5, 1.44, y + 2.5, {
			side: true,
		})
		w.block('porcelain', doorway.x + 0.1, doorway.z, 1.72, 4.14, y + 4.48, y + 4.78, 0.07)
	}
}

// A picture of the two floors, a metre and a quarter in radius, facing +z.
function paintTile(parent, keep, mark) {
	const r = 1.24
	const paint = (color) => keep(new THREE.MeshBasicMaterial({ color }))
	const mesh = (geometry, material, z) => {
		const m = new THREE.Mesh(keep(geometry), material)
		m.layers.set(FORWARD_LAYER)
		m.position.z = z
		parent.add(m)
		return m
	}
	// A wavering band kept inside the tile: `at` runs down it, `across` sets its middle.
	const band = (from, to, half, point) => {
		const edge = (side) =>
			Array.from({ length: 25 }, (_, i) => {
				const s = from + ((to - from) * i) / 24
				return new THREE.Vector2(...point(s, side * half))
			})
		return new THREE.ShapeGeometry(new THREE.Shape([...edge(-1), ...edge(1).reverse()]))
	}
	mesh(new THREE.CircleGeometry(r, 32, Math.PI / 2, Math.PI), paint('#1f7384'), 0.02)
	mesh(new THREE.CircleGeometry(r, 32, -Math.PI / 2, Math.PI), paint('#f3d79c'), 0.02)
	const shine = paint('#eafff6')
	for (const [x, half, reach] of [
		[-0.36, 0.09, 1.08],
		[-0.58, 0.03, 0.96],
		[-0.86, 0.06, 0.72],
	])
		mesh(
			band(-reach, reach, half, (s, d) => [x + d + 0.09 * Math.sin(s * 3.4), s]),
			shine,
			0.03,
		)
	const comb = paint('#b07a55')
	for (let i = -2; i <= 2; i++) {
		const h = i * 0.42
		const reach = Math.sqrt(r * r - (Math.abs(h) + 0.12) ** 2) - 0.05
		mesh(
			band(0.05, reach, 0.05, (s, d) => [s, h + d + 0.06 * Math.sin(s * 7 + i)]),
			comb,
			0.03,
		)
	}
	mesh(new THREE.PlaneGeometry(0.07, 2 * r), mark, 0.035)
	mesh(new THREE.TorusGeometry(r, 0.07, 8, 48), mark, 0.04)
}

export function glazierDoor(scene, signal, memory, navigation, shift) {
	const gate = moved(doorway, shift)
	const leaveAt = moved(outside, shift)
	let won = memory[id] ?? false
	const owned = []
	const keep = (o) => (owned.push(o), o)
	const pale = new THREE.Color('#d8fff0')
	const gold = new THREE.Color(4, 2.05, 0.32)
	const cold = new THREE.Color('#33505c')
	const mark = keep(new THREE.MeshBasicMaterial())
	const flame = keep(new THREE.MeshBasicMaterial())
	const tile = new THREE.Group()
	tile.position.set(gate.x + 0.02, y + 1.62, gate.z)
	tile.rotation.y = Math.PI / 2
	paintTile(tile, keep, mark)
	const globe = new THREE.Mesh(keep(new THREE.SphereGeometry(0.42, 20, 14)), flame)
	globe.layers.set(FORWARD_LAYER)
	globe.position.copy(moved(lamp, shift))
	scene.add(tile, globe)
	createFloorsView(scene, keep, [moved(pouredGlaze, shift)])
	const draw = shelfPlay(scene, keep, y, shift, navigation)
	signal.addEventListener('abort', () => owned.forEach((o) => o.dispose()), { once: true })

	function show() {
		mark.color.copy(won ? gold : pale)
		flame.color.copy(won ? gold : cold)
	}
	show()

	return {
		id,
		level,
		way: { x: gate.x, y, z: gate.z, yaw: Math.PI / 2 }, // facing in
		tell() {},
		draw,
		cross(p) {
			const under =
				p.grounded &&
				p.x < gate.x + 0.92 &&
				p.x > gate.x - 0.5 &&
				Math.abs(p.y - y) < 0.45 &&
				Math.abs(p.z - gate.z) < 1.35
			if (under) return 'enter'
		},
		round(touch, leave) {
			const { spawn, boxes } = encounter
			const back = { x: spawn.x, z: 13.25 }
			const [behind] = boxes.filter((b) => b.x === back.x && b.z === back.z)
			const half = 1.25
			const jamb = (behind.halfX - half) / 2
			let passed = false
			return {
				level,
				ownSky: true,
				lesson: !won,
				touch,
				returnDoor: back,
				encounter: {
					...encounter,
					...(!won && eased),
					// The wall behind you opens here: walk back through it to leave.
					boxes: [
						...boxes.filter((b) => b !== behind),
						...[-1, 1].map((s) => ({
							...behind,
							finish: 'oxide',
							x: back.x + s * (half + jamb),
							halfX: jamb,
						})),
					],
					leftIsland: (p) => p.z > back.z - 0.3 && Math.abs(p.x - back.x) < half + 0.1,
				},
				dress(parent, keepHere) {
					const sign = new THREE.Group()
					sign.position.set(back.x, 1.36, back.z + 0.1)
					sign.rotation.y = Math.PI
					paintTile(sign, keepHere, keepHere(new THREE.MeshBasicMaterial({ color: mark.color })))
					parent.add(sign)
				},
				tally(outcome, record) {
					passed = outcome === 'won'
					if (!passed) return
					won = memory[id] = true
					memory.remember?.({ ...record, [id]: true, at: leaveAt })
				},
				leave() {
					show()
					leave(leaveAt, passed)
				},
			}
		},
	}
}
