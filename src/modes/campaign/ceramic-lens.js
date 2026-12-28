import { el } from '../../core/dom.js'
import { keyCapHtml } from '../../core/keycap.js'
import './ceramic-lens.css'

const defaults = {
	enabled: true,
	focus: 14,
	blur: 0.45,
	grain: 0.32,
	scratches: 0.18,
	warmth: 0.25,
}
const fields = ['focus', 'blur', 'grain', 'scratches', 'warmth']

// The link uses the marks on the dials: on-14-45-32-18-25, in metres then percentages.
export function createCeramicLens(signal, tools) {
	const lens = { ...defaults }
	const preset = new URLSearchParams(location.search).get('lens')
	const disclosure = el(
		'details',
		'jars-lens',
		tools,
		`
		<summary class="paper-tile" aria-label="Lens" title="Lens"><svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
			<circle cx="16" cy="16" r="13"/>
			<path d="M28 10.8H13 M26.5 23.8L19 10.8 M14.5 29L22 16 M4 21.2H19 M5.5 8.2L13 21.2 M17.5 3L10 16"/>
		</svg></summary>`,
	)
	disclosure.name = 'jars-tools'
	disclosure.open = preset !== null

	const panel = el(
		'aside',
		'ceramic-lens',
		disclosure,
		`
		<i class="jars-tone" aria-hidden="true"></i>
		<header>
			<span>Lens</span>
			<div role="group" aria-label="Compare" aria-keyshortcuts="L" title="Compare original and tuned (L)">
				<button>Original</button><button>Tuned</button>${keyCapHtml('L')}
			</div>
		</header>
		<div id="lens-controls"></div>`,
	)
	panel.setAttribute('aria-label', 'Camera lens')
	const [original, tuned] = panel.querySelectorAll('button')
	const controls = panel.querySelector('#lens-controls')
	const [mode, ...values] = (preset ?? '').split('-')
	lens.enabled = mode !== 'off'
	const dials = fields.map((field, i) => {
		const label = field[0].toUpperCase() + field.slice(1)
		const row = el(
			'label',
			'',
			controls,
			`${label}<input type="range" aria-label="${label}"><span></span>`,
		)
		const dial = row.querySelector('input')
		const focus = field === 'focus'
		const scale = focus ? 1 : 100
		dial.min = focus ? 2 : 0
		dial.max = focus ? 60 : 100
		if (focus) row.title = 'The background softens beyond this distance.'
		if (/^\d{1,3}$/.test(values[i])) {
			dial.value = values[i]
			lens[field] = dial.valueAsNumber / scale
		}
		function readout() {
			dial.value = Math.round(lens[field] * scale)
			const text = dial.value + (focus ? ' m' : '%')
			dial.setAttribute('aria-valuetext', text)
			row.lastElementChild.textContent = text
		}
		dial.oninput = () => {
			lens[field] = dial.valueAsNumber / scale
			lens.enabled = true
			readout()
			refresh()
		}
		readout()
		return { dial, readout }
	})
	const footer = el('footer', '', controls)
	const reset = el('button', '', footer, 'Reset')
	const copy = el('button', '', footer, 'Copy link')
	copy.setAttribute('aria-live', 'polite')

	function refresh() {
		original.setAttribute('aria-pressed', !lens.enabled)
		tuned.setAttribute('aria-pressed', lens.enabled)
		copy.textContent = 'Copy link'
	}
	function save() {
		const url = new URL(location.href)
		const values = dials.map(({ dial }) => dial.value)
		url.searchParams.set('lens', [lens.enabled ? 'on' : 'off', ...values].join('-'))
		if (url.href !== location.href) history.replaceState(history.state, '', url)
		return url.href
	}
	refresh()
	original.onclick = tuned.onclick = (event) => {
		lens.enabled = event.currentTarget === tuned
		refresh()
		save()
	}
	reset.onclick = () => {
		Object.assign(lens, defaults)
		for (const { readout } of dials) readout()
		refresh()
		save()
	}
	// Commit on release, not every pixel of a drag: browsers throttle history writes.
	controls.onchange = save
	copy.onclick = async () => {
		const link = save()
		try {
			await navigator.clipboard.writeText(link)
		} catch {
			if (signal.aborted) return
			// Plain HTTP on the tailnet has no async clipboard.
			const field = el('input', '', panel)
			field.readOnly = true
			field.value = link
			field.select()
			const copied = document.execCommand?.('copy')
			field.remove()
			copy.focus()
			if (!copied) return window.prompt('Copy the lens link', link)
		}
		if (!signal.aborted) copy.textContent = 'Copied'
	}

	disclosure.onkeydown = (event) => {
		event.stopPropagation()
		if (event.key === 'Escape') {
			disclosure.open = false
			disclosure.querySelector('summary').focus()
		}
	}
	for (const type of ['keyup', 'pointerdown', 'pointermove', 'mousedown', 'click', 'wheel'])
		panel.addEventListener(type, (event) => event.stopPropagation(), { signal })
	window.addEventListener(
		'keydown',
		(event) => {
			if (
				event.code !== 'KeyL' ||
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.isComposing
			)
				return
			if (event.target !== document.body && !disclosure.contains(event.target)) return
			if (document.pointerLockElement || !disclosure.getClientRects().length) return
			event.stopPropagation()
			if (!event.repeat) (lens.enabled ? original : tuned).click()
		},
		{ capture: true, signal },
	)
	return lens
}
