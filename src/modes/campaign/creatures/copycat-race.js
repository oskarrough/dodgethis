import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { bridge as course, C } from './copycat-mind.js'
import { bump, easeOver } from './motion.js'

// Both ends are starts. The chequers run under your feet and hang from the kerbs overhead.
export function raceBanners(walk, signal, won, bridge = course) {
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
		red.push(box(0.08, 2.45, 0.08, 0, 1.55, side * 1.84))
		red.push(new THREE.SphereGeometry(0.09, 8, 5).translate(0, 2.8, side * 1.84))
	}
	for (let i = 0; i < 12; i++) {
		const z = (i - 5.5) * 0.3
		const y = 2.19 + 0.12 * (z / 1.65) ** 2
		red.push(box(0.04, 0.06, 0.301, 0, y + 0.4, z))
		for (let row = 0; row < 2; row++) {
			const check = checks[(i + row) % 2]
			check.push(box(0.025, 0.2, 0.3, 0, y + 0.1 + row * 0.2, z))
			check.push(box(0.26, 0.012, 3.2 / 12, (row - 0.5) * 0.26, 0.008, ((i - 5.5) * 3.2) / 12))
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
	prize.position.y = 2.39
	const other = banner.clone()
	const twin = prize.clone()
	banner.add(prize)
	other.add(twin)
	banner.position.set(bridge.x - C.line, bridge.y, bridge.z)
	other.position.set(bridge.x - bridge.length + C.line, bridge.y, bridge.z)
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
		// Out over the landing to meet the winner, then up onto the banner.
		const pin = dir > 0 ? twin : prize
		const rise = easeOver(age, 0.65, 0.7)
		pin.position.x = -dir * (3.4 + age * 2) * (1 - rise)
		pin.position.y = 0.25 + 1.12 * easeOver(age, 0, 0.25) + 0.3 * bump(age / 0.5) + 1.02 * rise
		pin.rotation.x = (1 - rise) * 0.3 * Math.sin(age * 12)
		pin.scale.setScalar(easeOver(age, 0, 0.18) + 0.5 * bump(age / 0.75))
	}
}
