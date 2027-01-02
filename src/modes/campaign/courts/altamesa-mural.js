import * as THREE from 'three'
import { PALETTE, hex } from '../../../core/style.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { PAINTS, canKit } from '../graffiti.js'
import { pigment } from './architecture-view.js'
import { clayColors } from './light.js'
import { night } from './night.js'

// Somebody has drawn the whole World on the north wall of Altamesa's hollow, east of the passage,
// and you are in the picture: a small cream dot that walks when you walk. Three cans of paint
// stand on a shelf beneath it. Look at one and click, and it comes into your hand (graffiti.js),
// leaving its place empty; click that place and it is back, or click another can to trade. The drawing is a glaze of ink over the plaster,
// and so is your paint, so no amount of it hides the map.

export const MURAL = {
	x: 76.9,
	y: 2.95,
	z: 61,
	wide: 3.4,
	tall: 3.4,
	proud: 0.05,
}
const SHELF = { y: 2.42, wide: 1.2, deep: 0.2, thick: 0.045 }
const CAN = { radius: 0.05, tall: 0.19, reach: 2.6, aim: 0.16 }
const face = MURAL.z + MURAL.proud + 0.006

// The plaster is part of the rock, so the hollow's shadow falls across it as across the wall.
export function muralPlaster(parts) {
	const g = new THREE.BoxGeometry(MURAL.wide + 0.3, MURAL.tall + 0.3, MURAL.proud).toNonIndexed()
	g.translate(MURAL.x, MURAL.y + MURAL.tall / 2, MURAL.z + MURAL.proud / 2)
	parts.push(pigment(g, clayColors.porcelain))
}

