import * as THREE from 'three'
import { FORWARD_LAYER, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { hex } from '../../../core/style.js'
import { createBody } from '../../../core/body.js'
import { glowMaterial, createEffects, link, linkGeometry } from '../effects.js'
import { dressHero } from '../hero-view.js'
import { heroDefinition } from '../heroes.js'
import { look } from '../look.js'
import { sandstone } from '../carve.js'
import { forwardOf, jarPose, pufferPose } from './jars-sim.js'
import { jarFigure } from './jars-figure.js'
import { pufferFigure } from './puffer-figure.js'
import { createJarHand } from './jars-hand.js'
import T from './jars-tune.js'
import { addTower } from './tower-view.js'
import { createShotMarks } from './range-view.js'
import { createRisingClay } from './rising-clay.js'

// What the jar court draws: the jars, the balls and their shadows, Kappa's hand in first person,
// Kappa whole in the replay, and the pottery when it goes. `draw(frame, …)` takes a sim frame, live or replayed.
const SHARDS = 72
const ink = hex('ink')
const cream = '#fff7e6'
const clay = hex('terracotta')

export function createJarView(scene, tower = null, range = false) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const root = new THREE.Group()
	root.name = 'jar-court'
	scene.add(root)
	const towerTime = { value: 0 }
	const clearTower = tower && addTower(root, tower, towerTime)
	const shots = range ? createShotMarks(root, own) : null
	const effects = createEffects(root)

	// Only the walls and spawn zones belong to the editable encounter.
	const layout = new THREE.Group()
	root.add(layout)
	const pieces = []
	const keep = (thing) => (pieces.push(thing), thing)
	let risingClay
	function clearLayout() {
		layout.clear()
		for (const piece of pieces) piece.dispose()
		pieces.length = 0
	}
	function setLayout({ boxes, zones = [] }) {
		clearLayout()
		// The mesa's bevelled stone in pale slabs. One narrow teal inlay follows the
		// same facets all the way around, at eye level even on a tall corridor wall.
		if (boxes.length) {
			const pale = keep(makeStyleMaterial('cream'))
			const teal = keep(makeStyleMaterial('seaTeal'))
			for (const { x, z, halfX, halfZ, height } of boxes) {
				const slab = keep(sandstone(2 * halfX, height, 2 * halfZ))
				const wall = new THREE.Mesh(slab, pale)
				wall.position.set(x, height / 2, z)
				const line = new THREE.Mesh(slab, teal)
				line.position.set(x, Math.min(1.25, height * 0.72), z)
				line.scale.set(1 + 0.006 / halfX, Math.min(0.1, 0.08 / height), 1 + 0.006 / halfZ)
				layout.add(wall, line)
			}
		}
		risingClay = createRisingClay(
			layout,
			shots ? [] : zones,
			keep,
			shardGeometry,
			shardMaterials[0],
		)
	}

	const footprint = own(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2))
	const shade = own(glowMaterial(ink, 0.28))
	let specs
	const jars = new Map()
	function jarAt(index) {
		let jar = jars.get(index)
		if (jar) return jar
		const j = specs[index]
		const fish = j.id === 'puffer'
		const figure = fish ? pufferFigure(index) : jarFigure(j.id)
		const holder = new THREE.Group()
		if (!fish) holder.scale.setScalar(j.scale)
		holder.add(figure.root)
		const shadow = new THREE.Mesh(footprint, shade)
		shadow.layers.set(FORWARD_LAYER)
		root.add(holder, shadow)
		const highlight = shots?.highlight(fish ? holder : figure.root, j.id)
		jar = { figure, holder, shadow, highlight, spec: j, broke: -1 }
		jars.set(index, jar)
		return jar
	}

	// Balls and the shadows that tell you where they are in depth.
	const ballGeometry = own(new THREE.IcosahedronGeometry(T.ballRadius, 2))
	const heldGeometry = own(new THREE.IcosahedronGeometry(T.heldRadius, 2))
	const ballMaterial = own(makeStyleMaterial('ammo'))
	const shadowGeometry = own(new THREE.CircleGeometry(T.ballRadius * 1.1, 20).rotateX(-Math.PI / 2))
	const shadowMaterial = own(glowMaterial(ink, 0.42))
	const ringGeometry = own(new THREE.RingGeometry(T.ballRadius * 1.16, T.ballRadius * 1.23, 48))
	const ringMaterial = own(glowMaterial(cream))
	const dotGeometry = own(new THREE.CircleGeometry(1, 12))
	const dotMaterial = own(glowMaterial(cream, 0.9))
	const dots = Array.from({ length: T.arcDots }, () => {
		const dot = new THREE.Mesh(dotGeometry, dotMaterial)
		dot.layers.set(FORWARD_LAYER)
		root.add(dot)
		return dot
	})
	const trailGeometry = own(linkGeometry())
	// link runs from z=0 at the tail to z=1 at the orb. Draw it to a nib.
	const wake = trailGeometry.attributes.position
	for (let i = 0; i < wake.count; i++) if (wake.getZ(i) === 0) wake.setXYZ(i, 0, 0, 0)
	const trailMaterials = [own(glowMaterial(cream, 0.6)), own(glowMaterial('#ffd35d', 0.7))]
	const balls = new Map()
	function ball(id) {
		let b = balls.get(id)
		if (b) return b
		const mesh = new THREE.Mesh(ballGeometry, ballMaterial)
		glows(mesh, '#ffe9a8')
		const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
		shadow.layers.set(FORWARD_LAYER)
		const ring = new THREE.Mesh(ringGeometry, ringMaterial)
		ring.layers.set(FORWARD_LAYER)
		ring.renderOrder = 10
		// A short wake behind a flying ball, so a frozen one still shows where it is going.
		const trail = new THREE.Mesh(trailGeometry, trailMaterials[0])
		trail.layers.set(FORWARD_LAYER)
		root.add(mesh, shadow, ring, trail)
		b = { mesh, shadow, ring, trail, seen: 0 }
		balls.set(id, b)
		return b
	}

	const hand = createJarHand(root, own, heldGeometry, ballMaterial)
	let release = null
	let reload = 0

	// The open sky: apricot at the horizon to violet overhead, and a huge pale sun low in the light's quarter.
	const dome = own(new THREE.SphereGeometry(160, 32, 16))
	const tones = [new THREE.Color('#f7d2a6'), new THREE.Color('#e8b8b4'), new THREE.Color('#9e8fc6')]
	const colors = []
	const tone = new THREE.Color()
	for (let i = 0; i < dome.attributes.position.count; i++) {
		const h = Math.max(0, dome.attributes.position.getY(i) / 160)
		const k = Math.min(1, h * 2.2)
		tone
			.copy(tones[0])
			.lerp(tones[1], Math.min(1, k * 2))
			.lerp(tones[2], Math.max(0, k * 2 - 1))
		colors.push(tone.r, tone.g, tone.b)
	}
	dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
	const sky = new THREE.Mesh(
		dome,
		own(
			new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false }),
		),
	)
	sky.layers.set(FORWARD_LAYER)
	sky.renderOrder = -10
	sky.frustumCulled = false
	const sunDisc = new THREE.Mesh(
		own(new THREE.CircleGeometry(9, 48)),
		own(new THREE.MeshBasicMaterial({ color: '#fff4dc', depthWrite: false })),
	)
	sunDisc.layers.set(FORWARD_LAYER)
	sunDisc.renderOrder = -9
	glows(sunDisc, '#fff0cc')
	const sunAt = (
		tower ? new THREE.Vector3(-0.78, 1, 0.29) : new THREE.Vector3(T.sun.x, T.sun.y, T.sun.z)
	)
		.normalize()
		.multiplyScalar(140)
	sunDisc.position.copy(sunAt)
	sunDisc.lookAt(0, 0, 0)
	sky.add(sunDisc)
	root.add(sky)

	// Kappa whole, for the replay: the hero costume itself, on a body with no physics.
	const definition = heroDefinition('kappa')
	const kappa = createBody(scene, null, null, {
		profile: definition.base,
		position: [0, 0, 0],
		role: 'teamA',
		replica: true,
	})
	const undress = dressHero(kappa, 'kappa', 'A')
	const kappaLift = definition.base.radius + definition.base.halfHeight
	const kappaBall = new THREE.Mesh(heldGeometry, ballMaterial)
	kappaBall.position.set(look.silhouettes.gloveX, 0.25, look.silhouettes.gloveZ - 0.1)
	kappa.visual.add(kappaBall)

	// Pottery: flat terracotta flakes and a few cream glaze chips, thrown out and left lying.
	const shardGeometry = own(new THREE.TetrahedronGeometry(0.16).scale(1.4, 0.45, 1))
	const shardMaterials = [own(makeStyleMaterial('terracotta')), own(makeStyleMaterial('sand'))]
	const shards = Array.from({ length: SHARDS }, (_, i) => {
		const mesh = new THREE.Mesh(shardGeometry, shardMaterials[i % 5 === 0 ? 1 : 0])
		mesh.visible = false
		root.add(mesh)
		return { mesh, v: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 }
	})
	let nextShard = 0
	function burst({ x, y, z }, height, count = 24) {
		for (let i = 0; i < count; i++) {
			const s = shards[nextShard++ % SHARDS]
			const a = Math.random() * Math.PI * 2
			const out = 2.5 + Math.random() * 5
			s.mesh.position.set(
				x + Math.cos(a) * 0.5,
				y + 0.3 + Math.random() * height,
				z + Math.sin(a) * 0.5,
			)
			s.mesh.scale.setScalar(0.6 + Math.random() * 1.4)
			s.v.set(Math.cos(a) * out, 2 + Math.random() * 6, Math.sin(a) * out)
			s.spin.set(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7)
			s.life = 1
			s.mesh.visible = true
		}
	}
	function stepShards(dt) {
		for (const s of shards) {
			if (!s.mesh.visible || s.life === 0) continue
			s.v.y -= 16 * dt
			s.mesh.position.addScaledVector(s.v, dt)
			s.mesh.rotation.x += s.spin.x * dt
			s.mesh.rotation.y += s.spin.y * dt
			s.mesh.rotation.z += s.spin.z * dt
			const { x, y, z } = s.mesh.position
			const landing = (tower?.floor(x, y - s.v.y * dt, z) ?? 0) + 0.04
			if (y < landing) {
				s.mesh.position.y = landing
				if (s.v.y < -2) {
					s.v.y *= -0.3
					s.v.x *= 0.5
					s.v.z *= 0.5
					s.spin.multiplyScalar(0.4)
				} else {
					s.v.set(0, 0, 0)
					s.mesh.rotation.x = 0
					s.mesh.rotation.z = 0
					s.life = 0 // lies where it fell until the round restarts
				}
			}
		}
	}

	// Facts become marks: a flare, spokes and a clay ring where a jar breaks, rings where balls land and knock.
	function tell(fact, live) {
		if (fact.kind === 'mark') return shots?.mark(fact)
		if (
			live &&
			(fact.kind === 'grab' ||
				fact.kind === 'catch' ||
				fact.kind === 'throw' ||
				fact.kind === 'knock')
		) {
			hand.start(fact)
			if (fact.kind === 'throw') {
				release = fact
				// The sim reloads immediately. Keep the glove empty through its follow-through.
				if (shots) reload = 0.32
			}
			return
		}
		if (fact.kind === 'arrive') return risingClay.arrive(fact, specs[fact.jar].zone)
		const at = { x: fact.x ?? 0, z: fact.z ?? 0 }
		if (fact.kind === 'crack') {
			effects.flare(at, { color: cream, size: 1.15, streak: 2, life: 0.16, y: fact.y })
		} else if (fact.kind === 'shatter') {
			const jar = jarAt(fact.jar)
			if (jar.spec.id === 'puffer') {
				jar.broke = fact.t
				const hit = fact.contact
				return effects.flare(hit, { color: cream, size: 1.25, streak: 2, life: 0.14, y: hit.y })
			}
			jar.broke = 0
			burst(fact, jar.figure.mouth * jar.spec.scale, 34)
			if (fact.precision) {
				const hit = fact.contact
				effects.shell(hit, { color: cream, from: 0.22, to: 1.85, life: 0.2, y: hit.y })
				effects.flare(hit, { color: cream, size: 4, streak: 7, life: 0.32, y: hit.y })
			} else effects.flare(at, { size: 3.2, streak: 5, life: 0.35, y: fact.y + 1.1 })
			effects.spokes(at, {
				color: cream,
				y: jar.spec.base + 0.05,
				count: 12,
				from: 1,
				to: 3.6,
				life: 0.4,
			})
			effects.ring(at, {
				color: clay,
				y: jar.spec.base + 0.04,
				from: 0.8,
				to: 4.5,
				life: 0.5,
				width: 0.16,
			})
		} else if (fact.kind === 'pop') {
			effects.shell(at, { color: '#ffd35d', from: 0.14, to: 0.66, life: 0.21, y: fact.y })
			effects.flare(at, { color: cream, size: 0.85, streak: 1.65, life: 0.13, y: fact.y })
		} else if (fact.kind === 'catch') {
			effects.flare(at, { size: 0.9, streak: 1.2, life: 0.18, y: fact.y })
		} else if (fact.kind === 'knock') {
			effects.ring(at, { color: cream, from: 0.4, to: 2, life: 0.3, y: fact.ground + 0.05 })
		} else if (fact.kind === 'bounce' && fact.hard) {
			effects.ring(at, {
				color: cream,
				y: fact.y + 0.04,
				from: 0.2,
				to: 0.9,
				life: 0.25,
				width: 0.06,
				opacity: 0.6,
			})
		} else if (fact.kind === 'land' || fact.kind === 'dash') {
			effects.spokes(at, {
				color: cream,
				y: (fact.y ?? 0) + 0.05,
				count: 7,
				from: 0.3,
				to: 1.1,
				life: 0.2,
				opacity: 0.7,
			})
		}
	}

	const eye = new THREE.Vector3()
	const forward = new THREE.Vector3()
	const camera = { eye: new THREE.Vector3(), target: new THREE.Vector3(), fov: 74, roll: 0 }
	const rollAxis = new THREE.Vector3(0, 0, 1)

	// Hold the old view under the ink, then turn as the glove braces. Leave room
	// along the bottom for the rebound before lifting the gaze to a high gallery.
	function collapse(knock) {
		const time = Math.max(0, knock.age - T.impact)
		const down = THREE.MathUtils.smoothstep(time, 0, T.drop) ** 1.5
		const jolt = Math.sin(Math.PI * THREE.MathUtils.clamp((time - T.drop) / 0.14, 0, 1))
		const settle = THREE.MathUtils.smoothstep(time, T.drop, T.drop + 0.22)
		eye.lerpVectors(knock.start, knock.floor, down)
		eye.y += 0.046 * jolt
		const pan = THREE.MathUtils.smoothstep(time, 0, knock.duration)
		const lift = THREE.MathUtils.smoothstep(time, T.drop, T.rebound + 0.12)
		const tilt = THREE.MathUtils.lerp(Math.min(0.31, knock.tilt), knock.tilt, lift)
		const pitch = THREE.MathUtils.lerp(knock.pitch, tilt, pan) - 0.034 * jolt
		forward.copy(forwardOf(knock.yaw + knock.turn * pan, pitch))
		camera.roll = knock.side * (down * 0.47 - settle * 0.14)
		camera.fov = 74 - down * 13
	}

	// `frame` is a sim frame; `firstPerson` puts the eye in Kappa's head and the hand before it.
	// The glove animates on the real clock even when the court barely moves.
	// `arc` previews an incoming shot; `fallen` (0..1) lays Kappa down at the end.
	function draw(
		frame,
		{ firstPerson, beckoning, knock, catchable = null, realDt, dt = 0, bob = 0, arc, fallen = 0 },
	) {
		const [px, py, pz, yaw, pitch] = frame.p
		if (tower) towerTime.value = frame.t
		const f = forwardOf(yaw, pitch)
		forward.set(f.x, f.y, f.z)
		eye.set(px, py + T.eye + bob, pz)
		camera.roll = 0
		camera.fov = 74
		if (knock) collapse(knock)
		risingClay?.draw(frame, knock)
		// Jars
		frame.jars.forEach(([alive, windup, jarYaw, x, y, crouch, cracked, ground], i) => {
			const jar = jarAt(i)
			jar.holder.visible = true
			jar.holder.rotation.y = jarYaw
			jar.shadow.visible = !!alive
			const base = ground ?? jar.spec.base
			jar.shadow.position.set(x, base + 0.03, jar.spec.z)
			if (jar.spec.id === 'puffer') {
				const pose = pufferPose(windup)
				jar.highlight?.(pose)
				jar.holder.position.set(x, y, jar.spec.z)
				jar.shadow.scale.setScalar(pose.radius * (1 - 0.22 * (y - base + pose.center)))
				const flight = alive ? 0 : frame.t - jar.broke
				jar.figure.draw(frame.t, windup, pose, cracked, flight)
				return
			}
			jar.figure.fracture.visible = cracked
			jar.shadow.scale.setScalar(jar.spec.scale * (1 - (y - base) * 0.4))
			if (alive) {
				jar.broke = -1
				jar.figure.crack(0)
				// Coil: swell and rock back, then snap forward as it spits.
				const { tilt, width, height } = jarPose(windup, crouch)
				jar.figure.root.rotation.x = tilt
				jar.figure.root.scale.set(width, height, width)
			} else {
				if (jar.broke < 0) jar.broke = 1
				jar.broke = Math.min(1, jar.broke + dt * 5)
				jar.figure.root.rotation.x = 0
				jar.figure.root.scale.set(1, 1, 1)
				jar.figure.crack(1 - (1 - jar.broke) ** 3)
			}
			jar.holder.position.set(x, alive ? y : base + (y - base) * (1 - jar.broke), jar.spec.z)
		})
		// Cap the dots in screen space, so even the nearest one stays a pinprick.
		const facing = cameraQuaternion()
		for (let i = 0; i < dots.length; i++) {
			const dot = dots[i]
			dot.visible = false
			if (!arc[i]) continue
			const depth = dot.position.copy(arc[i]).sub(eye).dot(forward)
			if (depth < 0.5) continue
			dot.visible = true
			dot.position.copy(arc[i])
			dot.quaternion.copy(facing)
			dot.scale.setScalar(Math.min(0.065, depth * 0.007) * (1 - (0.6 * i) / dots.length))
		}
		// Balls
		for (const b of balls.values()) b.seen = 0
		for (const [id, x, y, z, mine, vx, vy, vz] of frame.balls) {
			if (id === frame.held || (id === knock?.ball && knock.age < T.impact)) continue
			const b = ball(id)
			b.seen = 1
			const culprit = id === knock?.ball
			const squash =
				culprit && knock.bounce !== null
					? 1 - THREE.MathUtils.smoothstep(knock.age - knock.bounce, 0, 0.095)
					: 0
			b.mesh.scale.set(1 + 0.2 * squash, 1 - 0.3 * squash, 1 + 0.2 * squash)
			b.mesh.position.set(x, y - T.ballRadius * 0.3 * squash, z)
			const speed = Math.hypot(vx, vy, vz)
			b.trail.visible = !culprit && speed > 3
			if (b.trail.visible) {
				// A fresh throw must not draw a wake back through the eye and glove.
				const age = firstPerson && release?.ball === id ? frame.t - release.t : Infinity
				const back = Math.min(2.4 / speed, 0.12, age)
				b.trail.material = trailMaterials[mine]
				link(
					b.trail,
					{ x: x - vx * back, z: z - vz * back },
					{ x, z },
					y - vy * back,
					T.ballRadius * 0.225,
					y,
				)
			}
			const floor = tower?.floor(x, y, z) ?? 0
			b.shadow.position.set(x, Math.max(0, floor) + 0.03, z)
			const s = Number.isFinite(floor) ? Math.max(0.4, 1.4 - (y - floor) * 0.12) : 0
			b.shadow.scale.setScalar(s)
			b.ring.visible = id === catchable
			if (b.ring.visible) {
				b.ring.position.set(x, y, z)
				b.ring.quaternion.copy(facing)
			}
		}
		for (const [id, b] of balls) {
			const visible = b.seen === 1
			b.mesh.visible = b.shadow.visible = visible
			if (!visible) b.ring.visible = b.trail.visible = false
			if (!visible && !frame.balls.some((entry) => entry[0] === id)) {
				b.mesh.clear()
				root.remove(b.mesh, b.shadow, b.ring, b.trail)
				balls.delete(id)
			}
		}
		sky.position.copy(eye)
		hand.rig.visible = firstPerson
		if (firstPerson) {
			if (reload > 0) reload -= realDt
			hand.draw(
				eye,
				facing,
				knock?.age === 0 ? 0 : realDt,
				knock ? 0 : bob,
				!knock && frame.held !== null && reload <= 0,
				beckoning,
			)
			if (knock) hand.rig.rotateOnAxis(rollAxis, camera.roll)
		}
		// Kappa, for the replay.
		kappa.mesh.visible = !firstPerson
		if (!firstPerson) {
			kappa.mesh.position.set(px, py + kappaLift * (1 - fallen * 0.4), pz)
			// Knocked out, she topples like a felled statue.
			kappa.mesh.rotation.set(-fallen * Math.PI * 0.5, yaw, 0, 'YXZ')
			kappaBall.visible = frame.held !== null
		}
		stepShards(dt)
		effects.update(dt)
	}

	const q = new THREE.Quaternion()
	const m = new THREE.Matrix4()
	function cameraQuaternion() {
		m.lookAt(eye, eye.clone().add(forward), new THREE.Vector3(0, 1, 0))
		return q.setFromRotationMatrix(m)
	}

	// The eye, for camera.frame.
	function firstPersonCamera() {
		camera.eye.copy(eye)
		camera.target.copy(eye).add(forward)
		return camera
	}

	function reset(nextSpecs = specs) {
		specs = nextSpecs
		hand.reset()
		shots?.reset()
		risingClay?.reset()
		reload = shots ? 0.06 : 0
		release = null
		effects.reset()
		for (const s of shards) {
			s.mesh.visible = false
			s.life = 0
		}
		for (const b of balls.values()) {
			b.mesh.clear()
			root.remove(b.mesh, b.shadow, b.ring, b.trail)
		}
		balls.clear()
		// Later arrivals can change order. Keep only matching figures already in the new cast.
		for (const [index, jar] of jars) {
			const next = specs[index]
			if (!next || next.id !== jar.spec.id || next.scale !== jar.spec.scale) {
				root.remove(jar.holder, jar.shadow)
				jar.figure.dispose()
				jars.delete(index)
				continue
			}
			jar.spec = next
			jar.broke = -1
			jar.holder.visible = jar.shadow.visible = false
		}
	}

	return {
		draw,
		tell,
		setLayout,
		reset,
		firstPersonCamera,
		dispose() {
			reset([])
			clearLayout()
			effects.dispose()
			clearTower?.()
			sunDisc.clear()
			undress()
			kappa.dispose()
			scene.remove(root)
			for (const thing of owned) thing.dispose()
		},
	}
}
