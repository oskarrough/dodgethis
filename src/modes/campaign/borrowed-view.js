import * as THREE from 'three'
import { FORWARD_LAYER } from '../../core/stylepass.js'
import { easeOver } from './creatures/motion.js'

// If the side bell still hangs dull this long after the last bell rang, two footprints come up in the paving
// behind it, where you want to be standing. Lose twice, even with a walk outside between, and they
// are there from the start.
let rounds = 0
const patience = 6 // seconds of world time
const soon = 1.4 // and until the first win in the World
const BEADS = 48
const burst = 0.9 // seconds of world time a ringing bell sparkles
// Where to stand for the side bell and, until the first win in the World, for the last one too,
// by the bells' order in the encounter.
const stands = new Map([
	[1, { x: -9.3, z: 3.4 }],
	[2, { x: -2.35, z: 6.7 }],
])

function sole(mirror) {
	const shape = new THREE.Shape()
	shape.absellipse(0, 0.13, 0.1, 0.17, 0, Math.PI * 2)
	const heel = new THREE.Shape()
	heel.absellipse(-0.01 * mirror, -0.15, 0.075, 0.09, 0, Math.PI * 2)
	return new THREE.ShapeGeometry([shape, heel], 14).rotateX(-Math.PI / 2)
}

export function addBorrowedView(layout, keep, jar, placed, wayOut, first) {
	const paint = keep(
		new THREE.MeshBasicMaterial({
			color: new THREE.Color(3.4, 2.1, 0.5),
			transparent: true,
			depthWrite: false,
		}),
	)
	const gleam = keep(
		new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.1, 0.5), side: THREE.DoubleSide }),
	)
	const feet = new THREE.Group()
	for (const s of [-1, 1]) {
		const foot = new THREE.Mesh(keep(sole(s)), paint)
		foot.layers.set(FORWARD_LAYER)
		foot.position.x = 0.17 * s
		foot.rotation.y = -0.16 * s
		feet.add(foot)
	}
	feet.scale.setScalar(2.4) // seen low across the floor, true to size they are only a glint
	layout.add(feet)

	// A bell that comes on throws out a crown of gold strokes, as wide as a doorway.
	const spark = keep(new THREE.CircleGeometry(0.5, 4).scale(0.16, 1, 1))
	const crowns = placed
		.filter((d) => d.device === 'target')
		.map((d) => {
			const crown = new THREE.Group()
			crown.position.set(d.x, d.centre, d.z)
			const strokes = Array.from({ length: 12 }, (_, i) => {
				const stroke = new THREE.Mesh(spark, gleam)
				stroke.layers.set(FORWARD_LAYER)
				stroke.rotation.z = (-i * Math.PI) / 6
				crown.add(stroke)
				return stroke
			})
			layout.add(crown)
			return { crown, strokes }
		})

	// Until the first win a replay beads the path of her last throw, from her mouth to whatever it hit,
	// so you see what hit you and where it came from. The live round only notes where the ball has been.
	const path = []
	let thrown = null
	const beads =
		first && new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.16, 10, 8)), gleam, BEADS)
	if (beads) {
		beads.layers.set(FORWARD_LAYER)
		beads.frustumCulled = false
		beads.count = 0
		layout.add(beads)
	}
	const bead = new THREE.Matrix4()
	function trace(balls, t, live) {
		beads.count = 0
		if (live) {
			const ball = balls.findLast(([, , , , mine]) => !mine)
			if (!ball) return
			const [id, x, y, z, , , , , bounced] = ball
			if (id !== thrown) {
				thrown = id
				path.length = 0
			}
			if (bounced) return
			const last = path.at(-1)
			if (path.length < BEADS && !(last && Math.hypot(x - last.x, y - last.y, z - last.z) < 0.4))
				path.push({ t, x, y, z })
			return
		}
		for (const p of path)
			if (p.t <= t) beads.setMatrixAt(beads.count++, bead.makeTranslation(p.x, p.y, p.z))
		beads.instanceMatrix.needsUpdate = true
	}

	// And in the live round a row of dots on the paving shows the way her next ball will go (`sim.sight`):
	// red to your feet, or gold to the bell it will ring. They run from her towards you.
	const line =
		first &&
		new THREE.InstancedMesh(
			keep(new THREE.CircleGeometry(0.18, 16).rotateX(-Math.PI / 2)),
			keep(new THREE.MeshBasicMaterial()),
			BEADS,
		)
	const toBell = new THREE.Color(3.4, 2.1, 0.5)
	const toYou = new THREE.Color(0.95, 0.03, 0.05)
	if (line) {
		line.layers.set(FORWARD_LAYER)
		line.frustumCulled = false
		for (let i = 0; i < BEADS; i++) line.setColorAt(i, toYou)
		line.count = 0
		layout.add(line)
	}
	const apart = 0.62 // metres between dots
	function aimLine(sight, t) {
		line.count = 0
		if (!sight) return
		let gap = apart * (1 - ((t * 1.6) % 1))
		const { path, bell } = sight
		for (let i = 1; i < path.length && line.count < BEADS; i++) {
			const a = path[i - 1],
				b = path[i]
			gap += Math.hypot(b.x - a.x, b.z - a.z)
			if (gap < apart) continue
			gap -= apart
			line.setColorAt(line.count, bell === undefined ? toYou : toBell)
			line.setMatrixAt(line.count++, bead.makeTranslation(b.x, 0.035, b.z))
		}
		line.instanceMatrix.needsUpdate = line.instanceColor.needsUpdate = true
	}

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
		reset() {
			rounds++
			path.length = 0
			thrown = null
		},
		draw({ devices, balls, sight, held, t }, eye, live) {
			if (line) aimLine(live ? sight : null, t)
			if (beads) trace(balls, t, live)
			crowns.forEach(({ crown, strokes }, i) => {
				const k = (t - (devices?.litAt?.[i] ?? -Infinity)) / burst
				crown.visible = k >= 0 && k < 1
				if (!crown.visible) return
				crown.rotation.y = Math.atan2(eye.x - crown.position.x, eye.z - crown.position.z)
				const out = 0.8 + 1.3 * (1 - (1 - k) ** 3)
				strokes.forEach((stroke, n) => {
					const a = (n * Math.PI) / 6
					stroke.position.set(Math.sin(a) * out, Math.cos(a) * out, 0)
					stroke.scale.setScalar((n % 2 ? 0.6 : 1) * (1 - k * k))
				})
			})
			const next = devices ? [1, 2].find((i) => !devices.targets[i]) : undefined
			// With a ball in your hand you had better throw it, so then they are gone.
			const waiting = first ? !!next && held === null : next === 1
			if (waiting) {
				const { x, z } = stands.get(next)
				feet.position.set(x, 0.03, z) // the paving is a sheet at 0.018
				feet.rotation.y = Math.atan2(x - jar.x, z - jar.z) // toes towards her open post
			}
			const last = Math.max(...(devices?.litAt ?? []))
			const late = Number.isFinite(last) ? t - last - (first ? soon : patience) : -1
			const age = !waiting ? -1 : rounds > 2 ? t : late
			feet.visible = age > 0
			paint.opacity = easeOver(age, 0, 1.2) * (0.72 + 0.28 * Math.sin(age * 3))
		},
	}
}
