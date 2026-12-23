import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { glowMaterial } from '../../../core/marks.js'
import { kingFigure } from './king-figure.js'
import { K, POINTS } from './king.js'
import { bump, clamp, ease } from './motion.js'

// How the king looks in each of his moods, from the rules' own clock, so a replay shows the same king.
function kingPose(king, t) {
	const age = t - king.since
	const settle = ease(age / 0.25)
	const base = {
		t,
		left: POINTS - king.hits,
		snapped: t - king.hitAt,
		jewelled: king.ball !== null,
	}
	switch (king.mode) {
		case 'fetch':
			return { ...base, lids: 0, pitch: 0.2 * settle, nod: -0.15 }
		case 'lift':
			return { ...base, lids: 0.35, pitch: -0.15, roll: 0.15 * Math.sin(age * 12) }
		case 'gloat':
			// Eyes shut, chin up, swaying on the spot, and that tail.
			return {
				...base,
				lids: 1,
				nod: -0.2 + 0.05 * Math.sin(age * 4),
				roll: 0.12 * Math.sin(age * 4),
				beckon: 1,
				tilt: 0.06 * Math.sin(age * 4),
			}
		case 'come':
			return { ...base, lids: 0.45, pitch: 0.25 * settle, nod: 0.15 }
		case 'wiggle':
			// Bottom down, and it swings.
			return {
				...base,
				lids: 0.6,
				pitch: -0.5 * settle,
				nod: 0.75 * settle,
				sway: Math.sin(age * 13) * settle,
			}
		case 'drop':
			return { ...base, lids: 1, pitch: -0.5, nod: 0.5, splay: 1.5 }
		case 'dazed':
			return {
				...base,
				lids: 0.7 + 0.15 * Math.sin(age * 5),
				squash: bump(age / 0.4) + 0.12,
				roll: 0.12 * Math.sin(age * 5),
				nod: 0.18 * Math.cos(age * 5),
				splay: 0.9,
				tilt: 0.35 * settle,
				beckon: age > 1.2 ? 1 : 0,
			}
		case 'tug': {
			// The crown leaps at your hand the instant you press, and he hangs on.
			const pull = 0.42 * clamp(age / 0.05) + 0.05 * Math.sin(age * 60)
			return {
				...base,
				lids: 0,
				gape: true,
				crowned: [0, 0.02, pull],
				tilt: 0.1 * Math.sin(age * 50),
				pitch: 0.2 * clamp(age / 0.12),
				kick: 0.5,
			}
		}
		case 'fall': {
			const k = clamp(age / K.fall)
			const drawn = 0.42 + 0.35 * bump(k * 1.2)
			return {
				...base,
				lids: 0,
				gape: true,
				crowned: [0, 0.05, drawn * (1 - ease((k - 0.7) / 0.3))],
				pitch: 0.7 * bump(k),
				roll: Math.PI * ease((k - 0.15) / 0.8),
				kick: 1,
			}
		}
		case 'down':
			return {
				...base,
				lids: age < 1.2 ? 0 : 0.25,
				gape: true,
				squash: bump(age / 0.35),
				roll: Math.PI + 0.16 * Math.sin(age * 7),
				nod: 0.12 * Math.sin(age * 9),
				crowned: [0, 0, 0.04],
				tilt: 0.25,
				kick: 1,
				splay: 0.4,
			}
		case 'rise':
			return {
				...base,
				lids: 0.15,
				gape: age < 0.5,
				roll: Math.PI * (1 - ease(age / 0.6)),
				tilt: 0.2 * Math.sin(age * 25) * (1 - clamp(age / K.rise)),
				turn: 0.25 * Math.sin(age * 22) * bump(age / K.rise),
			}
		case 'bare':
			return {
				...base,
				bare: true,
				lids: 0.55,
				gape: age < 0.8,
				roll: Math.PI * (1 - ease((age - 0.15) / 0.5)),
				nod: 0.4 * ease((age - 0.7) / 0.5),
				// One look back for the crown.
				turn: 0.9 * bump((age - 1.3) / 0.9),
				sway: 0.5 * Math.sin(age * 9),
				splay: 0.25,
				kick: age < 0.6 ? 1 : 0,
			}
		case 'throne':
			return {
				...base,
				lids: age < 0.4 ? 1 : 0.4,
				squash: 0.9 * bump(age / 0.4) + 0.1 * (1 + Math.sin(age * 8)),
				sway: 0.6 * Math.sin(age * 8),
				splay: 0.9,
				beckon: 0.6,
				tilt: 0.08 * Math.sin(age * 8),
			}
		default:
			// Hovering: he looks you over and beckons for the ball.
			return { ...base, beckon: 0.5 + 0.5 * Math.sin(t * 1.4), roll: 0.06 * Math.sin(t * 2) }
	}
}

export function createKingView(root, own, jewel) {
	const figure = kingFigure(jewel)
	root.add(figure.root)
	const flat = (geometry, opacity) => {
		const mesh = new THREE.Mesh(
			own(geometry.rotateX(-Math.PI / 2)),
			own(glowMaterial('#2b1b3d', opacity)),
		)
		mesh.layers.set(FORWARD_LAYER)
		mesh.position.y = 0.035
		root.add(mesh)
		return mesh
	}
	const shade = flat(new THREE.CircleGeometry(1, 40), 0.25)
	const rim = flat(new THREE.RingGeometry(0.93, 1, 40), 0.7)
	rim.position.y = 0.04
	return {
		draw({ king, t }) {
			const shown = !!king
			figure.root.visible = shade.visible = rim.visible = shown
			if (!shown) return
			const age = t - king.since
			const flying = !['down', 'dazed', 'throne', 'bare'].includes(king.mode)
			figure.root.position.set(king.x, king.y + (flying ? 0.08 * Math.sin(t * 3.1) : 0), king.z)
			figure.root.rotation.y = king.yaw
			figure.draw(kingPose(king, t))
			// Wide and faint when he is high. Once his place is fixed it draws in, dark, to where he will land.
			const aimed = king.mode === 'wiggle' ? ease(age / 0.9) : king.mode === 'drop' ? 1 : 0
			const size = 1.5 + 0.45 * clamp((king.y - 1) / 2) * (1 - aimed) - 0.1 * aimed
			for (const mesh of [shade, rim]) {
				mesh.position.x = king.x
				mesh.position.z = king.z
				mesh.scale.setScalar(size)
			}
			shade.material.opacity = 0.24 + 0.34 * aimed
			rim.visible = aimed > 0
			rim.material.opacity = aimed
		},
		dispose() {
			figure.dispose()
		},
	}
}
