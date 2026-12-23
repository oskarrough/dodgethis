import { places, savedGames } from '../modes/campaign/saved-games.js'

// A child can find their own game by shape as well as by colour, before they can read.
const signs = [
	[
		'Sun',
		'#ffbf46',
		'<path d="M18 7 20 0l3 7 6-5-1 8 8-2-5 7 8 1-7 5 7 4-8 1 4 7-8-3 1 8-6-5-3 7-2-8-7 5 2-8-8 2 5-6-9-2 8-4-7-5 8 1-4-8 8 4-1-9Z"/>',
	],
	[
		'Moon',
		'#92ded7',
		'<path d="M26 2A18 18 0 1 0 38 25C21 32 12 13 26 2Z"/><path d="M31 6l1.5 5L37 13l-4.5 1.5L31 20l-1.5-5.5L25 13l4.5-2Z"/>',
	],
	['Star', '#ffab92', '<path d="M20 1l5.8 12.5L40 15l-11 10 3 14-12-7.5L7 38l3-14L0 14l14-1Z"/>'],
]

function sign(index) {
	const [, ink, shape] = signs[index]
	return `<svg aria-hidden="true" viewBox="0 0 40 40" fill="${ink}">${shape}</svg>`
}

function wins(game) {
	const n = Array.isArray(game.cleared) ? new Set(game.cleared).size : 0
	return n === 1 ? '1 win' : `${n} wins`
}

function home({ games, current }) {
	if (!games.length) return '<button class="front-play" data-save="new">Play</button>'
	return `<button class="front-play" data-save="continue">Continue
		<span class="save-name">${sign(current)} ${signs[current][0]} <small>· ${wins(games[current])}</small></span></button>
		<div class="save-actions">
			<button data-save="new">New game</button>
			${games.length > 1 ? '<button data-save="switch">Switch game</button>' : ''}
		</div>`
}

function choices({ games, current }, replacing) {
	return `<h2>${replacing ? 'Replace a game' : 'Switch game'}</h2>
		<div class="save-choices">${games
			.map(
				(game, i) =>
					`<button data-save="pick" data-index="${i}" aria-current="${current === i}">
		${sign(i)}${signs[i][0]}<small>${wins(game)}</small></button>`,
			)
			.join('')}</div>
		<button data-save="back">Back</button>`
}

function confirmation(game, index) {
	const loss = game.cleared?.length ? `your ${wins(game)}` : 'your place'
	return `<h2>${sign(index)} Replace ${signs[index][0]}?</h2>
		<p id="save-loss">You’ll lose ${loss} and everything you’ve found in this game.</p>
		<div class="save-actions"><button data-save="back">Keep</button>
		<button data-save="replace" aria-describedby="save-loss">Replace</button></div>`
}

function trouble(reason) {
	const changed = reason === 'changed'
	return `<p role="alert">${changed ? 'Your games changed in another tab.' : 'This browser couldn’t save your game.'} Nothing was replaced.</p>
		${changed ? '<button data-save="reload">Show games</button>' : '<button data-destination="world&amp;guest">Play without saving</button><button data-save="reload">Try again</button>'}`
}

export function gameMenu(root, refresh) {
	let shelf = savedGames()
	let page = 'home'
	let chosen
	function show(next, html) {
		page = next
		const before = root.firstElementChild
		const after = document.createElement('div')
		after.className = 'save-page'
		after.innerHTML = html
		root.replaceChildren(after)
		if (!before) return
		refresh()
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
		before.inert = true
		before.setAttribute('aria-hidden', 'true')
		root.append(before)
		before.animate([{ opacity: 1 }, { opacity: 0, translate: '0 -0.3em' }], {
			duration: 125,
			fill: 'forwards',
		}).onfinish = () => before.remove()
		after.animate(
			[
				{ opacity: 0, translate: '0 0.4em' },
				{ opacity: 1, translate: '0 0' },
			],
			{ duration: 200, delay: 55, easing: 'ease-out', fill: 'backwards' },
		)
	}
	function start() {
		if (!shelf) return show('error', trouble('blocked'))
		show('home', home(shelf))
	}
	start()
	return {
		back() {
			if (page === 'home' || page === 'error') return false
			start()
			return true
		},
		// Only the returned action may write, after the World has loaded and navigation is still current.
		pick({ save, index }) {
			if (save === 'reload') {
				shelf = savedGames()
				return start()
			}
			if (save === 'back') return start()
			if (save === 'switch' || (save === 'new' && shelf.games.length === places)) {
				return show(save, choices(shelf, save === 'new'))
			}
			if (save === 'pick' && page === 'new') {
				chosen = Number(index)
				return show('confirm', confirmation(shelf.games[chosen], chosen))
			}
			// A second tap in the same spot cannot confirm a choice that is still fading in.
			if (save === 'replace' && root.firstElementChild.getAnimations().length) {
				refresh()
				return
			}
			const target = save === 'replace' ? chosen : save === 'pick' ? Number(index) : shelf.current
			const pending = root.firstElementChild
			return async (current) => {
				const error = await shelf.select(
					target,
					save,
					() => current() && root.firstElementChild === pending,
				)
				if (error && error !== 'cancelled') show('error', trouble(error))
				return !error
			}
		},
	}
}
