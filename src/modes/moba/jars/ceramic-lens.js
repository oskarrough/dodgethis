import { el } from '../../../core/dom.js'
import { keyCapHtml } from '../../../core/keycap.js'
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
export function createCeramicLens(signal) {
	const lens = { ...defaults }
	const preset = new URLSearchParams(location.search).get('lens')
	if (preset === null || signal.aborted) return lens

	const panel = el(
		'aside',
		'ceramic-lens',
		document.body,
		`
		<i class="jars-tone" aria-hidden="true"></i>
		<header>
			<button aria-controls="lens-controls">Lens</button>
			<div role="group" aria-label="Compare" aria-keyshortcuts="L" title="Compare original and tuned (L)">
				<button>Original</button><button>Tuned</button>${keyCapHtml('L')}
			</div>
		</header>
		<div id="lens-controls"></div>`,
	)
	panel.setAttribute('aria-label', 'Camera lens')
	const [fold, original, tuned] = panel.querySelectorAll('button')
	const controls = panel.querySelector('#lens-controls')
	const [mode, ...values] = preset.split('-')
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
	function expand(open) {
		controls.hidden = !open
		fold.setAttribute('aria-expanded', open)
	}
	refresh()
	expand(!matchMedia('(max-width: 640px), (max-height: 480px)').matches)
	fold.onclick = () => expand(controls.hidden)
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

	panel.onkeydown = (event) => {
		event.stopPropagation()
		if (event.key === 'Escape') {
			expand(false)
			event.target.blur()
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
			if (event.target !== document.body && !panel.contains(event.target)) return
			if (!panel.getClientRects().length) return
			event.stopPropagation()
			if (!event.repeat) (lens.enabled ? original : tuned).click()
		},
		{ capture: true, signal },
	)
	signal.addEventListener('abort', () => panel.remove(), { once: true })
	return lens
}
