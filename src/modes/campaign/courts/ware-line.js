import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { bump, clamp, easeOver } from '../creatures/motion.js'
import { yourBall } from '../creatures/your-throw.js'
import T from '../tune.js'
import { paintedClay, tall, wallAt } from './wheel-pot.js'

// A rope runs from the kiln over the Wheel, round a mast and home again, hung with small copies of
// the Wheel in raw clay. It hangs still until you have won Hot clay. Then the kiln is lit: the pots
// go in raw, come out glowing and cool to their glaze on the way. The jar in the Wheel leaps up and
// taps every other one with her head, as a potter does to hear whether it is sound. Raw clay only
// knocks about. Fired clay rings.
const y = 1.8 // the decks of both terraces
const over = { x: -47.6, z: -20.2, up: 6.2 } // the rope above the middle of the Wheel
const out = { x: -42, z: -30.2, up: 4.95 } // both ends are inside the kiln's dome
const back = { x: -43, z: -30.2, up: 4.95 }
const sheave = { r: 0.75, past: 3.25, up: 6.5 }
const count = 14 // even, as she taps every other one
const inKiln = 1.6 // metres of rope you never see
const hook = 0.38
const size = 0.62 / tall
const wake = { wait: 0.7, time: 2.2 } // seconds from your coming out to full speed
const heat = { from: 2, over: 8.5 } // metres along the rope
// She rings the first few for you, then works on quietly until you have been right away and back.
const visit = { near: 18, gone: 32, rings: 3 } // metres from the Wheel
const long = 1e3 // seconds ago
const notes = [0.75, 0.84, 0.94, 1.125, 1.26, 1.5, 1.125]

const length = Math.hypot(over.x - out.x, over.z - out.z)
const along = { x: (over.x - out.x) / length, z: (over.z - out.z) / length }
const west = { x: -along.z, z: along.x }
const mast = {
	x: over.x + along.x * sheave.past + west.x * sheave.r,
	z: over.z + along.z * sheave.past + west.z * sheave.r,
}

// It stands in the corner of the Wheel's terrace farthest from the way in, hard against the kerbs.
export function buildWareMast(w) {
	w.block('jade', -49.85, -17.6, 0.7, 0.8, y - 0.1, y + 0.62, 0.06)
	w.block('umber', mast.x, mast.z, 0.26, 0.26, y + 0.5, y + sheave.up + 0.3, 0.05)
	w.block('jade', mast.x, mast.z, 0.4, 0.4, y + sheave.up + 0.28, y + sheave.up + 0.44, 0.05)
}

function ropePath() {
	const points = []
	const sag = (a, b, n, dip) => {
		for (let i = 0; i < n; i++) {
			const u = i / n
			const up = a.up + (b.up - a.up) * u - dip * 4 * u * (1 - u)
			points.push(new THREE.Vector3(a.x + (b.x - a.x) * u, y + up, a.z + (b.z - a.z) * u))
		}
	}
	const rim = (angle) => ({
		x: mast.x + sheave.r * (-west.x * Math.cos(angle) + along.x * Math.sin(angle)),
		z: mast.z + sheave.r * (-west.z * Math.cos(angle) + along.z * Math.sin(angle)),
		up: sheave.up,
	})
	sag(out, over, 12, 0.04)
	sag(over, rim(0), 5, 0)
	for (let i = 0; i < 12; i++) sag(rim((i * Math.PI) / 12), rim(((i + 1) * Math.PI) / 12), 1, 0)
	sag(rim(Math.PI), back, 16, 0.2)
	points.push(new THREE.Vector3(back.x, y + back.up, back.z))
	const path = new THREE.CatmullRomCurve3(points, false, 'centripetal')
	path.arcLengthDivisions = 600
	return path
}

