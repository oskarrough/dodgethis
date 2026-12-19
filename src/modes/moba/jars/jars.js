import * as THREE from 'three'
import { mapLayout, matchRecipe } from '../maps/all-maps.js'
import { sweepObstacles } from '../obstacles.js'
import { look } from '../look.js'
import { floorOutline } from '../lobby-floor.js'
import { tune } from '../tune.js'
import { restyle } from '../restyle.js'
import { createJarSim, forwardOf, freeplay, previewEncounter } from './jars-sim.js'
import { createJarPortal } from './jars-portal.js'
import { createJarView } from './jars-view.js'
import { createJarHud } from './jars-hud.js'
import { createJarSounds } from './jars-sounds.js'
import T from './jars-tune.js'
import levels from './jars-levels.json'
import { createCourt, createTower } from './tower.js'
import { towerPalette } from './tower-light.js'
import { rememberLevel, towerLevel } from './campaign.js'
import { openJarEditor } from './jars-editor.js'

// ?mode=jars opens freeplay; &level=1 starts the first puzzle.
// Time moves when Kappa does. Win or lose, the round replays at true speed
// from behind her. One button: catch what is near, throw what is held. R starts over at any moment.

// The printed paving stops before the cliff. Use the same jagged outline as the visible isle.
function mesaFloor({ halfX, halfZ }) {
	const { margin, jag, step, seed } = tune.overthrowTerrain
	const rim = floorOutline({
		halfX: halfX + margin + jag,
		halfZ: halfZ + margin + jag,
		jag,
		step,
		seed,
	})
	return ({ x, z }) => {
		if (Math.abs(x) <= halfX && Math.abs(z) <= halfZ) return true
		let inside = false
		let a = rim.at(-1)
		for (const b of rim) {
			if (a.z > z !== b.z > z && x < a.x + ((z - a.z) * (b.x - a.x)) / (b.z - a.z)) inside = !inside
			a = b
		}
		return inside
	}
}

// Keep the opening sight line when possible. A draft can put a wall in it, or move
// the start onto a balcony. Reserve the width of the gate and a stride beyond it.
function approach({ spawn, boxes }, obstacles, ceramic, onFloor) {
	const { x, y = 0, z } = spawn
	const walls = [...obstacles, ...boxes].filter((o) => o.height > y && (o.bottom ?? 0) < y + 3)
	const supported = (p) =>
		ceramic ? Math.abs(ceramic.floor(p.x, y + 1e-5, p.z) - y) < 1e-5 : onFloor(p)
	for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
		const f = forwardOf(yaw, 0)
		const point = (d, side = 0) => ({ x: x + d * f.x - side * f.z, y, z: z + d * f.z + side * f.x })
		for (const d of [4.5, 3.5, 2.5]) {
			if (sweepObstacles(spawn, point(d + 0.75), T.radius, walls) !== null) continue
			if (sweepObstacles(point(d, -1.3), point(d, 1.3), 0.06, walls) !== null) continue
			if (!supported(point(d, -1.3)) || !supported(point(d, 1.3))) continue
			let clear = true
			for (let t = 0; t <= d + 0.75; t += 0.25) {
				if (!supported(point(t))) clear = false
			}
			if (clear) return { yaw, at: point(d) }
		}
	}
}

