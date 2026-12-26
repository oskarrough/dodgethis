import * as THREE from 'three'
import { blip, playSample } from '../../../core/audio.js'
import { KIND } from './workshop-light.js'
import { workbench } from './workshop-parts.js'

// Throw at the shelves and what you hit rocks on its foot and rings, the small things high and the
// big ones low. Nothing falls. Somebody lives in the jars, though, and does not care for the noise.
const tapUrl = '/sfx/kept/rosca.pop--ceramic-lid-003.ogg'
const huffUrl = '/sfx/kept/rosca.offended--owl-004.ogg'
const reach = 0.32 // metres from the touch to the pot that takes it
const scale = [0, 3, 5, 7, 10] // the notes there are, in semitones
const stare = 1.7 // seconds

const rocking = 8 // seconds to call the ball and throw again
const knocks = [0.85, 1.56, 2.1, 2.62]

const wooden = { boards: true, tin: true, brushes: true }

function ring({ what, r, h }, k, spatial) {
	playSample(tapUrl, { gain: 0.12 + 0.12 * k, rate: 1.5, rateJitter: 0.1, spatial })
	const size = Math.cbrt(r * r * h)
	if (wooden[what]) {
		blip({ freq: 24 / size, type: 'triangle', dur: 0.09, gain: 0.14, spatial })
		return
	}
	// 0.05 m rings about three octaves over the biggest jar.
	const step = Math.round(12 * Math.log2(0.2 / size) * 1.4)
	const note = 12 * Math.floor(step / 12) + scale.findLast((n) => n <= ((step % 12) + 12) % 12)
	const freq = 330 * 2 ** (note / 12)
	const gain = 0.08 + 0.07 * k
	blip({ freq, dur: 0.75, gain, spatial })
	blip({ freq: freq * 2.76, dur: 0.3, gain: gain * 0.4, spatial })
	// A stack of bowls chatters.
	if (what === 'nest')
		for (const delay of [0.07, 0.13])
			blip({ freq: freq * 1.12, dur: 0.2, gain: gain * 0.5, delay, spatial })
}

// A bald clay head with heavy lids, the size of the jar it is in.
function somebody() {
	const { put, box, finish } = workbench()
	put(new THREE.SphereGeometry(1, 16, 12), '#8f5f4c')
	for (const side of [-1, 1]) {
		put(new THREE.SphereGeometry(0.36, 12, 10), '#fff6e4', KIND.eye, [side * 0.42, 0.2, 0.78])
		put(new THREE.SphereGeometry(0.13, 8, 6), '#241a2c', KIND.plain, [side * 0.36, 0.13, 1.09])
		const lid = new THREE.SphereGeometry(0.41, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.46)
		put(lid, '#74493c', KIND.plain, [side * 0.42, 0.23, 0.78], [0.12, 0, side * 0.3])
	}
	box(-0.2, 0.2, -0.36, -0.3, 0.9, 0.98, '#4a2c2c')
	return finish()
}

const turn = new THREE.Matrix4()
const axis = new THREE.Vector3()
const point = new THREE.Vector3()

