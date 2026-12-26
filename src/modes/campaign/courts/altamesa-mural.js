import * as THREE from 'three'
import { noise, onBus } from '../../../core/audio.js'
import { PALETTE, hex } from '../../../core/style.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import T from '../tune.js'
import { pigment } from './architecture-view.js'
import { clayColors } from './light.js'
import { night } from './night.js'

// Somebody has drawn the whole World on the north wall of Altamesa's hollow, east of the passage,
// and you are in the picture: a small cream dot that walks when you walk. Three cans of paint
// stand on a shelf beneath it. Look at one and click to take it up, and your ball waits in its
// place. Hold the button and the can paints wherever you look; a right-click takes back the last
// line, and held down it goes on taking them back. Click the shelf to set the can down, or just
// walk off, and it goes home by itself and the ball is in your hand again.
// The paint is a glaze over the plaster and the drawing is ink, so no amount of it hides the map.
// Nothing here is kept in the save: the wall is clean again on your next visit.

export const MURAL = {
	x: 76.9,
	y: 2.95,
	z: 61,
	wide: 3.4,
	tall: 3.4,
	proud: 0.05,
}
const SHELF = { y: 2.42, wide: 1.2, deep: 0.2, thick: 0.045 }
const CAN = { radius: 0.05, tall: 0.19, reach: 2.6, aim: 0.14 }
// Each can's cap and its paint, by palette role.
const PAINTS = ['gabanBand', 'seaTeal', 'enamelDusk']
const SPRAY = { far: 7, near: 0.045, spread: 0.022, strokes: 240, dabs: 16000 }
const LEAVE = 9 // metres from the wall at which a can you still hold goes home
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

function drawWorld(islands) {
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
	const span = Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0, 1)
	const scale = (size - 2 * margin) / span
	const left = (size - (bounds.x1 - bounds.x0) * scale) / 2 - bounds.x0 * scale
	const up = (size - (bounds.y1 - bounds.y0) * scale) / 2 - bounds.y0 * scale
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
			if (land[j * cells + i] || land[j * cells + i + 1] || roll() < 0.3) continue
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

