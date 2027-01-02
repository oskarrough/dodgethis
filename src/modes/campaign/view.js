import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER, glows, makeStyleMaterial, styleId } from '../../core/stylepass.js'
import { hex } from '../../core/style.js'
import { createReplaySalvia } from './replay/salvia.js'
import {
	airbrush,
	glowMaterial,
	link,
	linkGeometry,
	shellMaterial,
	spokeGeometry,
} from '../../core/marks.js'
import { sandstone } from '../../core/sandstone.js'
import { forwardOf, jarPose, pufferPose } from './sim.js'
import { heronPortrait } from './courts/heron-portrait.js'
import { jarFigure } from '../../core/creatures/jar-figure.js'
import { gabanFigure } from './creatures/gaban-figure.js'
import { jarActs } from '../../core/creatures/jar-acting.js'
import { holdingBall, pufferFigure, pufferShade } from './creatures/puffer-figure.js'
import { createFloorsView } from './floors-view.js'
import { roster } from './creatures/roster.js'
import { createFlock } from './creatures/heron-view.js'
import { snapperPose } from './creatures/snapper.js'
import { weighed } from './creatures/snapper-weight.js'
import { facing } from './creatures/weight.js'
import { BREAK_HOLD, parted, recoil, rockPot, turned } from './creatures/blow.js'
import { snapperFigure } from './creatures/snapper-figure.js'
import {
	createSplinters,
	heldToothGeometry,
	toothGeometry,
	tumble,
} from './creatures/snapper-tooth.js'
import { createHand } from './hand.js'
import { shardPoseAt } from './replay/timeline.js'
import T from './tune.js'
import { addArchitecture, pigment } from './courts/architecture-view.js'
import { addCourtyard, hasCourtyard } from './courts/courtyard.js'
import { lockTiles, mirrorTiles } from './courts/mirror-tiles.js'
import { carp, potterCarp, transfer } from './courts/water-gate.js'
import { carveGate } from './courts/heltborg-gate.js'
import { clayColors, wallGlaze } from './courts/light.js'
import { createShotMarks } from './range-view.js'
import { createRisingClay } from './rising-clay.js'
import { createStoneMarks } from './stone-marks.js'
import { addBorrowedView } from './borrowed-view.js'
import { createDeviceView } from './devices-view.js'
import { addLantern } from './lantern.js'
import { addNido } from './nido-view.js'
import { addWheel } from './wheel-view.js'

// Pure time-addressed view of a level: given any `slice` from `replay/timeline.js` and any
// `cameraState` from `camera.js`, every projectile, expression, hand finger, shard,
// shockwave, flare and rising-clay seam belongs to that exact moment `slice.t`.

// The editor permits up to forty jars. The glaze is every fifth chip.
const MAX_TERRA_SHARDS = 40 * 27
const MAX_SAND_SHARDS = 40 * 7
const ink = hex('ink')
const cream = '#fff7e6'
const warmFlare = '#fff2cc'
const gold = '#ffd35d'
const clay = hex('terracotta')
const easeOut = (x) => 1 - (1 - x) ** 3

