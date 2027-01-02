import * as THREE from 'three'
import { FORWARD_LAYER, sceneDepth } from '../../../core/stylepass.js'
import { mirrorWorld } from './architecture.js'
import { addSpan, localPrint, makeSegment } from './arch-route.js'
import { clayPalette } from './light.js'

// A sheet of still silver lies between Gabán's porch and the Sluice. Four arches hang upside
// down in it with nothing standing above them, and have done since before you fought him.
// Beat him and the stone comes up to meet its reflection, one arch after another. The paving,
// the stair to the road and the two arches that turn you south to the Orchard never move, so
// the way is open whether you have met him or not.
const deck = 3.6 // his porch
const level = deck + 0.03 // the face of the silver
// His wall and the Sluice's stand in it on either side and cut it to shape.
const sheet = { west: -105.35, east: -92.85, north: 7.2, south: 10.95 }
const z = 9.05
// Far enough apart to walk between.
const arches = [-98.7, -97.1, -95.5, -93.9]
const bank = { north: 6.3, south: 11.8 } // paving round the silver, with room to pass outside an arch
const wall = { east: -102, north: 10.2 } // the face of the Sluice you see from the porch
const ledge = { west: -108, east: -99, north: 8.5 } // the south side of his porch
const road = { x: -87.6, y: 0.9, middle: -86 }
const onRoad = [12.6, 19.35]
export const silverGap = [9.22, 0.86] // in the road's west kerb
export const porchGap = (shift) => [-102.6 - shift.x, 3.62]

// The pause is for looking down. Seconds after you are back on the porch.
const rise = { first: 1.7, every: 0.62, time: 0.95, depth: 4.4 }
const pitches = [0.75, 0.94, 1.125, 1.5]

