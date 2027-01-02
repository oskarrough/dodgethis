import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { catalogue } from '../catalogue.js'
import { stairPennants } from '../creatures/stair-pennants.js'
import { districts, marks } from '../districts.js'
import { portalLabel } from '../portal-label.js'
import { makeSegment } from './arch-route.js'
import { mirrorWorld } from './architecture.js'
import { bellPassage, buildBellPassage } from './bell-passage.js'
import { buildKilnBridge, swimmingCarp } from './kiln-bridge.js'
import { buildWestGlassWalk } from './gaban-door.js'
import { outlook } from './lands.js'
import { ownCourt } from './own-court.js'
import { buildStillSilver, stillSilver } from './still-silver.js'

// The route is a string of places, not a string of locks on the roads between them.
const directions = {
	1: 'Take the west bridge, then the Water stair, and walk on past the falls.',
	2: 'Gabán waits on the Aqueduct.',
	3: 'Follow the fish through the arch above the Water stair.',
	16: 'Look for three bells behind the Puffers’ south wall.',
	4: 'Go down the stair beside the bells to the Snapper.',
	27: 'Take the Water stair back to the ferry. Stand in the ring by the falls.',
	5: 'Follow the Water stair to the Baths.',
	17: 'Look for the glazier’s lamp beyond the west wall of the Baths.',
	29: 'From the glazier’s yard, turn right by the Puffer in the Baths. Stand in the ring at the bend.',
	22: 'Look through the silver arch on the west bank of the Aqueduct.',
	7: 'From Gabán’s porch, go down through the silver arches and turn south for the Orchard. From the Aqueduct, take the indigo stair and follow the west road.',
	8: 'Take the north stair beside the stage and turn west for the Belfry.',
	10: 'Take the white bridge just south of the Wheel.',
	19: 'Look for the moon beside the snake’s tower at the Aqueduct.',
	24: 'Look for the lantern at the west end of the red terrace.',
	21: 'Leave the Orchard by the east door. Turn south and climb the stair to the silver stage.',
	6: 'Cross the western bridge from the Belfry to the Sluice.',
	30: 'Leave the Sluice by the north door. Stand in the ring on the far landing.',
	12: 'Follow the flags south from High Bastion to the red terrace.',
	14: 'Look for the spear on the red terrace.',
	13: 'Find the open bars beside the spear.',
	15: 'Look for the shutters on the red terrace.',
	23: 'Take the easternmost arch on the red terrace.',
	28: 'Stand in the ring before the two Herons on the red terrace.',
	9: 'Follow the flags north to High Bastion.',
	25: 'Look for the smoking kiln on the way to the potter’s workshop beyond Heltborg.',
	18: 'Follow the line of pots from the kiln.',
	20: 'Stand in the ring on Heltborg’s forecourt.',
	26: 'Look for the Colonnade at the foot of Heltborg.',
	11: 'Challenge the Heron at Heltborg.',
}
const roof = 27
const mouth = 70
const stride = 4.5
const home = { x: 0, y: roof, z: mouth + 10.8, yaw: 0, pitch: 0.045 }
const below = { x: 0, y: roof, z: 85, yaw: Math.PI }
const nameOf = (level) => catalogue.get(level).title

// Four open windows above the Aqueduct. The view through a window is live only
// on its own strip of paving. Each strip has its district's colour and skyline.
function crest(w, road) {
	const {
		name,
		clay,
		trim,
		entrance: { x, y, z },
	} = road
	const h = y + 4.65
	w.block(clay, x, z + 2.4, 2.85, 6.4, y - 0.2, y + 0.035, 0.025)
	for (const sign of [-1, 1]) {
		w.block(trim, x + sign * 1.55, z + 2.4, 0.16, 6.4, y - 0.1, y + 0.03, 0.02)
		w.block(trim, x + sign * 1.6, z, 1.03, 1.74, y, y + 0.58, 0.07)
	}
	w.block('umber', x, z - 0.9, 3.9, 0.4, y, h - 0.18)
	w.vault(clay, x, z, 3.95, 1.28, y, h, 1.13, y + 1.92, { rise: 1.15 })
	w.vault(trim, x, z + 0.67, 3.14, 0.25, y, y + 3.38, 1.15, y + 1.91)
	w.block(trim, x, z, 4.23, 1.54, h - 0.03, h + 0.22, 0.06)
	if (name === 'Water') {
		w.dome('lagoon', x, z, h + 0.2, 1.26)
		for (const s of [-1, 1]) w.dome('porcelain', x + s * 1.57, z, h + 0.2, 0.45)
	} else if (name === 'Mirrors') {
		for (const s of [-1, 1]) {
			w.block(clay, x + s * 1.27, z, 0.65, 1.22, h + 0.2, h + 1.62)
			w.block('porcelain', x + s * 1.27, z + 0.62, 0.18, 0.08, h + 0.26, h + 1.52, 0.02)
		}
	} else if (name === 'Heltborg') {
		for (const step of [-2, -1, 0, 1, 2])
			w.block(clay, x + step * 0.84, z, 0.54, 1.3, h + 0.2, h + (step ? 0.88 : 1.56), 0.065)
	} else {
		for (const step of [-2, -1, 0, 1, 2])
			w.block(
				clay,
				x + step * 0.74,
				z,
				0.74,
				1.26,
				h + 0.2,
				h + 1.66 - 0.49 * Math.abs(step),
				0.065,
			)
		w.dome(trim, x, z, h + 1.63, 0.47)
	}
}