// Stateless pooled marks so scrubbing back and forth across impacts allocates zero WebGL objects.
function createTimeEffects(parent, own) {
	const ringGeometries = new Map()
	const ringGeo = (width) => {
		let g = ringGeometries.get(width)
		if (!g) {
			g = own(new THREE.RingGeometry(1 - width, 1, 64).rotateX(-Math.PI / 2))
			ringGeometries.set(width, g)
		}
		return g
	}
	const spokeGeometries = new Map()
	const spokeGeo = (count, inner, width) => {
		const key = `${count}:${inner}:${width}`
		let g = spokeGeometries.get(key)
		if (!g) {
			g = own(spokeGeometry(count, inner, width))
			spokeGeometries.set(key, g)
		}
		return g
	}
	const sphereGeo = own(new THREE.SphereGeometry(1, 32, 20))

	const flares = []
	const shells = []
	const rings = []
	const spokePairs = []
	let flareUsed = 0,
		shellUsed = 0,
		ringUsed = 0,
		spokeUsed = 0

	function getFlare() {
		if (flareUsed < flares.length) return flares[flareUsed++]
		const { glow, streak } = airbrush()
		const bodyMat = own(
			new THREE.SpriteMaterial({
				map: glow,
				color: warmFlare,
				transparent: true,
				depthTest: false,
				depthWrite: false,
				blending: THREE.AdditiveBlending,
			}),
		)
		const lineMat = own(
			new THREE.SpriteMaterial({
				map: streak,
				color: warmFlare,
				transparent: true,
				depthTest: false,
				depthWrite: false,
				blending: THREE.AdditiveBlending,
			}),
		)
		const body = new THREE.Sprite(bodyMat)
		const line = new THREE.Sprite(lineMat)
		body.frustumCulled = line.frustumCulled = false
		body.layers.set(FORWARD_LAYER)
		line.layers.set(FORWARD_LAYER)
		glows(body, new THREE.Color(warmFlare).multiplyScalar(0.35))
		parent.add(body, line)
		const item = { body, line }
		flares.push(item)
		flareUsed++
		return item
	}

	function getShell() {
		if (shellUsed < shells.length) return shells[shellUsed++]
		const mat = own(shellMaterial(cream))
		const mesh = new THREE.Mesh(sphereGeo, mat)
		mesh.frustumCulled = false
		mesh.layers.set(FORWARD_LAYER)
		parent.add(mesh)
		shells.push(mesh)
		shellUsed++
		return mesh
	}

	function getRing(width) {
		if (ringUsed < rings.length) {
			const mesh = rings[ringUsed++]
			mesh.geometry = ringGeo(width)
			return mesh
		}
		const mesh = new THREE.Mesh(ringGeo(width), own(glowMaterial(cream)))
		mesh.frustumCulled = false
		mesh.layers.set(FORWARD_LAYER)
		parent.add(mesh)
		rings.push(mesh)
		ringUsed++
		return mesh
	}

	function getSpokes(count, inner = 0.45, width = 0.22) {
		if (spokeUsed < spokePairs.length) {
			const pair = spokePairs[spokeUsed++]
			pair.under.geometry = spokeGeo(count, inner, width + 0.14)
			pair.over.geometry = spokeGeo(count, inner, width)
			return pair
		}
		const under = new THREE.Mesh(spokeGeo(count, inner, width + 0.14), own(glowMaterial('#26445f')))
		const over = new THREE.Mesh(spokeGeo(count, inner, width), own(glowMaterial(cream)))
		under.frustumCulled = over.frustumCulled = false
		under.layers.set(FORWARD_LAYER)
		over.layers.set(FORWARD_LAYER)
		parent.add(under, over)
		const pair = { under, over }
		spokePairs.push(pair)
		spokeUsed++
		return pair
	}

	function drawFlare(
		at,
		age,
		{ color = warmFlare, size = 1.6, streak = 3, life = 0.28, y = 0.9, opacity = 1 },
	) {
		if (age < 0 || age >= life) return
		const k = age / life
		const { body, line } = getFlare()
		const bloom = k < 0.2 ? easeOut(k / 0.2) : 1
		body.visible = true
		body.position.set(at.x, y, at.z)
		body.scale.setScalar(size * (0.5 + 0.5 * bloom) * (1 + 0.15 * k))
		body.material.color.set(color)
		body.material.opacity = opacity * (k < 0.2 ? bloom : (1 - (k - 0.2) / 0.8) ** 2)
		const lineLife = life * 0.7
		if (age < lineLife) {
			const lk = age / lineLife
			line.visible = true
			line.position.set(at.x, y, at.z)
			line.scale.set(streak * (0.4 + 0.6 * easeOut(Math.min(1, lk * 3))), size * 0.08, 1)
			line.material.color.set(color)
			line.material.opacity = opacity * (1 - lk) ** 1.5
		} else {
			line.visible = false
		}
	}

	// A warm smudge where the ball was met. The glove and the ball stand in front of it,
	// and a harder ball leaves a larger one. It carries no bloom, which would spill over the fingers.
	let smudge = null
	function drawCatch(at, age, force) {
		const life = 0.06 + 0.05 * force
		if (age < 0 || age >= life) return
		if (!smudge) {
			smudge = new THREE.Sprite(
				own(
					new THREE.SpriteMaterial({
						map: airbrush().glow,
						color: gold,
						transparent: true,
						depthWrite: false,
					}),
				),
			)
			smudge.frustumCulled = false
			smudge.layers.set(FORWARD_LAYER)
			parent.add(smudge)
		}
		const k = age / life
		smudge.visible = true
		smudge.position.set(at.x, at.y, at.z)
		smudge.scale.setScalar((0.2 + 0.35 * force) * (0.7 + 0.3 * easeOut(k)))
		smudge.material.opacity = (0.1 + 0.6 * force) * (1 - k) ** 1.5
	}

	function drawShell(at, age, { color, from = 1, to = 1.9, life = 0.35, y = 1, opacity = 1.4 }) {
		if (age < 0 || age >= life) return
		const k = age / life
		const mesh = getShell()
		mesh.visible = true
		mesh.position.set(at.x, y, at.z)
		mesh.scale.setScalar(from + (to - from) * easeOut(k))
		mesh.material.uniforms.uColor.value.set(color)
		mesh.material.uniforms.uOpacity.value = opacity * (1 - k) ** 2
	}

	function drawRing(
		at,
		age,
		{ color, from = 0.5, to = 2, life = 0.4, width = 0.12, y = 0.04, opacity = 1 },
	) {
		if (age < 0 || age >= life) return
		const k = age / life
		const mesh = getRing(width)
		mesh.visible = true
		mesh.position.set(at.x, y, at.z)
		mesh.scale.setScalar(from + (to - from) * easeOut(k))
		mesh.material.color.set(color)
		mesh.material.opacity = opacity * (1 - k)
	}

	function drawSpokes(
		at,
		age,
		{ color, count = 10, from = 0.6, to = 2.2, life = 0.3, y = 0.05, opacity = 1, turn = 0 },
	) {
		if (age < 0 || age >= life) return
		const k = age / life
		const { under, over } = getSpokes(count)
		const radius = from + (to - from) * easeOut(k)
		const rot = turn + 0.25 * easeOut(k)
		const alpha = opacity * (1 - k) ** 1.5
		under.visible = over.visible = true
		under.position.set(at.x, y, at.z)
		over.position.set(at.x, y + 0.01, at.z)
		under.rotation.y = over.rotation.y = rot
		under.scale.setScalar(radius)
		over.scale.setScalar(radius)
		over.material.color.set(color)
		under.material.opacity = over.material.opacity = alpha
	}

	function hideUnused(prevFlares, prevShells, prevRings, prevSpokes) {
		for (let i = flareUsed; i < prevFlares; i++) {
			flares[i].body.visible = false
			flares[i].line.visible = false
		}
		for (let i = shellUsed; i < prevShells; i++) shells[i].visible = false
		for (let i = ringUsed; i < prevRings; i++) rings[i].visible = false
		for (let i = spokeUsed; i < prevSpokes; i++) {
			spokePairs[i].under.visible = false
			spokePairs[i].over.visible = false
		}
	}

	return {
		draw(entries, specs, forces) {
			const prevFlares = flareUsed,
				prevShells = shellUsed,
				prevRings = ringUsed,
				prevSpokes = spokeUsed
			flareUsed = shellUsed = ringUsed = spokeUsed = 0
			if (smudge) smudge.visible = false
			for (const { fact, age } of entries) {
				const at = { x: fact.x ?? 0, z: fact.z ?? 0 }
				if (fact.kind === 'crack') {
					// Small enough to see the crack open under it, and smaller still for a graze.
					const { square = 1 } = fact
					drawFlare(at, age, {
						color: cream,
						size: 0.4 + 0.4 * square,
						streak: 0.5 + 0.9 * square,
						life: 0.09,
						y: fact.y,
					})
				} else if (fact.kind === 'shatter') {
					const spec = specs?.[fact.jar]
					if (spec?.id === 'puffer') {
						const hit = fact.contact
						drawFlare(hit, age, { color: cream, size: 1.25, streak: 2, life: 0.14, y: hit.y })
						continue
					}
					const base = spec?.base ?? fact.y ?? 0
					if (fact.precision) {
						const hit = fact.contact
						drawShell(hit, age, { color: cream, from: 0.22, to: 1.85, life: 0.2, y: hit.y })
						drawFlare(hit, age, { color: cream, size: 1.7, streak: 5, life: 0.16, y: hit.y })
					} else {
						// The pieces tell this one. The light only marks where the ball went in.
						const hit = fact.contact
						drawFlare(hit, age, { size: 1.1, streak: 2.2, life: 0.1, y: hit.y })
					}
					drawSpokes(at, age, {
						color: cream,
						y: base + 0.05,
						count: 12,
						from: 1,
						to: 3.6,
						life: 0.4,
						turn: (fact.jar ?? 0) * 0.7,
					})
					drawRing(at, age, {
						color: clay,
						y: base + 0.04,
						from: 0.8,
						to: 4.5,
						life: 0.5,
						width: 0.16,
					})
				} else if (fact.kind === 'pop') {
					// The gold ring means it is finished. A stagger earns only a thin ring: a round
					// glow hanging between his teeth while time stands still looks like a ball to catch.
					if (!fact.staggered) {
						drawShell(at, age, { color: gold, from: 0.14, to: 0.66, life: 0.21, y: fact.y })
						drawFlare(at, age, { color: cream, size: 0.85, streak: 1.65, life: 0.13, y: fact.y })
					} else
						drawRing(at, age, {
							color: cream,
							y: fact.y,
							from: 0.25,
							to: 1.3,
							life: 0.16,
							width: 0.07,
						})
				} else if (fact.kind === 'catch') {
					drawCatch(fact, age, forces.get(fact) ?? 0)
				} else if (fact.kind === 'knock') {
					drawRing(at, age, {
						color: cream,
						from: 0.4,
						to: 2,
						life: 0.3,
						y: (fact.ground ?? 0) + 0.05,
					})
				} else if (fact.kind === 'bump' || fact.kind === 'dizzied') {
					drawRing(at, age, {
						color: cream,
						y: fact.y,
						from: 0.3,
						to: 1.4,
						life: 0.25,
						width: 0.07,
					})
				} else if (fact.kind === 'bounce' && fact.hard) {
					drawRing(at, age, {
						color: cream,
						y: (fact.y ?? 0) + 0.04,
						from: 0.2,
						to: 0.9,
						life: 0.25,
						width: 0.06,
						opacity: 0.6,
					})
				} else if (fact.kind === 'land' || fact.kind === 'pin' || fact.kind === 'dash') {
					drawSpokes(at, age, {
						color: cream,
						y: (fact.y ?? 0) + 0.05,
						count: 7,
						from: 0.3,
						to: 1.1,
						life: 0.2,
						opacity: 0.7,
						turn: fact.t * 3.1,
					})
				}
			}
			hideUnused(prevFlares, prevShells, prevRings, prevSpokes)
		},
		reset() {
			flareUsed = shellUsed = ringUsed = spokeUsed = 0
			if (smudge) smudge.visible = false
			hideUnused(flares.length, shells.length, rings.length, spokePairs.length)
		},
		clearSprites() {
			for (const { body } of flares) body.clear()
		},
	}
}

