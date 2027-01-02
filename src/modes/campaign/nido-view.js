import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../core/stylepass.js'
import { airbrush, glowMaterial, link, linkGeometry } from '../../core/marks.js'
import { sandstone } from '../../core/sandstone.js'
import { guacharoFigure } from './creatures/guacharo-figure.js'
import { bump, clamp, easeOver } from './creatures/motion.js'
import { addNightSky, createNight } from './courts/night.js'
import { socket } from './devices.js'
import T from './tune.js'

export function addNido(layout, keep, sky, sun, placed, island) {
	const seat = placed.find((d) => d.device === 'socket')
	const gate = placed.find((d) => d.device === 'door' && d.id === seat?.to?.[0])
	if (!gate) return null
	const night = !island && createNight({ turned: Math.PI })
	const heavens = new THREE.Group()
	sky.add(heavens)
	const stars = addNightSky(heavens, sun, keep)
	stars.draw()
	heavens.rotation.set(-0.13, -1.24, 0)
	sky.material.color.set('#6751ac')
	const figure = keep(guacharoFigure())
	const { root } = figure
	layout.add(root)

	// A fluted lintel of dark stone, with just enough room above the shutter for moonlight.
	const stone = keep(makeStyleMaterial('enamelDusk'))
	const lip = keep(makeStyleMaterial('cream'))
	const block = (x, y, z, width, height, depth, material) => {
		const piece = new THREE.Mesh(keep(sandstone(width, height, depth)), material)
		piece.position.set(x, y, z)
		layout.add(piece)
	}
	for (const side of [-1, 1]) {
		const x = gate.x + (gate.halfX + 0.5) * side
		// Only the two outer folds have silver edges. Leave the luminous trail alone.
		block(x + side * 0.36, 1.45, gate.z + 0.256, 0.085, 2.8, 0.075, lip)
		block(x, 2.92, gate.z, 1.18, 0.26, 1.37, lip)
		block(x, 4.27, gate.z - 0.65, 1.26, 0.22, 1.36, lip)
		block(x, 4.53, gate.z - 0.65, 0.86, 0.32, 0.92, stone)
	}
	for (let i = -3; i <= 3; i++) {
		block(gate.x + i * 0.65, 3.36, gate.z - 0.06, 0.64, i === 0 ? 1.08 : 0.77, 0.82, stone)
	}

	// A strand of turquoise runs from the socket to a matching crescent in the shutter.
	const enamel = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 2.98, 3.2) }))
	function lit(geometry, x, y, z) {
		const mesh = new THREE.Mesh(keep(geometry), enamel)
		mesh.layers.set(FORWARD_LAYER)
		mesh.position.set(x, y, z)
		layout.add(mesh)
		return mesh
	}
	const arc = Math.PI * 1.4
	function crescent(x, y, z, scale) {
		const rim = lit(new THREE.TorusGeometry(socket.r - 0.06, 0.036, 8, 32, arc), x, y, z)
		rim.rotation.z = -(Math.PI + arc) / 2
		rim.scale.setScalar(scale)
		return rim
	}
	crescent(seat.x, socket.y - 0.022, seat.z + 0.052, 1).rotation.x = 0.4
	const crest = crescent(gate.x, 1.45, gate.z + gate.halfZ + 0.01, 1.9)
	if (island?.returnDoor) {
		const { x, z } = island.returnDoor
		block(x, 3.15, z, 4.4, 0.32, 0.84, lip)
		crescent(x, 1.6, z, 2.2)
		lit(new THREE.TorusGeometry(1.48, 0.047, 8, 48), x, 1.52, z)
	}
	const corner = { x: gate.x, z: seat.z }
	for (const [a, b] of [
		[seat, corner],
		[corner, gate],
	])
		link(lit(linkGeometry(), 0, 0, 0), a, b, 0.012, 0.045)

	// Gold under the throat shines through the fringe, and spills onto the paving below.
	const glow = keep(glowMaterial(new THREE.Color(4.2, 1.82, 0.11)))
	glow.map = airbrush().glow
	glow.blending = THREE.AdditiveBlending
	const pool = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2)), glow)
	pool.layers.set(FORWARD_LAYER)
	layout.add(pool)
	const cheek = keep(
		new THREE.SpriteMaterial({
			map: airbrush().glow,
			color: new THREE.Color(4.5, 1.92, 0.14),
			blending: THREE.AdditiveBlending,
			depthWrite: false,
		}),
	)
	for (const side of [-1, 1]) {
		const light = new THREE.Sprite(cheek)
		light.layers.set(FORWARD_LAYER)
		light.position.set(0.37 * side, -0.18, 0.68)
		light.scale.setScalar(0.8)
		root.add(light)
	}

	function draw({ t, flyer: f, p, devices, held, balls }) {
		crest.position.y = 1.45 - devices.doors[0] * (gate.height + 0.05)
		if (!f) return
		const age = t - f.since
		const carrying = f.mode === 'lap'
		const full = carrying ? easeOver(age, 0, 0.15) : 0
		const snap = carrying ? bump(age / 0.32) : 0
		const shrug = f.mode === 'shrug' ? bump(age / 0.85) : 0
		const puzzled = f.mode === 'puzzled'
		const joy = f.mode === 'glad' || f.mode === 'cheer'
		// It peeks before it makes a grab for the next ball. Don't blink through the warning.
		const laugh = f.mode === 'glad' ? 1 - easeOver(f.laugh, 0.8, 0.06) : 0
		const blink = f.mode !== 'glad' && age > 0.5 && t % 3.7 > 3.56
		const bank = full * (0.32 * Math.sin(age * 4) + 0.4 * bump((age - 0.15) / 0.8))
		const roll = joy ? Math.PI * 2 * easeOver(age, 0, 1) : 0
		const search = puzzled ? Math.sin(age * 9) : 0
		const beat = (1 - Math.cos(t * 8 + (carrying ? age * 4 : 0))) / 2
		const eye = new THREE.Vector3(p[0], p[1] + T.eye, p[2])
		root.position.set(f.x, f.y + 0.15 * beat + (joy ? 0.52 * bump(age) : 0), f.z)
		root.rotation.set(
			clamp(Math.atan2(f.y - eye.y, Math.hypot(f.x - eye.x, f.z - eye.z)), -0.3, 0.72) + 0.4 * snap,
			Math.atan2(eye.x - f.x, eye.z - f.z) + 0.75 * search,
			roll - bank + 0.25 * search,
			'YXZ',
		)
		const look = balls[0] && !carrying ? new THREE.Vector3(...balls[0].slice(1, 4)) : eye
		root.worldToLocal(look).normalize()
		figure.draw({
			t,
			open: blink ? 0.06 : 1 - 0.94 * laugh - 0.45 * shrug - 0.25 * full,
			gaze: puzzled ? [search, -0.6] : [clamp(look.x * 2, -1, 1), clamp(look.y * 2, -1, 1)],
			gape:
				f.mode === 'watch'
					? held === null
						? 1
						: 0.45 + 0.2 * Math.sin(t * 3)
					: Math.max(snap, joy ? 1 : 0),
			full,
			beat: beat * (1 - shrug),
			shrug: shrug + laugh * (0.5 + 0.5 * Math.sin(age * 19)),
			drift: [0.2 * full, bank],
		})
		pool.position.set(f.x, 0.025, f.z)
		glow.opacity = full * 0.64
		cheek.opacity = full * 0.91
	}

	return {
		draw,
		dispose() {
			heavens.removeFromParent()
			sky.material.color.setScalar(1)
			stars.dispose()
			if (night) night.dispose()
		},
	}
}
