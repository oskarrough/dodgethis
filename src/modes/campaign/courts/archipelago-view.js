import { flowingSteps } from './lands.js'
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER, glows, makeStyleMaterial } from '../../../core/stylepass.js'
import { sandstone } from '../../../core/sandstone.js'
import { clayGeometry } from './architecture-view.js'
import { glaze } from './light.js'
import { drawnBaths, kilnWaterline, loggiaFoot } from './drawn-baths.js'
import { crossfireSun, drawnSun, strata } from './altamesa-sun.js'
import { potterCarp, waterGate, waterQuay } from './water-gate.js'
import { addNightSky, dark } from './night.js'
import { addCrayonSky } from './crayon-sky.js'
import { addFarCities } from './far-cities.js'
import { addSkyline, nightHorizon } from './skyline.js'
import { addGarden } from './garden.js'
import { addInkCaps } from './inkcaps.js'
import { addInkSoles } from './ink-soles.js'
import { addMaidenhair } from './maidenhair.js'
import { addCaper } from './caper.js'
import { addHonesty } from './honesty.js'
import { addAeonium } from './aeonium.js'
import { addPoppies } from './poppies.js'
import { addGhostPipes } from './ghost-pipes.js'
import { addIris } from './iris.js'
import { addMorningGlory } from './morning-glory.js'
import { addHaresTail } from './hares-tail.js'
import { addDrainWater, drainDoorIndex } from './aqueduct-drain.js'
import { addAqueductWater } from './aqueduct-water.js'
import { addCrownLamp, heltborgCrown } from './heltborg-crown.js'
import { addCrownSwifts } from './crown-swifts.js'
import { stillWater } from './still-water.js'
import { lockTiles, mirrorTiles, theatreTiles } from './mirror-tiles.js'
import { addMirrorGlass } from './mirror-glass.js'
import { addLitWindow } from './lit-window.js'
import { towerRoom } from './aqueduct-tower.js'
import { addPotterRoom } from './potter-room.js'
import { addWorkshop } from './workshop-view.js'

// Small wild plants to find on the walk, by the island each grows on.
const wildPlants = {
	'island-level-1': addPoppies,
	'island-level-2': addGhostPipes,
	'island-level-5': addIris,
	'island-level-7': addMorningGlory,
	'bridges-east': addHaresTail,
	drain: addMaidenhair,
	basin: addCaper,
	mirrors: addHonesty, // the terraces, not the arches' island of the same name
	altamesa: addAeonium,
}

