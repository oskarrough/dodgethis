import { wrap } from './motion.js'

// He meant it for you, and a pot had it. What he does about that, in seconds after the bill lands. The
// rules read only these times and where he looks; how he looks is in heron-sulk-pose.js.
export const SULK = {
	step: 1, // his bill is free, and off he goes round the pieces
	pace: 7, // m/s
	near: 1.65, // metres from them that he stops
	peer: 2, // the head goes down over them
	other: 2.75, // and tries the other eye
	turn: 3.4, // and comes up to you
	said: 4.7, // long enough for you to have understood him
	end: 5.4,
	hurry: 0.35, // m/s faster at you for every pot
	away: 1.2, // metres further off than you have been, and you are walking out on him
	snub: 0.55, // how long he takes to believe it
	slight: 0.6, // m/s faster at you for that
	encore: 6.1, // your own seconds of this after the last pot, before the replay
}

// Where you are from him, as a turn of his head in the world. He is not one to follow you about eagerly.
export function gazed(bird, player, dt) {
	const want = Math.atan2(player.x - bird.x, player.z - bird.z)
	if (bird.gaze === undefined) return want
	return bird.gaze + wrap(want - bird.gaze) * (1 - Math.exp(-7 * dt))
}
