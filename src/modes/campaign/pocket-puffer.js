import * as THREE from 'three'
import { makeStyleMaterial, styleId } from '../../core/stylepass.js'
import { bump, clamp, ease, easeOver } from './creatures/motion.js'
import { pufferFigure } from './creatures/puffer-figure.js'

const { PI, abs, exp, max, min, sin } = Math
const mix = (a, b, k) => a + (b - a) * k

// Pocket Puffer: a small, proud Puffer riding in the player's glove. He spits three balls and is thinner
// for each. With the last one gone he falls flat, turns round and looks at you. Every step you take works
// him like a bellows, three gulps and three cheekfuls. Full again, all three quills snap up, he holds his chin
// high, lets out a little puff he had not meant to, and faces front as if nothing had happened. A quill up is
// always a ball you can fire, so while he fills only his body tells how far he has come.
//
// Everything he does is read from `slice.puffer` and the world's clock, so a replay tells it as it was.

// In seconds of the world's clock, which all but stops when you do. The fall has to be over while the
// throw still keeps the clock running.
const A = {
	spit: 0.16,
	fall: [0.05, 0.17],
	round: [0.1, 0.2], // to face you
	proud: 0.34,
	pff: [0.36, 0.3], // the puff he didn't mean
	front: [0.84, 0.24], // and round again to his work
}
const SIZE = 0.112 // from a Puffer's metres to the glove's
const FULL = 0.86 // his radius with three balls in him
const LEAN = 0.64 // with one
const FLAT = 0.58 // and with none
const radiusOf = (balls) => (balls <= 0 ? FLAT : mix(LEAN, FULL, (balls - 1) / 2))

