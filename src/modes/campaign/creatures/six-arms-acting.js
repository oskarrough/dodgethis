import T from '../tune.js'
import { easeOver as ease } from './motion.js'
import { SMUG, tinajaAct } from './tinaja-acting.js'

// She feels what Tinaja feels, and her arms have their own part in it.
export const sixArmsAct = (scene) => ({ ...tinajaAct(scene), ...gestures(scene) })

// What her top arms are about: the throw, which nobody may miss, and the blow, which she denies.
function gestures({ t, windup, beat }) {
	if (beat?.hitAt !== undefined) {
		const age = t - beat.hitAt
		return { joy: ease(age, 0.18, 0.12) * (1 - ease(age, SMUG, 0.16)), wave: age }
	}
	if (windup > 0) return { windup: 1 - windup / T.windup }
	const since = (at) => (at === undefined ? Infinity : t - at)
	const thrown = since(beat?.spitAt)
	const hurt = since(beat?.crackAt)
	return {
		thrown: thrown < 0 || thrown > 1 ? 0 : 1 - ease(thrown, 0.2, 0.3),
		hurt: hurt < 0 || hurt > 1 ? 0 : ease(hurt, 0, 0.07) * (1 - ease(hurt, 0.42, 0.2)),
	}
}
