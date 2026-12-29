import * as THREE from 'three'
import { makeStyleMaterial } from '../core/stylepass.js'
import { affronted, recoil } from '../modes/campaign/creatures/blow.js'
import { weighed as weighedHeron } from '../modes/campaign/creatures/heron-weight.js'
import { createHeron, heronPose, stepHerons } from '../modes/campaign/creatures/heron.js'
import { heronFigure } from '../modes/campaign/creatures/heron-figure.js'
import { between } from '../modes/campaign/creatures/motion.js'
import { createSnappers, snapperPose } from '../modes/campaign/creatures/snapper.js'
import { snapperFigure } from '../modes/campaign/creatures/snapper-figure.js'
import { weighed } from '../modes/campaign/creatures/snapper-weight.js'
import { facing } from '../modes/campaign/creatures/weight.js'

// A creature hunting on open ground by the rules it fights with, kept step by step so that the
// scrubber can go anywhere in it. You are the ring on the floor. Each scene sends the ring to the
// next of its `spots` as the creature lets go its attack, as you would step aside.
const FRAME = 1 / 60
const PACE = 7 // how fast the ring slips aside, m/s

const scenes = [
	{
		id: 'hunt',
		name: 'Hunts you',
		end: 4.6,
		from: [-5.5, 0],
		spots: [
			[0, 0],
			[-0.2, 1.7],
			[-1.4, 0],
		],
	},
	{
		id: 'turn',
		name: 'Turns round',
		end: 2.9,
		still: 0.4, // a beat with his back to you
		from: [0, 0],
		faces: -1.57,
		spots: [
			[4.6, 0.6],
			[4, 2.4],
		],
	},
	// He keeps his distance, and you walk round him.
	{ id: 'wait', name: 'Waits for you', end: 5, from: [0, 0], waits: true, spots: [[2.2, 0]] },
]

// `start(scene, you, tell)` gives the creature and its rules; `letGo` is how long into its attack it
// can no longer change its mind.
function record(scene, { start, letGo }) {
	const you = { x: scene.spots[0][0], y: 0, z: scene.spots[0][1] }
	const markers = []
	let t = 0
	const { me, step } = start(scene, you, (kind) => markers.push({ t, kind }))
	const frames = [{ me: { ...me }, you: { ...you } }]
	let spot = 0
	let attack = null
	while (frames.length <= scene.end * 60) {
		t += FRAME
		if (scene.waits) {
			// Still for a breath, then half round him and still again.
			const a = 2.6 * THREE.MathUtils.smoothstep(t, 1.4, 3.4)
			you.x = 2.2 * Math.cos(a)
			you.z = 2.2 * Math.sin(a)
		} else if (me.attackAt !== null && me.attackAt !== attack && t - me.attackAt > letGo) {
			attack = me.attackAt
			spot = Math.min(spot + 1, scene.spots.length - 1)
		}
		if (!scene.waits) {
			const [x, z] = scene.spots[spot]
			const far = Math.hypot(x - you.x, z - you.z)
			const k = far ? Math.min(1, (PACE * FRAME) / far) : 0
			you.x += (x - you.x) * k
			you.z += (z - you.z) * k
		}
		if (t > (scene.still ?? 0)) step(t, FRAME)
		frames.push({ me: { ...me }, you: { ...you } })
	}
	return { frames, markers }
}

const nothing = () => {}

