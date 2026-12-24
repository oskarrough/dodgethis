import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { bump, clamp, ease, easeOver, wrap } from '../creatures/motion.js'

const ink = '#292341'
const cream = '#fff0bd'
const copper = '#e87745'
const { sin, cos } = Math

// Millimetres from the feet, facing +z. The pale stripe runs all the way
// round the collar. You see the back as often as the front on this ride.
function mothParts() {
	function paint(geometry, tint, shade = tint) {
		const colors = []
		const normal = geometry.attributes.normal
		const dark = new THREE.Color(shade)
		const light = new THREE.Color(tint)
		for (let i = 0; i < normal.count; i++) {
			const k = clamp(0.52 + normal.getY(i) * 0.6 - normal.getX(i) * 0.25)
			colors.push(...dark.clone().lerp(light, k).toArray())
		}
		geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
		return geometry
	}
	const oval = (x, y, z, w, h, d, tint, shade) =>
		paint(new THREE.SphereGeometry(1, 16, 10).scale(w, h, d).translate(x, y, z), tint, shade)
	const sides = [-1, 1]
	const body = [
		oval(0, 64, -8, 74, 65, 66, '#765068', ink),
		oval(0, 100, 0, 84, 36, 76, '#ffcb78', '#bd593c'),
		oval(0, 119, 0, 102, 29, 82, cream, '#da8d59'),
		oval(0, 170, 0, 113, 81, 93, '#514067', '#201c39'),
	]
	const feelers = []
	const eyes = []
	for (const s of sides) {
		body.push(oval(s * 44, 17, 61, 29, 19, 40, '#503750', ink))
		eyes.push(oval(s * 44, 0, 86, 10, 15, 5, cream))
		const stem = new THREE.QuadraticBezierCurve3(
			new THREE.Vector3(s * 41, 0, 0),
			new THREE.Vector3(s * 55, 74, 8),
			new THREE.Vector3(s * 116, 88, 16),
		)
		feelers.push(
			paint(new THREE.TubeGeometry(stem, 8, 5, 6), ink),
			oval(0, 0, 0, 28, 12, 12, '#ffc77f', copper)
				.rotateZ(s * 0.28)
				.translate(s * 115, 88, 16),
		)
	}

	// A pair of clipped points, with the same moon on both faces of each wing.
	const feather = (outline, tint, scale = 1) => {
		const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
		const g = new THREE.ShapeGeometry(shape)
		g.translate(-96, -30, 0).scale(scale, scale, 1).translate(96, 30, 0)
		return paint(g, tint)
	}
	const fore = [
		[0, 0],
		[52, 72],
		[149, 109],
		[198, 104],
		[179, 46],
		[145, 9],
		[84, -15],
	]
	const aft = [
		[0, 2],
		[92, 33],
		[130, -20],
		[98, -65],
		[49, -55],
	]
	const wing = [feather(aft, ink), feather(fore, ink)]
	for (const s of sides) {
		wing.push(
			feather(aft, '#ba5261', 0.85).translate(0, 0, s),
			feather(fore, copper, 0.87).translate(0, 0, s * 2),
			feather(
				[
					[58, 1],
					[92, 74],
					[113, 80],
					[95, 4],
				],
				cream,
			).translate(0, 0, s * 3),
			paint(new THREE.CircleGeometry(20, 12).translate(143, 57, s * 3), ink),
			paint(new THREE.CircleGeometry(11, 12).translate(143, 57, s * 4), cream),
		)
	}
	return [body, eyes, feelers, wing].map((parts) => mergeGeometries(parts))
}

