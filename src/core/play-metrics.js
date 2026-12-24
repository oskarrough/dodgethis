import { distribution, telemetryOn, place, light } from './telemetry.js'

// How long the page took to become playable and how smoothly each mode then ran, in coarse numbers only.
// A frame needs no allocation; nothing grows while you play.
const modes = new Set(['home', 'campaign', 'dodgeball', 'moba', 'moba-lobby', 'moba-replay'])
const summaryMs = 60_000
const slowMs = 33
const buckets = new Uint32Array(101) // whole milliseconds; the last holds everything from 100 up
let frames = 0
let slow = 0
let playedMs = 0
let mode = null
let region = null
let daylight = null
let loadPending = false
let loadSpoiled = false

function summarise() {
	if (mode && frames >= 60) {
		let median = 0
		for (let seen = 0; median < buckets.length; median++) {
			seen += buckets[median]
			if (seen * 2 >= frames) break
		}
		distribution('frame.p50', median + 0.5, 'millisecond', { mode, place: region, light: daylight })
		distribution('frame.slow_share', slow / frames, 'ratio', {
			mode,
			place: region,
			light: daylight,
		})
	}
	buckets.fill(0)
	frames = slow = playedMs = 0
}

if (telemetryOn) {
	// A tab in the background has no frames to judge and would make the load look slow.
	document.addEventListener('visibilitychange', () => {
		if (!document.hidden) return
		loadSpoiled = true
		summarise()
	})
	addEventListener('pagehide', summarise)
	if (document.hidden) loadSpoiled = true
}

// Boot has started the mode the address chose; its first frame on screen is when the page became playable.
export function bootFinished() {
	if (telemetryOn) loadPending = true
}

// Called once per frame by the browser shell. `drawn` is false while a mode shows nothing new (loading,
// an editor's still backdrop); `held` is true while its clock is paused.
export function framePlayed(active, ms, drawn, held) {
	if (!telemetryOn) return
	if (active !== mode || region !== place || daylight !== light) {
		summarise()
		region = place
		daylight = light
		mode = modes.has(active) ? active : null
	}
	// Home is paper, not a scene: its first frame is already playable. Studio and others aren't counted.
	if (loadPending && (!mode || drawn || mode === 'home')) {
		loadPending = false
		if (mode && !loadSpoiled)
			distribution('load.playable', performance.now(), 'millisecond', { mode })
	}
	if (!mode || !drawn || held || !Number.isFinite(ms)) return
	buckets[ms < 100 ? Math.max(0, ms) | 0 : 100]++
	frames++
	if (ms > slowMs) slow++
	playedMs += ms
	if (playedMs >= summaryMs) summarise()
}