// The Wheel's own outline, small, with the hook it hangs by. The origin is on the rope.
function smallPot() {
	const profile = Array.from({ length: 25 }, (_, i) => {
		const h = (tall * i) / 24
		const { middle, thick } = wallAt(h)
		return new THREE.Vector2(middle + 0.18 * thick, h)
	})
	const body = new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), ...profile], 20)
	const mouth = new THREE.CircleGeometry(1.2, 20).rotateX(-Math.PI / 2).translate(0, tall - 0.1, 0)
	const wire = new THREE.CylinderGeometry(0.1, 0.1, hook / size + 0.3, 6)
	wire.translate(0, tall + hook / size / 2 - 0.1, 0)
	// The print reads metres up the wall, and anything below nought as the dark inside.
	const { position, uv } = body.attributes
	for (let i = 0; i < position.count; i++) uv.setY(i, position.getY(i))
	for (const { attributes } of [mouth, wire])
		for (let i = 0; i < attributes.uv.count; i++) attributes.uv.setY(i, -1)
	const whole = mergeGeometries([body, mouth, wire])
	for (const g of [body, mouth, wire]) g.dispose()
	return whole.translate(0, -tall - hook / size, 0).scale(size, size, size)
}

// `lit()` says whether Hot clay is won. `chime(at)` sounds a note.
export function wareLine(scene, keep, lit, chime) {
	const root = new THREE.Group()
	root.name = 'ware-line'
	scene.add(root)
	const path = ropePath()
	const seen = path.getLength()
	const gap = (seen + inKiln) / count
	const middle = length + 0.01 // along the rope, over the Wheel
	const wood = keep(makeStyleMaterial('driftwood'))
	const twine = keep(makeStyleMaterial('ink', { flat: true }))
	root.add(new THREE.Mesh(keep(new THREE.TubeGeometry(path, 160, 0.03, 5)), twine))

	const wheel = new THREE.Group()
	wheel.position.set(mast.x, y + sheave.up, mast.z)
	const rim = keep(new THREE.TorusGeometry(sheave.r - 0.06, 0.06, 6, 36).rotateX(Math.PI / 2))
	const spoke = keep(new THREE.BoxGeometry(2 * sheave.r - 0.1, 0.07, 0.1))
	wheel.add(new THREE.Mesh(rim, wood))
	for (const turn of [0, 1, 2]) {
		const mesh = new THREE.Mesh(spoke, wood)
		mesh.rotation.y = (turn * Math.PI) / 3
		wheel.add(mesh)
	}
	root.add(wheel)

	const raw = keep(paintedClay('terracotta', 'cream', 'ink', 'ink'))
	const glazed = keep(paintedClay('seaTeal', 'cream', 'ink', 'ink'))
	const shape = keep(smallPot())
	const ember = keep(new THREE.SphereGeometry(1, 16, 12))
	const pots = Array.from({ length: count }, (_, i) => {
		const group = new THREE.Group()
		group.rotation.order = 'YXZ'
		const clay = new THREE.Mesh(shape, raw)
		const coat = keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }))
		const hot = new THREE.Mesh(shape, coat)
		hot.layers.set(FORWARD_LAYER)
		hot.scale.setScalar(1.015)
		const shine = keep(new THREE.MeshBasicMaterial({ depthWrite: false }))
		const halo = new THREE.Group()
		const core = new THREE.Mesh(ember, shine)
		core.layers.disableAll()
		core.position.y = -hook - 0.36
		core.scale.setScalar(0.44)
		halo.add(core)
		glows(core, '#ff8a30', { material: shine })
		group.add(clay, hot, halo)
		root.add(group)
		return {
			i,
			group,
			clay,
			hot,
			halo,
			coat,
			shine,
			fired: lit(),
			rung: long,
			struck: long,
			hard: 1,
		}
	})

	let running = lit()
	let since = running ? long : 0
	let gone = middle + gap / 2 // how far the rope has run. At rest nothing hangs over her.
	let tapped = false
	let here = false
	let rings = 0 // left for her to sound on this visit
	const orange = new THREE.Color('#ff7a26')
	const cherry = new THREE.Color('#7d2230')
	const at = new THREE.Vector3()
	const ahead = new THREE.Vector3()
	const place = (pot) => (gone + pot.i * gap) % (count * gap)

	function swing(pot, hard) {
		pot.rung = 0
		pot.hard = hard
	}
	function ring(pot) {
		const { x, y, z } = pot.group.position
		chime({ x, y, z, rate: notes[pot.i % notes.length] })
	}

	// `beat` is where the jar is in her leap: { home, up, of } with `of` from -0.5 to 0.5 and 0 at the top.
	// `hush` keeps her taps silent, but never a pot you hit yourself.
	return (dt, player, beat, sim, hush) => {
		const away = Math.hypot(player.x - over.x, player.z - over.z)
		root.visible = away < 90
		if (away > visit.gone) here = false
		else if (!here && away < visit.near) {
			here = true
			rings = visit.rings
		}
		if (!running && lit()) {
			running = true
			// What was waiting just inside is the first to come out.
			for (const pot of pots) if (place(pot) < 1.3) pot.fired = true
		}
		if (running) since += dt
		const pace = running ? easeOver(since, wake.wait, wake.time) : 0
		const speed = (2 * gap) / beat.every
		if (pace > 0) {
			// The rope hurries or dawdles a little until a pot is over her whenever she is up.
			const want = middle + 2 * gap * beat.of - gone
			const late = want - 2 * gap * Math.round(want / (2 * gap))
			const step = speed * pace * dt * (1 + (beat.home ? clamp(0.5 * late, -0.35, 0.35) : 0))
			gone += step
			wheel.rotation.y += step / sheave.r
		}
		if (!root.visible) return
		const ball = yourBall(sim.balls)
		const up = beat.home && beat.up > 3.95
		if (!up) tapped = false
		for (const pot of pots) {
			const d = place(pot)
			pot.rung += dt
			pot.struck += dt
			pot.group.visible = d < seen
			if (d >= seen) {
				if (running) pot.fired = true
				continue
			}
			pot.clay.material = pot.fired ? glazed : raw
			path.getPointAt(d / seen, at)
			path.getPointAt(Math.min(1, (d + 0.1) / seen), ahead)
			pot.group.position.copy(at)
			if (d + 0.1 < seen) pot.group.rotation.y = Math.atan2(ahead.x - at.x, ahead.z - at.z)
			if (up && !tapped && pace > 0 && Math.abs(d - middle) < 0.4) {
				tapped = true
				// One still swinging from your ball is left alone.
				if (pot.struck > 1.5) {
					swing(pot, 1)
					if (pot.fired && rings > 0 && !hush) {
						rings--
						ring(pot)
					}
				}
			}
			const low = at.y - hook - 0.31
			if (
				ball &&
				pot.struck > 0.4 &&
				Math.hypot(ball.x - at.x, ball.y - low, ball.z - at.z) < 0.5 + T.ballRadius
			) {
				pot.struck = 0
				swing(pot, 2)
				if (pot.fired) ring(pot)
			}
			const fade = Math.exp(-1.3 * pot.rung)
			pot.group.rotation.x =
				0.05 * pace * Math.sin(1.9 * since + pot.i) +
				0.34 * pot.hard * fade * Math.sin(7 * pot.rung)
			pot.group.rotation.z = 0.12 * pot.hard * fade * Math.sin(9 * pot.rung)
			pot.group.position.y += 0.1 * bump(pot.rung / 0.22)
			const hot = pot.fired && running ? 1 - easeOver(d, heat.from, heat.over) : 0
			pot.hot.visible = pot.halo.visible = hot > 0.01
			pot.coat.opacity = Math.min(0.95, 2.2 * hot)
			pot.coat.color.lerpColors(cherry, orange, hot)
			pot.shine.color.setRGB(0.9 * hot, 0.34 * hot, 0.08 * hot)
		}
	}
}
