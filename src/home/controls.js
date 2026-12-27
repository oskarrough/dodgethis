import { playUse } from '../modes/moba/front/sounds.js'

// One cursor and rising-edge pad back. Tab navigates; it never confirms.
function createControls({ focus, activate, back, device, count, initialBackHeld = false }) {
	let index = 0
	let backHeld = initialBackHeld
	const move = (delta) => {
		index = (index + delta + count()) % count()
		focus(index)
	}
	return {
		point(next) {
			index = next
			focus(index)
		},
		key(event) {
			if (event.defaultPrevented || event.repeat || event.target?.closest?.('.tuner')) return
			if (event.code === 'Backquote') return
			if (
				![
					'Tab',
					'ArrowRight',
					'ArrowDown',
					'ArrowLeft',
					'ArrowUp',
					'Enter',
					'Space',
					'Escape',
				].includes(event.code)
			)
				return
			event.preventDefault()
			device('keyboard')
			if (event.code === 'Tab') move(event.shiftKey ? -1 : 1)
			else if (['ArrowRight', 'ArrowDown'].includes(event.code)) move(1)
			else if (['ArrowLeft', 'ArrowUp'].includes(event.code)) move(-1)
			else if (event.code === 'Enter' || event.code === 'Space') activate(index)
			else if (event.code === 'Escape') back()
		},
		pad({ move: delta, confirm }, pad) {
			const held = !!pad?.buttons[1]
			const pressed = held && !backHeld
			backHeld = held
			if (delta || confirm || pressed) device('gamepad')
			if (pressed) {
				back()
				return
			}
			if (delta) move(delta)
			if (confirm) activate(index)
		},
	}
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
		count: () => buttons.length,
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
	function bind() {
		pointerMoved = false
		buttons.forEach((button, index) => {
			button.onpointerenter = () => {
				if (!pointerMoved || button.dataset.save === 'delete') return
				device('mouse')
				controls.point(index)
			}
			button.onpointermove = () => {
				if (button.dataset.save === 'delete') return
				device('mouse')
				controls.point(index)
			}
			button.onfocus = () => controls.point(index)
			button.onclick = (event) => {
				if (button.dataset.save === 'delete' && event.detail > 1) return
				device(event.pointerType === 'touch' ? 'touch' : 'mouse')
				controls.point(index)
				// Let links follow their href, including modified clicks.
				if (!button.href) activate(index)
			}
		})
	}
	bind()
	return {
		...controls,
		reset() {
			bind()
			controls.point(
				Math.max(
					0,
					buttons.findIndex((b) => b.ariaCurrent === 'true'),
				),
			)
		},
	}
}
