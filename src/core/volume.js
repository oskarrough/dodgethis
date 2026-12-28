// The music tile belongs to the menu, not the canvas behind it. The sliders and every menu
// use the same levels; the speaker in a live game still cuts the whole output.
import { auditionMusic, getVolume, onVolumeChange, playUiSound, setVolume } from './audio.js'
import { el } from './dom.js'
import './volume.css'

const SPEAKER =
	'<path d="M2.5 9h4L12 4v16l-5.5-5h-4z"/><path class="waves" d="M16 9a4.2 4.2 0 0 1 0 6M19.5 5.5a9 9 0 0 1 0 13"/>'
const NOTE = '<circle cx="7" cy="17.5" r="3"/><path d="M10 17.5V4.5c3.5 0 5.5 1.8 5.5 5"/>'
const CROSS = '<path class="cross" d="M16 9l5.5 6M21.5 9L16 15"/>'
const KINDS = [
	{ kind: 'sound', name: 'Sound', icon: SPEAKER },
	{ kind: 'music', name: 'Music', icon: NOTE },
]
const before = { sound: 1, music: 1 } // the level an icon brings back after muting

function toggleVolume(kind) {
	const level = getVolume(kind)
	if (level > 0) before[kind] = level
	setVolume(kind, level > 0 ? 0 : before[kind])
}

function renderMusic(button) {
	const muted = getVolume('music') === 0
	button.title = muted ? 'Unmute music' : 'Mute music'
	button.setAttribute('aria-label', button.title)
	button.setAttribute('aria-pressed', String(muted))
}

onVolumeChange((kind) => {
	if (kind === 'music') globalThis.document?.querySelectorAll('.music-toggle').forEach(renderMusic)
})

export function createMusicToggle(parent) {
	const button = el(
		'button',
		'paper-tile mute music-toggle',
		parent,
		`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NOTE}</svg>`,
	)
	button.type = 'button'
	button.addEventListener('keydown', (event) => {
		// Confirm the button, not the selected map or the next round.
		if (event.key === 'Enter' || event.code === 'Space') event.stopPropagation()
	})
	button.addEventListener('click', (event) => {
		toggleVolume('music')
		if (event.detail > 0) button.blur() // Give Enter back to the menu after a pointer click.
	})
	renderMusic(button)
	return button
}

// Menus are rebuilt, but there is only one music preview. A cancelled drag falls silent at once.
let previewPointer = null
let quiet = 0
function stopPreview() {
	clearTimeout(quiet)
	previewPointer = null
	window.removeEventListener('pointerup', finishDrag)
	window.removeEventListener('pointercancel', finishDrag)
	window.removeEventListener('blur', stopPreview)
	auditionMusic(false)
}
function hear(hold = 1200) {
	auditionMusic(true)
	clearTimeout(quiet)
	window.addEventListener('blur', stopPreview)
	if (previewPointer === null) quiet = setTimeout(stopPreview, hold)
}
function startDrag(event) {
	previewPointer = event.pointerId
	window.addEventListener('pointerup', finishDrag)
	window.addEventListener('pointercancel', finishDrag)
	hear()
}
function finishDrag(event) {
	if (event.pointerId !== previewPointer) return
	previewPointer = null
	if (event.type === 'pointerup') hear(600)
	else stopPreview()
}

// Builds the controls into `parent` (inserted before `ref` when given) and returns the row.
export function createVolumes(parent, ref = null) {
	const root = el('div', 'volumes')
	const rows = KINDS.map(({ kind, name, icon }) => {
		const row = el('div', 'volume', root)
		// Music already has its button in the corner; the small note only labels the slider.
		const symbol = el(
			kind === 'music' ? 'span' : 'button',
			'volume-icon',
			row,
			`<svg viewBox="0 0 24 24" aria-hidden="true">${icon}${CROSS}</svg>`,
		)
		if (kind === 'sound') symbol.type = 'button'
		const slider = el('input', 'volume-slider', row)
		Object.assign(slider, { type: 'range', min: 0, max: 1, step: 0.05 })
		slider.setAttribute('aria-label', `${name} volume`)
		let nudged = 0
		if (kind === 'music') slider.addEventListener('pointerdown', startDrag)
		slider.addEventListener('input', () => {
			if (kind === 'music') hear()
			const level = Number(slider.value)
			setVolume(kind, level)
			if (level > 0) before[kind] = level
			// Sound has no song to hear it by, so a tick lets you judge the level (not more than ~12 a second).
			const now = performance.now()
			if (kind === 'sound' && now - nudged > 80) {
				nudged = now
				playUiSound('nav')
			}
		})
		if (kind === 'music') createMusicToggle(parent).addEventListener('click', () => hear())
		else
			symbol.addEventListener('click', () => {
				toggleVolume(kind)
				if (getVolume(kind) > 0) playUiSound('switch')
			})
		return { kind, name, row, symbol, slider }
	})
	function render() {
		for (const { kind, name, row, symbol, slider } of rows) {
			const level = getVolume(kind)
			slider.value = level
			slider.style.setProperty('--fill', `${level * 100}%`)
			row.classList.toggle('muted', level === 0)
			if (kind === 'music') continue
			symbol.setAttribute(
				'aria-label',
				level === 0 ? `Unmute ${name.toLowerCase()}` : `Mute ${name.toLowerCase()}`,
			)
			symbol.setAttribute('aria-pressed', String(level === 0))
		}
	}
	render()
	parent.insertBefore(root, ref)
	// The menu is rebuilt each time it opens; this row goes with it, and stops listening on the next change.
	const stop = onVolumeChange(() => (root.isConnected ? render() : stop()))
	return root
}