function terrace(w, x, y, z, width, depth, clay) {
	w.block(clay, x, z, width, depth, y - 0.8, y, 0.09)
	w.block('oxide', x, z, width - 0.6, depth - 0.6, y - 1.42, y - 0.78, 0.1)
	for (const side of [-1, 1])
		w.block(clay, x + side * (width / 2 - 0.18), z, 0.36, depth, y - 0.2, y + 0.65, 0.05)
}

function gallery(w, road) {
	const { x, y, z, clay, trim, gates } = road
	const width = stride * gates.length + 2
	terrace(w, x, y, z + 4.25, width, 11, trim)
	w.block(clay, x, z + 9.56, width, 0.34, y - 0.2, y + 0.56, 0.05)
	w.block('umber', x, z - 0.65, width, 0.9, y - 0.1, y + 4.8)
	for (const gate of gates) {
		w.vault(clay, gate.x, z, 4.5, 1.1, y, y + 4.8, 1.48, y + 2.03)
		w.block(trim, gate.x, z, 4.5, 1.55, y + 4.78, y + 5.14, 0.065)
		w.block(clay, gate.x, z + 3.55, 2.4, 7.6, y - 0.1, y + 0.025, 0.02)
	}
}

// Each return portal faces the very next Challenge. After a rematch it's still there,
// even if we entered from the other end of the arcade or through a door down below.
export function fourRoads(cleared, flags, arcade) {
	const byLevel = new Map()
	const roads = districts.map((spec, i) => {
		const entrance = { x: (i - 1.5) * 5, y: roof, z: mouth }
		const back = { x: spec.x, y: spec.y, z: spec.z + 8 }
		const road = { ...spec, entrance, back }
		const levels = arcade ? [...spec.levels, ...(spec.arcade ?? [])] : spec.levels
		road.gates = levels.map((level, j) => {
			const number = j + 1
			const x = spec.x + (j - (levels.length - 1) / 2) * stride
			const gate = {
				level,
				road,
				number,
				x,
				y: spec.y,
				z: spec.z,
				yaw: 0,
				name: nameOf(level),
				title: `${spec.name} ${number} · ${nameOf(level)}`,
				direction: directions[level],
			}
			byLevel.set(level, gate)
			return gate
		})
		return road
	})
	const thresholds = arcade ? [below, ...byLevel.values()] : []
	const won = ({ level }) => {
		const { island, flag } = catalogue.get(level)
		return flag ? flags[flag] : cleared.has(island)
	}
	const next = (road) => road.gates.find((gate) => !won(gate)) ?? road.gates.at(-1)
	const open = (level) => {
		const gate = byLevel.get(level)
		// A win still earns its replay if the level changes roads.
		return won(gate) || gate === next(gate.road)
	}
	let bridge, west, bells, silver, markLanding, pennants
	function refresh() {
		markLanding?.()
		for (const road of roads) {
			const current = next(road)
			road.back.x = current.x
			for (const gate of road.gates) gate.mark?.(won(gate), gate === current)
		}
	}
	refresh()
	return {
		spawn: home,
		get pennants() {
			return pennants
		},
		waterfront: !arcade,
		get westWalk() {
			return west
		},
		// Where a win over Gabán leaves you while the Orchard is next.
		silverView() {
			return silver && next(byLevel.get(22).road).level === 7 ? silver.from : null
		},
		get bellPassage() {
			return !!bells
		},
		get kilnBridge() {
			return !!bridge
		},
		onward(level) {
			const following = next(byLevel.get(level).road)
			return won(following) ? null : following
		},
		below,
		open,
		refresh,
		title: (level) => byLevel.get(level).title,
		offer(level) {
			const gate = byLevel.get(level)
			if (!open(level)) {
				const required = next(gate.road)
				return arcade
					? `Win ${required.title} first.`
					: `Win ${required.title} first. ${required.direction}`
			}
			return won(gate) ? `Replay ${gate.title}` : gate.title
		},
		near(p) {
			if (!p.grounded) return
			for (const gate of thresholds) {
				const d = (p.z - gate.z) * (gate === below ? -1 : 1)
				if (Math.abs(p.y - gate.y) < 0.2 && Math.abs(p.x - gate.x) < 1.44 && d >= 0 && d < 3.8)
					return gate
			}
		},
		returnTo(gate, passed) {
			const target = passed ? next(gate.road) : gate
			return { x: target.x, y: target.y, z: target.z + 6.05, yaw: 0, pitch: 0.065 }
		},
		build(collision, islands, portals, turn) {
			if (turn) {
				bridge = buildKilnBridge(collision, islands, turn, won(byLevel.get(1)))
				bells = buildBellPassage(collision)
				silver = buildStillSilver(collision, islands)
				west = buildWestGlassWalk(collision, islands, portals, () => won(byLevel.get(2)))
			}
			if (!arcade) return
			function add(region, build) {
				const island = makeSegment(`road-${region}`, (local) =>
					build(mirrorWorld(local, collision)),
				)
				island.region = region
				islands.push(island)
			}
			add('aqueduct', (w) => {
				terrace(w, 0, roof, 77.5, 22, 18, 'sand')
				for (const road of roads) crest(w, road)
				w.vault('oxide', 0, below.z, 4.8, 1.5, roof, roof + 4.85, 1.5, roof + 2)
				w.block('umber', 0, below.z + 0.8, 4.6, 0.66, roof, roof + 4.8)
				for (const side of [-1, 1])
					w.block('biscuit', side * 6.68, 85.9, 8.64, 0.42, roof - 0.25, roof + 0.6)
			})
			for (const road of roads) {
				const region = road.name.toLowerCase()
				add(region, (w) => gallery(w, road))
				portals.push({
					name: `to-${region}`,
					a: { at: road.entrance, yaw: 0, lookThrough: 4.7 },
					b: { at: road.back, yaw: Math.PI, label: 'Home', mobile: true, lookThrough: 8.5 },
				})
			}
		},
		mount(scene, signal, starts, rooms, mural, chime) {
			const owned = []
			function text(value, x, y, z, width, height = 0.66) {
				const label = portalLabel(value, {
					width: 768,
					height: 168,
					fontSize: 120,
					outline: 14,
					maxWidth: 730,
					wall: arcade,
				})
				label.position.set(x, y, z)
				label.scale.set(width, height, 1)
				scene.add(label)
				owned.push(label.material)
				return label
			}
			const block = new THREE.BoxGeometry(1, 1, 1)
			owned.push(block)
			function bar(x, y, z, w, h, d, color) {
				const paint = new THREE.MeshBasicMaterial({ color })
				owned.push(paint)
				const mesh = new THREE.Mesh(block, paint)
				mesh.layers.set(FORWARD_LAYER)
				mesh.position.set(x, y, z)
				mesh.scale.set(w, h, d)
				scene.add(mesh)
				return mesh
			}
			signal.addEventListener('abort', () => owned.forEach((item) => item.dispose()), {
				once: true,
			})
			if (!arcade) {
				const keep = (item) => (owned.push(item), item)
				const swim = swimmingCarp(scene, keep, bridge, {
					yard: byLevel.get(1),
					puffer: starts.find((s) => s.island.level === 3).ring,
					won,
					leading: () => !won(byLevel.get(3)),
				})
				const lower = west?.mount(scene, keep)
				const gable = rooms.find((r) => r.level === 16)
				const parade = bells && bellPassage(scene, keep, bells, byLevel.get(3), won, gable.toll)
				const arches = silver && stillSilver(scene, keep, silver, byLevel.get(22), won, chime)
				waymarks({ bar, byLevel, open, starts, rooms })
				pennants = landingPennants(scene, owned, roads)
				markLanding = () => {
					mural.mark(roads.map(next), won)
					pennants.mark(won)
				}
				markLanding()
				return (p, dt) => {
					pennants.flutter(dt)
					swim(dt)
					lower?.(dt)
					parade?.(dt)
					arches?.(p, dt)
				}
			}
			text('World below', 0, roof + 4.04, below.z - 0.94, 3.8).rotation.y = Math.PI
			for (const road of roads) {
				const at = road.entrance
				text(road.name, at.x, at.y + 3.98, at.z + 1, 4.3, 0.93)
				for (const gate of road.gates) {
					const { x, y, z, number, level } = gate
					const dot = bar(
						at.x + (number - (road.gates.length + 1) / 2) * 0.35,
						at.y + 3.49,
						at.z + 0.7,
						0.24,
						0.13,
						0.08,
						'#322b40',
					)
					const sign = text(`${road.name} ${number}`, x, y + 4.15, z + 0.74, 3.6, 0.76)
					const title = text(nameOf(level), x, y + 1.85, z + 0.62, 2.74)
					const bars = [-1, 0, 1].map((s) =>
						bar(x + s * 0.68, y + 1.62, z + 0.13, 0.16, 3.23, 0.15, '#655067'),
					)
					const path = bar(x, y + 0.04, z + 3.65, 0.22, 0.012, 7.4, '#fffada')
					const light = bar(x, y + 0.93, z + 0.12, 1, 0.13, 0.16, '#fffada')
					gate.mark = (passed, current) => {
						const locked = !passed && !current
						dot.material.color.set(passed ? '#ffbf5b' : current ? '#fffada' : '#382d46')
						sign.material.opacity = locked ? 0.65 : 1
						title.visible = !locked
						for (const bar of bars) bar.visible = locked
						path.visible = current
						light.visible = !locked
						light.material.color.copy(dot.material.color)
					}
				}
			}
			refresh()
		},
	}
}

