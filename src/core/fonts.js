// Canvas can't use var(). Read the same role as the DOM, at the point of drawing.
export function fontFamily(role) {
	return (
		getComputedStyle(document.documentElement).getPropertyValue(`--${role}-font`).trim() || 'serif'
	)
}

// Cached textures need another pass after the first load and after a live font change.
export function watchFont(role, draw) {
	let active = true
	const refresh = () => {
		document.fonts?.load(`64px ${fontFamily(role)}`).then(
			() => {
				if (active) draw()
			},
			() => {},
		)
	}
	refresh()
	document.addEventListener(`font:${role}`, refresh)
	return () => {
		active = false
		document.removeEventListener(`font:${role}`, refresh)
	}
}