export function createArchipelagoView(scene, archipelago, renderer) {
	const root = new THREE.Group()
	root.name = 'archipelago-view'
	scene.add(root)

	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const clearers = []
	const time = { value: 0 }
	const biome = new URLSearchParams(location.search).get('biome')
	// The Challenge borrows the same transfers as the walk, even as the walls close.
	const baths = drawnBaths(own)
	const sun = drawnSun(own)
	const tiles = mirrorTiles(own)
	const wave = waterGate(archipelago.devices, own, baths)
	const quay = waterQuay(own, baths)
	const surfaceFor = (island) => {
		if (island.level === 1) return potterCarp(quay.uniforms.carp)
		if (island.level === 2) return lockTiles(tiles, true)
		if (island.level === 3) return kilnWaterline(baths)
		if (island.level === 4) return loggiaFoot(baths)
		if (island.level === 5) return baths
		if (island.level === 6) return lockTiles(tiles)
		if (island.level === 9) return strata
		if (island.name === 'theatre') return theatreTiles(tiles, true)
		if (island.name === 'chases') return crossfireSun(sun, true)
		if (island.name === 'mirrors') return tiles
		if (island.name === 'altamesa') return sun
		if (island.name === 'water-stair') return wave
		if (island.name === 'water') return quay
	}

	// Shared sky dome and sun disc, matching view.js's ceramic-world light.
	const dome = own(new THREE.SphereGeometry(180, 32, 16))
	const tones = [new THREE.Color('#f7d2a6'), new THREE.Color('#e8b8b4'), new THREE.Color('#9e8fc6')]
	const colors = []
	const tone = new THREE.Color()
	for (let i = 0; i < dome.attributes.position.count; i++) {
		const h = Math.max(0, dome.attributes.position.getY(i) / 180)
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
			new THREE.ShaderMaterial({
				uniforms: {
					dark,
					horizon: { value: new THREE.Color(nightHorizon) },
					mauve: { value: new THREE.Color('#7d5c93') },
					aubergine: { value: new THREE.Color('#2b1f45') },
				},
				vertexColors: true,
				side: THREE.BackSide,
				depthWrite: false,
				vertexShader: /* glsl */ `
					varying vec3 day;
					varying float high;
					void main() {
						day = color;
						high = position.y / 180.;
						gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
					}`,
				fragmentShader: /* glsl */ `
					uniform float dark;
					uniform vec3 horizon, mauve, aubergine;
					varying vec3 day;
					varying float high;
					void main() {
						vec3 night = mix(horizon, mauve, smoothstep(0., .22, high));
						night = mix(night, aubergine, smoothstep(.1, .75, high));
						gl_FragColor = vec4(mix(day, night, dark), 1.);
					}`,
			}),
		),
	)
	sky.layers.set(FORWARD_LAYER)
	sky.renderOrder = -10
	sky.frustumCulled = false
	const sunDisc = new THREE.Mesh(
		own(new THREE.CircleGeometry(9.5, 48)),
		own(new THREE.MeshBasicMaterial({ color: '#fff4dc', depthWrite: false })),
	)
	sunDisc.layers.set(FORWARD_LAYER)
	sunDisc.renderOrder = -9
	glows(sunDisc, '#fff0cc')
	sunDisc.position.set(-0.78, 1, 0.29).normalize().multiplyScalar(155)
	sunDisc.lookAt(0, 0, 0)
	sky.add(sunDisc)
	const nightSky = addNightSky(sky, sunDisc, own)
	clearers.push(nightSky.dispose)
	root.add(sky)

	const clearSkyline = addSkyline(root, { gateOnly: true, distant: archipelago.lands })
	const crayonSky = addCrayonSky(sky, sunDisc, renderer, clearSkyline.paint)
	if (crayonSky) clearers.push(crayonSky.dispose)
	const farCities = archipelago.lands ? null : addFarCities(root)
	clearers.push(clearSkyline)
	if (farCities) clearers.push(farCities.dispose)

	// One style ink material per shade mode, reused across islands.
	const curvedShade = own(makeStyleMaterial('courtShade'))
	const flatShade = own(makeStyleMaterial('courtShade', { flat: true }))

	const gateGlaze = own(makeStyleMaterial('seaTeal'))

	let drain, room, workshop, basin, swifts, soles
	const stone = new Map()
	const gates = new Map()
	for (const island of archipelago.islands) {
		const group = new THREE.Group()
		group.name = island.name
		group.position.set(island.offset.x, island.offset.y, island.offset.z)
		root.add(group)

		const clay = clayGeometry(island.forms, island.heltborg ? heltborgCrown() : island.parts)
		// Merging copies the arrays. Disposing the pieces alone leaves them on the island.
		island.parts.length = 0
		const coat = own(island.heltborg ? glaze(clay) : glaze(clay, island.print, surfaceFor(island)))
		// The sun plate reads loose triangles. Once printed, ink and glaze can share matching vertices.
		const geometry = own(mergeVertices(clay, Number.EPSILON))
		const wash = new THREE.Mesh(geometry, coat)
		wash.layers.set(FORWARD_LAYER)
		wash.renderOrder = -5
		const ink = new THREE.Mesh(
			geometry,
			island.level >= 3 && island.level <= 10 ? flatShade : curvedShade,
		)
		group.add(ink, wash)
		stone.set(island, [ink, wash])
		// Glazed teal like every other door, and out of sight until a Challenge shuts them.
		if (island.gates?.length)
			gates.set(
				island,
				island.gates.map(({ x, z, width, depth, height }) => {
					const gate = new THREE.Mesh(own(sandstone(width, height, depth)), gateGlaze)
					gate.position.set(x, -height, z)
					gate.userData.height = height
					gate.visible = false
					group.add(gate)
					return gate
				}),
			)

		if (island.heltborg) {
			clearers.push(addCrownLamp(wash))
			swifts = addCrownSwifts(group, own)
			clearers.push(addGarden(group, biome, island.forms, coat.uniforms, time))
			if (biome !== 'dry') {
				const wetSeam = (x, y, z, bells) => {
					soles = addInkSoles(group, own, island.forms, x, y, z, bells)
				}
				clearers.push(addInkCaps(group, island.forms, coat.uniforms, wetSeam))
			}
		}
		if (island.name === 'cascades') flowingSteps(group, coat.uniforms, time, own)
		if (island.name === 'drain') {
			drain = addDrainWater(group, coat.uniforms, time, drainDoorIndex(archipelago.devices))
			clearers.push(drain.dispose)
		}
		if (island.name === 'workshop') {
			workshop = addWorkshop(group, time, island)
			clearers.push(workshop.dispose)
		}
		// The plant hides with its island's stone while a Challenge has the floor.
		const plant = island.mirrorArches ? null : wildPlants[island.name]
		if (plant) {
			const { group: pocket, dispose } = plant(coat.uniforms)
			if (island.name === 'bridges-east') pocket.position.x += archipelago.moves.altamesa?.x ?? 0
			group.add(pocket)
			stone.get(island).push(pocket)
			clearers.push(dispose)
		}
		// The Baths' water hides for the Challenge too: the fish fight on dry paving.
		if (island.pool) {
			basin = stillWater(coat.uniforms, time, island.pool, island.offset.y, island.offset)
			group.add(basin.mesh)
			stone.get(island).push(basin.mesh)
			clearers.push(basin.dispose)
		}
		if (island.level === 2) {
			clearers.push(addAqueductWater(group, coat.uniforms, time))
			const lit = addLitWindow(group, time)
			stone.get(island).push(lit.root)
			room = addPotterRoom(group, towerRoom, time)
			clearers.push(lit.dispose, room.dispose)
		}
	}

	addMirrorGlass(root, stone, sky, renderer, own)

	// What joins the World to a fighting floor goes down into the ground where you can watch it go.
	const SINK = { time: 1.1, depth: 6.5 } // seconds, metres
	function sink(part, age) {
		part.sunk = age
		const u = Math.min(1, age / SINK.time)
		const [mesh] = stone.get(part)
		mesh.parent.position.y = part.offset.y - SINK.depth * u * u * (3 - 2 * u)
		for (const m of stone.get(part)) m.visible = u < 1
	}

	// And the gates come up in the doorways it leaves behind.
	const RISE = 0.9 // seconds
	let shut, risen
	function raise(age) {
		risen = age
		const u = Math.min(1, age / RISE)
		for (const gate of gates.get(shut) ?? [])
			gate.position.y = gate.userData.height * (u * u * (3 - 2 * u) - 0.5)
	}

	return {
		root,
		surfaceFor,
		drawDrain: drain.draw,
		watchCrown: swifts.watchThrow,
		inkBall: soles?.inkBall,
		tellWorkshop: workshop.tell,
		tellPotterRoom: room.tell,
		basin,
		// The round brings its own unbroken kerbs and uses the numbered level's coordinates.
		// Draw back the spans it no longer walks on. The stream and sky stay in place.
		focus(island) {
			// No travel doors were cut into Heltborg. Lend its two meshes to the replay
			// camera without rebuilding the tower or printing another sun plate.
			const towerStone = island?.heltborg && stone.get(island).map((mesh) => mesh.clone())
			if (island) root.position.copy(island.offset).negate()
			else root.position.set(0, 0, 0)
			for (const [part, meshes] of stone) {
				part.sinks = !!part.joins?.includes(island?.level)
				sink(part, 0)
				if (part === island) for (const mesh of meshes) mesh.visible = false
			}
			for (const [court, both] of gates) for (const gate of both) gate.visible = court === island
			shut = island
			raise(0)
			room.root.visible = !island
			workshop.beckon(!island)
			if (soles) {
				soles.root.visible = !island
				if (island) soles.settle()
			}
			if (island) swifts.mesh.visible = false
			return towerStone
		},
		// The Challenge has the floor. The way out sinks by the clock on the wall, even while time holds still.
		closeFloor(dt) {
			if (risen < RISE) raise(risen + dt)
			for (const part of stone.keys())
				if (part.sinks && part.sunk < SINK.time) sink(part, part.sunk + dt)
		},
		setTime(t, dt, visitor) {
			time.value = t
			if (room.root.visible) {
				room.draw(t, dt, visitor)
				workshop.draw(t, dt, visitor)
				soles?.draw(t, visitor)
				swifts.draw(t)
			}
		},
		pauseSky: () => crayonSky?.hide(),
		skyAt(position) {
			sky.position.copy(position).sub(root.position)
			nightSky.draw()
			crayonSky?.draw()
			clearSkyline.follow?.(sky.position)
			farCities?.follow(sky.position)
		},
		dispose() {
			for (const clear of clearers) clear()
			sunDisc.clear()
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
