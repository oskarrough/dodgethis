import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { blip, noise, worldLoop } from '../../../core/audio.js'
import { earshot } from './aqueduct-earshot.js'
import { playSound } from '../sound-uses.js'
import T from '../tune.js'
import { createBarquero } from '../../../core/creatures/barquero.js'
import { bump, clamp, ease } from '../creatures/motion.js'
import { lookingAt } from '../creatures/resting-puffer.js'
import { still, throwOf, yourBall } from '../creatures/your-throw.js'
import { clayWorld, seatKerbs } from './architecture.js'
import { clayGeometry, pigment } from './architecture-view.js'
import { aqueductFlow } from './aqueduct-water.js'
import { courtyardTree } from './courtyard.js'
import { ferryLamps, yard } from './ferry-lamps.js'
import { ferryMarks } from './ferry-marks.js'
import { ferrySkips } from './ferry-skips.js'
import { buildMouths, pourMouths } from './ferry-waters.js'
import { clayPalette, glaze } from './light.js'
import { onRemanso, remansoQuay, wakeRemanso } from './remanso.js'

// A double-ended boat. Both quays meet the planks end on, through the gap between the horns.
const quay = 0.9
const bed = -1.08
const draught = 0.32
const length = 5
const lane = 85.25
const home = -11.25 - length / 2
const quayEdge = home + length / 2 + 0.12
export const landingX = -78
const water = landingX + 5 + length / 2
export const waterBerth = { x: water, y: quay, z: lane }
export const ferryGap = [lane - 73.5, 1.25]

// Swing south round the Kiln's projecting gatehouse before coming alongside Water.
const bend = (x) => 4 * Math.sin(Math.PI * clamp((x - home) / (water - home))) ** 2
// Past the bend spout a branch turns off to Remanso, the ferryman's own islet.
const fork = -24.5
const remanso = remansoQuay.x + length / 2
const branch = (x) => {
	const k = THREE.MathUtils.smoothstep(fork - x, 0, fork - remanso)
	return bend(x) + (remansoQuay.z - lane - bend(x)) * k
}
const berthZ = (x) => (x === remanso ? remansoQuay.z : lane)

// Until she floats Barquero waits on a post of his own on the south bank, for down in the dry dock nobody
// would see him. He stays in sight from the quay right up to the rope. From there he leaps to his place on her rail.
const post = { x: home - 0.3, y: 1.7, z: lane + 2.78 }
const rail = { x: 0.5, z: 0.96 }
const LEAP = 0.75 // seconds

// The basin's own call: water slapping into the stone, then the little boat bell, one note
// higher for every deed the ferry owes you. Heard faint across the islands when you earn it,
// and again full at the quay as the water climbs past each mark.
const peal = [659, 784, 988]
// Coming home, the ferryman whistles up and down, the way he'd hail a friend on the quay.
function whistle(pan) {
	const spatial = { pan, gain: 1 }
	blip({ freq: 1320, slideTo: 1760, dur: 0.22, gain: 0.05, spatial })
	blip({
		freq: 1760,
		slideTo: 1175,
		dur: 0.34,
		gain: 0.05,
		delay: 0.3,
		spatial,
	})
}

function chime(marks, { gain, pan }) {
	const spatial = { pan, gain: 1 }
	noise({ spatial, from: 1500, to: 420, dur: 0.2, gain: 0.11 * gain, q: 2.2 })
	setTimeout(
		() =>
			noise({
				spatial,
				from: 1100,
				to: 330,
				dur: 0.18,
				gain: 0.07 * gain,
				q: 2.2,
			}),
		110,
	)
	for (let i = 0; i < marks; i++) {
		const freq = peal[i]
		const delay = 0.32 + i * 0.17
		blip({ freq, dur: 1.3, gain: 0.08 * gain, delay, spatial })
		blip({ freq: freq * 2.76, dur: 0.45, gain: 0.025 * gain, delay, spatial })
		// Distance takes the bite off the strike first.
		if (gain > 0.5) blip({ freq: freq * 5.4, dur: 0.14, gain: 0.012 * gain, delay, spatial })
	}
}

// The first of Water's three spouts stands clear of the boat, on the outside of the bend.
const bendSpout = { x: -22.25, z: lane + 4.65 }
const landingSpouts = [-1, 1].map((side) => ({
	side,
	x: landingX + 4.15,
	z: lane + side * 3.35,
}))

