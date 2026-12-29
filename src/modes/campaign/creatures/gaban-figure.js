import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { jarPose } from '../sim.js'
import T from '../tune.js'
import { G } from './gaban.js'
import { HUG_TAKES, hugActs } from './gaban-hug.js'
import { TURN, turnAt, WAIT } from './gaban-juggle.js'
import { jarFace } from '../../../core/creatures/jar-face.js'
import { bump, clamp, ease, easeOver } from './motion.js'

// Gabán, upright on two solid feet: a heavy belly, real shoulders, and three pairs of thick furry arms
// down his sides, like three people in one coat. Each pair moves as a pair, and with some weight. The
// lowest, with the red wristbands, is the one that wants the ball. He faces +z. `T.profiles.gaban` is his
// body and head, and a ball meets just that; his arms and hair stand outside it.
// Everything he does follows from `jar.coat` and the clock, so a replay can show him at any moment.

const { sin, cos, PI, max, abs, sqrt } = Math
const { lerp, mapLinear } = THREE.MathUtils
const SIDES = 15
const FACET = (2 * PI) / SIDES
const sides = [1, -1]
const v = (x, y, z) => new THREE.Vector3(x, y, z)

const LEGS = 0.2 // the coat ends here; under it are his legs
const outline = [[0.01, LEGS], ...T.profiles.gaban.filter(([, y]) => y > LEGS)].map(
	([r, y]) => new THREE.Vector2(r, y),
)
function radiusAt(y) {
	const i = max(
		1,
		outline.findIndex((p) => p.y >= y),
	)
	return mapLinear(y, outline[i - 1].y, outline[i].y, outline[i - 1].x, outline[i].x)
}

