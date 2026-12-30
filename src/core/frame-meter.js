import './frame-meter.css'

const RECENT = 5000 // ms the worst frame is remembered

// A small readout of real frame intervals, fed by the app's own loop. It exists only while it is shown.
export function createFrameMeter() {
	const el = document.createElement('output')
	el.className = 'frame-meter'
	el.textContent = '… fps'
	document.body.append(el)
	const recent = []
	let frames = 0
	let time = 0
	return {
		frame(now, interval) {
			if (!(interval > 0)) return
			recent.push({ now, interval })
			while (recent[0].now < now - RECENT) recent.shift()
			frames++
			time += interval
			if (time < 250) return
			const worst = recent.reduce((max, f) => Math.max(max, f.interval), 0)
			el.textContent = `${Math.round((1000 * frames) / time)} fps · ${(time / frames).toFixed(1)} ms · worst in 5 s ${Math.round(worst)} ms`
			frames = 0
			time = 0
		},
		// Time spent in a hidden tab is not a slow frame.
		reset() {
			recent.length = 0
			frames = 0
			time = 0
		},
		remove: () => el.remove(),
	}
}
