import * as THREE from 'three'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { createGlove } from '../../core/traveller/glove.js'
import T from './tune.js'
import { catchForce } from './catch-force.js'
import { cloth } from './outfit.js'
import { createPocketPuffer } from './pocket-puffer.js'
import { createScorch } from './scorch.js'

// Drawings in eye space: palm xyz, pitch/yaw/roll, finger curl, spread, thumb opposition.
// Local +Y is out of the palm, -Z runs along the fingers. The rig mirrors the drawings for the left hand.
const ready = [0.33, -0.29, -0.6, 0.53, 0.36, 0.6, 0.17, 0.32, 0.18]
// Where no ball is lent you, the glove hangs low with loose fingers, so nothing looks missing from it.
const lowered = [0.37, -0.5, -0.6, 0.2, 0.36, 0.9, 0.6, 0.1, 0.5]
// Palm up, little finger tucked. The two longer fingers lead the wrist.
const dare = [0.222, -0.176, -0.57, 0.62, 0.59, 0.07, 0.53, 0.18, 0.38]
const cradle = [0.32, -0.275, -0.59, 0.61, 0.4, 0.78, 0.57, 0.08, 0.65]
// The same dare with the orb sitting in the cupped palm, the thumb along its side.
const offer = [0.235, -0.19, -0.575, 0.62, 0.56, 0.2, 0.5, 0.12, 0.55]
// One beckon ends once both long fingers have hooked and opened again.
const beckonEnd = 0.96,
	beckonPeriod = 1.04
// How a hand gets from one drawing to the next. `snap` arrives at once and brakes;
// `settle` is a sprung wrist that swings a little past its mark and comes back.
const eases = {
	smooth: (t) => t * t * (3 - 2 * t),
	snap: (t) => 1 - (1 - t) ** 3,
	settle: (t) => (t < 1 ? 1 - Math.exp(-6 * t) * (Math.cos(8 * t) + 0.75 * Math.sin(8 * t)) : 1),
}
// The last pose channel stretches the glove along its fingers, or flattens it when negative.
// A drawing may add two more channels, the extra curl of the middle finger and of the forefinger.
const key = (end, drawing, ease, stretch = 0) => {
	const [middle = 0, fore = 0] = drawing.slice(9)
	return [end, [...drawing.slice(0, 9), middle, fore, stretch], ease]
}
// Snap shut on nothing, tumble on with the swing, then turn up an empty palm.
const miss = [
	key(0.05, [0.08, -0.12, -0.78, 0.52, 0.65, 0.83, -0.06, 1, 0], 'snap', 0.16),
	key(0.085, [0.07, -0.135, -0.74, 0.62, 0.5, 1.08, 1, 0, 1], 'snap', -0.2),
	key(0.15, [0.05, -0.235, -0.68, 0.3, 0.66, 1.62, 1.04, 0, 1], 'smooth', 0.05),
	key(0.235, [0.3, -0.27, -0.6, 0.42, 0.3, 0.2, -0.1, 1, 0], 'snap'),
	key(0.41, ready, 'settle'),
]
// The ball is already gone, so the fingers fly open first. The wrist then whips over,
// drags the arm down across the body and swings back.
const hurl = [
	key(0.028, [0.17, -0.19, -0.74, 0.72, 0.4, 1.35, -0.08, 0.95, 0], 'snap', 0.14),
	key(0.07, [0.1, -0.215, -0.86, -0.02, 0.5, 2.25, -0.06, 0.9, 0], 'snap', 0.24),
	key(0.13, [0.045, -0.345, -0.76, -0.72, 0.62, 2.62, 0.3, 0.3, 0.3], 'snap', -0.05),
	key(0.175, [0.075, -0.375, -0.71, -0.62, 0.55, 2.4, 0.38, 0.2, 0.4], 'smooth'),
	key(0.265, [0.29, -0.365, -0.62, 0.12, 0.34, 1.15, 0.36, 0.18, 0.36], 'smooth'),
	key(0.42, ready, 'settle'),
]
// Straight up, the wrist hardly stirs. The palm stays open to the sky while the fingertips
// flick the ball off, follow it for a moment and wait beneath the sight.
const tossUp = [
	key(0.045, [0.27, -0.23, -0.64, 0.34, 0.2, 0.36, -0.1, 0.4, 0.14], 'snap', 0.08),
	key(0.12, [0.265, -0.205, -0.69, 0.1, 0.14, 0.26, -0.14, 0.45, 0.06], 'smooth', 0.03),
	key(0.21, [0.275, -0.22, -0.66, 0.24, 0.2, 0.32, 0.04, 0.38, 0.13]),
	key(0.42, ready, 'settle'),
]
// You won. The glove says so low on its own side, clear of whoever is going down, and holds it until
// the picture shuts. `at` is when it lands, which is when it sounds.
const thumb = [0.27, -0.13, -0.62, 0.42, 0.75, 1.5, 1.05, 0, -0.1]
const fist = [0.27, -0.09, -0.62, 1.35, 0.25, 0.25, 1.02, 0, 0.95]
const moved = (drawing, y, pitch = 0) =>
	drawing.map((v, i) => (i === 1 ? v + y : i === 3 ? v + pitch : v))