function spout({ block, vault, dome }, { x, z }) {
	vault('porcelain', x, z, 2.5, 1.7, 3.22, 6.5, 0.83, 4.77, { side: true })
	block('celadon', x, z, 1.94, 2.76, 6.42, 6.78, 0.08)
	dome('porcelain', x, z, 6.77, 0.86)
	block('celadon', x + 0.55, z, 2.32, 1.86, 3.2, 3.46, 0.05)
}

export function buildBasin(world, parts) {
	const { block, vault } = world
	block('slate', home, lane, 5.8, 6.4, -4.4, bed, 0.15)
	vault('oxide', home, lane, 5.6, 5.8, -16, -4.28, 1.8, -7, { rise: 2.2 })
	block('celadon', home - 2.7, lane, 0.4, 5, bed, 0.26, 0.06)
	// Close the last corner beyond the end of the Aqueduct paving.
	block('sand', -10.58, 87.32, 1.34, 1.64, -4.4, quay, 0.08)
	for (const side of [-1, 1]) {
		const z = lane + side * 2.78
		block('biscuit', home - 0.18, z, 5.36, 1.16, -4.5, quay - 0.16)
		block('celadon', home - 0.18, z, 5.44, 1.25, quay - 0.2, quay, 0.05)
		for (const x of [home - 2.3, home + 1.92]) {
			block('oxide', x, z, 0.62, 0.68, quay - 0.1, 1.32, 0.06)
			block('sand', x, z, 0.72, 0.78, 1.28, 1.48, 0.05)
		}
	}
	block('oxide', post.x, post.z, 0.66, 0.72, quay - 0.1, 1.54, 0.06)
	block('sand', post.x, post.z, 0.78, 0.84, 1.5, post.y, 0.05)
	block('biscuit', -12.65, 81.35, 2.8, 2.25, -16, 1.6)
	courtyardTree(parts, -12.65, 81.35, 1.6, 0.76)
	// A little branch of the high channel, its mouth over the north bank.
	vault('porcelain', -15, 82.03, 2.1, 1.22, -9, 3.78, 0.56, 2.35, {
		rise: 0.9,
	})
	block('celadon', -15, 82.03, 2.28, 1.36, 3.7, 3.94, 0.07)
	buildMouths(world)

	world.backdrop()
	vault('porcelain', bendSpout.x, bendSpout.z, 2.55, 1.74, -16, 3.25, 0.76, 0.48, {
		side: true,
		rise: 1.83,
		flare: 0.9,
		bow: -0.22,
	})
	spout(world, bendSpout)
}

export function buildWaterLanding(world, parts, yard = false) {
	const { block, vault } = world
	block('slate', landingX, lane, 10, 10, -3.2, quay, 0.18)
	vault('celadon', landingX, lane, 10, 9.6, -16, -3.1, 3.4, -8, {
		side: true,
		rise: 4,
	})
	// Leave the north steps and the seaward end open. A pair of falls frames the arriving boat.
	const kerbs = []
	for (const mouth of landingSpouts) {
		kerbs.push(
			block('celadon', landingX + mouth.side * 3.4, lane - 4.82, 3.2, 0.36, 0.58, 1.26, 0.06),
		)
		block('porcelain', mouth.x, mouth.z, 1.7, 2.5, -12, 3.25)
		spout(world, mouth)
	}
	for (const side of [-1, 1])
		kerbs.push(block('celadon', landingX - 4.82, lane + side * 3.4, 0.36, 2.8, 0.62, 1.26, 0.06))
	if (yard) {
		for (const side of [-1, 1])
			kerbs.push(block('celadon', landingX + side * 3.4, lane + 4.82, 3.2, 0.36, 0.6, 1.26, 0.06))
	} else kerbs.push(block('celadon', landingX, lane + 4.82, 9.92, 0.36, 0.6, 1.26, 0.06))
	seatKerbs(quay, kerbs)
	vault('porcelain', landingX - 3.65, lane, 8, 1.33, 0.88, 8.3, 2.56, 4.58, {
		side: true,
		rise: 3,
	})
	block('celadon', landingX - 3.65, lane, 1.64, 8.28, 8.22, 8.58, 0.1)
	const tree = landingX - (yard ? 3.25 : 0.8)
	block('sand', tree, lane + 3.84, 2.6, 1.66, 0.8, 1.54, 0.14)
	courtyardTree(parts, tree, lane + 3.84, 1.54, 1.17)
}

