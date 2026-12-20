import { playUiSound } from '../core/audio.js'
import { createMusicToggle } from '../core/volume.js'
import { el } from '../core/dom.js'
import { MAX_BOTS } from './online-session.js'
import { MAX_PLAYERS } from './net.js'

// Show the short code. The full link only needs a field if the clipboard is unavailable.
function roomInvite(code) {
	const share = el('div', 'online-share')
	const link = `${location.origin}/${code}`
	el('span', 'selectable', share).textContent = code
	const copy = el('button', 'ink-action', share)
	copy.type = 'button'
	copy.textContent = 'Copy link'
	copy.setAttribute('aria-live', 'polite')
	copy.onblur = () => (copy.textContent = 'Copy link')
	copy.onclick = async () => {
		try {
			await navigator.clipboard.writeText(link)
		} catch {
			// Plain HTTP has no async clipboard. Leave a usable selection if copying fails too.
			if (!share.closest('dialog[open]')) return
			const field = share.querySelector('textarea') ?? el('textarea', '', share)
			field.readOnly = true
			field.value = link
			field.setAttribute('aria-label', 'Copy this room link')
			field.focus()
			field.select()
			try {
				if (!document.execCommand?.('copy')) return
			} catch {
				return // The link stays selected for manual copying.
			}
			copy.focus()
		}
		share.querySelector('textarea')?.remove()
		copy.textContent = 'Copied'
	}
	return share
}

