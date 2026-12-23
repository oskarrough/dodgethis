import * as THREE from 'three'
import { room, sill, toRoom } from './workshop.js'
import { roomLight } from './workshop-light.js'
import { workbench } from './workshop-parts.js'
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
	const inside = light.add(root, still.finish())

	return {
		root,
		draw(t, dt, visitor) {
			if (!visitor) return
			const { x, z } = toRoom(visitor)
			// Through the door or the windows is the only way to see in.
			inside.visible = Math.hypot(x, z - room.north / 2) < 45
		},
		dispose() {
			root.removeFromParent()
			light.dispose()
		},
	}
}
