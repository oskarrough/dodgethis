import T from '../tune.js'

// He strikes at himself perhaps three times a minute, and you can run up the bridge from Level 4 in the
// time between. So while you are about that court he gets his bill down to the water and waits, and as
// you come onto the bridge he strikes. You hear the slap on the way up, and he is upright again by the
// time you can see over the wall.
//
// It happens once each time you come. If he cannot be ready in time, he lets it go.

const { abs, hypot, min } = Math

// The bridge from Level 4 up to the Baths, in World metres. It runs due north.
const bridge = { x: -52.5, halfX: 1.7, foot: 51, sight: 41.5 } // `sight` is the first clear view of him
const about = 24 // metres from its foot, on Level 4's side
const wellAway = 30
const lead = 0.55 // seconds before you reach the foot; his bill is on the water 0.84 s after he starts

export function bridgeCue() {
	let armed = true
	let was = null
	return {
		rearm() {
			armed = true
		},
		// Null when it is no affair of his, 'poise' while he should be bent and waiting, or 'strike'.
		// `rising` is how long he takes from starting to strike until he stands upright.
		step({ x, z }, dt, rising) {
			const gap = hypot(x - bridge.x, z - bridge.foot)
			const before = was
			was = { gap, z }
			if (gap > wellAway) armed = true
			if (!armed || !before || gap > about || z < bridge.sight) return null
			const on = z < bridge.foot
			if (on && abs(x - bridge.x) > bridge.halfX) return null
			// A dash does not last, so it does not count.
			const closing = min(T.speed, (before.gap - gap) / dt)
			const climbing = min(T.speed, (before.z - z) / dt)
			if (on && (climbing <= 0 || (z - bridge.sight) / climbing < rising)) return null
			return on || (closing > 0 && climbing > 0 && gap / closing < lead) ? 'strike' : 'poise'
		},
		done() {
			armed = false
		},
	}
}
