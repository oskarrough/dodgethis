import { bump, ease, easeOver } from './motion.js'

export const YAWN = { shut: 2.35, over: 4.1 }

// How far his jaw is down, and his head up, so many seconds into a yawn.
export const gapeAt = (t) =>
	ease((t - 0.45) / 1.1) * (1 - ease((t - YAWN.shut) / 0.42)) +
	0.1 * bump((t - 2.95) / 0.28) +
	0.07 * bump((t - 3.3) / 0.26)
const liftAt = (t) => easeOver(t, 0, 0.85) * (1 - easeOver(t, 3.05, 1))

export function momoPose(
	t,
	{ yawn = null, aside = 1, toward = 0, noticed = 0, asleep = -1, struck = Infinity },
) {
	const age = yawn ?? -1
	const gape = yawn === null ? 0 : gapeAt(yawn)
	let lift = yawn === null ? 0 : liftAt(yawn)
	let open = noticed > 0.35 && yawn === null ? 0.6 : 0 // one eye, to see who it is
	let both = 0
	let laid = gape
	// Once you are asleep he can have a proper look at you.
	if (asleep > 0) {
		const looks = ease((asleep - 2.6) / 0.9) * (1 - ease((asleep - 7.4) / 1.1))
		lift = 0.85 * looks
		both = 0.95 * looks
		open = 0
		laid = -0.25 * looks
	} else if (yawn !== null) both = 0.5 * bump(age / 0.8) + 0.45 * bump((age - 2.8) / 0.9)
	if (struck < 2.2) open = 1 - ease((struck - 1.6) / 0.5)
	// A yawn goes politely to one side, where you see all of it.
	const over =
		yawn === null ? 0 : 0.62 * aside * easeOver(yawn, 0.2, 0.9) * (1 - easeOver(yawn, 2.9, 0.9))
	const flick =
		bump((noticed - 0.15) / 0.3) +
		bump(((t + 1.7) % 7.3) / 0.22) +
		bump((struck - 0.05) / 0.3) +
		bump((asleep - 4.4) / 0.28)
	return {
		lift: lift + 0.12 * bump(struck / 0.5),
		gape,
		turn: toward * Math.max(lift, 0.25 * open) + over,
		lids: [1 - Math.max(open, both), 1 - both],
		ears: laid,
		flick,
		breath: Math.sin(t * 1.5) + 1.6 * gape,
		curl: ease((gape - 0.55) / 0.4),
		shake: gape > 0.93 ? 0.012 * Math.sin(t * 46) : 0,
	}
}
