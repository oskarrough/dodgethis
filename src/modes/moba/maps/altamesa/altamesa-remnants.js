import * as THREE from 'three'
import { sandstone } from '../../../../core/sandstone.js'
import { carvedBlock, brokenArch, brokenColumn, ruinStair } from '../../carve.js'

// Like Heltborg's towers in miniature. Two arches meet at the corner of each capital,
// one looking down the road, the other into a wing. Each has a long, swept shoulder.
function councilArch() {
	const blade = new THREE.Shape()
	blade.moveTo(-0.49, 0)
	blade.lineTo(-0.49, 0.1)
	blade.bezierCurveTo(-0.2, 0.12, -0.15, 0.24, -0.14, 0.41)
	blade.quadraticCurveTo(-0.13, 0.64, 0.11, 0.64)
	blade.lineTo(0.39, 0.64)
	blade.lineTo(0.39, 0)
	blade.lineTo(0.26, 0)
	blade.absarc(0.13, 0.405, 0.13, 0, Math.PI)
	blade.lineTo(0, 0)
	return new THREE.ExtrudeGeometry(blade, {
		depth: 0.08,
		bevelThickness: 0.014,
		bevelSize: 0.014,
		bevelOffset: -0.014,
		bevelSegments: 1,
		curveSegments: 5,
	})
		.deleteAttribute('uv')
		.translate(0, 0, -0.04)
}

// All standing stone is inside existing cover or beyond the walking bounds. The old
// builders left capitals and tools on their walls, not invisible obstacles on the road.
export function remnants({ layout, m, print, material }, s) {
	const red = []
	const pale = []
	const put = (geometry, x, y, z, turn = 0, parts = red) => {
		parts.push(geometry.rotateY(turn).translate(x, y, z))
	}
	for (const b of layout.boxes.filter((b) => b.kind === 'wall')) {
		const alongX = b.halfX > b.halfZ
		const length = alongX ? b.halfX : b.halfZ
		for (let n = -length + 2; n < length - 1; n += 5.2) {
			const x = b.x + (alongX ? n : 0)
			const z = b.z + (alongX ? 0 : n)
			put(carvedBlock(0.46, s.walls), x, m.wallHeight + 0.3, z, n * 0.13)
			put(sandstone(0.6, 0.12, 0.36, 0.08), x + 0.5, m.wallHeight + 0.08, z, 0.4, pale)
		}
	}

	const porcelain = []
	const celadon = []
	const top = m.pillarHeight + m.capHeight
	for (const { x, z } of layout.pillars.filter((p) => !p.ruin)) {
		put(sandstone(1.25, 0.22, 1.25, 0.07), x, top, z, 0, pale)
		// The tall corner faces the centre of the council, clear of the walls behind it.
		const turn = Math.atan2(-6 - x, -z) - Math.PI / 4
		const ledge = sandstone(0.18, 0.045, 0.18).translate(-0.07, 0.39, 0)
		for (const [part, batch] of [
			[councilArch(), porcelain],
			[ledge, celadon],
		]) {
			const wing = part
				.clone()
				.scale(1, 0.8, 1)
				.rotateY(-Math.PI / 2)
			put(part.translate(0, 0, 0.36), x, top + 0.11, z, turn, batch)
			put(wing.translate(0.32, 0, 0), x, top + 0.11, z, turn, batch)
		}
	}
	print(porcelain, material('cream'), 'altamesa-porcelain-crests')
	print(celadon, material('seaTeal'), 'altamesa-celadon-edges')

	// The southern wing catches the sun on low, broken stairs. The northern wing is
	// hemmed by taller arch fragments whose openings frame the cold cloud beyond.
	for (const x of [-8, 5, 20, 35]) {
		put(ruinStair(1.7), x, -0.7, 34.6, 0)
		put(brokenArch(2.1, s.walls), x, -0.6, -35.2, Math.PI)
	}
	// A pair of monumental, broken jambs beyond the eastern edge frame the last court.
	for (const side of [-1, 1]) {
		put(brokenArch(4.2, s.walls), 52, -0.7, side * 10.5, -Math.PI / 2)
		put(ruinStair(2.6), 51.5, -1.4, side * 19, Math.PI / 2)
	}
	// The side courts. A broken arch spans each door off the road, its jamb on the wall's end;
	// the columns stand broken inside their colliders, and Pozo's well is a ring of blocks.
	for (const d of s.doors) {
		// The carving faces the road; turned, the jamb stands on the door's other side.
		const size = d.width * 0.62
		const side = d.z < 0 ? -1 : 1
		put(
			brokenArch(size, s.walls),
			d.x + side * (d.width / 2 - size * 0.325),
			0,
			d.z,
			d.z < 0 ? 0 : Math.PI,
		)
	}
	for (const p of layout.pillars.filter((p) => p.ruin === 'column'))
		put(brokenColumn(p.r * 2, 3 + (Math.round(p.x * 7 + p.z) % 2), s.walls), p.x, 0, p.z, p.x + p.z)
	for (const p of layout.pillars.filter((p) => p.ruin === 'well')) {
		for (let i = 0; i < 10; i++) {
			const a = (i / 10) * Math.PI * 2
			const r = p.r - 0.25
			put(
				sandstone(0.78, 0.62, 0.42, 0.06),
				p.x + Math.cos(a) * r,
				0.31,
				p.z + Math.sin(a) * r,
				-a + Math.PI / 2,
				pale,
			)
		}
		put(carvedBlock(0.5, s.walls), p.x, 0.95, p.z - p.r + 0.2, Math.PI)
	}
	// Vigía looks north through a great broken arch on the rim; Solana's stair falls off the south.
	put(brokenArch(4.6, s.walls), -31, -0.8, -35.4, Math.PI)
	put(ruinStair(3.2), 43, -1.6, 35, 0)
	put(brokenColumn(1.6, 2, s.walls), 48.8, -0.5, 33.5, 0.7)
	print(red, material('courtShade'), 'altamesa-builders-remnants')
	print(pale, material('scenery'), 'altamesa-worn-capitals')
}
