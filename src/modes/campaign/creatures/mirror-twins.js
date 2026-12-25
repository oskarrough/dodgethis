import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { mirrorPair } from '../courts/mirror-pair.js'
import T from '../tune.js'
import { GLAZES, faceted, firing } from './rosca.js'
import { ease, wrap } from './motion.js'

// Two small glazed figures on the empty posts of Mirrors, one on each terrace, both at the south end
// so that a thrower on either bank sees the pair of them past the arches. They are the same figure fired twice. The one on your side watches you: its head
// follows you about, it cocks it when you come close, it blinks. The one across the drop is its
// reflection and does all of that too, mirrored and a beat late, as a reflection in old glass would.
//
// Stand still a while and look across at the reflection, and it stops copying. It turns round to
// look at the one it is meant to be, does a little hop and a spin on its post, or stares straight at
// you and winks, which no reflection should. Move, or look away, and it snaps back into its place at
// once and stays very still. A moment later the one on your side narrows its eyes, and of course the
// reflection narrows its eyes too.
//
// Send a ball at the one on your side and it flattens itself just in time, stays down, puts its eyes
// over the rim, looks both ways and only then gets up. The reflection does all of that a beat later,
// with nothing coming. Send one at the reflection itself and it forgets whose turn it is and ducks at
// once, which the one on your side finds suspicious.
//
// Hook: `const twins = mirrorTwins(scene, signal)`, then `twins(dt, player, camera, balls)` each frame,
// after the balls have moved, with `camera` null and `dt` 0 while the walk is paused. They stand on the posts' tops and take no part
// in collision or targeting.

const POST_TOP = 0.62 // mirror-pair.js buildEmptyPedestal's stem
const POSTS = {
	west: { ...mirrorPair.westPost, rest: -Math.PI / 2 }, // looks over West Glass
	east: { ...mirrorPair.eastPost, rest: Math.PI / 2 },
}
const SCALE = 2.1 // about 0.7 m, so its face and arms read from across the drop
const HEAD = POST_TOP + 0.45 // where its eyes are, for looking up at yours
const LAG = 0.42 // seconds the reflection runs behind
const NOTICE = 9 // metres: it watches you this close
const CLOSE = 2.6 // and cocks its head this close
const STILL = 2.4 // seconds of standing still and looking across before the reflection cheats
const GAZE = Math.cos(0.45) // how near the middle of your view the reflection must stand; a glance aside will do
const REST_AGAIN = 7 // seconds before it dares again, however still you stand
const SNAP = 0.07 // seconds to get back into its place
const SUSPECT = [0.55, 1.6] // when the near one narrows its eyes after a cheat, and for how long
const FLINCH = 0.09 // seconds before the ball arrives that it starts to go down
const REACH = 0.45 // metres from a post's middle at which a ball would touch the figure
const TOP = 1.45 // a ball's middle above this clears its head
const COWER = 1.65 // seconds from the ball's passing until it is all the way up again

// Between Level 7 and Level 6 the near one on West Glass also shows you the stair beside it: it looks at you,
// then hops with a flipper out towards the stair and its head turned that way, and looks at you again.
const STAIR = { x: -3.4, z: 63 }
const SHOW = { every: 3, from: 0.9, to: 2.7, hop: 0.45, high: 0.16 }

const TAP = '/sfx/kept/loose.hit--impact-wood-light-001.ogg'
const CLINK = '/sfx/kept/ball-hit--impact-glass-heavy-003.ogg'

const lerpAngle = (a, b, k) => a + wrap(b - a) * k
const POSE = {
	body: 0,
	head: 0,
	nod: 0,
	tilt: 0,
	lean: 0,
	hop: 0,
	squash: 0,
	tuck: 0,
	blink: 1,
	wink: 1,
	armL: 0,
	armR: 0,
	brow: 0,
}

// The reflection of a pose in glass standing on x = 0: turns and rolls run the other way.
function mirrored(p) {
	return { ...p, body: -p.body, head: -p.head, tilt: -p.tilt, armL: p.armR, armR: p.armL }
}

function blend(a, b, k) {
	const out = {}
	for (const key in POSE)
		out[key] = key === 'body' ? lerpAngle(a.body, b.body, k) : a[key] + (b[key] - a[key]) * k
	return out
}

