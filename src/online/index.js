import { createLink } from './link.js'
import { BUILD, MAX_PLAYERS, Net } from './net.js'
import { createOnlineSession } from './online-session.js'
import { createOnlineUi } from './online-ui.js'
import { playerName, seatKey, validName } from './names.js'

// Online play. A started match restarts the running mode under a shared session with the lobby's roster; the link carries it.
// Leaving restarts that mode solo. Online never names the mode, and the mode never learns it is online.
// `join` is a room code from a link: the first frame joins it, and a dead code stays solo with a notice.
export default function online(app, { join = null, open = false, ensureMode = null } = {}) {
	// `/CODE?build=old` in dev fakes a page from an older build than the room's, to see the reload notice.
	const old = import.meta.env?.DEV && new URLSearchParams(location.search).get('build') === 'old'
	const net = new Net({
		build: old ? BUILD - 1 : BUILD,
		capacity: () => app.modes.current?.capacity ?? MAX_PLAYERS,
		validJoinData: (data) =>
			validName(data?.name) && (app.modes.current?.validJoinData?.(data) ?? true),
	})
	const name = playerName()
	let link = null
	let mode = null
	let joining = null
	let restarting = false

	function stop() {
		if (!link) return
		const solo = app.modes.current?.soloStart?.()
		link.dispose()
		link = null
		restarting = true
		try {
			app.modes.start(solo?.mode ?? mode, solo?.args)
		} finally {
			restarting = false
		}
	}

	const session = createOnlineSession(net, {
		modeId: () => app.modes.active,
		roomOptions: () => app.modes.current?.roomOptions?.(),
		joinData: () => ({ ...app.modes.current?.joinData?.(), name }),
		seatKey,
		silent: (peerId) => link?.silent(peerId) ?? true,
		rosterSelections: () => app.modes.current?.roomRoster?.() ?? [],
		hasRoomLobby: () => app.modes.current?.roomLobby === true,
		openSeats: () => app.modes.current?.openSeats?.() ?? false,
		seatLate: (joiner) => app.modes.current?.seatLate?.(joiner) ?? null,
		onSeat: (peerId, id) => link?.seat(peerId, id),
		onChange(state, message) {
			if (link && state && app.session.shared)
				for (const participant of app.modes.current?.roomRoster?.() ?? [])
					if (!state.humans.some((h) => h.id === participant.id))
						app.modes.current?.removeParticipant?.(participant.id)
			ui.render(state, message)
			app.debug.panel?.setInert(!!state)
			showNames(state)
		},
		async onStart(roster, matchId, hostMode, options) {
			if (ensureMode) {
				try {
					await ensureMode(hostMode)
				} catch (error) {
					if (session.state?.matchId !== matchId) return
					session.leave()
					ui.show(`Could not start the host's game: ${error.message}`)
					return
				}
				if (session.state?.matchId !== matchId) return
			}
			link?.dispose()
			link = null
			mode = hostMode
			const previousMode = app.modes.active
			const humans = session.state.humans
			const local = humans.find((h) => h.peerId === net.id)?.id ?? net.id
			try {
				app.modes.start(mode, {
					roster,
					options,
					session: { local: [local], authoritative: net.isHost, shared: true, actions: [] },
				})
			} catch (error) {
				session.leave()
				if (previousMode) app.modes.start(previousMode)
				ui.show(`Could not start the host's game: ${error.message}`)
				return
			}
			link = createLink({
				net,
				matchId,
				roster,
				local,
				peers: humans.filter((h) => h.peerId !== net.id),
				contract: () => app.modes.current,
				intents: app.intents,
				present: app.present,
				onLost(message) {
					session.leave()
					ui.show(message)
				},
				onSilent: (peerId) => net.drop(peerId),
			})
			ui.hide()
			showNames(session.state)
			if (app.modes.current?.roomLobby) session.setRoomPhase(true)
		},
		onAbort(message) {
			stop()
			mode = null
			if (session.state || message) ui.show(message)
		},
		onMessage(type, data, from) {
			link?.receive(type, data, from)
		},
		onBackToLobby() {
			if (!app.modes.current?.returnToLobby?.()) return false
			ui.hide()
			return true
		},
		onPeerLeave(id) {
			const current = app.modes.current
			const removed = current?.removeParticipant?.(id) ?? false
			// A lane that hands the seat to a bot plays on; one that dropped the hero regroups.
			if (
				removed &&
				session.state.humans.length === 1 &&
				!current.roomLobby &&
				!current.openSeats?.()
			)
				current.returnToLobby?.()
			return removed
		},
	})
	const ui = createOnlineUi(session, { inMatch: () => !!link, signal: app.signal })
	if (open) ui.show()
	// The mode labels each human's hero with its sticker name, keyed by participant id.
	function showNames(state) {
		app.modes.current?.names?.(
			Object.fromEntries((state?.humans ?? []).map((h) => [h.id, h.data?.name ?? null])),
		)
	}

	// The panel is a modal: it holds the local player's input, and the solo game under it, but never a shared match.
	app.intents.suspend(() => ui.open)
	app.clock.pause(() => ui.open && !link)
	app.on('session', (next) => {
		if (restarting) return
		if (!next.shared) {
			// Pre-match rooms have no link; a solo run still has to close them. The replacement is already live.
			link?.dispose()
			link = null
			if (session.state) session.leave()
			ui.hide()
			return
		}
		if (!link) return
		ui.hide()
		showNames(session.state)
		if (app.modes.current?.roomLobby != null) session.setRoomPhase(app.modes.current.roomLobby)
	})
	app.on('present', (fact) => link?.record(fact))
	app.system('replicate', ({ dt }) => {
		if (join) joinByLink(join)
		link?.update(dt)
	})
	async function joinByLink(code) {
		join = null
		joining = code
		try {
			await session.join(code)
			// A room that hasn't started has no link or lobby to show it; the panel is its waiting room.
			if (session.state?.matchId === null) ui.show()
		} catch (error) {
			if (session.state) return
			if (error.code === 'stale-build') ui.show(error.message, { reload: true })
			else ui.show(`${error.message.replace(/\.$/, '')}. You're playing solo.`)
		} finally {
			joining = null
		}
	}
	app.on('menu', () => {
		if (link && !ui.open) ui.show()
	})

	const keepalive = setInterval(() => link?.keepalive(), 1000)
	app.debug.expose({
		online: session,
		name,
		// The room the address bar names: the one we're in, or the link's while it is joining.
		get room() {
			return session.state?.code ?? join ?? joining
		},
		get link() {
			return link
		},
	})

	return () => {
		clearInterval(keepalive)
		link?.dispose()
		link = null
	}
}
