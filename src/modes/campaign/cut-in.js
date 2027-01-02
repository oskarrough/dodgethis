import T from './tune.js'

// On trial at `/play?level=5&cutin`: during the replay of a loss, F puts you back in your own
// shoes at the moment on screen, for practice. These are the fight's own checkpoints, a few to every
// second of world time, taken only on that link.
export function createMoments() {
	let moments = []
	return {
		clear() {
			moments = []
		},
		due: (t) => !moments.length || t - moments.at(-1).sim.t >= T.cutIn.every,
		add(moment) {
			moments.push(moment)
			if (moments.length > T.cutIn.most) moments.shift()
		},
		// The last one no later than `t`. What came after it belongs to the attempt you left.
		returnTo(t) {
			while (moments.length > 1 && moments.at(-1).sim.t > t) moments.pop()
			return moments.at(-1)
		},
	}
}

// A press comes a little after the thought. While the film runs you get the ball that hit you, far
// enough out to do something about it; once it is over, the moments that led up to it,
// though never the whole of a short fight.
export function cutInTime(shown, endedAt, filmOver) {
	return filmOver
		? endedAt - Math.min(T.cutIn.back, endedAt / 2)
		: Math.min(shown, endedAt - T.cutIn.lead)
}