// Tiled rings in the paving (`marks` in districts.js). Enter answers the invitation
// on the paving, so crossing either mark on the way somewhere else costs nothing.
export function onMark(p) {
	return (
		p.grounded &&
		marks.find((m) => Math.abs(m.y - p.y) < 0.2 && Math.hypot(m.x - p.x, m.z - p.z) < 1.65)
	)
}

// The rings on the ground and the points the mural uses for each Challenge.
function waymarks({ bar, byLevel, open, starts, rooms }) {
	for (const at of marks) {
		const gate = byLevel.get(at.level)
		const ring = []
		for (let i = 0; i < 16; i++) {
			const a = (Math.PI * i) / 8
			const tile = bar(
				at.x + Math.sin(a),
				at.y + 0.014,
				at.z + Math.cos(a),
				0.34,
				0.016,
				0.14,
				i % 2 ? '#f5cb6a' : '#fff1be',
			)
			tile.rotation.y = a
			ring.push(tile)
		}
		gate.mark = () => {
			for (const tile of ring) tile.visible = open(at.level)
		}
		gate.mark()
	}
	for (const gate of byLevel.values()) {
		const { level } = gate
		const mark = marks.find((m) => m.level === level)
		const start = starts.find((s) => s.island.level === level)
		const at = mark ?? start?.at ?? rooms.find((r) => r.level === level).way
		gate.at = at
	}
}