// What he is doing at `t`. `turn` is 1 when he faces you, `up` each quill, `air` the puffs about his mouth.
export function pocketActing(state, t) {
	const { ammo = 3, max: most = 3, breath = 1, reloading = false } = state
	// JSON has no -Infinity, so a saved replay brings back null.
	const since = (at) => max(0, t - (at ?? -Infinity))
	const spat = since(state.spitAt)
	// Let go while you stand still, with no throw to keep the clock running, he falls quicker by that clock,
	// which to you is as quick as ever.
	const empty = since(state.emptyAt) / (state.emptiedStill ? 0.08 : 1)
	const ready = since(state.readyAt)
	const p = {
		radius: radiusOf(ammo),
		tall: 1,
		wide: 1,
		long: 1,
		pitch: 0,
		roll: 0,
		hop: 0,
		out: 0, // from under your thumb, which would hide his face when there is little of him
		turn: 0,
		up: [0, 1, 2].map((i) => Number(i < ammo)),
		air: [],
		spat,
		face: { cheeks: [0, 0], lookX: 0, lookY: 0 },
	}
	const { face } = p
	const breathing = sin(t * 4.2)
	if (reloading) {
		const gulps = breath * most
		const n = min(most - 1, Math.floor(gulps))
		const q = gulps - n
		const begun = clamp(breath * 12)
		// In through the mouth, hold it in both cheeks, and down it goes.
		const draw = ease(bump(q / 0.66)) * begun
		const hold = easeOver(q, 0.3, 0.34) * (1 - easeOver(q, 0.7, 0.3))
		const down = easeOver(q, 0.66, 0.34)
		const fall = easeOver(empty, ...A.fall)
		const flat = (1 - clamp(gulps)) * fall
		const had = state.emptied ?? 1 // more than one if you made him let go early
		p.radius = mix(radiusOf(had), mix(radiusOf(n), radiusOf(n + 1), down), fall)
		p.tall = mix(1, 0.5, flat) * (1 + 0.3 * draw - 0.2 * hold + 0.1 * bump((q - 0.78) / 0.22))
		p.wide = mix(1, 1.2, flat) * (1 - 0.1 * draw + 0.12 * hold)
		p.long = p.wide
		p.pitch = -0.34 * draw + 0.14 * hold
		p.roll = 0.05 * hold * sin(t * 47)
		p.out = (1 - clamp(gulps / 2)) * easeOver(empty, ...A.round)
		p.turn = easeOver(empty, ...A.round)
		// Whatever quills were still up lie down as the air goes.
		for (let i = 0; i < had; i++) p.up[i] = 1 - easeOver(empty, 0, 0.06)
		const limp = 1 - begun
		face.open = max(draw, 0.9 * limp)
		face.hole = mix(0.035 + 0.006 * sin(t * 9), 0.055 + 0.12 * draw, begun)
		face.purse = 0.9 * draw
		face.press = hold
		face.shake = 0.5 * hold
		const shift = 0.16 * sin(t * 15)
		face.cheeks = [hold * (1 + shift), hold * (1 - shift)]
		face.full = 0.75 * hold
		face.big = 0.35 * hold
		face.wide = 0.55 * hold
		face.brace = hold
		face.shut = 0.36 * limp * fall
		face.lookY = 0.16 * limp
		// Flat, he still has to get his breath.
		p.tall += 0.05 * limp * sin(t * 9)
		// What was left in him goes out as a wheeze.
		p.air.push({ age: (empty - 0.06) / 0.3, side: 0.5, size: 0.6 })
	} else if (spat > ready && ready < 1.2) {
		const swell = exp(-ready * 7) * sin(ready * 26)
		const proud = easeOver(ready, 0.03, 0.12) * (1 - easeOver(ready, A.proud, 0.05))
		const pff = bump((ready - A.pff[0]) / A.pff[1])
		const caught = easeOver(ready, 0.42, 0.07) * (1 - easeOver(ready, 0.8, 0.12))
		p.turn = 1 - easeOver(ready, ...A.front)
		const snap = easeOver(ready, -0.02, 0.06) + 0.4 * bump((ready - 0.02) / 0.16)
		p.up.fill(snap)
		p.radius *= 1 + 0.05 * proud - 0.07 * pff
		p.tall = 1 + 0.12 * swell + 0.1 * proud - 0.14 * pff
		p.wide = p.long = 1 - 0.08 * swell + 0.08 * pff
		p.pitch = -0.26 * proud + 0.2 * pff
		p.hop = 0.12 * bump(ready / 0.22) + 0.07 * bump((ready - A.front[0]) / A.front[1])
		p.roll = 0.1 * sin(ready * 40) * pff
		face.smug = proud
		face.press = 0.9 * proud
		face.shut = 0.75 * proud
		face.cheeks = [0.55 * proud + 0.5 * pff, 0.55 * proud + 0.5 * pff]
		// The puff itself, and then his eyes: on you, and off to the side.
		face.open = clamp(pff * 3)
		face.hole = 0.03 + 0.045 * pff
		face.purse = pff
		face.wide = caught
		face.big = 0.5 * caught
		face.brace = max(proud, caught)
		face.lookX = 0.3 * easeOver(ready, 0.6, 0.06) * caught
		for (const [late, side, size] of [
			[0, 0, 1],
			[0.05, -0.8, 0.7],
			[0.08, 0.7, 0.8],
		])
			p.air.push({ age: (ready - A.pff[0] - 0.04 - late) / 0.42, side, size })
	} else {
		p.tall += 0.02 * breathing
		p.wide -= 0.012 * breathing
		// The ball just gone takes its share of him with it, and its quill.
		if (ammo < most) {
			p.radius = mix(radiusOf(ammo + 1), p.radius, easeOver(spat, 0, 0.1))
			p.up[ammo] = 1 - easeOver(spat, 0, 0.06)
			// Fired while he was still showing off: he whips round with the throw.
			if (ready < 9)
				p.turn = (1 - easeOver(ready - spat, ...A.front)) * (1 - easeOver(spat, 0, 0.06))
		}
	}
	// Whatever he was about, a spit is a spit: front at once, long and thin, and back.
	const kick = spat < A.spit ? sin((spat / A.spit) * PI) : 0
	p.long *= 1 + 0.34 * kick
	p.wide *= 1 - 0.16 * kick
	p.tall *= 1 - 0.1 * kick
	p.kick = kick
	p.air = p.air.filter(({ age }) => age > 0 && age < 1)
	return p
}

