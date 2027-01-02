import { createCornerNav } from '../../core/corner-nav.js'
import { keyCapHtml } from '../../core/keycap.js'
import { createCeramicLens } from './ceramic-lens.js'
import { createScrubber } from './replay/scrubber.js'
import './hud.css'

const controls = (canFly, inWorld) => [
	['Enter', 'Play / resume'],
	['Mouse', 'Aim'],
	['Click', 'Catch / throw'],
	['C', 'Catch / throw'],
	['Right click', 'Beckon'],
	['WASD', 'Move'],
	['↑↓', 'Forward / back'],
	['←→', 'Turn / scrub'],
	['Space', canFly ? 'Jump / rise in Fly' : 'Jump'],
	['Shift', 'Dash / fine scrub'],
	['Esc', 'Pause / resume'],
	[', .', 'Step frame'],
	['[ ]', 'Jump event'],
	['V', 'Orbit / eyes'],
	['Drag', 'Left: orbit · right: look'],
	['Wheel', 'Zoom · middle drag: pan'],
	...(inWorld ? [] : [['2× click', 'Set orbit centre']]), // there a click on the scene retries
	['G', 'Centre on Salvia'],
	['WASD', 'Fly · Shift for speed'],
	['Space', 'Skip replay'],
	['R', 'Restart'],
]
// The World walk has no replay to step through, but it has creatures and a ferry.
// Studio and temporary debug walks also have the workshop keys.
const walkControls = (workshop) => [
	['Enter', 'Play / resume'],
	['Mouse', 'Aim'],
	['Click', 'Catch / throw'],
	['C', 'Catch / throw'],
	['Right click', 'Call ball / beckon'],
	['Enter', 'Challenge / sail'],
	['WASD', 'Move'],
	['↑↓', 'Forward / back'],
	['←→', 'Turn'],
	['Space', workshop ? 'Jump / rise in Fly' : 'Jump'],
	['Shift', 'Dash'],
	['Esc', 'Pause / resume'],
	...(workshop
		? [
				['Drag', 'Left: orbit · right: look'],
				['Wheel', 'Zoom · middle drag: pan'],
				['G', 'Centre on Salvia'],
				['WASD', 'Fly · Shift for speed'],
				['R', 'Restart'],
			]
		: []),
]

