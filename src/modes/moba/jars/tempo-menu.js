import { createCornerNav } from '../../../core/corner-nav.js'
import { keyCapHtml } from '../../../core/keycap.js'
import { createBackdrop } from '../front/backdrop.js'
import { heltborg } from '../front/heltborg.js'
import { playUse } from '../sounds.js'
import levels from './jars-levels.json'
import './tempo-menu.css'

const bookmark = 'dodgethis.tempo.level'
let recent = 0
try {
	const saved = Number(localStorage.getItem(bookmark))
	if (levels[saved - 1]) recent = saved
} catch {
	// Private windows can still keep the bookmark until the tab closes.
}

export function rememberLevel(level) {
	recent = level
	try {
		localStorage.setItem(bookmark, String(level))
	} catch {
		// The in-memory bookmark is enough to return from a detour to Heltborg.
	}
}

const number = (level) => String(level).padStart(2, '0')

function indexHtml() {
	const entries = levels.map(
		({ title }, i) =>
			`<li><button data-court="level=${i + 1}"><span>${number(i + 1)}</span>${title}</button></li>`,
	)
	return `<div class="tempo-scroll"><div class="tempo-index">
		<section class="skin-card tempo-campaign" aria-label="Campaign">
			<span class="skin-sheet"></span>
			<h1 class="skin-title">Tempo</h1>
			<button class="tempo-start skin-title" data-court="level=${recent || 1}" autofocus>${recent ? `Continue · ${levels[recent - 1].title}` : 'Start'} ${keyCapHtml('Enter')}</button>
			<ol>${entries.join('')}</ol>
			<footer><button data-court="">Freeplay</button><button data-court="editor">Encounter editor</button></footer>
		</section>
		<section class="skin-card tempo-campana" data-light="mesa" aria-label="Heltborg">
			<span class="skin-sheet"></span>
			<button data-court="tower">${heltborg}<span class="skin-title">Heltborg</span></button>
		</section>
	</div></div>`
}

export function tempoMenu(app, openCourt) {
	app.modes.define('tempo', {
		scheme: 'pointClick',
		start(run) {
			run.renderDemand(() => false)
			run.clock.pause(() => true)
			run.intents.suspend(() => true)
			app.intents.cancel()
			app.audio.setMusicScene('theme')
			const backdrop = createBackdrop()
			const menu = document.createElement('dialog')
			menu.className = 'moba-front tempo-menu'
			menu.dataset.skin = 'painted'
			menu.setAttribute('aria-label', 'Tempo')
			menu.innerHTML = indexHtml()
			menu.prepend(backdrop.el)
			const nav = createCornerNav(menu, { label: 'Back to home' })
			nav.online.remove()
			nav.back.onclick = () => app.modes.start('moba-front')
			menu.oncancel = (event) => {
				event.preventDefault()
				nav.back.click()
			}
			menu.onkeydown = (event) => {
				// Space belongs to the focused control, not the game's jump binding.
				if (event.code === 'Space') event.stopPropagation()
			}
			menu.onclick = (event) => {
				const button = event.target.closest('[data-court]')
				if (!button || menu.ariaBusy === 'true') return
				const url = new URL(location.href)
				const query = url.searchParams
				query.set('mode', 'jars')
				for (const [key, value] of new URLSearchParams(button.dataset.court)) query.set(key, value)
				menu.ariaBusy = 'true'
				playUse(app.audio, 'splash.enter')
				openCourt(url, run.signal)
			}
			document.body.append(menu)
			menu.showModal()
			run.signal.addEventListener('abort', () => {
				menu.remove()
				backdrop.dispose()
			})
			run.debug.expose({ screen: 'tempo' })
			return { snapshot: () => ({ screen: 'tempo' }), apply: () => false, validFact: () => false }
		},
	})
}
