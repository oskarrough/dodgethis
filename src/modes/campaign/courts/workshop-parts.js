import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { KIND } from './workshop-light.js'

// Everything in the workshop is cut from these few shapes, painted and merged into one mesh.
export function workbench() {
	const parts = []
	const color = new THREE.Color()
	const things = []
	let within = false

	// Place any geometry: `at` moves it, `turn` is an Euler applied first.
	function put(shape, tint, kind = KIND.plain, at = [0, 0, 0], turn = null) {
		const g = shape.index ? shape.toNonIndexed() : shape
		if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)))
		g.translate(...at)
		for (const name of Object.keys(g.attributes))
			if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
		const count = g.attributes.position.count
		color.set(tint)
		const colors = new Float32Array(count * 3)
		for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i)
		g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
		g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(count).fill(kind), 1))
		parts.push(g)
		return g
	}

	return {
		put,
		things,
		// Everything `make` cuts is one thing, which can later be found again in the merged mesh: its
		// vertices from `start`, `count` of them.
		thing(about, make) {
			if (within) return make()
			within = true
			const first = parts.length
			const made = make()
			within = false
			things.push({ ...about, first, last: parts.length })
			return made
		},
		box(x0, x1, y0, y1, z0, z1, tint, kind) {
			return put(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), tint, kind, [
				(x0 + x1) / 2,
				(y0 + y1) / 2,
				(z0 + z1) / 2,
			])
		},
		// A flat sheet facing along `axis` ('+x', '-z' …), for walls, floors and ceilings.
		sheet(axis, u0, u1, v0, v1, at, tint, kind) {
			const g = new THREE.PlaneGeometry(u1 - u0, v1 - v0)
			const u = (u0 + u1) / 2
			const v = (v0 + v1) / 2
			const turns = {
				'+x': [0, Math.PI / 2, 0],
				'-x': [0, -Math.PI / 2, 0],
				'+z': null,
				'-z': [0, Math.PI, 0],
				'+y': [-Math.PI / 2, 0, 0],
				'-y': [Math.PI / 2, 0, 0],
			}
			const place = { x: [at, v, u], y: [u, at, v], z: [u, v, at] }
			return put(g, tint, kind, place[axis[1]], turns[axis])
		},
		// Thrown on the wheel: [radius, height] from the foot up, over and down inside.
		turned(profile, tint, at, sides = 20, kind = KIND.plain, turn = null) {
			const points = profile.map(([r, y]) => new THREE.Vector2(r, y))
			return put(new THREE.LatheGeometry(points, sides), tint, kind, at, turn)
		},
		rod(from, to, r, tint, kind = KIND.plain, sides = 6, tip = r) {
			const a = new THREE.Vector3(...from)
			const b = new THREE.Vector3(...to)
			const g = new THREE.CylinderGeometry(tip, r, a.distanceTo(b), sides)
			const up = new THREE.Vector3(0, 1, 0)
			g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()))
			return put(g, tint, kind, a.add(b).divideScalar(2).toArray())
		},
		bent(points, r, tint, kind = KIND.plain, steps = 24, sides = 6) {
			const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
			return put(new THREE.TubeGeometry(curve, steps, r, sides), tint, kind)
		},
		finish() {
			const whole = mergeGeometries(parts)
			const starts = [0]
			for (const part of parts) starts.push(starts.at(-1) + part.attributes.position.count)
			for (const it of things) {
				it.start = starts[it.first]
				it.count = starts[it.last] - it.start
			}
			for (const part of parts) part.dispose()
			return whole
		},
	}
}

// The same handful of numbers every visit.
export function dice(seed) {
	return (low = 0, high = 1) => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
		return low + ((high - low) * seed) / 2 ** 32
	}
}
