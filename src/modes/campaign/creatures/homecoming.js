import * as THREE from 'three'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { doorSnapper } from './door-snapper.js'
import { sundialBotijo, sundialSpot } from './sundial-botijo.js'
import { teaBowl } from './tea-bowl.js'
import { gulp } from './tinaja-gulp.js'
import { heronSpot, vainHeron } from './vain-heron.js'

// A creature you have beaten does not stay in its ring. Once you are looking elsewhere it moves into
// Potter's Yard, lays down a rug and takes up a habit. The first to arrive is the Yard's own jar,
// which eats your ball and lobs it back (tinaja-gulp.js), and when it believes itself alone plays catch
// with its own cup (tinaja-solo-catch.js). It is glad when you come back
// (tinaja-welcome.js). Challenge it again and it hops back to its ring.
//
// `dt` is 0 while paused, `view` is the eye's THREE camera, `challenged` the start now being accepted and
// `inviting` the one still leaning towards the next win, which stays put until that is seen or you have left it
// far behind.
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
const GLANCE = 3.4 // seconds from one look at you to the next, for one that has stepped aside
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

	// A striped rug and a tea bowl, so that it reads as lived in from across the Yard.
	function furnish({ x, z }, y, rest) {
		const rug = new THREE.Group()
		rug.position.set(x, y, z)
		rug.rotation.y = rest
		part(new THREE.BoxGeometry(2.5, 0.02, 2.3), 'terracotta', rug, 0, 0.012, 0.1)
		for (const at of [-0.95, -0.7, 0.9, 1.15])
			part(new THREE.BoxGeometry(2.5, 0.022, 0.1), 'cream', rug, 0, 0.015, at)
		const { root: cup, owned: clay } = teaBowl()
		owned.push(...clay)
		cup.position.set(1.02, 0.135, 0.8)
		rug.add(cup)
		rug.userData.cup = cup
		rug.visible = false
		scene.add(rug)
		return rug
	}

	const groundOf = (level) => starts.find((s) => s.island.level === level).ground
	const guests = ARRIVALS.filter((a) => a.lodger !== doorSnapper || yard.kiln).map((arrival) => {
		const { level, on = 1, rest, bulk, habit, lodger, early } = arrival
		const home = { ...arrival.home }
		const shift = starts.find((s) => s.island.level === on).island.shift
		if (shift) {
			home.x += shift.x
			home.z += shift.z
		}
		if (on === 1 && home.y == null)
			home.x += starts.find((s) => s.island.level === 1).island.offset.x - 6
		const start = starts.find((s) => s.island.level === level)
		if (lodger) {
			const bed = new THREE.Vector3(home.x, home.y ?? groundOf(on), home.z)
			if (lodger === sundialBotijo) bed.x += yard.east ?? 0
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
		if (guest.stand) {
			guest.stand = null
			start.aside = false
			start.figure.fracture.visible = false
			start.figure.root.rotation.z = 0
		}
		start.at.copy(home)
		start.rest = rest
		// The challenge's footing and the Yard's sight lines go where the jar goes.
		Object.assign(start.bodies[0], { x: home.x - x, z: home.z - z })
		start.figure.root.position.copy(home)
		start.figure.root.rotation.y = rest
		rug.visible = true
	}
	for (const guest of guests) if (guest.early || cleared.has(guest.start.island.name)) move(guest)

	// Just beaten for the first time, it has got out of your way: cracked, giddy, and looking from you to
	// where you go next. It moves in once you have gone on, as ever.
	function stepAside(start, spot, onward) {
		const guest = guests.find((g) => g.start === start && !g.lodger)
		if (!guest || guest.moved) return
		if (!spot) return move(guest)
		const { x, z } = start.island.offset
		const { root, wound, fracture } = start.figure
		Object.assign(guest, { stand: guest.ring.clone(), onward, travel: 1, giddy: 0 })
		Object.assign(guest.stand, { x: spot.x, z: spot.z })
		start.at.copy(guest.stand)
		Object.assign(start.bodies[0], { x: spot.x - x, z: spot.z - z })
		root.position.copy(guest.stand)
		root.rotation.y = Math.atan2(spot.facing.x - spot.x, spot.facing.z - spot.z)
		wound()
		fracture.visible = true
		start.aside = true
		start.bowAge = 0
	}
	function standAside(guest, step, answering, player) {
		const { start, stand, onward } = guest
		const { root } = start.figure
		guest.giddy += step
		travelling(guest, step, answering, stand)
		const to = guest.giddy % GLANCE < GLANCE * 0.35 ? player : onward
		start.rest = Math.atan2(to.x - stand.x, to.z - stand.z)
		const sway = guest.travel < 1 ? 0 : 0.05 + 0.13 * Math.exp(-guest.giddy / 4)
		root.rotation.z = sway * Math.sin(guest.giddy * 4.5)
	}
	// Hops between its ring and the place it has out of it.
	function travelling(guest, step, answering, place) {
		const { ring, start } = guest
		guest.travel = THREE.MathUtils.clamp(
			guest.travel + ((answering ? -1 : 1) * step) / HOP_HOME,
			0,
			1,
		)
		const k = guest.travel
		const { position } = start.figure.root
		position.x = THREE.MathUtils.lerp(ring.x, place.x, k)
		position.z = THREE.MathUtils.lerp(ring.z, place.z, k)
		position.y += Math.abs(Math.sin(k * Math.PI * 3)) * 0.55 * (k < 1 ? 1 : 0)
	}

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
				const from = guest.stand ?? ring
				if (
					!(guest.stand && challenged === start) &&
					cleared.has(start.island.name) &&
					(inviting !== start ||
						Math.hypot(from.x - sim.player.x, from.z - sim.player.z) > LEFT_BEHIND) &&
					unseen(from, sim.player) &&
					unseen(home, sim.player)
				)
					move(guest)
				else if (guest.stand) standAside(guest, step, challenged === start, sim.player)
				continue
			}
			const answering = challenged === start
			const { root } = start.figure
			const { x: tipped } = root.rotation
			const { y: stood } = root.position
			travelling(guest, step, answering, home)
			guest.habit(step, sim, answering || guest.travel < 1, inviting === start, inView)
			guest.tip = root.rotation.x - tipped
			guest.lift = root.position.y - stood
		}
	}
	update.stepAside = stepAside
	update.state = () =>
		guests.map(({ start, moved, travel, stand, habit, lodger }) => ({
			moved,
			aside: !!stand,
			at: start.at.toArray(),
			travel,
			...(habit ?? lodger).state(),
		}))
	return update
}
