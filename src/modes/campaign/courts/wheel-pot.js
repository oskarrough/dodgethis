import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { jarFigure } from '../../../core/creatures/jar-figure.js'
import { politely } from '../creatures/gaban.js'
import { jarVoice } from '../creatures/jar-voice.js'
import { bump, easeOver } from '../creatures/motion.js'
import { yourBall } from '../creatures/your-throw.js'
import T from '../tune.js'

// What you see of the Wheel's home from the path: the pot's outline and paint, and who is in it.
export const tall = 3.6

// Height, the middle of the wall, and how much of its thickness is left there.
const outline = new THREE.CatmullRomCurve3(
	[
		[0, 1.5, 1],
		[0.5, 1.71, 1],
		[1.1, 1.8, 1],
		[1.8, 1.7, 1],
		[2.3, 1.43, 0.9],
		[2.75, 1.13, 0.65],
		[3.05, 1.06, 0.6],
		[3.25, 1.13, 0.8],
		[3.42, 1.25, 1],
		[tall, 1.22, 0.6],
	].map((p) => new THREE.Vector3(...p)),
).getPoints(90)

export function wallAt(h) {
	const i = Math.max(
		1,
		outline.findIndex((p) => p.x >= h),
	)
	const a = outline[i - 1],
		b = outline[i]
	const u = THREE.MathUtils.clamp((h - a.x) / (b.x - a.x), 0, 1)
	return { middle: a.y + (b.y - a.y) * u, thick: a.z + (b.z - a.z) * u }
}

// Bend a straight wall of the Wheel to the pot's outline. Every bearing stays where it was, so the
// doorway and the windows do too. `uv` is turns round the pot and metres up it, or -1 on the inside.
export function throwPot(geometry, { from, to }, ring) {
	const { position, uv } = geometry.attributes
	const middle = ((from + to) / 2) * (Math.PI / 180)
	for (let i = 0; i < position.count; i++) {
		const x = position.getX(i),
			h = position.getY(i),
			z = position.getZ(i)
		const r = Math.hypot(x, z)
		const wall = wallAt(h)
		const k = (wall.middle + (r - ring) * wall.thick) / r
		position.setXYZ(i, x * k, h, z * k)
		const off = Math.atan2(x, z) - middle
		const bearing = middle + Math.atan2(Math.sin(off), Math.cos(off))
		uv.setXY(i, bearing / (2 * Math.PI), r < ring - 0.02 ? -1 : h)
	}
	const thrown = toCreasedNormals(geometry, 0.7)
	// The cut edges between inside and outside are bare clay, or the bands would smear across them.
	const paint = thrown.attributes.uv
	for (let i = 0; i < paint.count; i += 3) {
		const inside = [0, 1, 2].filter((k) => paint.getY(i + k) < 0).length
		if (inside % 3) for (let k = 0; k < 3; k++) paint.setY(i + k, 1.5)
	}
	return thrown
}

// A broad band of zigzag over the windows, where nothing interrupts it, and plain lines beside it.
const glsl = /* glsl */ `
uniform vec4 uRoles; // clay, band, figure, inside
float printId(vec2 uv) {
	float h = uv.y;
	if (h < 0.0) return uRoles.w;
	if (abs(h - 0.5) < 0.07 || abs(h - 2.96) < 0.06) return uRoles.y;
	if (h < 2.0 || h > 2.56) return uRoles.x;
	if (h < 2.06 || h > 2.5) return uRoles.z;
	float tooth = abs(fract(uv.x * 12.0) - 0.5) * 2.0;
	return h - 2.08 < tooth * 0.4 ? uRoles.z : uRoles.y;
}`
export const paintedClay = (...roles) =>
	makeStyleMaterial(roles[0], {
		print: { glsl, uniforms: { uRoles: { value: new THREE.Vector4(...roles.map(styleId)) } } },
	})

