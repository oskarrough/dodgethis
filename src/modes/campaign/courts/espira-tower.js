import * as THREE from 'three'
import { addSpan, addTerrace, makeSegment } from './arch-route.js'
import { pigment } from './architecture-view.js'
import {
	SQUARE,
	along,
	head,
	headAt,
	headPoint,
	length,
	lipAt,
	scutes,
	tower,
} from './espira-coil.js'
import { clayColors } from './light.js'

// A round tower south-east of the Aqueduct, with Espira asleep round it. A short bridge leaves the
// Aqueduct's east edge and turns south to her court. Her back is the only stair: what you walk on is
// cut here, scute by scute, from the same line she is drawn on (espira-coil.js), and never moves.

export const espiraGap = [11, 1.7] // island-level-2 local z

const { x: cx, z: cz, court, half, drum, roof } = tower
const { cos, sin, PI } = Math
const TAU = 2 * PI
const base = -16
const bridgeX = 17.5

// Where the crown hangs when she isn't wearing it, in reach of her nose.
export const crownPost = { x: 26.6, z: 101.9, foot: roof, top: roof + 1.35 }

// A sector's worth of strips along Z, one for each course of her back or edge.
function wedge(solid, corners, bottom, top, strip) {
	const xs = corners.map(([x]) => x)
	const x0 = Math.min(...xs),
		x1 = Math.max(...xs)
	const count = Math.max(1, Math.round((x1 - x0) / strip))
	const w = (x1 - x0) / count
	for (let i = 0; i < count; i++) {
		const x = x0 + (i + 0.5) * w
		const cuts = []
		for (let j = 0; j < corners.length; j++) {
			const [ax, az] = corners[j],
				[bx, bz] = corners[(j + 1) % corners.length]
			if (ax <= x !== bx <= x) cuts.push(az + ((x - ax) / (bx - ax)) * (bz - az))
		}
		if (cuts.length < 2) continue
		const z0 = Math.min(...cuts),
			z1 = Math.max(...cuts)
		// The least overlap closes the seams between neighbours.
		solid(x, (z0 + z1) / 2, w + 0.02, z1 - z0 + 0.04, bottom, top)
	}
}

// Her back and her raised outer edge, as solid as stone and as still.
export function espiraSolids() {
	const boxes = []
	const solid = (x, z, w, d, bottom, height) =>
		boxes.push({ x, z, halfX: w / 2, halfZ: d / 2, bottom, height })
	const at = (s, across) => {
		const p = along(s)
		return [p.x + across * p.wide * p.outX, p.z + across * p.wide * p.outZ]
	}
	for (const { from, to, top } of scutes) {
		const parts = Math.max(1, Math.round((to - from) / 1.5))
		for (let i = 0; i < parts; i++) {
			const a = from + ((to - from) * i) / parts,
				b = from + ((to - from) * (i + 1)) / parts
			const { deep } = along((a + b) / 2)
			const bottom = Math.max(court - 0.2, top - deep)
			// Each runs on a little under the next, so no seam lets a foot through.
			const on = Math.min(length, b + 0.3)
			wedge(solid, [at(a, -1), at(a, 1), at(on, 1), at(on, -1)], bottom, top, 0.36)
		}
		const lip = lipAt((from + to) / 2)
		if (lip < 0.06) continue
		const bits = Math.ceil((to - from) / 0.5)
		for (let i = 0; i < bits; i++) {
			const [x, z] = at(from + ((to - from) * (i + 0.5)) / bits, 0.93)
			solid(x, z, 0.42, 0.42, top - 0.3, top + lip)
		}
	}
	// Her head, in columns, each from the jaw to the brow there.
	const cell = 0.24
	for (let z = -0.4; z < 3.1; z += cell) {
		const { wide, top, low } = headAt(z)
		const n = Math.ceil((2 * wide) / cell)
		for (let i = 0; i < n; i++) {
			const x = (((i + 0.5) / n) * 2 - 1) * wide
			const tall = (1 - Math.abs(x / wide) ** (2 / SQUARE)) ** (SQUARE / 2) * ((top - low) / 2)
			const crest = headPoint([x, (top + low) / 2 + tall, z])
			const jaw = headPoint([x, (top + low) / 2 - tall, z])
			const w = cell * head.size * 1.25
			solid((crest[0] + jaw[0]) / 2, (crest[2] + jaw[2]) / 2, w, w, jaw[1], crest[1])
		}
	}
	return boxes
}

const round = (profile, tint, from = 0, sweep = TAU, segments = 48) =>
	pigment(
		new THREE.LatheGeometry(
			profile.map(([r, y]) => new THREE.Vector2(r, y)),
			segments,
			PI / 2 - from - sweep,
			sweep,
		)
			.toNonIndexed()
			.translate(cx, 0, cz),
		clayColors[tint],
	)

function niche(turn, sill, width, height, proud, tint) {
	const shape = new THREE.Shape()
	shape.moveTo(-width / 2, 0)
	shape.lineTo(width / 2, 0)
	shape.lineTo(width / 2, height - width / 2)
	shape.absarc(0, height - width / 2, width / 2, 0, PI)
	const g = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 10 })
	const a = turn * TAU
	g.translate(0, sill, drum - 0.5 + proud).rotateY(PI / 2 - a)
	return pigment((g.index ? g.toNonIndexed() : g).translate(cx, 0, cz), clayColors[tint])
}

