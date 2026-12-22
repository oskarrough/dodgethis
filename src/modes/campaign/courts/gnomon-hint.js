import * as THREE from 'three'
import { blip, onBus } from '../../../core/audio.js'
import { pigment } from './architecture-view.js'
import { clayColors, clayPalette } from './light.js'
import { pinShadow } from './slow-sun.js'

// A hint of Gnomon on the floor of Altamesa's hollow: one cut pillar on a dial of twelve marks,
// and its shadow lies across the hour, creeping on as you walk (slow-sun.js). No fight. It sits
// west of the second flight, so you pass it on your left all the way down the stair.

const DIAL = { count: 12, inner: 1.12, outer: 1.42, hourInner: 1.02, hourOuter: 1.5 }
const MARK = { width: 0.075, thick: 0.014, lift: 0.012 }
const PIN = { width: 0.46, height: 2.35, sink: 0.6, bevel: 0.05 }

// The sun casts a point at height h to (x, z) + (-sun.x, -sun.z) * h, so the shadow's line on
// the floor points along the sun's opposite. Mark 0 lies on that line, and the rest follow.
const sun = clayPalette.light.dir
const reach = Math.hypot(sun[0], sun[2])
const shadowAngle = Math.atan2(-sun[0] / reach, -sun[2] / reach)
const hourAngle = (i) => shadowAngle + (i * Math.PI * 2) / DIAL.count

export function buildGnomonHint(world, parts, at) {
	const { x, y, z } = at
	// The pillar is the one solid piece. Its clay, collider and cast shadow come from the island.
	world.block('slate', x, z, PIN.width, PIN.width, y - PIN.sink, y + PIN.height, PIN.bevel)

	for (let i = 0; i < DIAL.count; i++) {
		const angle = hourAngle(i)
		const [near, far] = i === 0 ? [DIAL.hourInner, DIAL.hourOuter] : [DIAL.inner, DIAL.outer]
		const mid = (near + far) / 2
		const dx = Math.sin(angle)
		const dz = Math.cos(angle)
		const mark = new THREE.BoxGeometry(MARK.width, MARK.thick, far - near).toNonIndexed()
		// Parts merge with the island's clay, which is unindexed as well.
		mark.rotateY(angle)
		mark.translate(x + dx * mid, y + MARK.lift + MARK.thick / 2, z + dz * mid)
		parts.push(pigment(mark, clayColors.umber))
	}
	return pinShadow(x, z, PIN.width / 2, y + PIN.height)
}

// Strike the pin with the Ball, on its side or its flat top, and it rings, and the shadow swings one
// mark on round the dial (slow-sun.js); the note is the hour it comes to. Each throw or spit counts
// once, however the Ball rattles. When a strike carries the shadow to a quarter, Gnomon keeps the
// Ball where it struck: it hangs in the air off the pin for as long as you stand still, and flies on
// as you take your first step.
// A lithophone's hours: a pentatonic in D climbing from A, so the quarters land on D, A and E.
const HOURS = [440, 494, 587, 659, 740, 880, 988, 1175, 1319, 1480, 1760, 587]

export function createGnomonDial(at, slowSun) {
	const { x, y, z } = at
	let counted = null // the last throw or spit to strike, as ball and time of release
	let kept = null // the Ball Gnomon is holding, as it was the moment it struck
	let clock = null // the simulation counted and kept belong to
	// A restart or an editor rebuild starts a new simulation at t = 0, and Gnomon forgets the old one.
	function attend(sim) {
		if (sim === clock) return
		clock = sim
		counted = null
		kept = null
	}

	function struck(fact) {
		const side = PIN.width / 2 + 0.1
		if (Math.abs(fact.x - x) >= side || Math.abs(fact.z - z) >= side) return false
		if (fact.kind === 'wall') return fact.y >= y && fact.y <= y + PIN.height
		// The top reports a bounce, as the paving does, so only its own height will do.
		return fact.kind === 'bounce' && fact.speed > 2 && Math.abs(fact.y - y - PIN.height) <= 0.01
	}

	function ring(hour, listener) {
		const gain = listener ? 1 / (1 + Math.hypot(listener.x - x, listener.z - z) / 10) : 1
		const freq = HOURS[hour - 1]
		onBus('world', () => {
			blip({ freq, slideTo: freq * 0.995, dur: 0.55, gain: 0.2 * gain })
			blip({ freq: freq * 2.76, slideTo: freq * 2.74, dur: 0.18, gain: 0.06 * gain })
			if (hour === 12) blip({ freq: 293.7, slideTo: 292, dur: 0.8, gain: 0.16 * gain })
		})
	}

	return {
		// A fact from the walk's simulation. Returns nothing; the dial only listens.
		tell(fact, sim) {
			attend(sim)
			if (!struck(fact)) return
			const ball = sim.balls.find((b) => b.id === fact.ball)
			if (!ball) return
			const flight = `${ball.id}:${ball.releasedAt}`
			if (flight === counted) return
			counted = flight
			const { hour, quarter } = slowSun.push()
			ring(hour, sim.player)
			if (quarter && !ball.gone && ball.owner !== 'held')
				kept = {
					ball,
					releasedAt: ball.releasedAt,
					x: ball.x,
					y: ball.y,
					z: ball.z,
					vx: ball.vx,
					vy: ball.vy,
					vz: ball.vz,
					rest: ball.rest,
				}
		},
		// After each step of the simulation: hold the kept Ball in its moment until you move.
		hold(sim, moving) {
			attend(sim)
			if (!kept) return
			const { ball } = kept
			// A catch, a new release or a fresh sim takes the Ball out of Gnomon's hands without a sound.
			const taken = ball.owner === 'held' || ball.releasedAt !== kept.releasedAt
			if (ball.gone || taken || !sim.balls.includes(ball)) return void (kept = null)
			if (moving) {
				kept = null
				onBus('world', () => blip({ freq: 330, slideTo: 660, dur: 0.12, gain: 0.08 }))
				return
			}
			Object.assign(ball, {
				x: kept.x,
				y: kept.y,
				z: kept.z,
				vx: kept.vx,
				vy: kept.vy,
				vz: kept.vz,
				rest: kept.rest,
			})
		},
	}
}