function ferryGeometry() {
	const { block, geometry } = clayWorld()
	const parts = []
	// Bow the ends up and pinch the keel. The flat walking planks stop short of the painted sides.
	for (const [low, top, tint] of [
		[-0.58, -0.19, '#713e43'],
		[-0.2, -0.12, '#ffdea0'],
		[-0.13, 0.12, '#bf5033'],
	]) {
		const hull = new THREE.BoxGeometry(4.96, top - low, 2.64, 20, 1, 2).translate(
			0,
			(top + low) / 2,
			0,
		)
		const p = hull.attributes.position
		for (let i = 0; i < p.count; i++) {
			const tip = (p.getX(i) / 2.48) ** 4
			const beam = 1 + Math.min(0, p.getY(i)) * 0.56
			p.setXYZ(
				i,
				p.getX(i) * (0.76 + beam * 0.24),
				p.getY(i) * 0.63 + 0.09 * tip - 0.24,
				p.getZ(i) * (1 - 0.24 * tip) * beam,
			)
		}
		hull.computeVertexNormals()
		parts.push(pigment(hull.toNonIndexed(), tint))
		hull.dispose()
	}
	for (let i = -5; i <= 5; i++) {
		block('biscuit', (i * length) / 11, 0, length / 11, 2.38 - 0.52 * (i / 5) ** 4, -0.23, 0, 0.024)
	}
	for (const side of [-1, 1]) {
		const rail = new THREE.CatmullRomCurve3(
			[-1, -0.75, 0, 0.75, 1].map(
				(t) => new THREE.Vector3(t * 2.39, 0.17 + 0.38 * t ** 4, side * (1.21 - 0.25 * t ** 4)),
			),
		)
		for (const [radius, rise, color] of [
			[0.14, -0.16, '#a43d32'],
			[0.065, 0, '#ffdd9b'],
		]) {
			parts.push(
				pigment(
					new THREE.TubeGeometry(rail, 24, radius, 8).toNonIndexed().translate(0, rise, 0),
					color,
				),
			)
		}
		for (const end of [-1, 1]) {
			block('umber', end * 2.36, side * 0.95, 0.2, 0.24, -0.16, 0.68, 0.07)
			block('celadon', end * 2.36, side * 0.95, 0.23, 0.28, 0.5, 0.62, 0.045)
		}
	}
	// The sail is lashed to one gunwale, clear of the line of sight down the deck.
	block('umber', -0.96, -1.15, 0.14, 0.14, -0.2, 3.98, 0.06)
	block('sand', -0.96, -1.15, 0.19, 0.19, 3.8, 4.07, 0.06)
	for (const [start, end, color] of [
		[0, 0.12, '#ffd595'],
		[0.12, 0.7, '#db5730'],
		[0.7, 0.78, '#ffedbe'],
		[0.78, 1, '#c3432b'],
	]) {
		const cloth = new THREE.PlaneGeometry(1, 1, 10, 6)
		const p = cloth.attributes.position
		for (let i = 0; i < p.count; i++) {
			const u = p.getX(i) + 0.5
			const v = start + (0.5 - p.getY(i)) * (end - start)
			p.setXYZ(
				i,
				-0.96 + u * (0.62 + v * 1.94),
				3.7 - 2.63 * v + 0.27 * u,
				-1.15 - 0.5 * Math.sin(Math.PI * u) - 0.25 * u,
			)
		}
		cloth.computeVertexNormals()
		parts.push(pigment(cloth.toNonIndexed(), color))
		cloth.translate(0, 0, -0.014)
		cloth.setIndex(Array.from(cloth.index.array).reverse())
		cloth.computeVertexNormals()
		parts.push(pigment(cloth.toNonIndexed(), color))
		cloth.dispose()
	}
	return clayGeometry(geometry.forms, parts)
}

