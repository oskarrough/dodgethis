import { playUse } from '../modes/moba/front/sounds.js'
import { createControls } from './controls.js'
import { applySkin, paintedCard, paintedEdge, paintedWash } from '../modes/moba/front/skin.js'
import { tune } from '../modes/moba/front/tune.js'

export function applyTiles(target) {
	for (const [key, unit] of [
		['snap', 's'],
		['hover', 's'],
		['press', 's'],
		['lift', 'px'],
		['scale', ''],
		['tilt', 'deg'],
		['wash', ''],
	])
		target.style.setProperty('--tile-' + key, tune.tile[key] + unit)
	applySkin(target)
}

export const bonusPaper = `<svg class="front-paper" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon vector-effect="non-scaling-stroke" points="2,5 55,8 98,3 97,50 99,95 45,92 1,97 3,44"/></svg>`

export const cardLayers = (i) =>
	`${paintedCard(i)}<span class="skin-sheet"></span><span class="skin-ring"></span><span class="skin-face"></span>`

export function tileHtml(tile, i) {
	const route = tile.mode ? `data-mode="${tile.mode}"` : `data-destination="${tile.destination}"`
	return `<button type="button" class="front-tile skin-card" ${route} ${tile.map ? `data-map="${tile.map}"` : ''} data-light="${tune.skin.light[tile.map] ?? tune.skin.light.bonus}" style="--wash: ${tune.skin.wash[tile.map] ?? tune.skin.wash.bonus}">${cardLayers(i)}<span class="front-tile-art front-tile-cut">${tile.picture}${paintedEdge(i)}</span><span class="front-tile-label skin-title">${paintedWash(i)}<span class="front-tile-name">${tile.name}</span>${tile.who ? `<small class="front-tile-who">${tile.who}</small>` : ''}</span></button>`
}

// A single selection follows the pointer, keyboard focus or controller, without a cue on entry.
// `move(index, entry)` takes over the cursor's sound; it hears every point, the first as `entry`.
export function tileControls(
	app,
	run,
	buttons,
	{ focus, activate, back, move, device = () => {} },
) {
	let focused = -1
	const controls = createControls({
		count: buttons.length,
		initialBackHeld: !!app.input.pad()?.buttons[1],
		focus(index) {
			focus?.(index)
			buttons.forEach((button, i) => button.classList.toggle('selected', i === index))
			if (move) move(index, focused < 0)
			else if (focused !== index && focused >= 0) playUse(app.audio, 'splash.move')
			focused = index
			if (document.activeElement !== buttons[index]) buttons[index].focus({ preventScroll: true })
		},
		activate,
		back,
		device,
	})
	let pointerMoved = false
	window.addEventListener('pointermove', () => (pointerMoved = true), { signal: run.signal })
	buttons.forEach((button, index) => {
		button.onpointerenter = () => {
			if (!pointerMoved) return
			device('mouse')
			controls.point(index)
		}
		button.onpointermove = () => {
			device('mouse')
			controls.point(index)
		}
		button.onfocus = () => controls.point(index)
		button.onclick = (event) => {
			device(event.pointerType === 'touch' ? 'touch' : 'mouse')
			controls.point(index)
			activate(index)
		}
	})
	return controls
}