const point = (lean, up) => [
	0.25 - lean * 0.25,
	-0.16 + up,
	-0.62,
	1.5,
	lean,
	0.2,
	1,
	0,
	0.95,
	0,
	-1.1,
]
const cheers = {
	empty: [
		// A thumb up, pushed at you twice.
		{
			at: 0.3,
			keys: [
				key(0.14, [0.31, -0.36, -0.6, 0.3, 0.6, 1.2, 1.05, 0, 0.9], 'smooth', -0.1),
				key(0.3, moved(thumb, 0.03), 'snap', 0.1),
				key(0.46, moved(thumb, -0.035), 'smooth', -0.08),
				key(0.6, moved(thumb, 0.02), 'snap', 0.06),
				key(0.76, thumb, 'smooth'),
				key(2.3, thumb),
				key(2.6, ready, 'settle'),
			],
		},
		// A fist up beside the face, and pulled down: yes!
		{
			at: 0.24,
			keys: [
				key(0.24, moved(fist, 0.05), 'snap', 0.1),
				key(0.38, moved(fist, -0.13, -0.25), 'smooth', -0.12),
				key(0.56, moved(fist, 0.05), 'snap', 0.08),
				key(0.7, moved(fist, -0.13, -0.25), 'smooth', -0.12),
				key(0.9, moved(fist, 0.02), 'snap'),
				key(2.3, moved(fist, 0.02)),
				key(2.6, ready, 'settle'),
			],
		},
		// The magician's flourish. A closed hand passes across you, turns over and opens
		// finger by finger. There is nothing in it.
		{
			at: 0.62,
			keys: [
				key(0.16, [0.08, -0.2, -0.64, 1.0, 0.5, 2.7, 1.02, 0, 0.95], 'smooth', -0.1),
				key(0.36, [0.25, -0.07, -0.62, 1.35, 0.1, 1.3, 1.02, 0, 0.95], 'snap', 0.08),
				key(0.45, [0.27, -0.06, -0.62, 1.4, 0, 0.5, -0.05, 0.6, 0.9, 1, 1.05], 'smooth'),
				key(0.54, [0.28, -0.05, -0.62, 1.4, -0.05, 0.2, -0.1, 0.8, 0.8, 0, 1.05], 'smooth'),
				key(0.66, [0.29, -0.04, -0.62, 1.35, -0.1, 0.05, -0.12, 1, -0.1], 'snap', 0.12),
				key(0.85, [0.29, -0.06, -0.62, 1.2, -0.1, 0.1, -0.08, 1, 0], 'smooth'),
				key(2.3, [0.29, -0.06, -0.62, 1.2, -0.1, 0.1, -0.08, 1, 0]),
				key(2.6, ready, 'settle'),
			],
		},
		// The fencer's salute. Two fingers for a blade, upright before the face, then lowered to the guard.
		{
			at: 0.74,
			keys: [
				key(0.2, [0.17, -0.06, -0.62, 1.5, 0, 1.45, 1.05, 0, 0.9, -1.1, -1.1], 'snap', 0.08),
				key(0.6, [0.17, -0.045, -0.6, 1.55, 0, 1.45, 1.05, 0, 0.9, -1.1, -1.1], 'smooth'),
				key(0.76, [0.2, -0.3, -0.72, -0.12, 1.05, 1.5, 1.05, 0, 0.9, -1.1, -1.1], 'snap', 0.16),
				key(0.95, [0.24, -0.25, -0.68, 0.12, 0.95, 1.5, 1.05, 0, 0.9, -1.1, -1.1], 'smooth'),
				key(2.3, [0.24, -0.25, -0.68, 0.12, 0.95, 1.5, 1.05, 0, 0.9, -1.1, -1.1]),
				key(2.6, ready, 'settle'),
			],
		},
	],
	ball: [
		// One high toss, caught.
		{ at: 0.86, tosses: [[0.14, 0.72, 0.4]] },
		// Two quick ones.
		{
			at: 1.14,
			tosses: [
				[0.12, 0.42, 0.17],
				[0.68, 0.46, 0.26],
			],
		},
		// Keaton's catch. The toss goes astray, the glove shuts on nothing, dives, bobbles the ball
		// at the last inch and comes up as if it had meant to.
		{
			at: 0.94,
			loose: true,
			tosses: [
				[0.12, 0.5, 0.34],
				[0.66, 0.28, 0.1],
			],
			keys: [
				key(0.09, moved(cradle, -0.05), 'smooth', -0.06),
				key(0.17, [0.33, -0.2, -0.6, 0.5, 0.2, 0.1, 0.1, 0.5, 0.2], 'snap', 0.08),
				key(0.34, [0.34, -0.1, -0.62, 1.1, 0.2, 0.7, -0.05, 1, 0], 'smooth'),
				key(0.41, [0.32, -0.05, -0.64, 1.25, 0.3, 0.8, 1, 0, 0.95], 'snap', -0.12),
				key(0.6, [-0.04, -0.32, -0.74, 0.12, 0.8, 0.2, -0.05, 1, 0], 'snap', 0.2),
				key(0.66, [-0.05, -0.36, -0.73, 0.2, 0.8, 0.2, 0.05, 0.9, 0.1], 'smooth', -0.1),
				key(0.92, [0.16, -0.31, -0.66, 0.3, 0.6, 0.3, 0.1, 0.8, 0.2], 'smooth'),
				key(1.0, [0.17, -0.35, -0.65, 0.45, 0.55, 0.5, 0.6, 0.08, 0.7], 'snap', -0.12),
				key(1.35, moved(cradle, 0.13), 'smooth'),
				key(2.3, moved(cradle, 0.13)),
				key(2.6, cradle, 'settle'),
			],
		},
		// The ball comes down on one raised finger and stays there.
		{
			at: 0.6,
			loose: true,
			tosses: [
				[0.12, 0.48, 0.2, true],
				[2.2, 0.3, 0.1],
			],
			keys: [
				key(0.09, moved(cradle, -0.05), 'smooth', -0.06),
				key(0.17, [0.31, -0.2, -0.6, 0.5, 0.36, 0.3, 0.1, 0.4, 0.2], 'snap', 0.08),
				key(0.42, point(0, 0), 'smooth'),
				key(0.6, point(0, 0), 'smooth'),
				key(0.68, point(0, -0.03), 'snap', -0.05),
				key(0.9, point(0.12, 0), 'smooth'),
				key(1.12, point(-0.1, 0), 'smooth'),
				key(1.34, point(0.05, 0), 'smooth'),
				key(2.2, point(0, 0), 'smooth'),
				key(2.45, moved(cradle, 0.05), 'smooth'),
				key(2.6, cradle, 'settle'),
			],
		},
	],
}
// The palm dips, sends the ball up, waits open beneath it and gives as it lands.
for (const cheer of cheers.ball) {
	if (cheer.keys) continue
	cheer.keys = []
	for (const [from, air] of cheer.tosses)
		cheer.keys.push(
			key(from - 0.03, moved(cradle, -0.05), 'smooth', -0.06),
			key(from + 0.05, [0.31, -0.2, -0.6, 0.5, 0.36, 0.3, 0.1, 0.4, 0.2], 'snap', 0.08),
			key(from + air - 0.02, [0.315, -0.25, -0.595, 0.45, 0.38, 0.4, 0.12, 0.4, 0.2]),
			key(from + air + 0.06, moved(cradle, -0.05), 'snap', -0.1),
		)
	cheer.keys.push(key(cheer.at + 0.2, moved(cradle, 0.11)), key(2.3, moved(cradle, 0.11)))
	cheer.keys.push(key(2.6, cradle, 'settle'))
}
// New clothes: the forearm comes up across you, turns its sleeve one way and the other, and goes down.
const vest = [0.1, 0.0, -0.66, 1.15, 0.2, 0.5, 0.75, 0.1, 0.6]
const turnedVest = [0.1, 0.015, -0.66, 1.15, -0.25, 1.3, 0.3, 0.6, 0.2]
const admire = [
	key(0.3, vest, 'snap', 0.05),
	key(0.75, turnedVest),
	key(1.2, vest),
	key(1.7, vest),
	key(2.05, ready, 'settle'),
]
// Each win takes the next one, so the same gesture never comes twice running. Where a visit starts is chance.
const cheered = { empty: 0, ball: 0 }
for (const kind in cheers) cheered[kind] = Math.floor(Math.random() * cheers[kind].length)
const fingerDrag = 0.016 // seconds the thrown-open fingers trail the wrist
// The ball has already landed its blow. Up goes the glove beside the face, holds there
// guarding nothing, then wilts. It stays screen left of the sight throughout.
const flinch = [
	key(0.085, [0.44, -0.1, -0.62, 1.05, 0, 2.75, -0.02, 0.8, 0.05], 'snap'),
	key(0.18, [0.445, -0.125, -0.58, 1.14, 0, 2.68, 0.1, 0.62, 0.15]),
	key(0.32, [0.4, -0.27, -0.59, 0.6, 0.2, 1.6, 0.5, 0.1, 0.42]),
	key(0.5, ready, 'settle'),
]
const flinchLate = 0.07, // real seconds after the bonk before the glove reacts
	flinchLapse = 0.26 // too late even for this glove, unless a missed swipe has finished by now
