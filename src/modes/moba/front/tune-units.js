// Home controls use pixels and screen fractions, not world metres.
// Shared with ../tune-units.js so Home never pulls all-tunes.js while check-tune-units.js validates one table.
export const frontUnits = {
	'front.skyFade': 's',
	'front.loading.preview': 's',
	'front.loading.creep': 'fraction',
	'front.loading.line': 'fraction',
	'front.loading.pastel': 'fraction',
	'front.loading.riseEnd': 'fraction',
	'front.loading.pitchEnd': 'fraction',
	'front.loading.uiFadeEnd': 'fraction',
	'front.loading.fitMargin': 'multiplier',
	'front.loading.arcHeight': 'height m',
	'front.loading.back': 'm',
	'front.loading.targetY': 'height m',
	'front.shot.ease': 'multiplier',
	'front.shot.depth': 'multiplier',
	'front.shot.splash.lift': 'px',
	'front.shot.lobby.lift': 'px',
	'front.shot.apex.lift': 'px',
	'front.shot.splash.zoom': 'multiplier',
	'front.shot.lobby.zoom': 'multiplier',
	'front.shot.apex.zoom': 'multiplier',
	'front.parallax.depth': 'fraction',
	'front.parallax.settle': 'px',
	'front.tile.snap': 's',
	'front.tile.press': 's',
	'front.tile.lift': 'px',
	'front.tile.tilt': 'deg',
	'front.tile.wash': 'fraction',
	'front.tile.drop': 's',
	'front.tile.pop': 's',
	'front.skin.line': 'px',
	'front.skin.shadow': 'px',
	'front.skin.ring': 'px',
	'front.skin.cut': 'px',
	'front.mist.period': 's',
	'front.dusk.amount': 'fraction',
	'front.deny.shake': 's',
}

// Leaf field defaults read by front's own tune folders.
const frontFieldUnits = {
	...frontUnits,
	duration: 's',
	dur: 's',
	time: 's',
	response: 's',
	height: 'height m',
	fov: 'deg',
	freq: 'Hz',
	slideTo: 'Hz',
	gain: 'fraction',
	opacity: 'fraction',
	scale: 'multiplier',
}

function resolveFrontUnit(path) {
	const parts = path.split('.')
	for (let end = parts.length; end > 0; end--)
		for (let start = 0; start < end; start++) {
			const key = parts.slice(start, end).join('.')
			if (Object.hasOwn(frontFieldUnits, key)) return frontFieldUnits[key]
		}
}

export function tuneUnitResolver(root) {
	const paths = new WeakMap()
	function walk(object, path) {
		if (!object || typeof object !== 'object') return
		paths.set(object, path)
		for (const [key, value] of Object.entries(object))
			if (value && typeof value === 'object') walk(value, [...path, key])
	}
	walk(root, [])
	return (object, key) => {
		const path = paths.get(object)
		return path && resolveFrontUnit([...path, key].join('.'))
	}
}
