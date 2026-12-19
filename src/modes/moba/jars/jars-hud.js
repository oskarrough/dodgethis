import { createCornerNav } from '../../../core/corner-nav.js'
import './jars.css'

// The court's few words: a crosshair that says when a catch will land,
// one line of controls, and a card in the middle only when the game is waiting on you.
// The card and the controls are paper cutouts; jars.css draws them and dresses the corner buttons to match.
export function createJarHud(onBack) {
	const el = document.createElement('div')
	el.className = 'jars-hud'
	el.innerHTML = `
		<div class="jars-cross"><i></i></div>
		<svg aria-hidden="true" class="jars-impact" viewBox="-200 -180 400 360" fill="#26445f">
			<defs><pattern id="jars-dots" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle r="1.7" cx="3" cy="3"/></pattern></defs>
			<path stroke="#fff7e6" stroke-width="3" stroke-linejoin="bevel" d="M-101 -26 -190 -96 -78 -57 -104 -135 -44 -86 -31 -169 2 -98 58 -154 46 -85 139 -129 86 -43 196 -53 98 4 165 49 83 44 111 128 41 82 8 175 -24 97 -108 146 -79 62 -189 73 -105 20 -161 3Z"/>
			<path fill="#fff7e6" d="M-75 -23 -156 -78 -65 -45 -86 -105 -26 -65 -30 -128 0 -81 43 -122 31 -67 118 -111 73 -31 162 -45 72 -2 128 36 67 34 94 102 27 68 9 140 -12 70 -88 123 -65 44 -155 65 -77 14 -129 4Z"/>
			<circle r="79"/><circle r="72" fill="#fff7e6"/>
			<path d="M-62 35Q-5 67 42 13Q64 -12 46 -55A72 72 0 0 1 -62 35"/>
			<path fill="url(#jars-dots)" d="M-63 25Q31 42 41 -58Q81 5 19 43Q-29 63 -63 25"/>
			<path d="M-58 -19Q-49 -52 -12 -60Q-41 -45 -58 -19M-28 -29 -2 -47 -10 -37Z"/>
			<path fill="#fff7e6" d="M17 61Q47 47 62 19Q58 54 17 61"/>
		</svg>
		<div class="jars-card" hidden><i class="jars-tone" aria-hidden="true"></i><b></b><span></span></div>
		<p class="jars-hint"></p>`
	document.body.append(el)
	const nav = createCornerNav(el, { label: 'Back to home' })
	nav.online.remove()
	nav.back.onclick = onBack
	const caption = document.createElement('span')
	caption.className = 'jars-level'
	nav.el.append(caption)
	const cross = el.querySelector('.jars-cross')
	const card = el.querySelector('.jars-card')
	const hint = el.querySelector('.jars-hint')
	let shown = {}
	const set = (key, value, apply) => {
		if (shown[key] === value) return
		shown[key] = value
		apply(value)
	}
	return {
		hide(hidden) {
			el.hidden = hidden
		},
		// `aim` is 'idle', 'catch' or 'held'; `card` is null or [title, line].
		update({ aim, level, title = null, line = '', help, replay = false, knocked, impact }) {
			set('level', level, (v) => (caption.textContent = v))
			set('back', !!title, (v) => (nav.back.hidden = !v))
			set('knocked', knocked, (v) => el.classList.toggle('knocked', v))
			set('impact', impact, (v) => el.classList.toggle('impact', v))
			set('aim', aim, (v) => (cross.dataset.aim = v))
			set('replay', replay, (v) => el.classList.toggle('replaying', v))
			set('card', `${title}|${line}`, () => {
				card.hidden = !title
				card.querySelector('b').textContent = title ?? ''
				card.querySelector('span').textContent = line
			})
			set('help', help, (v) => (hint.innerHTML = v))
		},
		dispose() {
			el.remove()
		},
	}
}
