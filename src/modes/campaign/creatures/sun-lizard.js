import * as THREE from 'three'
import { onBus } from '../../../core/audio.js'
import { night } from '../courts/night.js'
import { playSound } from '../sound-uses.js'
import { bump, clamp, ease, easeOver, wrap } from './motion.js'
import { RUMP_AT, sunLizardFigure } from './sun-lizard-figure.js'
import { still, throwOf, yourBall } from './your-throw.js'

// A lizard suns itself on the kerb where the road to Altamesa begins, doing press-ups and lifting its feet
// off the hot stone by turns. Put a ball near it and it drops its tail, as lizards do, and goes over the
// edge. The tail stays and dances. Presently a head comes up, looks at the tail, looks at you, and the
// lizard backs on to it as if it had only put it down for a moment. The tail has not finished dancing.
// Throw again while it lies there and it leaps, and the head goes down.
//
// Walk right up and he slips away with his tail on. After dark he is not out at all. He has no body to
// bump into and never touches the ball, and nothing of him is saved.

// Where he lies, his head to the pier and his tail out in the open, where you can see it. He is drawn facing
// +z on a stone turned half about, so the drop is on his -x.
const KERB = { x: 8.26, y: 0.36, z: 53.2 }
const EDGE = -0.14 // half the kerb
const RUN = 0.5 // metres along it to where he goes over
const NEAR = 1.15 // a ball this close is too close
const FAST = 3
const CLOSE = 1.3 // and you, until you are beyond `CLEAR`
const CLEAR = 2.1
const FAR = 45
const ASIDE = 1.25 // where his tail lies, for a head that has just come up
const ACTS = { bolt: 0.74, under: 1.3, peek: 2.3, climb: 0.4, back: 1.35, shake: 1, proud: 1.5 }
const AFTER = {
	bolt: 'under',
	under: 'peek',
	peek: 'climb',
	climb: 'back',
	back: 'shake',
	shake: 'proud',
	proud: 'bask',
}
const { sin, abs, PI, exp, hypot, atan2 } = Math

// How hard the tail is still dancing, `age` seconds after it came off or was last frightened.
const vigour = (age) => (0.3 + 0.7 * exp(-age * 0.45)) * (0.6 + 0.4 * abs(sin(age * 2.3)))

