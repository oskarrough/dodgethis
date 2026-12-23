import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { doorSnapper } from './door-snapper.js'
import { sundialBotijo, sundialSpot } from './sundial-botijo.js'
import { gulp } from './tinaja-gulp.js'
import { heronSpot, vainHeron } from './vain-heron.js'

// A creature you have beaten does not stay in its ring. Once you are looking elsewhere it moves into
// Potter's Yard, lays down a rug and takes up a habit. The first to arrive is the Yard's own jar,
// which eats your ball and lobs it back (tinaja-gulp.js), and when it believes itself alone plays catch
// with its own cup (tinaja-solo-catch.js). It is glad when you come back
// (tinaja-welcome.js). Challenge it again and it hops back to its ring.
//
// Hook: `const homecoming = homecomings(scene, starts, cleared, signal, yard)` once the walk's `starts`
// exist, then `homecoming(dt, sim, view, challenged, inviting)` each frame after they are posed.
// `dt` is 0 while paused, `view` is the eye's THREE camera, `challenged` the start now being accepted
// and `inviting` the one still leaning towards the next win, which stays put until that is seen or
// you have left it far behind.
//
// A later arrival is one more entry here: the win that brings it (its level, whose figure it is),
// where it settles (world x and z, and the way it faces alone), and what it does there. One with
// `lodger` instead of `habit` is another of that level's cast: its ring keeps the figure you challenge,
// and the lodger brings its own. A lodger may settle outside the Yard: `on` is the level whose floor it
// stands on, or `home` has a height `y` of its own, and `bulk` the sphere that must be out of sight before it appears.
// One that is `early` is there before the win too, but may take itself off (`away`), and until the win it
// comes back only when you are that many metres away.
const ARRIVALS = [
	{ level: 1, home: { x: 2.4, z: 108.8 }, rest: -1.9, habit: gulp },
	{ level: 2, home: sundialSpot, lodger: sundialBotijo }, // the shadow has the way he faces
	{ level: 4, home: { x: -5.25, z: 104.6 }, rest: Math.PI / 2, lodger: doorSnapper },
	{
		level: 11,
		on: 5,
		home: heronSpot, // vain-heron.js has the way he faces
		bulk: { radius: 3, up: 1 },
		lodger: vainHeron,
		early: 24, // well beyond the first clear sight of him, which is from 17 metres
	},
]

const UNSEEN = 7 // metres: never move nearer than this, seen or not
const LEFT_BEHIND = 14 // this far from its ring, an invitation nobody took up has been offered enough
const HOP_HOME = 1.1 // seconds between its ring and its rug