// The fights with a ring for a doorway. The king's own mesa keeps his numbered
// encounter, but winning his crown ends the fight just as it does on a borrowed deck.
export function roadRoom(gate, cleared, flags, back) {
	const { level } = gate
	const { encounter, island, flag } = catalogue.get(level)
	return {
		id: island,
		way: gate,
		level,
		round(touch, leave) {
			const fight = encounter.king
				? { encounter: { ...encounter, king: { ...encounter.king, world: true } } }
				: { encounter, architecture: ownCourt(level, encounter) }
			let passed = false
			return {
				...fight,
				level,
				touch,
				ownSky: true,
				tally(outcome, record) {
					if (outcome !== 'won') return
					passed = true
					if (flag) {
						flags[flag] = true
						flags.remember?.({ [flag]: true })
					} else {
						cleared.add(island)
						flags.remember?.({ cleared: [...cleared], ...record })
					}
				},
				leave() {
					leave(back, passed)
				},
			}
		},
	}
}

// From the east post across the north parapet. The first few flags hang over
// the view from the stair; the rest follow the walk west towards Mirrors.
function landingPennants(scene, owned, roads) {
	const dye = { Water: 'seaTeal', Mirrors: 'enamelDusk', Heltborg: 'cream', Altamesa: 'gabanBand' }
	const root = new THREE.Group()
	root.position.set(3, outlook.y, 50.45)
	root.rotation.y = Math.PI
	scene.add(root)
	const pole = new THREE.CylinderGeometry(0.045, 0.075, 3.28, 8)
	const wood = makeStyleMaterial('driftwood')
	owned.push(pole, wood)
	const span = 13.7
	for (const x of [0, span]) {
		const post = new THREE.Mesh(pole, wood)
		post.position.set(x, 3.28 / 2, 0)
		root.add(post)
	}
	const scale = 1.5
	const gates = roads.flatMap((road) => road.gates).sort((a, b) => a.number - b.number)
	const flags = stairPennants(
		root,
		{
			from: 0,
			start: (root.position.x - outlook.x) / scale,
			to: span / scale,
			y: 3.15 / scale,
			z: 0,
			count: gates.length,
		},
		owned,
	)
	flags.root.scale.setScalar(scale)
	let age = 0
	return {
		clip: flags.clip,
		mark(won) {
			const colours = gates.filter(won).map((gate) => dye[gate.road.name])
			root.visible = colours.length > 0
			flags.hang(colours)
		},
		flutter(dt) {
			age += dt
			if (root.visible && dt) flags.flutter(age)
		},
	}
}
