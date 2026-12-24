import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'
import { teaBowl } from '../creatures/tea-bowl.js'
import { ledge, room, sill, toRoom } from './workshop.js'
import { roomLight } from './workshop-light.js'
import { workbench } from './workshop-parts.js'
import { buildKiln } from './workshop-kiln.js'
import { birdShape, hangWoods, perches, plantClimber, plantTree } from './workshop-garden.js'
import { lineRoom } from './workshop-shell.js'
import { chimneySmoke } from './workshop-smoke.js'
import { layTrail } from './workshop-trail.js'
import { rattle } from './workshop-rattle.js'
import { furnish } from './workshop-furniture.js'
import { rollingChair } from './workshop-chair.js'
import { buildBench, turningWheel } from './workshop-wheel.js'

const drawUrl = '/sfx/kept/you.gust--upwards-003.ogg'

// The potter's workshop, seen from inside. Its clay shell is drawn with the rest of the World.
export function addWorkshop(parent, time, { chairSolids, draught }) {
	const root = new THREE.Group()
	root.name = 'potter-workshop'
	root.position.set(sill.x, sill.y, sill.z)
	root.rotation.y = -Math.PI / 2
	parent.add(root)
	const light = roomLight(time)

	const still = workbench()
	lineRoom(still)
	buildKiln(still)
	buildBench(still)
	furnish(still)
	plantTree(still)
	plantClimber(still)
	const whole = still.finish()
	const inside = light.add(root, whole)
	const shelves = rattle(root, light, whole, still.things)

	const wheel = turningWheel(root, light)
	const chair = rollingChair(root, light, chairSolids)
	const moving = [...wheel.pieces, ...chair.pieces]
	const smoke = chimneySmoke(root, light.shared)
	const trail = layTrail(root, light)
	let fed = draught.fed
	let fire = 0 // seconds of glow left
	const ear = { gain: 0, pan: 0 }

	const good = teaBowl() // the pale one, kept where the light is
	good.root.scale.setScalar(0.62)
	good.root.position.set(0.85, ledge.top + 0.07, -6.78)
	root.add(good.root)

	const woods = hangWoods(root, light.shared)
	const shape = birdShape()
	const birds = perches.map(({ at, turn }) => {
		const bird = light.add(root, shape, true)
		bird.position.set(...at)
		bird.rotation.y = turn
		return bird
	})

	return {
		root,
		// What calls you here is for the World. A Challenge keeps its own sky.
		beckon(on) {
			smoke.root.visible = on
			trail.show(on)
		},
		// A ball met something. If it was the wheel or the chair, they answer.
		tell(fact, balls) {
			if ((fact.kind !== 'wall' && fact.kind !== 'bounce') || !inside.visible) return
			const touch = toRoom(fact)
			const hard = fact.speed ?? 4
			if (wheel.hit(touch, hard, ear)) return
			const ball = balls.find((b) => b.id === fact.ball)
			if (!ball) return
			const after = { x: ball.vz, z: -ball.vx }
			if (chair.hit(touch, hard, after, fact.kind === 'wall', ear)) return
			if (touch.y > 0.05) shelves.hit(touch, hard, ear)
		},
		draw(t, dt = 0, visitor) {
			if (!visitor) return
			const { x, z } = toRoom(visitor)
			ear.gain = 1 / (1 + (Math.hypot(x, z + 3.5) / 5) ** 2)
			chair.step(dt, visitor, { x, z, vx: visitor.vz, vz: -visitor.vx })
			// Through the door or the windows is the only way to see in.
			inside.visible = Math.hypot(x, z - room.north / 2) < 45
			woods.cloth.visible = good.root.visible = inside.visible
			for (const piece of moving) piece.visible = inside.visible
			if (inside.visible) {
				wheel.draw(dt)
				shelves.draw(dt, { x, z })
			}
			shelves.show(inside.visible)
			if (draught.fed !== fed) {
				fed = draught.fed
				fire = 16
				playSample(drawUrl, { gain: 0.45, rate: 0.6, rateJitter: 0.06, spatial: ear })
			}
			fire = Math.max(0, fire - dt)
			// Up at once, then slowly down.
			const { embers } = light.shared
			const heat = Math.min(1, fire / 9) * (0.9 + 0.1 * Math.sin(t * 7.3) * Math.sin(t * 3.1))
			embers.value += (heat - embers.value) * (1 - Math.exp(-6 * dt))
			smoke.draw(t, dt, heat)
			trail.draw(t)
			for (const [i, bird] of birds.entries()) {
				const { at, turn } = perches[i]
				// Mostly they sit. Now and then one looks round, or hops.
				const beat = t * 0.37 + i * 0.45
				const hop = Math.max(0, 1 - (beat % 1) * 9)
				bird.visible = inside.visible
				bird.position.y = at[1] + 0.07 * Math.sin(Math.PI * hop)
				bird.rotation.y = turn + (Math.floor(beat) % 3 === 0 ? 0.7 : 0)
				bird.settle()
			}
		},
		dispose() {
			root.removeFromParent()
			light.dispose()
			for (const thing of good.owned) thing.dispose()
			woods.dispose()
			smoke.dispose()
			trail.dispose()
		},
	}
}