export function createLevelView(
	scene,
	architecture = null,
	range = false,
	{ level, light, lowSun, world, island, court, inkBall, lamplit } = {},
) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const root = new THREE.Group()
	root.name = 'level-view'
	scene.add(root)
	const architectureTime = { value: 0 }
	const stone = architecture ?? court
	let surface = island?.surface
	if (stone && !surface && level === 1)
		surface = potterCarp({ value: own(transfer(300, 810, carp)) })
	if (stone && !surface && level === 2) surface = lockTiles(mirrorTiles(own), true)
	const clearArchitecture = stone && addArchitecture(root, stone, architectureTime, island, surface)
	const shots = range ? createShotMarks(root, own) : null
	const snappers = []
	const creatures = new Map()
	let flock
	const timeEffects = createTimeEffects(root, own)
	const stoneMarks = createStoneMarks(root, own)

	// Pottery shards: two instanced pools (terracotta and sand glaze) driven analytically from `slice.shards`.
	const shardGeometry = own(new THREE.TetrahedronGeometry(0.16).scale(1.4, 0.45, 1))
	shardGeometry.userData.transient = true
	const shardMaterials = [own(makeStyleMaterial('terracotta')), own(makeStyleMaterial('sand'))]
	const terraShards = own(
		new THREE.InstancedMesh(shardGeometry, shardMaterials[0], MAX_TERRA_SHARDS),
	)
	const sandShards = own(new THREE.InstancedMesh(shardGeometry, shardMaterials[1], MAX_SAND_SHARDS))
	for (const mesh of [terraShards, sandShards]) {
		mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
		mesh.frustumCulled = false
		mesh.visible = false
		root.add(mesh)
	}
	const shardDummy = new THREE.Object3D()
	const shardState = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, material: 0 }

	// Only the walls and spawn zones belong to the editable encounter.
	const layout = new THREE.Group()
	root.add(layout)
	const pieces = []
	const keep = (thing) => (pieces.push(thing), thing)
	let risingClay
	let turnWheel
	let nido
	let lantern
	let borrowed
	let scarfWalls = []
	const devices = createDeviceView(layout, keep, shotMesh)
	function clearLayout() {
		nido?.dispose()
		layout.clear()
		for (const piece of pieces) piece.dispose()
		pieces.length = 0
	}
	// A Puffer at rest behind a low wall floats just high enough to show his prickles over it, and
	// bobs there, so you can tell where he is before he swells. Drawing only: he is no easier to hit.
	let lips = []
	// Cheeks alone, for the wind-up, whose mouth and eyes are his own.
	const mouthful = (k) => ({ cheeks: [k, k], full: k })
	// In real time, since the world all but stops while you stand and look at him.
	function dare(jar) {
		const now = performance.now() / 1000
		// A small bounce: the ball is judged against where he really is, a hand's breadth lower at most.
		jar.holder.position.y += 0.1 * Math.abs(Math.sin(5.2 * now))
		jar.holder.rotation.x = -0.24 - 0.06 * Math.sin(10.4 * now)
	}
	// A first meeting sends its creatures one at a time (`post.lessons` in tune.js). Those still to
	// come wait in view on the bench its arrival names, and one leaves it each time one arrives, so
	// you can see that the next is another and how many are left. They are drawings only: nothing
	// can touch them and they are in nobody's way.
	const bench = new THREE.Group()
	root.add(bench)
	let seats = []
	function seatBench(zones) {
		for (const seat of seats) seat.figure.dispose?.()
		bench.clear()
		seats = zones.flatMap((zone) =>
			(zone.bench?.seats ?? []).map(([x, z], i) => {
				const fish = zone.preset === 'small'
				const pot = zone.preset === 'big' && T.shooters.find((j) => j.preset === 'big')
				const shaggy = zone.preset === 'gaban' && T.shooters.find((j) => j.preset === 'gaban')
				const figure = shaggy
					? gabanFigure()
					: fish
						? pufferFigure(90 + i, null, pufferShade({ x, z }))
						: pot
							? jarFigure(pot.id)
							: snapperFigure(90 + i)
				// A figure may place its own root as it draws, so each sits in a holder.
				const holder = new THREE.Group().add(figure.root)
				holder.position.set(x, 0, z)
				if (pot || shaggy) holder.scale.setScalar((pot || shaggy).scale)
				bench.add(holder)
				const { opens, over, behind } = zone.bench
				return { figure, holder, fish, pot, shaggy, over, behind, x, z, turn: i + opens, up: 1 }
			}),
		)
	}
	const turnTo = (a) => Math.atan2(Math.sin(a), Math.cos(a))
	// Where each ball was a frame ago, to tell where it is going.
	const tracked = new Map()
	function drawBench(slice) {
		if (!seats.length) return
		const flying = []
		for (const [id, bx, , bz] of slice.balls) {
			const was = tracked.get(id)
			const dt = was ? slice.t - was.t : 0
			if (dt > 1e-4) flying.push({ x: bx, z: bz, vx: (bx - was.x) / dt, vz: (bz - was.z) / dt })
			tracked.set(id, { x: bx, z: bz, t: slice.t })
		}
		for (const seat of seats) {
			const { figure, holder, fish, pot, shaggy, over, x, z, turn } = seat
			const came = fish || pot || shaggy ? slice.jars.length : (slice.snappers?.length ?? 0)
			holder.visible = came <= turn
			if (!holder.visible) continue
			if (shaggy) {
				// Arms folded, he looks on from where he is going to fight. A ball that reaches him is not
				// for him: he shakes his head, and points for a while at the one it is for.
				const yaw = (holder.rotation.y = Math.atan2(slice.p[0] - x, slice.p[2] - z))
				if (flying.some((b) => Math.hypot(b.x - x, b.z - z) < 1.4)) seat.noAt = slice.t
				const since = slice.t - (seat.noAt ?? -Infinity)
				const at = slice.jars.findIndex((row) => row[0])
				const [, , , fx, , , , , , , , ...told] = slice.jars[at] ?? []
				const fz = told[2] ?? specs[at]?.z ?? z
				const side = Math.sign((fx - x) * Math.cos(yaw) - (fz - z) * Math.sin(yaw)) || 1
				const much = since >= 0 && at >= 0 ? 1 - THREE.MathUtils.smoothstep(since, 3.5, 4) : 0
				figure.draw({ t: slice.t, ...(much && { aside: { side, noAt: seat.noAt, much } }) })
				continue
			}
			if (fish || pot) {
				// His eyes over the lip, on you or on whatever ball is in the air. When one comes
				// near he ducks behind the stone until it has gone, so none is seen to pass through him.
				const [px, , pz] = slice.p
				let ball = null
				let near = Infinity
				for (const [, bx, by, bz] of slice.balls) {
					const d = Math.hypot(bx - x, bz - z)
					if (Math.hypot(bx - px, bz - pz) > 1.2 && d < near) {
						near = d
						ball = { x: bx, y: by, z: bz }
					}
				}
				// Only a ball coming his way, or one already upon him: he watches the rest.
				const meant = flying.some((b) => {
					const speed = Math.hypot(b.vx, b.vz)
					if (speed < 3) return false
					const along = ((x - b.x) * b.vx + (z - b.z) * b.vz) / speed
					const off = Math.abs((x - b.x) * b.vz - (z - b.z) * b.vx) / speed
					return along > 0 && along < 9 && off < 1.5
				})
				seat.up += ((meant || near < 2 ? 0 : 1) - seat.up) * 0.3
				const facing = Math.atan2(px - x, pz - z)
				holder.rotation.y = facing
				const aside = ball ? Math.atan2(ball.x - x, ball.z - z) - facing : 0
				if (pot) {
					// She stands on tiptoe behind the wall, wide-eyed, her face just clear of it.
					const still = { lift: 0, droop: 0 }
					const x = Math.max(-1, Math.min(1, 1.6 * Math.atan2(Math.sin(aside), Math.cos(aside))))
					const eyes = { open: 2.3, pupil: 1.1, brow: 0.12, x, y: ball ? 0 : -0.3 }
					figure.act({ lean: 0, toward: 0, spin: 0, hands: [still, still], ...eyes })
					const top = over - 0.12 + 0.05 * Math.sin(1.6 * slice.t + holder.position.x)
					holder.position.y = top - 2.2 * (1 - seat.up)
					continue
				}
				const face = {
					big: 0.7,
					wide: 0.25,
					lookX: Math.max(-1, Math.min(1, -1.6 * Math.atan2(Math.sin(aside), Math.cos(aside)))),
					lookY: ball ? Math.max(-1, Math.min(1, (ball.y - 1.6) / 3)) : 0,
				}
				figure.draw(slice.t, 0, pufferPose(0), false, 0, face)
				const lip = peek({ x, z }, slice.t)
				holder.position.y = over
					? over - 0.35 + 0.05 * Math.sin(1.9 * slice.t + x) - 2 * (1 - seat.up)
					: lip
						? seat.up * (lip + 0.62)
						: 0
				if (!lip && !over) stepAside(seat, flying)
			} else {
				holder.rotation.y = Math.atan2(slice.p[0] - x, slice.p[2] - z)
				if (seat.behind) {
					// Behind a low wall he is awake. His eyes and teeth show over it, he smacks his jaws at
					// you, and he ducks from any ball that comes his way.
					const [px, , pz] = slice.p
					const meant = flying.some((b) => {
						const speed = Math.hypot(b.vx, b.vz)
						if (speed < 3) return false
						const along = ((x - b.x) * b.vx + (z - b.z) * b.vz) / speed
						const off = Math.abs((x - b.x) * b.vz - (z - b.z) * b.vx) / speed
						return along > 0 && along < 9 && off < 1.5
					})
					const near = slice.balls.some(
						([, bx, , bz]) => Math.hypot(bx - x, bz - z) < 2 && Math.hypot(bx - px, bz - pz) > 1.2,
					)
					seat.up += ((meant || near ? 0 : 1) - seat.up) * 0.3
					holder.position.y = 0.25 + 0.05 * Math.sin(1.9 * slice.t + x) - 1.9 * (1 - seat.up)
					// The one before him is beaten: up he hops, for he is next.
					const next = came === turn && came > 0 && slice.snappers.every((s) => s.downAt !== null)
					if (next) holder.position.y += 0.6 * Math.abs(Math.sin(9 * slice.t))
					const gape = 0.12 + 0.4 * Math.max(0, Math.sin(2.4 * slice.t + x)) ** 3
					figure.draw(
						{
							...snapperPose({ stride: 0, attackAt: null, downAt: null }, 0),
							whip: { x: 0, z: 1, bend: 0, late: 0, askew: 0, gape, scowl: 0 },
						},
						slice.t,
					)
					continue
				}
				// Asleep on his haunches, mouth shut.
				stepAside(seat, flying)
				const doze = 0.42 + 0.04 * Math.sin(1.3 * slice.t + x)
				figure.draw(
					{
						...snapperPose({ stride: 0, attackAt: null, downAt: null }, 0),
						whip: { x: 0, z: 1, bend: doze, askew: 0.25, gape: 0, scowl: 0 },
					},
					slice.t,
				)
			}
		}
	}
	// With no stone to duck behind, a waiting creature hops out of a ball's way and back again,
	// so none is ever seen to pass through him.
	function stepAside(seat, flying) {
		let tx = 0
		let tz = 0
		for (const b of flying) {
			const speed = Math.hypot(b.vx, b.vz)
			if (speed < 3) continue
			const ux = b.vx / speed
			const uz = b.vz / speed
			const along = (seat.x - b.x) * ux + (seat.z - b.z) * uz
			const off = (seat.x - b.x) * -uz + (seat.z - b.z) * ux
			if (along < 0 || along > 9 || Math.abs(off) > 1.4) continue
			const side = off >= 0 ? 1 : -1
			tx = -uz * side * 1.7
			tz = ux * side * 1.7
		}
		seat.dx = (seat.dx ?? 0) + (tx - (seat.dx ?? 0)) * (tx || tz ? 0.45 : 0.06)
		seat.dz = (seat.dz ?? 0) + (tz - (seat.dz ?? 0)) * (tx || tz ? 0.45 : 0.06)
		seat.holder.position.x = seat.x + seat.dx
		seat.holder.position.z = seat.z + seat.dz
		// A ball that reaches him all the same gets a shake of the head: not his turn yet.
		const { x, z } = seat.holder.position
		if (flying.some((b) => Math.hypot(b.x - x, b.z - z) < 1)) seat.no = 1
		seat.no = (seat.no ?? 0) * 0.95
		seat.holder.rotation.y += 0.5 * seat.no * Math.sin(30 * seat.no)
	}
	function peek(spec, t) {
		let lift = 0
		for (const o of lips) {
			const dx = Math.max(0, Math.abs(spec.x - o.x) - o.halfX)
			const dz = Math.max(0, Math.abs(spec.z - o.z) - o.halfZ)
			if (Math.hypot(dx, dz) < 2.2) lift = Math.max(lift, o.height - 1.27 + 0.26)
		}
		return lift && lift + 0.05 * Math.sin(1.9 * t + spec.x)
	}
	let keepaway = false
	let farBall = false
	let portraitMark
	function setLayout({
		spawn,
		boxes,
		zones = [],
		devices: placed = [],
		wheel,
		footing,
		nido: night,
		borrowed: loan,
		jars,
		farBall: marked,
		keepaway: bears,
		hot,
	}) {
		clearLayout()
		portraitMark = level === 28 && spawn
		keepaway = island && bears && !range
		farBall = marked
		ballMaterial.uniforms.uStyleId.value = styleId(hot ? 'portalSpicy' : 'ammo')
		nido = night && !range ? addNido(layout, keep, sky, sunDisc, placed, island) : null
		lantern = lamplit && !range ? addLantern(layout, keep, nido ? { placed, boxes } : null) : null
		turnWheel = wheel && addWheel(layout, keep, wheel)
		if (footing) createFloorsView(layout, keep, footing, light)
		island?.dress?.(layout, keep)
		devices.set(placed, { flared: !!loan })
		hand.lower(!!loan)
		borrowed = loan && addBorrowedView(layout, keep, jars[0], placed, island?.wayOut, loan.first)
		scarfWalls = architecture ? [...architecture.stonework, ...boxes] : boxes
		lips = boxes.filter((o) => o.height > 1.2 && o.height < 1.7)
		seatBench(zones)
		const dressed = hasCourtyard(level) ? level : footing ? 17 : loan && 16
		if (!court && boxes.length && dressed) {
			addCourtyard(layout, keep, dressed, boxes, light)
		} else if (!court && boxes.length) {
			const walls = boxes.map(({ x, z, halfX, halfZ, height, bottom = 0 }) =>
				sandstone(2 * halfX, height - bottom, 2 * halfZ).translate(x, (height + bottom) / 2, z),
			)
			if (level === 25) {
				const finish = { lintel: 'porcelain', sill: 'jade', jamb: 'jade', panel: 'jade' }
				for (const [i, { id, height }] of boxes.entries()) {
					pigment(walls[i], clayColors[finish[id] ?? 'oxide'], height)
				}
				// A small casting of the king's Heron, clear of the throwing window.
				const panel = boxes.find((b) => b.id === 'panel')
				if (panel && !panel.bottom && panel.halfX >= 1.53 && panel.height >= 3.2) {
					carveGate({ carving: 'heron', x: 0, z: 0, d: 0 }, (cut, tint) => {
						cut.scale(0.2, 0.2, 0.17).translate(panel.x - 0.5, 0.12, panel.z + panel.halfZ)
						walls.push(pigment(cut, tint))
					})
				}
			}
			const geometry = keep(mergeGeometries(walls))
			for (const wall of walls) wall.dispose()
			// Flat underpainting keeps cover edges inked without printing the cast's dots.
			const pale = keep(makeStyleMaterial(nido ? 'enamelDusk' : 'cream', { flat: true }))
			const wash = new THREE.Mesh(geometry, keep(wallGlaze(pale.uniforms.uLightDir, level === 25)))
			wash.layers.set(FORWARD_LAYER)
			wash.renderOrder = -5
			layout.add(new THREE.Mesh(geometry, pale), wash)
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
		const figure = fish
			? pufferFigure(index, range ? null : shotMesh(), pufferShade(j))
			: j.id === 'gaban'
				? gabanFigure()
				: portraitMark
					? heronPortrait(j.id === 'botijo')
					: jarFigure(j.id)
		const holder = new THREE.Group()
		if (!fish) holder.scale.setScalar(j.scale)
		// A blow rocks the pot here, outside whatever attitude it has struck for itself.
		const rocker = new THREE.Group()
		rocker.add(figure.root)
		holder.add(rocker)
		const shadow = new THREE.Mesh(footprint, shade)
		shadow.layers.set(FORWARD_LAYER)
		root.add(holder, shadow)
		const highlight = shots?.highlight(fish ? holder : figure.root, j.id)
		// Hers opens the fight with your ball in her mouth, and it is the one she spits first.
		const mouthful = !portraitMark && j.id === 'tinaja' && !range && shotMesh()
		if (mouthful) {
			mouthful.visible = false
			figure.root.add(mouthful)
		}
		jar = { figure, holder, rocker, shadow, highlight, mouthful, swell: 1, spec: j }
		jars.set(index, jar)
		return jar
	}

	// Balls and the shadows that tell you where they are in depth.
	const ballGeometry = own(new THREE.IcosahedronGeometry(T.ballRadius, 2))
	const heldGeometry = own(new THREE.IcosahedronGeometry(T.heldRadius, 2))
	const ballMaterial = own(makeStyleMaterial('ammo'))
	const ashMaterial = own(makeStyleMaterial('gabanDeep'))
	// Prepare teeth only when a Snapper joins the fight, including one added in the editor.
	let tooth, heldTooth, ivory, splinters
	const shadowGeometry = own(new THREE.CircleGeometry(T.ballRadius * 1.1, 20).rotateX(-Math.PI / 2))
	const shadowMaterial = own(glowMaterial(ink, 0.42))
	const ringGeometry = own(new THREE.RingGeometry(T.ballRadius * 1.16, T.ballRadius * 1.23, 48))
	const ringMaterial = own(glowMaterial(cream))
	let landingRing
	const dotGeometry = own(new THREE.CircleGeometry(1, 12))
	const dotMaterial = own(glowMaterial(cream, 0.9))
	const dots = Array.from({ length: T.arcDots }, () => {
		const dot = new THREE.Mesh(dotGeometry, dotMaterial)
		dot.layers.set(FORWARD_LAYER)
		root.add(dot)
		return dot
	})
	// Far off, the ink round a ball is all you see of it. With `farBall` it is never drawn smaller than
	// you can make out, and close to it is its own size again.
	const FAR = 0.015 // of its distance from you
	const farGeometry = own(new THREE.CircleGeometry(1, 20))
	const farMaterial = own(glowMaterial(hex('ammo')))
	const trailGeometry = own(linkGeometry())
	const wake = trailGeometry.attributes.position
	for (let i = 0; i < wake.count; i++) if (wake.getZ(i) === 0) wake.setXYZ(i, 0, 0, 0)
	const trailMaterials = [own(glowMaterial(cream, 0.6)), own(glowMaterial(gold, 0.7))]
	function shotMesh(isTooth = false) {
		const mesh = isTooth ? new THREE.Mesh(tooth, ivory) : new THREE.Mesh(ballGeometry, ballMaterial)
		glows(mesh, '#ffe9a8')
		return mesh
	}
	const balls = new Map()
	function ball(id, isTooth) {
		let b = balls.get(id)
		if (b) return b
		const mesh = shotMesh(isTooth)
		mesh.userData.ballId = id
		const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
		shadow.layers.set(FORWARD_LAYER)
		const ring = new THREE.Mesh(ringGeometry, ringMaterial)
		ring.layers.set(FORWARD_LAYER)
		ring.renderOrder = 10
		const trail = new THREE.Mesh(trailGeometry, trailMaterials[0])
		trail.layers.set(FORWARD_LAYER)
		root.add(mesh, shadow, ring, trail)
		const far = new THREE.Mesh(farGeometry, farMaterial)
		far.layers.set(FORWARD_LAYER)
		mesh.add(far)
		b = { mesh, shadow, ring, trail, far, seen: 0 }
		balls.set(id, b)
		return b
	}

	const hand = createHand(root, own, heldGeometry, ballMaterial)
	let reload = 0
	// How hard each catch struck, kept with its fact so a replay draws the same mark.
	const catchForces = new WeakMap()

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
		lowSun
			? new THREE.Vector3(...light)
			: architecture
				? new THREE.Vector3(-0.78, 1, 0.29)
				: new THREE.Vector3(T.sun.x, T.sun.y, T.sun.z)
	)
		.normalize()
		.multiplyScalar(140)
	sunDisc.position.copy(sunAt)
	sunDisc.lookAt(0, 0, 0)
	sky.add(sunDisc)
	// The walk supplies its own stone and sky.
	if (!world && (!island || island.ownSky)) root.add(sky)

	const traveller = createReplaySalvia({ geometry: heldGeometry, material: ballMaterial })
	root.add(traveller.root)
	const rollAxis = new THREE.Vector3(0, 0, 1)
	const viewForward = new THREE.Vector3()
	const fromGlove = new THREE.Vector3()
	const tail = new THREE.Vector3()
	const rise = (age) => 1 - THREE.MathUtils.smoothstep(age, 0, T.throwReach)

	function drawShards(shardBursts) {
		terraShards.count = 0
		sandShards.count = 0
		for (const { burst, age } of shardBursts) {
			if (age < 0 || specs?.[burst.jar]?.id === 'gaban') continue // no clay in him
			for (const shard of burst.shards) {
				if (!shardPoseAt(shard, age, shardState)) continue
				const target = shardState.material === 1 ? sandShards : terraShards
				const limit = shardState.material === 1 ? MAX_SAND_SHARDS : MAX_TERRA_SHARDS
				if (target.count >= limit) continue
				shardDummy.position.set(shardState.x, shardState.y, shardState.z)
				shardDummy.rotation.set(shardState.rx, shardState.ry, shardState.rz)
				shardDummy.scale.setScalar(shardState.scale)
				shardDummy.updateMatrix()
				target.setMatrixAt(target.count++, shardDummy.matrix)
			}
		}
		terraShards.visible = terraShards.count > 0
		sandShards.visible = sandShards.count > 0
		if (terraShards.visible) terraShards.instanceMatrix.needsUpdate = true
		if (sandShards.visible) sandShards.instanceMatrix.needsUpdate = true
	}

	// Trigger live first-person hand animation on fresh gameplay facts.
	function tellHand(fact) {
		if (
			fact.kind === 'lever' ||
			fact.kind === 'grab' ||
			fact.kind === 'catch' ||
			fact.kind === 'call' ||
			fact.kind === 'throw' ||
			fact.kind === 'drop' ||
			fact.kind === 'knock'
		) {
			const force = hand.start(fact)
			if (fact.kind === 'catch') catchForces.set(fact, force)
			if (fact.kind === 'throw' && shots) reload = 0.32
		}
	}

	// Until her first spit of a gentle opening, she has your ball.
	const keeps = (slice, { mouthful, spec }) =>
		!!mouthful &&
		!!spec.opening?.gentle &&
		(slice.t < (spec.firstSpitAt ?? Infinity) || dueIn(slice, spec) < 1.3)
	// While you are learning, each of her throws shows in her mouth before it comes.
	function dueIn(slice, spec) {
		if (!spec.firstFight || slice.held !== null) return Infinity
		return (spec.spits.find((at) => at > slice.t) ?? spec.next + T.windup) - slice.t
	}

	// It stands proud of her lip and swells there, so it shows from across the Yard. As she draws
	// breath it settles back to the size it flies at.
	const PROUD = 2.1
	function drawMouthful(slice, jar, alive, windup) {
		const { mouthful, spec, figure } = jar
		mouthful.visible = !!alive && keeps(slice, jar)
		if (!mouthful.visible) return (jar.swell = 1)
		const breath = windup > 0 ? 1 - windup / T.windup : 0
		const want = PROUD + (1 - PROUD) * breath
		jar.swell += (want - jar.swell) * 0.14
		mouthful.scale.setScalar(jar.swell / spec.scale)
		mouthful.position.y = figure.mouth + ((jar.swell - 1) * T.ballRadius) / spec.scale
		inkBall?.dress(mouthful)
	}

	// Before that first spit she holds her breath while you stand still. Every step you take tips her
	// towards you and sets her hopping, and when you stop she sinks back.
	let stared = 0 // seconds of real play, which run on while the round crawls
	function drawEager(slice, jar) {
		const want = keeps(slice, jar) ? THREE.MathUtils.smoothstep(slice.scale, 0.1, 0.9) : 0
		jar.eager = (jar.eager ?? 0) + (want - (jar.eager ?? 0)) * 0.16
		jar.figure.root.rotation.x += 0.34 * jar.eager
		jar.holder.position.y += 0.16 * jar.eager * Math.abs(Math.sin(slice.t * 9))
		// Stand and stare, and she rears back and jabs the ball at you: this one is for you.
		if (jar.spec.firstFight && want < 0.5 && keeps(slice, jar)) {
			const beat = (stared % 1.5) / 1.5
			const rear =
				THREE.MathUtils.smoothstep(beat, 0, 0.45) - THREE.MathUtils.smoothstep(beat, 0.45, 0.55)
			const jab =
				THREE.MathUtils.smoothstep(beat, 0.47, 0.56) - THREE.MathUtils.smoothstep(beat, 0.6, 0.9)
			jar.figure.root.rotation.x += 0.42 * jab - 0.24 * rear
			jar.mouthful.position.y += 0.12 * rear
		}
	}

	// Where the ball and your glove lie from her face. She breaks in the attitude she was struck in.
	function moodOf(slice, beat, jar, x, y, yaw, windup, brokeAt, realised, gulpAt, _depth, vexed) {
		const eye = y + 1.1 * jar.spec.scale
		const toward = (px, py, pz) => {
			const dx = px - x,
				dz = pz - jar.spec.z
			const bearing = Math.atan2(dx, dz) - yaw
			return [
				Math.atan2(Math.sin(bearing), Math.cos(bearing)),
				Math.atan2(py - eye, Math.hypot(dx, dz)),
			]
		}
		const [px, py, pz, look, pitch] = slice.p
		const hand = toward(px, py + T.eye - 0.25, pz)
		const flying = beat && slice.balls.find((b) => b[0] === beat.ball)
		const { missed } = beat ?? {}
		const ball = flying
			? toward(flying[1], flying[2], flying[3])
			: missed
				? toward(missed.x, missed.y, missed.z)
				: hand
		// How squarely you are facing her, allowing for her size at this distance.
		const dx = x - px,
			dy = y + 0.8 * jar.spec.scale - (py + T.eye),
			dz = jar.spec.z - pz
		const away = Math.hypot(dx, dy, dz)
		const f = forwardOf(look, pitch)
		const off = Math.acos(Math.min(1, (dx * f.x + dy * f.y + dz * f.z) / away))
		const size = Math.atan2(jar.spec.scale, away)
		const aimed = 1 - THREE.MathUtils.smoothstep(off, size + 0.02, size + 0.14)
		const t = Math.min(slice.t, brokeAt)
		// The last of her neighbours to go down, and where she must look to see it.
		let fallen
		const fell = (at, fx, fy, fz) => {
			if (!(at <= t) || at <= (fallen?.at ?? -Infinity)) return
			if (Math.hypot(fx - x, fz - jar.spec.z) < 14) fallen = { at, look: toward(fx, fy, fz) }
		}
		slice.jars.forEach((row, i) => {
			const other = specs[i]
			if (other && other !== jar.spec) fell(row[8], row[3], row[4] + 0.8 * other.scale, other.z)
		})
		for (const actors of [slice.snappers, slice.herons])
			for (const { downAt, x, y = 0, z } of actors ?? [])
				if (downAt !== null) fell(downAt, x, y + 0.8, z)
		const at = (p) => toward(p.x, p.y, p.z)
		const news = realised && { at: realised.t, bell: at(realised), gate: at(realised.gate) }
		return jarActs[jar.spec.id]({
			t,
			windup,
			beat,
			ball,
			hand,
			aimed,
			fallen,
			news,
			gulpAt,
			vexed: vexed && { at: vexed.t, bell: at(vexed), dizzy: vexed.kind === 'dizzied' },
			keeps: keeps(slice, jar),
			glares: dueIn(slice, jar.spec) < 1.3,
		})
	}

	// How a jar stood the instant before a ball met it. Kept with the blow, because the frames that
	// tell it are forgotten long before the crack is.
	const struck = new WeakMap()
	function struckAs(slice, blow, i, jar) {
		let was = struck.get(blow)
		if (was) return was
		const then = slice.at?.(blow.t - 1e-4)
		if (!then?.jars[i]) return null
		const [, windup, yaw, x, y, crouch, , , , beat] = then.jars[i]
		const mood = moodOf(then, beat, jar, x, y, yaw, windup, Infinity)
		was = { mood, spin: mood.spin ?? 0, ...jarPose(windup, crouch, jar.spec.id) }
		struck.set(blow, was)
		return was
	}

	// Tracking a moving surface must use the requested pose, never the last draw.
	function poseCast(slice, fallen) {
		if (slice.snappers?.length && !tooth) {
			tooth = own(toothGeometry(T.ballRadius))
			heldTooth = own(heldToothGeometry(T.heldRadius))
			ivory = own(makeStyleMaterial('cream'))
			splinters = createSplinters(root, shardGeometry, ivory)
		}
		if (tooth) {
			const holdingTooth = slice.toothIds?.includes(slice.held)
			hand.ball.geometry = traveller.held.geometry = holdingTooth ? heldTooth : heldGeometry
			hand.ball.material = traveller.held.material = holdingTooth ? ivory : ballMaterial
		}
		if (landingRing) landingRing.visible = false
		if (fallen != null) {
			traveller.draw(slice, fallen, scarfWalls)
			traveller.held.userData.ballId = slice.held
		}
		if (slice.herons?.length) flock ??= createFlock(root, own, shots, light)
		flock?.draw(slice)
		for (const [name, { view }] of Object.entries(roster)) {
			if (view && slice[name] && !creatures.has(name))
				creatures.set(name, view(root, own, shotMesh()))
			creatures.get(name)?.draw(slice)
		}
		nido?.draw(slice)
		const count = slice.snappers?.length ?? 0
		while (snappers.length < count) {
			const figure = snapperFigure(snappers.length)
			root.add(figure.root)
			snappers.push(figure)
		}
		for (const [i, figure] of snappers.entries()) {
			const s = slice.snappers?.[i]
			figure.root.visible = !!s
			if (!s) continue
			figure.root.position.set(s.x, s.y ?? 0, s.z)
			figure.root.rotation.y = facing(s)
			const pose = weighed(recoil(snapperPose(s, slice.t), s, slice.t), s, slice.t)
			if (s.dizzyAt != null)
				pose.turn = turnTo(Math.atan2(slice.p[0] - s.x, slice.p[2] - s.z) - s.yaw)
			figure.draw(pose, slice.t)
		}

		// A backward seek can cross several waves, not just the next arrival.
		for (const [i, jar] of jars) {
			if (i >= slice.jars.length) jar.holder.visible = jar.shadow.visible = false
		}
		slice.jars.forEach(
			(
				[
					alive,
					windup,
					jarYaw,
					x,
					y,
					crouch,
					cracked,
					ground,
					brokeAt = Infinity,
					beat,
					blow,
					...told
				],
				i,
			) => {
				if (!specs[i]) return
				const jar = jarAt(i)
				const depth = told[2] ?? jar.spec.z
				jar.holder.visible = true
				jar.holder.rotation.y = jarYaw
				jar.shadow.visible = !!alive
				const base = ground ?? jar.spec.base
				jar.shadow.position.set(x, base + 0.03, depth)
				if (jar.spec.id === 'puffer') {
					const pose = pufferPose(windup)
					jar.highlight?.(pose)
					const rise = (1 - pose.puff) * peek({ x, z: depth }, slice.t)
					jar.holder.position.set(x, y + rise, depth)
					jar.shadow.scale.setScalar(pose.radius * (1 - 0.22 * (y - base + pose.center)))
					const flight = alive ? 0 : Math.max(0, slice.t - brokeAt)
					// In a first meeting behind a lip a beaten Puffer does not vanish. He comes back
					// down belly up and drifts to the end of the row, so you can see he is done with.
					const lip = peek({ x, z: depth }, slice.t)
					if (!alive && seats.length && lip && flight >= 0.6) {
						const k = THREE.MathUtils.smoothstep(flight, 0.6, 1.8)
						jar.holder.position.set(x + 3.6 * k, y + lip + 1.75, depth)
						jar.holder.rotation.set(Math.PI, jarYaw, 0.12 * Math.sin(1.4 * slice.t))
						jar.shadow.visible = false
						jar.figure.draw(slice.t, 0, pufferPose(0), true, 0, { daze: 1, cross: 1 })
						return
					}
					jar.holder.rotation.x = jar.holder.rotation.z = 0
					// Holding himself swollen for your ball he is not gaping in alarm. He scowls and
					// smirks with his cheeks out, sticks his belly at you and bounces: go on, then.
					const asking = alive && jar.spec.holds && windup < 0 && windup > -0.01
					// Full cheeks mean he has the ball, from the start of his turn until it leaves his lips.
					const full = alive && (slice.mouthfuls?.[i] || windup > 0)
					jar.full = (jar.full ?? 0) + ((full ? 1 : 0) - (jar.full ?? 0)) * (full ? 0.2 : 0.5)
					const has = jar.full > 0.03 && windup <= 0
					const cheek = has
						? holdingBall(slice.t, jar.full)
						: windup > 0
							? mouthful(THREE.MathUtils.smoothstep(windup, 0, 0.12))
							: asking
								? { press: 1, smug: 0.9 }
								: null
					// One being taught behind a lip keeps his eyes over it between swells, on his
					// beaten friend and then on you, and never sinks out of sight. A ball that comes
					// at his face then makes him duck and shake his head: not like that.
					if (alive && lip && jar.spec.holds && seats.length) {
						if (
							pose.puff < 0.5 &&
							slice.balls.some(([, bx, , bz]) => Math.hypot(bx - x, bz - depth) < 1.1)
						)
							jar.no = 1
						jar.no = (jar.no ?? 0) * 0.94
						jar.holder.position.y = y + (1 - pose.puff) * (lip + 0.62) * (1 - 0.85 * jar.no)
						jar.holder.rotation.y = jarYaw + 0.5 * jar.no * Math.sin(30 * jar.no)
						const glance = Math.sin(1.1 * slice.t + x) > 0.55 ? -0.9 : 0
						const face =
							pose.puff < 0.05 ? { ...cheek, big: 0.7, wide: 0.25, lookX: glance } : cheek
						jar.figure.draw(slice.t, asking ? 0 : windup, pose, cracked, 0, face)
						if (asking) dare(jar)
						return
					}
					jar.figure.draw(slice.t, asking ? 0 : windup, pose, cracked, flight, cheek)
					if (asking) dare(jar)
					return
				}
				if (jar.spec.id === 'gaban') {
					jar.shadow.visible = true
					jar.shadow.scale.setScalar(1.15 * jar.spec.scale)
					jar.holder.position.set(x, y, depth)
					// The thief walked to his post with your ball. His three friends vault the walls
					// to join him, then sit a moment after a hit before hopping out the same way.
					if (keepaway && i > 0) {
						const away = THREE.MathUtils.clamp(
							alive ? 1 - slice.t / 0.55 : (slice.t - brokeAt - 0.7) / 0.6,
							0,
							1,
						)
						jar.holder.position.y += 26 * away * (1 - away)
						jar.holder.position.x += (i === 2 ? -1 : 1) * 8 * away
						jar.shadow.scale.multiplyScalar(1 - away)
						jar.holder.visible = away < 1
					}
					// Only a lob has a blind side. Mark where it comes down, just short of his hands.
					if (slice.coats?.[i]?.mode === 'signal' && alive) {
						if (!landingRing) {
							landingRing = new THREE.Mesh(ringGeometry, ringMaterial)
							landingRing.layers.set(FORWARD_LAYER)
							landingRing.rotation.x = -Math.PI / 2
							root.add(landingRing)
						}
						const ahead = T.keepaway.hand + 0.45
						landingRing.visible = true
						landingRing.position.set(
							x + ahead * Math.sin(jarYaw),
							base + 0.04,
							depth + ahead * Math.cos(jarYaw),
						)
						landingRing.scale.setScalar(5 + 0.5 * Math.sin(slice.t * 10))
					}
					const stride = slice.coats?.[i]?.stride
					jar.figure.stroll.much = stride ? 1 : 0
					jar.figure.stroll.stride = stride ?? 0
					const { t } = slice
					const pose = {
						t,
						windup,
						coat: slice.coats?.[i],
						cracked,
						blow,
						beat,
						kept: slice.keptFor,
					}
					return jar.figure.draw({ ...pose, beaten: alive ? -1 : t - brokeAt })
				}
				if (portraitMark) {
					// A portrait faces the starting mark, never the moving player.
					jar.holder.rotation.y = Math.atan2(portraitMark.x - x, portraitMark.z - depth)
					jar.holder.position.set(x, y, depth)
					jar.shadow.scale.setScalar(jar.spec.scale)
					const broke = alive ? 0 : Number.isFinite(brokeAt) ? parted(slice.t - brokeAt) : 1
					jar.figure.draw(cracked, easeOut(broke))
					return
				}
				jar.figure.fracture.visible = !!cracked || !alive
				if (jar.mouthful) drawMouthful(slice, jar, alive, windup)
				const was = blow && struckAs(slice, blow, i, jar)
				const spin = was?.spin ?? 0
				// The clay keeps its crack, so it is drawn on whichever side she had turned to the ball.
				if (blow)
					jar.figure.wound(blow.turn - spin, blow.rise, alive ? 0.55 + 0.6 * blow.square : 1.9)
				const slender = jar.spec.id === 'botijo'
				const stance = { x, z: depth, yaw: jarYaw, base: slender ? 0.46 : 0.74, slender }
				jar.shadow.scale.setScalar(jar.spec.scale * (1 - (y - base) * 0.4))
				const mood =
					(!alive && was?.mood) || moodOf(slice, beat, jar, x, y, jarYaw, windup, brokeAt, ...told)
				if (alive) {
					jar.figure.act(mood)
					jar.figure.crack(0)
					// Once she has won, she needn't hang there with her last hop unfinished.
					const keep = 1 - mood.land
					const { tilt, width, height } = jarPose(windup, crouch * keep, jar.spec.id)
					jar.figure.root.rotation.x = tilt * keep
					jar.figure.root.scale.set(width, height, width)
					jar.holder.position.set(x, base + (y - base) * keep, depth)
					rockPot(jar.rocker, blow, blow ? slice.t - blow.t : -1, {
						...stance,
						calm: 1 - THREE.MathUtils.smoothstep(windup, 0, 0.4),
					})
					if (jar.mouthful) drawEager(slice, jar)
					const reeling = slice.t - (jar.spec.dazedAt ?? Infinity)
					const dizzy = reeling >= 0 ? Math.max(0, 1 - reeling / T.firstFight.daze) : 0
					jar.figure.root.rotation.z = 0.3 * dizzy * (dizzy && Math.sin(reeling * 8))
				} else {
					const broke = Number.isFinite(brokeAt) ? parted(slice.t - brokeAt) : 1
					// She parts in the attitude she was struck in, and it leaves the pieces as they fall.
					const gone = easeOut(broke)
					const held = 1 - gone
					const { tilt = 0, width = 1, height = 1 } = was ?? {}
					jar.figure.act({ ...mood, lean: mood.lean * held })
					jar.figure.root.rotation.x = tilt * held
					jar.figure.root.scale.set(
						1 + (width - 1) * held,
						1 + (height - 1) * held,
						1 + (width - 1) * held,
					)
					jar.figure.crack(gone, blow?.push && turned(blow.push, jarYaw + spin))
					jar.holder.position.set(x, base + (y - base) * (1 - broke), depth)
					rockPot(
						jar.rocker,
						blow && { ...blow, ...blow.contact },
						Math.min(slice.t - brokeAt, BREAK_HOLD),
						{ ...stance, calm: held },
					)
				}
			},
		)
	}

	function draw(slice, { cameraState, live = false, preview = false, catchable = null, arc = [] }) {
		if (architecture) architectureTime.value = slice.t
		const knock = slice.knock
		risingClay?.draw(slice, knock)
		devices.draw(slice.devices, slice.t)
		borrowed?.draw(slice, cameraState.eye, live)
		turnWheel?.(slice.t)
		shots?.setMarks(slice.marks ?? [])
		// Inspection already posed the cast to resolve the orbit centre.
		if (live || preview) poseCast(slice)

		const viewEye = cameraState.eye
		const facing = cameraState.quaternion
		viewForward.copy(cameraState.target).sub(viewEye).normalize()

		// Slow-time incoming trajectory dots, sized in screen space relative to the active camera.
		for (let i = 0; i < dots.length; i++) {
			const dot = dots[i]
			dot.visible = false
			if (!arc[i]) continue
			const depth = dot.position.copy(arc[i]).sub(viewEye).dot(viewForward)
			if (depth < 0.5) continue
			dot.visible = true
			dot.position.copy(arc[i])
			dot.quaternion.copy(facing)
			dot.scale.setScalar(Math.min(0.065, depth * 0.007) * (1 - (0.6 * i) / dots.length))
		}

		// Balls and velocity wakes
		if (slice.held !== null && !slice.toothIds?.includes(slice.held)) inkBall?.dress(hand.ball)
		for (const b of balls.values()) b.seen = 0
		for (const entry of slice.balls) {
			const [
				id,
				x,
				y,
				z,
				mine,
				vx,
				vy,
				vz,
				bounced,
				gravity,
				releasedAt = -Infinity,
				wakeFrom = releasedAt,
			] = entry
			if (
				id === slice.held ||
				id === slice.flyer?.ball ||
				id === slice.king?.ball || // he wears it
				(cameraState.lockedPov && id === knock?.ball && knock.age < T.impact)
			)
				continue
			const isTooth = slice.toothIds?.includes(id)
			const b = ball(id, isTooth)
			if (mine && !isTooth) inkBall?.dress(b.mesh)
			if (slice.heat && !isTooth) {
				const spent = id === slice.heat.ash
				b.mesh.material = spent ? ashMaterial : ballMaterial
				for (const twin of b.mesh.children) if (twin.userData.glowTwin) twin.visible = !spent
			}
			b.seen = 1
			const culprit = id === knock?.ball
			const squash =
				culprit && knock.bounce !== null
					? 1 - THREE.MathUtils.smoothstep(knock.age - knock.bounce, 0, 0.095)
					: 0
			b.mesh.scale.set(1 + 0.2 * squash, 1 - 0.3 * squash, 1 + 0.2 * squash)
			b.mesh.position.set(x, y - T.ballRadius * 0.3 * squash, z)
			// Let the drawing leave the glove while the physical ball follows the sight.
			const rising = mine && cameraState.lockedPov && !bounced && gravity === T.throwGravity
			if (rising) {
				fromGlove.set(-0.07, -0.25, 0).applyQuaternion(facing)
				b.mesh.position.addScaledVector(fromGlove, rise(slice.t - releasedAt))
			}
			if (isTooth) tumble(b.mesh, id, { vx, vy, vz }, slice.t, T.ballRadius)
			const away = b.mesh.position.distanceTo(viewEye) * FAR
			b.far.visible = !!farBall && !mine && !bounced && away > T.ballRadius
			b.far.scale.setScalar(away)
			b.far.quaternion.copy(facing)
			// Clear of the ball and its ink, on your side of it.
			b.far.position
				.copy(viewEye)
				.sub(b.mesh.position)
				.setLength(3 * T.ballRadius)
			const speed = Math.hypot(vx, vy, vz)
			b.trail.visible = !culprit && speed > 3
			if (b.trail.visible) {
				const age = Number.isFinite(wakeFrom) ? Math.max(0, slice.t - wakeFrom) : Infinity
				const back = Math.min(2.4 / speed, 0.12, age)
				b.trail.material = trailMaterials[mine]
				tail.set(x - vx * back, y - vy * back, z - vz * back)
				if (rising) tail.addScaledVector(fromGlove, rise(slice.t - releasedAt - back))
				link(b.trail, tail, b.mesh.position, tail.y, T.ballRadius * 0.225, b.mesh.position.y)
			}
			const floor = (world ?? architecture)?.floor(x, y, z) ?? 0
			const supported = Number.isFinite(floor) && (!world || floor <= y)
			const ground = world && supported ? floor : Math.max(0, floor)
			b.shadow.position.set(x, ground + 0.03, z)
			const s = supported ? Math.max(0.4, 1.4 - (y - floor) * 0.12) : 0
			b.shadow.scale.setScalar(s)
			b.ring.visible = id === catchable
			if (b.ring.visible) {
				b.ring.position.set(x, y, z)
				b.ring.quaternion.copy(facing)
			}
		}
		// The last chance to catch it has passed. Let the air out without lifting it off the paving.
		for (const { fact, age } of slice.effects ?? []) {
			if (fact.kind !== 'spent' || age >= 0.36) continue
			const b = ball(fact.ball)
			b.seen = 1
			b.far.visible = b.trail.visible = b.ring.visible = false
			const squash = THREE.MathUtils.smoothstep(age, 0, 0.14)
			const size = 1 - THREE.MathUtils.smoothstep(age, 0.08, 0.36)
			const width = (1 + 0.16 * squash) * size
			const height = (1 - 0.65 * squash) * size
			b.mesh.scale.set(width, height, width)
			b.mesh.position.set(fact.x, fact.y + T.ballRadius * height, fact.z)
			b.shadow.scale.setScalar(1.38 * width)
			b.shadow.position.set(fact.x, fact.y + 0.03, fact.z)
		}
		for (const [id, b] of balls) {
			if (b.seen) continue
			b.mesh.clear()
			root.remove(b.mesh, b.shadow, b.ring, b.trail)
			balls.delete(id)
		}

		sky.position.copy(viewEye)
		hand.rig.visible = !preview && cameraState.showHand
		if (hand.rig.visible && !live && slice.hand) {
			hand.applyPose(
				cameraState.recordedEye,
				cameraState.recordedQuat,
				slice.hand,
				cameraState.recordedRoll,
				slice,
			)
		}

		traveller.root.visible = !preview && !cameraState.showHand && !cameraState.hideBody

		lantern?.(slice, cameraState.showHand ? hand.ball : traveller.held, balls)
		drawShards(slice.shards ?? [])
		splinters?.(slice.effects ?? [])
		drawBench(slice)
		timeEffects.draw(slice.effects ?? [], specs, catchForces)
		stoneMarks.draw(slice.effects ?? [], slice.devices)
	}

	function stepLiveHand(slice, camera, realDt, beckoning, helped = null) {
		const { knock, bob } = slice
		stared += realDt
		if (reload > 0) reload -= realDt
		hand.draw(
			camera.eye,
			camera.quaternion,
			knock?.age === 0 ? 0 : realDt,
			knock ? 0 : bob,
			!knock && slice.held !== null && reload <= 0,
			beckoning,
			slice,
			helped,
		)
		if (camera.roll) hand.rig.rotateOnAxis(rollAxis, camera.roll)
	}

	function reset(nextSpecs = specs) {
		specs = nextSpecs
		hand.reset()
		if (borrowed) {
			borrowed.reset()
			hand.beckon() // go on, throw one
		}
		shots?.reset()
		risingClay?.reset()
		reload = shots ? 0.06 : 0
		timeEffects.reset()
		stoneMarks.draw([])
		terraShards.count = sandShards.count = 0
		terraShards.visible = sandShards.visible = false
		for (const b of balls.values()) {
			b.mesh.clear()
			root.remove(b.mesh, b.shadow, b.ring, b.trail)
		}
		balls.clear()
		for (const [index, jar] of jars) {
			const next = specs[index]
			const same =
				next?.id === jar.spec.id &&
				next.scale === jar.spec.scale &&
				(next.id !== 'puffer' || pufferShade(next) === pufferShade(jar.spec))
			if (!same) {
				root.remove(jar.holder, jar.shadow)
				jar.figure.dispose()
				jars.delete(index)
				continue
			}
			jar.spec = next
			jar.holder.visible = jar.shadow.visible = false
		}
	}

	return {
		hand,
		traveller,
		poseCast,
		draw,
		tellHand,
		stepLiveHand,
		setLayout,
		reset,
		skyAt(point) {
			sky.position.copy(point)
		},
		dispose() {
			reset([])
			clearLayout()
			timeEffects.clearSprites()
			flock?.dispose()
			for (const creature of creatures.values()) creature.dispose()
			for (const figure of snappers) figure.dispose()
			clearArchitecture?.()
			sunDisc.clear()
			traveller.dispose()
			scene.remove(root)
			for (const thing of owned) thing.dispose()
		},
	}
}
