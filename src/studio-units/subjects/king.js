import * as THREE from 'three'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { createKingView } from '../../modes/campaign/creatures/king-view.js'
import { K, createKing, createKingRules } from '../../modes/campaign/creatures/king.js'
import { turnBetween } from '../../modes/campaign/creatures/motion.js'
import T from '../../modes/campaign/tune.js'

// The king (king-figure.js) on open paving, by the rules of his fight, kept step by step so that the
// scrubber can go anywhere in it. You are the ring on the floor. `king` is how he is when the clip opens.
// `throws` are when your ball leaves your hand, `calls` when you beckon for it, and `steps` when you step
// aside. `looks` is your yaw: he sits down facing the way you look. He `warns` you from the moment his
// place is fixed until he lands, for you can still step out as he drops.
const FRAME = 1 / 60
const PACE = 4.5 // how fast you walk, m/s
const SPEED = 20 // and throw
const lead = 0.3
const lying = { mode: 'down', y: K.lies, x: 0, z: 0 }
const worn = { mode: 'gloat', y: K.gloatAt, x: 0, z: 0, wears: true }
const above = { mode: 'come', y: K.above, x: 0, z: 0 }
const scenes = [
	{ id: 'snatch', name: 'Snatches your ball', end: 5.6, you: [0, 5], king: {}, throws: [0.8] },
	{ id: 'sit', name: 'Sits down', end: 4.4, you: [0, 0.5], king: above, steps: 1, warns: true },
	{
		id: 'throne',
		name: 'Takes his throne',
		end: 4.6,
		you: [0, 0.5],
		king: above,
		looks: Math.PI,
		warns: true,
	},
	{ id: 'yank', name: 'Dragged down', end: 5, you: [0, 4], king: worn, calls: 0.9 },
	{ id: 'snap', name: 'Loses a point', end: 3, you: [0, 3.5], king: lying, throws: [lead] },
	{
		id: 'bare',
		name: 'Loses his crown',
		end: 8,
		you: [0, 3.5],
		king: { ...lying, hits: 2 },
		throws: [lead],
	},
	{
		id: 'ride',
		name: 'Carries you',
		end: 9,
		you: [0, 1],
		king: { mode: 'climb', y: K.lies, x: 0, z: 0, hits: 3, yaw: Math.PI },
	},
]
// What he does, as the scrubber marks it.
const marks = { snatch: 'catch', yank: 'catch', bump: 'knock', flop: 'knock' }

function record(scene) {
	const [x, z] = scene.you
	const you = { x, y: 0, z, yaw: scene.looks ?? 0, pitch: 0, vx: 0, vy: 0, vz: 0, grounded: true }
	const { wears, ...opening } = scene.king
	const king = Object.assign(createKing({ x: 0, z: 0 }), opening)
	Object.assign(king, { fromY: king.y, homeX: x, homeZ: z })
	const balls = []
	const markers = []
	let t = 0
	let sat = false
	let home = Infinity // when you have your ball again
	const release = (at) => {
		const ball = { id: 1, owner: 'you', gone: false, bounced: false, releasedAt: t, ...at }
		balls.splice(0, 1, ball)
		return ball
	}
	const near = (at, r) => Math.hypot(at.x - you.x, at.z - you.z) < r
	const rules = createKingRules(king, {
		player: you,
		balls,
		clear() {},
		touches: near,
		emit: (_, { act }) => marks[act] && markers.push({ t, kind: marks[act] }),
		win() {},
		land: (at) => ({ x: at.x, y: 0, z: at.z }),
		floor: () => true,
		stone: (_at, _r, bed = 0) => bed,
	})
	if (wears) king.ball = release({ x: 0, y: king.y, z: 0, vx: 0, vy: 0, vz: 0 }).id

	function throwBall() {
		const [dx, dy, dz] = [king.x - you.x, king.y - 1.3, king.z - you.z]
		const k = SPEED / Math.hypot(dx, dy, dz)
		release({ x: you.x, y: 1.3, z: you.z, vx: dx * k, vy: dy * k, vz: dz * k })
		markers.push({ t, kind: 'throw' })
	}
	function fly(ball) {
		ball.x += ball.vx * FRAME
		ball.y += ball.vy * FRAME
		ball.z += ball.vz * FRAME
		if (ball.bounced) ball.vy -= 9.8 * FRAME
		if (ball.y < T.ballRadius) {
			ball.y = T.ballRadius
			ball.vy *= -0.4
			ball.vx *= 0.7
			ball.vz *= 0.7
		}
		if (king.mode !== 'down' || ball.bounced) return
		if (Math.hypot(ball.x - king.x, ball.y - king.y, ball.z - king.z) > 0.95) return
		markers.push({ t, kind: 'pop' })
		Object.assign(ball, { bounced: true, vx: 1.5, vy: 3, vz: 3 })
		home = t + 0.8
		rules.hit(t)
	}

	const frames = []
	const keep = () => {
		const [ball] = balls
		const loose = ball && !ball.gone && king.ball === null
		frames.push({
			king: { ...king },
			you: { x: you.x, y: you.y, z: you.z },
			ball: loose ? { x: ball.x, y: ball.y, z: ball.z } : null,
		})
	}
	const from = (at) => t >= at && t - FRAME < at
	let warned = null
	keep()
	while (frames.length <= scene.end * 60) {
		t = frames.length * FRAME
		if (scene.throws?.some(from)) throwBall()
		if (from(scene.calls)) rules.tug(t)
		if (from(scene.calls + K.beat)) {
			rules.called(t)
			balls[0].gone = true
		}
		// Once he has fixed his place you have a moment to leave it.
		if (scene.steps && king.mode === 'wiggle' && t - king.since > 0.5 && you.x < 2)
			you.x += PACE * FRAME
		if (king.mode === 'ride') {
			you.yaw = 0.9 * Math.sin(t * 0.9)
			you.pitch = 0.35 * Math.sin(t * 0.7)
		}
		if (t >= home) balls[0].gone = true
		for (const ball of balls) if (!ball.gone && king.ball === null) fly(ball)
		// Your round is over when he sits on you.
		if (!sat && rules.step(t, FRAME, {})?.sat) {
			sat = true
			markers.push({ t, kind: 'knock' })
		}
		if (king.mode === 'wiggle') warned ??= [t, t]
		if (king.mode === 'drop') warned[1] = t + FRAME
		keep()
	}
	return { frames, markers, warns: scene.warns ? warned : undefined }
}