// Where a caught ball carries the hand before it rises into the cradle.
const cupped = [0.3, -0.34, -0.61, 0.36, 0.42, 0.6, 0.48, 0.1, 0.58]
const shoved = [0.275, -0.295, -0.5, 1.05, 0.5, 1.12, 0.72, 0.02, 0.78]
// A called ball is simply there, dropping the last inch into the beckoning palm. The hooked
// fingers open for it as the wrist gives, then fold round it and carry it to the cradle.
const welcomed = [
	key(0.06, [0.236, -0.222, -0.572, 0.46, 0.56, 0.16, 0.34, 0.16, 0.48], 'snap'),
	key(0.17, [0.258, -0.216, -0.578, 0.58, 0.52, 0.3, 0.66, 0.06, 0.75]),
	key(0.38, cradle, 'settle'),
]
const callDrop = 0.022, // how far above its seat a called ball appears, in eye space
	callLand = 0.05 // seconds until it sits
// The wrist gives, the palm turns down to brace, then skids out along the tiles.
const brace = [
	[0.09, [0.35, -0.36, -0.56, 0.63, 0.28, 1.02, 0.38, 0.15, 0.44]],
	[0.245, [0.18, -0.164, -0.7, 0.16, 0.68, 1.57, -0.07, 1, 0]],
	[0.44, [0.14, -0.26, -0.77, -0.24, 0.85, 2.62, 0.05, 0.92, 0.13]],
	[T.impact + T.drop, [0.107, -0.37, -0.68, -0.16, 0.99, 2.97, -0.04, 1, 0.06]],
	[0.62, [0.155, -0.332, -0.655, -0.09, 1.1, 2.86, 0.04, 0.72, 0.12]],
	[0.82, [0.193, -0.387, -0.65, -0.1, 1.17, 2.91, 0.12, 0.55, 0.19]],
]
const claspTime = 0.14 // real seconds for a resting hand to fold round a ball that simply turns up
const ballScale = 0.275
const seat = new THREE.Vector3(0, 0.0276 + T.heldRadius * ballScale, -0.009)
const fingertip = new THREE.Vector3(0.082, -0.01, -0.186 - T.heldRadius * ballScale) // on the raised forefinger
const elbow = new THREE.Vector3(0.54, -0.6, -0.38)
const axis = new THREE.Vector3(0, 0, 1)