// One of the jars waits in the pot, and every so often she jumps to see who is on the path. Hit her in the
// air and she spins round with her eyes wide. Drop a ball in on her and she keeps it for a moment, then
// jumps and lobs it back to you. It stays your ball throughout, so a call brings it home from her too.
const leap = { every: 4.6, crouch: 0.35, air: 1.8, rise: 4.1 }
const size = 0.55
const dazed = 1.3 // seconds
const keeps = 0.6 // seconds she has your ball before she crouches to jump
const calm = { lift: 0, droop: 0 }
const rested = { lean: 0, toward: 0, spin: 0, hands: [calm, calm] }
export const crown = 2 * size // the top of her head, standing

export function lodger(parent, { x, y: ground, z }) {
	const figure = jarFigure('tinaja')
	figure.fracture.visible = false
	figure.root.position.set(x, 0, z)
	parent.add(figure.root)
	let clock = 0
	let since = Infinity // since a ball struck her in the air
	let had = Infinity // since she took one
	let ball = null // the one she has
	let hit = false
	let acting = false
	const body = { id: 'wheel-lodger', fired: true, home: true, up: 0, size }

	// Loose inside the pot, wherever it came in.
	const inside = (b) =>
		b.bounced && Math.hypot(b.x - x, b.z - z) < 1.25 && b.y > ground && b.y < ground + 1.6

	function take(b, player) {
		ball = b
		had = 0
		clock = leap.every - keeps
		jarVoice('jar.swallow', { x, z }, player, 0.9, 0.8)
	}
	function lob({ player, t }) {
		const from = politely({ x, y: ground + body.up, z, scale: size }, player)
		Object.assign(ball, from, {
			gravity: T.ballGravity,
			releasedAt: t,
			toss: true,
			bounced: false,
			rest: 0,
		})
		ball = null
		jarVoice('jar.spit', { x, z }, player, 0.9, 0.8)
	}
	function mind(sim, standing, falling) {
		const yours = yourBall(sim.balls)
		if (ball !== yours) ball = null // called home, or gone
		if (ball) {
			if (falling) return lob(sim)
			// Out of sight inside her.
			const y = ground + body.up + 0.8 * size
			Object.assign(ball, { x, y, z, vx: 0, vy: 0, vz: 0, rest: 0 })
		} else if (hit && !standing) {
			since = 0
			jarVoice('jar.spit', { x, z }, sim.player, 0.7, 1.5)
		} else if (yours && standing && (hit || inside(yours))) take(yours, sim.player)
	}

	return {
		body,
		struck() {
			hit = true
		},
		// Where she is between one leap and the next: `of` is 0 at the top of it.
		beat: () => ({
			home: body.home,
			up: body.up,
			every: leap.every,
			of: (clock - leap.crouch - leap.air / 2) / leap.every,
		}),
		// How high she is off the wheel.
		draw(dt, player, home, sim) {
			figure.root.visible = body.home = home
			if (!home) return 0
			clock = (clock + dt) % leap.every
			since += dt
			had += dt
			const up = (clock - leap.crouch) / leap.air
			const y = up > 0 && up < 1 ? 4 * leap.rise * up * (1 - up) : 0
			body.up = y
			if (dt) {
				mind(sim, y < 0.2, up > 0.5 && up < 1)
				hit = false
			}
			body.full = ball !== null
			const down = clock - leap.crouch - leap.air
			const squash =
				0.22 * easeOver(clock, 0, leap.crouch) * (1 - easeOver(up, 0, 0.08)) +
				(down > 0 ? 0.2 * (1 - easeOver(down, 0, 0.4)) : 0) +
				0.2 * bump(had / 0.35)
			figure.root.position.y = y
			figure.root.rotation.y = Math.atan2(player.x - x, player.z - z)
			figure.root.scale.set(size * (1 + squash / 2), size * (1 - squash), size * (1 + squash / 2))
			const shock = 1 - easeOver(since, 0.8, dazed - 0.8)
			if (shock > 0) {
				const hand = { lift: 0.16 * shock, droop: -0.4 * shock }
				figure.act({
					...rested,
					spin: 4 * Math.PI * easeOver(since, 0, 0.9),
					hands: [hand, hand],
					open: 1 + 1.6 * shock,
					pupil: shock,
					brow: 0.12 * shock,
				})
			} else if (acting) figure.act(rested)
			acting = shock > 0
			return y
		},
		dispose: figure.dispose,
	}
}