function studioKing() {
	const played = {}
	const sceneOf = (id) => (played[id] ??= record(scenes.find((s) => s.id === id)))
	return {
		id: 'king',
		name: 'King',
		group: 'world',
		actions: scenes.map(({ id, name, end }) => ({
			id,
			name,
			end,
			get markers() {
				return sceneOf(id).markers
			},
			get warns() {
				return sceneOf(id).warns
			},
		})),
		follow: new THREE.Vector3(4.4, 4, 4.4),
		build(holder) {
			const owned = []
			const own = (thing) => (owned.push(thing), thing)
			const add = (geometry, role) => {
				const mesh = new THREE.Mesh(own(geometry), own(makeStyleMaterial(role, { flat: true })))
				holder.add(mesh)
				return mesh
			}
			// The joints of the paving show how fast he goes.
			const WIDE = 60
			add(new THREE.BoxGeometry(WIDE, 0.1, WIDE), 'hole').position.y = -0.05
			for (let i = 1 - WIDE / 2; i < WIDE / 2; i += 1.5) {
				add(new THREE.BoxGeometry(0.03, 0.012, WIDE), 'scenery').position.x = i
				add(new THREE.BoxGeometry(WIDE, 0.012, 0.03), 'scenery').position.z = i
			}
			const ring = add(new THREE.RingGeometry(0.3, 0.45, 32).rotateX(-Math.PI / 2), 'cream')
			const ball = add(new THREE.SphereGeometry(T.ballRadius, 20, 14), 'ammo')
			const jewel = new THREE.Mesh(ball.geometry, ball.material)
			const view = createKingView(holder, own, jewel)
			const seen = { center: new THREE.Vector3(), yaw: 0.35, pitch: 0.16 }
			const now = {}
			function at(action, t) {
				const { frames } = sceneOf(action)
				const i = Math.min(frames.length - 1, Math.max(0, Math.floor(t / FRAME + 1e-6)))
				const [a, b] = [frames[i], frames[Math.min(frames.length - 1, i + 1)]]
				const k = THREE.MathUtils.clamp(t / FRAME - i, 0, 1)
				const mix = (p, q) => ({
					x: p.x + (q.x - p.x) * k,
					y: p.y + (q.y - p.y) * k,
					z: p.z + (q.z - p.z) * k,
				})
				now.king = {
					...a.king,
					...mix(a.king, b.king),
					yaw: turnBetween(a.king.yaw, b.king.yaw, k),
				}
				now.you = mix(a.you, b.you)
				now.ball = a.ball && b.ball ? mix(a.ball, b.ball) : a.ball
				return now
			}
			return {
				follow(t, action) {
					const { frames } = sceneOf(action)
					seen.center.set(0, 0, 0)
					for (let i = -5; i <= 5; i++) {
						const f = Math.round((t + i / 12) / FRAME)
						const { king } = frames[THREE.MathUtils.clamp(f, 0, frames.length - 1)]
						seen.center.x += king.x / 11
						seen.center.y += king.y / 11
						seen.center.z += king.z / 11
					}
					return seen
				},
				draw(t, action) {
					const { king, you, ball: loose } = at(action, t)
					view.draw({ king, t })
					ring.position.set(you.x, you.y + 0.02, you.z)
					ball.visible = !!loose
					if (loose) ball.position.copy(loose)
				},
				dispose() {
					view.dispose()
					for (const thing of owned) thing.dispose()
				},
			}
		},
	}
}

export const after = 'alfil'
export const subjects = [studioKing()]
