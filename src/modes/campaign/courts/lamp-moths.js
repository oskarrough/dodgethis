import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { bump, clamp, ease, easeOver, wrap } from '../creatures/motion.js'

const ink = '#292341'
const cream = '#fff0bd'
const copper = '#e87745'
const { sin, cos } = Math

// Join successive rings of painted clay. A single point closes each end.
function ceramic() {
	const positions = [],
		colors = [],
		indices = []
	function loft(count, sections, sample) {
		let prev
		for (const section of sections) {
			const ring = []
			for (let i = 0; i < count; i++) {
				const angle = (i * 2 * Math.PI) / count
				const [x, y, z, tint, value = 1, tip] = sample(section, sin(angle), cos(angle), i)
				ring.push(positions.length / 3)
				positions.push(x, y, z)
				colors.push(...new THREE.Color(tint).multiplyScalar(value).toArray())
				if (tip) break
			}
			if (prev)
				for (let i = 0; i < count; i++) {
					const j = (i + 1) % count
					if (prev.length > 1) indices.push(prev[i], prev[j], ring[i] ?? ring[0])
					if (ring.length > 1) indices.push(prev[j] ?? prev[0], ring[j], ring[i])
				}
			prev = ring
		}
	}
	function finish() {
		const g = new THREE.BufferGeometry()
		g.setIndex(indices)
		g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
		g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
		return g
	}
	return { loft, finish }
}

// Millimetres from the feet, facing +z. A turned belly, a fluted ruff of
// porcelain and a dark hood pinched down between the eyes.
function mothParts() {
	const body = ceramic(),
		eyes = ceramic(),
		feelers = ceramic(),
		wing = ceramic()
	const plum = '#5e4059',
		honey = '#ffba6b',
		rust = '#aa4940'
	body.loft(
		24,
		[
			[8, 0, 0, ink],
			[16, 47, 44, ink],
			[36, 65, 56, plum],
			[44, 67, 60, ink],
			[47, 68, 61, copper],
			[51, 70, 62, honey],
			[54, 71, 63, ink],
			[70, 76, 67, plum],
			[85, 74, 68, ink],
			[90, 83, 74, rust, 4],
			[101, 98, 86, honey, 9],
			[106, 102, 90, cream, 10],
			[118, 104, 89, cream, 6],
			[130, 91, 78, '#d48053'],
			[126, 72, 69, ink],
			[140, 96, 85, ink],
			[163, 106, 94, '#352844'],
			[183, 107, 93, ink],
			[198, 112, 97, '#211934', 13],
			[202, 111, 97, '#805672', 13],
			[221, 96, 85, '#60486c', 9],
			[243, 62, 54, '#856078', 3],
			[250, 29, 25, '#a37b86'],
			[251, 0, 0, '#a37b86'],
		],
		([y, w, d, tint, dip = 0], x, z, i) => {
			const pleat = y < 125 && i % 3 === 0
			const drop = dip * (y < 125 ? Number(pleat) : Math.max(0, z) ** 24)
			return [
				x * w,
				y - drop,
				z * d + (y < 90 ? -13 : 0),
				tint,
				(0.85 - 0.26 * x + 0.1 * z) * (pleat ? 0.86 : 1),
				!w,
			]
		},
	)
	for (const s of [-1, 1]) {
		// Crooked feet tucked under the lip, toes splayed.
		body.loft(
			10,
			[
				[5, 0, 29, ink],
				[36, 23, 26, ink],
				[65, 26, 18, plum],
				[83, 22, 12, copper],
				[98, 13, 10, honey],
				[104, 0, 9, honey],
			],
			([z, r, y, tint], x, h) => [
				s * (32 + z * 0.2) + r * x,
				y + h * r * 0.62,
				z,
				tint,
				0.76 + 0.32 * h,
				!r,
			],
		)
		eyes.loft(
			12,
			[
				[0, -15],
				[8, -10],
				[10, 2],
				[9, 11],
				[6, 14],
				[0, 15],
			],
			([r, y], x, z) => [
				s * (42 + x * r),
				y,
				89 + z * r * 0.68 - x * r * 0.38,
				cream,
				0.95 + 0.16 * z,
				!r,
			],
		)
		// The comb of each antenna grows into a curled flame.
		feelers.loft(
			8,
			[
				[37, 0, 8, ink],
				[42, 37, 5, ink],
				[55, 60, 4, plum],
				[73, 76, 5, ink],
				[86, 85, 10, rust],
				[103, 91, 14, copper],
				[120, 98, 10, honey],
				[129, 107, 5, cream],
				[134, 120, 0, cream],
			],
			([x, y, r, tint], u, v) => [
				s * (x - u * r * 0.55),
				y + u * r,
				y * 0.14 + v * r * 0.74,
				tint,
				0.82 + 0.28 * u + 0.1 * v,
				!r,
			],
		)
		for (let i = 0; i < 3; i++)
			feelers.loft(
				6,
				[
					[0, 4],
					[0.45, 5],
					[1, 0],
				],
				([t, r], u, v) => [
					s * (62 + i * 13 + t * (8 + i * 4) + u * r),
					67 + i * 10 - t * (19 - i * 2),
					10 + v * r,
					copper,
					0.78 + 0.24 * v,
					!r,
				],
			)
	}
	// Two cupped lobes. Each painted moon is the centre of its own fan;
	// the bands run out to a scalloped, ink-dipped edge on both faces.
	function fan(outline, cx, cy, depth, base) {
		for (const side of [-1, 1])
			wing.loft(
				outline.length,
				[
					[0, cream],
					[0.14, cream],
					[0.16, ink],
					[0.28, ink],
					[0.31, honey],
					[0.34, base],
					[0.59, base],
					[0.61, cream],
					[0.68, cream],
					[0.71, base],
					[0.84, rust],
					[0.86, ink],
					[1, ink],
				],
				([r, tint], u, v, i) => {
					const [x, y] = outline[i]
					// Keep the pupil round, then follow the contour out to the edge.
					const moon = Math.min(0.46, 22 / Math.hypot(x - cx, y - cy))
					const t = r <= 0.34 ? (moon * r) / 0.34 : moon + ((1 - moon) * (r - 0.34)) / 0.66
					return [
						cx + (x - cx) * t,
						cy + (y - cy) * t,
						depth - 22 * t * t + side * 12 * (1 - t * t),
						tint,
						0.86 + (0.22 * (y - cy) * t) / 70 + 0.09 * side,
						!r,
					]
				},
			)
	}
	fan(
		[
			[0, 2],
			[75, 30],
			[128, 13],
			[140, -17],
			[130, -39],
			[118, -41],
			[111, -58],
			[90, -68],
			[78, -63],
			[64, -72],
			[43, -65],
			[23, -40],
		],
		86,
		-29,
		-14,
		'#bf5162',
	)
	fan(
		[
			[0, 0],
			[32, 50],
			[65, 82],
			[109, 103],
			[166, 116],
			[207, 112],
			[195, 84],
			[196, 65],
			[181, 42],
			[170, 39],
			[166, 24],
			[145, 10],
			[135, 12],
			[113, -5],
			[72, -14],
			[30, -10],
		],
		136,
		56,
		13,
		copper,
	)
	return [body, eyes, feelers, wing].map((part) => part.finish())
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
		lead: riders[0].body,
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