// What he looks like `age` seconds into an act. `you` is which way you are, as a yaw over the stone.
export function lizardPose(act, age, t, you = PI / 2) {
	const pose = {
		along: 0,
		out: 0,
		up: 0,
		yaw: 0,
		pitch: 0,
		spin: 0,
		press: 0.06 + 0.05 * sin(t * 2.6),
		stride: 0,
		pace: 0,
		hot: 0,
		nod: 0,
		look: 0,
		turn: 0,
		shut: bump((t % 3.9) / 0.15),
		wag: (i) => 0.1 * sin(t * 1.3 - i * 0.5),
	}
	const aside = clamp(wrap(you), -1.2, 1.2)
	const k = clamp(age / (ACTS[act] ?? 1))
	if (act === 'bask') {
		// Three press-ups, then one pair of feet off the stone and the other.
		const round = t % 7.5
		pose.press += 0.9 * (round < 2.1 ? abs(sin((round / 2.1) * 3 * PI)) : 0)
		pose.hot = bump((round - 3) / 1.1) - bump((round - 4.3) / 1.1)
		pose.look = aside * easeOver(round, 2.2, 0.4) * (1 - easeOver(round, 6.9, 0.5))
		pose.shut = Math.max(pose.shut, 0.5 * easeOver(round, 5.4, 0.5) * (1 - easeOver(round, 7, 0.4)))
	} else if (act === 'bolt') {
		const run = clamp((age - 0.14) / 0.36)
		const over = clamp((age - 0.48) / 0.26)
		pose.press = bump(age / 0.2)
		pose.along = RUN * run
		pose.up = 0.13 * bump(age / 0.2) - 0.65 * ease((over - 0.25) / 0.75)
		pose.yaw = (-PI / 2) * ease((run - 0.6) / 0.4)
		pose.pitch = (PI / 2) * ease(over * 1.6)
		pose.out = EDGE * ease(over * 2)
		pose.stride = age * 48
		pose.pace = 1
		pose.shut = 0
		pose.wag = (i) => 0.25 * sin(age * 40 - i * 0.8)
	} else if (act === 'under') {
		// Head down on the far side of the stone, and about.
		Object.assign(pose, { along: RUN, out: EDGE, up: -0.65, yaw: -PI / 2, pitch: PI / 2 })
		pose.spin = PI * ease(age / 0.6)
		pose.stride = age * 26
		pose.pace = 1 - easeOver(age, 0.5, 0.2)
	} else if (act === 'peek') {
		// The tail, then you, then the tail again.
		const up = easeOver(age, 0, 0.22)
		const at = easeOver(age, 0.95, 0.14) * (1 - easeOver(age, 1.75, 0.14))
		Object.assign(pose, { along: RUN, out: EDGE, yaw: PI / 2, pitch: -PI / 2, press: 0 })
		pose.up = -0.65 + 0.45 * up
		pose.nod = 1.45 * up
		pose.turn = up * (ASIDE + (clamp(wrap(you - PI / 2), -1.3, 1.3) - ASIDE) * at)
		pose.shut = bump((age - 1.4) / 0.14)
	} else if (act === 'climb') {
		const over = ease(k)
		pose.along = RUN
		pose.yaw = PI / 2
		pose.pitch = (-PI / 2) * (1 - over)
		pose.out = EDGE * (1 - over)
		pose.up = -0.2 * (1 - over) + 0.05 * bump(k)
		pose.nod = 1.45 * (1 - over)
		pose.turn = ASIDE * (1 - over)
		pose.stride = age * 26
		pose.pace = 1 - ease(k * 3 - 2)
	} else if (act === 'back') {
		// Round, and then backwards without once admitting where he is going.
		const back = ease((age - 0.35) / 1)
		pose.yaw = (PI / 2) * (1 - easeOver(age, 0, 0.35))
		pose.along = RUN * (1 - back)
		pose.press = 0.25
		pose.stride = -age * 17
		pose.pace = 1 - easeOver(age, 1.2, 0.15)
		pose.look = aside * easeOver(age, 0.3, 0.25)
	} else if (act === 'shake') {
		// It is on, and it is still dancing, so now he is.
		const left = (1 - k) ** 1.4
		pose.yaw = 0.34 * left * sin(age * 27)
		pose.up = 0.05 * left * abs(sin(age * 21))
		pose.press = 0.5 * left
		pose.look = aside
		pose.shut = left > 0.25 ? 0 : pose.shut
		const { wag } = pose
		pose.wag = (i) => wag(i) + 0.6 * left * sin(age * 27 - i * 0.9)
	} else if (act === 'proud') {
		pose.press += 0.95 * easeOver(age, 0.1, 0.25) * (1 - easeOver(age, 1.15, 0.3))
		pose.look = aside
		pose.nod = -0.25 * bump(k)
	}
	return pose
}

// The tail by itself: up off the stone with a turn in the air, and then whatever it likes.
export function looseTail(age) {
	const v = vigour(age)
	const thrown = clamp(age / 0.5)
	return {
		along: RUMP_AT,
		high: 0.34 * bump(thrown) + (thrown < 1 ? 0 : 0.09 * v * abs(sin(age * 9))),
		yaw: 2 * PI * ease(thrown) + 0.55 * v * sin(age * 5.3),
		roll: 0.5 * v * sin(age * 11),
		wag: (i) => (0.34 + 0.05 * i) * v * sin(age * 27 - i * 0.9),
	}
}