export function buildStillSilver(collision, islands) {
	function segment(name, build, n) {
		const island = makeSegment(name, build)
		island.region = 'mirrors'
		if (n) island.print = localPrint(island.forms, n)
		islands.push(island)
		return island
	}
	segment('still-silver', (local) => {
		const w = mirrorWorld(local, collision)
		const floor = (x0, x1, z0, z1) =>
			w.block('slate', (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, deck - 15, deck, 0.05)
		const kerb = (x, at, width, depth) =>
			w.block('indigo', x, at, width, depth, deck - 0.35, deck + 0.36, 0.05)
		floor(ledge.west, sheet.east, ledge.north, bank.south)
		floor(ledge.east, sheet.east, bank.north, ledge.north)
		kerb((ledge.east + sheet.east) / 2, bank.north + 0.14, sheet.east - ledge.east, 0.28)
		kerb((wall.east + sheet.east) / 2, bank.south - 0.14, sheet.east - wall.east, 0.28)
		kerb(ledge.west + 0.14, (ledge.north + wall.north) / 2, 0.28, wall.north - ledge.north)
		for (const [from, to] of [
			[bank.north, z - 1],
			[z + 1, bank.south],
		])
			kerb(sheet.east - 0.14, (from + to) / 2, 0.28, to - from)
		w.block(
			'porcelain',
			sheet.west,
			(7.3 + wall.north) / 2,
			0.16,
			wall.north - 7.3,
			deck - 0.1,
			level + 0.04,
			0.02,
		)
		// Nobody could stand this close to the Sluice before, so its drawn face was never solid.
		const width = wall.east - ledge.west
		collision.block('slate', wall.east - width / 2, 11.6, width, 2.8, deck - 0.3, 7.16)
	})
	function arch(w, local, x, at, y, side) {
		const low = y - 0.4
		const [fx, fz] = side ? [x - 0.24, at] : [x, at - 0.24]
		const [cw, cd] = side ? [0.8, 3.2] : [3.2, 0.8]
		w.vault('indigo', x, at, 3, 0.56, low, y + 3.3, 1.05, y + 1.7, { side })
		w.vault('porcelain', fx, fz, 2.5, 0.26, low, y + 2.95, 0.98, y + 1.7, { side, bevel: 0.05 })
		w.block('slate', x, at, cw, cd, y + 3.28, y + 3.5, 0.06)
		local.dome('biscuit', x, at, y + 3.48, 0.27)
	}
	segment('silver-stair', (local) => {
		addSpan(local, collision, {
			from: [sheet.east, deck, z],
			to: [road.x, road.y, z],
			width: 2,
			stepHeight: 0.25,
			clay: 'porcelain',
			kerb: 'indigo',
		})
		const w = mirrorWorld(local, collision)
		for (const at of onRoad) arch(w, local, road.middle, at, road.y, false)
	})
	// Each leg comes up out of a low plinth that was there all along. The plinths are all you can
	// bump into: the arches themselves are only a picture, so nothing solid ever moves or appears.
	segment('silver-plinths', (local) => {
		const w = mirrorWorld(local, collision)
		for (const x of arches)
			for (const side of [-1, 1])
				w.block('porcelain', x - 0.04, z + side * 1.26, 0.68, 0.56, deck - 0.3, deck + 0.4, 0.03)
	})
	const row = arches.map((x, i) => {
		const name = `silver-arch-${i + 1}`
		segment(name, (local) => arch(local, local, x, z, deck, true), 160)
		return name
	})
	return { row, from: { x: -105.9, y: deck, z, yaw: -Math.PI / 2, pitch: -0.1 } }
}

const ease = (k) => THREE.MathUtils.smoothstep(k, 0, 1)

// Everything in the silver is drawn upside down where a reflection would stand, and painted
// at the depth of the sheet, so the porch and the risen arches cover it as they should.
const silver = /* glsl */ `
	uniform float rings[4];
	const vec3 low = vec3(.94,.78,.62), mid = vec3(.79,.64,.67), high = vec3(.49,.45,.66);
	vec3 leaded(vec3 col, vec2 at) {
		vec2 pane = vec2((at.x + .34 * at.y) / 3.1, (at.y - .12 * at.x) / 2.3);
		vec2 off = abs(fract(pane) - .5) * vec2(3.1, 2.3);
		float edge = min(1.55 - off.x, 1.15 - off.y);
		float pixel = max(.002, fwidth(at.y) * .6);
		col *= 1. - .5 * (1. - smoothstep(.018, .018 + pixel, edge)) * min(1., .03 / pixel);
		float tint = fract(sin(dot(floor(pane), vec2(12.9, 78.2))) * 43758.5);
		col *= .95 + .09 * tint;
		for (int i = 0; i < 4; i++) {
			float age = rings[i];
			if (age <= 0. || age >= 1.) continue;
			float foot = length(at - vec2(${arches[0].toFixed(1)} + float(i) * 1.6, ${z.toFixed(2)}));
			float wave = (foot - .6 - 3.2 * age) / .07;
			col = mix(col, vec3(.96, .97, 1.), .75 * (1. - age) * exp(-wave * wave));
		}
		return col;
	}`

function silverPaint(rings) {
	const face = new THREE.ShaderMaterial({
		uniforms: { rings },
		vertexShader: /* glsl */ `
			varying vec3 at;
			void main() {
				at = (modelMatrix * vec4(position, 1.)).xyz;
				gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
			}`,
		fragmentShader: /* glsl */ `
			varying vec3 at;
			${silver}
			void main() {
				float h = min(1., 2.2 * abs(normalize(at - cameraPosition).y));
				vec3 sky = mix(mix(low, mid, min(1., 2. * h)), high, max(0., 2. * h - 1.));
				gl_FragColor = vec4(leaded(sky * .9, at.xz), 1.);
			}`,
	})
	const image = new THREE.ShaderMaterial({
		uniforms: {
			rings,
			sun: { value: new THREE.Vector3(...clayPalette.light.dir).normalize() },
			tSceneDepth: sceneDepth.tSceneDepth,
		},
		side: THREE.BackSide, // a mirror turns every triangle round
		vertexColors: true,
		vertexShader: /* glsl */ `
			varying vec3 ray, facing, clay;
			varying float above;
			void main() {
				vec3 at = (modelMatrix * vec4(position, 1.)).xyz;
				above = at.y - ${level.toFixed(2)};
				at.y = ${level.toFixed(2)} - above;
				ray = at - cameraPosition;
				facing = normal;
				clay = color;
				gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 sun;
			uniform mat4 projectionMatrix;
			uniform highp sampler2D tSceneDepth;
			varying vec3 ray, facing, clay;
			varying float above;
			${silver}
			void main() {
				float eye = cameraPosition.y - ${level.toFixed(2)};
				if (above < 0. || eye < 0.) discard;
				vec3 reach = ray * eye / -ray.y;
				vec2 hit = cameraPosition.xz + reach.xz;
				if (hit.x < ${sheet.west.toFixed(2)} || hit.x > ${sheet.east.toFixed(2)}
					|| hit.y < ${sheet.north.toFixed(2)} || hit.y > ${sheet.south.toFixed(2)}) discard;
				// Stone between you and the sheet covers it. Behind that, what stands nearest in the
				// glass is drawn nearest.
				float away = -(mat3(viewMatrix) * reach).z;
				float plain = .5 - .5 * projectionMatrix[2][2];
				float span = .5 * projectionMatrix[3][2];
				float solid = span / (texelFetch(tSceneDepth, ivec2(gl_FragCoord.xy), 0).r - plain);
				if (solid < away - .01) discard;
				gl_FragDepth = plain + span * (1. / away + .35 * gl_FragCoord.w);
				float lit = max(0., dot(normalize(facing), sun));
				vec3 col = clay * mix(vec3(.4, .38, .56), vec3(1.02, .97, .92), smoothstep(0., .6, lit));
				gl_FragColor = vec4(leaded(mix(col, vec3(.55, .56, .66), .1), hit), 1.);
			}`,
	})
	return [face, image]
}

// What stands near enough to be seen in it. The arches are there whether they stand or not.
const neighbours = [
	'gaban-den',
	'island-level-6',
	'island-level-8',
	'twin-belfries',
	'silver-plinths',
]

// `chime(at)` sounds a note of glass.
export function stillSilver(scene, keep, { row }, gate, won, chime) {
	const world = scene.parent.getObjectByName('archipelago-view')
	const groups = row.map((name) => world.getObjectByName(name))
	const rings = { value: [0, 0, 0, 0] }
	const [face, image] = silverPaint(rings).map(keep)
	const root = new THREE.Group()
	scene.add(root)
	function add(geometry, material, order) {
		const mesh = new THREE.Mesh(geometry, material)
		mesh.layers.set(FORWARD_LAYER)
		mesh.renderOrder = order
		mesh.frustumCulled = false
		root.add(mesh)
		return mesh
	}
	const width = sheet.east - sheet.west
	const depth = sheet.south - sheet.north
	const plane = keep(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2))
	add(plane, face, -4).position.set(sheet.west + width / 2, level, sheet.north + depth / 2)
	for (const name of [...neighbours, ...row]) {
		const island = world.getObjectByName(name)
		if (island) add(island.children[0].geometry, image, -3).position.copy(island.position)
	}
	let passed = won(gate)
	let age = passed ? Infinity : 0
	let rung = passed ? row.length : 0
	gate.mark = (now) => {
		passed = now
	}
	return (p, dt) => {
		if (passed) age += dt
		root.visible = Math.hypot(p.x + 100, p.z - z) < 60
		for (const [i, group] of groups.entries()) {
			const since = age - rise.first - rise.every * i
			group.visible = since > 0
			group.position.y = (ease(since / rise.time) - 1) * rise.depth
			rings.value[i] = THREE.MathUtils.clamp(since / 1.6, 0, 1)
			if (rung === i && since > 0) {
				rung++
				chime({ x: arches[i], y: deck + 1, z, rate: pitches[i] })
			}
		}
	}
}
