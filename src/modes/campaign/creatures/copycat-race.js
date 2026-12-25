import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { bridge, ledge } from './copycat-mind.js'
import { bump, easeOver } from './motion.js'

// Chequers over the Copycat's wall and along the top of it, near either end: whichever is further off is the finish.
const half = ledge.wide / 2 + 0.05
const SIZE = 0.6 // of the rosette

export function raceBanners(walk, signal, won) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const mesh = (parts, role) => {
		const geometry = own(mergeGeometries(parts))
		for (const part of parts) part.dispose()
		return new THREE.Mesh(geometry, own(makeStyleMaterial(role, { flat: true })))
	}
	const banner = new THREE.Group()
	const red = []
	const checks = [[], []]
	const box = (width, height, depth, x, y, z) =>
		new THREE.BoxGeometry(width, height, depth).translate(x, y, z)
	for (const side of [-1, 1]) {
		red.push(box(0.06, 1.75, 0.06, 0, 0.8, side * half))
		red.push(new THREE.SphereGeometry(0.09, 8, 5).translate(0, 1.7, side * half))
	}
	for (let i = 0; i < 6; i++) {
		const z = ((i - 2.5) * half) / 3
		const y = 1.23 + 0.05 * (z / half) ** 2
		red.push(box(0.04, 0.05, half / 3, 0, y + 0.36, z))
		for (let row = 0; row < 2; row++) {
			const check = checks[(i + row) % 2]
			check.push(box(0.025, 0.17, half / 3, 0, y + 0.085 + row * 0.17, z))
			check.push(
				box(0.14, 0.012, ledge.wide / 6, (row - 0.5) * 0.14, 0.008, ((i - 2.5) * ledge.wide) / 6),
			)
		}
	}
	banner.add(mesh(red, 'gabanBand'), mesh(checks[0], 'cream'), mesh(checks[1], 'ink'))

	// A pleated red rosette with two tails and a cream star, the same from either side.
	const prize = new THREE.Group()
	const petals = []
	const star = new THREE.Shape()
	for (let i = 0; i < 5; i++) {
		petals.push(box(0.1, 0.65, 0.18, 0, 0, 0).rotateX((i * Math.PI) / 5))
	}
	star.moveTo(0, 0.23)
	for (let i = 1; i < 10; i++) {
		const r = i % 2 ? 0.11 : 0.23
		const a = (i * Math.PI) / 5
		star.lineTo(r * Math.sin(a), r * Math.cos(a))
	}
	for (const s of [-1, 1]) petals.push(box(0.08, 0.5, 0.16, 0, -0.37, 0).rotateX(s * 0.35))
	const badge = new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: false })
	prize.add(
		mesh(petals, 'gabanBand'),
		mesh([badge.translate(0, 0, -0.06).rotateY(Math.PI / 2)], 'cream'),
	)
	prize.visible = won
	prize.position.y = 1.4
	const other = banner.clone()
	prize.scale.setScalar(SIZE)
	const twin = prize.clone()
	banner.add(prize)
	other.add(twin)
	for (const [b, u] of [
		[banner, ledge.line],
		[other, bridge.length - ledge.line],
	]) {
		b.position.set(bridge.x - u, ledge.y, ledge.z)
	}
	walk.add(banner, other)
	signal.addEventListener(
		'abort',
		() => {
			walk.remove(banner, other)
			for (const thing of owned) thing.dispose()
		},
		{ once: true },
	)

	const prizes = [prize, twin]
	let age = Infinity
	let dir
	return (dt, winner) => {
		if (winner) {
			dir = winner
			age = 0
			for (const pin of prizes) pin.visible = true
		}
		if (age >= 1.35) return
		age = Math.min(1.35, age + dt)
		// From between its paddles, out over the road for you to see, then up on to the banner.
		const pin = dir > 0 ? twin : prize
		const rise = easeOver(age, 0.65, 0.7)
		pin.position.z = 1.1 * bump(age / 1.35)
		pin.position.x = -dir * 0.5 * bump(age / 1.35)
		pin.position.y = 0.6 + 0.8 * rise + 0.3 * bump(age / 0.5)
		pin.rotation.x = (1 - rise) * 0.3 * Math.sin(age * 12)
		pin.scale.setScalar(SIZE * (easeOver(age, 0, 0.18) + 0.5 * bump(age / 0.75)))
	}
}
