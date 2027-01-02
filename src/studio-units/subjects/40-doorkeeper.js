import * as THREE from 'three'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { lodgeSpots } from '../../modes/campaign/courts/doorkeeper-lodge.js'
import { doorkeeper } from '../../modes/campaign/creatures/doorkeeper.js'
import T from '../../modes/campaign/tune.js'

// The doorkeeper and his three little ones (doorkeeper-figure.js), by the rules they have in the World, without the
// lodge round them. `from` is how long they have been at it when the clip opens, `you` where you stand, `feeds`
// when your ball comes to his lips and `calls` when you beckon for it.
const { keeper: slab, little, exit } = lodgeSpots
const bed = little[1]
const before = { x: slab.x + 3.2, y: slab.y, z: slab.z }
const scenes = [
	{ id: 'try', name: 'Tries the door', from: 1, end: 4.8, you: before },
	{ id: 'ask', name: 'Wants your ball', from: 6, end: 3.6, you: before, holds: true },
	{
		id: 'gulp',
		name: 'Swallows it',
		from: 6,
		end: 5,
		you: before,
		feeds: 0.8,
		marks: [{ t: 0.8, kind: 'catch' }],
	},
	{
		id: 'steal',
		name: 'A little one steals it',
		from: 1.5,
		end: 7.6,
		you: { x: bed.x + 2.5, y: exit.floor, z: bed.z },
		holds: true,
		calls: [3.6, 5.8],
		marks: [{ t: 5.8, kind: 'pop' }], // he comes out like a cork
		aside: 1.3, // you go this far along the wall before the last call
	},
]
const FRAME = 1 / 60

function studioDoorkeeper() {
	return {
		id: 'doorkeeper',
		name: 'Doorkeeper',
		group: 'world',
		actions: scenes.map(({ id, name, end, marks = [] }) => ({ id, name, end, markers: marks })),
		follow: new THREE.Vector3(1.3, 1.3, 1.3),
		build(holder) {
			const world = new THREE.Group()
			holder.add(world)
			const ballShape = new THREE.SphereGeometry(T.ballRadius, 24, 16)
			const ballColor = makeStyleMaterial('yours')
			const shownBall = new THREE.Mesh(ballShape, ballColor)
			holder.add(shownBall)
			const seen = { center: new THREE.Vector3(0, 0.45, 0), yaw: Math.PI / 2, pitch: 0.2 }
			let scene, frame, leaving, keeper, sim, middle
			function begin(next) {
				leaving?.abort()
				leaving = new AbortController()
				scene = next
				frame = 0
				middle = next.id === 'steal' ? bed : slab
				world.position.set(-middle.x, -middle.y, -middle.z)
				const ball = { id: 1, owner: 'you', gone: false, ...next.you, vx: 0, vy: 0, vz: 0 }
				const player = {
					...next.you,
					yaw: Math.PI / 2,
					held: next.holds ? 1 : null,
					grounded: true,
				}
				sim = {
					t: 0,
					player,
					balls: [ball],
					hand: () => ({ x: player.x, y: player.y + 1.2, z: player.z }),
					callHome: () => (player.held = 1),
				}
				// Until it is thrown it is out of everybody's reach.
				if (!next.holds) ball.y = -50
				keeper = doorkeeper(world, lodgeSpots, leaving.signal)
				for (const one of world.children)
					one.visible = one.name === (next.id === 'steal' ? 'doorkeeper-little' : 'doorkeeper')
			}
			function step() {
				const { player, balls } = sim
				const [ball] = balls
				const at = frame * FRAME - scene.from
				const now = (moment) => at >= moment && at - FRAME < moment
				sim.t += FRAME
				if (now(scene.feeds)) Object.assign(ball, { x: slab.x + 0.1, y: slab.y + 0.95, z: slab.z })
				if (scene.calls) {
					const [first, last] = scene.calls
					if (now(first) || now(last)) keeper.call(player)
					const k = THREE.MathUtils.smoothstep(at, last - 1, last - 0.1)
					player.z = scene.you.z + scene.aside * k
				}
				if (ball.gravity) {
					ball.vy -= ball.gravity * FRAME
					for (const axis of ['x', 'y', 'z']) ball[axis] += ball[`v${axis}`] * FRAME
				}
				keeper(FRAME, sim)
				keeper.ball(sim)
			}
			return {
				follow: () => seen,
				// What they do follows from what they did, so going back plays it again from the start.
				draw(t, action) {
					const next = scenes.find(({ id }) => id === action)
					const at = Math.round((next.from + t) / FRAME)
					if (next !== scene || at < frame) begin(next)
					for (; frame < at; frame++) step()
					const [ball] = sim.balls
					shownBall.position.copy(ball).sub(middle)
					shownBall.visible = sim.player.held === null && shownBall.position.length() < 2.4
				},
				dispose() {
					leaving?.abort()
					ballShape.dispose()
					ballColor.dispose()
				},
			}
		},
	}
}

export const subjects = [studioDoorkeeper()]