const hunters = {
	snapper: {
		letGo: 0.3,
		room: new THREE.Vector3(3.4, 2.4, 3.4),
		start({ from: [x, z], faces, waits }, you, tell) {
			const { snappers, step } = createSnappers([{ x, z }], you, [], [], {
				emit: (kind) => kind === 'ratchet' && tell('crack'),
				miss: () => tell('knock'),
				touches: () => null,
				supported: () => true,
				struck: nothing,
				navigation: { sweepObstacles: () => null },
			})
			const [me] = snappers
			if (faces !== undefined) me.yaw = faces
			if (waits) me.readyAt = Infinity
			return { me, step }
		},
		figure: () => snapperFigure(0),
		draw(figure, me, t) {
			figure.root.rotation.y = facing(me)
			figure.draw(weighed(recoil(snapperPose(me, t), me, t), me, t), t)
		},
	},
	heron: {
		letGo: 0.6,
		room: new THREE.Vector3(6.4, 3.8, 4),
		start({ from: [x, z], faces, waits }, you, tell) {
			const me = createHeron(x, z, 0, null, 0)
			me.yaw = faces ?? Math.atan2(you.x - x, you.z - z)
			if (waits) me.readyAt = Infinity
			const env = {
				blocked: () => false,
				walkBlocked: () => false,
				supported: () => true,
				touches: () => false,
				emit: (kind) => tell(kind === 'coil' ? 'crack' : 'knock'),
				miss: nothing,
				chase: (_, player) => player,
				spear: nothing,
			}
			return { me, step: (t, dt) => stepHerons([me], t, dt, you, env) }
		},
		figure: () => heronFigure(0),
		draw(figure, me, t, take) {
			const pose = affronted(heronPose(me, t), me, t)
			figure.root.rotation.y = take === 'now' ? me.yaw : facing(me, pose.coil)
			figure.draw(take === 'now' ? pose : weighedHeron(pose, me, t), t, me.hurt)
		},
	},
}

// `takes` are the ways of moving to choose between, the one the game uses last (index.js, `takes`).
export function hunting(of, name, takes) {
	const hunter = hunters[of]
	const played = {}
	const sceneOf = (id) =>
		(played[id] ??= record(
			scenes.find((s) => s.id === id),
			hunter,
		))
	return {
		id: `${of}-hunt`,
		of,
		scene: 'Hunting',
		name,
		group: 'world',
		takes,
		get actions() {
			return scenes.map(({ id, name, end }) => ({
				id,
				name,
				end,
				get markers() {
					return sceneOf(id).markers
				},
			}))
		},
		follow: hunter.room,
		build(holder) {
			const figure = hunter.figure()
			const owned = []
			const add = (geometry, role) => {
				const material = makeStyleMaterial(role, { flat: true })
				owned.push(geometry, material)
				const mesh = new THREE.Mesh(geometry, material)
				holder.add(mesh)
				return mesh
			}
			// The joints of the paving show how fast he goes.
			const [w, d] = [22, 14]
			add(new THREE.BoxGeometry(w, 0.1, d), 'hole').position.y = -0.05
			for (let x = 1 - w / 2; x < w / 2; x++)
				add(new THREE.BoxGeometry(0.03, 0.012, d), 'scenery').position.x = x
			for (let z = 1 - d / 2; z < d / 2; z++)
				add(new THREE.BoxGeometry(w, 0.012, 0.03), 'scenery').position.z = z
			const ring = add(new THREE.RingGeometry(0.3, 0.45, 32).rotateX(-Math.PI / 2), 'cream')
			ring.position.y = 0.02
			holder.add(figure.root)
			const seen = { center: new THREE.Vector3(), yaw: 0.6, pitch: 0.24 }
			const at = (action, t, key) => {
				const { frames } = sceneOf(action)
				const i = Math.min(frames.length - 1, Math.max(0, Math.floor(t / FRAME + 1e-6)))
				const next = frames[Math.min(frames.length - 1, i + 1)]
				return between(frames[i][key], next[key], THREE.MathUtils.clamp(t / FRAME - i, 0, 1))
			}
			return {
				follow(t, action) {
					seen.center.set(0, 0.9, 0)
					for (let i = -5; i <= 5; i++) {
						const { x, z } = at(action, Math.max(0, t + i / 12), 'me')
						seen.center.x += x / 11
						seen.center.z += z / 11
					}
					return seen
				},
				draw(t, action, take) {
					const me = at(action, t, 'me')
					const you = at(action, t, 'you')
					ring.position.x = you.x
					ring.position.z = you.z
					figure.root.position.set(me.x, 0, me.z)
					hunter.draw(figure, me, t, take)
				},
				dispose() {
					figure.dispose()
					for (const thing of owned) thing.dispose()
				},
			}
		},
	}
}
