import { chrome } from './shell.js'
import { keyCapHtml } from '../../src/core/keycap.js'
import { createScoreboard } from '../../src/modes/dodgeball/scoreboard.js'
import { tune } from '../../src/modes/moba/front/tune.js'
import { cardHtml, clockCard } from '../../src/modes/moba/tooltip.js'
import { applyTiles, tileHtml, bonusPaper, cardLayers } from '../../src/modes/moba/front/tiles.js'
import { briefs } from '../../src/modes/moba/front/briefs.js'
import { woodcut } from '../../src/modes/moba/front/woodcut.js'
import { mapLayout, maps, playableMaps } from '../../src/modes/moba/maps/all-maps.js'
import { createTalentsView } from '../../src/modes/moba/talents-view.js'
import { rowLevel, openRow } from '../../src/modes/moba/talents.js'
import { presetKeys } from '../../src/core/intents.js'
import { HEROES, listedHeroes } from '../../src/modes/moba/heroes.js'
import '../../src/core/volume.css'
import '../../src/modes/moba/front/front.css'
import '../../src/modes/moba/jars/jars.css'
import '../../src/modes/moba/jars/jars-editor.css'
import '../../src/modes/moba/hud.css'
import '../../src/modes/moba/menu.css'
import '../../src/modes/moba/lobby-heroes.css'
import '../../src/modes/moba/portal-lobby.css'
import './guide.css'

// Keep the samples local. The menus themselves would register game-wide input,
// wake audio, change the player's settings or try to connect to a room.
const find = (selector) => document.querySelector(selector)
for (const tile of chrome.querySelectorAll('.mute, .fullscreen, .feedback-toggle')) {
	tile.hidden = false
	find('#tiles').append(tile)
}
const levels = find('.front-start ol')
for (let n = 1; n <= 5; n++) {
	levels.insertAdjacentHTML('beforeend', `<li><button aria-label="Level ${n}">${n}</button></li>`)
}
function chooseLevel(button) {
	levels.querySelector('[aria-current]')?.removeAttribute('aria-current')
	button.setAttribute('aria-current', 'step')
	find('.jars-inscription h1').textContent = button.getAttribute('aria-label')
}
chooseLevel(levels.querySelector('li:nth-child(3) button'))
for (const button of levels.querySelectorAll('button')) button.onclick = () => chooseLevel(button)
// Other games: use the same cuts and card builders as the menu, without its 3D backdrop.
const catalog = find('.front-catalog')
applyTiles(catalog)
const mapIds = playableMaps
	.filter((id) => maps[id].splash !== false)
	.sort((a, b) => Number(!!maps[a].party) - Number(!!maps[b].party))
find('.front-maps').innerHTML = mapIds
	.map((map, i) => {
		const layout = mapLayout(map)
		const picture = woodcut(map, layout, maps[map].cut())
		return tileHtml({ mode: 'moba', map, picture, name: layout.name, ...briefs[map] }, i)
	})
	.join('')
find('.front-bonus').insertAdjacentHTML('afterbegin', bonusPaper)
const splash = chrome.querySelector('.splash')
splash.hidden = false
find('#splash').append(splash)

// A seat from portal-lobby.js. The picker changes the paper card, not the player's roster.
applyTiles(find('.portal-lobby'))
const seat = find('.portal-team')
const picker = find('.portal-picker')
const heroes = listedHeroes({ party: true, debug: true })
// Carambola uses the default triangle in hud.js, which also imports the whole match view.
const face = (hero) =>
	hero.icon ??
	'<svg viewBox="0 0 48 48" aria-hidden="true"><path class="tone" d="M24 8 L42 40 H6 Z"/></svg>'
