import { el } from './dom.js'

// Player feedback from the speech-bubble tile, top right: one text box, posted to dodgethis' inkast list.
// The send URL is public by design (anyone can add to the list, only its owner reads it); the read key never ships.
// Ported from NK GTA's Post app (oskarrough/nkgta src/feedback.js).
const INKAST = 'https://inkast.0sk.ar/xnhkphxn'
const MAX_TEXT = 2000
const MAX_BYTES = 4000 // inkast takes up to 4 KB a string

export function shortAgent(ua, touch = false) {
	const browser = /(Firefox|Edg|OPR|Chrome|Version)\/(\d+)/.exec(ua)
	const name = !browser
		? 'browser'
		: ({ Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[browser[1]] ?? browser[1])
	const os = /Android|iPhone|iPad|Windows|Mac OS X|Linux/.exec(ua)?.[0] ?? 'unknown'
	return `${name}${browser ? ` ${browser[2]}` : ''} · ${os}${touch ? ' · touch' : ''}`
}

// Copies text where the clipboard API is missing (plain HTTP on the LAN) through a field, and
// only then asks by hand. Resolves true only when something was really copied.
export async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text)
		return true
	} catch {
		const field = document.createElement('input')
		field.readOnly = true
		field.value = text
		field.style.cssText = 'position:fixed;left:-999px;top:0'
		document.body.append(field)
		field.select()
		const copied = !!document.execCommand?.('copy')
		field.remove()
		if (!copied) window.prompt('Copy the link', text)
		return copied
	}
}

// The player's words first, then where they were, so a reader can find the spot again.
export function feedbackText(text, context) {
	const lines = Object.entries(context).map(([key, value]) => `${key}: ${value ?? '-'}`)
	let body = text.trim().slice(0, MAX_TEXT)
	const tail = `\n\n${lines.join('\n')}`
	const encoder = new TextEncoder()
	while (body && encoder.encode(body + tail).length > MAX_BYTES) body = body.slice(0, -50)
	return body + tail
}

// `button` opens and closes the box; `context()` says where the player is when they send.
// `place()` is a spot in the world, `{ name, url }`, or nothing: taken when the box opens, shown with a
// Copy link, and sent with the words as `place` and `location`.
export function createPlayerFeedback(button, { context, place = () => null }) {
	const form = el(
		'form',
		'player-feedback',
		document.body,
		`<textarea maxlength="${MAX_TEXT}" rows="5" placeholder="What went wrong, what felt off, what is missing?" aria-label="Feedback"></textarea>
		<p>Anyone can read what is sent here: it becomes a public GitHub issue, so leave out anything private. The page address, the screen you are on and your browser are sent with it.</p>
		<div class="place" hidden><span></span><button type="button">Copy link</button></div>
		<p class="place-note" hidden>The place you stand in the game, with the way you look, is sent too, as a link back to it.</p>
		<div><small role="status"></small><button type="submit">Send</button></div>`,
	)
	form.hidden = true
	const field = form.querySelector('textarea')
	const note = form.querySelector('small')
	const send = form.querySelector('button[type=submit]')
	const row = form.querySelector('.place')
	const rowText = row.querySelector('span')
	const copy = row.querySelector('button')
	const placeNote = form.querySelector('.place-note')
	let here = null
	function show(open) {
		if (open && form.hidden) {
			here = place()
			row.hidden = placeNote.hidden = !here
			if (here) rowText.textContent = here.name
			copy.textContent = 'Copy link'
		}
		form.hidden = !open
		button.setAttribute('aria-expanded', String(open))
		if (open) field.focus()
		else button.blur() // keep Space and Enter for the game
	}
	button.setAttribute('aria-expanded', 'false')
	button.addEventListener('click', () => show(form.hidden))
	// Typing here is not playing: keys stop at the box.
	for (const type of ['keydown', 'keyup']) form.addEventListener(type, (e) => e.stopPropagation())
	form.addEventListener('keydown', (e) => {
		if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit()
		if (e.key === 'Escape') show(false)
	})
	copy.addEventListener('click', async () => {
		copy.textContent = (await copyText(here.url)) ? 'Copied' : 'Copy failed'
	})
	field.addEventListener('input', () => (note.textContent = ''))
	form.addEventListener('submit', (e) => {
		e.preventDefault()
		const text = field.value.trim()
		if (!text) return field.focus()
		send.disabled = true
		note.textContent = 'Sending…'
		fetch(INKAST, {
			method: 'POST',
			body: feedbackText(text, {
				...context(),
				...(here && { place: here.name, location: here.url }),
			}),
		})
			.then((res) => {
				if (!res.ok) throw new Error(res.status)
				field.value = ''
				note.textContent = 'Sent. Thank you.'
			})
			.catch(() => (note.textContent = 'Not sent. Try again in a moment.'))
			.finally(() => (send.disabled = false))
	})
}
