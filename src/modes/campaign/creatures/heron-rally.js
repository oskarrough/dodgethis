import * as THREE from 'three'
import { createHerons, heronPose } from './heron.js'
import { heronFigure } from './heron-figure.js'
import { aimed, blend } from './vain-heron-poses.js'

// Until you have beaten Heltborg, the Heron's fight announces itself. As he comes to his post the rest of the
// flock flies in behind him, each to the spot where the fight will have it. Then all of them throw up their
// wings and call at once, and the fight begins. It plays in the World, before the fight's clock starts.
//
// Hook: `const rally = heronRally(walk, offset, signal)`, then `rally.draw(t)` with `t` seconds since he came to
// his post, less than 0 while he is still on his way, and `rally.hide()`. `hailing(pose, t)` is the call itself.

const { smoothstep: ease } = THREE.MathUtils
export const RALLY = { flight: 0.6, call: 0.14, time: 0.95 }

export function hailing(pose, t) {
	const k = ease(t, 0.04, 0.24) * (1 - ease(t, 0.72, RALLY.time))
	if (k <= 0) return pose
	const head = { x: 0.04, y: 3.05, z: 0.36 }
	return { ...blend(pose, { ...pose, head, tip: aimed(head, -0.6) }, k), hail: k }
}

export function heronRally(scene, offset, signal) {
	let flock = null
	const birds = createHerons().filter((bird) => bird.enterAt === 0)
	function build() {
		flock = birds.slice(1).map((bird, i) => {
			const figure = heronFigure(i + 1)
			figure.root.position.set(bird.x, bird.y, bird.z).add(offset)
			figure.root.rotation.y = bird.yaw
			figure.root.visible = false
			scene.add(figure.root)
			return { figure, bird, late: 0.09 * i }
		})
		signal.addEventListener('abort', () => flock.forEach(({ figure }) => figure.dispose()), {
			once: true,
		})
	}
	return {
		draw(t) {
			if (!flock) build()
			for (const { figure, bird, late } of flock) {
				// He leaves a fight by flying up and back. Run the other way, that is how he comes.
				const left = late - 0.18 - t
				figure.root.visible = left < RALLY.flight
				if (!figure.root.visible) continue
				const pose = heronPose(bird, 0)
				if (left > 0) figure.draw({ ...pose, deathAge: 0.8 * (left / RALLY.flight) }, 0)
				else figure.draw(hailing(pose, t - 0.5 * late), 0)
			}
		},
		hide() {
			for (const { figure } of flock ?? []) figure.root.visible = false
		},
	}
}
