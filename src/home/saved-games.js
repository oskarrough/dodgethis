import { winCount } from '../modes/campaign/catalogue.js'
import { savedGames } from '../modes/campaign/saved-games.js'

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
	const n = winCount(new Set(Array.isArray(game.cleared) ? game.cleared : []), game)
	return n === 1 ? '1 win' : `${n} wins`
}

const plus =
	'<svg aria-hidden="true" viewBox="0 0 40 40" fill="currentColor"><path d="M18 7h4v11h11v4H22v11h-4V22H7v-4h11Z"/></svg>'
const bin =
	'<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 9v9m4-9v9"/></svg>'

function home({ games, current }) {
	const slots = games.map((game, i) => {
		const name = signs[i][0]
		const label = game ? `Continue ${name}, ${wins(game)}` : `New game, ${name}`
		return `<button class="save-slot" data-save="${game ? 'pick' : 'new'}" data-index="${i}" aria-current="${current === i}" aria-label="${label}">
			${game ? `${sign(i)}<small>${wins(game)}</small>` : plus}</button>`
	})
	const bins = games.map((game, i) =>
		game
			? `<button data-save="ask" data-index="${i}" aria-label="Delete ${signs[i][0]}">${bin}</button>`
			: '<span></span>',
	)
	return `<div class="save-choices">${slots.join('')}${bins.join('')}</div>`
}

function confirmation(index) {
	const name = signs[index][0]
	return `<div class="save-actions" role="group" aria-label="${name}">
		${sign(index)}
		<button data-save="back" aria-label="Keep ${name}">Keep</button>
		<button data-save="delete" data-index="${index}" aria-label="Delete ${name}">Delete</button></div>`
}

function trouble(reason) {
	const changed = reason === 'changed'
	return `<p role="alert">${changed ? 'Your games changed in another tab.' : 'This browser couldn’t save your game.'} Nothing changed.</p>
		${changed ? '<button data-save="reload">Show games</button>' : '<button data-destination="world">Play without saving</button><button data-save="reload">Try again</button>'}`
}

export function gameMenu(root, refresh) {
	let shelf = savedGames()
	let page = 'home'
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
		pick({ save, index }) {
			if (save === 'reload') {
				shelf = savedGames()
				return start()
			}
			if (save === 'back') return start()
			const target = Number(index)
			if (save === 'ask') return show('confirm', confirmation(target))
			const pending = root.firstElementChild
			if (save === 'delete') {
				// A second tap on the bin must never confirm deletion.
				if (page !== 'confirm' || pending.getAnimations().length) return refresh()
				const active = () => root.firstElementChild === pending
				shelf.select(target, save, active).then((error) => {
					if (!active()) return
					if (error) return show('error', trouble(error))
					shelf = savedGames()
					start()
				})
				return
			}
			// Wait for the World before starting or resuming a game.
			return async (current) => {
				const error = await shelf.select(
					target,
					save,
					() => current() && root.firstElementChild === pending,
				)
				if (error && error !== 'cancelled') show('error', trouble(error))
				return error ? null : shelf.games[target].gameId
			}
		},
	}
}
