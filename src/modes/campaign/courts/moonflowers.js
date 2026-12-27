import { Color, MathUtils, Vector3 } from 'three'
import { radial, up } from './flower-forms.js'
import { createHawkMoth } from './hawk-moth.js'
import { createMothFollows } from './moth-follows.js'
import { lamp, night } from './night.js'
import { plantKit } from './plant-kit.js'

// The seam round Gnomon's paving is wide enough for a root. Only the flowers
// whose feet are in the pin's shadow wake, each in its turn as the shade passes. At nightfall
// they all open, one after another, and shine, and the moths come down to them. A moth who has
// learnt to follow the shade can wake the ring by day (moth-follows.js).
export function createMoonflowers(at, uniforms, slowSun) {
	const { point, triangle, blade, wire, stain, random, finish } = plantKit(uniforms, 713)
	const leaf = new Color('#51695c'),
		sage = new Color('#a7b48a'),
		stem = new Color('#768056')
	const plum = new Color('#643c62'),
		rose = new Color('#cc8295'),
		blush = new Color('#f8c5b7')
	const silver = new Color('#ddd4e7'),
		milk = new Color('#fff9ec'),
		pollen = new Color('#ffdda7')
	const centre = new Vector3(at.x, at.y, at.z)
	const seam = at.radius + 0.16 // cutAltamesa's circle of sand
	const out = uniforms.sun.value.clone().setY(0).normalize().negate()
	const along = new Vector3()
	const flowers = []

	// Five spiral pleats pulled tight over the bud. The coloured folds inside
	// unroll first; the five points turn back last, almost level with the throat.
	function trumpet(foot, base, face, size) {
		const phase = random() * Math.PI
		const heart = point(base, plum, 0.5)
		const bud = []
		// Radius and rise in bud, then in bloom, and the colour between the ribs.
		for (const [r, h, spread, rise, tint] of [
			[0.07, 0.09, 0.13, 0.26, plum],
			[0.15, 0.19, 0.23, 0.48, rose],
			[0.24, 0.38, 0.4, 0.59, blush],
			[0.26, 0.69, 0.67, 0.65, silver],
			[0.15, 0.91, 0.76, 0.66, milk],
			[0, 1.04, 0.82, 0.62, milk],
		]) {
			for (let i = 0; i < 30; i++) {
				const angle = phase + (i * Math.PI) / 15
				const rib = i % 6 === 0
				const tip = rib && !r
				const folded = radial(face, angle + h * 1.04).multiplyScalar(size * r * (rib ? 1.13 : 1))
				folded.add(base).addScaledVector(face, size * h)
				bud.push(folded.x, folded.y, folded.z)
				const width = tip ? 1.09 : spread
				const petal = radial(face, angle + rise * 0.3).multiplyScalar(size * width)
				petal.add(base).addScaledVector(face, size * (rise + (tip ? -0.13 : rib ? 0.04 : 0)))
				const p = point(petal, rib ? milk : tint, rib || !r ? 1 : 0.91)
				const next = i === 29 ? p - 29 : p + 1
				if (p <= heart + 30) triangle(heart, p, next)
				else {
					triangle(p - 30, p, next)
					triangle(p - 30, next, next - 30)
				}
			}
		}
		const throat = base.clone().addScaledVector(face, size * 0.38)
		const tip = base.clone().addScaledVector(face, size * 1.04)
		flowers.push({
			foot,
			throat,
			tip,
			size,
			bud,
			start: (heart + 1) * 3,
			open: 1,
			dusk: 0,
			shine: 1,
		})
		for (let i = 0; i < 3; i++) {
			const tip = base.clone().addScaledVector(face, size * (0.6 + i * 0.06))
			tip.addScaledVector(radial(face, phase + i * 2.1), size * 0.1)
			wire([base, tip], 0.0016, 0.001, 1, milk)
			wire([tip, tip.clone().addScaledVector(face, 0.009)], 0.004, 0.003, 1, pollen)
		}
	}

	function shoot(side, height, size) {
		const foot = centre
			.clone()
			.addScaledVector(out, Math.sqrt(seam ** 2 - side ** 2))
			.addScaledVector(along, side)
		const base = foot
			.clone()
			.addScaledVector(up, height)
			.addScaledVector(out, 0.04 + random() * 0.06)
		const bend = foot.clone().lerp(base, 0.48).addScaledVector(out, -0.04)
		wire([foot, bend, base], 0.005, 0.003, 1, stem)
		stain(foot.clone().setY(at.y + 0.009), along, out, 0.15, 0.07, 0.5)
		for (let i = 0; i < 4; i++) {
			const axis = out
				.clone()
				.applyAxisAngle(up, i * 1.8 + random())
				.setY(0.32 + random())
				.normalize()
			blade(
				foot.clone().lerp(bend, i === 3 ? 0.7 : 0.13),
				axis,
				new Vector3().crossVectors(up, axis).normalize(),
				0.08 + random() * 0.07,
				{
					heart: sage,
					rim: leaf,
					light: 0.93,
					width: 0.43,
					lift: 0.12,
				},
			)
		}
		const face = up
			.clone()
			.addScaledVector(out, 0.42 + random() * 0.45)
			.addScaledVector(along, side * 0.8)
			.normalize()
		trumpet(foot, base, face, size)
	}

	// The long mark has a pair of taller flowers with a bud to either side.
	for (let quarter = 0; quarter < 4; quarter++) {
		along.crossVectors(out, up)
		if (quarter === 0) shoot(-0.41, 0.13, 0.086)
		const hand = quarter % 2 ? -1 : 1
		shoot(-hand * 0.15, 0.24 + random() * 0.05, 0.15)
		shoot(hand * 0.14, 0.15 + random() * 0.04, 0.118)
		if (quarter !== 2) shoot(0.39, 0.11, 0.091)
		out.applyAxisAngle(up, -Math.PI / 2)
	}

	const { group, dispose } = finish('moonflowers')
	// Half come early and half late, so the ring fills in no order you could guess.
	for (const [i, flower] of flowers.entries()) flower.dusk = 0.4 + 0.5 * ((i * 0.618) % 1)
	const moths = [0, 1, 2].map(() => createHawkMoth(uniforms))
	for (const moth of moths) group.add(moth.group)
	const follows = createMothFollows(moths, flowers, centre, slowSun)
	group.visible = false
	const geometry = group.children[0].geometry
	geometry.computeBoundingSphere()
	const position = geometry.attributes.position
	const bloom = position.array.slice()
	const color = geometry.attributes.color
	const paint = color.array.slice()
	function draw(eye, player, dt) {
		const arriving = !group.visible
		group.visible = eye.distanceToSquared(centre) < 14 ** 2
		if (!group.visible) {
			if (!arriving) {
				follows.reset()
				for (const moth of moths) moth.reset()
			}
			return
		}
		let changed = false
		for (const flower of flowers) {
			const { foot, start, bud, open } = flower
			const shade =
				night.value > flower.dusk || slowSun.covers(foot.x, foot.y, foot.z) || follows.wakes(flower)
			const next = shade ? Math.min(1, open + dt * 4) : Math.max(0, open - dt * 3)
			flower.open = arriving ? Number(shade) : next
			const shine = 1 + (lamp.value - 1) * (0.35 + 0.65 * flower.open)
			if (flower.shine !== shine) {
				flower.shine = shine
				for (let i = start; i < start + bud.length; i++) color.array[i] = paint[i] * shine
				color.needsUpdate = true
			}
			if (flower.open === open) continue
			changed = true
			const throat = MathUtils.smoothstep(flower.open, 0, 0.84)
			const lip = MathUtils.smoothstep(flower.open, 0.18, 1)
			for (let i = 0; i < bud.length; i++) {
				position.array[start + i] = MathUtils.lerp(
					bud[i],
					bloom[start + i],
					i < bud.length / 2 ? throat : lip,
				)
			}
		}
		if (changed) position.needsUpdate = true
		const dark = night.value > 0.9
		if (follows.step(player, dt, dark)) {
			// Any moth she has not called on goes about its own business.
			for (const moth of moths.slice(1)) if (!moth.led) moth.draw([], player, dt, dark)
			return
		}
		const bold = dark || follows.feast
		moths[0].draw(flowers, player, dt, bold)
		for (const moth of moths.slice(1)) moth.draw(bold ? flowers : [], player, dt, bold)
	}
	return {
		group,
		draw,
		dispose() {
			for (const moth of moths) moth.dispose()
			dispose()
		},
	}
}
