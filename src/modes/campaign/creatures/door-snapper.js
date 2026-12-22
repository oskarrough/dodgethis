import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import T from '../tune.js'
import { recoil } from './blow.js'
import { createSnappers, pursuit, snapperHeight, snapperPose, snapperRadius } from './snapper.js'
import { snapperFigure } from './snapper-figure.js'

// The second of Level 4's pair does not wait in the ring. Once you have beaten them he moves in under
// Potter's Yard's west arcade and sleeps there. Throw a ball at him and he wakes and charges, just as he
// did in the fight, but here his bite only knocks you back a step. Stand before the kiln's bricked-up
// doorway (courts/cracked-kiln.js), step aside, and he goes through it instead. Then he has a mouthful of
// brick and a hole to look at, and slinks home. A miss, a bump or any other wall sends him back to bed.
//
// Hook: one entry in `ARRIVALS` (homecoming.js). `yard` is what the walk lends him: the cracked kiln, the
// live `stonework` and `floor`, his `solid` (`sleeperSolid`, already in that stonework),
// `navigation`, `cue(kind, at)` for his sounds, `opened()` and `open()`.

const D = {
	hit: 0.9, // metres from his middle: a ball this close has struck him
	wake: 0.65, // seconds of looking about before he comes for you
	patience: 9, // seconds of chasing, then he thinks better of it
	aim: 1.7, // metres either side of the doorway's middle that count as on course for it
	steer: 2.8, // radians a second he bends towards it, once charging
	bite: 1.3, // metres either side of the middle where his teeth still find the bricks
	shake: 0.95, // seconds to shake off a miss
	shame: 2.1, // and to stand there with a brick in his mouth
	trot: 3.2, // m/s home after a miss
	slink: 1.7, // m/s home after the bricks
	knock: 7.5, // m/s his bump gives you
	peek: 1.3, // seconds one eye stays open when you wake him after all that
}
const STONE = '/sfx/kept/warden.gnomon.fall--slide-rock.ogg'
const RUBBLE = '/sfx/kept/ball-hit--impact-glass-heavy-004.ogg'
const BUMP = '/sfx/kept/loose.hit--impact-wood-medium-001.ogg'

const { smoothstep: ease, clamp } = THREE.MathUtils
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const still = { x: 0, z: 0, bend: 0, late: 0, askew: 0, wince: 0, daze: 0 }

// What a traveller bumps into while he sleeps, parked far off until then. The walk puts it among the
// stonework before it makes its first simulation, which copies that list.
export const sleeperSolid = () => ({
	ballsPass: true, // `struckBy` meets the ball
	x: 1e6,
	z: 0,
	halfX: 0.42,
	halfZ: 0.42,
	bottom: 0,
	height: 0,
})

