import * as THREE from 'three'
import { dye, snakeHead } from '../../../core/traveller/scarf.js'

// Your scarf has a nose for secrets. Stand still in the World near one you haven't found and a small
// snake's head comes up over the lower right edge of your view and stares at it, through any wall in
// the way. The closer you are, the higher it stretches, the wider its eyes and the more it trembles.
// Now and then it turns round to see whether you have understood. Find the secret and it is
// delighted, and slips away. With nothing near it never shows.
//
// It only ever draws, in the frame of your glove, so it shows when the glove does, and it is gone the
// moment you move or use your hand. A replay never sees it.
//
// Hook: `const scarf = scarfSnake(play.hand, signal, secrets)`, each secret `{ at, found, after }`:
// where it is, whether you have found it, and what must be found before it is worth a hint. Then
// `scarf(dt, sim, camera, aspect, busy)` each frame after the glove is drawn, `dt` 0 while paused.

const D = {
	near: 20, // metres at which it first smells a secret
	storey: 1.6, // how much further a metre up or down counts than one along the floor
	still: [3.5, 1.4], // seconds you stand still before it looks: at the edge of that, and at the secret
	stay: [7, 13], // the longest it stares, likewise
	rest: 18, // seconds before it looks again once it has had its say
	again: 4, // and when you moved off before it had
	glad: 12, // seconds in which it still wants to celebrate a find
}
const DEPTH = 0.72 // before the eye, in the glove's units
const SIZE = 0.6
const STEPS = 20
const { clamp, lerp, smoothstep } = THREE.MathUtils
const bump = (t, at, long) => (t > at && t < at + long ? Math.sin((Math.PI * (t - at)) / long) : 0)

