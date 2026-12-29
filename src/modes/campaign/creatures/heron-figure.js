import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER, instanceStyle, makeStyleMaterial } from '../../../core/stylepass.js'
import { hex } from '../../../core/style.js'
import { featherAt } from './blow.js'
import { glowMaterial } from '../../../core/marks.js'

const sides = [-1, 1]
const upright = new THREE.Vector3(0, 1, 0)
const swivel = new THREE.Quaternion()
const { sin, cos, PI } = Math
const { smoothstep: ease, lerp } = THREE.MathUtils

// Rings from the tail towards +Z: station, sheer, half breadth, half depth.
// Vary the centreline of each feather so the tips turn up behind the bird.
function quill(rings, facets = 10) {
	const points = [],
		faces = []
	for (const [z, y, w, h] of rings) {
		const start = points.length / 3
		for (let j = 0; j < facets; j++) {
			const a = (2 * PI * j) / facets
			points.push(w * cos(a), y + h * sin(a), z)
			if (start) {
				const i = start + j,
					k = start + ((j + 1) % facets)
				faces.push(i - facets, k - facets, i, i, k - facets, k)
			}
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	geometry.setIndex(faces)
	geometry.computeVertexNormals()
	return geometry
}

// Bend one continuous, tapered neck between the two contact centres. The
// sideways return of the S matters most when looking straight down the bill.
function throat(add, ivory) {
	const rings = 22,
		facets = 10
	const skin = new THREE.CylinderGeometry(1, 1, 1, facets, rings, true)
	const { position, normal } = skin.attributes
	for (const field of [position, normal]) field.setUsage(THREE.DynamicDrawUsage)
	add(skin, ivory).frustumCulled = false
	const knots = Array.from({ length: 5 }, () => new THREE.Vector3())
	const arc = new THREE.CatmullRomCurve3(knots)
	const p = new THREE.Vector3(),
		tangent = p.clone(),
		across = p.clone(),
		front = p.clone(),
		n = p.clone()
	const right = new THREE.Vector3(1, 0, 0)
	return (body, head, coil, lunge, shiver, arch) => {
		const [chest, crop, bend, nape, crown] = knots
		chest.copy(body).addScaledVector(right, 0.06)
		chest.z += 0.28
		crown.copy(head)
		crown.z -= 0.09
		crop.set(body.x + 0.2, body.y + 0.4, body.z + 0.59 + 0.15 * coil)
		bend.set(-0.19 - 0.11 * coil + shiver, head.y - 0.47 + 0.16 * coil, 0.12 - 0.34 * coil)
		nape.set(-0.18, head.y - 0.18, head.z - 0.29)
		// Unfold the crook into a single taut stroke. Leave a slight arch even
		// at full reach, like a bamboo rod flexing after the point has stopped.
		for (let i = 1; i < 4; i++) {
			p.lerpVectors(chest, crown, i / 4)
			p.y += sin((PI * i) / 4) * (0.16 + shiver + arch)
			knots[i].lerp(p, lunge)
		}
		for (let i = 0; i <= rings; i++) {
			const u = i / rings
			arc.getPoint(u, p)
			arc.getTangent(u, tangent)
			front.crossVectors(right, tangent).normalize()
			across.crossVectors(tangent, front)
			const r = 0.137 + 0.19 * (1 - ease(u, 0, 0.49)) + 0.046 * ease(u, 0.76, 1) - 0.027 * lunge
			for (let j = 0; j <= facets; j++) {
				const a = (2 * PI * j) / facets
				n.copy(across).multiplyScalar(sin(a)).addScaledVector(front, cos(a))
				const k = (rings - i) * (facets + 1) + j
				position.setXYZ(k, p.x + n.x * r, p.y + n.y * r, p.z + n.z * r)
				normal.setXYZ(k, n.x, n.y, n.z)
			}
		}
		position.needsUpdate = normal.needsUpdate = true
	}
}

// Two reed legs, two knuckles and eight independently posed toes in one draw.
function waders(parent, own, contact) {
	const reed = own(new THREE.CylinderGeometry(0.72, 1, 1, 7))
	const sticks = own(new THREE.InstancedMesh(reed, own(makeStyleMaterial('ink')), 14))
	parent.add(sticks)
	sticks.frustumCulled = false
	sticks.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
	const ink = instanceStyle('ink'),
		ochre = instanceStyle('portalSpicy')
	for (let i = 0; i < 14; i++) sticks.setColorAt(i, i % 7 < 2 ? ink : ochre)
	const joint = new THREE.Object3D(),
		up = new THREE.Vector3(0, 1, 0)
	const d = new THREE.Vector3(),
		hip = d.clone(),
		heel = d.clone(),
		hock = d.clone(),
		toe = d.clone()
	const marks = sides.map(() => contact())
	function bone(a, b, r) {
		d.subVectors(b, a)
		joint.position.lerpVectors(a, b, 0.5)
		joint.scale.set(r, d.length() + 0.017, r)
		joint.quaternion.setFromUnitVectors(up, d.normalize())
		joint.updateMatrix()
		sticks.setMatrixAt(sticks.count++, joint.matrix)
	}
	return ({ body, stride, coil, lunge }, flee) => {
		sticks.count = 0
		for (const [i, s] of sides.entries()) {
			// One half-cycle off the ground. Lift, wait, unfold, put the foot down.
			const q = (((stride / PI + i + 1) % 2) + 2) % 2
			const lift = ease(q, 0.035, 0.28) * (1 - ease(q, 0.7, 0.985)) * (1 - coil)
			const reach = q < 1 ? ease(q, 0.11, 0.87) : 2 - q
			const z = lerp(1.05 * (reach - 0.5), s * 0.36, coil)
			hip.set(body.x + s * 0.19, body.y - 0.16, body.z)
			heel.set(
				s * (0.19 + 0.23 * lift + 0.085 * coil),
				0.052 + 0.62 * lift + 0.19 * flee,
				z + 0.19 * lift - 0.58 * flee,
			)
			const mark = marks[i]
			mark.position.set(heel.x, 0.023, heel.z + 0.075)
			mark.scale.set(0.145, 1, 0.29).multiplyScalar((1 - 0.48 * lift) * (1 - flee))
			// A bird's conspicuous backward joint is its ankle. Kick it out to the
			// side on the high step so the leg still folds in front elevation.
			hock.lerpVectors(hip, heel, 0.47)
			const fold = Math.sqrt(Math.max(0.022, 0.79 ** 2 - hip.distanceToSquared(heel) * 0.25))
			hock.z -= fold * 0.79
			hock.x += s * (0.035 + 0.22 * lift + 0.09 * lunge)
			bone(hip, hock, 0.059)
			bone(hock, heel, 0.044)
			toe.copy(hock)
			toe.y += 0.091
			bone(hock, toe, 0.071)
			for (let j = 0; j < 4; j++) {
				const open = 1 - lift * (1 - ease(q, 0.28 + 0.09 * j, 0.43 + 0.09 * j))
				const a = j === 3 ? PI : (j - 1) * (0.13 + 0.56 * open) + s * 0.12
				const length = j === 3 ? 0.16 : j === 1 ? 0.4 : 0.32
				const bend = (1 - open) * 1.13 + 0.34 * lift + 0.85 * flee
				toe
					.set(sin(a) * cos(bend), -sin(bend), cos(a) * cos(bend))
					.multiplyScalar(length)
					.add(heel)
				toe.y = Math.max(0.033, toe.y)
				bone(heel, toe, 0.036)
			}
		}
		sticks.instanceMatrix.needsUpdate = true
	}
}

// Her weight (heron-weight.js), for one who has none.
const light = { pitch: 0, bank: 0, wings: 0, crest: 0 }

export function heronFigure(index = 0) {
	const root = new THREE.Group(),
		bird = new THREE.Group(),
		torso = new THREE.Group(),
		skull = new THREE.Group()
	root.add(bird)
	bird.add(torso, skull)
	const owned = new Set()
	const own = (resource) => {
		owned.add(resource)
		return resource
	}
	function add(geometry, material, parent = bird) {
		const mesh = new THREE.Mesh(own(geometry), own(material))
		parent.add(mesh)
		return mesh
	}
	const ivory = makeStyleMaterial('cream'),
		slate = makeStyleMaterial('scenery'),
		navy = makeStyleMaterial('ink', { flat: true })
	const orange = makeStyleMaterial('portalSpicy', { flat: true }),
		bone = makeStyleMaterial('yours', { flat: true })
	const disc = new THREE.CircleGeometry(1, 18).rotateX(-PI / 2)
	const shade = glowMaterial(hex('ink'), 0.23)
	const shadows = new THREE.Group()
	root.add(shadows)
	function shadow() {
		const mark = add(disc, shade, shadows)
		mark.layers.set(FORWARD_LAYER)
		return mark
	}
	const cast = shadow()
	const step = waders(bird, own, shadow)
	const stretch = throat(add, ivory)
	add(
		quill(
			[
				[-0.84, 0.13, 0, 0],
				[-0.47, 0.07, 0.35, 0.27],
				[-0.09, 0, 0.49, 0.39],
				[0.24, 0, 0.46, 0.42],
				[0.5, 0.04, 0.32, 0.32],
				[0.64, 0.06, 0, 0],
			],
			14,
		),
		ivory,
		torso,
	)
	const primary = quill([
		[-1.22, 0.25, 0, 0],
		[-0.87, 0.15, 0.105, 0.115],
		[-0.38, 0.05, 0.13, 0.245],
		[0.02, 0, 0.09, 0.16],
		[0.27, 0, 0, 0],
	])
	const covert = quill([
		[-0.87, 0.19, 0, 0],
		[-0.45, 0.12, 0.12, 0.21],
		[-0.13, 0.08, 0.166, 0.29],
		[0.1, 0.07, 0.13, 0.25],
		[0.3, 0.03, 0, 0],
	])
	const wings = sides.map((s) => {
		const wing = new THREE.Group()
		torso.add(wing)
		wing.position.set(s * 0.388, 0.015, 0.19)
		wing.scale.x = s
		add(
			mergeGeometries([primary, primary.clone().scale(0.8, 0.7, 0.89).translate(0.028, -0.145, 0)]),
			navy,
			wing,
		)
		add(covert, slate, wing).position.x = 0.079
		add(
			quill([
				[-0.72, 0.23, 0, 0],
				[-0.33, 0.16, 0.062, 0.1],
				[0, 0.1, 0.082, 0.14],
				[0.24, 0.08, 0, 0],
			]),
			ivory,
			wing,
		).position.x = 0.16
		return wing
	})

	// The skull can cock and the eyebrows can argue without deflecting the
	// actual spear. Its ridge, ink split and orange lower blade meet at +Z=1.65.
	const bill = new THREE.Group()
	bird.add(bill)
	add(
		quill(
			[
				[0.08, 0, 0, 0],
				[0.24, 0.01, 0.174, 0.11],
				[0.44, 0.026, 0.13, 0.086],
				[1.65, 0, 0, 0],
			],
			6,
		),
		orange,
		bill,
	)
	add(
		quill(
			[
				[0.11, 0, 0, 0],
				[0.26, -0.048, 0.153, 0.092],
				[0.46, -0.047, 0.113, 0.067],
				[1.63, 0, 0, 0],
			],
			6,
		),
		makeStyleMaterial('terracotta'),
		bill,
	)
	add(
		quill(
			[
				[0.13, 0, 0, 0],
				[0.28, -0.022, 0.178, 0.018],
				[0.54, -0.018, 0.125, 0.014],
				[1.6, 0, 0, 0],
			],
			6,
		),
		navy,
		bill,
	)
	add(
		quill(
			[
				[-0.42, 0.015, 0, 0],
				[-0.22, 0.025, 0.253, 0.227],
				[-0.02, 0, 0.327, 0.313],
				[0.19, -0.01, 0.285, 0.255],
				[0.315, -0.04, 0, 0],
			],
			16,
		),
		ivory,
		skull,
	)
	const crest = quill(
		[
			[-0.94, 0.075, 0, 0],
			[-0.6, 0.105, 0.055, 0.048],
			[-0.26, 0.084, 0.085, 0.081],
			[0.02, 0, 0.096, 0.091],
			[0.24, -0.035, 0, 0],
		],
		7,
	)
	const mask = quill([
		[-0.49, 0.14, 0, 0],
		[-0.21, 0.096, 0.089, 0.07],
		[0.08, 0.032, 0.122, 0.115],
		[0.23, 0, 0.124, 0.14],
		[0.292, -0.008, 0, 0],
	])
	const oculus = new THREE.CircleGeometry(1, 20)
	const eyes = sides.map((s) => {
		const plume = add(crest, navy, skull)
		plume.position.set(0.13 * s, 0.202, -0.093)
		plume.scale.set(1, 1, s < 0 ? 1 : 0.73)
		const stripe = add(mask, navy, skull)
		stripe.position.set(s * 0.212, 0.06, 0)
		stripe.rotation.y = s * 0.105
		const lid = new THREE.Group()
		skull.add(lid)
		lid.position.set(0.201 * s, 0.06, 0.298)
		lid.rotation.y = s * 0.36
		const ring = add(oculus, navy, lid)
		ring.scale.set(0.163, 0.151, 1)
		const eye = add(oculus, bone, lid)
		eye.scale.set(0.133, 0.118, 1)
		eye.position.z = 0.006
		const pupil = add(oculus, navy, lid)
		pupil.position.z = 0.012
		return { plume, lid, pupil }
	})
	const phase = index * 2.39
	const opened = new THREE.Quaternion()
	const aim = new THREE.Euler(0, 0, 0, 'YXZ')
	const down = quill(
		[
			[-0.19, 0.05, 0, 0],
			[-0.08, 0.01, 0.062, 0.012],
			[0.08, 0, 0.07, 0.014],
			[0.19, 0.03, 0, 0],
		],
		6,
	)
	const loose = [ivory, slate, ivory].map((plumage) => add(down, plumage, root))
	return {
		root,
		draw(pose, t, hurt = false) {
			const { affront, weight = light } = pose
			for (const [i, feather] of loose.entries())
				feather.visible = !!affront && featherAt(i, affront, feather)
			const shove = affront?.shove ?? 0,
				whipped = affront?.whip ?? 0,
				pride = affront?.pride ?? 0
			const { body, head, tip, stride, coil, lunge, stuck, stuckAge, deathAge } = pose
			const age = deathAge ?? 0
			bird.visible = age < 0.82
			shadows.visible = age < 0.4
			if (!bird.visible) return
			const flee = ease(age, 0.055, 0.42)
			const away = ease(age, 0.12, 0.82)
			bird.position.set(0, 1.3 * flee + 3.1 * away, -3.4 * away)
			bird.rotation.x = -0.24 * flee
			bird.scale.setScalar(1 - away)
			cast.position.set(body.x, 0.021, body.z - 0.08)
			cast.scale.set(0.55, 1, 0.79).multiplyScalar(1 - ease(age, 0.05, 0.4))
			step(pose, flee)
			const hit = stuck ? Math.max(0, stuckAge) : 0
			const jolt = stuck * sin(hit * 42) * Math.exp(-hit * 8)
			const tense = coil * (1 - lunge)
			const whip = stuck ? 0 : sin(lunge * PI)
			torso.position.copy(body)
			torso.rotation.set(
				0.21 * coil + 0.31 * lunge - 0.13 * jolt,
				-0.21 + 0.095 * sin(stride),
				0.085 * sin(stride) * (1 - coil),
			)
			if (affront) {
				torso.rotation.x += affront.back.z * 0.5 * shove
				torso.rotation.z -= affront.back.x * 0.5 * shove
			}
			torso.rotation.x += weight.pitch
			torso.rotation.z += weight.bank
			// Every feather on end while she looks you over.
			torso.scale.setScalar(1 + 0.13 * pride)
			stretch(body, head, coil, lunge, 0.11 * jolt, pose.arch ?? 0)
			skull.position.copy(head)
			bill.position.copy(head)
			const dx = tip.x - head.x,
				dy = tip.y - head.y,
				dz = tip.z - head.z
			bill.rotation.set(Math.atan2(-dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ')
			bill.scale.z = Math.hypot(dx, dy, dz) / 1.65
			const tilt = index % 2 ? -0.11 : 0.065
			skull.rotation.set(
				0.13 + 0.25 * lunge,
				0.055 * (1 - lunge),
				tilt + 0.14 * tense - 0.12 * jolt,
			)
			skull.rotation.x += 0.55 * whipped - 0.16 * pride
			skull.rotation.z += (affront?.back.x ?? 0) * 0.5 * whipped + 0.2 * pride
			// Turn the whole head on the end of the neck, bill and all, and cock it over.
			const { turn = 0, cock = 0, glance = 0, spread } = pose
			if (cock) skull.rotation.z += cock
			if (turn) {
				skull.quaternion.premultiply(swivel.setFromAxisAngle(upright, turn))
				bill.quaternion.premultiply(swivel)
			}
			const blink = ease(sin(t * 2.21 + phase), 0.992, 1) * (1 - coil)
			for (const [i, s] of sides.entries()) {
				const { plume, lid, pupil } = eyes[i]
				const delay = Math.max(0, hit - 0.045 - 0.055 * i)
				const flick = stuck * sin(delay * 31) * Math.exp(-delay * 4)
				plume.rotation.set(
					0.17 - 0.28 * tense + 0.46 * whip + 0.66 * flick + 0.036 * sin(t * 4 + phase + i),
					-s * (0.41 + 0.12 * whip + 0.18 * flick),
					0,
				)
				plume.rotation.x += 0.75 * whipped + 0.75 * pride + 0.7 * weight.crest
				// The bent plume stays bent: this one goes down to the next blow.
				if (hurt && i) plume.rotation.set(-0.35 + 0.3 * whipped, -1.15, 0.7)
				const stare = stuck * ease(hit, 0.16 + 0.15 * i, 0.85 + 0.14 * i)
				const wide = Math.max(stuck, whip, flee, shove, 0.7 * pride)
				lid.rotation.z = s * (0.11 + 0.28 * tense - 0.13 * wide)
				lid.scale.y = (1 - 0.95 * blink) * (0.82 - (0.4 + 0.12 * s) * tense + 0.29 * wide)
				pupil.scale.setScalar(0.063 - 0.025 * wide)
				// `glance` slides both eyes the same way, to his left or right.
				pupil.position.x = -s * (0.025 + 0.058 * stare) * (1 - Math.abs(glance)) + 0.075 * glance
				pupil.position.y = -0.003 - 0.032 * stare
				const wing = wings[i]
				const flap = flee * (0.95 + 0.66 * sin(age * 33))
				wing.rotation.set(
					0.14 * tense - 0.43 * whip + 0.21 * jolt + flap,
					-s * (0.18 + 0.28 * tense + 0.48 * whip + 0.27 * stuck + flap),
					s * (0.11 + 0.33 * whip),
				)
				wing.rotation.y -= s * (0.85 * shove + 0.3 * pride + 0.95 * weight.wings)
				wing.rotation.z += s * (0.6 * shove + 0.22 * pride + 0.6 * weight.wings)
				// Both thrown up and out, as the flock calls.
				const grown = pose.hail ?? 0
				const fanned = 0.4 * weight.wings
				wing.scale.set(s, 1 + 0.9 * grown + fanned, 1 + 0.6 * grown + 0.5 * fanned)
				if (grown) {
					aim.set(0.95, s * 1.6 - PI - torso.rotation.y, 0)
					wing.quaternion.slerp(opened.setFromEuler(aim), pose.hail)
				}
				// One wing held out, its tip towards `heading` and raised.
				if (spread?.side === s) {
					aim.set(spread.raise, spread.heading - PI - torso.rotation.y, 0)
					wing.quaternion.slerp(opened.setFromEuler(aim), spread.out)
				}
			}
		},
		dispose() {
			root.removeFromParent()
			for (const resource of owned) resource.dispose()
		},
	}
}
