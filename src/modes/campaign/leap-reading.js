import T from './tune.js'

// What each leap left you time for, in your own seconds. `trial=leap` shows it.
// The held jump slows the world, not you, so the fight's clock can't say whether a hand had time.
// It only watches: every mark is a fact or a frame of the fight as it was played. Nothing is kept
// beyond the page or sent anywhere.
const KEEP = 6
const SHORT = 0.35 // real seconds: a hop down a stair is no leap
const AFTER = 1.2 // real seconds after the landing in which a Heron may still finish
const BEATS = ['spit', 'grab', 'catch', 'throw', 'crack', 'shatter', 'coil', 'pin', 'knock']

const css = `
.leap-reading { position: fixed; right: 14px; top: 76px; z-index: 6; width: 430px; padding: 10px 14px; box-sizing: border-box; border-radius: 12px; background: #14202ce8; color: #fff7e6; font-family: var(--body-font); font-size: 15px; line-height: 1.35; user-select: text; }
.leap-reading canvas { display: block; width: 100%; height: 46px; margin: 6px 0; }
.leap-reading b { color: #ffb21a; }
.leap-reading ol { margin: 6px 0 0; padding: 6px 0 0; border-top: 1px solid #ffffff30; list-style: none; opacity: 0.75; }`

const s = (n) => `${Math.abs(n).toFixed(2)} s`
const angle = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * (180 / Math.PI)

