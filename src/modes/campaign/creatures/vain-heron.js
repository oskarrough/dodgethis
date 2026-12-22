import { reflectIn } from '../courts/still-water.js'
import { createHeron, heronPose } from './heron.js'
import { heronFigure } from './heron-figure.js'

// The most frightening creature in the World, once you have beaten Heltborg, stands in the Baths'
// basin and bends down to look at himself. The one on the causeway is another bird.
//
// Hook: one entry in `ARRIVALS` (homecoming.js). `lent.pool` is the basin's `stillWater`.

// Where he settles, in World metres.
export const heronSpot = { x: -45.6, z: 26.25 }

// Feet planted, neck arched over and the long bill a hand's breadth above the water.
const standing = heronPose(createHeron(0, 0, 0), 0)
const bill = 1.65
const dip = 0.49 // radians the bill slopes down
const head = { x: 0, y: 0.92, z: 1.12 }
export const admiring = {
	...standing,
	coil: 1,
	lunge: 1,
	body: { x: 0, y: 1.36, z: -0.02 },
	head,
	tip: { x: 0, y: head.y - bill * Math.sin(dip), z: head.z + bill * Math.cos(dip) },
	arch: 0.5,
	// One eye to the water, on the side you come from after Heltborg.
	turn: 0.22,
	cock: -0.28,
}

export function heronAtWater(pool) {
	const figure = heronFigure()
	const clearReflection = reflectIn(pool, figure.root)
	return {
		root: figure.root,
		draw: (t) => figure.draw(admiring, t),
		dispose() {
			clearReflection()
			figure.dispose()
		},
	}
}

export function vainHeron(scene, home, rest, { pool }, signal) {
	const bird = heronAtWater(pool)
	const { root } = bird
	root.position.copy(home)
	root.rotation.y = rest
	root.visible = false
	scene.add(root)
	signal.addEventListener('abort', bird.dispose, { once: true })
	let t = 0
	return {
		arrive() {
			root.visible = true
			bird.draw(t)
		},
		step(dt) {
			t += dt
			bird.draw(t)
		},
		state: () => ({ mode: 'admire', x: home.x, z: home.z }),
	}
}
