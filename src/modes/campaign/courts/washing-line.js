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
const shoulder = { x: 0.36, y: -0.05 }
// Come near and look its way, and a tunic fills out as if somebody were in it, opens its arms and waves
// a sleeve at you: once if it is only in the corner of your eye, so Gabán keeps the stair to himself, and
// again and again while you look at it. A ball that only just misses it, it snatches at with both.
const invite = { near: 9, cone: 0.68, look: 0.93, wave: 1.9, every: 3, after: 14 }
const close = 1.7 // metres past the cloth that still count as a near miss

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

const body = 81 // the back's vertices come first, then the sleeves'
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
		return {
			x,
			slot,
			mesh,
			material,
			rest,
			hit: -Infinity,
			push: 1,
			missed: -Infinity,
			toward: 1, // the side a near miss went by
			full: 0, // how far it has filled out
			front: 1, // the side of the line you are on
			near: 1, // the sleeve nearer you
		}
	})
	scene.add(root)

	// The cloth stirs in the wind. A ball throws it up over the rope, and it flaps itself still.
	let t = 0
	let bout = 0 // seconds into this wave and the rest after it
	function hang({ mesh, rest, hit, push, slot, missed, toward, full, front, near }) {
		const snatch = t - missed < 1.3 ? Math.sin((Math.PI * (t - missed)) / 1.3) : 0
		const waving =
			THREE.MathUtils.smoothstep(bout, 0, 0.3) -
			THREE.MathUtils.smoothstep(bout, invite.wave - 0.4, invite.wave)
		const lean = 0.16 * snatch * toward
		// How far each sleeve has swung up from its shoulder: the one nearer you waves, the other is held out.
		const arms = [-1, 1].map((side) => {
			const wave = side === near ? waving * (1.0 + 0.55 * Math.sin(bout * 11)) : 0
			return Math.max(full * (0.6 + wave), snatch * (1.25 + 0.3 * Math.sin(t * 22 + side)))
		})
		const age = Math.min(3, t - hit)
		const blow = age < 3 ? Math.exp(-1.9 * age) * Math.min(1, age / 0.05) : 0
		const swing = blow * push * Math.cos(age * 8.5) * 1.15 + 0.05 * Math.sin(t * 1.3 + slot * 2)
		const { position } = mesh.geometry.attributes
		for (let i = 0; i < position.count; i++) {
			let x = rest.getX(i),
				down = -rest.getY(i)
			if (i >= body) {
				const side = Math.sign(x)
				const arm = arms[side > 0 ? 1 : 0]
				const out = side * x - shoulder.x,
					up = -down - shoulder.y
				x = side * (shoulder.x + out * Math.cos(arm) - up * Math.sin(arm))
				down = -(shoulder.y + out * Math.sin(arm) + up * Math.cos(arm))
			}
			const chest =
				Math.max(0, 1 - (x / 0.62) ** 2) *
				Math.sin(Math.PI * Math.min(1, Math.max(0, down / long)) ** 0.7)
			x += lean * down
			const ruffle = 0.045 + 0.13 * blow
			const angle = swing * (0.55 + 0.45 * (down / long))
			const wave = ruffle * down * Math.sin(t * (2.6 + 0.9 * slot) + x * 5 - down * 4)
			const quick = blow * 0.09 * down * Math.sin(age * 26 - down * 7 + x * 3)
			position.setXYZ(
				i,
				x,
				-down * Math.cos(angle),
				rest.getZ(i) + down * Math.sin(angle) + wave + quick + 0.13 * full * front * chest,
			)
		}
		position.needsUpdate = true
		mesh.geometry.computeVertexNormals()
	}

	let host = null // the tunic that is waving at you
	const was = { id: null, x: 0, y: 0, z: 0 } // the thrown ball a moment ago
	function strike(tunic, ball) {
		if (t - tunic.hit < 0.5) return
		const side = Math.sign(ball.z - was.z)
		if (!side || (was.z - line.z) * (ball.z - line.z) > 0) return
		const k = (line.z - was.z) / (ball.z - was.z)
		const x = was.x + (ball.x - was.x) * k,
			y = was.y + (ball.y - was.y) * k
		const top = ropeAt(tunic.x)
		const aside = Math.abs(x - tunic.x) - wide - T.ballRadius
		const off = Math.max(aside, y - top - T.ballRadius, top - long - T.ballRadius - y)
		if (off > 0) return off < close ? { tunic, off, toward: Math.sign(x - tunic.x) || 1 } : null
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
			if (ball && ball.id === was.id) {
				const misses = tunics.map((tunic) => strike(tunic, ball)).filter(Boolean)
				// Only the nearer one snatches at it, and neither if the ball met the other.
				if (misses.length && tunics.every((tunic) => tunic.hit !== t)) {
					const { tunic, toward } = misses.reduce((a, b) => (b.off < a.off ? b : a))
					Object.assign(tunic, { missed: t, toward })
				}
			}
			was.id = ball?.id ?? null
			if (ball) Object.assign(was, { x: ball.x, y: ball.y, z: ball.z })
		},
		// Nobody waves while you are `busy` with a creature or a ride.
		update(dt, viewer, busy) {
			if (!dt) return
			t += dt
			// Past thirty metres nobody can tell whether it stirs.
			if (Math.hypot(viewer.x - line.from, viewer.z - line.z) > 30) return
			const sight = (tunic) => {
				const dx = tunic.x - viewer.x,
					dz = line.z - viewer.z
				const far = Math.hypot(dx, dz)
				if (busy || far > invite.near || Math.abs(viewer.y - line.foot) > 4) return null
				const facing = (-dx * Math.sin(viewer.yaw) - dz * Math.cos(viewer.yaw)) / far
				return facing > invite.cone ? { facing, far } : null
			}
			const known = tunics.some((tunic) => t - tunic.hit < invite.after)
			if (host && (known || !sight(host))) host = null
			if (!host && !known) {
				// The nearer one, since from the side it hides the other.
				const seen = tunics.filter(sight)
				host = seen.sort((a, b) => sight(a).far - sight(b).far)[0] ?? null
				bout = 0
			}
			if (host) {
				bout += dt
				const looking = tunics.some((tunic) => sight(tunic)?.facing > invite.look)
				if (bout >= invite.every) bout = looking ? 0 : invite.every
			}
			for (const tunic of tunics) {
				const want = tunic === host ? 1 : 0
				tunic.full = THREE.MathUtils.damp(tunic.full, want, 5, dt)
				if (want && tunic.full < 0.1) tunic.near = Math.sign(viewer.x - tunic.x) || 1
				if (want) tunic.front = Math.sign(viewer.z - line.z) || 1
				hang(tunic)
			}
		},
	}
}