// `deeds()` names a land for each deed done (ferry-waters.js).
// `lead()` gives the clue and where Barquero points when the ferry needs more water.
// `lanterns` is how many this game has already seen open, if it was ever written down, and `onLantern`
// is told each time another does.
export function createFerry(
	root,
	architecture,
	signal,
	deeds,
	at,
	{ lead = () => null, lanterns, onLantern = () => {} } = {},
) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const time = { value: 0 }
	const rush = worldLoop('/sfx/kept/aqueduct.channel--trickle-001.ogg', signal)
	const hull = own(ferryGeometry())
	const coat = own(
		glaze(hull, {
			x: -5,
			z: -5,
			width: 10,
			n: 160,
			sun: new THREE.Vector3(...clayPalette.light.dir),
		}),
	)
	const vessel = new THREE.Group()
	const wash = new THREE.Mesh(hull, coat)
	wash.layers.set(FORWARD_LAYER)
	wash.renderOrder = -5
	vessel.add(new THREE.Mesh(hull, own(makeStyleMaterial('courtShade'))), wash)
	// A slack line closes the seaward end so a running passenger needn't brake at the bell.
	const line = new THREE.Mesh(
		own(
			new THREE.TubeGeometry(
				new THREE.CatmullRomCurve3(
					[-1, 0, 1].map((n) => new THREE.Vector3(0, 0.42 + 0.15 * n * n, n * 0.94)),
				),
				12,
				0.035,
				6,
			),
		),
		own(makeStyleMaterial('sand')),
	)
	vessel.add(line)
	// Until she floats, the same line closes the quay.
	const mooring = line.clone()
	mooring.scale.z = 1.3
	mooring.position.set(quayEdge, quay, lane)
	root.add(mooring)
	const barquero = createBarquero()
	const lamps = ferryLamps(vessel, own, T.ferry.acts)
	const marked = ferryMarks(vessel, own)
	root.add(vessel, barquero.root)
	const flow = aqueductFlow(root, coat.uniforms, time, own)
	const basin = flow.surface({
		cx: home,
		width: 5.04,
		y: 0,
		zStart: lane - 2.2,
		zEnd: lane + 2.2,
		kind: 3,
	})
	const mouths = pourMouths(flow)
	const current = flow.surface({
		cx: 0,
		width: 4,
		y: quay - draught,
		zStart: 0,
		zEnd: water - home,
		bend: (z) => -bend(home - length / 2 + z),
		kind: 3,
	})
	current.rotation.y = Math.PI / 2
	current.position.set(home - length / 2, 0, lane)
	const byway = flow.surface({
		cx: 0,
		width: 5.5,
		y: quay - draught - 0.012,
		zStart: fork,
		zEnd: remansoQuay.x,
		bend: (x) => -branch(x),
		kind: 3,
	})
	byway.rotation.y = Math.PI / 2
	byway.position.z = lane
	const deck = { x: home, z: lane, halfX: length / 2, halfZ: 1.26 }
	const skips = ferrySkips(root, own, {
		y: quay - draught,
		halfWidth: 2,
		across(x, z) {
			const main = x < home - length / 2 && x > water - length / 2 ? z - lane - bend(x) : Infinity
			const aside = x < fork && x > remansoQuay.x ? z - lane - branch(x) : Infinity
			return Math.abs(aside) < Math.abs(main) ? aside : main
		},
		berth(x, z) {
			const along = clamp(x, water - length / 2 + 0.8, home - length / 2 - 0.8)
			const aside = along < fork && along > remansoQuay.x + 0.8 ? branch(along) : bend(along)
			const mid =
				lane + (Math.abs(z - lane - aside) < Math.abs(z - lane - bend(along)) ? aside : bend(along))
			return { x: along, z: clamp(z, mid - 1.05, mid + 1.05) }
		},
		deck,
	})
	// The spill turns east, so its width runs south to north along -z.
	const falls = flow.spill(
		...[bendSpout, ...landingSpouts].map(({ x, z }) => ({
			cx: -z,
			width: 1.65,
			footWidth: 3.3,
			lipY: 3.46,
			lipR: 0.35,
			lipZ: x + 1.71,
			throwZ: 1.2,
			dirZ: 1,
		})),
	)
	falls.rotation.y = Math.PI / 2
	const islet = wakeRemanso(root, own, flow, () => {
		barquero.hail()
		whistle(0)
	})
	signal.addEventListener(
		'abort',
		() => {
			mouths.remove()
			islet.remove()
			barquero.dispose()
			lamps.dispose()
			skips.dispose()
			root.remove(barquero.root, vessel, mooring, basin, current, byway, falls)
			for (const thing of owned) thing.dispose()
		},
		{ once: true },
	)

	// The basin has the same firm water as the Aqueduct. The only other changing footing is
	// the boat itself. Keep these boxes through editor rebuilds, like the stone follower.
	const pool = {
		x: home,
		z: lane,
		halfX: 2.5,
		halfZ: 2.2,
		bottom: bed - 0.1,
		height: bed,
	}
	const rails = [-1, 1].map((side) => ({ side, halfX: 2.4, halfZ: 0.12 }))
	const stop = { halfX: 0.045, halfZ: 1 }
	const barrier = {
		x: quayEdge,
		z: lane,
		halfX: 0.045,
		halfZ: 1.22,
		bottom: quay,
		height: quay,
	}
	// Slighter than he looks, so that a ball reaches his hat before it meets stone.
	const body = {
		x: post.x,
		z: post.z,
		halfX: 0.17,
		halfZ: 0.17,
		bottom: post.y,
		height: post.y,
	}
	architecture.stonework.push(pool, deck, stop, barrier, body, ...rails)
	let stuck = 0 // seconds spent pushing at the side of the dry basin
	const was = { x: 0, z: 0 }
	// Anyone down in the basin before she floats can walk at its side and hop out, but not out to sea.
	function clamber(p, push, dt) {
		const inside =
			Math.abs(p.x - home) < pool.halfX + 0.1 &&
			Math.abs(p.z - lane) < pool.halfZ + 0.1 &&
			p.y < quay - 0.1
		// The line is there to stop a walker on the quay, never one on the way out.
		barrier.height = level < 1 && p.x > quayEdge ? quay + 0.6 : quay
		const moved = Math.hypot(p.x - was.x, p.z - was.z)
		was.x = p.x
		was.z = p.z
		const pushing = push && Math.hypot(push.x, push.z) > 0.3 && push.x > -0.5
		if (!inside || level === 1 || !p.grounded || !pushing || moved > dt) {
			stuck = 0
			return
		}
		stuck += dt
		if (stuck < 0.15) return
		stuck = 0
		p.vy = T.jump
		p.jumping = true
		p.grounded = false
	}
	// Only she goes to Remanso. Whoever a link or the wind sets down there finds her waiting.
	let landed = !!at && onRemanso(at)
	const marks = () => Math.min(T.ferry.acts, deeds().length)
	const earned = () => (landed ? 1 : marks() / T.ferry.acts)
	// Lanterns you have seen open, each with its mark of water. What you left unseen waits for you, but
	// once she has earned her water she floats at once, and only the lanterns are still to come.
	let rung = Number.isInteger(lanterns) ? clamp(lanterns, 0, marks()) : marks()
	let level = earned() === 1 ? 1 : rung / T.ferry.acts
	let heard = marks() // deeds already answered from afar
	let next = 0.6 // seconds until a floating ferry opens the next lantern she owes you
	let owed = null
	let voyage = null
	let hint = null
	let leap = level === 1 ? 1 : 0 // from the post to the rail
	lamps.set(rung)
	let berth = home
	let homecoming = false
	let ballAway = false
	// The boat where you last saw it, which is where you aimed, and how fast it has gone since.
	const seen = { x: 0, z: 0 }
	const drift = { x: 0, z: 0 }
	let thrown = null
	// Your ball in his hand, how long he has had it, and how far off you stood. He never keeps it: he lobs it
	// back at the end of his mime, or at once if you walk off, and a call takes it out of his hand.
	let kept = null
	let lobbed = -Infinity
	let now = 0
	const palm = new THREE.Vector3()
	function lob(p) {
		const { ball } = kept
		kept = null
		barquero.letGo()
		barquero.palm(palm)
		const dx = p.x - palm.x
		const dz = p.z - palm.z
		const far = Math.hypot(dx, dz) || 1
		const reach = Math.min(Math.max(0, far - 0.9), 20)
		const time = 1.05 + 0.045 * reach
		Object.assign(ball, {
			x: palm.x,
			y: palm.y,
			z: palm.z,
			vx: ((dx / far) * reach) / time,
			vy: (p.y + T.eye - 0.15 - palm.y + 0.5 * T.ballGravity * time * time) / time,
			vz: ((dz / far) * reach) / time,
			gravity: T.ballGravity,
			releasedAt: now,
			toss: true, // your own ball is only catchable on the way down from a toss
			bounced: false,
			rest: 0,
		})
		lobbed = now
	}
	function carry(balls, dt) {
		const { ball } = kept
		if (!balls.includes(ball) || ball.gone || ball.owner !== 'you') {
			kept = null
			barquero.letGo()
			return
		}
		kept.age += dt
		barquero.palm(palm)
		const k = ease(kept.age / 0.14)
		Object.assign(ball, {
			x: kept.x + (palm.x - kept.x) * k,
			y: kept.y + (palm.y - kept.y) * k,
			z: kept.z + (palm.z - kept.z) * k,
			vx: 0,
			vy: 0,
			vz: 0,
			gravity: 0,
			toss: false,
			bounced: false,
			rest: 0,
		})
	}
	// On his post he catches whatever comes at his coat or his pole.
	function grab(ball, p, dt) {
		if (leap || level === 1) return false
		const him = barquero.root.position
		const toHim = (him.x - ball.x) * ball.vx + (him.z - ball.z) * ball.vz
		const pointBlank = now - ball.releasedAt < 0.1
		if (ball.bounced && !pointBlank && (toHim <= 0 || Math.hypot(ball.vx, ball.vz) < 1))
			return false
		if (!barquero.struck(ball, dt, -0.05, ball.bounced ? 1.2 : 0.62, T.ballRadius)) return false
		// Standing in his hat, he has it where your ball comes up off the post. That is a hit on the hat, not a catch.
		if (barquero.boating && ball.y < him.y + T.ballRadius) {
			barquero.knock(false)
			lobbed = now
			Object.assign(ball, {
				vx: 0.22 * Math.sign(ball.x - him.x),
				vy: 3,
				vz: 0.22 * Math.sign(ball.z - him.z),
				gravity: T.ballGravity,
				bounced: true,
				turnedAt: now,
			})
			return true
		}
		const { x, y, z } = ball
		kept = { ball, x, y, z, age: 0, from: Math.hypot(p.x - him.x, p.z - him.z) }
		barquero.caught()
		say('barquero.catch', p, Math.hypot(p.x - home, p.z - lane))
		return true
	}
	function moor(x) {
		const y = level === 1 ? quay : Math.max(bed + 0.61, pool.height + draught)
		const astray = voyage ? voyage.byway : berth === remanso
		const course = astray ? branch : bend
		const z = lane + course(x)
		vessel.position.set(x, y, z)
		vessel.rotation.y = astray ? -Math.atan((course(x + 0.1) - course(x - 0.1)) / 0.2) : 0
		line.position.x = x < (water + home) / 2 ? 2.36 : -2.36
		Object.assign(stop, {
			x: x + line.position.x,
			z,
			bottom: y,
			height: y + 0.48,
		})
		Object.assign(deck, { x, z, bottom: y - 0.61, height: y })
		for (const rail of rails)
			Object.assign(rail, {
				x,
				z: z + rail.side * 1.17,
				bottom: y - 0.16,
				height: y + 0.34,
			})
	}
	function stand() {
		const k = ease(leap)
		const cos = Math.cos(vessel.rotation.y)
		const sin = Math.sin(vessel.rotation.y)
		barquero.root.position.set(
			post.x + (deck.x + rail.x * cos + rail.z * sin - post.x) * k,
			post.y + (deck.height - post.y) * k + 0.95 * bump(leap) + (leap ? 0 : barquero.hop),
			post.z + (deck.z + rail.z * cos - rail.x * sin - post.z) * k,
		)
		// With your ball in the air he is all hands: no stone may turn it away before he has it.
		body.height = leap || ballAway ? post.y : post.y + 0.58
	}
	function fill() {
		pool.height = THREE.MathUtils.lerp(bed, quay - draught, level)
		basin.position.y = pool.height + 0.016
		basin.visible = level > 0
		current.visible = byway.visible = level === 1
		islet.flood(level === 1)
		// The line is let go as she comes level.
		mooring.visible = level < 1
		mooring.position.y = quay - 0.6 * THREE.MathUtils.smoothstep(level, 0.92, 1)
		// A land's spout runs as soon as its water is owed, so the cause is there before the rise.
		mouths.run(deeds())
	}
	// The quay she should be waiting at for somebody standing here, or null if they are far from all three.
	function quayBy(p, reach) {
		const far = (x) => Math.hypot(p.x - x, p.z - berthZ(x))
		const near = [home, water, remanso].reduce((a, b) => (far(b) < far(a) ? b : a))
		return far(near) < reach ? near : null
	}
	function reset(point) {
		voyage = null
		hint = null
		homecoming = false
		skips.clear()
		if (kept) Object.assign(kept.ball, { gravity: T.ballGravity, bounced: true })
		kept = null
		barquero.calm()
		berth = (level === 1 && point && quayBy(point, 14)) || home
		leap = level === 1 ? 1 : 0
		fill()
		moor(berth)
		stand()
		rush()
	}
	reset(at)
	// Pan the call to the side the quay lies on, as the walker faces.
	function towardQuay(p, distance) {
		const yaw = p.yaw ?? 0
		return (
			(0.6 * (Math.cos(yaw) * (home - p.x) - Math.sin(yaw) * (lane - p.z))) / Math.max(distance, 1)
		)
	}
	function say(id, p, distance, how) {
		const gain = clamp(1.2 - distance / 16)
		if (gain)
			playSound(id, {
				gain,
				spatial: { pan: towardQuay(p, distance), gain: 1 },
				...how,
			})
	}
	function openLantern(p, distance) {
		lamps.open(rung++)
		if (leap) barquero.hail()
		else barquero.glad()
		chime(rung, { gain: 1, pan: 0.8 * towardQuay(p, distance) })
		onLantern(rung)
	}
	function aboard(p) {
		return (
			!voyage &&
			leap === 1 &&
			p.grounded &&
			p.y === quay &&
			Math.abs(p.x - berth) < length / 2 &&
			Math.abs(p.z - berthZ(berth)) < 1.05
		)
	}
	return {
		reset,
		get hint() {
			return hint
		},
		get lanterns() {
			return rung
		},
		// He has your ball, and is about to give it back.
		get holding() {
			return !!kept
		},
		get sailing() {
			return !!voyage
		},
		// Seconds into the crossing back from Water, or null.
		get homeward() {
			return voyage?.to === home && !voyage.byway ? voyage.age : null
		},
		quiet: () => rush(),
		// Your ball on the current, and at the ferryman.
		skim({ balls, facts, player: p, t }, dt) {
			if (level === 1) skips.touch(balls, dt, p, t)
			now = t
			if (kept) return carry(balls, dt)
			const ball = yourBall(balls)
			if (!ball || t - lobbed < 0.5) return
			if (islet.touch(ball, dt)) {
				ball.turnedAt = t
				return
			}
			if (ball.bounced) return void grab(ball, p, dt)
			if (!still(thrown, ball)) thrown = { ...throwOf(ball), ...seen }
			// A throw from the deck is judged by the boat you aimed from. It is too short for the eye to tell.
			const own = voyage && t - ball.releasedAt < 0.12
			const shift = own ? { x: deck.x - thrown.x, z: deck.z - thrown.z } : { x: 0, z: 0 }
			if (!barquero.touch(ball, dt, barquero.root.position, shift, drift, !!voyage))
				return void grab(ball, p, dt)
			ball.turnedAt = t
			facts.push({
				kind: 'bounce',
				t,
				ball: ball.id,
				x: ball.x,
				y: ball.y,
				z: ball.z,
				hard: true,
				speed: 5,
			})
		},
		// True once, on the step Barquero whistles for the Aqueduct quay.
		hailed() {
			const was = homecoming
			homecoming = false
			return was
		},
		invite(p) {
			if (!aboard(p)) return false
			if (berth !== home) return 'Sail to the Aqueduct'
			return marked.chosen === 'remanso' ? 'Sail to Remanso' : 'Sail to Water'
		},
		depart(p) {
			if (!aboard(p)) {
				if (!leap && Math.hypot(p.x - home, p.z - lane) < T.ferry.approach) barquero.refuse()
				return false
			}
			p.vx = p.vz = p.dash = 0
			const outbound = marked.chosen === 'remanso' ? remanso : water
			voyage = {
				age: 0,
				to: berth === home ? outbound : home,
				byway: (berth === home ? outbound : berth) === remanso,
				offset: p.x - berth,
				side: p.z - berthZ(berth),
			}
			return true
		},
		// push is the way the walker leans, in the World's own axes.
		step(dt, p, push = null) {
			time.value += dt
			ballAway = p.held === null
			skips.draw(dt, p)
			islet.step(dt)
			if (level < 1 && p.grounded && onRemanso(p)) {
				landed = true
				level = 1
				reset(p)
			}
			clamber(p, push, dt)
			seen.x = deck.x
			seen.z = deck.z
			drift.x = drift.z = 0
			const him = barquero.root.position
			const you = { x: p.x - him.x, z: p.z - him.z }
			const watched = lookingAt(p, -you.x, -you.z, { reach: 9, cone: 0.3 })
			const eyed = p.held !== null && watched
			const distance = Math.hypot(p.x - home, p.z - lane)
			if (kept && (level !== earned() || level === 1 || Math.hypot(you.x, you.z) > kept.from + 2.5))
				if (kept.age > 0.35) lob(p)
			if (level === 1 && leap < 1 && !kept) {
				if (!leap) say('barquero.leap', p, distance)
				leap = Math.min(1, leap + dt / LEAP)
				if (leap === 1) say('barquero.land', p, distance)
			}
			// Lean on the rope and he answers at once.
			if (!leap && push?.x < -0.5 && p.y === quay && Math.abs(p.z - lane) < 1.2)
				if (p.x > quayEdge && p.x - quayEdge < 0.6) barquero.refuse()
			const from = (to) => ({ x: to.x - him.x, z: to.z - him.z })
			const clue = !leap && earned() < 1 ? lead() : null
			const ashore = !leap && {
				near: distance < T.ferry.approach && level === earned(),
				watched,
				boat: from(deck),
				lamps: from({ x: deck.x + yard.x, z: deck.z + yard.z }),
				goal: from(clue?.at ?? deck),
			}
			hint = ashore && ashore.near && watched ? clue?.hint : null
			// The pole finds the water once he is on his rail.
			barquero.update(dt, leap, leap === 1, !!voyage, you, eyed, ashore || null)
			for (const cue of barquero.cues()) {
				if (cue === 'toss') {
					if (kept) lob(p)
					say('barquero.toss', p, distance)
				} else if (cue.startsWith('count')) {
					const i = Number(cue.at(-1))
					lamps.shake(i)
					say(i < rung ? 'barquero.lit' : 'barquero.unlit', p, distance, {
						rate: 1 + 0.12 * i,
					})
				} else say(`barquero.${cue}`, p, distance)
			}
			lamps.draw(dt)
			marked.step(dt, berth === home && aboard(p) ? p : null)
			stand()
			const there = Math.min(
				Math.hypot(p.x - water, p.z - lane),
				Math.hypot(p.x - remanso, p.z - remansoQuay.z),
			)
			// Save the sight of the rising water until the walker is back at the quay.
			const filling = distance < T.ferry.approach && level < earned()
			const due = marks()
			if (due > heard) {
				heard = due
				mouths.run(deeds())
				// Let the deed's own noise settle; at the quay the rising water answers instead.
				owed = filling ? null : { marks: due, wait: 2.2 }
			}
			if (owed && (owed.wait -= dt) <= 0) {
				chime(owed.marks, { gain: 0.35, pan: towardQuay(p, distance) })
				owed = null
			}
			if (filling) {
				owed = null
				if (level >= rung / T.ferry.acts && rung < due) openLantern(p, distance)
				level = Math.min(earned(), level + Math.min(dt, 0.06) / T.ferry.fill)
				fill()
				moor(berth)
			} else if (level === 1 && rung < due && Math.hypot(you.x, you.z) < T.ferry.approach) {
				if ((next -= dt) <= 0) {
					next = 1.1
					openLantern(p, distance)
				}
			}
			rush(
				voyage || filling ? 0.5 : earshot(distance, 5, earned() ? 0.3 : 0) + earshot(there, 7, 0.4),
			)
			if (!voyage) {
				// Take a different road round the islands and she waits at the quay you return to.
				const nearest = level === 1 && quayBy(p, 12)
				if (nearest && nearest !== berth) reset(p)
				return
			}
			voyage.age += dt
			const k = THREE.MathUtils.smoothstep(voyage.age, 0, T.ferry.voyage)
			moor(THREE.MathUtils.lerp(berth, voyage.to, k))
			stand()
			if (dt > 0) {
				drift.x = (deck.x - seen.x) / dt
				drift.z = (deck.z - seen.z) / dt
			}
			const nearEnd = 1 - THREE.MathUtils.smoothstep(k, 0, 0.48)
			p.x = deck.x + voyage.offset * nearEnd
			p.z = deck.z + voyage.side * nearEnd
			// Late enough that the quay fills the bow, early enough that the jar's answer lands before you do.
			if (voyage.to === home && !voyage.hailed && voyage.age > 0.62 * T.ferry.voyage) {
				voyage.hailed = true
				barquero.hail()
				whistle(towardQuay(p, distance))
				homecoming = true
			}
			if (k === 1) {
				berth = voyage.to
				voyage = null
			}
		},
	}
}
