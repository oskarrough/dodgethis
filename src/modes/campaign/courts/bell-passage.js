import * as THREE from 'three'
import { sandstone } from '../../../core/sandstone.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { transfer } from './water-gate.js'

// The bell gable stands right behind the Puffers' low south wall. Beat them and that
// wall goes down in three pieces, one to a syllable. The fish painted on each puffs
// himself up, his bell rings and he sinks into the paving, until you see who is
// hopping about in the doorway. The road round by the west door is always open.
const y = 0.9
const z = 78.75
const west = -50.3
const wide = 1.066
const tall = 2.2
const swell = 0.42 // seconds he holds his breath
const fall = 0.55
// From the left as you stand in the court, with a pause before the last.
const fish = [
	{ x: west + 2.5 * wide, at: 0.8, pitch: 1.5 },
	{ x: west + 1.5 * wide, at: 1.6, pitch: 1.25 },
	{ x: west + 0.5 * wide, at: 2.85, pitch: 0.94 },
]

// The doorway in the wall, where the court stood before the lands were spread out.
export const bellGap = (shift) => ({
	axis: 'x',
	x: west + 1.5 * wide + 0.01 - shift.x,
	z: z - shift.z,
	width: 3 * wide - 0.02,
})

// From here all three pieces, and then the lit doorway, are in one look. Court-local.
export const bellView = {
	from: { x: -9.65, z: 1.4 },
	at: { x: -12.55, z: 0.65 },
	look: { x: -15.65, y: 2.3, z: 4.86 },
}

export function buildBellPassage(collision) {
	const shutters = fish.map(({ x }) => ({ x, z, halfX: wide / 2, halfZ: 0.27, masonry: true }))
	collision.geometry.stonework.push(...shutters)
	function sink(i, depth) {
		shutters[i].bottom = y - depth * (tall + 0.06)
		shutters[i].height = shutters[i].bottom + tall
	}
	fish.forEach((_, i) => sink(i, 0))
	return { shutters, sink }
}

function puffer(c, roll, brush) {
	const blue = '#42577a'
	const wash = '#798f95'
	const ivory = '#e0ccb1'
	c.translate(256, 256)
	for (let i = 0; i < 18; i++) {
		c.save()
		c.rotate((i * Math.PI) / 9 + 0.06 * roll())
		brush(blue, 'M-15 -150 Q-5 -182 3 -214 Q8 -180 17 -150Z')
		c.restore()
	}
	brush(blue, 'M140 -25 Q205 -92 232 -66 Q205 -8 234 58 Q196 76 140 28Z')
	brush(
		blue,
		'M0 -166 C118 -166 168 -84 166 2 C164 104 92 166 0 166 C-98 166 -168 96 -166 0 C-164 -98 -96 -166 0 -166',
	)
	brush(ivory, 'M-148 46 C-84 92 74 94 148 40 C124 118 72 148 0 149 C-76 148 -128 110 -148 46')
	brush(wash, 'M28 -4 Q92 -42 108 14 Q84 62 30 32 Q62 14 28 -4')
	for (const x of [-96, -4]) {
		c.beginPath()
		c.arc(x, -48, 31, 0, Math.PI * 2)
		c.fillStyle = '#fff0d2'
		c.fill()
		c.beginPath()
		c.arc(x - 6, -43, 14, 0, Math.PI * 2)
		c.fillStyle = '#26344f'
		c.fill()
	}
	brush(wash, 'M-76 14 Q-50 -6 -24 14 Q-50 44 -76 14')
}

// Scales down to the water, and a wave that runs on from one piece to the next.
function glazed(c, roll, brush) {
	c.fillStyle = '#8fa9a2'
	c.fillRect(0, 0, 320, 660)
	for (let j = 0; j < 14; j++)
		for (let i = -1; i < 5; i++) {
			c.beginPath()
			c.arc(80 * i + (j % 2) * 40 + roll() * 4, 52 * j + roll() * 6, 48, Math.PI, 2 * Math.PI)
			c.fillStyle = ['#91aaa1', '#9db5a8', '#a8bcab'][Math.floor(3 * roll())]
			c.fill()
			c.strokeStyle = '#cbcaae'
			c.lineWidth = 2
			c.stroke()
		}
	brush('#798f95', 'M-20 530 C60 440 110 560 180 510 S280 450 340 530 V680 H-20Z', 0.7)
	brush('#42577a', 'M-20 570 C40 500 120 610 190 560 S290 500 340 570 V680 H-20Z')
	brush(
		'#e0ccb1',
		'M10 562 Q100 590 176 560 Q110 612 10 562 M196 556 Q264 520 316 556 Q262 542 196 556',
	)
	brush('#42577a', 'M0 0 H320 V16 H0Z')
}

const ease = (k) => THREE.MathUtils.smoothstep(k, 0, 1)

// `toll(i, pitch)` rings a bell of the gable.
export function bellPassage(scene, keep, { shutters, sink }, gate, won, toll) {
	const stone = keep(sandstone(wide, tall, 0.54))
	const glaze = keep(makeStyleMaterial('seaTeal'))
	const tile = keep(new THREE.PlaneGeometry(1, 1))
	const paint = keep(
		new THREE.MeshBasicMaterial({
			map: keep(transfer(512, 512, puffer)),
			transparent: true,
			depthWrite: false,
		}),
	)
	const tiling = keep(
		new THREE.MeshBasicMaterial({ map: keep(transfer(320, 660, glazed)), color: '#cfc8d8' }),
	)
	const face = keep(new THREE.PlaneGeometry(wide - 0.05, tall - 0.06))
	const pieces = fish.map(({ x }) => {
		const piece = new THREE.Mesh(stone, glaze)
		const drawn = new THREE.Mesh(tile, paint)
		for (const [mesh, proud] of [
			[new THREE.Mesh(face, tiling), 0.276],
			[drawn, 0.284],
		]) {
			mesh.layers.set(FORWARD_LAYER)
			mesh.rotation.y = Math.PI
			mesh.position.z = -proud
			piece.add(mesh)
		}
		drawn.position.y = 0.12
		piece.position.set(x, 0, z)
		scene.add(piece)
		return { piece, drawn }
	})
	let passed = won(gate)
	let age = passed ? Infinity : 0
	let rung = passed ? fish.length : 0
	gate.mark = (now) => {
		passed = now
	}
	return (dt) => {
		if (passed) age += dt
		for (const [i, { at, x, pitch }] of fish.entries()) {
			const held = age - at
			const gone = ease((held - swell) / fall)
			const breath = ease(held / swell) * (1 - gone)
			if (rung === i && held >= swell) {
				rung++
				toll(i, pitch)
			}
			sink(i, gone)
			const { piece, drawn } = pieces[i]
			piece.visible = gone < 1
			piece.position.y = shutters[i].bottom + tall / 2
			piece.position.x = x + (breath > 0 && !gone ? 0.012 * Math.sin(held * 70) : 0)
			drawn.scale.setScalar(0.7 + 0.32 * breath)
		}
	}
}