// A quill swells out of his skin and narrows to a bare ivory point. It stands straight, since from where you look
// one that leaned back would shorten to a stub, and they are your count of what is left.
const QUILL = {
	glsl: /* glsl */ `
float printId(vec2 uv) { return uv.y > .8 ? ${styleId('cream')}. : uStyleId; }`,
}
function quillShape() {
	return new THREE.LatheGeometry(
		[
			[0.13, -0.04],
			[0.098, 0],
			[0.088, 0.07],
			[0.068, 0.16],
			[0.038, 0.27],
			[0.016, 0.345],
			[0, 0.38],
		].map(([r, y]) => new THREE.Vector2(r, y)),
		12,
	)
}

export function createPocketPuffer(root, own) {
	const group = new THREE.Group()
	group.visible = false
	root.add(group)
	const figure = pufferFigure(0, null, 'pufferHoney')
	own(figure)
	const body = figure.root
	body.rotation.order = 'YXZ'
	// The glove is drawn with the fingers along -z, and a Puffer's face is at +z.
	group.add(body)

	// Three fat quills along his crown, one for each ball in him. They lie down as he is emptied.
	const quill = own(quillShape())
	const orange = own(makeStyleMaterial('teamB', { print: QUILL }))
	const quills = [0, 1, 2].map(() => {
		const mesh = new THREE.Mesh(quill, orange)
		body.add(mesh)
		return mesh
	})
	const cloud = own(new THREE.SphereGeometry(1, 10, 8))
	const white = own(makeStyleMaterial('cream', { flat: true }))
	const puffs = [0, 1, 2].map(() => {
		const mesh = new THREE.Mesh(cloud, white)
		group.add(mesh)
		return mesh
	})

	const ahead = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), PI)
	const towards = new THREE.Quaternion()
	const basis = new THREE.Matrix4()
	const [x, y, z] = [0, 1, 2].map(() => new THREE.Vector3())

	function show(palm, seat, state, t) {
		group.visible = !!state
		if (!state) return
		const p = pocketActing(state, t)
		const { radius } = p
		const lift = radius * p.tall * SIZE
		// He sits on the palm, however much or little of him there is.
		group.position
			.set(
				seat.x - 0.034 * p.out,
				0.03 + 0.86 * lift + p.hop * SIZE + 0.022 * p.out,
				seat.z - 0.012 - 0.012 * p.out,
			)
			.applyQuaternion(palm.quaternion)
			.add(palm.position)
		// Front is where the fingers point. Round is towards your eye, which is the origin here, sitting
		// halfway between the tilt of the palm and upright.
		group.quaternion.copy(palm.quaternion).multiply(ahead)
		if (p.turn > 0) {
			z.copy(group.position).negate().normalize()
			y.set(0, 1, 0).applyQuaternion(palm.quaternion)
			y.y += 1.4
			x.crossVectors(y.normalize(), z).normalize()
			y.crossVectors(z, x)
			towards.setFromRotationMatrix(basis.makeBasis(x, y, z))
			group.quaternion.slerp(towards, p.turn)
		}
		group.scale.setScalar(SIZE)

		figure.draw(
			t,
			0,
			{ radius, center: 0, lipY: 0, lipZ: radius + 0.06, puff: (radius - FLAT) / (FULL - FLAT) },
			false,
			0,
			p.face,
		)
		body.position.set(0, 0, 0.1 * p.kick)
		body.rotation.set(p.pitch, 0, p.roll)
		body.scale.set(p.wide, p.tall, p.long)
		quills.forEach((mesh, i) => {
			const up = p.up[i]
			const at = (i - 1) * 0.52
			mesh.position.set(sin(at) * radius * 0.94, Math.cos(at) * radius * 0.94, -0.05)
			mesh.rotation.set(-1.45 * (1 - min(1, up)), 0, -at)
			mesh.scale.set(1, max(0.35, up), 1)
		})
		puffs.forEach((mesh, i) => {
			const puff = p.air[i]
			mesh.visible = !!puff
			if (!puff) return
			const far = 1 - (1 - puff.age) ** 2
			mesh.position.set(
				puff.side * 0.6 * far,
				0.16 * abs(puff.side) * far - 0.34 * far,
				radius + 0.14 + 0.5 * far,
			)
			mesh.scale.setScalar(0.17 * puff.size * ease(puff.age * 5) * (1 - puff.age ** 2))
		})
	}

	return { show }
}