export function sunLizard(scene, signal) {
	const place = new THREE.Group()
	place.position.set(KERB.x, KERB.y, KERB.z)
	place.rotation.y = PI
	scene.add(place)
	const figure = sunLizardFigure()
	place.add(figure.root)
	figure.wear()
	signal.addEventListener('abort', () => (place.removeFromParent(), figure.dispose()), {
		once: true,
	})

	let act = 'bask'
	let age = 0
	let t = 0
	let danced = 0 // seconds since the tail was frightened
	let shed = false
	let touched = null
	let player = null
	let near = Infinity

	function say(id, how) {
		if (!player) return
		const dx = KERB.x - player.x
		const dz = KERB.z - player.z
		const d = Math.max(hypot(dx, dz), 1)
		const right = dx * Math.cos(player.yaw) - dz * sin(player.yaw)
		const spatial = { gain: 1 / (1 + (d / 6) ** 2), pan: clamp((0.9 * right) / d, -0.85, 0.85) }
		onBus('world', () => playSound(id, { ...how, spatial }))
	}
	const patter = () => {
		for (let i = 0; i < 5; i++) say('stickOwl.step', { rate: 1.5, delay: 0.14 + i * 0.07 })
	}
	function go(next) {
		act = next
		age = 0
		if (next === 'climb') patter()
		if (next === 'shake') {
			shed = false
			figure.wear()
			say('rosca.shut', { rate: 1.6 })
		}
	}
	function draw() {
		const you = player ? atan2(KERB.x - player.x, KERB.z - player.z) : undefined
		const pose = lizardPose(act, age, t, you)
		if (shed) {
			const tail = looseTail(danced)
			figure.drop(tail)
			pose.wag = tail.wag
		}
		figure.draw(pose)
	}
	draw()

	const away = () => act === 'bolt' || act === 'under'
	const step = (dt, p, taken) => {
		player = p
		near = hypot(p.x - KERB.x, p.z - KERB.z, p.y - KERB.y)
		place.visible = near < FAR
		if (!place.visible) return step.reset()
		if (!(dt > 0)) return
		dt = Math.min(dt, 1 / 15)
		t += dt
		age += dt
		danced += dt
		if (!shed && !away() && (near < CLOSE || night.value > 0.5)) {
			go('bolt')
			patter()
		}
		if (act !== 'bask' && age >= ACTS[act]) {
			const waits = act === 'under' && (near < CLEAR || night.value > 0.5 || taken)
			// Nothing to shake if it never came off.
			if (!waits) go(act === 'back' && !shed ? 'proud' : AFTER[act])
		}
		draw()
	}
	// Only looks at the ball.
	step.ball = ({ balls }) => {
		const ball = yourBall(balls)
		if (!ball || !place.visible || still(touched, ball)) return
		if (hypot(ball.vx, ball.vy, ball.vz) < FAST) return
		if (hypot(ball.x - KERB.x, ball.y - KERB.y, ball.z - KERB.z) > NEAR) return
		// With his tail on and himself over the edge there is nobody here to frighten.
		if (!shed && away()) return
		touched = throwOf(ball)
		danced = 0
		if (!shed) say('stickOwl.snap')
		shed = true
		if (!away()) {
			const up = act === 'peek' || act === 'climb'
			go(up ? 'under' : 'bolt')
			if (!up) patter()
		} else if (act === 'under') age = 0
	}
	step.reset = () => {
		act = 'bask'
		age = 0
		shed = false
		touched = null
		figure.wear()
		draw()
	}
	step.state = () => ({ act, age, shed })
	return step
}

// What he is at `since` seconds after a ball went by, if nobody disturbs him again. For Studio.
export const lizardTrick = Object.values(ACTS).reduce((a, b) => a + b)
export function lizardAt(since) {
	let act = 'bolt'
	while (act !== 'bask' && since >= ACTS[act]) {
		since -= ACTS[act]
		act = AFTER[act]
	}
	return { act, age: since, shed: !['bask', 'shake', 'proud'].includes(act) }
}