export function createHand(root, own, ballGeometry, ballMaterial) {
	const rig = new THREE.Group()
	// Keep the forearm in front of nearby walls without changing its apparent size.
	rig.scale.set(-0.44, 0.44, 0.44)
	root.add(rig)
	const { palm, flex } = createGlove(own)
	const arm = new THREE.Group()
	// Keep the body's jump and dash offset above the recorded drawing, including the ball.
	// Applying it to the saved palm or orb coordinates would double it on replay.
	const sway = new THREE.Group()
	rig.add(sway)
	sway.add(arm, palm)
	const scorch = createScorch(sway, palm, own)
	const pocketPuffer = createPocketPuffer(sway, own)
	const ink = own(makeStyleMaterial('ink', { flat: true }))
	const forearm = new THREE.Mesh(
		own(new THREE.CylinderGeometry(0.089, 0.049, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5)),
		own(cloth({ across: 2, along: 7, twist: 0.83 })),
	)
	arm.add(forearm)
	const ball = new THREE.Mesh(ballGeometry, ballMaterial)
	const dropFrom = new THREE.Vector3()
	const tossedFrom = new THREE.Vector3() // where a loose ball last left the glove
	sway.add(ball)

	// Two brush cuts along the wrist's path. Only contact gets a crown of short rays.
	const brush = own(
		new THREE.ShapeGeometry(
			new THREE.Shape([
				new THREE.Vector2(0, 0),
				new THREE.Vector2(0.11, -0.5),
				new THREE.Vector2(1, 0),
				new THREE.Vector2(0.1, 0.5),
			]),
		),
	)
	const paper = own(makeStyleMaterial('cream', { flat: true }))
	function stroke(parent, x, y, turn, length, width) {
		const mark = new THREE.Mesh(brush, ink)
		mark.position.set(x, y, 0)
		mark.rotation.z = turn
		mark.scale.set(length, width, 1)
		const fill = new THREE.Mesh(brush, paper)
		fill.position.set(0.026, 0, 0.001)
		fill.scale.set(0.84, 0.55, 1)
		mark.add(fill)
		parent.add(mark)
	}
	const rush = new THREE.Group(),
		impact = new THREE.Group()
	sway.add(rush, impact)
	stroke(rush, 0.108, 0.06, -0.76, 0.26, 0.015)
	stroke(rush, -0.07, -0.084, -0.91, 0.18, 0.011)
	for (const angle of [0.16, 1.05, 2.48, 3.48, 4.77]) {
		stroke(
			impact,
			0.08 * Math.cos(angle),
			0.08 * Math.sin(angle),
			angle,
			angle === 2.48 ? 0.103 : 0.067,
			0.024,
		)
	}

	let age, action, keys, from
	let cheering = null // the win gesture under way, for as long as `action` is 'cheer'
	let bonkAge = null // a flinch still on its way; anything else the hand does forgets it
	let sourceScale = ballScale // Practice starts with a ball already in the palm.
	let contact = 0.055
	let lift = 0,
		beat = 0,
		owed = 0, // beat a fresh press still owes, so a tap finishes one whole beckon
		grip = 0, // eases the dare between the empty glove and the one holding an orb
		toward = 0, // how far right of the sight an unprompted beckon points, in radians
		turnedTo = 0
	// Where the hand rests: open and ready, or folded round a ball. Every action but a
	// knock ends here, so a ball that turns up along the way is cradled without a jump.
	let idle = ready
	const home = [...ready, 0, 0, 0]
	let clasp = null // 0 open to 1 folded; null until the first drawing shows what the hand holds
	const rest = ready.slice() // what this beckon rises from and sinks back to
	// The last two channels are extra curl on the long fingers. Ordinary actions
	// ease them out from the current drawing, just like the wrist.
	const pose = [...ready, 0, 0, 0]
	// What is on screen: the pose, tipped by the weight of a ball rolling in the palm.
	const drawn = pose.slice()
	const roll = { x: 0, z: 0, vx: 0, vz: 0 }
	const lastFacing = new THREE.Quaternion(),
		turned = new THREE.Quaternion()
	let out = 0, // how far the glove has gone out to a ball it will catch by itself
		clutch = 0 // seconds it has been out there
	let force = 0 // how hard the last catch struck, 0 for a drop and 1 for a full shove
	const source = new THREE.Vector3(),
		meeting = new THREE.Vector3(),
		direction = new THREE.Vector3(),
		toEye = new THREE.Quaternion()
	function poseFingers(p = pose, relax = 0) {
		flex(p, relax)
	}
	// The middle pad hooks first. Keep the crook for a beat, then let the glove open slowly.
	function pull(t) {
		return THREE.MathUtils.smoothstep(t, 0.06, 0.32) - THREE.MathUtils.smoothstep(t, 0.43, 0.86)
	}
	// A press owes the rest of the current beckon; holding keeps beckoning.
	function beckon(on = true, bearing = 0) {
		if (!on) return void (owed = 0)
		toward = THREE.MathUtils.clamp(bearing, -0.5, 0.5)
		const left = beckonEnd - beat
		owed = Math.max(owed, left > 0.02 ? left : left + beckonPeriod)
	}
	function stepBeckon(dt, down, held, dropAge) {
		const { clamp, lerp, smoothstep } = THREE.MathUtils
		const going = down || owed > 0
		if (lift === 0) {
			grip = held ? 1 : 0
			turnedTo = toward
		}
		turnedTo += (toward - turnedTo) * Math.min(1, 9 * dt)
		// Releasing freezes the beat and reverses the lift from wherever it got to.
		lift = clamp(lift + (going ? dt / 0.29 : -dt / 0.24), 0, 1)
		if (lift === 0) beat = owed = 0
		else if (going && lift === 1) {
			beat = (beat + dt) % beckonPeriod
			owed = Math.max(0, owed - dt)
		}
		grip = clamp(grip + (held ? dt : -dt) / 0.12, 0, 1)
		const k = smoothstep(lift, 0, 1)
		const hook = smoothstep(lift, 0.35, 1)
		const tug = pull(beat - 0.09) * hook
		for (let i = 0; i < ready.length; i++) pose[i] = lerp(rest[i], lerp(dare[i], offer[i], grip), k)
		pose[2] += 0.035 * tug
		pose[4] += turnedTo * k
		pose[3] += lerp(0.11, 0.07, grip) * tug
		// Over an orb the long fingers stay nearer the curl and hook less far.
		pose[9] = lerp(-0.51, -0.3, grip) * k + lerp(0.85, 0.6, grip) * pull(beat) * hook
		pose[10] = lerp(-0.47, -0.28, grip) * k + lerp(0.77, 0.55, grip) * pull(beat - 0.055) * hook
		if (dropAge != null) {
			// Turn the palm inward and open the fingers as the creature bows.
			const tip = smoothstep(dropAge, 0, 0.12) * k
			pose[5] += 0.76 * tip
			pose[6] -= 0.22 * tip
			pose[7] += 0.4 * tip
			pose[8] -= 0.38 * tip
		}
		poseFingers()
	}
	// Out to meet the ball, palm open and beside its line, so the ball and its rings stay in view. The
	// fingers close on the air twice, as a click would close them, wait wide open, and try again.
	const meet = [0, 0, -0.72, 0.62, 0.62, 0.7, -0.05, 1, 0]
	function stepReach(dt, ball) {
		const { clamp, smoothstep, lerp } = THREE.MathUtils
		out = clamp(out + (ball ? dt / 0.24 : -dt / 0.2), 0, 1)
		clutch = out === 0 ? 0 : clutch + dt
		if (ball) {
			toEye.copy(rig.quaternion).invert()
			source.copy(ball).sub(rig.position).applyQuaternion(toEye)
			const project = 0.74 / Math.max(0.1, -source.z)
			meet[0] = clamp(-source.x * project + 0.15, -0.1, 0.4)
			// From the back wall your fingertips fall short. Step in and they meet the pass.
			const short =
				ball.receiver == null ? 0 : 0.1 * smoothstep(source.length(), T.reach, T.reach + 1.8)
			meet[1] = clamp(source.y * project - 0.13 - short, -0.3, 0.1)
		}
		const k = smoothstep(out, 0, 1)
		const beat = ((clutch - 0.3) / 0.42) % 3.4
		const shut = beat > 0 && beat < 2 ? Math.sin(Math.PI * (beat % 1)) ** 2 : 0
		for (let i = 0; i < ready.length; i++) pose[i] = lerp(home[i], meet[i], k)
		pose[2] -= 0.03 * shut * k
		pose[6] += 0.8 * shut * k
		pose[7] -= 0.8 * shut * k
		pose[8] += 0.7 * shut * k
		pose[9] = pose[10] = pose[11] = 0
		poseFingers()
	}
	function stillBall() {
		roll.x = roll.z = roll.vx = roll.vz = 0
		lastFacing.identity()
		rolling = false
	}
	// The ball lags as the view swings, climbs the side of the palm and rolls back.
	let rolling = false
	function rollBall(facing, dt, held) {
		if (!held || !dt) {
			if (!held) stillBall()
			return
		}
		if (rolling) turned.copy(lastFacing).invert().multiply(facing)
		else turned.identity()
		rolling = true
		lastFacing.copy(facing)
		const sign = turned.w < 0 ? -2 : 2
		const { clamp } = THREE.MathUtils
		const yaw = clamp((sign * turned.y) / dt, -5, 5),
			pitch = clamp((sign * turned.x) / dt, -5, 5)
		for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
			const h = Math.min(left, 1 / 120)
			roll.vx += (-210 * roll.x - 11 * roll.vx - 1.15 * yaw) * h
			roll.vz += (-210 * roll.z - 11 * roll.vz + 0.85 * pitch) * h
			roll.x = clamp(roll.x + roll.vx * h, -0.024, 0.024)
			roll.z = clamp(roll.z + roll.vz * h, -0.018, 0.018)
		}
	}
	// Takes hold at the next reset.
	const lower = (on) => void (idle = on ? lowered : ready)
	function reset() {
		sway.position.set(0, 0, 0)
		relaxing = dressed = false
		bonkAge = null
		keys = null
		action = null
		lift = beat = owed = grip = out = 0
		pose.fill(0)
		age = 0
		stillBall()
		clasp = null
		for (let i = 0; i < ready.length; i++) pose[i] = home[i] = idle[i]
		for (let i = 0; i < pose.length; i++) drawn[i] = pose[i]
		poseFingers()
		ball.visible = rush.visible = impact.visible = false
	}
	// A catch answers how hard it struck, from 0 to 1.
	function start(fact) {
		// An interruption starts at the last drawing, never at the rest pose.
		from = drawn.slice()
		lift = beat = owed = out = 0
		age = 0
		bonkAge = null
		action = fact.toss ? 'toss' : fact.kind
		if (action === 'lever') {
			// Push with the heel of the glove. Keep the fingers curled round a carried ball.
			keys = [
				[0.09, [0.12, -0.13, -0.76, 0.63, 0.38, 0.97, 0.58, 0.1, 0.67]],
				[0.3, ready],
			]
			return
		}
		if (action === 'cheer') {
			keys = cheering.keys
			return
		}
		if (action === 'admire') {
			keys = admire
			return
		}
		if (action === 'call') {
			keys = welcomed
			return
		}
		// Too hot to hold: the glove springs open and shies from the falling ball.
		if (action === 'flinch' || action === 'toss' || action === 'drop') {
			keys = action === 'toss' ? tossUp : flinch
			return
		}
		if (action !== 'catch') {
			keys = action === 'knock' ? brace : action === 'throw' ? hurl : miss
			return
		}
		// Transfer the one visible orb from its last screen position into the palm.
		toEye.copy(rig.quaternion).invert()
		source.copy(fact).sub(rig.position)
		const climb = source.y / Math.max(0.1, source.length())
		source.applyQuaternion(toEye)
		// Undo the rig's reflection so the incoming ball stays on its actual side of the sight.
		source.x = -source.x
		const project = 0.74 / Math.max(0.1, -source.z)
		source.multiplyScalar(project)
		sourceScale = (project * T.ballRadius) / T.heldRadius
		// An early grab is already reaching. Finish that squeeze without opening twice.
		contact = fact.closing ? 0.03 : 0.055
		const { clamp, lerp } = THREE.MathUtils
		const { relativeVelocity } = fact
		const speed = relativeVelocity
			? Math.hypot(relativeVelocity.x, relativeVelocity.y, relativeVelocity.z)
			: 0
		force = catchForce(relativeVelocity)
		const soft = 1 - force
		const high = clamp(4.5 * source.y + 1.4 * climb, -1, 1),
			low = Math.max(0, -high),
			up = Math.max(0, high)
		// Fingers up to pluck a high ball, a scoop for a low one, an open cup for a gentle one.
		const turn = [
			0.48 + 0.6 * up - 0.75 * low - 0.18 * soft,
			0.6 - 0.2 * up,
			1.02 - 0.55 * low - 0.4 * soft * (1 - up),
		]
		meeting.copy(source).multiplyScalar(0.88)
		meeting.x += 0.03
		meeting.y -= 0.04
		direction.copy(seat).applyEuler(new THREE.Euler(...turn, 'YXZ'))
		const reach = [meeting.x - direction.x, meeting.y - direction.y, -0.76]
		meeting.z = reach[2] + direction.z
		const open = fact.closing ? from.slice(6, 9) : [-0.05, 1, 0]
		// The hand gives way along the ball's own path.
		if (speed) direction.copy(relativeVelocity).applyQuaternion(toEye).divideScalar(speed)
		else direction.set(0, 0, 0)
		const give = [
			reach[0] - 0.1 * direction.x * force + 0.05 * force,
			reach[1] + 0.1 * direction.y - 0.04 - 0.03 * force,
			reach[2] + 0.04 + 0.2 * force,
			turn[0] + 0.5 * force,
			turn[1],
			turn[2] + 0.12 * force,
			lerp(0.42, 0.74, force),
			0.02,
			lerp(0.5, 0.82, force),
		]
		const sink = cupped.map((from, i) => lerp(from, shoved[i], force))
		sink[1] += 0.05 * up
		sink[3] += 0.3 * up - 0.3 * low
		const struck = contact + lerp(0.06, 0.035, force)
		keys = [
			key(contact, [...reach, ...turn, ...open], 'snap', fact.closing ? 0 : 0.12),
			key(struck, give, 'snap', -0.26 * force),
			key(struck + 0.022 * force, give, 'smooth', -0.18 * force),
			key(contact + lerp(0.17, 0.125, force), sink, 'smooth'),
			key(0.42, cradle, 'settle'),
		]
		return force
	}
	// After a win: seconds until the gesture lands, or null if the hand is busy.
	function cheer(held) {
		if (keys || lift > 0 || owed > 0 || action === 'knock') return null
		const kind = held ? 'ball' : 'empty'
		cheering = cheers[kind][cheered[kind]++ % cheers[kind].length]
		start({ kind: 'cheer' })
		return cheering.at
	}
	// Waits for the throw that won you the clothes to finish.
	let dressed = false
	const admireSleeve = () => void (dressed = true)
	function bonk() {
		bonkAge = 0
	}
	// Only an idle, empty glove flinches. A missed swipe turns up its empty palm first.
	function stepBonk(dt, busy) {
		bonkAge += dt
		if (busy || bonkAge > flinchLapse) bonkAge = null
		else if (bonkAge >= flinchLate && (!keys || (action === 'grab' && age >= miss[3][0])))
			start({ kind: 'flinch' })
	}
	// World velocity is the jump clock. The wrist gives as the feet push off,
	// drifts weightless at the crest and takes the landing a beat after the feet.
	// A dash leaves the wrist behind, and it catches up before slow time returns.
	function bodySway(p, held, slice) {
		sway.position.set(0, 0, 0)
		if (!slice || slice.knock) return 0
		const { smoothstep } = THREE.MathUtils
		const {
			grounded,
			jumping,
			landAge: land,
			dash,
			velocity: { vy },
		} = slice
		// Leave authored gestures alone. Both the live hand and a scrubbed drawing
		// carry the same wrist and finger channels, including a half-released beckon.
		// A hand still folding round its ball is at rest too. The curl tells how far along it is.
		const { clamp, lerp } = THREE.MathUtils
		const folded = held ? clamp((p[6] - ready[6]) / (cradle[6] - ready[6]), 0, 1) : 0
		const off = (i) => p[i] - lerp(idle[i], cradle[i], folded)
		const busy = Math.hypot(off(0), off(1), off(2), off(6) * 0.15)
		const free = 1 - smoothstep(busy, 0.006, 0.076)
		if (!free) return 0
		const air = jumping && !grounded
		const crest = air ? 1 - smoothstep(Math.abs(vy), 0.35, 4.7) : 0
		const lag = air ? smoothstep(vy, 2, 6.7) * (1 - smoothstep(vy, 6.7, T.jump)) : 0
		const dip = grounded ? smoothstep(land, 0, 0.052) - smoothstep(land, 0.052, 0.23) : 0
		const weight = free * lerp(1, 0.4, folded)
		sway.position.y = weight * (0.017 * crest - 0.021 * lag - 0.018 * dip)
		if (dash) {
			const trail =
				weight * (smoothstep(dash.age, 0, 0.05) - smoothstep(dash.age, 0.07, T.dash.time))
			const yaw = slice.p[3]
			const right = dash.x * Math.cos(yaw) - dash.z * Math.sin(yaw)
			const back = dash.x * Math.sin(yaw) + dash.z * Math.cos(yaw)
			// The rig is mirrored: +x is screen left. Lag less towards the sight than away from it.
			sway.position.x = trail * right * (right > 0 ? 0.034 : 0.016)
			sway.position.y -= trail * 0.008
			sway.position.z = -trail * back * 0.04
		}
		return (1 - folded) * free * crest * 0.08
	}
	// Open or fold the resting hand. True while it moves.
	function stepClasp(dt, held) {
		const was = clasp
		const want = held ? 1 : 0
		clasp =
			was === null ? want : THREE.MathUtils.clamp(was + ((want * 2 - 1) * dt) / claspTime, 0, 1)
		if (clasp === was) return false
		const k = eases.smooth(clasp)
		for (let i = 0; i < ready.length; i++) home[i] = THREE.MathUtils.lerp(idle[i], cradle[i], k)
		return true
	}
	// Follow some of the pose channels along the keys. The last key is always the resting hand,
	// wherever that now is, unless she has been knocked down.
	function follow(at, first, end) {
		let last = from,
			time = 0
		for (const [until, drawing, ease = 'smooth'] of keys) {
			const target = until === keys.at(-1)[0] && action !== 'knock' ? home : drawing
			const t = THREE.MathUtils.clamp((at - time) / (until - time), 0, 1)
			const k = eases[ease](t)
			for (let i = first; i < end; i++)
				pose[i] = THREE.MathUtils.lerp(last[i] ?? 0, target[i] ?? 0, k)
			if (t < 1) return
			last = target
			time = until
		}
	}
	// Squash and stretch keep the glove's bulk. Both cameras and the replay pose it here.
	function placeGlove(p, bob) {
		const [x, y, z, pitch, yaw, roll] = p
		const stretch = p[11] ?? 0
		palm.position.set(x, y + bob * 0.38, z)
		palm.rotation.set(pitch, yaw, roll, 'YXZ')
		if (stretch < 0) palm.scale.set(1 - stretch * 0.6, 1 + stretch, 1 - stretch * 0.3)
		else palm.scale.set(1 - stretch * 0.4, 1 - stretch * 0.4, 1 + stretch)
		arm.position.set(0, -0.006, 0.054).applyQuaternion(palm.quaternion).add(palm.position)
		direction.copy(elbow).sub(arm.position)
		forearm.scale.z = direction.length()
		arm.quaternion.setFromUnitVectors(axis, direction.normalize())
	}
	// A loose ball flies its own way while the glove goes about its business, and lands where the glove then is.
	function looseBall() {
		const seated = direction.copy(ball.position)
		for (const [from, air, height, onTip] of cheering.tosses) {
			const t = (age - from) / air
			if (t <= 0) break
			if (onTip) ball.position.copy(fingertip).applyQuaternion(palm.quaternion).add(palm.position)
			else ball.position.copy(seated)
			if (t < 1) {
				ball.position.lerpVectors(tossedFrom, ball.position, t)
				ball.position.y += 4 * height * t * (1 - t)
				return
			}
		}
		tossedFrom.copy(ball.position)
	}
	let relaxing = false
	function draw(eye, facing, dt, bob, held, beckoning, slice, helped = null) {
		const hasPuffer = !!slice?.puffer
		const carry = held || hasPuffer
		rig.position.copy(eye)
		rig.quaternion.copy(facing)
		const dropAge = held ? slice?.dropAge : null
		age += dt
		const beckons = action !== 'knock' && (beckoning || owed > 0 || lift > 0)
		if (bonkAge !== null) stepBonk(dt, carry || beckons || action === 'knock')
		if (dressed && !keys && !beckons) {
			dressed = false
			start({ kind: 'admire' })
		}
		const folding = stepClasp(dt, carry)
		const playing = !!keys
		const flinching = playing && action === 'flinch'
		if (keys) {
			scrubbed = false
			// They let go at once, and only then trail.
			const drag = action === 'throw' ? Math.min(fingerDrag, Math.max(0, age - hurl[0][0])) : 0
			follow(age, 0, 6)
			follow(age - drag, 6, 11)
			follow(age, 11, 12)
			poseFingers()
			if (age >= keys.at(-1)[0] + drag) keys = null
		}
		if (beckons && (!playing || flinching)) {
			scrubbed = false
			// A beckon never waits for a flinch. It rises out of it while the flinch plays out below.
			for (let i = 0; i < rest.length; i++) rest[i] = flinching ? pose[i] : home[i]
			stepBeckon(dt, beckoning, carry, dropAge)
		} else if (!playing && !carry && (helped || out > 0)) {
			scrubbed = false
			stepReach(dt, helped)
		} else if (!playing && (scrubbed || folding)) {
			scrubbed = false
			if (action !== 'knock') for (let i = 0; i < pose.length; i++) pose[i] = home[i]
			poseFingers()
		}
		const relax = bodySway(pose, carry, slice)
		if (relax || relaxing) poseFingers(pose, relax)
		relaxing = relax > 0
		rollBall(facing, dt, carry && dropAge == null)
		for (let i = 0; i < pose.length; i++) drawn[i] = pose[i]
		// The wrist tips to keep the ball aboard.
		drawn[3] += 2.2 * roll.z
		drawn[5] -= 3.2 * roll.x
		scorch.shake(drawn, held && !hasPuffer ? (slice?.heat?.burn ?? 0) : 0, dt)
		placeGlove(drawn, bob)
		pocketPuffer.show(palm, seat, slice?.puffer ?? null, slice?.t ?? 0)
		ball.visible = held && !hasPuffer
		if (held) {
			const remaining = action === 'catch' ? Math.max(0, 1 - age / contact) : 0
			if (remaining > 0) {
				ball.position.lerpVectors(meeting, source, remaining)
				ball.position.y += bob * 0.38 * (1 - remaining)
			} else {
				ball.position.copy(seat)
				ball.position.x += roll.x
				ball.position.z += roll.z
				ball.position.y += 7 * (roll.x ** 2 + roll.z ** 2)
				ball.position.applyQuaternion(palm.quaternion).add(palm.position)
				if (action === 'call' && age < callLand)
					ball.position.y += callDrop * (1 - (age / callLand) ** 2)
				if (action === 'cheer' && cheering?.loose) looseBall()
				else if (action === 'cheer')
					for (const [from, air, height] of cheering?.tosses ?? []) {
						const t = (age - from) / air
						if (t > 0 && t < 1) ball.position.y += 4 * height * t * (1 - t)
					}
			}
			ball.scale.setScalar(ballScale + (sourceScale - ballScale) * remaining)
			// Once over the edge of the palm, fall clear of the lowering wrist in eye space.
			if (dropAge === 0) dropFrom.copy(ball.position)
			if (dropAge > 0) {
				ball.position.set(
					dropFrom.x - 0.92 * dropAge,
					dropFrom.y - 5.2 * dropAge ** 2,
					dropFrom.z - 0.18 * dropAge,
				)
			}
		}
		const strokeTime = age / (action === 'catch' ? contact : 0.095)
		rush.visible = strokeTime < 1 && ['lever', 'grab', 'catch', 'throw'].includes(action)
		if (rush.visible) {
			rush.position.copy(palm.position)
			rush.scale.setScalar(Math.sin(Math.PI * strokeTime))
		}
		const hit = (age - contact) / 0.061
		impact.visible = held && action === 'catch' && force > 0.18 && hit >= 0 && hit < 1
		if (impact.visible) {
			impact.position.copy(ball.position)
			impact.scale.setScalar((0.8 + hit * 0.52) * (0.5 + 0.7 * force))
		}
	}

	// Compact 19-channel drawing state so any moment in time reconstructs the exact finger curl,
	// palm-to-orb transfer and ink contact rays without mutating live hand momentum.
	let lastBob = 0
	let scrubbed = false
	function capture(bob = lastBob) {
		lastBob = bob
		const out = new Float32Array(19)
		for (let i = 0; i < 11; i++) out[i] = drawn[i]
		out[11] = ball.visible ? ball.scale.x : 0
		out[12] = ball.position.x
		out[13] = ball.position.y
		out[14] = ball.position.z
		out[15] = rush.visible ? rush.scale.x : 0
		out[16] = impact.visible ? impact.scale.x : 0
		out[17] = bob
		out[18] = drawn[11]
		return out
	}

	const rollAxis = new THREE.Vector3(0, 0, 1)
	const scrubPose = new Float32Array(12)
	function applyPose(eye, facing, channels, roll = 0, slice) {
		scrubbed = true
		rig.position.copy(eye)
		rig.quaternion.copy(facing)
		if (roll) rig.rotateOnAxis(rollAxis, roll)
		for (let i = 0; i < 11; i++) scrubPose[i] = channels[i]
		scrubPose[11] = channels[18]
		poseFingers(scrubPose, bodySway(scrubPose, channels[11] > 1e-4, slice))
		const bob = channels[17]
		placeGlove(scrubPose, bob)
		const hasPuffer = !!slice?.puffer
		ball.visible = channels[11] > 1e-4 && !hasPuffer
		pocketPuffer.show(palm, seat, slice?.puffer ?? null, slice?.t ?? 0)
		scorch.show(scrubPose, ball.visible ? (slice?.heat?.burn ?? 0) : 0, slice?.t ?? 0)
		if (ball.visible) {
			ball.scale.setScalar(channels[11])
			ball.position.set(channels[12], channels[13], channels[14])
		}
		rush.visible = channels[15] > 1e-4
		if (rush.visible) {
			rush.position.copy(palm.position)
			rush.scale.setScalar(channels[15])
		}
		impact.visible = channels[16] > 1e-4
		if (impact.visible) {
			impact.position.copy(ball.position)
			impact.scale.setScalar(channels[16])
		}
	}

	function snapshot() {
		return {
			age,
			action,
			keys: keys ? keys.map(([end, target, ease]) => [end, target.slice(), ease]) : null,
			from: from ? from.slice() : null,
			sourceScale,
			contact,
			force,
			roll: { ...roll },
			lift,
			beat,
			owed,
			grip,
			clasp,
			home: home.slice(),
			pose: pose.slice(),
			source: source.toArray(),
			meeting: meeting.toArray(),
		}
	}

	function restore(snap) {
		bonkAge = null
		age = snap.age
		action = snap.action
		keys = snap.keys ? snap.keys.map(([end, target, ease]) => [end, target.slice(), ease]) : null
		from = snap.from ? snap.from.slice() : null
		sourceScale = snap.sourceScale
		contact = snap.contact
		force = snap.force
		stillBall()
		Object.assign(roll, snap.roll)
		lift = snap.lift
		beat = snap.beat
		owed = snap.owed ?? 0
		grip = snap.grip ?? 0
		clasp = snap.clasp
		for (let i = 0; i < home.length; i++) home[i] = snap.home[i]
		for (let i = 0; i < pose.length; i++) drawn[i] = pose[i] = snap.pose[i] ?? 0
		source.fromArray(snap.source)
		meeting.fromArray(snap.meeting)
		poseFingers()
	}

	// A challenge waits for the hand to finish, but never for a flinch.
	const animating = () => (!!keys && action !== 'flinch') || lift > 0 || owed > 0
	return {
		rig,
		ball,
		start,
		beckon,
		bonk,
		cheer,
		admireSleeve,
		draw,
		reset,
		lower,
		capture,
		applyPose,
		snapshot,
		restore,
		animating,
	}
}
