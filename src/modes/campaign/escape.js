// A native unlock can precede its Escape keydown. Keyup ends that gesture;
// expire the guard too, since some browsers swallow both keyboard events.
export function captureEscape(signal, editing, onEscape) {
	let unlockedAt = -Infinity
	const capture = { capture: true, signal }
	window.addEventListener('keydown', onKeyDown, capture)
	window.addEventListener('keyup', onKeyUp, capture)
	function onKeyDown(e) {
		if (e.code !== 'Escape' || editing() || e.defaultPrevented || e.isComposing) return
		if (e.ctrlKey || e.metaKey || e.altKey) return
		if (e.target.closest?.('dialog[open], .player-feedback, .tuner')) return
		e.preventDefault()
		e.stopPropagation()
		if (e.repeat || e.timeStamp - unlockedAt < 120) return
		onEscape()
	}
	function onKeyUp(e) {
		if (e.code === 'Escape') unlockedAt = -Infinity
	}
	return function nativeUnlock(e) {
		unlockedAt = e.timeStamp
	}
}