const INK = hex('ink')
const mix = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`

// Every plain block of every island, where it stands in the World.
function blocks(islands) {
	const all = []
	for (const island of islands) {
		const o = island.offset ?? { x: 0, y: 0, z: 0 }
		for (const f of island.forms ?? []) {
			if (![f.x, f.z, f.w, f.d, f.low, f.top].every(Number.isFinite) || f.outline || f.turn)
				continue
			if (Math.max(f.w, f.d) < 0.8 || f.top + o.y < -6) continue
			all.push({
				x0: f.x + o.x - f.w / 2,
				x1: f.x + o.x + f.w / 2,
				z0: f.z + o.z - f.d / 2,
				z1: f.z + o.z + f.d / 2,
				top: f.top + o.y,
				low: f.low + o.y,
				clay: f.clay,
			})
		}
	}
	return all
}

// The picture looks down from the south, so that north is up and a tower stands up the wall.
const LIFT = 0.5 // how far up the wall a metre of height is drawn, against a metre of ground
const UNDER = 3.5 // metres of rock drawn under an island before it is left to the clouds

function drawWorld(islands, key) {
	const size = 2048
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = size
	const c = canvas.getContext('2d')
	c.fillStyle = '#fff'
	c.fillRect(0, 0, size, size)
	let seed = 4177
	const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
	const shake = (n) => (roll() - 0.5) * 2 * n

	const all = blocks(islands)
	const bounds = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
	for (const b of all) {
		bounds.x0 = Math.min(bounds.x0, b.x0)
		bounds.x1 = Math.max(bounds.x1, b.x1)
		bounds.y0 = Math.min(bounds.y0, b.z0 - b.top * LIFT)
		bounds.y1 = Math.max(bounds.y1, b.z1 - Math.max(b.low, b.top - UNDER) * LIFT)
	}
	const margin = 84
	const room = size - 2 * margin
	const scale = Math.min(room / (bounds.x1 - bounds.x0), (room - key) / (bounds.y1 - bounds.y0))
	const left = (size - (bounds.x1 - bounds.x0) * scale) / 2 - bounds.x0 * scale
	const up = (size + key - (bounds.y1 - bounds.y0) * scale) / 2 - bounds.y0 * scale
	// Where a place in the World falls on the wall, as a share of its width and of its height from the top.
	const place = (x, y, z) => [(left + x * scale) / size, (up + (z - y * LIFT) * scale) / size]

	// Clouds first, wherever there turns out to be no land.
	const cells = 48
	const land = new Uint8Array(cells * cells)
	for (const b of all) {
		const [u0, v0] = place(b.x0, b.top, b.z0)
		const [u1, v1] = place(b.x1, Math.max(b.low, b.top - UNDER), b.z1)
		for (let j = Math.floor(v0 * cells) - 1; j <= Math.floor(v1 * cells) + 1; j++)
			for (let i = Math.floor(u0 * cells) - 1; i <= Math.floor(u1 * cells) + 1; i++)
				if (i >= 0 && j >= 0 && i < cells && j < cells) land[j * cells + i] = 1
	}
	c.lineCap = c.lineJoin = 'round'
	for (let j = 2; j < cells - 2; j += 3)
		for (let i = 2; i < cells - 3; i += 4) {
			if (
				(j * size) / cells < key ||
				land[j * cells + i] ||
				land[j * cells + i + 1] ||
				roll() < 0.3
			)
				continue
			const x = ((i + 0.5 + shake(0.8)) * size) / cells
			const y = ((j + 0.5 + shake(0.8)) * size) / cells
			const w = 26 + roll() * 30
			c.beginPath()
			c.moveTo(x - w, y)
			c.bezierCurveTo(x - w * 0.9, y - 16, x - w * 0.35, y - 15, x - w * 0.3, y - 4)
			c.bezierCurveTo(x - w * 0.2, y - 24, x + w * 0.45, y - 22, x + w * 0.5, y - 3)
			c.bezierCurveTo(x + w * 0.7, y - 11, x + w, y - 7, x + w, y + 1)
			c.strokeStyle = '#7d93bb'
			c.globalAlpha = 0.75 + roll() * 0.25
			c.lineWidth = 5
			c.stroke()
		}
	c.globalAlpha = 1

	// From the lowest paving to the highest tower, a storey at a time. Each storey is inked whole and
	// then coloured, which leaves the line round the outside of it and none between its stones.
	const storeys = new Map()
	for (const b of all) {
		const storey = Math.round(b.top / 0.3)
		if (!storeys.has(storey)) storeys.set(storey, [])
		const [u0, v0] = place(b.x0, b.top, b.z0)
		const [u1, v1] = place(b.x1, b.top, b.z1)
		const [, v2] = place(b.x1, Math.max(b.low, b.top - UNDER), b.z1)
		const wobble = Math.min(1.6, (u1 - u0) * size * 0.2)
		storeys.get(storey).push({
			clay: clayColors[b.clay] ?? clayColors.sand,
			x0: u0 * size + shake(wobble),
			x1: u1 * size + shake(wobble),
			y0: v0 * size + shake(wobble),
			y1: v1 * size + shake(wobble),
			y2: v2 * size,
			lean: shake(wobble),
		})
	}
	const quad = (b, top, bottom) => {
		c.moveTo(b.x0, top)
		c.lineTo(b.x1, top + b.lean)
		c.lineTo(b.x1 + b.lean * 0.5, bottom)
		c.lineTo(b.x0 - b.lean * 0.5, bottom + b.lean)
		c.closePath()
	}
	for (const storey of [...storeys.keys()].sort((a, b) => a - b)) {
		const row = storeys.get(storey)
		c.beginPath()
		for (const b of row) quad(b, b.y0, b.y2)
		c.strokeStyle = INK
		c.lineWidth = 7
		c.stroke()
		for (const b of row) {
			c.beginPath()
			quad(b, b.y1, b.y2)
			c.fillStyle = mix(b.clay, '#5d4a7c', 0.5)
			c.fill()
		}
		for (const b of row) {
			c.beginPath()
			quad(b, b.y0, b.y1)
			c.fillStyle = mix(b.clay, '#ffffff', 0.1)
			c.fill()
		}
	}

	// A frame drawn twice by an unsteady hand.
	for (const [inset, width] of [
		[34, 9],
		[54, 4],
	]) {
		c.beginPath()
		const corners = [
			[inset, inset],
			[size - inset, inset],
			[size - inset, size - inset],
			[inset, size - inset],
		]
		corners.forEach(([x, y], i) => {
			const [nx, ny] = corners[(i + 1) % 4]
			if (!i) c.moveTo(x + shake(4), y + shake(4))
			for (let k = 1; k <= 6; k++)
				c.lineTo(x + ((nx - x) * k) / 6 + shake(3), y + ((ny - y) * k) / 6 + shake(3))
		})
		c.closePath()
		c.strokeStyle = INK
		c.lineWidth = width
		c.stroke()
	}

	// The glaze multiplies the finished frame, so the colours go in as they were drawn.
	const map = new THREE.CanvasTexture(canvas)
	map.anisotropy = 8
	return { map, place }
}

// Whatever lies behind is darkened by the picture and never covered by it.
function glazeOver(map, order) {
	const material = new THREE.MeshBasicMaterial({
		map,
		transparent: true,
		depthWrite: false,
		blending: THREE.CustomBlending,
		blendSrc: THREE.DstColorFactor,
		blendDst: THREE.ZeroFactor,
	})
	const mesh = new THREE.Mesh(new THREE.PlaneGeometry(MURAL.wide, MURAL.tall), material)
	mesh.position.set(MURAL.x, MURAL.y + MURAL.tall / 2, face)
	mesh.layers.set(FORWARD_LAYER)
	mesh.renderOrder = order
	return mesh
}

export function altamesaMural(scene, signal, islands, east = 0, regional = false) {
	const root = new THREE.Group()
	root.name = 'altamesa-mural'
	root.position.x = east
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const part = (geometry, material, parent = root) => {
		const mesh = new THREE.Mesh(geometry, material)
		parent.add(mesh)
		return mesh
	}

	const { map, place } = drawWorld(islands, regional ? 242 : 0)
	own(map)
	const picture = glazeOver(map, 3)
	own(picture.geometry)
	own(picture.material)
	root.add(picture)

	// You, in the picture: a cream dot ringed in ink, with a red scarf end pointing the way you face.
	const you = new THREE.Group()
	const flat = (colour) =>
		own(new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false }))
	const roles = ['ink', 'yours', 'gabanBand', 'yours']
	const youInks = roles.map((role) => flat(PALETTE[role]))
	const youParts = [
		part(own(new THREE.CircleGeometry(0.05, 20)), youInks[0], you),
		part(own(new THREE.CircleGeometry(0.036, 20)), youInks[1], you),
		part(
			own(
				new THREE.ShapeGeometry(
					new THREE.Shape([
						new THREE.Vector2(-0.024, 0.04),
						new THREE.Vector2(0, 0.098),
						new THREE.Vector2(0.024, 0.04),
					]),
				),
			),
			youInks[2],
			you,
		),
		// A ring goes out from you now and then, so that you can be found from across the hollow.
		part(own(new THREE.RingGeometry(0.9, 1, 28)), youInks[3], you),
	]
	youParts.forEach((mesh, i) => {
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = 5 + i
		mesh.position.z = 0.001 * i
	})
	const [, , scarf, ring] = youParts
	you.position.z = face + 0.004
	root.add(you)

	// The shelf and the three cans.
	const wood = own(makeStyleMaterial('driftwood'))
	const shelf = part(own(new THREE.BoxGeometry(SHELF.wide, SHELF.thick, SHELF.deep)), wood)
	shelf.position.set(MURAL.x, SHELF.y - SHELF.thick / 2, MURAL.z + SHELF.deep / 2)
	const bracket = own(new THREE.BoxGeometry(0.05, 0.16, SHELF.deep * 0.8))
	for (const side of [-1, 1])
		part(bracket, wood).position.set(
			MURAL.x + side * (SHELF.wide / 2 - 0.12),
			SHELF.y - SHELF.thick - 0.08,
			MURAL.z + SHELF.deep * 0.4,
		)
	const can = canKit(own)
	const slots = PAINTS.map((_, i) => ({
		x: MURAL.x + (i - (PAINTS.length - 1) / 2) * 0.34,
		y: SHELF.y,
		z: MURAL.z + SHELF.deep * 0.55,
	}))
	const shelved = slots.map((slot, i) => {
		const group = can(i)
		group.scale.set(CAN.radius, CAN.tall / 3.84, CAN.radius)
		group.position.set(slot.x, slot.y, slot.z)
		group.rotation.y = i * 1.9
		root.add(group)
		return group
	})
	scene.add(root)

	let offered = false
	let t = 0
	signal.addEventListener(
		'abort',
		() => {
			root.removeFromParent()
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)

	// Which place on the shelf the eye rests on, within reach, or null.
	function aimed({ x, y, z, yaw, pitch }) {
		x -= east
		if (Math.hypot(x - MURAL.x, z - MURAL.z) > CAN.reach + 1) return null
		const dx = -Math.sin(yaw) * Math.cos(pitch)
		const dy = Math.sin(pitch)
		const dz = -Math.cos(yaw) * Math.cos(pitch)
		let best = null
		for (const [i, slot] of slots.entries()) {
			const sx = slot.x - x,
				sy = slot.y + CAN.tall / 2 - y,
				sz = slot.z - z
			const along = sx * dx + sy * dy + sz * dz
			if (along <= 0 || along > CAN.reach) continue
			const off = Math.hypot(sx - dx * along, sy - dy * along, sz - dz * along)
			if (off < CAN.aim && (!best || off < best.off)) best = { i, off }
		}
		return best ? best.i : null
	}

	return {
		...(regional && mapKey(map, place)),
		// The plaster as a stone of its own, so that paint lands on its face and not on the rock behind.
		plaster: {
			x: MURAL.x + east,
			z: MURAL.z + MURAL.proud / 2,
			halfX: MURAL.wide / 2 + 0.15,
			halfZ: MURAL.proud / 2,
			bottom: MURAL.y - 0.15,
			height: MURAL.y + MURAL.tall + 0.15,
		},
		aimed,
		// Whether a click would take a can from the shelf or set one back on it.
		get offers() {
			return offered
		},
		update(dt, sight, player, hand, busy) {
			if (!dt) return
			t += dt
			offered = !busy && aimed(sight) !== null
			for (const [i, group] of shelved.entries()) group.visible = i !== hand
			if (Math.hypot(player.x - east - MURAL.x, player.z - MURAL.z) > 40) return
			const [u, v] = place(player.x, player.y, player.z)
			you.position.x = MURAL.x + (u - 0.5) * MURAL.wide
			you.position.y = MURAL.y + (1 - v) * MURAL.tall + 0.03
			scarf.rotation.z = sight.yaw
			const beat = (t % 2.6) / 1.3
			ring.visible = beat < 1
			ring.scale.setScalar(0.05 + 0.17 * beat)
			youInks[3].opacity = 0.85 * (1 - beat)
			const dim = 1 - 0.45 * night.value
			youInks.forEach((ink, i) => ink.color.set(PALETTE[roles[i]]).multiplyScalar(dim))
		},
	}
}

// The paper on the walk and the plaster in the hollow share one print.
function mapKey(map, place) {
	const paper = map.image
	const size = paper.width
	const copy = () => {
		const sheet = paper.cloneNode()
		sheet.getContext('2d').drawImage(paper, 0, 0)
		return sheet
	}
	const base = copy()
	const c = paper.getContext('2d')
	const colours = { lagoon: '#176b83', indigo: '#55448d', porcelain: '#286447', sienna: '#a23f29' }
	let names
	return {
		mark(gates, won) {
			names = gates.map((g) => g.title).join(', ')
			c.drawImage(base, 0, 0)
			c.textBaseline = 'middle'
			c.textAlign = 'center'
			gates.forEach((gate, i) => {
				const { road, number, name, at } = gate
				const x = 304 + i * 480
				c.fillStyle = colours[road.clay]
				c.font = '74px Redaction-35-Bold, serif'
				c.fillText(`${road.name} ${number}`, x, 146, 460)
				c.font = '62px Redaction-20-Regular, serif'
				c.fillStyle = INK
				c.fillText(won(gate) ? 'Complete' : name, x, 222, 450)
				if (won(gate)) return
				const [u, v] = place(at.x, at.y, at.z)
				c.beginPath()
				c.arc(u * size, v * size, 59, 0, Math.PI * 2)
				c.fillStyle = colours[road.clay]
				c.fill()
				c.strokeStyle = '#fff7e6'
				c.lineWidth = 9
				c.stroke()
				c.fillStyle = '#fff7e6'
				c.font = '66px Redaction-35-Bold, serif'
				c.fillText(road.name[0] + number, u * size, v * size + 4)
			})
			map.needsUpdate = true
		},
		sheet(player) {
			const sheet = copy()
			sheet.className = 'jars-world-map'
			sheet.setAttribute('aria-label', names)
			const dot = sheet.getContext('2d')
			const [u, v] = place(player.x, player.y, player.z)
			dot.translate(u * size, v * size)
			dot.rotate(-player.yaw)
			dot.beginPath()
			dot.moveTo(0, -65)
			dot.lineTo(32, 26)
			dot.lineTo(0, 12)
			dot.lineTo(-32, 26)
			dot.closePath()
			dot.fillStyle = '#fff7e6'
			dot.strokeStyle = INK
			dot.lineWidth = 10
			dot.stroke()
			dot.fill()
			return sheet
		},
	}
}
