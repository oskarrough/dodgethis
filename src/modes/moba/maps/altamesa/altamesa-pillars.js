import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { kiln, piers } from '../../../../core/ceramic-buildings.js'

function cut(face, depth, bevel) {
	return new THREE.ExtrudeGeometry(face, {
		depth: depth - 2 * bevel,
		bevelThickness: bevel,
		bevelSize: bevel,
		bevelOffset: -bevel,
		bevelSegments: 1,
		curveSegments: 6,
	}).translate(0, 0, bevel - depth / 2)
}

// Cut back only the corners of the square, to meet the round stone that stops a throw.
function plinth(radius, height) {
	const a = radius * 0.79
	const b = Math.sqrt(radius * radius - a * a)
	const face = new THREE.Shape()
	face.moveTo(-a, -b)
	face.lineTo(-b, -a)
	face.lineTo(b, -a)
	face.lineTo(a, -b)
	face.lineTo(a, b)
	face.lineTo(b, a)
	face.lineTo(-b, a)
	face.lineTo(-a, b)
	return cut(face, height, 0.012)
		.rotateX(-Math.PI / 2)
		.translate(0, height / 2, 0)
}

function steppedTower({ vault, block }) {
	vault('oxide', -1.35, 0, 4, 3.8, 0, 7.4, 1.02, 3.2, {
		lights: [-1.06, 0, 1.06].map((x) => [x, 5.06, 0.31, 6.28, 0.36]),
	})
	block('biscuit', -1.35, 0, 4.1, 3.9, 7.38, 7.8)
	block('oxide', 1.5, 0, 1.74, 3.3, 0, 5.3)
	block('oxide', 3.2, 0, 1.7, 3, 0, 3.3)
	block('oxide', 4.67, 0, 1.4, 2.8, 0, 1.7)
}

function aqueduct({ vault, block }) {
	piers({ vault })
	block('biscuit', 0, 0, 10.4, 1.3, 7.28, 8)
}

// The high bell at the head of the valley, with one low chapel against its side.
function belfry({ vault, block, dome, bell }) {
	block('oxide', 1.4, 0, 4.4, 3.2, 0, 2.2)
	vault('oxide', 1.4, 0, 4.2, 2.4, 2.18, 7.2, 1.48, 4.92, { rise: 1.6 })
	block('biscuit', 1.4, 0, 4.48, 2.8, 7.18, 7.61)
	dome('oxide', 1.4, 0, 7.58, 1.16)
	bell(1.4, 6.56)
	vault('oxide', -2.35, 0, 3.3, 3, 0, 3.9, 0.96, 1.96)
}

// In the models the walls are porcelain and the second clay is a celadon glaze.
function miniature(draw, set) {
	draw({
		block(clay, cx, cz, w, d, low, top, bevel = 0.1) {
			set(
				clay,
				new RoundedBoxGeometry(w, top - low, d, 1, bevel).translate(cx, (low + top) / 2, cz),
			)
		},
		bell(cx, high) {
			const lip = [
				[0, -2.31],
				[0.2, -2.31],
				[0.2, -2],
				[0.9, -2],
				[0.9, -1.82],
				[0.62, -1.48],
				[0.51, -0.74],
				[0.36, -0.5],
				[0.14, -0.44],
				[0.14, 0],
				[0, 0],
			].map(([r, y]) => new THREE.Vector2(r, y))
			const bell = new THREE.LatheGeometry(lip, 14)
			set('biscuit', bell.toNonIndexed().translate(cx, high, 0))
			bell.dispose()
		},
		dome(clay, cx, cz, low, radius) {
			const cap = new THREE.SphereGeometry(radius, 16, 8, 0, 2 * Math.PI, 0, Math.PI / 2)
			set(clay, cap.toNonIndexed().translate(cx, low, cz))
			cap.dispose()
		},
		vault(clay, cx, cz, w, d, low, top, r, spring, options = {}) {
			const { rise = r, side, flare = 0, lights = [] } = options
			const face = new THREE.Shape()
			face.moveTo(-w / 2 - flare, low)
			face.lineTo(-w / 2, top)
			face.lineTo(w / 2, top)
			face.lineTo(w / 2 + flare, low)
			face.lineTo(r, low)
			face.absellipse(0, spring, r, rise, 0, Math.PI)
			face.lineTo(-r, low)
			for (const [x, sill, radius, shoulder, h] of lights) {
				const slit = new THREE.Path()
				slit.moveTo(x + radius, sill)
				slit.lineTo(x + radius, shoulder)
				slit.absellipse(x, shoulder, radius, h, 0, Math.PI)
				slit.lineTo(x - radius, sill)
				face.holes.push(slit)
			}
			const wall = cut(face, d, 0.08)
			if (side) wall.rotateY(-Math.PI / 2)
			set(clay, wall.translate(cx, 0, cz))
		},
	})
}

export function pillars({ pillars, m, print, material }) {
	const stone = []
	const porcelain = []
	const celadon = []
	const top = m.pillarHeight + m.capHeight
	for (const { x, z, r, ruin } of pillars) {
		if (ruin) continue
		stone.push(plinth(r, top - 0.08).translate(x, 0, z))
		stone.push(plinth(r, 0.08).translate(x, top - 0.08, z))
		// Each doorway looks down the open side of its corner of the maze.
		function place(draw, turn, scale, dx, dz) {
			miniature(draw, (clay, part) => {
				part
					.deleteAttribute('uv')
					.scale(...scale)
					.rotateY(turn)
				const batch = clay === 'oxide' ? porcelain : celadon
				batch.push(part.translate(x + dx, top, z + dz))
			})
		}
		if (z < 0) {
			if (x < 0) place(aqueduct, Math.PI / 2, [0.128, 0.09, 0.215], 0.39, 0)
			else place(steppedTower, 0, [0.131, 0.096, 0.115], -0.11, 0.32)
		} else if (x < 0) place(kiln, -Math.PI / 2, [0.168, 0.123, 0.22], 0, -0.385)
		else place(belfry, -Math.PI / 2, [0.145, 0.085, 0.116], -0.335, 0)
	}
	print(stone, material('courtShade'), 'altamesa-plinths')
	print(porcelain, material('cream'), 'altamesa-porcelain-buildings')
	print(celadon, material('seaTeal'), 'altamesa-celadon-glaze')
}
