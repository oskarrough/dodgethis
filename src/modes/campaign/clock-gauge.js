// Dev server only: how fast the fight runs right now, and why. `trial=miss-clock` and `trial=clock` show it.
const WHY = {
	still: ['Standing still', '#8fb8ff'],
	hit: ['Impact: held for a blink', '#ffffff'],
	moving: ['Moving', '#fff7e6'],
	miss: ['Near miss', '#ffb21a'],
	catch: ['Catch: time to aim', '#3dffc0'],
}
const SPAN = 5 // seconds of clock on the strip

const css = `
.clock-gauge { position: fixed; inset: 0; z-index: 6; pointer-events: none; font-family: var(--body-font); color: var(--why); }
.clock-gauge .edge { position: absolute; inset: 0; opacity: 0; border: 14px solid var(--why); box-shadow: inset 0 0 90px 10px var(--why); }
.clock-gauge .plate { position: absolute; top: 14px; left: 50%; width: 300px; margin-left: -150px; padding: 8px 14px 12px; box-sizing: border-box; border-radius: 14px; background: #14202ce8; text-align: center; }
.clock-gauge .rate { font-size: 58px; line-height: 1; font-variant-numeric: tabular-nums; }
.clock-gauge .why { font-size: 20px; line-height: 1.3; }
.clock-gauge canvas { display: block; width: 100%; height: 40px; }
.clock-gauge .left { height: 8px; margin-top: 6px; border-radius: 4px; background: var(--why); transform-origin: left; }
.clock-gauge .shout { position: absolute; top: 208px; left: 0; right: 0; text-align: center; font-size: 64px; line-height: 1; -webkit-text-stroke: 10px #14202c; paint-order: stroke fill; opacity: 0; }`

export function createClockGauge(signal, full) {
	const style = document.createElement('style')
	style.textContent = css
	const el = document.createElement('div')
	el.className = 'clock-gauge'
	el.innerHTML =
		'<div class="edge"></div><div class="shout"></div><div class="plate"><div class="rate"></div><div class="why"></div><canvas width="544" height="80"></canvas><div class="left"></div></div>'
	document.body.append(style, el)
	signal.addEventListener('abort', () => (style.remove(), el.remove()))
	const [edge, shout, rate, why, canvas, left] = [
		'.edge',
		'.shout',
		'.rate',
		'.why',
		'canvas',
		'.left',
	].map((name) => el.querySelector(name))
	const pen = canvas.getContext('2d')
	const past = []
	let before = null
	let spell = 'miss'
	let now = 0
	return ({ dt, sim, playing, still, heartbeat }) => {
		const held = sim.player.held !== null
		// Measured from the fight's own clock, so hitstop reads 0.00× too.
		const ran = before?.sim === sim ? Math.max(0, sim.t - before.t) : 0
		const speed = playing && dt > 0 ? Math.min(1, ran / Math.min(dt, 1 / 30)) : 0
		const began = playing && heartbeat > (before?.heartbeat ?? 0)
		if (began) spell = held && !before.held ? 'catch' : 'miss'
		const spelled = playing && heartbeat > 0
		const state = dt > 0 && ran === 0 ? 'hit' : spelled ? spell : still ? 'still' : 'moving'
		before = { sim, t: sim.t, held, heartbeat }
		const [label, colour] = WHY[state]
		el.hidden = !playing // the titles want the room
		el.style.setProperty('--why', colour)
		if (!spelled) for (const old of shout.getAnimations()) old.cancel()
		rate.textContent = `${speed.toFixed(2)}×`
		why.textContent = label
		const share = playing ? heartbeat / full : 0
		edge.style.opacity = share > 0 ? 0.35 + 0.65 * share : 0
		left.style.transform = `scaleX(${share})`
		if (began) {
			shout.textContent = spell === 'miss' ? 'Dodged!' : 'Caught! Aim'
			shout.style.color = colour
			for (const old of shout.getAnimations()) old.cancel()
			shout.animate(
				[
					{ opacity: 1, transform: 'scale(1.7)' },
					{ opacity: 1, transform: 'scale(1)', offset: 0.15 },
					{ opacity: 1, transform: 'scale(1)', offset: 0.75 },
					{ opacity: 0, transform: 'scale(1)' },
				],
				900,
			)
		}
		now += dt
		if (playing) past.push({ at: now, speed, colour })
		while (past.length && past[0].at < now - SPAN) past.shift()
		const { width, height } = canvas
		pen.clearRect(0, 0, width, height)
		for (const [i, { at, speed, colour }] of past.entries()) {
			const x = width * (1 - (now - at) / SPAN)
			const next = past[i + 1] ? width * (1 - (now - past[i + 1].at) / SPAN) : width
			pen.fillStyle = colour
			pen.fillRect(
				x,
				height * (1 - speed),
				Math.max(1, next - x) + 0.5,
				Math.max(4, height * speed),
			)
		}
	}
}
