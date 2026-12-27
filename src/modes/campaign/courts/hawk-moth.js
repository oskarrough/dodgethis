import { CatmullRomCurve3, Color, MathUtils, Vector3 } from 'three'
import { east, up } from './flower-forms.js'
import { nightGlow } from './night.js'
import { plantKit } from './plant-kit.js'

// The tip of the straw is the pivot. Even as the moth rocks and trims its
// wings, that last little bit of the curl never leaves the well of the flower.
export function createHawkMoth(uniforms) {
	const body = plantKit(uniforms, 617)
	const wing = plantKit(uniforms, 618)
	const ink = new Color('#30273d'),
		bark = new Color('#6e4947'),
		down = new Color('#bf977a')
	const russet = new Color('#e37a44'),
		cream = new Color('#ffebc3')
	const gold = new Color('#ffdda7')
	const p = (x, y, z) => new Vector3(x, y, z).multiplyScalar(0.001)

	// A tapering abdomen with cream patches on the flanks and a flat brush at the tail.
	for (const [z, r, tint] of [
		[86, 0, ink],
		[96, 15, bark],
		[109, 16, down],
		[116, 19, ink],
		[136, 21, bark],
		[145, 17, down],
		[158, 16, ink],
		[166, 15, cream],
		[173, 14, ink],
		[186, 8, ink],
		[190, 0, ink],
	]) {
		for (let i = 0; i < 8; i++) {
			const a = (i * Math.PI) / 4
			const v = body.point(
				p(Math.sin(a) * r, 155 + Math.cos(a) * r, z),
				tint === cream && i % 4 === 0 ? ink : tint,
				0.79 + 0.3 * Math.cos(a),
			)
			if (v >= 8) {
				const next = i === 7 ? v - 7 : v + 1
				body.triangle(v - 8, v, next)
				body.triangle(v - 8, next, next - 8)
			}
		}
	}
	for (const hand of [-1, 1]) {
		body.blade(p(0, 155, 181), p(hand * 0.39, 0, 1).normalize(), east, 0.027, {
			heart: ink,
			rim: ink,
			light: 1,
			width: 0.84,
			lobe: 0.22,
		})
		body.dome(p(hand * 10, 156, 98), p(hand, 0.24, -0.5).normalize(), 0.009, {
			top: ink,
			foot: ink,
			light: 1,
		})
		body.wire(
			[p(hand * 5, 162, 98), p(hand * 14, 176, 76), p(hand * 23, 178, 59)],
			0.0014,
			0.002,
			1,
			ink,
		)
	}
	const straw = new CatmullRomCurve3([
		p(0, 151, 92),
		p(0, 132, 67),
		p(0, 114, 15),
		p(0, 83, -10),
		p(0, 35, 1),
		p(0, 0, 0),
	])
	body.wire(straw.getPoints(24), 0.0025, 0.0014, 1, ink)

	// A swept forewing with a pale bar, and a short copper hindwing under it.
	function panel(y, z, tint, edge, outline) {
		const middle = wing.point(p(42, y + 4, z), tint, 1)
		for (const [i, [x, z]] of outline.entries()) {
			const v = wing.point(p(x, y, z), edge, 1)
			wing.triangle(middle, v, i === outline.length - 1 ? middle + 1 : v + 1)
		}
	}
	panel(-3, 23, russet, bark, [
		[6, 3],
		[76, 8],
		[63, 39],
		[40, 48],
		[16, 29],
	])
	panel(0, -5, down, ink, [
		[5, -12],
		[89, -35],
		[117, -32],
		[90, 4],
		[61, 17],
		[12, 12],
	])
	wing.triangle(
		wing.point(p(64, 5, -19), cream, 1),
		wing.point(p(74, 5, -20), down, 1),
		wing.point(p(58, 4, 12), down, 1),
	)
	// Pollen rides on the straw and the brow, which is how a moonflower sends it to the next.
	const dusting = plantKit(uniforms, 619)
	for (const t of [0.5, 0.58, 0.67, 0.75, 0.84])
		dusting.dome(straw.getPoint(t), up, 0.0055, { top: gold, foot: gold, light: 1 })
	dusting.dome(p(0, 163, 88), up, 0.008, { top: gold, foot: gold, light: 1 })
	const { group, dispose } = body.finish('hawk-moth')
	const pollen = dusting.finish('pollen')
	pollen.group.visible = false
	const right = wing.finish('forewing')
	nightGlow(group.children[0], 0.35)
	nightGlow(right.group.children[0], 0.5)
	const left = right.group.clone()
	left.scale.x = -1
	right.group.position.copy(p(5, 159, 126))
	left.position.copy(p(-5, 159, 126))
	group.add(right.group, left, pollen.group)
	group.rotation.order = 'YXZ'
	group.visible = false

	let flower = null,
		still = 0,
		age = 0,
		stay = Infinity,
		pause = 1.65,
		led = false
	const side = new Vector3(),
		from = new Vector3()
	function leave() {
		if (flower) flower.guest = false
		flower = null
		led = false
	}
	function reset() {
		leave()
		still = 0
		group.visible = false
		pollen.group.visible = false
	}
	// Approach broadside to the visitor.
	function broadside(to, player) {
		side.subVectors(to, player).setY(0).normalize().applyAxisAngle(up, 1.24)
	}
	function beat() {
		const angle = 0.39 + 0.47 * Math.sin(age * 36 + Math.sin(age * 7))
		right.group.rotation.z = angle
		left.rotation.z = -angle
	}
	// Led by the shade (moth-follows.js): the tip of the straw makes for a point, `pace` per second
	// of what is left, nose first while she travels and broadside to you once she hovers.
	function fly(to, player, dt, pace) {
		if (flower) leave()
		led = true
		age += dt
		beat()
		const at = group.position
		from.copy(at)
		at.lerp(to, 1 - Math.exp(-pace * dt))
		from.subVectors(at, from).divideScalar(Math.max(dt, 1e-4))
		const speed = Math.hypot(from.x, from.z)
		if (speed > 0.35) side.set(-from.x, 0, -from.z).normalize()
		else broadside(at, player)
		const turn = Math.atan2(side.x, side.z) - group.rotation.y
		group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-9 * dt))
		group.rotation.x = 0.05 * Math.sin(age * 8) - Math.min(0.35, speed * 0.12)
		group.rotation.z = 0.11 * Math.sin(age * 5.6)
		group.scale.setScalar(1 - MathUtils.smoothstep(at.y, 6, 10))
	}
	function appear(at) {
		leave()
		group.position.copy(at)
		group.visible = true
	}
	// Down on a flower she has flown to, to drink there as on any night. `stays` keeps her at it.
	function settle(to, stays) {
		led = false
		flower = to
		flower.guest = true
		side.set(Math.sin(group.rotation.y), 0, Math.cos(group.rotation.y))
		age = 2.2 // past the approach, with her straw down
		stay = stays ? Infinity : age + 6 + Math.random() * 6
	}
	// By day you must stand still for her. By night she is bold, and only bolts if you nearly
	// tread on her; she drinks a while, goes, and comes back to another flower.
	function draw(flowers, player, dt, bold = false) {
		const near = (f) => Math.hypot(f.throat.x - player.x, f.throat.z - player.z)
		const quiet = bold || (player.grounded && Math.hypot(player.vx, player.vz) < 0.04)
		if (flower && (!quiet || flower.open < 1 || (bold && (age > stay || near(flower) < 0.5))))
			leave()
		if (!group.visible) {
			if (!quiet) return reset()
			let choice = null
			for (const f of flowers) {
				if (f.open < 1 || f.guest) continue
				const distance = near(f)
				if (bold) {
					if (distance > 1 && distance < 12 && (!choice || Math.random() < 0.3)) choice = f
					continue
				}
				if (Math.abs(player.y - f.foot.y) > 0.3) continue
				if (distance > 0.55 && distance < 4 && (!choice || f.size > choice.size)) choice = f
			}
			if (!choice) return reset()
			still += dt
			if (still < pause) return
			flower = choice
			flower.guest = true
			stay = 5 + Math.random() * 6
			pause = bold ? 0.5 + Math.random() * 3 : 1.65
			age = 0
			group.visible = true
			// A little away from the visitor, so that the whole flight stays over the
			// open stone between the pin and the stair.
			broadside(flower.throat, player)
			group.rotation.y = Math.atan2(side.x, side.z)
		}
		age += dt
		beat()
		const at = group.position
		if (flower) {
			// Come down out of the sky, brake, shy back once, then lower the straw.
			const dart = Math.max(0, 1 - age / 1.08)
			const shy = Math.exp(-(((age - 1.29) / 0.14) ** 2))
			const hover = 1 - MathUtils.smoothstep(age, 1.44, 1.82)
			const dip = MathUtils.smoothstep(age, 1.77, 2.18)
			at.copy(flower.throat).addScaledVector(side, dart * 0.31 + shy * 0.1 + hover * 0.11)
			at.y += 8 * dart ** 7 + 1.2 * dart ** 2 + shy * 0.064
			at.y += (1 - dip) * (0.16 + 0.012 * Math.sin(age * 11))
			group.rotation.x = 0.04 * Math.sin(age * 8) + 0.09 * Math.sin(age * 2.3) + shy * 0.19
			group.rotation.z = 0.11 * Math.sin(age * 5.6)
		} else {
			// Pull free and bolt upwards. Don't circle back while the player walks.
			at.y += dt * 7.5
			if (at.y > 2.45 && at.y < 3.35) at.addScaledVector(side, dt * 1.6)
			group.rotation.x = Math.max(-0.74, group.rotation.x - dt * 5)
			if (at.y > 10) reset()
		}
		group.scale.setScalar(1 - MathUtils.smoothstep(at.y, 6, 10))
	}
	return {
		group,
		draw,
		reset,
		leave,
		fly,
		appear,
		settle,
		dust: () => (pollen.group.visible = true),
		get flower() {
			return flower
		},
		get led() {
			return led
		},
		dispose() {
			pollen.dispose()
			right.dispose()
			dispose()
		},
	}
}