export function addLampMoths(head, cup, wick, wall) {
	const root = new THREE.Group()
	root.name = 'lamp-moths'
	root.visible = false
	root.position.copy(head.position)
	head.parent.add(root)
	const parts = mothParts()
	const cloth = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
	function part(parent, index, x, y, z) {
		const mesh = new THREE.Mesh(parts[index], cloth)
		mesh.layers.set(FORWARD_LAYER)
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}

	// Three more keep watch from the shelf. The last is small enough to ride in the pot.
	const riders = [1, 0.68, 0.56, 0.48].map((size, i) => {
		const body = part(root, 0, 0, 0, 0)
		body.rotation.order = 'YXZ'
		const eyes = part(body, 1, 0, 172, 0)
		const feelers = part(body, 2, 0, 225, 0)
		const left = part(body, 3, -64, 106, -38)
		left.scale.x = -1
		const right = part(body, 3, 64, 106, -38)
		const shelf = cup.clone().sub(head.position)
		shelf.x += 0.14
		shelf.z += [0, 0.17, -0.15, -0.62][i]
		return { body, eyes, feelers, left, right, size, shelf, way: i ? 0 : 1 }
	})
	// The little one has seen how large she can make herself in the lamplight.
	// Print her on the plaster, with the same wing beat and the same blink.
	const light = wick.clone().sub(head.position)
	light.y += 0.21
	const shadow = riders[3].body.clone()
	const shade = new THREE.MeshBasicMaterial({ color: ink, side: THREE.DoubleSide })
	shadow.traverse((part) => {
		part.material = shade
	})
	const [eyes, feelers, left, right] = shadow.children
	eyes.material = cloth
	shadow.rotation.y = Math.PI / 2
	shadow.position.set(wall - head.position.x + 0.036, 0.052, light.z + 0.24)
	root.add(shadow)
	let crossing = 0
	let depart = Infinity
	let aboard = 0
	let age = 0
	let stopped = 0
	let leaveAt = 9
	let caught = false
	function draw(dt, speed, bearing, near) {
		root.visible = near
		if (!near) return
		age += dt
		stopped = speed ? 0 : stopped + dt
		if (stopped > leaveAt && aboard) {
			aboard--
			leaveAt++
		}
		// One lap together before she flies across. If the ball hits the
		// shadow, she races back to the pot for the ride the other way.
		if (aboard === 3) crossing = clamp(crossing + (age > depart ? dt : -dt) / 0.8)
		else if (!riders[3].way) crossing = 0
		const rush = easeOver(speed, 1, 5)
		for (const [i, rider] of riders.entries()) {
			const { body, eyes, feelers, left, right, size, shelf } = rider
			rider.way = clamp(rider.way + (i <= aboard ? dt : -dt) / 0.9)
			const seat = ease(rider.way)
			const lamp = i === 3 ? ease(crossing) : 0
			const flight = Math.max(bump(rider.way), i === 3 ? bump(crossing) * seat : 0)
			const turn = head.rotation.y + [0, 2.1, -2.1, 0][i]
			// Caught on the wheel, she holds quite still behind her wings.
			// Only when you give her a push does she admit to being dizzy.
			const dizzy = caught ? 0 : bump(stopped / 1.65) * sin(stopped * 10 + i) * seat * (1 - lamp)
			const shy =
				!i && caught ? (1 - easeOver(speed, 0, 1.5)) * (1 - easeOver(stopped, 0.55, 0.6)) : 0
			const t = age + i * 0.45 - shy * stopped
			const ask = !i && stopped > 2 ? bump(((stopped - 2) % 2.8) / 0.38) : 0
			const leap = ask * 0.075 + flight * 0.5
			if (i === 3) {
				body.position.set(0.05 * cos(turn), 0.216 + rush * 0.035, -0.05 * sin(turn))
				body.position.lerp(light, lamp)
				body.position.y += lamp * 0.028 * sin(t * 9)
			} else body.position.set(0.318 * sin(turn), 0.008, 0.318 * cos(turn))
			body.position.lerp(shelf, 1 - seat)
			body.position.y += leap
			const look = 0.95 * sin(bearing - turn) * (1 - rush)
			const facing = seat < 0.6 || lamp > 0.4 ? 1.95 : turn + look
			body.rotation.y += wrap(facing - body.rotation.y) * (1 - flight * Math.exp(-10 * dt))
			body.rotation.z = dizzy * 0.48 + 0.04 * sin(t * 3) - rush * seat * 0.21
			body.rotation.x = shy * 0.17 - (rush * seat * 0.24 + ask * 0.23) - 0.08
			body.scale.setScalar(size / 1000)
			body.scale.y *= 1 + sin(t * 4) * 0.035 - shy * 0.27 + ask * 0.1
			eyes.scale.y = 1 - 0.87 * (1 - shy) * bump((t % 3.6) / 0.16) + shy * 0.3
			feelers.rotation.x = 0.17 * sin(t * 7) - rush * seat * 0.85 + shy
			feelers.rotation.z = -dizzy * 0.48
			const joy = rush * seat * (1 - lamp) + ask + lamp * 0.62
			const spread = -0.28 + joy * (0.87 + 0.16 * sin(t * 17)) + flight * 0.69 + shy * 0.08
			const fold = 0.52 * (1 - joy) + flight * sin(t * 44) - shy * 2.55 + lamp * 0.68 * sin(t * 12)
			// She covers her collar with both wings and peeps over them.
			left.position.x = -(right.position.x = 64 + shy * 32)
			left.position.z = right.position.z = -38 + shy * 85
			left.rotation.set(0, -fold, -spread)
			right.rotation.set(0, fold, spread)
		}
		const small = riders[3]
		const size = easeOver(crossing * small.way, 0.65, 0.35)
		shadow.visible = size > 0
		shadow.scale.set(size * 0.0024, size * 0.00176, 0.00006)
		eyes.scale.copy(small.eyes.scale)
		feelers.rotation.copy(small.feelers.rotation)
		left.rotation.copy(small.left.rotation)
		right.rotation.copy(small.right.rotation)
	}
	return {
		draw,
		hitsShadow(x, y, z) {
			return (
				aboard === 3 &&
				shadow.visible &&
				Math.abs(x - wall) < 0.16 &&
				y > 0.7 &&
				y < 1.52 &&
				Math.abs(z - head.position.z - shadow.position.z) < 0.73
			)
		},
		notice() {
			caught = true
		},
		invite() {
			caught = false
			leaveAt = 9
			depart = age + 2.15
			aboard = Math.min(3, aboard + 1)
		},
		reset() {
			aboard = crossing = 0
			for (const rider of riders.slice(1)) rider.way = 0
		},
		dispose() {
			root.removeFromParent()
			shade.dispose()
			cloth.dispose()
			for (const part of parts) part.dispose()
		},
	}
}
