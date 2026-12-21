import * as THREE from 'three'
import { blip, onBus } from '../../../core/audio.js'
import { pigment } from './architecture-view.js'
import { clayColors, clayPalette } from './light.js'

// A hint of Gnomon on the floor of Altamesa's hollow: one cut pillar on a dial of twelve marks,
// and the hollow's own static sun lays its shadow across the hour. No tick and no fight. It sits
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
}

// Strike the pin with the Ball and it rings, and a hand of sunlight steps one hour round the dial
// from the shadow. On every quarter Gnomon keeps the Ball where it struck: it hangs in the air off
// the pin for as long as you stand still, and flies on as you take your first step. Twelve strikes
// bring the hand home to the shadow, and the day starts again.
const HAND = { near: 0.32, far: 1.36, root: 0.15, tip: 0.04, lift: 0.03, opacity: 0.62 }
const STRIKE_GAP = 0.6 // seconds; a ball rattling against the pin strikes it only once
// A lithophone's hours: a pentatonic in D climbing from A, so the quarters land on D, A and E.
const HOURS = [440, 494, 587, 659, 740, 880, 988, 1175, 1319, 1480, 1760, 587]

export function createGnomonDial(scene, at) {
	const { x, y, z } = at
	const shape = new THREE.BufferGeometry()
	// prettier-ignore
	shape.setAttribute('position', new THREE.Float32BufferAttribute([
		-HAND.root, 0, HAND.near, HAND.root, 0, HAND.near, HAND.tip, 0, HAND.far,
		-HAND.root, 0, HAND.near, HAND.tip, 0, HAND.far, -HAND.tip, 0, HAND.far,
	], 3))
	const material = new THREE.MeshBasicMaterial({
		color: clayPalette.light.sun,
		transparent: true,
		opacity: 0,
		depthWrite: false,
		side: THREE.DoubleSide,
		blending: THREE.AdditiveBlending,
	})
	const hand = new THREE.Mesh(shape, material)
	hand.position.set(x, y + HAND.lift, z)
	hand.rotation.y = shadowAngle
	hand.layers.set(1) // drawn forward, over the inked clay
	hand.visible = false
	scene.add(hand)

	let hours = 0
	let lastStrike = -Infinity
	let fading = 0
	let kept = null // the Ball Gnomon is holding, as it was the moment it struck
	let clock = null // the simulation whose time lastStrike and kept belong to
	// A restart or an editor rebuild starts a new simulation at t = 0, and Gnomon forgets the old one.
	function attend(sim) {
		if (sim === clock) return
		clock = sim
		lastStrike = -Infinity
		kept = null
	}

	function struck(fact) {
		if (fact.kind !== 'wall' || fact.y < y || fact.y > y + PIN.height) return false
		const side = PIN.width / 2 + 0.1
		return Math.abs(fact.x - x) < side && Math.abs(fact.z - z) < side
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
			if (!struck(fact) || sim.t - lastStrike < STRIKE_GAP) return
			lastStrike = sim.t
			hours += 1
			ring(hours, sim.player)
			if (fading) hand.rotation.y = shadowAngle
			hand.visible = true
			fading = 0
			if (hours % 3 === 0) {
				const ball = sim.balls.find((b) => b.id === fact.ball && !b.gone)
				if (ball)
					kept = {
						ball,
						x: ball.x,
						y: ball.y,
						z: ball.z,
						vx: ball.vx,
						vy: ball.vy,
						vz: ball.vz,
						rest: ball.rest,
					}
			}
			if (hours === 12) {
				hours = 0
				fading = 1
			}
		},
		// After each step of the simulation: hold the kept Ball in its moment until you move.
		hold(sim, moving) {
			attend(sim)
			if (!kept) return
			const { ball } = kept
			// A recall or a fresh sim takes the Ball out of Gnomon's hands without a sound.
			if (ball.gone || ball.owner === 'held' || !sim.balls.includes(ball)) return void (kept = null)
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
		step(dt) {
			if (!hand.visible) return
			// The hand swings to its hour; at noon it sinks back into the shadow and fades.
			const target = hourAngle(fading ? 12 : hours)
			hand.rotation.y += (target - hand.rotation.y) * (1 - Math.exp(-7 * dt))
			const settled = Math.abs(target - hand.rotation.y) < 0.01
			if (fading && settled) {
				fading -= dt / 1.2
				if (fading <= 0) {
					fading = 0
					hand.visible = false
					hand.rotation.y = shadowAngle
				}
			}
			material.opacity = HAND.opacity * (fading || 1)
		},
		dispose() {
			hand.removeFromParent()
			shape.dispose()
			material.dispose()
		},
	}
}
