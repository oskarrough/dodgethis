import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { pigment } from './architecture-view.js'
import { clayColors } from './light.js'

// The two jambs at the entrance, then the three posts leading you round to
// the east and the great gate beyond. The flower turns the corner with you.
const flowers = [
	[4, 'porcelain', 'oxide'],
	[7, 'oxide', 'biscuit'],
	[5, 'sand', 'umber'],
	[3, 'biscuit', 'oxide'],
	[8, 'sand', 'umber'],
	[9, 'celadon', 'oxide'],
	[10, 'sand', 'oxide'],
	[6, 'oxide', 'biscuit'],
]

export function highBastion(boxes, { wall }) {
	for (const [i, box] of boxes.entries()) {
		// The last two keep watch over a low battlement each, square in the great gate.
		if (i > 11) {
			wall(box, 'biscuit', { cap: 'porcelain' })
			continue
		}
		if (i < 4 || !flowers[i - 4]) {
			wall(box, i === 0 ? 'biscuit' : 'oxide', { cap: 'sand', piers: 4.5 })
			continue
		}
		const [petals, slip, clay] = flowers[i - 4]
		wall(box, clay, { cap: 'sand', relief: blossom(petals, slip) })
	}
}

function course(parts, box, y, h, inset, color) {
	const { x, z, halfX, halfZ } = box
	const block = new RoundedBoxGeometry(2 * (halfX - inset), h, 2 * (halfZ - inset), 1, 0.045)
	parts.push(pigment(block.translate(x, y, z), color))
}

// Each petal is folded down its middle, one cheek in sun and the other
// in shade. Cut back the courses, leaving the boss just flush with the coping.
function blossom(petals, slip) {
	return (parts, box, body) => {
		const { x, z, halfX, halfZ, height } = box
		const stone = clayColors[body.clay]
		body.w -= 0.2
		body.d -= 0.2
		body.clay = 'umber'
		const count = Math.max(1, Math.floor(height / 1.5))
		const step = (height - 0.66) / count
		for (let row = 0; row < count; row++) {
			course(parts, box, 0.42 + step * (row + 0.5), step - 0.012, 0.085, stone)
		}
		const color = clayColors[slip]
		for (let i = 0; i < 4; i++) {
			const half = i % 2 ? halfZ : halfX
			const depth = i % 2 ? halfX : halfZ
			if (half < 0.38) continue
			const r = Math.min(half * 0.7, height * 0.19)
			const y = height > 6 && half > 2 ? 4.85 : Math.max(1.6, r + 0.66)
			function face(g, tint) {
				g.translate(0, y, depth - 0.088)
					.rotateY((i * Math.PI) / 2)
					.translate(x, 0, z)
				parts.push(pigment(g, tint))
			}
			// A dressed square under the flower bridges the joint in the stone.
			face(new RoundedBoxGeometry(2.12 * r, 2.12 * r, 0.035, 1, 0.014), stone)
			const width = Math.min(0.36, 1.6 / petals)
			for (let k = 0; k < petals; k++) {
				const petal = new THREE.OctahedronGeometry(1, petals <= 5 ? 1 : 0)
				petal.scale(width * r, 0.45 * r, 0.078).translate(0, r * 0.57, 0.01)
				face(petal.rotateZ((k * 2 * Math.PI) / petals), color)
			}
			face(new THREE.IcosahedronGeometry(1, 1).scale(r * 0.19, r * 0.19, 0.088), '#f3bd71')
		}
		for (const y of [0.55, height - 0.44, height - 0.75]) course(parts, box, y, 0.13, 0.017, color)
	}
}

export function tiledWalls(boxes, { wall }) {
	for (const [i, box] of boxes.entries()) {
		if (i < 2) wall(box, 'celadon', { cap: 'porcelain', piers: 4.5, relief: tiles })
		else if (i < 4) wall(box, 'biscuit', { cap: 'porcelain', piers: 4.5 })
		else wall(box, 'sand', { cap: 'porcelain', relief: edging })
	}
}

function edging(parts, box) {
	course(parts, box, box.height - 0.39, 0.18, 0.009, '#4e8083')
	course(parts, box, 0.51, 0.09, 0.01, '#5e9694')
}

// The long faces carry four courses, set back from the uprights. Work
// from each length of surviving wall so the World doors cut the tile too.
function tiles(parts, { x, z, halfX, halfZ, height }, body) {
	if (halfX < 0.6) return
	body.d -= 0.08
	const n = Math.round(halfX * 1.4)
	const w = (2 * halfX - 0.45) / n
	const h = (height - 0.64) / 4
	const colors = ['#475378', '#485b7b', '#4b6082', '#4a5478']
	for (let j = 0; j < 4; j++) {
		for (let i = 0; i < n; i++) {
			const tile = new THREE.BoxGeometry(w - 0.04, h - 0.034, halfZ * 2 - 0.04).toNonIndexed()
			tile.translate(x + (i + 0.5 - n / 2) * w, 0.45 + (j + 0.5) * h, z)
			parts.push(pigment(tile, colors[(i * 3 + j * 7 + i * j) % 4], 0.45 + (j + 1) * h))
		}
	}
}