// A tier of his coat: a skirt of hair round his back and sides, from `y` down to a ragged hem that
// stands `out` from the hide. `from` is the angle at which it stops short of his front.
function tier(y, drop, out, from, teeth, shift = 0) {
	const points = []
	const STEP = (2 * PI - 2 * from) / teeth
	const at = (a, h, r) => [sin(a) * r, h, cos(a) * r]
	const top = (a) => at(a, y, radiusAt(y) + 0.02)
	const hem = (a, long) => {
		const h = y - drop * long
		// It thins out towards the front, and there it lies flat.
		const side = THREE.MathUtils.smoothstep(PI - abs(a - PI), from - 0.1, from + 0.6)
		return at(a, h, radiusAt(max(0.14, h)) + 0.04 + out * long * side)
	}
	for (let i = 0; i < teeth; i++) {
		const a = from + i * STEP
		const b = a + STEP
		const tip = a + STEP * (0.5 + shift)
		const long = 1 + 0.18 * sin(i * 2.7 + y * 9)
		const [ta, tm, tb] = [top(a), top((a + b) / 2), top(b)]
		const [ha, ht, hb] = [hem(a, 0.55), hem(tip, long), hem(b, 0.55)]
		for (const corner of [ta, ha, tm, tm, ha, ht, tm, ht, hb, tm, hb, tb]) points.push(...corner)
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	geometry.setAttribute(
		'uv',
		new THREE.BufferAttribute(new Float32Array((points.length / 3) * 2), 2),
	)
	geometry.computeVertexNormals()
	return geometry
}
const merged = (parts) => {
	const whole = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
	for (const g of parts) g.dispose()
	return whole
}

// A bare patch on his front. `edge(u)` gives [angle, bottom, top] for u from -1 to 1, and it swells by
// `proud` in the middle.
function patch(edge, proud) {
	const COLUMNS = 20
	const ROWS = 9
	const geometry = new THREE.PlaneGeometry(1, 1, COLUMNS, ROWS)
	const { position } = geometry.attributes
	for (let i = 0; i <= COLUMNS; i++) {
		const u = (2 * i) / COLUMNS - 1
		const [angle, bottom, top] = edge(u)
		for (let j = 0; j <= ROWS; j++) {
			const w = 1 - (2 * j) / ROWS
			const y = lerp(bottom, top, (w + 1) / 2)
			const swell = proud * sqrt(max(0, (1 - u * u) * (1 - w * w)))
			const r = radiusAt(y) + 0.015 + swell
			position.setXYZ(j * (COLUMNS + 1) + i, sin(angle) * r, y, cos(angle) * r)
		}
	}
	geometry.computeVertexNormals()
	return geometry
}

// Half an arm, from 0 to 1 along +y, as thick at the wrist as at the shoulder. It is stretched to length.
const THICK = 0.235
const limb = (r) =>
	new THREE.LatheGeometry(
		[
			[0.01, -0.12],
			[r * 0.8, -0.08],
			[r, 0.08],
			[r * 1.06, 0.5],
			[r, 0.94],
			[r * 0.8, 1.06],
			[0.01, 1.1],
		].map(([x, y]) => new THREE.Vector2(x, y)),
		10,
	)
// Hair hanging off the underside of it. `limb` is turned so that this is +z.
const tufts = (r) =>
	merged(
		[0.24, 0.52, 0.8].map((y, i) =>
			new THREE.ConeGeometry(0.17, 0.26, 4, 1)
				.toNonIndexed()
				.scale(1.1, 1, 0.55)
				.rotateX(PI / 2 + 0.5)
				.translate(0.05 * (i - 1), y, r),
		),
	)

// Where each pair hangs from, topmost first, and how long the halves of an arm are.
const pairs = [
	{ shoulder: [0.8, 1.5, 0.16], upper: 0.76, fore: 1.02 },
	{ shoulder: [0.92, 1.16, 0.08], upper: 0.72, fore: 0.92 },
	{ shoulder: [0.92, 0.82, 0.02], upper: 0.56, fore: 0.6 },
]

// An arm: where the wrist is, which way the elbow points, and which way the fingers and the palm face.
// All for his left; the right is the mirror image.
const arm = (wrist, elbow, fingers, palm) => ({ wrist, elbow, fingers, palm })
const twice = (a) => [a, a]
const mixed = (a, b, k) => {
	const out = {}
	for (const key in a) out[key] = a[key].map((n, i) => lerp(n, b[key][i], k))
	return out
}

// Folded on his chest, one over the other, and the pair below holding his belly.
const folded = [
	[
		arm([-0.3, 1.27, 1.36], [0.9, -0.5, 0.8], [-1, 0.05, -0.35], [0, 0, -1]),
		arm([-0.3, 1.4, 1.2], [0.9, -0.5, 0.8], [-1, 0.05, -0.4], [0, 0, -1]),
	],
	[
		arm([0.2, 0.78, 1.34], [1, -0.5, 0.6], [-1, 0, 0], [0, 0, -1]),
		arm([0.1, 0.9, 1.26], [1, -0.5, 0.6], [-1, 0, 0], [0, 0, -1]),
	],
	twice(arm([1.2, 0.5, 0.5], [0.6, 0, -1], [0.1, -0.6, 0.8], [-0.2, 0.8, 0.6])),
]
// All of them over his head, one pair of hands under the next, as you would lift a boulder.
const aloft = [
	twice(arm([0.3, 2.5, 0.2], [1, 0, 0.2], [0.1, 1, 0], [-1, 0.1, 0])),
	twice(arm([0.56, 2.34, 0.24], [1, 0, 0.2], [-0.3, 1, 0], [-1, 0.2, 0])),
	twice(arm([0.8, 2.04, 0.3], [1, 0, 0.2], [-0.4, 1, 0], [-1, 0.2, 0])),
]
// Then down they come, and hang there, the three on a side together.
const spent = [
	twice(arm([1.5, 0.98, 0.62], [0.8, 0.2, -0.6], [0.05, -1, 0.25], [-0.6, 0, -0.6])),
	twice(arm([1.5, 0.72, 0.24], [0.8, 0.2, -0.6], [0.05, -1, 0.1], [-0.8, 0, -0.4])),
	twice(arm([1.3, 0.48, -0.06], [0.8, 0.2, -0.6], [0.05, -1, 0], [-1, 0, 0])),
]
const swung = [
	twice(arm([0.72, 1.3, 1.5], [1, 0, 0], [0.1, -0.2, 1], [0, -1, 0])),
	twice(arm([0.98, 0.95, 1.28], [1, 0, 0], [0.1, -0.3, 1], [0, -1, 0])),
	twice(arm([1.1, 0.6, 0.9], [1, 0, 0], [0.1, -0.4, 1], [0, -1, 0])),
]
// Hands out, palms up, three on each side of the belly, as children ask for a sweet.
const asking = [
	twice(arm([0.88, 1.42, 1.42], [0.5, -1, 0], [-0.12, 0.3, 1], [-0.25, 1, -0.2])),
	twice(arm([0.96, 1.0, 1.46], [0.5, -1, 0], [-0.12, 0.25, 1], [-0.25, 1, -0.2])),
	twice(arm([0.92, 0.58, 1.3], [0.5, -1, 0], [-0.12, 0.2, 1], [-0.25, 1, -0.2])),
]
// Catch! Two hands wide open beside his head, and then shut on a ball that isn't there.
const wide = twice(arm([1.5, 2.15, 0.8], [1, -0.7, 0], [0.35, 1, 0], [0, 0, 1]))
const shut = twice(arm([0.3, 1.3, 1.65], [1, -0.6, 0], [-0.2, 0.9, 0.3], [-1, 0, 0]))
const clutch = [
	twice(arm([0.36, 1.12, 1.3], [1, 0, 0.3], [-1, -0.3, 0], [0, 0, -1])),
	twice(arm([0.36, 0.82, 1.34], [1, -0.3, 0.3], [-1, 0, 0], [0, 0, -1])),
	twice(arm([0.44, 0.52, 1.2], [1, -0.2, 0], [-1, 0.2, 0], [0, 0, -1])),
]
// Walking: two pairs hang and swing, and the lowest holds his belly up out of the way. Hands that low
// must stay off the floor, or they look like more feet. Elbows point back and down: raised, they are a spider's.
const strolling = [
	twice(arm([1.36, 0.84, 0.46], [0.3, -0.4, -1], [0.05, -1, 0.3], [-0.8, 0, -0.4])),
	twice(arm([1.36, 0.62, 0.2], [0.3, -0.4, -1], [0.05, -1, 0.2], [-0.8, 0, -0.4])),
	twice(arm([0.5, 0.56, 1.22], [1, -0.2, 0], [-1, 0.1, 0], [0, 0, -1])),
]
const SWING = [0.42, 0.34, 0.05] // how far each pair swings
const LATE = [0, 0.45, 0.9] // and how far behind the top one, in radians of a stride
const turning = arm([0.3, 1.5, 1.42], [1, -0.6, 0.2], [-0.2, 0.9, 0.3], [-1, 0, 0])
const lobbing = arm([0.42, 1.95, 1.5], [1, -0.4, 0], [0, 0.8, 0.7], [-0.4, 0.6, 0.5])
// In his lap.
const lap = [
	twice(arm([0.42, 0.42, 1.5], [1, 0.1, -0.3], [-0.6, -0.4, 0.6], [0, -1, -0.3])),
	twice(arm([0.78, 0.36, 1.36], [1, 0.1, -0.3], [-0.3, -0.5, 0.8], [0, -1, -0.2])),
	twice(arm([1.02, 0.24, 1.0], [1, 0.2, 0], [0, -0.2, 1], [0, 1, 0.2])),
]

// His turn (gaban-juggle.js). Every hand waits for the ball, palm up.
const waiting = WAIT.map((wrist) => twice(arm(wrist, [0.8, -1, 0], [0.3, 0.1, 1], [-0.1, 1, 0])))
// Ta-da! Six hands flung as wide as they go.
const flourish = [
	twice(arm([1.35, 2.62, 0.5], [1, -0.5, 0], [0.5, 1, 0], [0, 0, 1])),
	twice(arm([2.0, 1.6, 0.6], [0.4, -1, 0], [1, 0.4, 0.2], [0, 0, 1])),
	twice(arm([1.55, 0.72, 0.95], [0.5, -0.4, -1], [1, 0, 0.3], [0, 0.6, 1])),
]
const shrugging = [
	twice(arm([1.4, 1.86, 0.75], [0.5, -1, 0], [1, 0.25, 0.3], [0, 1, 0.2])),
	twice(arm([1.72, 1.36, 0.8], [0.5, -1, 0], [1, 0.2, 0.3], [0, 1, 0.2])),
	twice(arm([1.42, 0.84, 1.0], [0.5, -1, 0], [1, 0.15, 0.4], [0, 1, 0.2])),
]
const SHUT = { open: 0.35, lid: 0.8, pupil: 0 }

const PROUD = 1.7
const FIDGET = 3.4 // seconds between two lapses of one who waits his turn
const calm = {
	lean: 0,
	squash: 0,
	lift: 0,
	nod: 0,
	open: 1,
	lid: 0,
	bend: 0,
	pupil: 0,
	x: 0,
	y: 0,
	twist: 0,
}
const blendArms = (a, b, k) => a.map((pair, p) => pair.map((one, i) => mixed(one, b[p][i], k)))
const withPair = (arms, p, pair, k) =>
	arms.map((old, i) => (i === p ? old.map((one, j) => mixed(one, pair[j], k)) : old))

// How he stands `age` seconds into a mode. `ball` says where a ball is that he has in his hands.
const acts = {
	guard(age, { t, was, bides, upAt = -9 }) {
		const breath = sin(t * 1.7)
		const pose = { ...calm, squash: 0.008 * breath, open: 1.05, lid: 0.3 }
		// The lowest pair cannot help itself.
		let wish = 0.35 + 0.35 * ease(sin(t * 0.9) * 2)
		let arms = folded
		if (bides) {
			// Not his turn yet. Two pairs of hands creep out for the ball, one after the other, until he
			// catches them at it, snatches them back and stands very still.
			const u = (t % FIDGET) / FIDGET
			const creep = (from) => easeOver(u, from, 0.5) * (1 - easeOver(u, 0.8, 0.05))
			const caught = bump((u - 0.78) / 0.16)
			wish = creep(0.1)
			arms = withPair(folded, 1, asking[1], 0.75 * creep(0.25))
			Object.assign(pose, {
				lean: 0.1 * creep(0.2),
				lift: 0.03 * wish * abs(sin(t * 9)),
				squash: pose.squash + 0.06 * caught,
				open: 1.3 + 0.7 * caught,
				lid: 0,
				pupil: 0.5,
				y: -0.7 * caught,
			})
		}
		// At last! One hop, and to work.
		const up = bump((t - upAt) / 0.5)
		pose.lift += 0.22 * up
		pose.open += 0.8 * up
		arms = withPair(arms, 2, asking[2], wish)
		if ((was === 'inspect' || was === 'pass') && age < 0.6)
			arms = withPair(arms, 0, twice(lobbing), 1 - easeOver(age, 0.25, 0.35))
		return { ...pose, arms }
	},
	heave(age, { slow }) {
		const up = easeOver(age, 0, slow ? 0.9 : 0.42)
		const strain = easeOver(age, slow ? 1 : 0.45, 0.3)
		return {
			...calm,
			lean: -0.1 * up,
			squash: 0.05 * bump(age / 0.4) - 0.04 * up,
			open: 1.15,
			bend: 0.4,
			lid: 0.15,
			arms: aloft,
			ball: age > 0.18 ? [0, lerp(1.7, 2.74, up), lerp(-0.7, 0.24 - 0.12 * strain, up)] : null,
		}
	},
	open(age, { lesson }) {
		const down = easeOver(age, 0.16, 0.3)
		const puff = sin(age * 9) * down
		const back = easeOver(age, G.open - 0.3, 0.3)
		if (lesson) {
			// This one is for you: he shows you how to catch it, and nods at each clap.
			const show = easeOver(age, 0.08, 0.16) * (1 - back)
			const clap = ease(1.6 * sin((age - 0.3) * 9) - 0.3)
			const mime = withPair(spent, 0, blendArms([wide], [shut], clap)[0], show)
			return {
				...calm,
				lean: 0.2 - 0.1 * down - 0.1 * back,
				nod: 0.3 * clap * show,
				open: 2,
				pupil: 0.9,
				arms: blendArms(blendArms(swung, mime, down), folded, 0.35 * back),
			}
		}
		return {
			...calm,
			lean: (0.2 - 0.12 * down) * (1 - back),
			squash: 0.03 * down + 0.03 * puff,
			nod: 0.12 * down,
			open: 1.1,
			lid: 0.35 * down,
			bend: 0.3 * down,
			arms: blendArms(blendArms(swung, spent, down), folded, 0.35 * back),
		}
	},
	startle(age) {
		return {
			...calm,
			lift: 0.16 * bump(age / 0.28),
			squash: -0.05 * bump(age / 0.4),
			open: 2.3,
			pupil: 0.6,
			arms: aloft,
		}
	},
	beg(age) {
		// Up on his toes and down again, all of him at once.
		const hop = abs(sin(age * 6.5))
		const lifted = asking.map((pair) =>
			pair.map((one) => {
				const [x, y, z] = one.wrist
				return { ...one, wrist: [x, y + 0.07 * hop, z] }
			}),
		)
		return {
			...calm,
			lean: 0.1,
			lift: 0.07 * hop,
			squash: 0.035 * (1 - hop),
			open: 2.2,
			bend: 0.15,
			pupil: 1,
			y: 0.1,
			arms: lifted,
		}
	},
	pass(age) {
		const pose = acts.inspect(age)
		pose.arms = withPair(folded, 0, twice(lobbing), 1)
		pose.ball = [0, 2.42, 1.65]
		return pose
	},
	signal(age) {
		// He has to jump to show even the tips of his fingers above the stone.
		const pose = acts.receive(age)
		const hop = bump(age / 1.1)
		const wave = 0.42 * sin(15 * age)
		const up = sides.map((side) =>
			arm([1.1 + side * wave, 3.2, 0.45], [1, 0, 0], [wave * side, 1, 0], [0, 0, 1]),
		)
		pose.lift += 4.5 * hop
		pose.y = 0.8
		pose.arms = withPair(pose.arms, 0, up, ease(hop * 2))
		return pose
	},
	receive(age) {
		const pose = acts.beg(age)
		return { ...pose, arms: [wide, ...pose.arms.slice(1)] }
	},
	inspect(age) {
		const turn = sin(age * 7)
		const pair = sides.map((side) => {
			const [x, y, z] = turning.wrist
			return { ...turning, wrist: [x, y + 0.08 * turn * side, z] }
		})
		return {
			...calm,
			nod: 0.14,
			open: 1.5,
			lid: 0.12,
			pupil: 0.8,
			y: -0.7,
			arms: withPair(folded, 0, pair, 1),
			ball: [0, 1.74, 1.46],
		}
	},
	// Not here: eyes wide and on you, he wags one great hand from side to side, and slaps his folded arms
	// with another. The rest stay where they are, over his belly.
	no(age) {
		const wag = sin(age * 9)
		const slap = abs(sin(age * 9))
		const [, right] = folded[0]
		const [x, y, z] = right.wrist
		const raised = arm([1.3 + 0.3 * wag, 2.3, 0.95], [1, -0.7, 0], [0.45 * wag, 1, 0], [0, 0, 1])
		return {
			...calm,
			twist: -0.16 * wag,
			squash: 0.03 * slap,
			open: 2.1,
			pupil: 0.8,
			arms: withPair(folded, 0, [raised, { ...right, wrist: [x, y, z + 0.28 * slap] }], 1),
		}
	},
	// Look what I have! Your ball high over his head in the top pair, and a wave of it from side to side when you
	// ask. He goes off with it like that too.
	taunt(age, { wave = null }) {
		const k = wave === null ? 0 : bump(wave)
		const sway = 0.6 * k * sin((wave ?? 0) * 13)
		// His hands are under it and to the sides, so that all of it shows.
		const pair = sides.map((side) =>
			arm([0.32 + sway * side, 2.62, 0.2], [1, 0, 0.2], [0.35, 1, 0], [-1, 0.5, 0]),
		)
		return {
			...calm,
			twist: -0.2 * sway,
			open: 2,
			pupil: 0.8,
			arms: [pair, twice(strolling[1][0]), twice(strolling[2][0])],
			ball: [sway, 3.1, 0.24],
		}
	},
	// The ball climbs his hands, and he looks at you all the while instead of at the ball.
	juggle(age, turn) {
		const { ball, hand, give, back = 0, after = 0 } = turnAt(age, turn)
		const { blind } = turn
		const arms = waiting.map((pair, p) =>
			pair.map((one, i) => {
				const has = hand.pair === p && hand.side === sides[i]
				const [x, y, z] = one.wrist
				const bob = 0.05 * sin(age * 11 + 2 * p + i)
				return {
					...one,
					wrist: has ? [x, y - 0.16 * give - 0.1 * back, z - 0.55 * back] : [x, y + bob, z],
				}
			}),
		)
		const pose = {
			...calm,
			twist: 0.12 * sin(age * 6),
			squash: 0.02 * give,
			open: 1.5,
			lid: 0.25,
			pupil: 0.8,
			...(blind && SHUT),
			arms,
			ball,
		}
		if (blind || after < TURN.early) return pose
		const proud = easeOver(after, TURN.early, 0.18)
		return { ...blend(pose, acts.tada(after), proud), ball }
	},
	// Waiting for the applause.
	tada(age) {
		return {
			...calm,
			lean: -0.12,
			lift: 0.05,
			nod: -0.12,
			squash: -0.04 + 0.012 * sin(age * 5),
			...SHUT,
			arms: flourish,
		}
	},
	// It came down on his head. Would you mind?
	fumble(age) {
		const pose = acts.beg(age)
		const bonk = 1 - easeOver(age, 0.12, 0.2)
		return {
			...pose,
			lean: 0.2 - 0.1 * bonk,
			squash: pose.squash + 0.16 * bump(age / 0.26),
			nod: 0.3 * bonk,
			open: 2.5,
			y: 0.5,
			arms: blendArms(asking, flourish, bonk),
		}
	},
	// Saved: a deep bow, as though it had always gone like that. Eyes shut, it was you who did it, and six
	// hands clap.
	bow(age, { blind }) {
		if (blind) {
			const arms = asking.map((_, p) => {
				const apart = abs(sin(age * 10 + 0.8 * p))
				const wrist = [0.18 + 0.42 * apart, 1.95 - 0.55 * p, 1.5]
				return twice(arm(wrist, [1, -0.6, 0], [0, 0.9, 0.5], [-1, 0, 0]))
			})
			const hop = abs(sin(age * 10))
			return { ...calm, lean: 0.08, lift: 0.08 * hop, open: 2.1, pupil: 0.9, arms }
		}
		const down = easeOver(age, 0.25, 0.25) * (1 - easeOver(age, 0.85, 0.3))
		return {
			...acts.tada(age),
			lean: 0.5 * down - 0.08,
			nod: 0.25 * down,
			...(age > 0.95 && { open: 1.9, lid: 0, pupil: 0.9 }),
		}
	},
	// He has six hands and it is in none of them.
	shrug(age) {
		const looks = 1 - easeOver(age, 0.7, 0.2)
		return {
			...calm,
			lift: 0.05 * (1 - looks),
			nod: 0.16 * looks,
			open: 1.8,
			pupil: 0.9,
			x: sin(age * 9) * looks,
			y: -0.8 * looks,
			arms: shrugging,
		}
	},
	hurt(age, { teaches }) {
		const shake = sin(age * 38) * (1 - clamp(age / 0.45))
		// In a first fight he then uncovers the lump and holds up a single hand: one more.
		const count = teaches ? easeOver(age, 0.5, 0.25) : 0
		const up = arm([1.05, 2.75 + 0.14 * abs(sin(age * 7)), 0.5], [1, -0.4, 0], [0, 1, 0], [0, 0, 1])
		const one = [[up, spent[0][1]], spent[1], spent[2]]
		return {
			...calm,
			lean: 0.16 * (1 - easeOver(age, 0.7, 0.5)) + 0.03 * shake,
			squash: 0.12 * bump(age / 0.3),
			nod: 0.16,
			open: age < (teaches ? 0.5 : 0.75) ? 0.4 : 1.2 + 0.6 * count,
			bend: 0.4,
			arms: count ? blendArms(clutch, one, count) : clutch,
		}
	},
}
Object.assign(acts, hugActs({ calm, folded, arm, twice, blendArms }))
const TAKES = {
	...HUG_TAKES,
	guard: 0.3,
	heave: 0.34,
	open: 0.12,
	startle: 0.08,
	beg: 0.26,
	pass: 0.14,
	signal: 0.16,
	receive: 0.16,
	inspect: 0.1,
	no: 0.2,
	taunt: 0.16,
	juggle: 0.14,
	tada: 0.1,
	fumble: 0.06,
	bow: 0.12,
	shrug: 0.2,
	hurt: 0.07,
}
const blend = (a, b, k) => {
	const out = { arms: blendArms(a.arms, b.arms, k), ball: b.ball }
	for (const key in calm) out[key] = lerp(a[key], b[key], k)
	return out
}

// Stand there with the ball and he asks you for it: he bounces, wide-eyed, throws his hands out and scoops
// them in towards his belly. With his arms folded only the top pair does, for the belly is still covered.
// `age` is in real seconds, since the world all but stops while you stand still.
export const ASKS = { after: 3, every: 3.2, long: 2.4 }
function askingFor(pose, age, bare) {
	const beat = age % ASKS.every
	const k = easeOver(beat, 0, 0.25) * (1 - easeOver(beat, ASKS.long - 0.3, 0.3))
	const pull = 0.5 - 0.5 * cos((beat * 2 * PI) / 0.8)
	const hands = asking.map((pair) =>
		pair.map((one) => {
			const [x, y, z] = one.wrist
			const [fx, fy, fz] = one.fingers
			return {
				...one,
				wrist: [x + (0.75 - 0.6 * pull), y + 0.4 - 0.2 * pull, z + 0.25 - 0.1 * pull],
				fingers: [fx + 0.5 - 1.3 * pull, fy + 0.5, fz - 0.5 * pull],
			}
		}),
	)
	const hop = abs(sin((beat * PI) / 0.8))
	const wish = {
		...pose,
		lean: 0.1,
		lift: 0.16 * hop,
		squash: 0.05 * (1 - hop),
		open: 2.2,
		lid: 0,
		bend: 0.2,
		arms: bare ? hands : withPair(pose.arms, 0, hands[0], 1),
	}
	return blend(pose, wish, k)
}

function sat(age) {
	const landed = easeOver(age, 0.3, 0.1)
	const quiet = easeOver(age, 1.3, 0.6)
	return {
		...calm,
		lean: -0.12 * landed,
		squash: 0.1 * landed + 0.1 * bump((age - 0.3) / 0.28),
		nod: 0.2 * landed,
		open: age < 0.7 ? 2 : lerp(1.5, 0.9, quiet),
		lid: 0.35 * quiet,
		bend: 0.4,
		pupil: 0.8 * (1 - quiet),
		arms: lap,
	}
}

// Out of the fight, he points at whoever is in it: `side` is 1 for his left and -1 for his right. For
// `shake` seconds after a ball hits him he shakes his head and jabs the hand at them.
function pointing(pose, { t, side, noAt = -9 }) {
	const age = t - noAt
	const cross = age < G.shake ? 1 - easeOver(age, G.shake - 0.25, 0.25) : 0
	const jab = cross ? abs(sin(age * 9)) * cross : max(0, sin(t * 3)) ** 3
	const out = arm(
		[1.62 + 0.24 * jab, 1.42, 0.9 + 0.08 * jab],
		[0.2, -1, -0.3],
		[1, 0.02, 0.45],
		[0, -1, 0.1],
	)
	const [left, right] = pose.arms[0]
	return {
		...pose,
		twist: 0.3 * sin(age * 15) * cross,
		open: 1.7 + 0.4 * cross,
		lid: 0,
		bend: 0.1,
		pupil: 0.9,
		x: cross ? 0 : side,
		arms: withPair(pose.arms, 0, side > 0 ? [out, right] : [left, out], 1),
	}
}

// A flattened lock of fur follows a bend from its buried root to a fine point.
function lock(root, bend, tip, width, depth) {
	const path = new THREE.QuadraticBezierCurve3(root, bend, tip)
	const taper = [0.54, 0.95, 1, 0.78, 0.42, 0.015]
	const points = [],
		indices = []
	const count = 8
	for (const [i, scale] of taper.entries()) {
		const t = i / (taper.length - 1)
		const center = path.getPoint(t)
		const along = path.getTangent(t)
		const across = v(0, 0, 1).cross(along).normalize()
		const out = v().crossVectors(along, across)
		for (let j = 0; j < count; j++) {
			const angle = (j * 2 * PI) / count
			const point = center
				.clone()
				.addScaledVector(across, scale * width * cos(angle))
				.addScaledVector(out, scale * depth * sin(angle))
			points.push(point.x, point.y, point.z)
			const a = i * count + j,
				b = i * count + ((j + 1) % count)
			if (i) indices.push(a - count, b - count, a, b - count, b, a)
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	geometry.setAttribute(
		'uv',
		new THREE.BufferAttribute(new Float32Array(taper.length * count * 2), 2),
	)
	geometry.setIndex(indices)
	geometry.computeVertexNormals()
	return geometry
}

let sharedParts = null
function gabanParts() {
	if (sharedParts) return sharedParts
	const first = -FACET / 2
	const coat = [
		[1.82, 0.5, 0.2, 0.95, 9],
		[1.42, 0.55, 0.26, 1.05, 11],
		[0.92, 0.6, 0.24, 1.0, 12],
	]
	const hideParts = [
		new THREE.LatheGeometry(outline, SIDES, first),
		...sides.map((side) =>
			new THREE.SphereGeometry(0.17, 9, 7).scale(1, 1.05, 0.6).translate(side * 0.58, 2.16, -0.02),
		),
		...pairs.flatMap((pair) =>
			sides.map((side) =>
				new THREE.IcosahedronGeometry(THICK * 1.35, 1).translate(
					pair.shoulder[0] * side,
					pair.shoulder[1],
					pair.shoulder[2],
				),
			),
		),
	]
	// Two short locks on the crown, and a dark undercoat beneath each cheek ruff.
	const deepParts = [
		lock(v(-0.22, 2.31, 0.14), v(0.02, 2.42, 0.33), v(0.27, 2.3, 0.35), 0.069, 0.074),
	]
	hideParts.push(
		lock(v(-0.1, 2.33, 0.18), v(-0.2, 2.39, 0.33), v(-0.37, 2.245, 0.32), 0.048, 0.075),
	)
	for (const s of sides) {
		deepParts.push(
			lock(v(s * 0.47, 2, 0.24), v(s * 0.61, 1.8, 0.33), v(s * 0.78, 1.68, 0.35), 0.132, 0.125),
		)
		hideParts.push(
			lock(
				v(s * 0.46, 2.06, 0.19),
				v(s * 0.64, 1.94, 0.27),
				v(s * 0.85, 1.86 + s * 0.025, 0.23),
				0.107,
				0.11,
			),
			lock(v(s * 0.42, 1.99, 0.29), v(s * 0.51, 1.81, 0.44), v(s * 0.6, 1.57, 0.45), 0.109, 0.09),
			lock(
				v(s * 0.43, 2.02, 0.29),
				v(s * 0.54, 1.88, 0.435),
				v(s * 0.72, 1.81, 0.39),
				0.079,
				0.077,
			),
		)
	}
	const bareParts = [
		patch((u) => {
			const round = sqrt(max(0, 1 - u ** 4))
			return [0.78 * u, 0.84 - 0.5 * round, 0.84 + 0.52 * round]
		}, 0.07),
		patch((u) => {
			const round = sqrt(max(0, 1 - abs(u) ** 4))
			return [0.62 * u, 1.72 - 0.1 * round, 1.76 + 0.13 * round]
		}, 0.13),
	]
	const innerEars = merged(
		sides.map((side) =>
			new THREE.SphereGeometry(0.1, 8, 6).scale(1, 1.05, 0.5).translate(side * 0.58, 2.16, 0.05),
		),
	)
	const handGeo = (side) =>
		merged([
			new THREE.SphereGeometry(0.25, 11, 9).scale(1, 1.1, 0.62).translate(0, 0.2, 0),
			new THREE.SphereGeometry(0.1, 8, 6)
				.scale(1, 1.6, 0.9)
				.rotateZ(0.6 * side)
				.translate(-0.23 * side, 0.16, 0.07),
		])
	sharedParts = {
		bodyHide: merged(hideParts),
		coatHair: merged(coat.map((t) => tier(...t))),
		coatShaded: merged(
			coat.map(([y, drop, out, from, n]) => tier(y - 0.03, drop * 1.25, out, from, n, 0.45)),
		),
		bodyBare: merged(bareParts),
		innerEars,
		nose: new THREE.SphereGeometry(0.085, 8, 6).scale(1.35, 0.8, 0.7).translate(0, 1.86, 0.71),
		deepFur: merged(deepParts),
		legCyl: new THREE.CylinderGeometry(0.36, 0.34, 0.34, 10),
		foot: new THREE.SphereGeometry(0.3, 10, 7).scale(1, 0.55, 1.4).translate(0, -0.06, 0.3),
		limb: limb(THICK),
		tufts: tufts(THICK),
		elbow: new THREE.IcosahedronGeometry(THICK * 1.05, 1),
		hands: [handGeo(1), handGeo(-1)],
		band: new THREE.CylinderGeometry(0.265, 0.265, 0.15, 12).translate(0, -0.08, 0),
	}
	return sharedParts
}

export function gabanFigure() {
	const root = new THREE.Group()
	const body = new THREE.Group()
	root.add(body)
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat = false) =>
		(materials[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const add = (geometry, mat, parent = body) => {
		const mesh = new THREE.Mesh(own(geometry), mat)
		parent.add(mesh)
		return mesh
	}
	const addShared = (geometry, mat, parent = body) => {
		const mesh = new THREE.Mesh(geometry, mat)
		parent.add(mesh)
		return mesh
	}
	const hide = material('gabanHide')
	const deep = material('gabanDeep')
	const bare = material('gabanBelly')
	const paw = material('gabanPaw')
	const ink = material('ink', true)
	const parts = gabanParts()

	const first = -FACET / 2
	addShared(parts.bodyHide, hide)
	const hair = own(makeStyleMaterial('gabanHide', { side: THREE.DoubleSide }))
	const shaded = own(makeStyleMaterial('gabanDeep', { side: THREE.DoubleSide }))
	addShared(parts.coatHair, hair)
	addShared(parts.coatShaded, shaded)
	addShared(parts.bodyBare, bare)
	addShared(parts.nose, ink)
	addShared(parts.innerEars, paw)
	addShared(parts.deepFur, deep)
	const look = jarFace(body, {
		body: outline,
		first,
		facet: FACET,
		y: 2.03,
		size: 0.92,
		add,
		ink,
		eye: material('eye', true),
		browed: false,
	})

	// Legs like bolsters. They stay on the floor whatever the rest of him does.
	const legs = sides.map((side) => {
		const leg = new THREE.Group()
		leg.position.set(side * 0.46, 0.2, 0.12)
		root.add(leg)
		addShared(parts.legCyl, hide, leg)
		addShared(parts.foot, paw, leg)
		return leg
	})

	const arms = pairs.flatMap((pair, p) =>
		sides.map((side, si) => {
			const upper = addShared(parts.limb, hide)
			addShared(parts.tufts, deep, upper)
			const elbow = addShared(parts.elbow, hide)
			const fore = addShared(parts.limb, hide)
			addShared(parts.tufts, deep, fore)
			// A mitten: one soft lump and a thumb.
			const hand = new THREE.Group()
			body.add(hand)
			addShared(parts.hands[si], paw, hand)
			if (p === 2) addShared(parts.band, material('gabanBand'), hand)
			return { pair, side, upper, elbow, fore, hand }
		}),
	)

	const from = v(),
		wrist = v(),
		bend = v(),
		joint = v(),
		along = v(),
		x = v(),
		y = v(),
		z = v()
	const basis = new THREE.Matrix4()
	const stretch = (mesh, a, b) => {
		along.copy(b).sub(a)
		mesh.position.copy(a)
		mesh.scale.y = along.length()
		// Turned about its own length so that the hair hangs down.
		y.copy(along).normalize()
		z.set(0, -1, 0).addScaledVector(y, y.y)
		if (z.lengthSq() < 0.01) z.set(0, 0, -1).addScaledVector(y, y.z)
		x.crossVectors(y, z.normalize())
		mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z))
	}
	function reach({ pair, side, upper, elbow, fore, hand }, pose) {
		const set = (to, [a, b, c]) => to.set(a * side, b, c)
		set(from, pair.shoulder)
		set(wrist, pose.wrist)
		along.copy(wrist).sub(from)
		const far = along.length()
		along.divideScalar(far)
		// The elbow lies where the two halves meet, on the side it is asked to point.
		const k = max(1, (far * 1.02) / (pair.upper + pair.fore))
		const a = pair.upper * k,
			b = pair.fore * k
		const down = (a * a - b * b + far * far) / (2 * far)
		set(bend, pose.elbow)
		bend.addScaledVector(along, -bend.dot(along)).normalize()
		joint
			.copy(from)
			.addScaledVector(along, down)
			.addScaledVector(bend, sqrt(max(0, a * a - down * down)))
		stretch(upper, from, joint)
		stretch(fore, joint, wrist)
		elbow.position.copy(joint)
		set(y, pose.fingers).normalize()
		set(z, pose.palm)
		z.addScaledVector(y, -z.dot(y)).normalize()
		x.crossVectors(y, z)
		hand.position.copy(wrist)
		hand.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z))
	}

	const { scale } = T.shooters.find((j) => j.id === 'gaban')
	const ball = add(new THREE.IcosahedronGeometry(T.ballRadius / scale, 2), material('ammo'))
	const other = ball.clone() // when he throws two (`pair`)
	ball.parent.add(other)
	// Struck once, he has a bruised lump on the place, scuffed as the Puffer's is, and keeps a hand by it.
	const lump = new THREE.Group()
	body.add(lump)
	for (const [x, y, w, h] of [
		[0, 0, 0.27, 0.21],
		[0.17, -0.1, 0.16, 0.12],
		[-0.16, 0.1, 0.15, 0.13],
	])
		add(
			new THREE.SphereGeometry(1, 14, 8).scale(w, h, 0.09),
			material('enamelViolet'),
			lump,
		).position.set(x, y, 0)
	for (const i of [-1, 0, 1])
		add(
			new THREE.SphereGeometry(1, 8, 6).scale(0.026, i ? 0.075 : 0.12, 0.02).rotateZ(-0.5),
			material('ink', true),
			lump,
		).position.set(0.09 * i, 0.02 * i, 0.09)
	const sore = [0.2, 0.9] // where, as an angle and a height
	const nurse = (out) => {
		const r = radiusAt(sore[1]) + out
		return [sin(sore[0]) * r, sore[1] - 0.24, cos(sore[0]) * r]
	}

	// Out for a walk: `stride` in radians, a step for every half turn, and `much` from 0 to 1.
	const stroll = { stride: 0, much: 0 }
	// `aside`: he waits his turn, and points at whoever is on that side of him (`pointing`).
	function draw({ t, windup = 0, coat, cracked = false, blow, beaten = -1, kept = 0, aside }) {
		const {
			mode = 'guard',
			was = 'guard',
			since = -9,
			slow = false,
			lesson = false,
			wave,
			teaches,
			turn,
			bides,
			upAt,
		} = coat ?? {}
		const now = beaten >= 0 ? t - beaten : t
		const age = max(0, now - since)
		const told = { t: now, was, slow, lesson, wave, teaches, bides, upAt, ...turn }
		const takes = slow ? 0.8 : TAKES[mode]
		let pose = blend(acts[was](9, told), acts[mode](age, told), ease(age / takes))
		if (beaten < 0 && kept > ASKS.after && (mode === 'guard' || mode === 'beg'))
			pose = askingFor(pose, kept - ASKS.after, mode === 'beg')
		if (blow) {
			sore[0] = clamp(blow.turn ?? 0.2, -0.5, 0.5)
			sore[1] = clamp(blow.rise ?? 0.9, 0.62, 1.12)
		}
		if (beaten >= 0) pose = blend(pose, sat(beaten), easeOver(beaten, 0.05, 0.3))
		// And he goes about it woozily: one eye screwed up, the other wide and swimming.
		else if (cracked)
			pose = {
				...pose,
				open: max(2.1, pose.open),
				lid: 0,
				bend: 0,
				wink: 0.9,
				pupil: 0.75,
				x: 0.8 * cos(t * 5),
				y: 0.8 * sin(t * 5),
			}
		if (beaten >= 0 && coat?.side) {
			const from = G.sits + G.shuffle - 0.2
			const k =
				easeOver(t - coat.downAt, from, 0.25) *
				(1 - easeOver(t - (coat.doneAt ?? Infinity), 0, 0.4))
			if (k > 0) pose = blend(pose, pointing(pose, { t, side: coat.side, noAt: coat.noAt }), k)
		}
		if (aside) pose = blend(pose, pointing(pose, { t, ...aside }), aside.much)
		const sit = beaten >= 0 ? easeOver(beaten, 0.12, 0.2) ** 2 : 0

		const { stride, much } = stroll
		const roll = sin(stride) * much // over the foot he stands on: his left, when it is positive
		if (much) {
			const swinging = strolling.map((pair, p) =>
				pair.map((one, i) => {
					const [x, y, z] = one.wrist
					const swing = SWING[p] * sides[i] * cos(stride - LATE[p])
					return { ...one, wrist: [x, y + 0.25 * abs(swing), z + swing] }
				}),
			)
			// Whatever he holds over his head stays up there.
			if (mode === 'taunt') swinging[0] = pose.arms[0]
			pose = { ...pose, arms: mode === 'stalk' ? pose.arms : blendArms(pose.arms, swinging, much) }
			pose.lean += 0.09 * much
			// He comes down on each foot, and all of him settles after it.
			pose.lift += 0.09 * abs(roll)
			pose.squash += 0.07 * much * bump(((stride / PI) % 1) / 0.4)
		}

		// One hand stays by the lump, unless all of them are wanted elsewhere.
		const holds =
			beaten >= 0 ? easeOver(beaten, 0.4, 0.3) : cracked && mode === 'guard' ? ease(age / 0.3) : 0
		if (holds) {
			const [px, py, pz] = nurse(0.2)
			const side = sore[0] > 0 ? 0 : 1
			const mirror = sides[side]
			const at = arm([px * mirror + 0.12, py, pz], [1, -0.4, 0.3], [-0.7, 0.7, 0], [0, 0, -1])
			pose.arms = pose.arms.map((pair, p) =>
				p === 1 ? pair.map((one, i) => (i === side ? mixed(one, at, holds) : one)) : pair,
			)
		}
		const { tilt, width, height } = jarPose(windup, 0)
		root.rotation.x = tilt
		root.scale.set(width, height, width)
		const { squash, lean, lift, nod } = pose
		body.position.set(0.13 * roll, lift - LEGS * sit, 0)
		body.rotation.set(lean, 0.12 * much * cos(stride) + pose.twist, -0.13 * roll)
		body.scale.set(1 + 0.6 * squash, 1 - squash, 1 + 0.6 * squash)
		look({ ...pose, bow: 0.4 * nod, open: 1.55 + 0.5 * (pose.open - 1) })
		pose.arms.flat().forEach((one, i) => reach(arms[i], one))
		// Sitting, his feet come out from under him and show you their soles.
		for (const [i, leg] of legs.entries()) {
			leg.position.set(sides[i] * (0.46 + 0.14 * sit), 0.2 + 0.1 * sit, 0.12 + 0.75 * sit)
			leg.rotation.set(-1.1 * sit, sides[i] * 0.3 * sit, 0)
			if (much) {
				// Off the floor while it goes forward, flat while he stands on it.
				const up = max(0, -sides[i] * sin(stride)) * much
				leg.position.y += 0.26 * up
				leg.position.z -= 0.36 * sides[i] * cos(stride) * much
				leg.rotation.x -= 0.35 * up
			}
		}
		const held = beaten < 0 && pose.ball
		ball.visible = !!held
		if (held) ball.position.set(...held)
		// Held up to be seen from across the Aqueduct, it is drawn larger than it is.
		ball.scale.setScalar(mode === 'taunt' ? lerp(1, PROUD, ease(age / 0.25)) : 1)
		other.visible = !!held && !!coat?.pair
		if (other.visible) {
			const apart = (1.1 * T.ballRadius * ball.scale.x) / scale
			other.position.copy(ball.position)
			ball.position.x -= apart
			other.position.x += apart
			other.scale.copy(ball.scale)
		}
		lump.visible = cracked || beaten >= 0
		const r = radiusAt(sore[1]) + 0.03
		lump.position.set(sin(sore[0]) * r, sore[1], cos(sore[0]) * r)
		lump.rotation.y = sore[0]
	}
	draw({ t: 0 })
	return {
		root,
		draw,
		stroll,
		// Where the ball in his hands was last drawn, in the World.
		ballAt: () => ball.getWorldPosition(v()),
		dispose() {
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
