import T from './tune.js'

// Jump again as you land and you keep your stride and gain
// a little on it. The first jump of a run is the usual one, so no gap gets easier without a run-up.
// Everything it remembers lives on the player, so a checkpoint or a rewind brings the rhythm back too:
// `hop` is the extra speed in m/s, `rhythm` the seconds on your feet in which the next jump still counts,
// `cue` the seconds an early press keeps, and `cued` says that such a press launched this jump.

export function createHop() {
	const { nudge, cap, rhythm, early, bleed } = T.hop
	// How fast you already go the way you push.
	const along = (p, mx, mz) => {
		const push = Math.hypot(mx, mz)
		return push > 0.01 ? (p.vx * mx + p.vz * mz) / push : 0
	}
	return {
		start: { hop: 0, rhythm: 0, cue: 0, cued: false },
		// Before the feet push. True when you leave the ground now.
		step(p, mx, mz, press, dt) {
			if (!p.grounded) {
				if (press) p.cued = false
				p.cue = press ? early : Math.max(0, p.cue - dt)
			} else {
				p.rhythm = Math.max(0, p.rhythm - dt)
				if (!p.rhythm) p.hop = Math.max(0, p.hop - bleed * dt)
			}
			// Let go, turn back or run into a wall and it's gone. On glaze the glide itself decides.
			const pace = along(p, mx, mz)
			if (pace <= 0 && p.footing !== 'glaze') p.hop = 0
			if (!p.grounded || !(press || p.cue > 0)) return false
			const kept = Math.min(p.hop, Math.max(0, pace - T.speed))
			const running = pace > 0.8 * T.speed
			p.hop = running ? Math.min(cap, kept + (p.rhythm > 0 ? nudge : 0)) : 0
			p.cued = !press
			p.cue = 0
			p.rhythm = rhythm
			return true
		},
	}
}