// A soft round of paint with a few stray drops about it.
function dabOf(colour) {
	const size = 64
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = size
	const c = canvas.getContext('2d')
	const fade = c.createRadialGradient(32, 32, 0, 32, 32, 32)
	const { r, g, b } = new THREE.Color(colour)
	const rgb = `${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}`
	fade.addColorStop(0, `rgba(${rgb}, 0.6)`)
	fade.addColorStop(0.45, `rgba(${rgb}, 0.42)`)
	fade.addColorStop(0.8, `rgba(${rgb}, 0.08)`)
	fade.addColorStop(1, `rgba(${rgb}, 0)`)
	c.fillStyle = fade
	c.fillRect(0, 0, size, size)
	c.fillStyle = `rgba(${rgb}, 0.5)`
	for (let i = 0; i < 26; i++) {
		const a = i * 2.4
		const far = 20 + ((i * 7) % 11)
		c.fillRect(32 + Math.cos(a) * far, 32 + Math.sin(a) * far, 1.5, 1.5)
	}
	return canvas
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

export function altamesaMural(scene, signal, islands) {
	const root = new THREE.Group()
	root.name = 'altamesa-mural'
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const part = (geometry, material, parent = root) => {
		const mesh = new THREE.Mesh(geometry, material)
		parent.add(mesh)
		return mesh
	}

	const { map, place } = drawWorld(islands)
	own(map)
	const picture = glazeOver(map, 3)
	own(picture.geometry)
	own(picture.material)
	root.add(picture)

	// The paint is a sheet of its own under the same glaze.
	const sheet = document.createElement('canvas')
	sheet.width = sheet.height = 1024
	const wet = sheet.getContext('2d')
	const paintMap = own(new THREE.CanvasTexture(sheet))
	paintMap.anisotropy = 4
	const paint = glazeOver(paintMap, 2)
	own(paint.geometry)
	own(paint.material)
	root.add(paint)
	const dabs = PAINTS.map((role) => dabOf(PALETTE[role]))
	const strokes = []
	function stamp(colour, u, v, r, strength) {
		const d = r * sheet.width
		wet.globalAlpha = strength
		wet.drawImage(dabs[colour], u * sheet.width - d, v * sheet.height - d, 2 * d, 2 * d)
	}
	function repaint() {
		wet.globalAlpha = 1
		wet.fillStyle = '#fff'
		wet.fillRect(0, 0, sheet.width, sheet.height)
		for (const { colour, marks } of strokes)
			for (let i = 0; i < marks.length; i += 4)
				stamp(colour, marks[i], marks[i + 1], marks[i + 2], marks[i + 3])
		paintMap.needsUpdate = true
	}
	repaint()

	// You, in the picture: a cream dot ringed in ink, with a red scarf end pointing the way you face.
	const you = new THREE.Group()
	const flat = (colour) =>
		own(
			new THREE.MeshBasicMaterial({
				color: colour,
				transparent: true,
				depthWrite: false,
			}),
		)
	const youInks = [
		flat(PALETTE.ink),
		flat(PALETTE.yours),
		flat(PALETTE.gabanBand),
		flat(PALETTE.yours),
	]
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

	// The shelf, the three cans and the place a ball can wait.
	const wood = own(makeStyleMaterial('driftwood'))
	const tin = own(makeStyleMaterial('cream'))
	const nozzle = own(makeStyleMaterial('ink', { flat: true }))
	const caps = PAINTS.map((role) => own(makeStyleMaterial(role)))
	const shelf = part(own(new THREE.BoxGeometry(SHELF.wide, SHELF.thick, SHELF.deep)), wood)
	shelf.position.set(MURAL.x, SHELF.y - SHELF.thick / 2, MURAL.z + SHELF.deep / 2)
	const bracket = own(new THREE.BoxGeometry(0.05, 0.16, SHELF.deep * 0.8))
	for (const side of [-1, 1])
		part(bracket, wood).position.set(
			MURAL.x + side * (SHELF.wide / 2 - 0.12),
			SHELF.y - SHELF.thick - 0.08,
			MURAL.z + SHELF.deep * 0.4,
		)
	// One can, a metre tall and two across, to be scaled to the shelf or to the hand.
	const tinShape = own(new THREE.CylinderGeometry(1, 1, 3, 14).translate(0, 1.5, 0))
	const bandShape = own(new THREE.CylinderGeometry(1.03, 1.03, 0.9, 14).translate(0, 1.55, 0))
	const capShape = own(new THREE.CylinderGeometry(0.62, 0.98, 0.55, 14).translate(0, 3.27, 0))
	const nozzleShape = own(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 8).translate(0, 3.69, 0))
	function can(colour) {
		const group = new THREE.Group()
		part(tinShape, tin, group)
		part(bandShape, caps[colour], group)
		part(capShape, caps[colour], group)
		part(nozzleShape, nozzle, group)
		return group
	}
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
	const waiting = part(
		own(new THREE.SphereGeometry(T.ballRadius, 18, 12)),
		own(makeStyleMaterial('ammo')),
	)
	waiting.visible = false
	scene.add(root)

	let holding = null // which can is in your hand
	let spraying = null // { latched } while paint is coming out
	let stroke = null // the line being painted
	let last = null // where the paint last landed
	let hiss = 0
	let undoing = null // seconds the right button has been down
	let offered = false
	let t = 0
	let hands = null

	const sound = (play) => onBus('world', play)
	const rattle = () =>
		sound(() => {
			for (const [i, from] of [2600, 3100, 2400].entries())
				setTimeout(() => noise({ from, to: from * 0.8, dur: 0.04, gain: 0.08, q: 6 }), i * 70)
		})
	const clink = () => sound(() => noise({ from: 1900, to: 900, dur: 0.07, gain: 0.1, q: 5 }))

	// What the eye rests on: a place on the shelf within reach, or a spot on the plaster.
	function aimOf({ x, y, z, yaw, pitch }) {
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
			if (off < CAN.aim && (!best || off < best.off)) best = { kind: 'can', i, off }
		}
		if (best || dz >= -0.05) return best
		const far = (face - z) / dz
		if (far <= 0 || far > SPRAY.far) return null
		const u = (x + dx * far - MURAL.x) / MURAL.wide + 0.5
		const v = 1 - (y + dy * far - MURAL.y) / MURAL.tall
		if (u < 0 || u > 1 || v < 0 || v > 1) return null
		return { kind: 'wall', u, v, far }
	}

	function stop() {
		spraying = stroke = last = null
	}
	function putDown() {
		if (holding === null) return
		holding = null
		stop()
		undoing = null
		clink()
	}
	function take(i) {
		stop()
		holding = i
		rattle()
	}

	function spray(aim) {
		if (!stroke) {
			stroke = { colour: holding, marks: [] }
			strokes.push(stroke)
		}
		const r = (SPRAY.near + SPRAY.spread * aim.far) / MURAL.wide
		const strength = THREE.MathUtils.clamp(1.15 - aim.far * 0.13, 0.35, 1)
		const from = last ?? aim
		const steps = Math.min(
			40,
			Math.max(1, Math.ceil(Math.hypot(aim.u - from.u, aim.v - from.v) / (r * 0.3))),
		)
		for (let k = 1; k <= steps; k++) {
			const u = from.u + ((aim.u - from.u) * k) / steps
			const v = from.v + ((aim.v - from.v) * k) / steps
			stroke.marks.push(u, v, r, strength)
			stamp(stroke.colour, u, v, r, strength)
		}
		last = aim
		paintMap.needsUpdate = true
		// The oldest lines dry into the wall and are forgotten when there are too many to keep.
		let count = 0
		for (const s of strokes) count += s.marks.length / 4
		if (strokes.length > SPRAY.strokes || count > SPRAY.dabs) {
			strokes.shift()
			repaint()
		}
	}

	function undo() {
		stop()
		if (!strokes.pop()) return
		repaint()
		sound(() => noise({ from: 700, to: 1500, dur: 0.09, gain: 0.05, q: 1.5 }))
	}

	signal.addEventListener(
		'abort',
		() => {
			root.removeFromParent()
			for (const group of hands ?? []) group.removeFromParent()
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)

	return {
		get holding() {
			return holding !== null
		},
		// Whether a click would take up, change or set down a can.
		get offers() {
			return offered
		},
		// A click or a tap. True when the wall has taken it and no ball is to be thrown. A finger, having
		// no button to hold down, starts the paint with one tap and stops it with the next.
		press(sight, button) {
			const aim = aimOf(sight)
			if (holding === null) {
				if (aim?.kind !== 'can') return false
				take(aim.i)
				return true
			}
			if (aim?.kind === 'can') {
				if (aim.i === holding) putDown()
				else take(aim.i)
			} else if (spraying?.latched && !button) stop()
			else {
				stop()
				spraying = { latched: !button }
			}
			return true
		},
		release() {
			if (spraying && !spraying.latched) stop()
		},
		// A right-click with a can in hand. True when it was the wall's to answer.
		undo() {
			if (holding === null) return false
			undo()
			undoing = 0
			return true
		},
		releaseUndo() {
			undoing = null
		},
		update(dt, sight, player, busy) {
			if (!dt) {
				stop()
				undoing = null
				return
			}
			t += dt
			const away = Math.hypot(player.x - MURAL.x, player.z - MURAL.z)
			if (holding !== null && (busy || away > LEAVE)) putDown()
			const aim = busy || away > LEAVE ? null : aimOf(sight)
			offered = aim?.kind === 'can'
			if (spraying && aim?.kind === 'wall') {
				spray(aim)
				if ((hiss -= dt) <= 0) {
					hiss = 0.07
					sound(() => noise({ from: 5200, to: 4300, dur: 0.11, gain: 0.035, q: 0.6 }))
				}
			} else last = null
			if (undoing !== null) {
				const before = undoing
				undoing += dt
				if (undoing > 0.5 && Math.floor(undoing / 0.16) > Math.floor(before / 0.16)) undo()
			}

			shelved.forEach((group, i) => (group.visible = i !== holding))
			waiting.visible = holding !== null && player.held !== null
			if (waiting.visible) {
				const slot = slots[holding]
				waiting.position.set(slot.x, slot.y + T.ballRadius, slot.z)
			}

			if (away > 40) return
			const [u, v] = place(player.x, player.y, player.z)
			you.position.x = MURAL.x + (u - 0.5) * MURAL.wide
			you.position.y = MURAL.y + (1 - v) * MURAL.tall + 0.03
			scarf.rotation.z = sight.yaw
			const beat = (t % 2.6) / 1.3
			ring.visible = beat < 1
			ring.scale.setScalar(0.05 + 0.17 * beat)
			youInks[3].opacity = 0.85 * (1 - beat)
			const dim = 1 - 0.45 * night.value
			youInks[0].color.set(PALETTE.ink).multiplyScalar(dim)
			youInks[1].color.set(PALETTE.yours).multiplyScalar(dim)
			youInks[2].color.set(PALETTE.gabanBand).multiplyScalar(dim)
			youInks[3].color.set(PALETTE.yours).multiplyScalar(dim)
		},
		// After the glove is drawn: the can stands in it where the ball would lie.
		dress(hand) {
			if (!hands) {
				hands = PAINTS.map((_, i) => {
					const group = can(i)
					hand.ball.parent.add(group)
					return group
				})
			}
			for (const [i, group] of hands.entries()) {
				group.visible = i === holding
				if (!group.visible) continue
				const { ball } = hand
				if (!ball.geometry.boundingSphere) ball.geometry.computeBoundingSphere()
				const r = ball.geometry.boundingSphere.radius * ball.scale.x
				group.scale.set(r * 0.62, r * 0.62, r * 0.62)
				group.position.copy(ball.position)
				group.position.y -= r * 0.75
				group.rotation.set(spraying ? -0.5 : -0.18, 0.5, 0.1)
				ball.visible = false
			}
		},
	}
}
