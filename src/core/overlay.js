// Full-screen non-playing modal with persistent cursor navigation by keyboard or gamepad; actions are { label, key?, keyLabel?, result?, icon?, checked?, onSelect }, where key is a KeyboardEvent.code and keyLabel is its button hint; `volumes: true` adds the music and sound sliders under them.
import './keycap.css'
import { playUiSound } from './audio.js'
import { el as make } from './dom.js'
import { createMusicToggle, createVolumes } from './volume.js'

// icon() draws a leading mark. checked() makes an action a checkbox and reads its setting after selection.
export function createOverlay(selector = '.overlay') {
	const el = document.querySelector(selector)
	let actions = []
	let buttons = []
	let index = 0
	let previousFocus = null
	let outside = []
	let device = 'keyboard'
	let pointerMoved = false
	let guardPointer = false
	let allowSpace = true
	window.addEventListener('pointermove', () => {
		pointerMoved = true
	})

	// Clear round-over keeps the court and score readable; match-over may retain the curtain.
	function show({
		title = '',
		subtitle = '',
		lines = [],
		actions: acts = [],
		clear = false,
		theme = '',
		accent = '',
		pointerGuard = false,
		spaceConfirm = true,
		volumes = false,
	} = {}) {
		guardPointer = pointerGuard
		pointerMoved = false
		allowSpace = spaceConfirm
		el.dataset.theme = theme
		el.style.setProperty('--overlay-accent', accent)
		actions = acts
		buttons = []
		index = 0
		if (el.hidden) previousFocus = document.activeElement
		el.classList.toggle('clear', clear)
		const card = make('div', 'card dialog-card')
		card.setAttribute('role', 'dialog')
		card.setAttribute('aria-modal', 'true')

		if (title) {
			const h = make('h1')
			h.id = 'overlay-title'
			h.textContent = title
			card.setAttribute('aria-labelledby', h.id)
			card.append(h)
		} else {
			card.setAttribute('aria-label', 'Game menu')
		}
		if (subtitle) {
			const s = make('p', 'sub')
			s.textContent = subtitle
			card.append(s)
		}
		for (const ln of lines) {
			const p = make('p', 'line')
			p.textContent = ln
			card.append(p)
		}
		if (acts.length) {
			const row = make('div', 'actions')
			acts.forEach((a, i) => {
				const b = make('button', i === 0 && !a.checked ? 'court-action' : 'ink-action')
				if (a.result) b.classList.toggle('result-action', true)
				if (a.checked) b.setAttribute('role', 'checkbox')
				if (a.icon) b.append(a.icon())
				make('span', 'label', b)
				if (a.keyLabel) make('span', 'key-cap', b)
				b.addEventListener('pointerenter', () => {
					if (guardPointer && !pointerMoved) return
					setIndex(i)
					playUiSound('hover')
				})
				b.addEventListener('pointermove', () => {
					pointerMoved = true
					setIndex(i)
				})
				b.addEventListener('focus', () => setIndex(i))
				b.addEventListener('pointerdown', () => playUiSound('press'))
				b.addEventListener('click', (e) => {
					e.stopPropagation()
					playUiSound('confirm')
					select(a)
				})
				row.append(b)
				buttons.push(b)
			})
			card.append(row)
		}
		// Music and sound volume, for the menus that hold settings.
		if (volumes) createVolumes(card)
		else createMusicToggle(card)

		el.replaceChildren(card)
		renderPrompts()
		el.hidden = false
		// Clear mode keeps chrome and debug active; curtain mode makes the page outside the overlay inert.
		// An already-open dialog stays on top and must keep input; lifting it only in open() misses this order.
		outside = [...document.body.children].filter((child) => child !== el)
		if (clear) {
			outside = []
		} else {
			for (const child of outside) {
				if (
					typeof HTMLDialogElement === 'function' &&
					child instanceof HTMLDialogElement &&
					child.open
				)
					continue
				child.inert = true
			}
		}
		render()
		buttons[0]?.focus()
		playUiSound('menuOpen')
	}

	function hide() {
		if (!el.hidden) playUiSound('menuClose')
		el.hidden = true
		el.classList.remove('clear')
		delete el.dataset.theme
		el.style.removeProperty('--overlay-accent')
		actions = []
		buttons = []
		index = 0
		for (const child of outside) child.inert = false
		outside = []
		previousFocus?.focus()
		previousFocus = null
	}

	function select(a) {
		a?.onSelect?.()
		if (a?.checked) renderPrompts()
	}

	function setIndex(i, focus = false) {
		const n = actions.length
		if (!n) return
		index = ((i % n) + n) % n
		render()
		if (focus) buttons[index].focus()
	}

	function render() {
		buttons.forEach((b, i) => b.classList.toggle('selected', i === index))
	}

	function renderPrompts() {
		const pad = device === 'gamepad'
		buttons.forEach((b, i) => {
			const action = actions[i]
			if (action.checked) b.setAttribute('aria-checked', String(action.checked()))
			b.querySelector('.label').textContent = action.label
			if (action.keyLabel) b.querySelector('.key-cap').textContent = pad ? '' : action.keyLabel
		})
	}

	function setDevice(next) {
		if (device === next) return
		device = next
		renderPrompts()
	}

	function handleGamepad({ move, confirm }) {
		if (el.hidden || !actions.length) return
		if (move) {
			setIndex(index + move, true)
			playUiSound('nav')
		}
		if (confirm) {
			playUiSound('click')
			select(actions[index])
		}
	}

	window.addEventListener('keydown', (e) => {
		if (e.ctrlKey || e.metaKey || e.altKey) return
		if (el.hidden || !actions.length) return
		// A volume slider keeps its own arrow keys and a volume icon its own Enter; only Tab moves on from them.
		if (e.code !== 'Tab' && e.target.closest?.('.volumes')) return
		if (e.code === 'Tab') {
			const focusable = [
				...buttons,
				...el.querySelectorAll('.volumes :is(button, input), .music-toggle'),
			]
			const current = focusable.indexOf(document.activeElement)
			const direction = e.shiftKey ? -1 : 1
			const next =
				(((current + direction) % focusable.length) + focusable.length) % focusable.length
			e.preventDefault()
			focusable[next].focus()
			return
		}
		if (
			e.code === 'ArrowDown' ||
			e.code === 'ArrowRight' ||
			e.code === 'KeyS' ||
			e.code === 'KeyD'
		) {
			e.preventDefault()
			setIndex(index + 1, true)
			playUiSound('nav')
			return
		}
		if (e.code === 'ArrowUp' || e.code === 'ArrowLeft' || e.code === 'KeyW' || e.code === 'KeyA') {
			e.preventDefault()
			setIndex(index - 1, true)
			playUiSound('nav')
			return
		}
		if (e.code === 'Enter' || e.code === 'Space') {
			e.preventDefault()
			if (e.repeat || (e.code === 'Space' && !allowSpace && !actions[index].checked)) return
			playUiSound('click')
			select(actions[index])
			return
		}
		const a = actions.find((x) => x.key === e.code)
		if (a) {
			e.preventDefault()
			playUiSound('click')
			select(a)
		}
	})

	return {
		show,
		hide,
		handleGamepad,
		setDevice,
		relabel: renderPrompts,
		get visible() {
			return !el.hidden
		},
	}
}
