import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { cloth, dress, printNames, wear } from '../outfit.js'
import T from '../tune.js'

// On top of the Aqueduct's south parapet, to the right of the stair up from Potter's Yard.
// Nothing here stands on the paving, and a ball flies through the cloth, so it can't be trapped.
const line = { z: 86, foot: 1.3, from: 2.95, to: 7.75, height: 2.35, sag: 0.16 }
const pegged = [4.4, 6.3] // where the two tunics hang
const long = 1.45 // collar to hem, in metres
const wide = 0.68 // half the cloth a ball can strike, sleeves and all

const ropeAt = (x) => {
	const u = (x - line.from) / (line.to - line.from)
	return line.foot + line.height - line.sag * 4 * u * (1 - u)
}

// A saved game keeps what you wear first, then the line from left to right.
export function wardrobe(saved) {
	const whole =
		Array.isArray(saved) &&
		saved.length === printNames.length &&
		printNames.every((name) => saved.includes(name))
	return whole ? [...saved] : [...printNames]
}

// One flat sheet for the back and one for each sleeve. V runs from hem to collar.
function tunicShape() {
	const back = new THREE.PlaneGeometry(1, 1, 8, 8)
	const { position, uv } = back.attributes
	for (let i = 0; i < position.count; i++) {
		const across = position.getX(i) * 2
		const down = 0.5 - position.getY(i)
		const neck = Math.max(0, 1 - Math.abs(across) / 0.5) * 0.09 * (1 - down)
		const slope = Math.abs(across) * 0.05 * (1 - down)
		position.setXYZ(i, across * (0.4 + 0.15 * down), -down * long - neck - slope, 0)
		uv.setXY(i, across * 0.24, 1 - down)
	}
	const sleeves = [-1, 1].map((side) => {
		const sleeve = new THREE.PlaneGeometry(1, 1, 4, 4)
		const { position: p, uv: w } = sleeve.attributes
		for (let i = 0; i < p.count; i++) {
			const out = side * p.getX(i) + 0.5
			const down = 0.5 - p.getY(i)
			p.setXYZ(
				i,
				side * (0.36 + out * 0.4 - down * 0.02),
				-0.05 - out * 0.42 - down * (0.46 - 0.1 * out),
				0.004,
			)
			w.setXY(i, (down - 0.5) * 0.2, 0.9 - out * 0.45)
		}
		return sleeve
	})
	const whole = mergeGeometries([back, ...sleeves])
	for (const g of [back, ...sleeves]) g.dispose()
	return whole
}

export function washingLine(scene, signal, saved, changed) {
	const order = wardrobe(saved)
	wear(order[0])
	const root = new THREE.Group()
	root.name = 'washing-line'
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const part = (geometry, material) => {
		const mesh = new THREE.Mesh(own(geometry), material)
		root.add(mesh)
		return mesh
	}
	const wood = own(makeStyleMaterial('driftwood'))
	const twine = own(makeStyleMaterial('ink', { flat: true }))
	for (const [x, lean] of [
		[line.from, 0.06],
		[line.to, -0.05],
	]) {
		const post = part(
			new THREE.CylinderGeometry(0.05, 0.075, line.height + 0.16, 7).translate(
				0,
				(line.height + 0.16) / 2,
				0,
			),
			wood,
		)
		post.position.set(x, line.foot, line.z)
		post.rotation.z = lean
	}
	const rope = Array.from({ length: 13 }, (_, i) => {
		const x = line.from + ((line.to - line.from) * i) / 12
		return new THREE.Vector3(x, ropeAt(x), line.z)
	})
	part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rope), 24, 0.016, 5), twine)

	const tunics = pegged.map((x, slot) => {
		const material = own(cloth({ across: 5, along: 2, print: order[slot + 1] }))
		material.side = THREE.DoubleSide
		const mesh = part(tunicShape(), material)
		mesh.position.set(x, ropeAt(x) + 0.03, line.z)
		mesh.rotation.z = slot ? -0.02 : 0.03
		for (const side of [-1, 1]) {
			const peg = part(new THREE.BoxGeometry(0.055, 0.18, 0.07), wood)
			peg.position.set(x + side * 0.31, ropeAt(x + side * 0.31), line.z)
		}
		const rest = mesh.geometry.attributes.position.clone()
		return { x, slot, mesh, material, rest, hit: -Infinity, push: 1 }
	})
	scene.add(root)

	// The cloth stirs in the wind. A ball throws it up over the rope, and it flaps itself still.
	let t = 0
	function hang({ mesh, rest, hit, push, slot }) {
		const age = Math.min(3, t - hit)
		const blow = age < 3 ? Math.exp(-1.9 * age) * Math.min(1, age / 0.05) : 0
		const swing = blow * push * Math.cos(age * 8.5) * 1.15 + 0.05 * Math.sin(t * 1.3 + slot * 2)
		const { position } = mesh.geometry.attributes
		for (let i = 0; i < position.count; i++) {
			const x = rest.getX(i),
				down = -rest.getY(i)
			const ruffle = 0.045 + 0.13 * blow
			const angle = swing * (0.55 + 0.45 * (down / long))
			const wave = ruffle * down * Math.sin(t * (2.6 + 0.9 * slot) + x * 5 - down * 4)
			const quick = blow * 0.09 * down * Math.sin(age * 26 - down * 7 + x * 3)
			position.setXYZ(
				i,
				x,
				-down * Math.cos(angle),
				rest.getZ(i) + down * Math.sin(angle) + wave + quick,
			)
		}
		position.needsUpdate = true
		mesh.geometry.computeVertexNormals()
	}

	const was = { id: null, x: 0, y: 0, z: 0 } // the thrown ball a moment ago
	function strike(tunic, ball) {
		if (t - tunic.hit < 0.5) return
		const side = Math.sign(ball.z - was.z)
		if (!side || (was.z - line.z) * (ball.z - line.z) > 0) return
		const k = (line.z - was.z) / (ball.z - was.z)
		const x = was.x + (ball.x - was.x) * k,
			y = was.y + (ball.y - was.y) * k
		const top = ropeAt(tunic.x)
		if (Math.abs(x - tunic.x) > wide + T.ballRadius) return
		if (y > top + T.ballRadius || y < top - long - T.ballRadius) return
		tunic.hit = t
		tunic.push = side
		const place = tunic.slot + 1
		;[order[0], order[place]] = [order[place], order[0]]
		wear(order[0])
		dress(tunic.material, order[place])
		changed()
	}

	signal.addEventListener(
		'abort',
		() => {
			root.removeFromParent()
			for (const o of owned) o.dispose()
		},
		{ once: true },
	)
	for (const tunic of tunics) hang(tunic)

	return {
		order,
		// After every small step of the walk, so a fast ball can't slip between two looks.
		watch(balls) {
			const ball = balls.find((b) => b.owner === 'you' && !b.gone)
			if (ball && ball.id === was.id) for (const tunic of tunics) strike(tunic, ball)
			was.id = ball?.id ?? null
			if (ball) Object.assign(was, { x: ball.x, y: ball.y, z: ball.z })
		},
		update(dt, viewer) {
			if (!dt) return
			t += dt
			// Past thirty metres nobody can tell whether it stirs.
			if (Math.hypot(viewer.x - line.from, viewer.z - line.z) > 30) return
			for (const tunic of tunics) hang(tunic)
		},
	}
}
