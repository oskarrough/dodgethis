import * as THREE from 'three'
import { room, sill, toRoom } from './workshop.js'
import { roomLight } from './workshop-light.js'
import { workbench } from './workshop-parts.js'
import { buildKiln } from './workshop-kiln.js'
import { birdShape, hangWoods, perches, plantTree } from './workshop-garden.js'
import { lineRoom } from './workshop-shell.js'

// The potter's workshop, seen from inside. Its clay shell is drawn with the rest of the World.
export function addWorkshop(parent, time) {
	const root = new THREE.Group()
	root.name = 'potter-workshop'
	root.position.set(sill.x, sill.y, sill.z)
	root.rotation.y = -Math.PI / 2
	parent.add(root)
	const light = roomLight(time)

	const still = workbench()
	lineRoom(still)
	buildKiln(still)
	plantTree(still)
	const inside = light.add(root, still.finish())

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
		draw(t, dt, visitor) {
			if (!visitor) return
			const { x, z } = toRoom(visitor)
			// Through the door or the windows is the only way to see in.
			inside.visible = Math.hypot(x, z - room.north / 2) < 45
			woods.cloth.visible = inside.visible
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
			woods.dispose()
		},
	}
}
