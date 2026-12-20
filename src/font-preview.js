import './font-preview.css'
import { fontFamily } from './core/fonts.js'

const cuts = ['0', '10', '20', '35', '50', '70', '100']
const styles = ['Regular', 'Bold', 'Italic']
const roles = {
	title: 'Title',
	subtitle: 'Subtitle',
	action: 'Action',
	body: 'Body',
	key: 'Key',
	number: 'Number',
}
const defaults = new Map(
	Object.keys(roles).map((role) => {
		const [, cut, style] = fontFamily(role).split(',')[0].split('-')
		return [role, { cut, style }]
	}),
)
const root = document.documentElement
const panel = document.createElement('aside')
panel.id = 'font-preview'
panel.setAttribute('aria-label', 'Redaction preview')
const buttons = (name, options) =>
	options.map((value) => `<button data-${name}="${value}">${value}</button>`).join('')
panel.innerHTML = `
 <button id="font-toggle" title="Toggle font preview (F2)">Aa · F2</button>
 <section>
 <header>Redaction <button id="font-hide">Hide · F2</button></header>
 <div class="font-roles">${buttons('role', Object.keys(roles))}</div>
 <div>${buttons('cut', cuts)}</div>
 <div>${buttons('style', styles)}</div>
 <footer><button id="font-clear">Default</button><button id="font-reset">Reset all</button><button id="font-copy">Copy link</button></footer>
 <output></output>
 </section>`
document.body.append(panel)
const status = panel.querySelector('output')
const faces = new Map()
const picks = new Map()
let target = 'title'
const choice = (role) => picks.get(role) ?? defaults.get(role)

function load(cut, style) {
	const family = `Redaction-${cut}-${style}`
	if (!faces.has(family)) {
		let face = [...document.fonts].find((f) => f.family === family)
		if (!face) {
			face = new FontFace(family, `url(/fonts/${family.toLowerCase()}.woff2)`)
			document.fonts.add(face)
		}
		faces.set(family, face)
		face.load().then(render, render)
	}
	return faces.get(family)
}

// The address is the whole preset. No saved overrides on ordinary game links.
function render() {
	const current = choice(target)
	for (const button of panel.querySelectorAll('[data-role]')) {
		const role = button.dataset.role
		const pick = choice(role)
		button.innerHTML = `${roles[role]}<small>${pick.cut} ${pick.style}</small>`
		button.setAttribute('aria-pressed', role === target)
	}
	for (const button of panel.querySelectorAll('[data-cut], [data-style]')) {
		const { cut, style } = button.dataset
		button.setAttribute('aria-pressed', cut ? cut === current.cut : style === current.style)
	}
	const url = new URL(location.href)
	const preset = []
	const waiting = []
	const failed = []
	for (const role of Object.keys(roles)) {
		const property = `--${role}-font`
		const pick = picks.get(role)
		let value = ''
		if (pick) {
			const { cut, style } = pick
			preset.push(`${role}-${cut}-${style}`)
			const face = load(cut, style)
			if (face.status === 'loaded') value = `${face.family}, serif`
			else if (face.status === 'error') failed.push(roles[role])
			else {
				waiting.push(roles[role])
				continue
			}
		}
		if (root.style.getPropertyValue(property) !== value) {
			root.style.setProperty(property, value)
			document.dispatchEvent(new Event(`font:${role}`))
		}
	}
	status.textContent = failed.length
		? `Failed to load: ${failed.join(', ')}`
		: waiting.length
			? `Loading ${waiting.join(', ')}…`
			: ''
	url.searchParams.set('fonts', preset.join('.'))
	if (url.href !== location.href) history.replaceState(history.state, '', url)
}
function toggle() {
	panel.classList.toggle('folded')
}
window.addEventListener(
	'keydown',
	(e) => {
		if (e.key !== 'F2') return
		e.preventDefault()
		e.stopImmediatePropagation()
		if (!e.repeat) toggle()
	},
	true,
)
panel.addEventListener('keydown', (e) => e.stopPropagation())
panel.addEventListener('click', async (e) => {
	const button = e.target.closest('button')
	if (!button) return
	if (e.detail) button.blur()
	const { role, cut, style } = button.dataset
	if (role) target = role
	else if (cut || style) {
		const current = choice(target)
		picks.set(target, {
			cut: cut ?? current.cut,
			style: style ?? current.style,
		})
	} else if (button.id === 'font-clear') picks.delete(target)
	else if (button.id === 'font-reset') picks.clear()
	else if (button.id === 'font-copy') {
		try {
			await navigator.clipboard.writeText(location.href)
			status.textContent = 'Link copied'
		} catch {
			window.prompt('Copy the preview link', location.href)
		}
		return
	} else return toggle()
	render()
})
for (const entry of new URLSearchParams(location.search).get('fonts').split('.')) {
	const [id, cut, style] = entry.split('-')
	const role = { keys: 'key', hint: 'body', display: 'title' }[id] ?? id
	if (Object.hasOwn(roles, role) && cuts.includes(cut) && styles.includes(style))
		picks.set(role, { cut, style })
}
render()