// `inMatch()` is true while a match runs under the panel: Escape then resumes it rather than leaving.
export function createOnlineUi(session, { inMatch = () => false, signal } = {}) {
	const panel = el('dialog', 'online-panel dialog-card', document.body)
	panel.setAttribute('aria-labelledby', 'online-title')
	const music = createMusicToggle(panel)
	let busy = null
	let error = ''
	let joinCode = ''
	let hostPublic = true
	// This page's build is older than the room's: the only way in is a reload.
	let stale = false
	// Screens own their entry markup; delegation also reaches entries in fresh mode runs.
	document.addEventListener(
		'click',
		(event) => {
			if (!event.target.closest('.online-entry')) return
			error = ''
			stale = false
			render()
			open()
		},
		{ signal },
	)
	signal?.addEventListener('abort', () => panel.remove(), { once: true })
	// The result card's curtain marks every other body child inert, this panel included; opening over it must lift that.
	function open() {
		panel.inert = false
		if (!panel.open) {
			panel.showModal()
			playUiSound('menuOpen')
		}
	}
	panel.addEventListener('close', () => playUiSound('menuClose'))
	panel.addEventListener('cancel', (event) => {
		event.preventDefault()
		if (inMatch()) panel.close()
		else leave()
	})
	panel.addEventListener('keydown', (event) => event.stopPropagation())
	// A modal owns the keyboard even when focus slips outside it (a backdrop click): Enter must not reach the result card underneath.
	window.addEventListener(
		'keydown',
		(event) => {
			if (panel.open && !(event.target instanceof Node && panel.contains(event.target)))
				event.stopImmediatePropagation()
		},
		{ capture: true, signal },
	)
	panel.addEventListener('keyup', (event) => event.stopPropagation())
	function leave() {
		busy = null
		session.leave()
		panel.close()
	}
	function button(text, action, disabled = false) {
		const btn = el('button', 'ink-action')
		btn.type = 'button'
		btn.textContent = text
		btn.disabled = disabled || !!busy
		btn.onclick = async () => {
			if (busy || !btn.isConnected) return
			error = ''
			stale = false
			busy = btn
			render()
			try {
				await action()
			} catch (e) {
				if (busy !== btn) return
				error = e.message
				stale = e.code === 'stale-build'
			}
			if (busy !== btn) return
			busy = null
			render()
		}
		return btn
	}
	function primary(text, action) {
		const btn = button(text, action)
		btn.className = 'court-action online-primary'
		btn.autofocus = true
		return btn
	}
	function render(state = session.state, message = '') {
		if (message) error = message
		// A public host publishes its roster before registration and startup finish.
		if (busy && !inMatch()) state = null
		const children = []
		const sameLobby = panel.open && state && panel.dataset.lobbyCode === state.code
		const heading = document.createElement('h1')
		heading.id = 'online-title'
		heading.textContent = state ? `${state.public ? 'Public' : 'Private'} lobby` : 'Play online'
		children.push(heading)
		const actions = el('div', 'actions')
		if (!state) {
			const choices = el('div', 'online-choices')
			const quick = document.createElement('section')
			quick.append(primary('Play', () => session.quickJoin()))
			const join = document.createElement('form')
			const input = document.createElement('input')
			input.name = 'code'
			input.placeholder = 'Code'
			input.setAttribute('aria-label', 'Lobby code')
			input.maxLength = 12
			input.value = joinCode
			input.autocomplete = 'off'
			input.autocapitalize = 'characters'
			input.spellcheck = false
			input.required = true
			input.disabled = !!busy
			const joinButton = button('Join', () => session.join(joinCode.trim()), !joinCode.trim())
			input.oninput = () => {
				joinCode = input.value
				joinButton.disabled = !!busy || !joinCode.trim()
			}
			join.onsubmit = (event) => {
				event.preventDefault()
				if (!joinButton.disabled) joinButton.click()
			}
			join.append(input, joinButton)
			const host = el('section', 'online-host')
			const visibility = el('div', 'online-visibility', host)
			visibility.setAttribute('role', 'group')
			visibility.setAttribute('aria-label', 'Who can join')
			for (const [name, isPublic] of [
				['Public', true],
				['Private', false],
			]) {
				const choice = el('button', 'ink-action', visibility)
				choice.type = 'button'
				choice.textContent = name
				choice.disabled = !!busy
				choice.setAttribute('aria-pressed', String(hostPublic === isPublic))
				choice.onclick = () => {
					hostPublic = isPublic
					render()
				}
			}
			host.append(button('New game', () => session.host(hostPublic)))
			choices.append(quick, join, host)
			children.push(choices)
		} else {
			const share = sameLobby && panel.querySelector('.online-share')
			const players = el('p', 'line online-players')
			const count = `${state.humans.length}/${state.capacity ?? MAX_PLAYERS}`
			players.textContent = `${count} players`
			children.push(share || roomInvite(state.code), players)
			const who = (human) => human.data?.name ?? `Player ${state.humans.indexOf(human) + 1}`
			// A walk-around lobby has no roster rows, so the names stand alone.
			if (state.liveLobby || state.phase === 'match') {
				const names = el('span', 'online-names', players)
				names.textContent = state.humans
					.map(
						(human) =>
							`${who(human)}${human.peerId === session.net.id ? ' (you)' : human.peerId === state.hostId ? ' (host)' : ''}`,
					)
					.join(', ')
			}
			const editable = session.net.isHost && state.phase === 'lobby'
			// A walk-around lobby manages its own teams and bots.
			for (const human of state.liveLobby ? [] : state.humans) {
				const label = document.createElement('label')
				label.textContent = `${who(human)}${human.peerId === session.net.id ? ' (you)' : human.peerId === state.hostId ? ' (host)' : ''} `
				const select = document.createElement('select')
				select.setAttribute(
					'aria-label',
					`Team for ${human.peerId === session.net.id ? 'you' : who(human)}`,
				)
				for (const team of ['A', 'B']) {
					const option = document.createElement('option')
					option.value = team
					option.textContent = `Team ${team}`
					select.append(option)
				}
				select.value = human.team
				select.disabled = !editable
				select.onchange = () => {
					session.setTeam(human.id, select.value)
				}
				label.append(select)
				children.push(label)
			}
			for (const team of state.liveLobby ? [] : ['A', 'B']) {
				const existing = sameLobby && panel.querySelector(`label[data-bot-team="${team}"]`)
				const label = existing || document.createElement('label')
				if (!existing) {
					label.dataset.botTeam = team
					label.textContent = `Team ${team} bots `
				}
				const input = existing ? label.querySelector('input') : document.createElement('input')
				input.type = 'number'
				input.min = '0'
				input.max = String(MAX_BOTS)
				if (document.activeElement !== input || !editable) input.value = state.bots[team]
				input.setAttribute('aria-label', `Team ${team} bots`)
				input.disabled = !editable
				input.onchange = () => {
					try {
						session.setBots(team, Number(input.value))
					} catch (e) {
						error = e.message
						render()
					}
				}
				if (!existing) label.append(input)
				children.push(label)
			}
			if (inMatch() && (state.liveLobby || state.phase === 'match')) {
				actions.append(primary('Resume', () => panel.close()))
				if (session.net.isHost && state.phase === 'match')
					actions.append(button('Back to lobby', () => session.backToLobby()))
			} else if (state.phase === 'lobby') {
				const canStart = ['A', 'B'].every(
					(team) => state.bots[team] > 0 || state.humans.some((p) => p.team === team),
				)
				if (session.net.isHost)
					actions.append(button('Start match', () => session.start(), !canStart))
				const hint = el('p', 'line')
				hint.textContent = !canStart
					? 'Both teams need at least one human or bot.'
					: session.net.isHost
						? state.modeId === 'dodgeball'
							? 'First team to win two rounds wins the match.'
							: 'Start everyone in the host’s game.'
						: 'Waiting for the host to start.'
				children.push(hint)
			}
		}
		const status = el('p', 'line')
		status.setAttribute('role', 'status')
		status.textContent = error || (busy ? 'Connecting…' : state?.message || '')
		// Out of a lobby the panel is only a menu, so it closes from the corner; leaving a lobby stays a real button.
		const back = el('button', 'ink-action')
		back.type = 'button'
		back.textContent = state ? (state.phase === 'match' ? 'Leave match' : 'Leave lobby') : '×'
		back.onclick = leave
		if (state) actions.append(back)
		else {
			if (stale) actions.append(button('Reload', () => location.reload()))
			back.classList.add('ink-close', 'online-close')
			back.setAttribute('aria-label', 'Close')
			children.unshift(back)
		}
		children.push(status, actions, music)
		// Keep the invite and bot controls mounted across roster updates.
		const focusPrimary = sameLobby && document.activeElement?.classList.contains('online-primary')
		const previousChildren = [...panel.children]
		for (const child of previousChildren) if (!children.includes(child)) child.remove()
		children.forEach((child, index) => {
			if (panel.children[index] !== child) panel.insertBefore(child, panel.children[index] || null)
		})
		panel.dataset.lobbyCode = state?.code || ''
		if (focusPrimary) actions.querySelector('.online-primary')?.focus()
	}
	return {
		render,
		get open() {
			return panel.open
		},
		show(message = '', { reload = false } = {}) {
			error = message
			stale = reload
			render()
			open()
		},
		hide() {
			panel.close()
		},
	}
}