seat.innerHTML = `<div class="portal-seat" data-kind="human" data-own="true"><button class="skin-card" data-light="day" style="--wash:${tune.skin.wash.hero}" aria-pressed="true">${cardLayers(0)}<span class="lobby-hero-strip-face"></span><span class="lobby-hero-strip-name skin-title"><span></span></span></button><small class="portal-tag" data-who="you">You</small></div>`
const seatButton = seat.querySelector('button')
seatButton.onclick = () => {
	picker.hidden = !picker.hidden
	seatButton.setAttribute('aria-pressed', String(!picker.hidden))
}
function pick(hero) {
	seat.querySelector('.lobby-hero-strip-face').innerHTML = face(hero)
	const name = seat.querySelector('.lobby-hero-strip-name')
	name.firstElementChild.textContent = hero.id
	name.style.setProperty('--chars', String(Math.max(6, hero.id.length)))
	for (const button of picker.children)
		button.setAttribute('aria-pressed', String(button.dataset.hero === hero.id))
}
for (const hero of heroes) {
	const button = document.createElement('button')
	button.dataset.hero = hero.id
	button.title = hero.name
	button.innerHTML = `<span class="icon">${face(hero)}</span><small>${hero.id}</small>`
	button.onclick = () => pick(hero)
	picker.append(button)
}
pick(heroes[0])
for (const group of document.querySelectorAll(
	'#play .front-chrome, #secondary .front-chrome, .front-maps, .map-links',
)) {
	const buttons = group.querySelectorAll('button')
	const select = (target) => {
		for (const button of buttons) button.classList.toggle('selected', button === target)
	}
	let chosen = null
	const reset = () =>
		select(group.querySelector(':focus-visible') ?? group.querySelector('[aria-current]') ?? chosen)
	for (const button of buttons) {
		button.onpointerenter = button.onfocus = () => select(button)
		button.onpointerleave = button.onblur = reset
		if (button.matches('.front-tile')) button.onclick = () => (chosen = button)
	}
	reset()
}
const inscription = find('.jars-inscription')
const play = inscription.querySelector('button')
const online = find('.online-primary')
play.onclick = online.onclick = () => {
	const action = play.textContent === 'Play' ? 'Resume' : 'Play'
	inscription.dataset.action = play.textContent = online.textContent = action
}

find('[data-act="play"]').insertAdjacentHTML('beforeend', keyCapHtml('E'))
const undo = find('[data-act="undo"]')
const redo = find('[data-act="redo"]')
undo.onclick = redo.onclick = () => {
	undo.disabled = !undo.disabled
	redo.disabled = !redo.disabled
}
const checks = find('.moba-pause .actions')
checks.style.setProperty('--page-wash', tune.skin.wash.overthrow)
for (const label of ['Quick cast', 'Hints']) {
	const button = document.createElement('button')
	button.className = 'ink-action pause-check'
	button.setAttribute('role', 'checkbox')
	button.setAttribute('aria-checked', String(label === 'Quick cast'))
	button.innerHTML = `<span class="pause-box"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span><span class="label">${label}</span>`
	button.onclick = () =>
		button.setAttribute('aria-checked', String(button.getAttribute('aria-checked') !== 'true'))
	button.onfocus = () => button.classList.add('selected')
	button.onblur = () => button.classList.remove('selected')
	checks.append(button)
}
for (const group of document.querySelectorAll('.je-schedule, .online-visibility')) {
	const buttons = group.querySelectorAll('button')
	for (const button of buttons) {
		button.onclick = () => {
			for (const b of buttons) b.setAttribute('aria-pressed', String(b === button))
		}
	}
}
const volume = find('.volume-slider')
volume.oninput = () => volume.style.setProperty('--fill', `${volume.valueAsNumber * 100}%`)
volume.oninput()
const code = find('.online-choices input')
code.form.onsubmit = (event) => event.preventDefault()
code.oninput = () => (code.nextElementSibling.disabled = !code.value.trim())