// How far down a figure should be for the balls in flight: 0 for none coming, 1 while one passes.
function threat(post, balls) {
	let most = 0
	for (const ball of balls) {
		const speed = Math.hypot(ball.vx, ball.vz)
		if (ball.gone || ball.owner === 'held' || speed < 1.5) continue
		const dx = post.x - ball.x
		const dz = post.z - ball.z
		const along = (dx * ball.vx + dz * ball.vz) / speed
		const miss = (dx * ball.vz - dz * ball.vx) / speed
		if (Math.abs(miss) > REACH) continue
		const half = Math.sqrt(REACH * REACH - miss * miss)
		const arrives = (along - half) / speed
		if (along < -half || arrives > FLINCH) continue
		const u = Math.max(0, along) / speed
		const g = ball.bounced ? T.ballGravity : (ball.gravity ?? T.ballGravity)
		const y = ball.y + ball.vy * u - 0.5 * g * u * u
		if (y > POST_TOP && y < TOP) most = Math.max(most, ease((FLINCH - arrives) / (FLINCH - 0.015)))
	}
	return most
}

// The body stays flat until the head has come up as far as the eyes and looked both ways.
const crouch = ({ peak, age }) => peak * (1 - ease((age - 1.15) / (COWER - 1.15)))

function frighten(fright, post, balls, dt) {
	const now = threat(post, balls)
	if (now > 0) {
		fright.peak = Math.max(now, crouch(fright))
		fright.age = 0
	} else fright.age += dt
}

function duck(p, fright) {
	const { peak, age } = fright
	const low = crouch(fright)
	if (!low) return p
	const head = peak * (1 - 0.55 * ease((age - 0.42) / 0.14) - 0.45 * ease((age - 1.1) / 0.35))
	const look = ease((age - 0.6) / 0.12) - 2 * ease((age - 0.85) / 0.12) + ease((age - 1.1) / 0.15)
	const up = 1 - low
	p.head = p.head * up + look * 0.9 * peak
	p.nod *= up
	p.tilt *= up
	p.lean *= up
	p.hop *= up
	p.squash = Math.max(p.squash, 0.56 * low)
	p.tuck = Math.max(p.tuck, 0.12 * head)
	// Flippers flat out along the post, never up where the ball is.
	p.armL += (1.4 - p.armL) * low
	p.armR += (1.4 - p.armR) * low
	p.brow -= (p.brow + 0.8) * low
	return p
}

function buildTwin(scene, owned, at) {
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat = false) =>
		(materials[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const part = (geometry, role, parent, x = 0, y = 0, z = 0, flat = false) => {
		const mesh = new THREE.Mesh(own(geometry), material(role, flat))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	const light = material('driftwood').uniforms.uLightDir
	const glazes = {}
	const glaze = (name) => (glazes[name] ??= own(firing(GLAZES[name], light)))
	const glazed = (geometry, name, parent, x = 0, y = 0, z = 0, biscuit = 'driftwood') => {
		const mesh = part(geometry, biscuit, parent, x, y, z)
		const coat = new THREE.Mesh(geometry, glaze(name))
		coat.layers.set(FORWARD_LAYER)
		mesh.add(coat)
		return mesh
	}
	const thrown = (profile) =>
		faceted(
			new THREE.LatheGeometry(
				profile.map(([r, y]) => new THREE.Vector2(r, y)),
				8,
			),
		)

	const root = new THREE.Group()
	root.name = 'mirror-twin'
	root.position.set(at.x, POST_TOP, at.z)
	root.scale.setScalar(SCALE)
	scene.add(root)
	const shadow = part(new THREE.CircleGeometry(0.1, 12), 'courtShade', root, 0, 0.004, 0, true)
	shadow.rotation.x = -Math.PI / 2

	// A squat jade body on a bare foot ring, two square ink toes in front, and a porcelain head with
	// a terracotta beak, which is its one hard angle, two big ink eyes under one heavy brow, and two ink
	// flippers that it can throw up.
	const body = new THREE.Group()
	root.add(body)
	part(
		thrown([
			[0, 0],
			[0.085, 0],
			[0.092, 0.012],
			[0.08, 0.03],
			[0, 0.03],
		]),
		'driftwood',
		body,
	)
	for (const side of [-1, 1])
		part(new THREE.BoxGeometry(0.045, 0.03, 0.05), 'ink', body, side * 0.045, 0.015, 0.075)
	glazed(
		thrown([
			[0, 0.028],
			[0.088, 0.028],
			[0.11, 0.07],
			[0.112, 0.12],
			[0.09, 0.17],
			[0.06, 0.19],
			[0, 0.192],
		]),
		'jade',
		body,
	)
	const head = new THREE.Group()
	head.position.y = 0.185
	body.add(head)
	glazed(
		thrown([
			[0, 0.01],
			[0.085, 0.01],
			[0.098, 0.035],
			[0.094, 0.075],
			[0.07, 0.115],
			[0, 0.125],
		]),
		'porcelain',
		head,
		0,
		0,
		0,
		'cream',
	)
	const beak = part(new THREE.ConeGeometry(0.036, 0.08, 4), 'terracotta', head, 0, 0.04, 0.12, true)
	beak.rotation.set(Math.PI / 2, Math.PI / 4, 0)
	const eyes = [-1, 1].map((side) => {
		const eye = part(
			new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12).rotateX(Math.PI / 2),
			'ink',
			head,
			side * 0.046,
			0.068,
			0.082,
			true,
		)
		eye.rotation.y = side * 0.4
		part(new THREE.BoxGeometry(0.016, 0.016, 0.008), 'cream', eye, 0.009, 0.01, 0.011, true)
		return eye
	})
	const brow = part(new THREE.BoxGeometry(0.17, 0.028, 0.035), 'ink', head, 0, 0.104, 0.07, true)
	brow.rotation.x = -0.4
	const arms = [-1, 1].map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.108, 0.15, 0)
		body.add(shoulder)
		part(new THREE.BoxGeometry(0.03, 0.11, 0.06), 'ink', shoulder, side * 0.012, -0.05, 0, true)
		return shoulder
	})

	const show = (p) => {
		root.rotation.y = p.body
		body.position.y = p.hop
		body.rotation.x = p.lean
		body.scale.set(1 + p.squash * 0.5, 1 - p.squash, 1 + p.squash * 0.5)
		head.position.y = 0.185 - p.tuck
		head.rotation.set(p.nod, p.head, p.tilt, 'YXZ')
		eyes[0].scale.y = p.blink * p.wink
		eyes[1].scale.y = p.blink
		brow.position.y = 0.104 - p.brow * 0.02
		brow.rotation.z = p.brow * 0.1
		arms[0].rotation.z = -p.armL
		arms[1].rotation.z = p.armR
	}
	show.root = root
	return show
}