export function createLeapReading(signal) {
	const style = document.createElement('style')
	style.textContent = css
	const el = document.createElement('div')
	el.className = 'leap-reading'
	el.innerHTML =
		'<div>Hold Space through a leap.</div><canvas width="804" height="92"></canvas><ol></ol>'
	document.body.append(style, el)
	signal.addEventListener('abort', () => (style.remove(), el.remove()))
	const [line, canvas, list] = ['div', 'canvas', 'ol'].map((name) => el.querySelector(name))
	const pen = canvas.getContext('2d')
	const leaps = []
	let leap = null
	let last = null

	function begin(sim) {
		const from = last?.sim === sim ? last : { t: sim.t, facts: sim.facts.length }
		leap = {
			sim,
			t0: from.t,
			real: 0,
			frames: [{ real: 0, t: from.t }],
			facts: from.facts,
			landed: null,
			held: sim.player.held !== null,
			nearest: Infinity,
			wide: Infinity,
		}
	}

	// The incoming ball the glove could go for, were it aimed at, and how far off the sight it is.
	function watch(sim, frame, catchable) {
		const { player } = sim
		const hand = sim.hand()
		for (const ball of sim.balls) {
			if (ball.gone || ball.owner !== 'jar' || ball.bounced) continue
			const far = Math.hypot(ball.x - hand.x, ball.y - hand.y, ball.z - hand.z)
			leap.nearest = Math.min(leap.nearest, far)
			if (far > T.reach) continue
			frame.reach = true
			const d = [ball.x - player.x, ball.y - player.y - T.eye, ball.z - player.z]
			const c = Math.cos(player.pitch)
			const f = [-Math.sin(player.yaw) * c, Math.sin(player.pitch), -Math.cos(player.yaw) * c]
			const dot = (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / Math.hypot(...d)
			leap.wide = Math.min(leap.wide, (Math.acos(Math.min(1, dot)) * 180) / Math.PI)
		}
		frame.sight = catchable != null && player.held === null
	}

	// The player's seconds at a moment of the fight's clock.
	function realAt(t) {
		const { frames } = leap
		const i = frames.findIndex((f) => f.t >= t)
		if (i < 0) return frames.at(-1).real
		if (i === 0) return 0
		const [a, b] = [frames[i - 1], frames[i]]
		return b.t === a.t ? a.real : a.real + ((b.real - a.real) * (t - a.t)) / (b.t - a.t)
	}

	function finish() {
		const { sim, frames, landed } = leap
		const facts = sim.facts.slice(leap.facts)
		const beats = facts
			.filter((f) => BEATS.includes(f.kind))
			.map((f) => ({ kind: f.kind, real: realAt(f.t), game: f.t - leap.t0, speared: f.speared }))
		const air = beats.filter((b) => b.real <= landed.real + 1e-6)
		const first = (kind) => air.find((b) => b.kind === kind)
		const span = (key) => {
			const on = frames.filter((f) => f[key])
			return on.length ? [on[0].real, on.at(-1).real] : null
		}
		const reading = {
			air: { real: landed.real, game: landed.t - leap.t0 },
			reach: span('reach'),
			sight: span('sight'),
			spit: sim.facts.findLast((f) => f.kind === 'spit' && f.t <= landed.t)?.t - leap.t0,
			beats,
		}
		const [grabbed, thrown, tried] = [first('catch'), first('throw'), first('grab')]
		const { reach, sight } = reading
		if (thrown && (grabbed || leap.held)) {
			reading.room = landed.real - thrown.real
			if (grabbed) reading.turned = angle(yawAt(thrown.real) - yawAt(grabbed.real))
			reading.says = `Threw with <b>${s(reading.room)}</b> to spare.`
		} else if (grabbed) {
			reading.says = `Caught it, and had <b>${s(landed.real - grabbed.real)}</b> to turn and throw.`
		} else if (leap.held) reading.says = 'Landed with the ball still in your hand.'
		else if (!Number.isFinite(leap.nearest)) reading.says = 'No ball was in the air.'
		else if (!reach)
			reading.says = `The ball stayed <b>${(leap.nearest - T.reach).toFixed(1)} m</b> out of reach.`
		else if (!sight)
			reading.says = `In reach for ${s(reach[1] - reach[0])}, but <b>${Math.round(leap.wide)}°</b> off your sight.`
		else if (!tried)
			reading.says = `Yours to take for <b>${s(sight[1] - sight[0])}</b>. You didn’t click.`
		else if (tried.real < sight[0])
			reading.says = `You clicked <b>${s(sight[0] - tried.real)}</b> too early.`
		else reading.says = `You clicked <b>${s(tried.real - sight[1])}</b> too late.`
		leaps.unshift(reading)
		leaps.length = Math.min(leaps.length, KEEP)
		show(reading)
	}
	const yawAt = (real) => leap.frames.find((f) => f.real >= real)?.yaw ?? leap.frames.at(-1).yaw

	function show({ air, reach, sight, beats, says }) {
		line.innerHTML = `${says}<br>In the air ${s(air.real)} for you, ${s(air.game)} for them.`
		const { width, height } = canvas
		const full = Math.max(air.real, ...beats.map((b) => b.real))
		const x = (real) => 4 + ((width - 8) * real) / full
		const bar = (from, to, y, h, colour) => {
			pen.fillStyle = colour
			pen.fillRect(x(from), y, Math.max(3, x(to) - x(from)), h)
		}
		pen.clearRect(0, 0, width, height)
		bar(0, air.real, 34, 20, '#56708a')
		if (reach) bar(...reach, 34, 20, '#8fb8ff')
		if (sight) bar(...sight, 34, 20, '#3dffc0')
		pen.font = '20px sans-serif'
		const shown = { catch: 'catch', throw: 'throw', shatter: 'break', crack: 'crack', pin: 'bill' }
		let row = 0
		for (const { kind, real } of beats) {
			if (!shown[kind]) continue
			bar(real, real, 26, 36, '#fff7e6')
			pen.textAlign = real > full * 0.85 ? 'right' : 'left'
			pen.fillText(shown[kind], x(real), row++ % 2 ? 84 : 20)
		}
		list.innerHTML = leaps
			.slice(1)
			.map((r) => `<li>${r.says}</li>`)
			.join('')
	}

	return {
		// Newest first, as plain numbers.
		leaps,
		frame({ dt, sim, playing, catchable }) {
			const { player } = sim
			if (leap && leap.sim !== sim) leap = null
			if (playing || sim.over) {
				if (!leap && playing && !player.grounded) begin(sim)
				if (leap) {
					leap.real += dt
					const frame = { real: leap.real, t: sim.t, yaw: player.yaw }
					leap.frames.push(frame)
					if (!leap.landed) {
						watch(sim, frame, catchable)
						if (player.grounded || sim.over) leap.landed = frame
					}
					if (leap.landed) {
						if (leap.landed.real < SHORT) leap = null
						else if (sim.over || leap.real - leap.landed.real > AFTER || !player.grounded) {
							finish()
							leap = null
						}
					}
				}
			}
			last = { sim, t: sim.t, facts: sim.facts.length }
		},
	}
}
