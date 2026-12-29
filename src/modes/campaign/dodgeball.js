import fights from './dodgeball.json'

// Dodgeball (`/play?dodgeball=1` to 3): the campaign's own fight, played as the best of three rounds
// against one, two or three Gabáns. One hit puts anybody out, you or them. Beat them, and a portal
// leads to the next match.
export const sizes = fights.length
const needed = 2

export function dodgeballSize(params) {
	if (!params.has('dodgeball')) return 0
	const size = Number(params.get('dodgeball')) || 1
	return Math.min(sizes, Math.max(1, Math.trunc(size)))
}

export const dodgeballFight = (size) => fights[size - 1]
export const opponents = (size) => (size === 1 ? '1 Gabán' : `${size} Gabáns`)

// The same people from the other side, with somebody else throwing first, so that no two rounds open alike.
// From round `pairsFrom` they throw two balls, one hard on the other: catch the first where you stand and the second has you.
export function roundLayout(size, round) {
	const fight = dodgeballFight(size)
	const flip = round % 2 ? 1 : -1
	const across = (o) => ({ ...o, x: fight.spawn.x + (o.x - fight.spawn.x) * flip })
	return {
		...fight,
		seed: fight.seed + 100 * round,
		boxes: fight.boxes.map(across),
		jars: fight.jars.map((jar, i, all) => ({
			...across(jar),
			fireAt: all[(i + round - 1) % all.length].fireAt,
			...(round >= fight.pairsFrom && { opening: { pair: 0.1 } }),
		})),
	}
}

export function createBout(size, signal) {
	const wins = { you: 0, them: 0 }
	let round = 1
	const el = document.createElement('div')
	el.className = 'score'
	el.innerHTML = `<span class="side a"><span class="name">You</span><span class="crew"></span><span class="pips"></span></span>
		<span class="mid"></span>
		<span class="side b"><span class="pips"></span><span class="crew"></span><span class="name">Gabán</span></span>`
	document.body.append(el)
	signal.addEventListener('abort', () => el.remove(), { once: true })
	const [yours, theirs] = el.querySelectorAll('.crew')
	const [yourWins, theirWins] = el.querySelectorAll('.pips')
	const mid = el.querySelector('.mid')
	const marks = (name, on, list) =>
		list.map((up) => `<span class="${name}${up ? ` ${on}` : ''}"></span>`).join('')
	const pips = (won) =>
		marks(
			'pip',
			'on',
			Array.from({ length: needed }, (_, i) => i < won),
		)
	let shown = ''

	const bout = {
		get size() {
			return size
		},
		get round() {
			return round
		},
		get over() {
			return wins.you === needed ? 'won' : wins.them === needed ? 'lost' : null
		},
		get score() {
			return `${wins.you}–${wins.them}`
		},
		layout: () => roundLayout(size, round),
		point(result) {
			wins[result === 'won' ? 'you' : 'them']++
		},
		next() {
			round++
		},
		restart(to = size) {
			size = to
			round = 1
			wins.you = wins.them = 0
		},
		show(sim, hidden) {
			el.hidden = hidden
			const up = [sim.over !== 'lost', ...sim.jars.map((jar) => jar.alive)]
			const key = [round, wins.you, wins.them, ...up].join()
			if (key === shown) return
			shown = key
			mid.textContent = `Round ${round}`
			yours.innerHTML = marks('unit', 'up', up.slice(0, 1))
			theirs.innerHTML = marks('unit', 'up', up.slice(1))
			yourWins.innerHTML = pips(wins.you)
			theirWins.innerHTML = pips(wins.them)
		},
	}
	return bout
}
