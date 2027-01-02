import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'
import { glowMaterial } from '../../../core/marks.js'
import { kingFigure } from './king-figure.js'
import { K, POINTS } from './king.js'
import { bump, clamp, ease } from './motion.js'

const SEATED = 0.92 // his middle when he sits on you: the eye beneath stays just clear of his belly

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
		case 'bare': {
			// He stops swinging and spreads out to lie down, as the sulk finds him.
			const lying = ease((age - K.slink + 0.4) / 0.4)
			return {
				...base,
				bare: true,
				lids: 0.55,
				gape: age < 0.8,
				roll: Math.PI * (1 - ease((age - 0.15) / 0.5)),
				nod: 0.4 * ease((age - 0.7) / 0.5),
				// One look back for the crown.
				turn: 0.9 * bump((age - 1.3) / 0.9),
				sway: 0.5 * Math.sin(age * 9) * (1 - lying),
				splay: 0.25 + lying,
				kick: age < 0.6 ? 1 : 0,
			}
		}
		case 'sulk':
			// Flat out, with a sigh now and then. Once you have stood back, the tail pats his own back.
			return {
				...base,
				bare: true,
				frown: true,
				lids: 0.6,
				nod: 0.35,
				turn: 0.5 * Math.sin(age * 0.9) * settle,
				squash: 0.35 * settle + 0.18 * Math.max(0, Math.sin(age * 1.7)),
				splay: 1.25,
				beckon: king.mounts ? 1 : 0,
			}
		case 'climb':
			return {
				...base,
				bare: true,
				gape: age < 0.5,
				frown: true,
				lids: age < 0.5 ? 0 : 0.5,
				squash: 0.8 * bump(age / 0.45),
				roll: 0.12 * Math.sin(age * 16) * (1 - clamp(age)),
			}
		case 'ride':
		case 'land':
		case 'off': {
			// Every few seconds he looks round at you and has something to say about it.
			const word = (age % K.ride.grumble) / 1.3
			return {
				...base,
				bare: true,
				frown: true,
				lids: 0.55,
				pitch: -0.8 * king.pitch,
				roll: -king.bank,
				turn: -2.7 * bump(word),
				crane: bump(word),
				nod: 0.12 * Math.sin(age * 14) * bump(word),
				sway: 0.35 * Math.sin(t * 5),
				splay: 1.1,
			}
		}
		case 'throne':
			return {
				...base,
				lids: age < 1 ? 1 : 0.4,
				squash: 0.9 * bump(age / 0.4) + 0.12 * (1 + Math.sin(age * 18)),
				sway: Math.sin(age * 9),
				roll: 0.16 * Math.sin(age * 9),
				splay: 0.9,
				// Comfortable at last, he bends down to see who the chair is.
				nod: 1.9 * ease((age - 0.95) / 0.35),
				beckon: 0.6,
				tilt: 0.08 * Math.sin(age * 8),
			}
		case 'visit':
			return { ...base, bare: true, frown: true, lids: 0.5, pitch: 0.15 * settle, splay: 1.1 }
		case 'bring':
			return { ...base, lids: 0.35, pitch: 0.2 * settle, roll: 0.1 * Math.sin(age * 9) }
		default:
			// Hovering: he looks you over and beckons for the ball.
			return {
				...base,
				bare: !!king.beaten,
				beckon: 0.5 + 0.5 * Math.sin(t * 1.4),
				roll: 0.06 * Math.sin(t * 2),
			}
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
	rim.material.opacity = 0.9
	return {
		draw({ king, t }) {
			const shown = !!king
			figure.root.visible = rim.visible = shown
			shade.visible = shown && king.over !== false
			if (!shown) return
			const age = t - king.since
			const flying = !['down', 'dazed', 'throne', 'bare', 'sulk', 'climb', 'off'].includes(
				king.mode,
			)
			// The round is over when he takes his throne, so the last of the way down is only drawn.
			const y = king.mode === 'throne' ? king.y + (SEATED - king.y) * ease(age / 0.18) : king.y
			figure.root.position.set(king.x, y + (flying ? 0.08 * Math.sin(t * 3.1) : 0), king.z)
			figure.root.rotation.y = king.yaw
			figure.draw(kingPose(king, t))
			// Wide and faint when he is high. Once his place is fixed a ring marks it, and darkness fills the
			// ring from the middle until he lands.
			const aimed = king.mode === 'wiggle' || king.mode === 'drop'
			const warning = K.wiggle[Math.min(king.hits, K.wiggle.length - 1)]
			const filled = king.mode === 'wiggle' ? 0.9 * clamp(age / warning) : 1
			shade.scale.setScalar(
				aimed ? K.shade * (0.12 + 0.88 * filled) : 1.5 + 0.45 * clamp((king.y - 1) / 2),
			)
			shade.position.x = rim.position.x = aimed ? king.fromX : king.x
			shade.position.z = rim.position.z = aimed ? king.fromZ : king.z
			shade.material.opacity = aimed ? 0.62 : 0.24
			rim.visible = aimed
			rim.scale.setScalar(K.shade * (1 + 0.5 * (1 - ease(age / 0.25)) * (king.mode === 'wiggle')))
		},
		dispose() {
			figure.dispose()
		},
	}
}