export function mirrorTwins(scene, signal) {
	const owned = []
	const show = {
		west: buildTwin(scene, owned, POSTS.west),
		east: buildTwin(scene, owned, POSTS.east),
	}

	let t = 0
	let side = 'west' // the near one
	const watch = { body: POSTS.west.rest, head: 0, nod: 0, tilt: 0 }
	const history = [] // the near one's poses, oldest first, for the reflection to copy late
	let showsStair = false
	let showing = 0
	let still = 0
	let calm = REST_AGAIN * 0.6
	let acts = 0
	let act = null // { kind, age }
	let caught = 1 // how far back into its place the reflection is
	let lastCheat = { ...POSE }
	let since = 99 // seconds since the last cheat ended
	let landed = 0
	const frights = { west: { peak: 0, age: 99 }, east: { peak: 0, age: 99 } }
	const last = new THREE.Vector3()
	const heard = { gain: 0, pan: 0 }
	const forward = new THREE.Vector3()
	const right = new THREE.Vector3()

	function sound(url, gain, rate) {
		if (heard.gain)
			playSample(url, {
				rate,
				rateJitter: 0.05,
				spatial: { gain: gain * heard.gain, pan: heard.pan },
			})
	}

	// Where you are from a post, if you are on Mirrors at all.
	function onMirrors(player) {
		if (!player || Math.abs(player.y) > 1.4) return false
		const x = Math.abs(player.x)
		return x > 1.6 && x < 9.6 && player.z > 49.5 && player.z < 60.5
	}

	function nearPose(dt, player, here) {
		const post = POSTS[side]
		const p = { ...POSE }
		if (here) {
			const dx = player.x - post.x
			const dz = player.z - post.z
			const d = Math.hypot(dx, dz)
			const aim = Math.atan2(dx, dz)
			const close = 1 - ease((d - 1) / (CLOSE - 1))
			// The head goes first and the body comes round after it, never all the way.
			watch.body = lerpAngle(watch.body, lerpAngle(post.rest, aim, 0.7), 1 - Math.exp(-2.2 * dt))
			const head = THREE.MathUtils.clamp(wrap(aim - watch.body), -1.3, 1.3)
			watch.head += (head - watch.head) * (1 - Math.exp(-9 * dt))
			const nod = Math.atan2(HEAD - (player.y + T.eye), Math.max(d, 0.5)) * 0.6
			watch.nod += (nod - watch.nod) * (1 - Math.exp(-6 * dt))
			watch.tilt += (0.42 * close - watch.tilt) * (1 - Math.exp(-5 * dt))
			p.lean = -0.08 * close
			p.armL = p.armR = 0.35 * close
		} else {
			// Nobody about: it looks round the terrace now and then.
			watch.body = lerpAngle(watch.body, post.rest, 1 - Math.exp(-1.2 * dt))
			const look = Math.sin(t * 0.37) * Math.sin(t * 0.13) * 1.1
			watch.head += (look - watch.head) * (1 - Math.exp(-2 * dt))
			watch.nod *= 1 - Math.exp(-2 * dt)
			watch.tilt *= 1 - Math.exp(-2 * dt)
		}
		p.body = watch.body
		p.head = watch.head
		showing = here && showsStair && side === 'west' ? showing + dt : 0
		p.nod = watch.nod
		p.tilt = watch.tilt + Math.sin(t * 1.7) * 0.03
		p.squash = Math.sin(t * 2.3) * 0.015
		p.blink = t % 3.7 < 0.12 ? 0.12 : 1
		const beat = showing % SHOW.every
		if (beat > SHOW.from) {
			const k = ease((beat - SHOW.from) / 0.2) * ease((SHOW.to - beat) / 0.2)
			const way = wrap(Math.atan2(STAIR.x - post.x, STAIR.z - post.z) - p.body)
			p.head += (THREE.MathUtils.clamp(way, -1.3, 1.3) - p.head) * k
			p.nod *= 1 - k
			p.hop = k * SHOW.high * Math.abs(Math.sin((Math.PI * (beat - SHOW.from)) / SHOW.hop))
			// The flipper on the stair's side, up and out, beating with the hops.
			const arm = Math.sin(way) > 0 ? 'armR' : 'armL'
			p[arm] += (1.75 + 0.35 * Math.sin(t * 14) - p[arm]) * k
		}
		// After a cheat it has a feeling something went on behind it.
		const s = (since - SUSPECT[0]) / SUSPECT[1]
		if (s > 0 && s < 1) {
			const k = Math.sin(Math.PI * s) ** 0.5
			p.brow = k
			p.blink = Math.min(p.blink, 1 - 0.6 * k)
			p.armL = p.armR = 0.5 * k
			p.head += Math.sin(s * Math.PI * 2) * 0.25 * k
		}
		return p
	}

	// Copy the near one's pose from LAG seconds ago, then reflect it.
	function copied() {
		const when = t - LAG
		while (history.length > 2 && history[1].t <= when) history.shift()
		const [a, b] = history
		if (!b) return mirrored(a.p)
		const k = THREE.MathUtils.clamp((when - a.t) / Math.max(b.t - a.t, 1e-4), 0, 1)
		return mirrored(blend(a.p, b.p, k))
	}

	// What the reflection does when it thinks itself unwatched, in its own world-space turns.
	function cheat(base, player) {
		const post = POSTS[side === 'west' ? 'east' : 'west']
		const other = POSTS[side]
		const toTwin = Math.atan2(other.x - post.x, other.z - post.z)
		const p = { ...base, brow: 0, blink: 1, wink: 1 }
		const u = act.age
		if (act.kind === 'jig') {
			// Round to look at the one it copies, two hops, the second with a whole turn in it.
			const turn = ease(u / 0.3)
			p.body = lerpAngle(base.body, toTwin, turn)
			p.head = 0
			p.nod = -0.15 * turn
			const hop = (from, len, high) => {
				const k = (u - from) / len
				return k > 0 && k < 1 ? high * 4 * k * (1 - k) : 0
			}
			p.hop = hop(0.4, 0.28, 0.07) + hop(0.8, 0.42, 0.13)
			if (u > 0.8) p.body = toTwin + Math.PI * 2 * ease((u - 0.8) / 0.42)
			p.squash =
				u > 0.3 && u < 0.4 ? 0.12 : u > 0.68 && u < 0.8 ? 0.14 : u > 1.22 && u < 1.34 ? 0.16 : 0
			p.tilt = u > 1.34 ? Math.sin((u - 1.34) * 14) * 0.3 * (1 - ease((u - 1.34) / 0.7)) : 0
			p.lean = u > 0.3 && u < 1.22 ? -0.15 : 0
			// Flippers flung up for each hop, highest for the spin.
			p.armL = p.armR =
				2.7 *
				Math.max(
					ease((u - 0.36) / 0.12) * (1 - ease((u - 0.7) / 0.1)),
					ease((u - 0.76) / 0.1) * (1 - ease((u - 1.5) / 0.4)),
				)
			// A tap on the post for each landing.
			const landings = (u > 0.68) + (u > 1.22)
			if (landings > landed) {
				landed = landings
				sound(TAP, 0.2 + 0.1 * landed, 1.9 - 0.2 * landed)
			}
			return { pose: p, done: u > 2.1 }
		}
		// The stare: straight at you, which the glass never allows, the head cocked the wrong way, and one slow wink.
		const dx = player.x - post.x
		const dz = player.z - post.z
		const turn = ease(u / 0.35)
		p.body = lerpAngle(base.body, Math.atan2(dx, dz), turn)
		p.head = base.head * (1 - turn)
		p.nod = Math.atan2(HEAD - (player.y + T.eye), Math.max(Math.hypot(dx, dz), 0.5)) * 0.6 * turn
		p.tilt = lerpAngle(base.tilt, -0.5 * Math.sign(base.tilt || 1), ease((u - 0.3) / 0.5))
		p.lean = -0.1 * turn
		const w = (u - 1.3) / 0.55
		p.wink = w > 0 && w < 1 ? 1 - 0.9 * Math.sin(Math.PI * w) : 1
		// And a little wave of one flipper with it.
		const wave = ease((u - 1.1) / 0.25) * (1 - ease((u - 2.05) / 0.25))
		p.armR = wave * (2.7 + Math.sin(u * 16) * 0.15)
		return { pose: p, done: u > 2.4 }
	}

	function listen(camera) {
		if (!camera) return (heard.gain = 0)
		right.set(1, 0, 0).applyQuaternion(camera.quaternion)
		const far = POSTS[side === 'west' ? 'east' : 'west']
		const dx = far.x - camera.eye.x
		const dz = far.z - camera.eye.z
		const d = Math.hypot(dx, dz)
		heard.gain = d > 20 ? 0 : 1 / (1 + (d / 6) ** 2)
		heard.pan = (0.8 * (dx * right.x + dz * right.z)) / Math.max(d, 1)
	}

	function step(dt, player, camera, balls) {
		t += dt
		since += dt
		const here = onMirrors(player)
		if (here) {
			const next = player.x < 0 ? 'west' : 'east'
			if (next !== side && Math.abs(player.x) > 2.6) {
				side = next
				watch.body = POSTS[side].rest
				history.length = 0
				act = null
				caught = 1
			}
		}
		const near = nearPose(
			dt,
			player,
			here && Math.hypot(player.x - POSTS[side].x, player.z - POSTS[side].z) < NOTICE,
		)
		for (const name in POSTS) frighten(frights[name], POSTS[name], balls, dt)
		const farFright = frights[side === 'west' ? 'east' : 'west']
		history.push({ t, p: duck(near, frights[side]) })
		const far = copied()
		const farPost = POSTS[side === 'west' ? 'east' : 'west']
		// No cheating until both of them are up again.
		const scared = Math.min(frights[side].age, farFright.age) < COWER + LAG

		// Are you standing still and looking across at it?
		let looking = false
		if (here && camera) {
			forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
			const to = new THREE.Vector3(farPost.x, POST_TOP + 0.35, farPost.z).sub(camera.eye)
			looking = to.length() < 16 && forward.dot(to.normalize()) > GAZE
		}
		const moved = here ? Math.hypot(player.x - last.x, player.y - last.y, player.z - last.z) : 1
		last.set(player?.x ?? 0, player?.y ?? 0, player?.z ?? 0)
		const resting = here && moved < 0.6 * dt + 0.002
		still = resting && looking && !scared ? still + dt : 0
		calm += dt

		let farPose = far
		if (act) {
			act.age += dt
			const { pose, done } = cheat(far, player)
			farPose = lastCheat = pose
			if (done || !resting || !looking || scared) {
				// Back in its place before you can be sure, and a little stiff about it.
				act = null
				caught = 0
				since = 0
				calm = 0
				still = 0
				sound(CLINK, 0.12, 2.2)
			}
		} else if (still > STILL && calm > REST_AGAIN) {
			act = { kind: acts++ % 2 ? 'stare' : 'jig', age: 0 }
			landed = 0
		}
		if (!act && caught < 1) {
			caught = Math.min(1, caught + dt / SNAP)
			farPose = blend(lastCheat, far, ease(caught))
		}
		if (!act)
			farPose = {
				...farPose,
				lean: farPose.lean + Math.sin(since * 30) * 0.05 * Math.exp(-since * 9),
			}
		if (farFright.age === 0) since = 0
		show[side](near)
		show[side === 'west' ? 'east' : 'west'](duck(farPose, farFright))
	}

	signal.addEventListener(
		'abort',
		() => {
			scene.remove(show.west.root, show.east.root)
			for (const o of owned) o.dispose?.()
		},
		{ once: true },
	)

	const update = (dt, player, camera, balls = [], stair = false) => {
		if (!dt) return
		showsStair = stair
		listen(camera)
		step(Math.min(dt, 1 / 20), player, camera, balls)
	}
	update(1 / 60, null, null)
	return update
}