const hints = find('.jars-hint dl')
for (const [key, action] of [
	['Enter', 'Play / resume'],
	['Click', 'Catch / throw'],
	['WASD', 'Move'],
	['Space', 'Jump'],
	['R', 'Restart'],
]) {
	hints.insertAdjacentHTML('beforeend', `<dt>${keyCapHtml(key)}</dt><dd>${action}</dd>`)
}
find('.moba-tip').innerHTML = cardHtml(clockCard({ elapsed: 54, nextWave: 6 }))
createScoreboard(find('.score'), { updateScore() {} }).render({
	match: { needed: 2, wins: { A: 1, B: 0 }, round: 2 },
	round: { units: ['A', 'A', 'B', 'B'].map((team, i) => ({ team, alive: i !== 3 })) },
})

// The two faces and the kit are drawn from the hero definitions, without a match.
const ibis = HEROES.ibis
find('.mine .moba-dots').innerHTML =
	`<i class="you"><span class="moba-mate-face">${face(ibis)}</span><span class="moba-mate-hp" style="--f:.72"></span></i>`
find('.theirs .moba-dots').innerHTML =
	`<i><span class="moba-mate-face">${face(HEROES.kappa)}</span></i>`
const keys = presetKeys('moba')
for (const [i, ability] of Object.values(ibis.abilities).slice(0, 3).entries()) {
	const tile = document.createElement('button')
	tile.className = 'moba-slot'
	tile.setAttribute('aria-label', ability.id)
	tile.innerHTML = `<span class="icon">${ability.icon}</span><span class="sweep"></span>${keyCapHtml(keys[i])}<span class="left"></span>`
	tile.onclick = () => {
		if (tile.classList.contains('cooling')) return
		const duration = ability.stats.cooldown
		const start = performance.now()
		tile.classList.remove('ready')
		tile.classList.add('cooling')
		function tick() {
			const left = Math.max(0, duration - (performance.now() - start) / 1000)
			tile.style.setProperty('--cd', `${left / duration}turn`)
			tile.querySelector('.left').textContent =
				left > 1 ? Math.ceil(left) : left ? left.toFixed(1) : ''
			if (left) requestAnimationFrame(tick)
			else tile.classList.replace('cooling', 'ready')
		}
		tick()
	}
	find('.moba-slots').append(tile)
}
// Give the real talent tree only this sample's key presses and a local set of picks.
const box = find('#match')
const hero = { heroId: 'ibis', talents: [], level: rowLevel(0) }
const tree = createTalentsView(
	box,
	(column) => {
		hero.talents[openRow(hero)] = column
		hero.level++
	},
	box,
)
function updateTree() {
	tree.update({ hero })
}
updateTree()
const chip = box.querySelector('.moba-talent-chip')
find('#talents').append(chip)
chip.tabIndex = 0
box.querySelector('.moba-talents').classList.add('wide')
box.addEventListener('click', updateTree)
box.addEventListener('keydown', updateTree, { capture: true })

const tokens = getComputedStyle(document.documentElement)
for (const name of [
	'text',
	'muted',
	'cream',
	'paper',
	'wash',
	'panel',
	'button',
	'button-hover',
	'blue',
	'red',
	'green',
	'gold',
]) {
	const value = tokens.getPropertyValue(`--ui-${name}`).trim()
	find('.swatches').insertAdjacentHTML(
		'beforeend',
		`<div title="--ui-${name}"><div style="background:var(--ui-${name})"></div>${name}<small>${value}</small></div>`,
	)
}
for (const [role, sample] of Object.entries({
	title: 'DodgeThis',
	subtitle: 'Other games',
	action: 'Resume',
	body: 'Destroy the enemy core to win',
	key: 'WASD',
	number: '03:27',
})) {
	const face = tokens.getPropertyValue(`--${role}-font`).split(',')[0].trim()
	find('.roles').insertAdjacentHTML(
		'beforeend',
		`<figure><div style="font-family:var(--${role}-font)">${sample}</div><figcaption>${role}<span>${face}</span></figcaption></figure>`,
	)
}