export function rattle(root, light, geometry, things) {
	const { position } = geometry.attributes
	const rest = position.array.slice()
	const live = new Set()
	const head = light.add(root, somebody(), true)
	head.visible = false
	const jars = things.filter((it) => it.what === 'jar' && it.over > 0.2)
	const twins = things.filter((it) => it.what === 'twin')
	for (const jar of twins) {
		jar.swing = { x: 0, z: 0, vx: 0, vz: 0 }
		jar.head = light.add(root, somebody(), true)
		jar.head.visible = false
	}
	let answer = null
	let exchange = null
	let hits = 0
	let due = 3
	let guest = null // { jar, t }

	const gap = ({ at, r, h, what }, p) => {
		const up = what === 'plate' ? Math.abs(p.y - at[1]) - r : Math.max(at[1] - p.y, p.y - at[1] - h)
		return Math.hypot(Math.max(0, Math.hypot(p.x - at[0], p.z - at[2]) - r), Math.max(0, up))
	}
	const push = (it, dx, dz, force) => {
		it.swing ??= { x: 0, z: 0, vx: 0, vz: 0 }
		it.swing.vx += dx * force
		it.swing.vz += dz * force
		live.add(it)
	}
	function drawTwins(dt) {
		if (answer) {
			const { jar } = answer
			const t = (answer.t += dt)
			// A long, slow rock from one edge of the foot to the other.
			jar.swing.z =
				0.34 * Math.sin(t * Math.PI * 2) * (1 - THREE.MathUtils.smoothstep(t, rocking - 1, rocking))
			jar.swing.vz = 0
			pose(jar)
			if (t >= rocking) answer = null
		}
		if (!exchange) return
		const { pair, spatial } = exchange
		const t = (exchange.t += dt)
		if (exchange.next < knocks.length && t >= knocks[exchange.next]) {
			const jar = pair[exchange.next++ % 2]
			jar.knocked = t
			push(jar, 0, jar === twins[0] ? -1 : 1, 3.5)
			ring(jar, 0.25, spatial)
		}
		const up = THREE.MathUtils.smoothstep(t, 0.22, 0.44) - THREE.MathUtils.smoothstep(t, 3.4, 3.58)
		for (const jar of pair) {
			const { head, at, swing } = jar
			const side = jar === twins[0] ? -1 : 1
			const dip = Math.max(0, 1 - (t - jar.knocked) / 0.22)
			head.visible = up > 0
			head.scale.setScalar(jar.r * 0.78)
			const high = jar.h - 0.15 + up * 0.28 - dip * 0.1
			head.position.set(at[0] + swing.x * high, at[1] + high, at[2] + swing.z * high)
			head.rotation.y = Math.PI / 2 - side * 1.24 * THREE.MathUtils.smoothstep(t, 0.44, 0.72)
			head.settle()
		}
		if (t >= 3.58) exchange = null
	}
	function pose(it) {
		const { x, z } = it.swing
		const [ax, ay, az] = it.at
		const lean = Math.hypot(x, z)
		let foot = ay
		let lift = 0
		if (it.what === 'plate') {
			// It hangs from its top edge and swings against the wall.
			turn.makeRotationAxis(it.out ? axis.set(0, 0, 1) : axis.set(1, 0, 0), x + z)
			foot = ay + it.r
		} else {
			turn.makeRotationAxis(axis.set(z, 0, -x).normalize(), lean)
			lift = it.r * 0.6 * Math.sin(lean)
		}
		for (let i = it.start; i < it.start + it.count; i++) {
			point.fromArray(rest, i * 3)
			if (lean > 0) {
				point.set(point.x - ax, point.y - foot, point.z - az).applyMatrix4(turn)
				point.set(point.x + ax, point.y + foot + lift, point.z + az)
			}
			point.toArray(position.array, i * 3)
		}
		position.addUpdateRange(it.start * 3, it.count * 3)
		position.needsUpdate = true
	}

	return {
		things,
		get guest() {
			return guest
		},
		hit(touch, hard, spatial) {
			if (hard < 2) return false
			let best = null
			let least = reach
			for (const it of things) {
				const d = gap(it, touch)
				if (d < least) [best, least] = [it, d]
			}
			if (!best) return false
			const k = Math.min(1, hard / 16)
			for (const it of things) {
				const d = it === best ? 0 : gap(it, { x: best.at[0], y: touch.y, z: best.at[2] })
				if (d > 0.22) continue
				const dx = it.at[0] - touch.x
				const dz = it.at[2] - touch.z
				const n = Math.hypot(dx, dz) || 1
				// Half sideways: straight back is the one way you would not see it go.
				push(
					it,
					(dx - dz) / n / 1.4,
					(dz + dx) / n / 1.4,
					(it === best ? 5.2 : 2.2 * (1 - d / 0.3)) * (0.5 + 0.5 * k),
				)
			}
			ring(best, k, spatial)
			// A ball on its way back only rattles them.
			if (hard < 12) return true
			if (best.what === 'twin') {
				if (exchange) return true
				const other = twins.find((jar) => jar !== best)
				if (answer?.jar === best) {
					answer = null
					other.knocked = best.knocked = -1
					exchange = { pair: [other, best], t: 0, next: 0, spatial }
				} else {
					answer = { jar: other, t: 0 }
				}
				return true
			}
			hits++
			if (hits >= due && !guest) {
				const far = (jar) => Math.hypot(...jar.at.map((v, i) => v - best.at[i]))
				const jar = jars.toSorted((a, b) => far(a) - far(b))[0]
				if (jar && far(jar) < 1.3) {
					guest = { jar, t: -0.5, spatial }
					due = hits + 4 + Math.floor(Math.random() * 4)
				}
			}
			return true
		},
		draw(dt, visitor) {
			const h = Math.min(dt, 1 / 30)
			for (const it of live) {
				const s = it.swing
				for (const [a, v] of [
					['x', 'vx'],
					['z', 'vz'],
				]) {
					s[v] += (-150 * s[a] - 3.4 * s[v]) * h
					s[a] = THREE.MathUtils.clamp(s[a] + s[v] * h, -0.34, 0.34)
				}
				if (Math.hypot(s.x, s.z) + Math.hypot(s.vx, s.vz) / 16 < 0.003) {
					s.x = s.z = s.vx = s.vz = 0
					live.delete(it)
				}
				pose(it)
			}
			drawTwins(dt)
			if (!guest) return
			const { jar } = guest
			const before = guest.t
			const t = (guest.t += h)
			if (before < 0 && t >= 0)
				playSample(huffUrl, { gain: 0.3, rate: 1.7, spatial: guest.spatial })
			// Up in one go, a long look, and down faster.
			const up = Math.min(
				THREE.MathUtils.smoothstep(t, 0, 0.16),
				1 - THREE.MathUtils.smoothstep(t, stare, stare + 0.1),
			)
			const size = jar.r * 0.72
			const rise = Math.min(size * 2, jar.over - size * 0.3)
			head.visible = t > 0
			head.scale.setScalar(size)
			head.position.set(jar.at[0], jar.at[1] + jar.h - size * 1.1 + rise * up, jar.at[2])
			head.rotation.y = Math.atan2(visitor.x - jar.at[0], visitor.z - jar.at[2])
			head.settle()
			if (t > stare + 0.12) {
				guest = null
				head.visible = false
				push(jar, 0.7, 0.7, 2.5)
			}
		},
		show(on) {
			if (!on) {
				head.visible = false
				for (const jar of twins) jar.head.visible = false
			}
		},
	}
}
