// How Botijo carries himself after a spit. It is beneath him to celebrate. His bail, which is loose in
// its lugs, has never understood this. `beat` is the one described in tinaja-acting.js, and any instant
// can be asked for in any order.
//
// Nothing moves until he has won, since until then he can still be hit. He never rolls round on his
// foot: that is Tinaja's.
const { sin, exp, abs, max, min, atan2, hypot, PI } = Math
const clamp = (x) => max(0, min(1, x))
const ease = (t, from, time) => {
	const k = clamp((t - from) / time)
	return k * k * (3 - 2 * k)
}
const rest = {
	bail: 0, // radians it has swung up and over, about the end that stays in its lug
	loose: 0, // 1 once the other end is out, and held back far enough to pass behind his mouth
	lean: 0, // radians over the edge of the foot
	toward: 0, // which edge: 0 is the front
	stretch: 0, // how much taller he makes himself
	land: 0, // 1 once he has dropped out of an unfinished hop
}

const HANG = 2.55 // where the hoop meets his shoulder, and can fall no further

// Seconds after the hit. The camera has turned to him by 0.6 at the latest. In an ordinary knockout
// the replay cuts in at about 1.18 and runs to about 1.58. So he leaves the bail hanging for as long
// as you are there to see it, and puts it right in the replay.
export const POP = 0.44
export const CLAP = 0.7
export const TOSS = 1.24
const THROWN = TOSS + 0.03
const CLICK = 1.45

function bailAt(age) {
	if (age < POP) return 0.03 * ease(age, 0.28, 0.1) * abs(sin(70 * (age - POP)))
	if (age < CLAP) {
		// It springs out, and gathers speed once it is over the top.
		const k = (age - POP) / (CLAP - POP)
		return HANG * (0.35 * k + 0.65 * k ** 3)
	}
	if (age < THROWN) return HANG - 0.35 * exp(-9 * (age - CLAP)) * abs(sin(14 * (age - CLAP)))
	if (age < CLICK) return HANG * (1 - (age - THROWN) / (CLICK - THROWN))
	return 0.12 * exp(-16 * (age - CLICK)) * abs(sin(32 * (age - CLICK)))
}

// He draws himself up as if it were nothing. One end of the bail springs out of its lug, and the whole
// hoop goes over his head and knocks against his shoulder, where it hangs like an earring. He keeps
// perfectly still. Much later, one sharp toss sends it back.
function pride(age) {
	const proud = ease(age, 0.1, 0.25)
	const back = 0.04 * proud
	const aside = 0.11 * sin(PI * clamp((age - TOSS) / 0.16))
	return {
		bail: bailAt(age),
		loose: ease(age, POP - 0.02, 0.05) * (1 - ease(age, CLICK - 0.04, 0.04)),
		lean: hypot(back, aside),
		toward: atan2(aside, -back),
		stretch: 0.06 * proud,
		land: ease(age, 0, 0.13),
	}
}

export const botijoAct = ({ t, beat }) => (beat?.hitAt === undefined ? rest : pride(t - beat.hitAt))