export function homecomings(scene, starts, cleared, signal, yard) {
	const owned = []
	const material = (role) => {
		const m = makeStyleMaterial(role, { flat: true })
		owned.push(m)
		return m
	}
	const part = (geometry, role, parent, x, y, z) => {
		owned.push(geometry)
		const mesh = new THREE.Mesh(geometry, material(role))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}

	// A striped rug and a cup, so that it reads as lived in from across the Yard.
	function furnish({ x, z }, y, rest) {
		const rug = new THREE.Group()
		rug.position.set(x, y, z)
		rug.rotation.y = rest
		part(new THREE.BoxGeometry(2.5, 0.02, 2.3), 'terracotta', rug, 0, 0.012, 0.1)
		for (const at of [-0.95, -0.7, 0.9, 1.15])
			part(new THREE.BoxGeometry(2.5, 0.022, 0.1), 'cream', rug, 0, 0.015, at)
		const cup = new THREE.Group()
		cup.position.set(1.02, 0.135, 0.8)
		part(new THREE.CylinderGeometry(0.13, 0.09, 0.22, 8), 'cream', cup, 0, 0, 0)
		part(new THREE.TorusGeometry(0.07, 0.022, 6, 12), 'cream', cup, 0.15, 0.005, 0)
		part(new THREE.CircleGeometry(0.1, 8).rotateX(-Math.PI / 2), 'ink', cup, 0, 0.112, 0)
		rug.add(cup)
		rug.userData.cup = cup
		rug.visible = false
		scene.add(rug)
		return rug
	}

	const groundOf = (level) => starts.find((s) => s.island.level === level).ground
	const guests = ARRIVALS.filter((a) => a.lodger !== doorSnapper || yard.kiln).map((arrival) => {
		const { level, on = 1, home, rest, bulk, habit, lodger, early } = arrival
		const start = starts.find((s) => s.island.level === level)
		if (lodger) {
			const bed = new THREE.Vector3(home.x, home.y ?? groundOf(on), home.z)
			return {
				start,
				home: bed,
				bulk,
				early,
				moved: false,
				lodger: lodger(scene, bed, rest, yard, signal),
			}
		}
		const ring = start.at.clone()
		const guest = {
			start,
			ring,
			home: new THREE.Vector3(home.x, ring.y, home.z),
			rest,
			rug: furnish(home, start.ground, rest),
			moved: false,
			travel: 0, // 0 in its ring, 1 on its rug
			tip: 0, // what its habit last added to the walk's own pose
			lift: 0,
		}
		guest.habit = habit(guest)
		return guest
	})

	function move(guest) {
		if (guest.lodger) {
			guest.moved = true
			guest.lodger.arrive()
			return
		}
		const { start, home, rest, rug } = guest
		const { x, z } = start.island.offset
		guest.moved = true
		guest.travel = 1
		start.at.copy(home)
		start.rest = rest
		// The challenge's footing and the Yard's sight lines go where the jar goes.
		Object.assign(start.bodies[0], { x: home.x - x, z: home.z - z })
		start.figure.root.position.copy(home)
		start.figure.root.rotation.y = rest
		rug.visible = true
	}
	for (const guest of guests) if (guest.early || cleared.has(guest.start.island.name)) move(guest)

	const frustum = new THREE.Frustum()
	const matrix = new THREE.Matrix4()
	const sphere = new THREE.Sphere()
	function unseen(point, player, { radius, up } = { radius: 1.6, up: 0.8 }) {
		if (Math.hypot(point.x - player.x, point.z - player.z) < UNSEEN) return false
		sphere.radius = radius
		sphere.center.set(point.x, point.y + up, point.z)
		return !frustum.intersectsSphere(sphere)
	}

	const eye = new THREE.Vector3()
	const watched = (point) => frustum.containsPoint(sphere.center.copy(point))
	const inView = (point) => watched(point) && yard.lineClear(eye, point)
	const distant = ({ x, z }, player, metres) => Math.hypot(x - player.x, z - player.z) > metres

	signal.addEventListener(
		'abort',
		() => {
			for (const { rug } of guests) rug?.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
		{ once: true },
	)

	const update = (dt, sim, view, challenged, inviting) => {
		if (!dt) {
			// The walk poses it afresh even while the World is paused, so put back what its habit had added.
			for (const { start, moved, tip, lift } of guests) {
				if (!moved || (!tip && !lift)) continue
				start.figure.root.rotation.x += tip
				start.figure.root.position.y += lift
			}
			return
		}
		const step = Math.min(dt, 1 / 20)
		frustum.setFromProjectionMatrix(
			matrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse),
		)
		eye.setFromMatrixPosition(view.matrixWorld)
		for (const guest of guests) {
			const { start, ring, home, bulk, lodger, early } = guest
			if (lodger) {
				const settled = cleared.has(start.island.name)
				if (guest.moved) {
					lodger.step(step, sim, { settled, watched, inView, challenged: !!challenged })
					guest.moved = !lodger.away?.()
				} else if (
					(settled || (early && distant(home, sim.player, early))) &&
					unseen(home, sim.player, bulk)
				)
					move(guest)
				continue
			}
			if (!guest.moved) {
				if (
					cleared.has(start.island.name) &&
					(inviting !== start ||
						Math.hypot(ring.x - sim.player.x, ring.z - sim.player.z) > LEFT_BEHIND) &&
					unseen(ring, sim.player) &&
					unseen(home, sim.player)
				)
					move(guest)
				continue
			}
			const answering = challenged === start
			guest.travel = THREE.MathUtils.clamp(
				guest.travel + ((answering ? -1 : 1) * step) / HOP_HOME,
				0,
				1,
			)
			const k = guest.travel
			const { root } = start.figure
			const { x: tipped } = root.rotation
			const { y: stood } = root.position
			root.position.x = THREE.MathUtils.lerp(ring.x, home.x, k)
			root.position.z = THREE.MathUtils.lerp(ring.z, home.z, k)
			root.position.y += Math.abs(Math.sin(k * Math.PI * 3)) * 0.55 * (k < 1 ? 1 : 0)
			guest.habit(step, sim, answering || k < 1, inviting === start, inView)
			guest.tip = root.rotation.x - tipped
			guest.lift = root.position.y - stood
		}
	}
	update.state = () =>
		guests.map(({ moved, travel, habit, lodger }) => ({
			moved,
			travel,
			...(habit ?? lodger).state(),
		}))
	return update
}