// Turns climbed from east, to place the windows over her back.
function turnsAt(s) {
	const p = along(s)
	const turn = Math.atan2(p.z - cz, p.x - cx) / TAU
	return turn + Math.round((s / length) * 3 - turn)
}

function roundTower(parts, collision) {
	// Slabs with their corners round the drum, as a walkable dome's courses are cut.
	const column = (r, low, top) => {
		for (let j = 0; j < 8; j++) {
			const a = ((j + 0.5) * PI) / 16
			collision.block('sand', cx, cz, 2 * r * cos(a), 2 * r * sin(a), low, top)
		}
	}
	column(drum, base, roof)
	parts.push(
		round(
			[
				[drum, court - 1],
				[drum, roof - 0.5],
				[drum + 0.06, roof - 0.42],
				[drum + 0.06, roof - 0.06],
				[drum, roof],
			],
			'sand',
		),
		round(
			[
				[drum, roof],
				[2.6, roof],
			],
			'biscuit',
		),
		round(
			[
				[2.6, roof],
				[2.45, roof + 0.012],
				[0, roof + 0.012],
			],
			'celadon',
		),
	)
	// Windows looking out over her back on each turn.
	for (const turn of [0.12, 0.4, 0.64, 0.88]) {
		for (const storey of [0, 1, 2]) {
			const s = scutes.findLast((c) => {
				const u = turnsAt((c.from + c.to) / 2)
				return u < turn + storey + 0.5 && Math.abs(((u - turn + 0.5) % 1) - 0.5) < 0.05
			})
			if (!s || s.top > roof - 2.4) continue
			parts.push(
				niche(turn, s.top + 0.75, 0.95, 1.6, 0.05, 'porcelain'),
				niche(turn, s.top + 0.88, 0.7, 1.36, 0.09, 'umber'),
			)
		}
	}
	// A parapet round the open half of the roof, from her head to the top of the stair.
	const from = 0.71 * TAU,
		sweep = 0.29 * TAU
	parts.push(
		round(
			[
				[drum - 0.4, roof - 0.02],
				[drum - 0.4, roof + 0.44],
				[drum - 0.33, roof + 0.5],
				[drum - 0.05, roof + 0.5],
				[drum + 0.02, roof + 0.44],
				[drum + 0.02, roof - 0.05],
			].reverse(),
			'celadon',
			from,
			sweep,
			24,
		),
	)
	for (let i = 0; i < 24; i++) {
		const a = from + (sweep * (i + 0.5)) / 24
		const r = drum - 0.2
		collision.block('celadon', cx + r * cos(a), cz + r * sin(a), 0.5, 0.5, roof - 0.1, roof + 0.5)
	}
	// Where the stair meets the roof, the seam between her side and the round wall is closed.
	for (let turn = 0.01; turn < 0.32; turn += 0.01) {
		const a = turn * TAU
		collision.block('sand', cx + drum * cos(a), cz + drum * sin(a), 0.6, 0.6, roof - 0.4, roof)
	}
}

export function buildEspiraTower(collision) {
	const parts = []
	const tail = makeSegment('espira', (local) => {
		addTerrace(local, collision, {
			cx,
			cz,
			y: court,
			w: 2 * half,
			d: 2 * half,
			clay: 'biscuit',
			kerb: 'celadon',
			plinthDepth: 1.4,
			gaps: { north: [[bridgeX, 1.7]] },
		})
		for (const side of [-1, 0, 1])
			local.vault('oxide', cx + side * 7, cz, 7, 2 * half - 0.6, base, court - 1.2, 2.6, -5.5, {
				rise: 3.4,
				bevel: 0.14,
			})
		roundTower(parts, collision)
		const { x, z, foot, top } = crownPost
		local.block('biscuit', x, z, 0.5, 0.5, foot, foot + 0.2, 0.05)
		local.block('celadon', x, z, 0.16, 0.16, foot + 0.1, top, 0.03)
		local.block('sand', x, z, 0.3, 0.3, top - 0.08, top, 0.03)
		collision.block('celadon', x, z, 0.24, 0.24, foot, top)
	})
	tail.parts = parts
	tail.solids = espiraSolids()
	collision.geometry.stonework.push(...tail.solids)

	const bridge = makeSegment('espira-bridge', (local) => {
		const landing = { x: bridgeX, z: 84.5, w: 4.2, d: 4.2 }
		addSpan(local, collision, {
			from: [11.25, court, landing.z],
			to: [landing.x - landing.w / 2, court, landing.z],
			width: 3.2,
		})
		addTerrace(local, collision, {
			cx: landing.x,
			cz: landing.z,
			y: court,
			w: landing.w,
			d: landing.d,
			clay: 'sand',
			kerb: 'biscuit',
			gaps: { west: [[landing.z, 1.6]], south: [[landing.x, 1.6]] },
		})
		addSpan(local, collision, {
			from: [bridgeX, court, landing.z + landing.d / 2],
			to: [bridgeX, court, cz - half],
			width: 3.2,
		})
	})
	bridge.joins = [2]
	return [tail, bridge]
}
