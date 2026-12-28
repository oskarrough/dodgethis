import { catalogue } from '../catalogue.js'

// What every World door onto a numbered level shares: it starts the encounter under the level's own
// number, and a win is written down under its island's name. `back(won)` is where you stand again.
export function levelRound(level, { cleared, memory, back }) {
	const id = `island-level-${level}`
	return (touch, leave) => {
		let won = false
		return {
			level,
			ownSky: true,
			touch,
			encounter: catalogue.get(level).encounter,
			tally(outcome, record) {
				won = outcome === 'won'
				if (!won) return
				cleared.add(id)
				memory?.remember({ cleared: [...cleared], at: back(won), ...record })
			},
			leave() {
				leave(back(won), won)
			},
		}
	}
}