export function doorSnapper(scene, home, rest, yard, signal) {
	const { kiln, stonework, floor, navigation, solid } = yard
	const { door, out } = kiln
	const ground = home.y
	const figure = snapperFigure(1)
	const { root } = figure
	root.visible = false
	scene.add(root)
	const owned = []
	const brickMaterials = ['terracotta', 'sand'].map((role) => {
		const m = makeStyleMaterial(role)
		owned.push(m)
		return m
	})
	const brick = (w, h, d, i) => {
		const geometry = new THREE.BoxGeometry(w, h, d)
		owned.push(geometry)
		const mesh = new THREE.Mesh(geometry, brickMaterials[i % 2])
		mesh.visible = false
		scene.add(mesh)
		return mesh
	}
	// The one he keeps: in his teeth on the way home, beside his bed ever after.
	const keepsake = brick(0.46, 0.2, 0.24, 0)
	const rubble = Array.from({ length: 14 }, (_, i) => ({
		mesh: brick(0.24 + 0.05 * (i % 4), 0.2, 0.22, i),
		across: ((i % 5) - 2) * 0.4,
		up: 0.3 + 0.42 * Math.floor(i / 3),
	}))
	let fallen = -1 // seconds since the bricks went, while they are still falling

	const me = { x: home.x, z: home.z, yaw: rest, stride: 0 }
	Object.assign(solid, { z: home.z, bottom: ground, height: ground + 1.3 })
	let mode = 'doze' // doze, peek, wake, hunt, shake, shame, home
	let age = 0 // seconds in it
	let t = 0
	let pack = null
	let hunter = null // his body while the pack's own rules move him
	let prey = null
	let route = null
	let carrying = false
	const become = (next) => {
		mode = next
		age = 0
	}

	// How far in front of the bricks a point is, and how far along them from the middle.
	const front = (p) => (p.x - door.x) * out.x + (p.z - door.z) * out.z
	const along = (p) => (p.x - door.x) * out.z - (p.z - door.z) * out.x

	const walls = () =>
		stonework.filter(
			(o) => o !== solid && o.height > ground + 0.255 && o.bottom < ground + snapperHeight,
		)
	const supported = ({ x, z }) =>
		Math.hypot(x - home.x, z - home.z) < 16 && Math.abs(floor(x, ground + 0.25, z) - ground) < 0.01

	function openDoor() {
		for (const o of kiln.bricks) o.x = 1e6
		yard.open()
		fallen = 0
		for (const { mesh } of rubble) mesh.visible = true
		const { x, z } = door
		playSample(STONE, { gain: 0.9, rate: 1.25 })
		playSample(RUBBLE, { gain: 0.5, rate: 0.6 })
		yard.cue('clack', { x, z })
	}

	function hunt(player) {
		prey = { x: player.x, z: player.z }
		pack = createSnappers([me], prey, walls(), [], {
			emit: yard.cue,
			miss() {},
			defeat() {},
			supported,
			navigation,
			touches(a, b, r) {
				if (player.y - ground > snapperHeight) return null
				for (let i = 0; i <= 8; i++) {
					const x = a.x + ((b.x - a.x) * i) / 8
					const z = a.z + ((b.z - a.z) * i) / 8
					if (Math.hypot(x - player.x, z - player.z) < r + 0.45) return i / 8
				}
				return null
			},
			// Any wall in the Yard only stops him. The bricks give.
			struck(_, teeth) {
				const near = front(teeth) < 0.85 && Math.abs(along(teeth)) < D.bite
				if (near && !yard.opened()) {
					openDoor()
					carrying = true
					become('shame')
				} else become('shake')
			},
		})
		hunter = pack.snappers[0]
		hunter.yaw = me.yaw
		hunter.stride = me.stride
		become('hunt')
	}

	// Roughly on course for the doorway is near enough: let him find it.
	function steer(dt) {
		const d = front(hunter)
		const into = -(Math.sin(hunter.yaw) * out.x + Math.cos(hunter.yaw) * out.z)
		if (yard.opened() || d < 0.3 || into < 0.3) return
		const reach = d / into
		const meets = along({
			x: hunter.x + Math.sin(hunter.yaw) * reach,
			z: hunter.z + Math.cos(hunter.yaw) * reach,
		})
		if (Math.abs(meets) > D.aim) return
		const turn = wrap(Math.atan2(door.x - hunter.x, door.z - hunter.z) - hunter.yaw)
		hunter.yaw += clamp(turn, -D.steer * dt, D.steer * dt)
	}

	function bump(player) {
		const dx = player.x - me.x
		const dz = player.z - me.z
		const l = Math.hypot(dx, dz) || 1
		Object.assign(player, {
			vx: (dx / l) * D.knock,
			vz: (dz / l) * D.knock,
			vy: 2.6,
			dash: 0,
			grounded: false,
		})
		playSample(BUMP, { gain: 0.9, rate: 0.7 })
	}

	// Did a thrown ball's last stride touch him? Then it comes back off him.
	function struckBy(balls, dt) {
		const ball = balls.find((b) => b.owner === 'you' && !b.gone)
		if (!ball || Math.hypot(ball.vx, ball.vy, ball.vz) < 3) return false
		const y = ground + 0.75
		for (let i = 4; i >= 0; i--) {
			const u = (i / 4) * dt
			const dx = ball.x - ball.vx * u - me.x
			const dy = ball.y - ball.vy * u - y
			const dz = ball.z - ball.vz * u - me.z
			const d = Math.hypot(dx, dy, dz)
			if (d >= D.hit) continue
			const n = d ? { x: dx / d, y: dy / d, z: dz / d } : { x: 0, y: 1, z: 0 }
			const into = Math.min(0, ball.vx * n.x + ball.vy * n.y + ball.vz * n.z)
			if (into === 0) return false // already on its way off him
			Object.assign(ball, {
				x: me.x + n.x * D.hit,
				y: y + n.y * D.hit,
				z: me.z + n.z * D.hit,
				vx: 0.5 * (ball.vx - 2 * into * n.x),
				vy: 0.5 * (ball.vy - 2 * into * n.y) + 1.5,
				vz: 0.5 * (ball.vz - 2 * into * n.z),
				bounced: true,
			})
			yard.cue('clack', me)
			return true
		}
		return false
	}

	const inBed = (p) =>
		p.y < solid.height &&
		Math.abs(p.x - home.x) < solid.halfX + T.radius + 0.05 &&
		Math.abs(p.z - home.z) < solid.halfZ + T.radius + 0.05

	function goHome(dt) {
		route ??= pursuit(home, walls(), snapperRadius, navigation)
		const goal = route(me, home) ?? home
		const dx = goal.x - me.x
		const dz = goal.z - me.z
		const l = Math.hypot(dx, dz)
		const step = Math.min(l, (carrying ? D.slink : D.trot) * dt)
		if (l > 1e-6) {
			me.x += (dx / l) * step
			me.z += (dz / l) * step
			me.yaw += wrap(Math.atan2(dx, dz) - me.yaw) * (1 - Math.exp(-9 * dt))
		}
		me.stride += (step * Math.PI) / 1.15
		if (Math.hypot(home.x - me.x, home.z - me.z) > 0.05) return
		route = null
		carrying = false
		me.stride = 0
		become('doze')
	}

	function live(dt, player) {
		t += dt
		age += dt
		if (mode === 'wake') {
			const turn = wrap(Math.atan2(player.x - me.x, player.z - me.z) - me.yaw)
			me.yaw += turn * (1 - Math.exp(-9 * dt))
			if (age >= D.wake) hunt(player)
		} else if (mode === 'hunt') {
			prey.x = player.x
			prey.z = player.z
			const charging = hunter.attackAt !== null
			if (charging) steer(dt)
			const bitten = pack.step(t, dt)
			Object.assign(me, { x: hunter.x, z: hunter.z, yaw: hunter.yaw, stride: hunter.stride })
			if (mode !== 'hunt') return
			if (bitten) {
				bump(player)
				become('shake')
			} else if (charging && hunter.attackAt === null) become('shake')
			else if (!charging && (age > D.patience || player.y - ground > 1.7 || !supported(player)))
				become('shake')
		} else if (mode === 'shake') {
			if (age >= D.shake) become('home')
		} else if (mode === 'shame') {
			// First the hole, then you, then the paving.
			if (age > 1) {
				const turn = wrap(Math.atan2(player.x - me.x, player.z - me.z) - me.yaw)
				me.yaw += turn * (1 - Math.exp(-5 * dt))
			}
			if (age >= D.shame) become('home')
		} else if (mode === 'home') goHome(dt)
		else {
			me.yaw += wrap(rest - me.yaw) * (1 - Math.exp(-4 * dt))
			if (mode === 'peek' && age >= D.peek) become('doze')
		}
	}

	function draw() {
		const base = snapperPose({ stride: me.stride, attackAt: null, downAt: null, hurt: false }, t)
		let pose
		if (mode === 'hunt') pose = recoil(snapperPose(hunter, t), hunter, t)
		else if (mode === 'shame')
			// Held at the worst moment of a bad landing.
			pose = { ...base, skid: 0.3, whip: { ...still, bend: 0.35 * ease(age, 1, 1.6) } }
		else {
			const whip = { ...still }
			if (mode === 'doze') {
				whip.bend = 0.72 + 0.1 * Math.sin(t * 1.5)
				whip.wince = 1
			} else if (mode === 'peek') {
				const open = ease(age, 0, 0.15) * (1 - ease(age, D.peek - 0.3, D.peek))
				whip.bend = 0.72 + 0.2 * open
				whip.wince = 1 - 0.6 * open
			} else if (mode === 'wake') {
				whip.bend =
					0.72 * (1 - ease(age, 0, 0.18)) - 0.5 * Math.sin(Math.PI * clamp(age / 0.4, 0, 1))
				whip.daze = 1 - ease(age, 0.35, D.wake)
			} else if (mode === 'shake') {
				const left = 1 - age / D.shake
				whip.late = 0.7 * left * Math.sin(age * 24)
				whip.askew = 0.5 * left * Math.sin(age * 24)
				whip.wince = ease(age, 0, 0.1) * (1 - ease(age, 0.5, 0.7))
				whip.daze = ease(age, 0.5, 0.7) * left
			} else if (carrying) whip.bend = 0.5
			pose = { ...base, whip }
		}
		root.position.set(me.x, ground, me.z)
		root.rotation.y = me.yaw
		figure.draw(pose, t)

		keepsake.visible = root.visible && (carrying || yard.opened())
		if (carrying) {
			keepsake.position.set(
				me.x + Math.sin(me.yaw) * 0.62,
				ground + (mode === 'shame' ? 0.86 : 0.74),
				me.z + Math.cos(me.yaw) * 0.62,
			)
			keepsake.rotation.set(0, me.yaw, 0.12)
		} else {
			keepsake.position.set(home.x + 0.45, ground + 0.1, home.z + 1.05)
			keepsake.rotation.set(0, 0.5, 0)
		}
	}

	function tumble(dt) {
		if (fallen < 0) return
		fallen += dt
		const gone = 1 - ease(fallen, 1.1, 1.5)
		for (const [i, { mesh, across, up }] of rubble.entries()) {
			const fall = up + (1.2 + 0.3 * (i % 3)) * fallen - 7 * fallen * fallen
			const inwards = Math.min(1.9, (2 + 0.5 * (i % 4)) * fallen)
			mesh.position.set(
				door.x - out.x * inwards + out.z * across,
				ground + Math.max(0.1, fall),
				door.z - out.z * inwards - out.x * across,
			)
			const spin = Math.min(fallen, 0.7)
			mesh.rotation.set(spin * (3 + i), i, spin * (5 - i))
			mesh.scale.setScalar(Math.max(0.001, gone))
			mesh.visible = gone > 0
		}
		if (gone <= 0) fallen = -1
	}

	signal.addEventListener(
		'abort',
		() => {
			figure.dispose()
			keepsake.removeFromParent()
			for (const { mesh } of rubble) mesh.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
		{ once: true },
	)

	const step = (dt, sim) => {
		const { player } = sim
		const resting = mode === 'doze' || mode === 'peek'
		if (struckBy(sim.balls, dt) && resting) become(yard.opened() ? 'peek' : 'wake')
		// The rules he charges by want small, even steps.
		for (let left = dt; left > 1e-6; left -= 1 / 120) live(Math.min(left, 1 / 120), player)
		// Anyone standing in his bed when he lies down may step out of it before he turns solid.
		if (mode !== 'doze' && mode !== 'peek') solid.x = 1e6
		else if (solid.x !== home.x && !inBed(player)) solid.x = home.x
		draw()
		tumble(dt)
	}
	return {
		arrive() {
			root.visible = true
			draw()
		},
		step,
		state: () => ({ mode, x: me.x, z: me.z }),
	}
}
