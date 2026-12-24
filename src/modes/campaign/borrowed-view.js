import * as THREE from 'three'
import { FORWARD_LAYER } from '../../core/stylepass.js'
import { easeOver } from './creatures/motion.js'

// The side bell is the hard one: only her flat throw rings it, and only past a few flagstones.
// If it still hangs dull this long after the last bell rang, two footprints come up in the paving
// where you want to be standing. By then she has had about two flat throws at you.
// Lose twice and they are there from the start.
const patience = 13 // seconds of world time
const burst = 0.9 // seconds of world time a ringing bell sparkles
const stand = { x: -8.9, z: 0.9 }
const side = 1 // the side bell, in the encounter's order

function sole(mirror) {
	const shape = new THREE.Shape()
	shape.absellipse(0, 0.13, 0.1, 0.17, 0, Math.PI * 2)
	const heel = new THREE.Shape()
	heel.absellipse(-0.01 * mirror, -0.15, 0.075, 0.09, 0, Math.PI * 2)
	return new THREE.ShapeGeometry([shape, heel], 14).rotateX(-Math.PI / 2)
}

export function addBorrowedView(layout, keep, jar, placed, wayOut) {
	let rounds = 0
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
	feet.position.set(stand.x, 0.03, stand.z) // the paving is a sheet at 0.018
	feet.rotation.y = Math.atan2(stand.x - jar.x, stand.z - jar.z) // toes towards her open post
	for (const s of [-1, 1]) {
		const foot = new THREE.Mesh(keep(sole(s)), paint)
		foot.layers.set(FORWARD_LAYER)
		foot.position.x = 0.17 * s
		foot.rotation.y = -0.16 * s
		feet.add(foot)
	}
	feet.scale.setScalar(1.6) // seen low across the floor, true to size they are only a glint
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
		reset: () => void rounds++,
		draw(devices, t, eye) {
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
			const waiting = devices && !devices.targets[side]
			const last = Math.max(...(devices?.litAt ?? []))
			const late = Number.isFinite(last) ? t - last - patience : -1
			const age = !waiting ? -1 : rounds > 2 ? t : late
			feet.visible = age > 0
			paint.opacity = easeOver(age, 0, 1.2) * (0.72 + 0.28 * Math.sin(age * 3))
		},
	}
}
