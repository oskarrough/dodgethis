import * as THREE from 'three'
import { KIND } from './workshop-light.js'

const { plain, wood, worn } = KIND
export const clay = ['#d9b79c', '#c98f6c', '#b8694a', '#e6d3bd', '#a98a80']
const glaze = ['#6f7f9a', '#8a4f3c', '#e2cfae', '#7d8f7a', '#4d4a5e', '#c7a06a']

// What a potter leaves standing about. Each takes the bench (workshop-parts.js), a place and the dice.
export function potter({ box, turned, rod, put, thing }, roll) {
	const pick = (list) => list[Math.floor(roll(0, list.length - 0.001))]

	function bowl([x, y, z], r, tint = pick(clay)) {
		const h = r * roll(0.55, 0.75)
		const profile = [
			[0, 0],
			[r * 0.42, 0],
			[r * 0.8, h * 0.45],
			[r, h],
			[r * 0.92, h],
			[r * 0.7, h * 0.5],
			[0, h * 0.18],
		]
		turned(profile, tint, [x, y, z], 16)
		return h
	}
	// Bowls inside bowls, none of them quite straight.
	function nest([x, y, z], r, count, tint) {
		for (let i = 0; i < count; i++)
			bowl([x + roll(-0.012, 0.012), y + i * r * 0.24, z + roll(-0.012, 0.012)], r, tint)
	}
	function jar([x, y, z], r, h, tint = pick(glaze)) {
		const profile = [
			[0, 0],
			[r * 0.6, 0],
			[r * 0.95, h * 0.35],
			[r, h * 0.58],
			[r * 0.62, h * 0.86],
			[r * 0.6, h * 0.92],
			[r * 0.72, h],
			[r * 0.58, h],
			[r * 0.48, h * 0.85],
			[0, h * 0.7],
		]
		turned(profile, tint, [x, y, z], 16)
	}
	function mug([x, y, z], r = 0.05, h = 0.11, tint = pick(glaze)) {
		const profile = [
			[0, 0],
			[r, 0],
			[r, h],
			[r * 0.84, h],
			[r * 0.84, h * 0.2],
			[0, h * 0.2],
		]
		turned(profile, tint, [x, y, z], 12)
	}
	// Brushes and wooden tools in whatever was empty.
	function brushes([x, y, z], count = 7) {
		mug([x, y, z], 0.062, 0.15)
		for (let i = 0; i < count; i++) {
			const a = roll(0, 6.28)
			const lean = roll(0.03, 0.08)
			const high = roll(0.24, 0.36)
			const tip = [x + Math.cos(a) * lean, y + high, z + Math.sin(a) * lean]
			rod([x, y + 0.04, z], tip, 0.007, pick(['#c99a68', '#a56c43', '#e0c08e']), wood, 5)
			if (i % 2) put(new THREE.SphereGeometry(0.013, 5, 4), '#5a4650', plain, tip)
		}
	}
	// Round boards, stacked as they came to hand.
	function boards([x, y, z], r, count) {
		for (let i = 0; i < count; i++) {
			const profile = [
				[0, 0],
				[r, 0],
				[r, 0.024],
				[0, 0.024],
			]
			const at = [x + roll(-0.02, 0.02), y + i * 0.03, z + roll(-0.02, 0.02)]
			turned(profile, i % 5 === 3 ? '#b8805c' : pick(['#e3cdb0', '#d8bf9f']), at, 18, wood)
		}
	}
	// A tin or a box of something, set down a little askew.
	function tin([x, y, z], w, h, d, tint = pick(glaze)) {
		put(new THREE.BoxGeometry(w, h, d), tint, worn, [x, y + h / 2, z], [0, roll(-0.25, 0.25), 0])
	}
	// `out` is the way a plate faces: 1 along +z on the window wall, 0 along +x on the left wall.
	function plate([x, y, z], r, rim, middle, out) {
		const turn = out ? [Math.PI / 2, 0, 0] : [0, 0, -Math.PI / 2]
		const ring = (from, to, low, high, tint) =>
			turned(
				[
					[from, low],
					[to, high],
				],
				tint,
				[x, y, z],
				24,
				plain,
				turn,
			)
		ring(r, 0, 0, 0, rim)
		ring(r, r * 0.68, 0.035, 0.015, rim)
		ring(r * 0.68, 0, 0.015, 0.015, middle)
		turned(
			[
				[r, 0],
				[r, 0.035],
			],
			rim,
			[x, y, z],
			24,
			plain,
			turn,
		)
	}
	// Each is one thing on the shelf: where its foot is, how wide and high, and the air `over` it.
	const known =
		(what, make, size) =>
		(at, ...rest) => {
			const [r, h, over = 0] = size(...rest)
			return thing({ what, at: [...at], r, h, over, out: rest[3] }, () => make(at, ...rest))
		}
	const pots = {
		bowl: known('bowl', bowl, (r) => [r, r * 0.65]),
		nest: known('nest', nest, (r, n) => [r, r * (0.4 + 0.24 * n)]),
		jar: known('jar', jar, (r, h, tint, over = 0.4) => [r, h, over]),
		twin(at) {
			const r = 0.18
			const h = 0.41
			thing({ what: 'twin', at, r, h }, () => {
				jar(at, r, h, '#168885')
				for (const y of [0.16, 0.21])
					turned(
						[
							[r, y],
							[r + 0.003, y + 0.023],
						],
						'#ffecb4',
						at,
						16,
					)
			})
		},
		mug: known('mug', mug, (r = 0.05, h = 0.11) => [r, h]),
		brushes: known('brushes', brushes, () => [0.07, 0.3]),
		boards: known('boards', boards, (r, n) => [r, n * 0.03]),
		tin: known('tin', tin, (w, h) => [w / 2, h]),
		plate: known('plate', plate, (r) => [r, r]),
	}
	// Whatever is to hand, along a shelf from `a` to `b`, with gaps where something has been taken.
	function clutter(a, b, room, size = 1, open = 0) {
		const length = Math.hypot(b[0] - a[0], b[2] - a[2])
		for (let s = 0.07; s < length - 0.06;) {
			const k = s / length
			const at = [a[0] + (b[0] - a[0]) * k, a[1], a[2] + (b[2] - a[2]) * k]
			at[0] += roll(-0.03, 0.03)
			const what = roll()
			const r = size * roll(0.075, 0.115)
			const fits = Math.max(1, Math.floor((room * 0.85 - r * 0.7) / (r * 0.24)))
			if (what < 0.36) pots.nest(at, r, Math.min(fits, Math.floor(roll(2, 6))))
			else if (what < 0.62) {
				const h = Math.min(room * 0.86, size * roll(0.2, 0.34))
				pots.jar(at, r * 0.9, h, undefined, room + open - h)
			} else if (what < 0.74) pots.mug(at, r * 0.6, Math.min(room * 0.6, r * 1.3))
			else if (what < 0.9) {
				const h = Math.min(room * 0.4, r * roll(0.8, 1.3))
				pots.tin(at, r * 1.6, h, r * 1.8)
				if (roll() < 0.6) pots.tin([at[0], at[1] + h, at[2]], r * 1.3, h * 0.6, r * 1.4)
			} else pots.boards(at, r * 1.1, Math.min(6, Math.floor(room / 0.04)))
			s += r * 1.8 + (roll() < 0.12 ? 0.12 : roll(0, 0.02))
		}
	}
	return { box, clutter, ...pots }
}
