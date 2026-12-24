import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mochueloFigure } from './mochuelo.js'
import { bump, ease } from './motion.js'
import { faceted } from './rosca.js'

// The stick owl's drawing: the mochuelo's body in day colours on two long bare legs, and his stick, which
// is far too long and is in two pieces from the start, though he doesn't know it.

const SCALE = 1.75
const LEG = 0.27
export const BELLY = LEG + 0.225 // from his soles to his middle
export const STICK = { half: 0.86, snap: 0.3 } // half its length, and where it breaks
const BEAK = new THREE.Vector3(0, -0.02, 0.33)
const coat = {
	dusk: 'cream',
	godmodeDeep: 'terracotta',
	yours: 'seaTeal',
	portalSpicy: 'ammoShaft',
}

export function owlFigure(part) {
	const root = new THREE.Group()
	root.name = 'stick-owl'
	root.rotation.order = 'YXZ'
	const middle = new THREE.Group()
	middle.rotation.order = 'YXZ'
	root.add(middle)
	const dyed = (geometry, role, ...at) => part(geometry, coat[role] ?? role, ...at)
	const owl = mochueloFigure({
		part: dyed,
		glazed: (geometry, name, parent, x, y, z) => dyed(geometry, name, parent, x, y, z),
		thrown: (profile) =>
			faceted(
				new THREE.LatheGeometry(
					profile.map(([r, y]) => new THREE.Vector2(r, y)),
					10,
				),
			),
		faceted,
	})
	owl.root.scale.setScalar(SCALE)
	middle.add(owl.root)
	const legs = [-1, 1].map((side) => {
		const hip = new THREE.Group()
		hip.position.set(side * 0.09, -0.225, 0)
		middle.add(hip)
		part(new THREE.CylinderGeometry(0.018, 0.018, LEG, 6), 'ammoShaft', hip, 0, -LEG / 2, 0)
		const foot = part(
			new THREE.ConeGeometry(0.075, 0.13, 3).rotateX(Math.PI / 2).scale(1, 0.3, 1),
			'ammoShaft',
			hip,
			0,
			-LEG + 0.012,
			0.035,
		)
		return { side, hip, foot }
	})
	const beak = new THREE.Group()
	beak.position.copy(BEAK)
	middle.add(beak)

	return {
		root,
		beak,
		// `sit` drops him on his bottom with his feet out, `bow` tips him towards the floor, `tip` rolls him
		// back over, `stride` is where in his step he is and `run` how much he is stepping at all.
		draw(p) {
			middle.position.y =
				BELLY - (LEG - 0.03) * p.sit - 0.12 * p.bow + 0.03 * p.run * Math.abs(Math.sin(p.stride))
			middle.rotation.set(0.95 * p.bow - 1.1 * p.tip + 0.3 * p.lean, 0, p.sway)
			for (const { side, hip, foot } of legs) {
				hip.rotation.x =
					-middle.rotation.x * (1 - p.sit) -
					1.45 * p.sit +
					0.85 * p.run * Math.sin(p.stride + (side * Math.PI) / 2)
				hip.scale.y = 1 - 0.35 * p.bow
				foot.rotation.x = -0.2 * p.sit
			}
			owl.draw(p)
		},
	}
}

// One stick: a short piece, which he keeps, and a long one with a leaf on its end, which flowers later.
export function stickFigure(part) {
	const root = new THREE.Group()
	const { half, snap } = STICK
	const wood = (from, to, parent) =>
		part(
			new THREE.CylinderGeometry(0.031, 0.038, to - from, 7)
				.rotateZ(-Math.PI / 2)
				.translate((from + to) / 2, 0, 0),
			'driftwood',
			parent,
		)
	const short = new THREE.Group()
	const long = new THREE.Group()
	short.position.x = long.position.x = -snap
	root.add(short, long)
	wood(snap - half, 0, short)
	wood(0, half + snap, long)
	const twig = part(
		new THREE.CylinderGeometry(0.014, 0.022, 0.2, 5).translate(0, 0.1, 0),
		'driftwood',
		long,
		0.72,
		0,
		0,
	)
	twig.rotation.z = -0.8
	const leaf = (parent, x, turn, size = 1) => {
		const m = part(
			new THREE.SphereGeometry(0.1, 8, 5).scale(1.35, 0.3, 0.7).translate(0.13, 0, 0),
			'leaf',
			parent,
			x,
			0,
			0,
		)
		m.rotation.set(turn, 0, 0.85 * Math.cos(turn))
		m.scale.setScalar(size)
		return m
	}
	leaf(long, half + snap - 0.03, 0)
	// What it grows once it has taken root.
	const leaves = [0.35, 0.52, 0.7, 0.86, 1.02].map((x, i) => leaf(long, x, i * 2.4 + 0.6, 0))
	const flowers = [
		[1.18, 0, 0.03],
		[0.86, 0.17, 0.06],
		[0.6, -0.16, 0.07],
	].map(([x, y, z], i) => {
		const g = new THREE.Group()
		g.position.set(x, y, z)
		// Its face to the road, tipped a little to the sky.
		g.rotation.set(0, -1.15, 0)
		g.userData.size = i ? 1.35 : 1.8
		long.add(g)
		const petals = [0, 1, 2, 3, 4].map((k) => {
			const a = (k / 5) * Math.PI * 2
			return new THREE.SphereGeometry(0.062, 7, 5)
				.scale(0.55, 1, 0.85)
				.translate(0.02, 0.075 * Math.cos(a), 0.075 * Math.sin(a))
		})
		part(mergeGeometries(petals), i % 2 ? 'cream' : 'ammoFletch', g)
		for (const petal of petals) petal.dispose()
		part(new THREE.SphereGeometry(0.046, 8, 6), 'ammo', g, 0.045, 0, 0)
		return g
	})
	return {
		root,
		short,
		long,
		// How far the ends lag behind the middle when they strike the doorposts.
		bend(k) {
			short.rotation.y = -k
			long.rotation.y = k
		},
		// From a bare stick at 0 to one in flower at 1, leaf by leaf.
		grow(k) {
			leaves.forEach((m, i) => m.scale.setScalar(Math.max(1e-3, ease((k * 2.2 - i * 0.2) / 0.4))))
			flowers.forEach((g, i) => {
				const u = (k - 0.52 - i * 0.12) / 0.24
				g.scale.setScalar(g.userData.size * Math.max(1e-3, ease(u) + 0.35 * bump(u)))
				g.visible = u > 0
			})
			for (const m of leaves) m.visible = k > 0
		},
	}
}