export function jarsMode(app, map) {
	app.modes.define('jars', {
		scheme: 'direct',
		start(run, { options }) {
			const params = new URLSearchParams(location.search)
			const requested = params.has('tower') ? towerLevel : Number(params.get('level'))
			let level =
				options.level ?? (levels[requested - 1] || requested === towerLevel ? requested : 0)
			const tower = level === towerLevel ? createTower() : null
			const range = params.has('range')
			function toggleRange() {
				// Use a fresh run in both directions: targets, marks and the held ball all belong to it.
				const url = new URL(location.href)
				if (range) url.searchParams.delete('range')
				else url.searchParams.set('range', '')
				history.replaceState(history.state, '', url)
				app.modes.start('jars', { options: { level, draft: encounter } })
			}
			restyle()
			const canvas = document.querySelector('.app')
			const back = () => app.modes.start('moba-front')
			const hud = createJarHud(run.signal, {
				onBack: back,
				onConfirm: confirmCard,
				onEdit: range ? null : edit,
				range,
				onRange: toggleRange,
			})
			run.signal.addEventListener('abort', () => app.setPalette({}))
			app.audio.setMusicScene('lobby')
			const sounds = createJarSounds()
			let ceramic, onFloor, obstacles, view
			function loadWorld() {
				view?.dispose()
				ceramic = tower ?? createCourt(level)
				const palette = ceramic ? towerPalette : matchRecipe(T.map).palette
				app.setPalette({ ...palette, glow: look.glow, lens: hud.lens })
				if (ceramic) ceramic.range = range
				view = createJarView(app.scene, ceramic, range)
				if (ceramic) {
					onFloor = ceramic.onFloor
					obstacles = ceramic.stonework
					return
				}
				map.start(run, () => ({ dispose() {} }), T.map)
				const layout = mapLayout(T.map)
				onFloor = mesaFloor(layout.bounds)
				const stone = tune.altamesa.view.waystone
				const m = tune.map
				obstacles = [
					...layout.boxes.map((b) => ({
						...b,
						height: b.kind === 'hedge' ? m.hedgeHeight : m.wallHeight,
					})),
					...layout.pillars.map((p) => ({
						...p,
						height: p.ruin === 'well' ? 0.62 : m.pillarHeight + m.capHeight,
					})),
					...layout.waystones.map((w) => ({ ...w, r: stone.radius, height: stone.height })),
				]
			}
			loadWorld()
			let encounter, camera
			let closeEditor = null
			let portal = null
			let waitForRelease = false
			let sim, frames, told, phase, scale, burst, replayTime, replayEnd, beat, yaw, pitch, walked
			let turn, turnSpeed, knock, rimHold, stairOffset
			let holdingJump = false
			let beckoning = false
			let active = !!options.level && !options.draft // Walk straight into the next level.
			let passLock = false
			const arrows = new Set()
			let turnAge = 0
			const chase = { yaw: 0, eye: new THREE.Vector3(), target: new THREE.Vector3(), fov: 62 }

			function resetTurn() {
				holdingJump = false
				arrows.clear()
				turnAge = 0
				beckoning = false
				turn = turnSpeed = 0
				scale = T.idle
			}

			// Keep the fixed geometry out of the editable draft. A draft without zones has removed them all.
			function forSim(draft) {
				const layout = ceramic ? { ...ceramic, zones: [], ...draft } : draft
				if (!range) return layout
				// A waves-only draft still gets stationary targets, one at each zone centre.
				const jars = draft.jars.length ? draft.jars : draft.zones
				return { ...layout, range, jars }
			}
			function closePortal(layout) {
				if (!portal) return
				portal.gate.dispose()
				if (portal.fallback && layout === encounter) view.setLayout(layout)
				portal = null
			}
			function begin(layout = encounter) {
				closePortal(layout)
				sim = createJarSim(forSim(layout), obstacles, onFloor)
				if (layout !== encounter) {
					if (level && !range) rememberLevel(level)
					encounter = layout
					view.setLayout(layout)
				}
				camera = view.firstPersonCamera()
				if (phase === 'done' || phase === 'portal') active = true
				frames = [sim.frame()]
				told = 0
				phase = 'play'
				knock = null
				rimHold = 0
				resetTurn()
				burst = 0
				replayTime = 0
				beat = 0
				yaw = sim.player.yaw
				pitch = sim.player.pitch
				walked = 0
				stairOffset = 0
				view.reset(sim.jars)
				app.intents.drain('local')
			}
			if (options.draft) begin(options.draft)
			else if (tower) {
				const { seed, spawn, jars, boxes, zones } = tower
				begin({ title: String(level), seed, spawn, jars, boxes, zones })
			} else begin(levels[level - 1] ?? freeplay())

			const bob = () => Math.sin(walked * 2.2) * 0.035 + stairOffset
			const locked = () => document.pointerLockElement === canvas
			function pause() {
				active = false
				resetTurn()
				sim.cancelGrab()
				if (locked()) document.exitPointerLock()
			}
			const inControl = () => phase === 'play' || phase === 'portal'
			function openPortal() {
				// If a draft walls the player in on all sides, restore the authored approach
				// for this walk only. E and R still own the unmodified draft.
				const path = approach(encounter, obstacles, ceramic, onFloor)
				const layout = path ? encounter : (tower ?? levels[level - 1])
				const route = path ?? approach(layout, obstacles, ceramic, onFloor)
				// The bare causeway and the central court both have a clear northbound lane.
				const spawn = tower?.spawn ?? T.spawn
				const { at, yaw: facing } = route ?? { yaw: 0, at: { x: spawn.x, y: 0, z: spawn.z - 4 } }
				const walkLayout = route ? layout : { ...layout, spawn, boxes: [] }
				if (!path) view.setLayout(walkLayout)
				view.reset()
				const cleared = { ...forSim(walkLayout), jars: [], zones: [] }
				const walk = createJarSim(cleared, obstacles, onFloor)
				const nextLevel = level === towerLevel ? null : level + 1
				const gate = createJarPortal(app, { at, yaw: facing, nextLevel, seconds: sim.endedAt })
				const start = { ...walk.player, yaw: facing, pitch: 0.12 }
				portal = { gate, walk, start, nextLevel, fallback: !path }
				phase = 'portal'
				resetWalk()
			}
			function resetWalk() {
				Object.assign(portal.walk.player, portal.start)
				portal.gate.reset(portal.walk.player)
				yaw = portal.start.yaw
				pitch = portal.start.pitch
				walked = stairOffset = burst = 0
				resetTurn()
				const { move } = app.intents.drain('local')
				waitForRelease = Math.hypot(move.x, move.z) > 0.01
			}
			function crossPortal() {
				const { nextLevel } = portal
				if (!nextLevel) return back()
				// Release the mesa run without releasing the pointer on its canvas.
				if (nextLevel === towerLevel) {
					passLock = true
					return app.modes.start('jars', { options: { level: towerLevel } })
				}
				level = nextLevel
				if (ceramic) loadWorld()
				begin(levels[level - 1])
			}
			function edit() {
				if (range || closeEditor) return
				pause()
				closePortal(encounter)
				run.intents.cancel('local')
				hud.hide(true)
				closeEditor = openJarEditor({
					onBack: back,
					encounter,
					tower: ceramic,
					obstacles,
					preview: (draft) => previewEncounter(forSim(draft), obstacles, onFloor),
					onPlay(edited, paused = false) {
						closeEditor()
						closeEditor = null
						hud.hide(false)
						run.intents.cancel('local')
						begin(edited)
						if (paused) return pause()
						active = true
						canvas.requestPointerLock?.()?.catch?.(() => {})
					},
				})
			}
			run.intents.suspend(() => !!closeEditor)
			if (params.has('editor')) edit()
			function act() {
				if (closeEditor || portal) return
				if (phase === 'replay') return skip()
				if (phase === 'done') return begin()
				if (phase !== 'play') return
				beckoning = false
				const did = sim.click(bob(), performance.now() / 1000)
				if (did) burst = Math.max(burst, did === 'grab' ? T.grabBurst : T.burst)
				if (did === 'throw') app.camera.kick(0.35)
			}
			function skip() {
				replayTime = Infinity
			}
			const release = () => {
				beckoning = false
			}
			// Enter needs no pointer lock. A click on the paper works like a click on the canvas.
			function confirmCard(mouse) {
				if (closeEditor || (phase !== 'done' && (!inControl() || active))) return
				if (mouse && !locked()) canvas.requestPointerLock?.()?.catch?.(() => {})
				if (phase === 'done') act()
				else active = true
			}
			const onDown = (e) => {
				if (closeEditor) return
				// Core already suppresses the canvas menu. Only a fresh press in play can beckon.
				if (e.button === 2 && phase === 'play' && active && locked()) {
					beckoning = sim.player.held === null
					return
				}
				if (e.button !== 0) return
				if (phase === 'done' || (inControl() && !active)) return confirmCard(true)
				if (!locked() && inControl()) canvas.requestPointerLock?.()?.catch?.(() => {})
				act()
			}
			const onMove = (e) => {
				if (!active || !locked() || !inControl()) return
				const before = pitch
				yaw -= e.movementX * T.look
				pitch = THREE.MathUtils.clamp(pitch - e.movementY * T.look, -1.35, Math.PI / 2 - 0.001)
				turn += Math.hypot(e.movementX * T.look, pitch - before)
			}
			function turnBy(angle) {
				yaw += angle
				turn += Math.abs(angle)
			}
			const onKey = (e) => {
				if (closeEditor || e.ctrlKey || e.metaKey || e.altKey) return
				// Leave native controls their defaults without passing movement keys to the game.
				if (
					e.target?.closest?.(
						'input, textarea, select, [contenteditable], button, summary, a[href], [role="button"]',
					)
				) {
					if (/^(Space|ShiftLeft|ShiftRight|Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code))
						e.stopPropagation()
					return
				}
				// Only horizontal arrows belong to the camera. Up and Down still reach core movement.
				const horizontal = e.code === 'ArrowLeft' || e.code === 'ArrowRight'
				if (horizontal) e.stopPropagation()
				if (e.isComposing || e.defaultPrevented) return
				if (active && inControl() && e.code.startsWith('Arrow')) e.preventDefault()
				if (e.code === 'Space' && !inControl()) {
					e.stopPropagation() // Retrying with Space mustn't also queue a jump.
					e.preventDefault()
				}
				if (e.repeat) return
				if (horizontal && active && inControl()) {
					arrows.add(e.code)
					turnAge = 0
					if (arrows.size === 1) turnBy(e.code === 'ArrowLeft' ? T.arrow.tap : -T.arrow.tap)
				} else if (e.code === 'KeyE') return edit()
				if (e.key === 'Enter') confirmCard(false)
				else if (e.code === 'KeyC' && (phase === 'replay' || (phase === 'play' && active))) act()
				else if (e.code === 'Escape' && inControl()) pause()
				else if (e.code === 'KeyR') begin()
				else if (e.code === 'Space' && phase === 'replay') skip()
				else if (e.code === 'Space' && phase === 'done') begin()
			}
			document.addEventListener('keydown', onKey, { signal: run.signal })
			window.addEventListener('keyup', (e) => arrows.delete(e.code), {
				capture: true,
				signal: run.signal,
			})
			document.addEventListener(
				'pointerlockchange',
				() => {
					if (locked() && !closeEditor && phase !== 'done') active = true
					else pause()
				},
				{ signal: run.signal },
			)
			window.addEventListener(
				'mouseup',
				(e) => {
					if (e.button === 2) release()
				},
				{ signal: run.signal },
			)
			window.addEventListener('blur', pause, { signal: run.signal })
			canvas.addEventListener('pointercancel', release, { signal: run.signal })
			canvas.addEventListener('mousedown', onDown)
			window.addEventListener('mousemove', onMove)
			run.signal.addEventListener('abort', () => {
				canvas.removeEventListener('mousedown', onDown)
				window.removeEventListener('mousemove', onMove)
				closeEditor?.()
				closePortal()
				if (locked() && !passLock) document.exitPointerLock()
				view.dispose()
			})

			// Take the last displayed look, not any mouse motion queued for the hit frame.
			// The turn is fixed once: it cannot change sides around the 180° seam.
			function knockout(fact) {
				const start = camera.eye.clone()
				const look = camera.target.clone().sub(start)
				const yaw = Math.atan2(-look.x, -look.z)
				const pitch = Math.atan2(look.y, Math.hypot(look.x, look.z))
				const { x, z } = sim.player
				const side = Math.sign((fact.x - x) * Math.cos(yaw) - (fact.z - z) * Math.sin(yaw)) || 1
				const floor = new THREE.Vector3(x, fact.ground + 0.25, z)
				floor.lerp(start, 1 - sim.cameraReach(start, floor))
				const shooter = sim.shooter(fact.jar, floor)
				let turn = 0,
					tilt = 0
				if (shooter) {
					const dx = shooter.x - floor.x,
						dz = shooter.z - floor.z
					const delta = Math.atan2(-dx, -dz) - yaw
					turn = Math.atan2(Math.sin(delta), Math.cos(delta))
					if (Math.abs(turn) < 0.055) turn = 0
					tilt = Math.atan2(shooter.y - floor.y, Math.hypot(dx, dz))
				}
				const duration = 0.26 + (0.34 * Math.abs(turn)) / Math.PI
				return {
					start,
					floor,
					yaw,
					pitch,
					turn,
					tilt,
					duration,
					side,
					ball: fact.ball,
					age: 0,
					bounce: null,
				}
			}

			// Only the live knockout cuts away from the court's regular sounds and marks.
			function tellUpTo(t, { silent = false } = {}) {
				while (told < sim.facts.length && sim.facts[told].t <= t) {
					const fact = sim.facts[told++]
					if (fact.kind === 'knock' && phase === 'play') {
						knock = knockout(fact)
						view.tell(fact, true)
						sounds.impact()
						continue
					}
					if (knock) {
						if (fact.kind === 'bounce' && fact.ball === knock.ball && knock.bounce === null) {
							knock.bounce = knock.age
							view.tell({ ...fact, hard: true })
							sounds.hop()
						}
						continue
					}
					if (phase === 'play' && fact.kind === 'catch' && fact.closing) burst = T.burst
					view.tell(fact, phase === 'play')
					if (fact.kind === 'shatter') {
						if (fact.precision && phase === 'play') rimHold = T.rimHold
						app.camera.shake(phase === 'play' ? 0.5 : 0.3)
					}
					if (fact.kind === 'knock') app.camera.shake(0.6)
					if (silent || (phase !== 'play' && ['crack', 'shatter', 'won'].includes(fact.kind)))
						continue
					// A replay hears each cue from Kappa's ears, not the chase camera.
					const recorded = phase === 'replay' ? frameAt(fact.t) : null
					const listener = recorded
						? { x: recorded.p[0], z: recorded.p[2], yaw: recorded.p[3] }
						: sim.player
					let source = fact.x === undefined ? undefined : { x: fact.x, z: fact.z }
					if (fact.kind === 'windup' || fact.kind === 'spit') {
						const jar = sim.jars[fact.jar]
						source = { x: recorded ? recorded.jars[fact.jar][3] : jar.x, z: jar.z }
					}
					if (source && fact.jar !== undefined) source.preset = sim.jars[fact.jar]?.preset
					sounds.play(fact, listener, source)
				}
			}

			function stepWorld(seconds, input) {
				const now = performance.now() / 1000
				const body = portal?.walk ?? sim
				let left = seconds
				let first = true
				while (left > 1e-6) {
					const dt = Math.min(left, 1 / 120)
					const before = sim.facts.length
					const foot = body.player.y
					const step = first ? input : { ...input, jump: false, dash: false }
					if (portal) body.walk(dt, step)
					else body.step(dt, step)
					// The foot lands on each tread; ease the eye and the reticle together.
					if (tower) {
						if (body.player.grounded)
							stairOffset = THREE.MathUtils.clamp(stairOffset + foot - body.player.y, -0.3, 0.3)
						stairOffset = THREE.MathUtils.damp(stairOffset, 0, 20, dt)
					}
					// A collision on this step wins over a closing glove.
					left -= dt
					if (phase === 'play') sim.finishGrab(now - left / scale, bob())
					first = false
					if (portal) continue
					// Practice has no replay. Only the pause card needs to know we've left the start.
					if (range && frames.length > 1) continue
					// Record the exact pose at a spit or a mid-air shatter, even between samples.
					if (sim.facts.length !== before || sim.t - frames.at(-1).t >= 1 / 60)
						frames.push(sim.frame())
				}
			}

			function play(dt) {
				const intent = app.intents.drain('local')
				if (!active) return
				const body = portal?.walk ?? sim
				if (portal && waitForRelease) {
					waitForRelease = Math.hypot(intent.move.x, intent.move.z) > 0.01
					if (waitForRelease) return
				}
				if (arrows.size === 1) {
					const direction = arrows.has('ArrowLeft') ? 1 : -1
					const speed =
						T.arrow.speed * THREE.MathUtils.smoothstep(turnAge + dt / 2, 0, T.arrow.ramp)
					turnBy(direction * speed * dt)
					turnAge += dt
				}
				const pressed = (action) => intent.pressed.some((p) => p.action === action)
				const input = {
					move: intent.move,
					jump: pressed('jump'),
					dash: pressed('dash'),
					yaw,
					pitch,
				}
				body.player.yaw = yaw
				body.player.pitch = pitch
				const moving = body.moving(input) || input.jump || input.dash
				burst = Math.max(0, burst - dt)
				// Average the camera's angular travel over real time before pricing a turn.
				// The smoothstep leaves tiny aim corrections close to idle.
				turnSpeed = Math.min(
					T.sweepSpeed,
					THREE.MathUtils.damp(turnSpeed, dt > 0 ? turn / dt : 0, 32, dt),
				)
				turn = 0
				const look =
					T.idle + (T.sweep - T.idle) * THREE.MathUtils.smoothstep(turnSpeed, 0, T.sweepSpeed)
				let target = moving || burst > 0 ? 1 : look
				// Only the Space press that launched this jump can slow its crest.
				const p = body.player
				holdingJump = app.input.keyHeld('Space') && (input.jump ? p.grounded : holdingJump)
				const dash = p.dash > 0 || (input.dash && p.dashCooldown <= 0)
				const hanging = holdingJump && p.jumping && !dash && burst === 0
				if (hanging) {
					const { scale: slow, crest, edge } = T.hang
					const k = THREE.MathUtils.smoothstep(Math.abs(p.vy), crest, edge)
					target = Math.min(target, slow + (1 - slow) * k)
				}
				const rate = hanging || target > scale ? T.rise : T.fall
				scale += (target - scale) * Math.min(1, rate * dt)
				const before = { x: p.x, z: p.z }
				stepWorld(Math.min(dt, 1 / 30) * scale, input)
				if (p.grounded) walked += Math.hypot(p.x - before.x, p.z - before.z)
				if (portal) {
					if (p.y <= 0 && !onFloor(p)) resetWalk()
					return
				}
				tellUpTo(sim.t)
				if (sim.over) {
					phase = 'beat'
					beckoning = false
					beat = T.beat
				}
			}

			// Replay frames at world time `t`, blended between the two recorded either side.
			function frameAt(t) {
				let lo = 0,
					hi = frames.length - 1
				if (t >= frames[hi].t) return { ...frames[hi], t }
				while (hi - lo > 1) {
					const mid = (lo + hi) >> 1
					if (frames[mid].t <= t) lo = mid
					else hi = mid
				}
				const a = frames[lo],
					b = frames[hi]
				const k = (t - a.t) / (b.t - a.t || 1)
				const mix = (x, y) => x + (y - x) * k
				const angle = (x, y) => x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * k
				return {
					...a,
					t,
					p: [
						mix(a.p[0], b.p[0]),
						mix(a.p[1], b.p[1]),
						mix(a.p[2], b.p[2]),
						angle(a.p[3], b.p[3]),
						mix(a.p[4], b.p[4]),
					],
					jars: a.jars.map(([alive, windup, yaw, x, y, coil, cracked, base], i) => {
						const next = b.jars[i]
						return [
							alive,
							windup,
							angle(yaw, next[2]),
							mix(x, next[3]),
							mix(y, next[4]),
							mix(coil, next[5]),
							cracked,
							base,
						]
					}),
					balls: a.balls.map((ball) => {
						const next = b.balls.find((n) => n[0] === ball[0])
						return next
							? [
									ball[0],
									mix(ball[1], next[1]),
									mix(ball[2], next[2]),
									mix(ball[3], next[3]),
									...ball.slice(4),
								]
							: ball
					}),
				}
			}

			function startReplay() {
				phase = 'replay'
				// Play the extra bounce through the usual replay tail instead of extending it.
				replayEnd = (knock ? sim.endedAt + T.beat * 0.35 : sim.t) + T.replayTail
				knock = null
				replayTime = 0
				told = 0
				view.reset()
				chase.yaw = frames[0].p[3]
			}

			function chaseCamera(frame, dt) {
				const [px, py, pz, faceYaw] = frame.p
				chase.yaw +=
					Math.atan2(Math.sin(faceYaw - chase.yaw), Math.cos(faceYaw - chase.yaw)) *
					Math.min(1, dt * 3)
				const f = forwardOf(chase.yaw, 0)
				chase.eye.set(px - f.x * 6, py + 4.6, pz - f.z * 6)
				const shoulder = { x: px, y: py + T.eye, z: pz }
				const reach = sim.cameraReach(shoulder, chase.eye)
				chase.eye.lerp(shoulder, 1 - reach)
				chase.target.set(px + f.x * 5, py + 0.6, pz + f.z * 5)
				return chase
			}

			run.system('present', ({ dt }) => {
				if (closeEditor) return
				// Keep the contact drawing for a few real milliseconds, never in the replay.
				if (rimHold > 0) {
					rimHold -= dt
					if (rimHold > 0) return
				}
				let frame
				if (inControl()) {
					play(dt)
					frame = (portal?.walk ?? sim).frame()
				} else if (phase === 'beat') {
					let seconds = dt * 0.35
					if (knock) {
						const before = knock.age
						knock.age += dt
						seconds = Math.max(0, knock.age - Math.max(T.impact, before))
						const floor = T.impact + T.drop
						if (before < floor && knock.age >= floor) sounds.collapse()
						const bounce = knock.bounce ?? T.impact + T.rebound + 0.15
						// An early bounce on a stair must not cut off the reveal.
						beat =
							Math.max(bounce + T.aftermath, T.impact + Math.max(T.drop, knock.duration) + 0.3) -
							knock.age
					} else beat -= dt
					stepWorld(seconds, { move: { x: 0, z: 0 }, yaw, pitch })
					tellUpTo(sim.t)
					frame = sim.frame()
					if (beat <= 0) startReplay()
				}
				if (phase === 'replay' || phase === 'done') {
					replayTime += dt
					if (replayTime >= replayEnd) {
						if (phase === 'replay') {
							// Skipping lands on the end: tell everything at once so the court shows how it finished.
							tellUpTo(Infinity, { silent: replayTime === Infinity })
							if (level && !range && sim.over === 'won') openPortal()
							else {
								phase = 'done'
								pause()
							}
						}
						replayTime = replayEnd
					}
					if (portal) frame = portal.walk.frame()
					else {
						tellUpTo(replayTime)
						frame = frameAt(replayTime)
						camera = chaseCamera(frame, dt)
					}
				}
				const firstPerson = inControl() || phase === 'beat'
				const catchable = phase === 'play' ? sim.catchable(bob()) : null
				view.draw(frame, {
					firstPerson,
					beckoning,
					knock,
					catchable: catchable?.id ?? null,
					realDt: dt,
					dt: firstPerson && !knock ? dt * Math.max(scale, 0.35) : dt,
					bob: firstPerson ? bob() : 0,
					arc: phase === 'play' && scale < 0.4 ? sim.arc() : [],
					fallen:
						sim.over === 'lost' && !firstPerson
							? Math.min(1, Math.max(0, (replayTime - sim.endedAt) / 0.35))
							: 0,
				})
				if (firstPerson) camera = view.firstPersonCamera()
				if (!ceramic) map.update(dt)
				app.camera.update(dt)
				if (knock) app.camera.view.rotateZ(camera.roll)
				if (portal && portal.gate.update(dt, app.camera.view, portal.walk.player))
					return crossPortal()
				let title, action
				if (inControl() && !active) {
					title = encounter.title
					action = portal || frames.length > 1 ? 'Resume' : 'Play'
				} else if (phase === 'done') {
					const result = sim.over === 'won' ? 'Cleared' : 'Kappa is out'
					title = `${result} · ${(sim.endedAt ?? sim.t).toFixed(1)} s`
					action = 'Retry'
				}
				hud.update({
					title,
					action,
					knocked: !!knock,
					impact: knock?.age < T.impact,
					aim: frame.held !== null ? 'held' : catchable ? 'catch' : 'idle',
					replay: !firstPerson,
				})
			})
			run.camera.frame(() => camera)

			run.debug.expose({
				jars: {
					get editing() {
						return !!closeEditor
					},
					get level() {
						return level
					},
					get sim() {
						return portal?.walk ?? sim
					},
					get phase() {
						return phase
					},
					// Automation has no pointer lock: stand in for it, turn the eye, press the button.
					play() {
						active = true
					},
					aimAt(x, y, z) {
						const p = (portal?.walk ?? sim).player
						const dx = x - p.x,
							dy = y - (p.y + T.eye),
							dz = z - p.z
						yaw = Math.atan2(-dx, -dz)
						pitch = Math.atan2(dy, Math.hypot(dx, dz))
					},
					click: act,
					restart: begin,
					skip,
				},
			})

			return {
				snapshot: () => ({ screen: phase }),
				apply: () => false,
				validFact: () => false,
			}
		},
	})
}