export function scarfSnake(hand, signal, secrets) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	signal.addEventListener('abort', () => owned.forEach((o) => o.dispose()), { once: true })
	const root = new THREE.Group()
	root.scale.x = -1 // the glove's rig is a mirror image
	hand.rig.add(root)
	// It keeps a light of its own, over your shoulder, so its face is never in the dark.
	const light = { value: new THREE.Vector3(-0.35, 0.75, 0.55).normalize() }
	const { head, eyes, tongue, ink } = snakeHead(own, own(dye(light, false)), true)
	head.scale.setScalar(SIZE)
	head.rotation.order = 'YXZ'
	root.add(head)

	// A smile drawn round the snout, only ever seen from in front.
	const lip = []
	for (let i = -6; i <= 6; i++) {
		const a = i / 7,
			e = -0.2 + 0.42 * a * a
		const z = Math.cos(a) * Math.cos(e)
		lip.push(
			new THREE.Vector3(
				0.153 * Math.sin(a) * Math.cos(e) * (1 - 0.28 * z * z),
				0.02 + 0.092 * Math.sin(e),
				0.12 + 0.193 * z,
			),
		)
	}
	const smile = new THREE.Mesh(
		own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip), 16, 0.0055, 5)),
		ink,
	)
	smile.layers.mask = tongue.layers.mask
	head.add(smile)
	const glint = own(new THREE.IcosahedronGeometry(0.011, 1))
	for (const e of eyes) {
		e.rest = e.lid.position.clone()
		e.glint = new THREE.Mesh(glint, e.eye.material)
		e.glint.layers.mask = tongue.layers.mask
		e.eye.add(e.glint)
	}

	// The rest of it is the scarf: a strip of the same cloth from below the edge up to the head.
	const geometry = own(new THREE.BufferGeometry())
	const pos = new THREE.BufferAttribute(new Float32Array(9 * (STEPS + 1)), 3)
	pos.setUsage(THREE.DynamicDrawUsage)
	const uv = [],
		indices = []
	for (let i = 0; i <= STEPS; i++)
		for (let j = 0; j < 3; j++) {
			uv.push(j / 2, 0.4 + (0.5 * i) / STEPS)
			if (i === STEPS || j === 2) continue
			const a = i * 3 + j
			indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
		}
	geometry.setIndex(indices)
	geometry.setAttribute('position', pos)
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	const body = new THREE.Mesh(geometry, own(dye(light, true, true)))
	body.layers.mask = tongue.layers.mask
	root.add(body)
	root.traverse((o) => (o.frustumCulled = false))

	const springs = {}
	for (const name of ['rise', 'yaw', 'pitch', 'roll', 'leanX', 'leanY', 'wide', 'sway'])
		springs[name] = { at: 0, v: 0 }
	springs.yaw.at = -1.5
	function pull(name, to, dt, stiff, damping) {
		const s = springs[name]
		for (let left = dt; left > 1e-6; left -= 1 / 120) {
			const h = Math.min(left, 1 / 120)
			s.v += ((to - s.at) * stiff - s.v * damping) * h
			s.at += s.v * h
		}
		return s.at
	}

	let act = null // { kind, t, at } while it is up
	let still = 0,
		rest = 0,
		glad = 0,
		joy = null, // the secret just found
		clock = 0,
		blinkAt = 2
	let high = false // on a touch screen the corner is full of buttons
	const known = secrets.map((s) => s.found())
	const eye = new THREE.Vector3(),
		toEye = new THREE.Quaternion(),
		facing = new THREE.Quaternion(),
		turned = new THREE.Quaternion(),
		headTurn = new THREE.Quaternion(),
		look = new THREE.Vector3(),
		aim = new THREE.Vector3()
	const a = new THREE.Vector3(),
		b = new THREE.Vector3(),
		c = new THREE.Vector3(),
		d = new THREE.Vector3(),
		point = new THREE.Vector3(),
		tangent = new THREE.Vector3(),
		across = new THREE.Vector3(0, 1, 0),
		normal = new THREE.Vector3(),
		spot = new THREE.Vector3(),
		toViewer = new THREE.Vector3()
	const curve = new THREE.CubicBezierCurve3(a, b, c, d)

	// Angles that turn the head to look along `v`, by the shorter way round from where it looks now.
	const yawTo = (v) => {
		const yaw = Math.atan2(v.x, v.z)
		return yaw - 2 * Math.PI * Math.round((yaw - springs.yaw.at) / (2 * Math.PI))
	}
	const pitchTo = (v) => Math.atan2(v.y, Math.hypot(v.x, v.z))

	const want = {}
	function pose(rise, yaw, pitch = 0, roll = 0) {
		want.rise = rise
		want.yaw = yaw
		want.pitch = pitch
		want.roll = roll
	}
	function lookAtYou(rise, roll = 0) {
		pose(rise, yawTo(toViewer), pitchTo(toViewer), roll)
	}
	function lookAt({ x, y, z }, rise) {
		aim.set(x, y, z).sub(eye).applyQuaternion(toEye).sub(head.position).normalize()
		pose(rise, yawTo(aim), pitchTo(aim))
	}
	function plan(W) {
		want.leanX = want.leanY = want.wide = want.tongue = 0
		if (!act) return pose(0, springs.yaw.at)
		const { t, at } = act
		if (act.kind === 'joy') {
			// There! It looks at the thing, then at you, nods all over, and is gone.
			if (t < 0.7) lookAt(at, 1)
			else {
				lookAtYou(1, 0.24 * Math.sin((t - 0.7) * 8))
				want.leanY = 0.07 * Math.abs(Math.sin((t - 0.7) * 8))
				want.tongue = bump(t, 1.2, 0.4) + bump(t, 2, 0.4)
			}
			want.wide = 1
			if (t > 3) act = null
			return
		}
		const keen = act.keen
		if (t < 0.7) return lookAt(at, 0.45)
		// Did you see? It asks oftener the closer it is.
		const every = lerp(6, 3.4, keen)
		const ask = ((t - 0.7) % every) - (every - 1.3)
		if (ask > 0) {
			lookAtYou(lerp(0.85, 1, keen), 0.2 * Math.sin(ask * 5))
			want.leanY = 0.04 * keen * Math.abs(Math.sin(ask * 9))
			want.wide = 0.5 * keen
			return
		}
		lookAt(at, lerp(0.8, 1, keen))
		want.wide = keen
		const reach = smoothstep(t, 0.9, 1.6) * keen
		const tremble = Math.max(0, Math.sin(clock * 1.9)) * smoothstep(keen, 0.35, 1)
		want.leanX = -0.13 * W * reach
		want.leanY = 0.11 * reach + 0.018 * tremble * Math.sin(clock * 24)
		want.tongue = bump((t - 0.7) % lerp(2.8, 1.3, keen), 0.8, 0.35)
	}

	// The nearest secret still to be found, and how near: 0 at the edge of its nose, 1 beside it.
	const scent = { at: null, keen: 0 }
	function sniff() {
		let best = D.near
		scent.at = null
		for (const [i, s] of secrets.entries()) {
			if (known[i] || (s.after && !s.after())) continue
			const d = Math.hypot(s.at.x - eye.x, (s.at.y - eye.y) * D.storey, s.at.z - eye.z)
			if (d >= best) continue
			best = d
			scent.at = s.at
		}
		scent.keen = 1 - smoothstep(best, 2.5, D.near)
	}

	function decide(dt, sim, busy) {
		const p = sim.player
		rest = Math.max(0, rest - dt)
		glad = Math.max(0, glad - dt)
		for (const [i, s] of secrets.entries())
			if (!known[i] && s.found()) {
				known[i] = true
				joy = s.at
				glad = D.glad
				if (act) act = null
			}
		const calm =
			!busy && p.grounded && !p.dash && Math.hypot(p.vx, p.vz) < 0.05 && !hand.animating()
		if (!calm) {
			if (act?.kind === 'scent') rest = D.again
			still = 0
			act = null
			return
		}
		still += dt
		if (glad && !act && still > 0.35) {
			glad = 0
			rest = D.rest
			return begin('joy', joy)
		}
		sniff()
		if (act) {
			act.t += dt
			if (act.kind !== 'scent') return
			if (!scent.at || act.t > lerp(...D.stay, act.keen)) {
				rest = D.rest
				act = null
			} else Object.assign(act, scent)
		} else if (scent.at && !rest && still > lerp(...D.still, scent.keen)) begin('scent', scent.at)
	}
	function begin(kind, at) {
		act = { kind, t: 0, at, keen: scent.keen }
		high = document.body.classList.contains('touch-play')
		// Come up already facing it.
		lookAt(at, 0)
		Object.assign(springs.yaw, { at: want.yaw, v: 0 })
		Object.assign(springs.pitch, { at: want.pitch, v: 0 })
	}

	root.visible = true // drawn once out of sight, so its first look costs no stutter
	let warmed = false

	return (dt, sim, camera, aspect, busy) => {
		if (!dt) return
		clock += dt
		eye.copy(camera.eye)
		toEye.copy(camera.quaternion).invert()
		// The head trails a turn of yours, like anything hung round a neck.
		turned.copy(facing).invert().multiply(camera.quaternion)
		facing.copy(camera.quaternion)
		const spin = clamp((2 * Math.sign(turned.w || 1) * turned.y) / dt, -4, 4)

		const H = DEPTH * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
			W = H * aspect
		toViewer.copy(head.position).negate().normalize()
		decide(Math.min(dt, 0.1), sim, busy)
		plan(W)

		const gone = !act
		const d1 = Math.min(dt, 0.1)
		const hurry = still === 0
		const rise = pull(
			'rise',
			want.rise,
			d1,
			gone && !hurry ? 90 : hurry ? 1600 : 130,
			hurry ? 80 : 17,
		)
		const shown = rise > 0.02
		if (!shown && gone) {
			if (warmed) root.visible = false
			warmed = true
		} else root.visible = true
		if (!root.visible) return
		const yaw = pull('yaw', want.yaw, d1, 120, 17),
			pitch = pull('pitch', want.pitch, d1, 120, 17),
			roll = pull('roll', want.roll, d1, 110, 14),
			leanX = pull('leanX', gone ? 0 : want.leanX, d1, 60, 11),
			leanY = pull('leanY', gone ? 0 : want.leanY, d1, 260, 20),
			wide = pull('wide', want.wide, d1, 200, 16),
			sway = pull('sway', spin * 0.02, d1, 90, 9)

		// Up over the lower edge by the right-hand corner, or in from the side above the touch buttons.
		const breath = 0.006 * Math.sin(clock * 2.3)
		const x = 0.79 * W,
			low = -H - 0.2,
			top = -0.6 * H
		if (high) {
			head.position.set(lerp(W + 0.25, 0.84 * W, rise), 0.12 * H, -DEPTH)
			a.set(W + 0.4, -0.1 * H, -DEPTH)
			b.set(W + 0.1, -0.12 * H, -DEPTH)
		} else {
			head.position.set(x + 0.05 * (1 - rise), lerp(low, top, rise), -DEPTH)
			a.set(x + 0.2, -H - 0.35, -DEPTH)
			b.set(x + 0.2, lerp(-H - 0.3, -0.75 * H, rise), -DEPTH)
		}
		head.position.x = Math.max(0.5 * W, head.position.x + leanX + sway)
		head.position.y += leanY + breath
		head.rotation.set(-pitch, yaw, roll)

		look.set(0, 0, 1).applyEuler(head.rotation)
		d.copy(head.position).addScaledVector(look, 0.03)
		c.copy(head.position).addScaledVector(look, -0.2)
		c.y -= 0.07
		for (let i = 0; i <= STEPS; i++) {
			const u = i / STEPS
			curve.getPoint(u, point)
			curve.getTangent(u, tangent)
			normal.copy(point).negate().normalize()
			spot.crossVectors(tangent, normal)
			// Where the neck runs straight away from you, keep the last fold's bearing.
			if (spot.lengthSq() > 0.05) across.copy(spot.normalize())
			const half = 0.066 * (1 - 0.6 * smoothstep(u, 0.8, 1))
			for (let j = -1; j <= 1; j++) {
				spot.copy(point).addScaledVector(across, j * half)
				if (!j) spot.addScaledVector(normal, 0.014)
				pos.setXYZ(3 * i + j + 1, spot.x, spot.y, spot.z)
			}
		}
		pos.needsUpdate = true
		geometry.computeVertexNormals()

		// The pupils get there before the head does.
		aim.set(
			Math.sin(want.yaw) * Math.cos(want.pitch),
			Math.sin(want.pitch),
			Math.cos(want.yaw) * Math.cos(want.pitch),
		)
		headTurn.copy(head.quaternion).invert()
		aim.normalize().applyQuaternion(headTurn)
		aim.x = clamp(aim.x, -0.7, 0.7)
		aim.y = clamp(aim.y + 0.12, -0.2, 0.75)
		aim.z = Math.max(aim.z, 0.45)
		aim.normalize()
		if (clock > blinkAt + 0.2)
			blinkAt = clock + (Math.random() < 0.25 ? 0.12 : 1.4 + Math.random() * 2.4)
		// The ink round an eye always shows as a ring, from wherever you see it.
		toViewer.copy(head.position).negate().normalize().applyQuaternion(headTurn)
		const blink = bump(clock, blinkAt, 0.17)
		for (const e of eyes) {
			e.pupil.position.lerp(look.copy(aim).multiplyScalar(0.032), 1 - Math.exp(-22 * dt))
			e.pupil.scale.setScalar(0.8 + 0.12 * wide)
			e.glint.position.copy(e.pupil.position).multiplyScalar(1.75)
			e.glint.position.y += 0.012
			e.glint.position.x += 0.008
			e.glint.scale.setScalar(1 + 0.5 * wide)
			e.rim.position.copy(e.eye.position).addScaledVector(toViewer, -0.018)
			e.lid.position.copy(e.rest)
			e.lid.position.z -= 0.022 * wide
			e.lid.position.lerp(e.eye.position, blink)
			e.lid.scale.setScalar(1 + 0.12 * blink)
		}
		tongue.scale.z = 0.3 + 0.95 * want.tongue
	}
}