export function createHud(
	signal,
	{
		onBack,
		onPause,
		onConfirm,
		onEdit,
		editKey = true, // false keeps the pencil and drops its key
		editLabel = 'Edit map',
		inWorld = false,
		fromArcade,
		returnToLevels = false,
		range,
		onRange,
		onToggleCamera,
		onFly,
		debugWalk,
		onPlace,
		worldMap,
		arcade,
		onArcade,
		returnToAqueduct,
		onAnswer,
		sounds,
	},
) {
	const keys = [
		...(onPlace ? walkControls(onFly) : controls(onFly, inWorld)), // only the World walk can copy a place
		...(returnToAqueduct ? [['H', arcade ? 'Arcade entrance' : 'Home to the Aqueduct']] : []),
		...(onEdit && editKey ? [['E', editLabel]] : []),
		...(onFly ? [['F', 'Fly / land during play']] : []),
	]
	const el = document.createElement('div')
	el.className = 'jars-hud'
	el.innerHTML = `
		<div class="jars-film"></div>
		<div class="jars-leaving"></div>
		<svg aria-hidden="true" class="jars-close-call" viewBox="0 0 100 100" preserveAspectRatio="none" fill="#fff7e6" stroke="#26445f" stroke-width="1.2" stroke-linejoin="round">
			<path vector-effect="non-scaling-stroke" d="M104 33 52 38.5 104 35.5ZM104 44 20 49 104 47.5ZM104 53 40 53.6 104 55.5ZM104 63 62 60.5 104 65Z"/>
		</svg>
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
		<button type="button" class="paper-tile jars-pause" data-quiet hidden aria-label="Pause (Esc)" title="Pause (Esc)">
			<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
				<rect x="6" y="5" width="3.8" height="14" rx="1"/>
				<rect x="14.2" y="5" width="3.8" height="14" rx="1"/>
			</svg>
		</button>
		<section class="hud-text" hidden>
			<h1></h1><button type="button" aria-keyshortcuts="Enter" hidden></button><p></p>
			<span class="jars-take-over" hidden>Take over ${keyCapHtml('F')}</span>
		</section>
		<div class="jars-cut-in" hidden>
			<span>Practice, doesn’t count</span> <span>${keyCapHtml('R')} Real attempt</span>
		</div>
		<div class="jars-tools" hidden>
		<details class="jars-hint" name="jars-tools">
			<summary class="paper-tile" aria-label="Controls" title="Controls"><svg viewBox="0 0 30 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2">
				<rect x="1" y="2" width="28" height="18" rx="3"/><path stroke-dasharray="1 3.5" d="M6 7h19M6 11h19"/><path d="M10 15h10"/>
			</svg></summary>
			<dl>${keys.map(([key, action]) => `<dt>${keyCapHtml(key)}</dt><dd>${action}</dd>`).join('')}</dl>
		</details></div>`
	document.body.append(el)
	signal.addEventListener('abort', () => el.remove(), { once: true })
	const backLabel = fromArcade
		? 'Return to Arcade'
		: inWorld || arcade
			? 'Return to World'
			: returnToLevels
				? 'Back to Levels'
				: 'Home'
	const nav = createCornerNav(el, { label: backLabel })
	if (inWorld || returnToAqueduct) {
		nav.back.classList.add('jars-return')
		nav.back.append(backLabel)
	}
	nav.online.remove()
	nav.back.hidden = true
	nav.back.onclick = onBack
	const pauseBtn = el.querySelector('.jars-pause')
	for (const type of ['pointerdown', 'mousedown', 'click'])
		pauseBtn.addEventListener(type, (e) => e.stopPropagation(), { signal })
	pauseBtn.onclick = () => {
		pauseBtn.blur()
		onPause()
	}
	// A second finger gets no click while the first is on the court.
	pauseBtn.addEventListener(
		'touchend',
		(e) => {
			if (!e.cancelable) return
			e.preventDefault()
			onPause()
		},
		{ signal },
	)
	const cross = el.querySelector('.jars-cross')
	const leaving = el.querySelector('.jars-leaving')
	const streak = el.querySelector('.jars-close-call')
	streak.addEventListener('animationend', () => streak.classList.remove('passing'))
	const card = el.querySelector('.hud-text')
	if (arcade) card.classList.add('arcade-pause')
	const tools = el.querySelector('.jars-tools')
	function tool(name, label, icon, onclick) {
		const button = document.createElement('button')
		button.type = 'button'
		button.className = `paper-tile ${name}`
		button.title = label
		button.setAttribute('aria-label', label)
		button.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`
		button.onclick = onclick
		tools.append(button)
		return button
	}
	if (worldMap) {
		const atlas = document.createElement('details')
		atlas.name = 'jars-tools'
		atlas.className = 'jars-hint'
		atlas.innerHTML = `<summary class="paper-tile" title="World map" aria-label="World map"><svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 6 11 3 19 6 28 3V24L19 27 11 24 2 27Z M11 3V24 M19 6V27"/></svg></summary>`
		atlas.ontoggle = () => {
			if (atlas.open) atlas.append(worldMap())
			else atlas.querySelector('canvas')?.remove()
		}
		tools.append(atlas)
	}
	if (onArcade) {
		const enter = document.createElement('button')
		enter.type = 'button'
		enter.className = 'paper-tile jars-arcade'
		enter.textContent = 'Arcade'
		enter.title = 'Play the challenges you’ve reached and return here afterwards.'
		enter.onclick = onArcade
		tools.append(enter)
	}
	let pencil = null
	if (onEdit) {
		pencil = tool(
			'jars-edit',
			'Map editor',
			'<path fill="var(--ui-wash)" d="M4 28 6 20 23 3Q27 3 29 9L12 26Z"/><path d="M6 20 12 26 M20 6 26 12 M9 23 23 9"/><path fill="currentColor" d="M4 28 5 24 8 27Z"/>',
			onEdit,
		)
		if (editKey) pencil.setAttribute('aria-keyshortcuts', 'E')
	}
	// World pause: names the nearest place and copies a link that restores this view.
	let place = null
	if (onPlace) {
		place = document.createElement('button')
		place.type = 'button'
		place.className = 'jars-place'
		place.onclick = async () => {
			const text = place.dataset.name
			place.textContent = (await onPlace()) ? 'Link copied' : 'Copy failed'
			setTimeout(() => (place.textContent = `Copy location · ${text}`), 1800)
		}
		tools.append(place)
	}
	const lens = createCeramicLens(signal, tools)
	if (range !== undefined) {
		const practice = tool(
			'jars-range',
			'Aim practice',
			'<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="4"/><path d="M16 1v7m0 16v7M1 16h7m16 0h7"/>',
			onRange,
		)
		practice.setAttribute('aria-pressed', String(range))
	}
	if (onFly) {
		const exit = debugWalk ? `${keyCapHtml('~')} Exit debug` : ''
		el.insertAdjacentHTML(
			'beforeend',
			`<div class="jars-flight">${keyCapHtml('Space')} Rise ${keyCapHtml('F')} Land ${exit}</div>
			${debugWalk ? `<div class="jars-debug">Not saving ${keyCapHtml('F')} Fly ${keyCapHtml('E')} Edit ${keyCapHtml('R')} Restart ${exit}</div>` : ''}`,
		)
		// The lens keeps its own keys and a clicked tool can still have focus after it closes.
		document.addEventListener(
			'keydown',
			(event) => {
				if (
					event.code !== 'KeyF' ||
					event.defaultPrevented ||
					event.isComposing ||
					event.ctrlKey ||
					event.metaKey ||
					event.altKey ||
					el.hidden
				)
					return
				if (
					event.target.closest?.(
						'dialog[open], .player-feedback, .tuner, textarea, input:not([type=range]), select, [contenteditable]',
					)
				)
					return
				event.preventDefault()
				event.stopPropagation()
				if (!event.repeat) onFly()
			},
			{ capture: true, signal },
		)
	}
	const scrubber = createScrubber(el, signal, {
		onToggleCamera,
		sounds,
	})
	const cutInLine = el.querySelector('.jars-cut-in')
	const button = card.querySelector('button')
	button.onclick = (event) => {
		button.blur()
		onConfirm(event.detail > 0)
	}
	let invitation
	let shown = {}
	const set = (key, value, apply) => {
		if (shown[key] === value) return
		shown[key] = value
		apply(value)
	}
	return {
		lens,
		scrubber,
		// `keys` is what answers it: 'all' for the mouse or Enter, 'enter' for Enter alone, 'none' for a plain line.
		// `call` shows the mouse button that calls the ball, without a word, when there is nothing else to say.
		invite(label, keys = 'none', call = false) {
			if (!label && call) keys = 'call'
			const text = label || ''
			set('invitation', (label || call) && `${keys}:${text}`, () => {
				if (!text && !call) {
					if (invitation) invitation.hidden = true
					return
				}
				if (!invitation) {
					invitation = document.createElement('div')
					invitation.className = 'jars-invitation'
					invitation.innerHTML = `<span></span>${keyCapHtml('Right click')}${keyCapHtml('Enter')}`
					// Only the touch controls let a finger reach the words.
					invitation.addEventListener('pointerdown', (e) => {
						if (e.pointerType === 'touch') onAnswer?.()
					})
					el.append(invitation)
				}
				invitation.firstElementChild.textContent = text
				invitation.dataset.keys = keys
				invitation.hidden = false
			})
		},
		setEdit(on) {
			if (pencil) pencil.hidden = !on
		},
		setFly(on) {
			if (on) document.activeElement?.blur() // Space and WASD belong to the camera.
			el.classList.toggle('flying', on)
		},
		covers(x, y) {
			// These overlays let the pointer through but obscure the scene beneath.
			for (const node of el.querySelectorAll(
				'.jars-impact, .jars-scrub-loupe, .jars-scrub-hint, .hud-text',
			)) {
				const box = node.getBoundingClientRect()
				if (
					x > box.left &&
					x < box.right &&
					y > box.top &&
					y < box.bottom &&
					Number(getComputedStyle(node).opacity)
				)
					return true
			}
			return false
		},
		escape(paused) {
			const open = tools.querySelector('details[open]')
			if (open) {
				open.open = false
				open.querySelector('summary').focus()
				return
			}
			if (scrubber.cancelGesture()) return
			if (paused) onConfirm(false)
			else if (!nav.back.hidden && !el.hidden) nav.back.click()
		},
		setPlace(name) {
			if (!place) return
			place.dataset.name = name
			place.textContent = `Copy location · ${name}`
		},
		setTally(won, total) {
			if (!onPlace) return
			card.querySelector('p').textContent =
				`${won} of ${total} ${total === 1 ? 'challenge' : 'challenges'} won`
		},
		// A shot went by with hardly any air to spare: streaks at the edge it passed.
		closeCall({ side, closeness }) {
			streak.classList.remove('passing')
			void streak.getBoundingClientRect() // so a second ball starts the streaks over
			streak.style.setProperty('--side', side)
			streak.style.setProperty('--closeness', 0.55 + 0.45 * closeness)
			streak.classList.add('passing')
		},
		// You walked out of a fight: the circle shuts to black and opens on the World.
		walkedOut() {
			leaving.classList.add('walked-out')
			leaving.addEventListener('animationend', () => leaving.classList.remove('walked-out'), {
				once: true,
			})
		},
		hide(hidden) {
			el.hidden = hidden
		},
		update({
			aim,
			cameraDragging,
			title,
			action,
			replay,
			knocked,
			impact,
			waiting,
			canPause = false,
			hideCross = false,
			wayOut = 0,
			film = false,
			shut = 0,
			cutIn = '',
		}) {
			set('cutIn', cutIn, (v) => {
				card.querySelector('.jars-take-over').hidden = v !== 'offer'
				cutInLine.hidden = v !== 'practice'
			})
			set('wayOut', Math.round(wayOut * 50) / 50, (v) => leaving.style.setProperty('--way-out', v))
			set('film', film, (v) => el.classList.toggle('filming', v))
			set('shut', shut, (v) => leaving.style.setProperty('--shut', v))
			set('cameraDragging', cameraDragging, (v) => el.classList.toggle('camera-dragging', v))
			set('waiting', waiting, (waiting) => {
				nav.back.hidden = tools.hidden = !waiting
				if (!waiting)
					for (const panel of tools.querySelectorAll('details[open]')) panel.open = false
			})
			set('canPause', canPause, (v) => (pauseBtn.hidden = !v))
			set('hideCross', hideCross, (v) => (cross.hidden = v))
			set('knocked', knocked, (v) => el.classList.toggle('knocked', v))
			set('impact', impact, (v) => el.classList.toggle('impact', v))
			set('aim', range ? 'range' : aim, (v) => (cross.dataset.aim = v))
			set('replay', replay, (v) => el.classList.toggle('replaying', v))
			const label = !replay && /^\d+$/.test(title) ? `Level ${title}` : title
			set('title', label, (text) => {
				card.querySelector('h1').textContent = text ?? ''
				card.hidden = !text
			})
			set('action', action, (text) => {
				const resume = text === 'Resume'
				const retry = text === 'Retry' || text === 'Play again'
				button.setAttribute(
					'aria-keyshortcuts',
					resume ? 'Enter Escape' : retry ? 'Enter R' : 'Enter',
				)
				nav.back.title = resume ? backLabel : `${backLabel} (Esc)`
				if (resume) nav.back.removeAttribute('aria-keyshortcuts')
				else nav.back.setAttribute('aria-keyshortcuts', 'Escape')
				button.hidden = !text
				card.dataset.action = text ?? ''
				button.innerHTML = `<span>${text ?? ''}</span>${retry ? keyCapHtml('R') : ''}`
				if (retry) button.lastElementChild.setAttribute('aria-hidden', 'true')
			})
		},
	}
}
