import { createCornerNav } from '../../../core/corner-nav.js'
import { keyCapHtml } from '../../../core/keycap.js'
import { createCeramicLens } from './ceramic-lens.js'
import './jars.css'

const controls = [
	['Enter', 'Play / resume'],
	['Mouse', 'Aim'],
	['Click', 'Catch / throw'],
	['C', 'Catch / throw'],
	['WASD', 'Move'],
	['↑↓', 'Forward / back'],
	['←→', 'Turn'],
	['Space', 'Jump'],
	['Shift', 'Dash'],
	['Esc', 'Pause'],
	['Space', 'Skip replay'],
	['R', 'Restart'],
]

export function createJarHud(signal, { onBack, onConfirm, onEdit, range, onRange }) {
	const keys = onEdit ? [...controls, ['E', 'Edit']] : controls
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
		<section class="jars-card" hidden>
			<i class="jars-tone" aria-hidden="true"></i><h1></h1>
			<button type="button">
				<svg aria-hidden="true" viewBox="0 0 36 36" fill="currentColor">
					<path d="M5 4Q5 1 9 3L32 16Q35 18 31 20L8 33Q4 35 5 30L6 17Z"/>
					<path fill="var(--ui-paper)" d="M9 7L21 14L10 10L9 18Z"/>
				</svg><span></span>
			</button>
		</section>
		<div class="jars-tools" hidden>
		<details class="jars-hint" name="jars-tools">
			<summary aria-label="Controls" title="Controls"><svg viewBox="0 0 30 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2">
				<rect x="1" y="2" width="28" height="18" rx="3"/><path stroke-dasharray="1 3.5" d="M6 7h19M6 11h19"/><path d="M10 15h10"/>
			</svg></summary>
			<dl>${keys.map(([key, action]) => `<dt>${keyCapHtml(key)}</dt><dd>${action}</dd>`).join('')}</dl>
		</details></div>`
	document.body.append(el)
	signal.addEventListener('abort', () => el.remove(), { once: true })
	const nav = createCornerNav(el, { label: 'Back to home' })
	nav.online.remove()
	nav.back.onclick = onBack
	const cross = el.querySelector('.jars-cross')
	const card = el.querySelector('.jars-card')
	const tools = el.querySelector('.jars-tools')
	function tool(name, label, icon, onclick) {
		const button = document.createElement('button')
		button.type = 'button'
		button.className = name
		button.title = label
		button.setAttribute('aria-label', label)
		button.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`
		button.onclick = onclick
		tools.append(button)
		return button
	}
	if (onEdit) {
		const pencil = tool(
			'jars-edit',
			'Encounter editor',
			'<path fill="var(--ui-wash)" d="M4 28 6 20 23 3Q27 3 29 9L12 26Z"/><path d="M6 20 12 26 M20 6 26 12 M9 23 23 9"/><path fill="currentColor" d="M4 28 5 24 8 27Z"/>',
			onEdit,
		)
		pencil.setAttribute('aria-keyshortcuts', 'E')
	}
	if (range !== undefined) {
		const practice = tool(
			'jars-range',
			'Aim practice',
			'<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="4"/><path d="M16 1v7m0 16v7M1 16h7m16 0h7"/>',
			onRange,
		)
		practice.setAttribute('aria-pressed', String(range))
	}
	const hint = el.querySelector('.jars-hint')
	const button = card.querySelector('button')
	button.onclick = (event) => {
		button.blur()
		if (shown.finalTime) return onBack()
		onConfirm(event.detail > 0)
	}
	let shown = {}
	const set = (key, value, apply) => {
		if (shown[key] === value) return
		shown[key] = value
		apply(value)
	}
	return {
		lens: createCeramicLens(signal, tools),
		hide(hidden) {
			el.hidden = hidden
		},
		update({ aim, title, action, finalTime, replay, knocked, impact }) {
			if (finalTime) {
				title = finalTime
				action = 'Home'
			}
			set('waiting', !!action, (waiting) => {
				nav.back.hidden = tools.hidden = card.hidden = !waiting
				if (!waiting) hint.open = false
			})
			set('knocked', knocked, (v) => el.classList.toggle('knocked', v))
			set('impact', impact, (v) => el.classList.toggle('impact', v))
			set('aim', range ? 'range' : aim, (v) => (cross.dataset.aim = v))
			set('replay', replay, (v) => el.classList.toggle('replaying', v))
			set('title', title, (text) => (card.querySelector('h1').textContent = text ?? ''))
			set('action', action, (text) => {
				button.setAttribute('aria-label', text ?? '')
				button.querySelector('span').textContent = replay ? text : ''
			})
			set('finalTime', finalTime, (time) => {
				if (time) button.focus({ preventScroll: true })
			})
		},
	}
}
