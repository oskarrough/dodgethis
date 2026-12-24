import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial } from '../../../core/stylepass.js'
import { POINTS } from './king.js'

// The king, after a child's drawing: a fat lumpy caterpillar, green, with ringed yellow
// spots, a crown, sly eyes, a slanted grin with the teeth hanging out, and a red zigzag fringe that carries
// him like a carpet. This is only the figure; king-view.js poses it. It faces +z, its middle at the origin.

const sides = [-1, 1]
// His lumps from the rump to the shoulders: z, height of the middle, radius.
const LUMPS = [
	[-1.02, -0.06, 0.4],
	[-0.55, 0.02, 0.5],
	[-0.02, -0.02, 0.47],
	[0.46, 0.05, 0.52],
]
const HEAD = 0.62
const TEETH = 9

const sphere = (r, ...rest) => new THREE.SphereGeometry(r, 20, 14, ...rest)
const disc = (r, depth) => new THREE.CylinderGeometry(r, r, depth, 22).rotateX(Math.PI / 2)
const slab = (shape, depth) =>
	new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })

export function kingFigure(jewel) {
	const owned = []
	const own = (thing) => (owned.push(thing), thing)
	const materials = {}
	const material = (role, flat) =>
		(materials[role + flat] ??= own(makeStyleMaterial(role, { flat })))
	const part = (geometry, role, parent, x = 0, y = 0, z = 0, flat = false) => {
		const mesh = new THREE.Mesh(own(geometry), material(role, flat))
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}
	const group = (parent, x = 0, y = 0, z = 0) => {
		const g = new THREE.Group()
		g.position.set(x, y, z)
		parent.add(g)
		return g
	}

	const root = new THREE.Group()
	root.name = 'king'
	root.rotation.order = 'YXZ'
	const body = group(root)
	body.rotation.order = 'YXZ'

	// A lump is a green ball under a darker cap, with a ringed spot on each flank.
	const spots = (r, parent, list) => {
		const inks = []
		const straws = []
		const rot = new THREE.Euler(0, 0, 0, 'YXZ')
		const mat = new THREE.Matrix4()
		for (const [a, b, size] of list) {
			rot.set(-b, a, 0)
			mat.makeRotationFromEuler(rot)
			inks.push(
				disc(size, 0.05)
					.translate(0, 0, r - 0.012)
					.applyMatrix4(mat),
			)
			straws.push(
				disc(size * 0.76, 0.02)
					.translate(0, 0, r + 0.022)
					.applyMatrix4(mat),
			)
		}
		const inkGeo = mergeGeometries(inks)
		const strawGeo = mergeGeometries(straws)
		for (const g of inks) g.dispose()
		for (const g of straws) g.dispose()
		part(inkGeo, 'ink', parent, 0, 0, 0, true)
		part(strawGeo, 'pufferStraw', parent, 0, 0, 0, true)
	}
	const cap = (r) => sphere(r * 1.025, 0, Math.PI * 2, 0, Math.PI * 0.36)
	const lumps = LUMPS.map(([z, y, r], i) => {
		const lump = group(body, 0, y, z)
		part(sphere(r), 'kingGreen', lump)
		part(cap(r), 'kingDeep', lump)
		const size = [0.1, 0.14, 0.08, 0.13][i]
		spots(r, lump, [
			[1.45 + 0.2 * (i % 2), 0.12 - 0.3 * (i % 2), size],
			[-1.5 + 0.2 * (i % 2), 0.1 - 0.25 * (i % 2), size],
			[i % 2 ? 0.5 : 2.6, 0.95, size * 0.9],
			// And beneath, for whoever he sits on.
			[i % 2 ? 0.7 : -0.6, -1.15, size * 0.9],
		])
		return { lump, y, z }
	})

	// The tail curls up behind him, and beckons.
	const tail = []
	let joint = group(body, 0, 0.12, -1.28)
	for (const [i, r] of [0.24, 0.21, 0.19, 0.17].entries()) {
		part(sphere(r), i % 2 ? 'kingGreen' : 'kingDeep', joint)
		tail.push(joint)
		joint = group(joint, 0, 0.32 - 0.02 * i, 0)
	}

	const head = group(body, 0, 0.2, 0.92)
	part(sphere(HEAD), 'kingGreen', head)
	part(cap(HEAD), 'kingDeep', head)

	const half = new THREE.Shape()
	half.absarc(0, 0, 0.19, 0, Math.PI)
	const eyes = sides.map((side) => {
		const eye = group(head, side * 0.235, 0.14, 0.565)
		eye.rotation.set(-0.2, side * 0.36, 0)
		part(disc(0.185, 0.05), 'ink', eye, 0, 0, 0, true)
		const white = part(disc(0.16, 0.02), 'cream', eye, 0, 0, 0.026, true)
		const pupil = part(disc(0.07, 0.02), 'ink', eye, 0, 0, 0.04, true)
		// A heavy lid, slanted down to his nose; shut, only its lower edge is left to see.
		const lid = group(eye, 0, 0.02, 0.055)
		part(slab(half, 0.02), 'kingDeep', lid, 0, 0, 0, true)
		part(new THREE.BoxGeometry(0.39, 0.035, 0.03), 'ink', lid, 0, 0, 0.01, true)
		const shut = group(eye, 0, 0, 0.06)
		part(disc(0.19, 0.02), 'kingDeep', shut, 0, 0, 0, true)
		const lash = new THREE.TorusGeometry(0.13, 0.02, 5, 14, Math.PI).rotateZ(Math.PI)
		part(lash, 'ink', shut, 0, 0.05, 0.015, true)
		return { side, white, pupil, lid, shut }
	})

	const mouth = group(head, 0.03, -0.2, 0.575)
	mouth.rotation.x = 0.3
	const grin = group(mouth)
	grin.rotation.z = 0.2
	const lip = new THREE.Shape()
		.moveTo(-0.32, 0.06)
		.quadraticCurveTo(0, -0.03, 0.34, 0.1)
		.quadraticCurveTo(0.2, -0.16, 0, -0.15)
		.quadraticCurveTo(-0.22, -0.13, -0.32, 0.06)
	part(slab(lip, 0.05), 'ink', grin, 0, 0, 0, true)
	const saw = new THREE.Shape().moveTo(-0.29, 0.045)
	for (let i = 0; i < 5; i++) {
		const x = -0.28 + i * 0.116
		saw.lineTo(x + 0.058, -0.14 - 0.03 * (i % 2)).lineTo(x + 0.116, 0.02 + 0.012 * i)
	}
	saw.quadraticCurveTo(0, -0.02, -0.29, 0.045)
	part(slab(saw, 0.02), 'cream', grin, 0, 0, 0.055, true)
	const gasp = group(mouth, 0, -0.04, 0.01)
	part(disc(0.17, 0.05), 'ink', gasp, 0, 0, 0, true).scale.set(0.85, 1.15, 1)
	part(disc(0.075, 0.02), 'ammoFletch', gasp, 0, -0.08, 0.03, true)

	// The crown. Its three tall points are what a child counts.
	const seat = group(head, 0, 0.6, 0.02)
	const crown = group(seat)
	const band = new THREE.CylinderGeometry(0.33, 0.28, 0.17, 18, 1, true).translate(0, 0.07, 0)
	const inner = new THREE.CylinderGeometry(0.3, 0.26, 0.17, 18, 1, true).scale(-1, 1, 1)
	part(inner, 'ammoShaft', crown, 0, 0.07, 0, true)
	part(new THREE.TorusGeometry(0.285, 0.03, 6, 20).rotateX(Math.PI / 2), 'ink', crown, 0, -0.01, 0)
	const amberParts = [
		band,
		...[0, 1, 2].map((i) => {
			const a = ((i * 2 + 1) / 6) * Math.PI * 2
			return new THREE.ConeGeometry(0.09, 0.17, 4).translate(
				Math.sin(a) * 0.3,
				0.21,
				Math.cos(a) * 0.3,
			)
		}),
	]
	const crownAmber = mergeGeometries(amberParts.map((g) => (g.index ? g.toNonIndexed() : g)))
	for (const g of amberParts) g.dispose()
	part(crownAmber, 'pufferAmber', crown, 0, 0, 0, true)
	const points = Array.from({ length: POINTS }, (_, i) => {
		const a = (i / POINTS) * Math.PI * 2 + 0.5
		const point = group(crown, Math.sin(a) * 0.3, 0.13, Math.cos(a) * 0.3)
		part(new THREE.ConeGeometry(0.135, 0.4, 4), 'pufferAmber', point, 0, 0.2, 0, true)
		part(sphere(0.065), 'ammoFletch', point, 0, 0.42, 0)
		return { point, home: point.position.clone(), a }
	})
	jewel.scale.setScalar(1.9)
	jewel.position.y = 0.5
	crown.add(jewel)

	// The fringe hangs from both flanks, tooth by tooth, drawn in one instanced call.
	const toothGeo = own(new THREE.ConeGeometry(0.155, 1, 4).rotateX(Math.PI).translate(0, -0.5, 0))
	const fringeMesh = own(
		new THREE.InstancedMesh(toothGeo, material('ammoFletch', true), sides.length * TEETH),
	)
	fringeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
	fringeMesh.frustumCulled = false
	body.add(fringeMesh)
	const fringeDummy = new THREE.Object3D()
	const fringe = sides.flatMap((side) =>
		Array.from({ length: TEETH }, (_, i) => {
			const z = -1.12 + (i * 1.95) / (TEETH - 1)
			const x = side * (0.36 + 0.06 * Math.sin(i * 1.9))
			const length = 0.4 + 0.13 * (i % 2) + 0.06 * Math.sin(i * 4)
			return { side, i, x, z, length }
		}),
	)

	const neck = head.position.clone()
	return {
		root,
		// Every number at rest is a calm, sly king hovering in place.
		draw({
			t = 0,
			pitch = 0, // of the whole body: over 0 the head dips
			roll = 0, // PI is on his back
			sway = 0, // the rump swinging from side to side
			squash = 0,
			nod = 0,
			turn = 0, // of the head
			crane = 0, // the head lifted off to one side, to look back over his shoulder
			lids = 0.35, // 0 wide open, 1 shut
			gape = false,
			beckon = 0,
			kick = 0, // the fringe thrashing
			splay = 1, // the fringe spread to fly, 0 hanging
			crowned = [0, 0, 0], // the crown off its seat, in his own metres
			tilt = 0, // and how it leans
			left = POINTS,
			snapped = Infinity, // seconds since the last point broke off
			bare = false,
			frown = false,
			jewelled = false,
		}) {
			body.rotation.set(pitch, 0, roll)
			body.scale.set(1 + 0.22 * squash, 1 - 0.3 * squash, 1 + 0.08 * squash)
			lumps.forEach(({ lump, y, z }, i) => {
				const rear = 1 - i / LUMPS.length
				lump.position.set(sway * 0.32 * rear * rear, y + 0.05 * Math.sin(t * 5 - i * 1.1), z)
			})
			head.rotation.set(nod, turn, 0)
			head.position.set(neck.x - 0.75 * crane, neck.y + 0.5 * crane, neck.z)
			for (const [i, link] of tail.entries()) {
				link.rotation.x = i ? 0.42 : -0.75
				link.rotation.x += beckon * (0.12 + 0.13 * i) * (1 + Math.sin(t * 6 - i * 0.5))
				link.rotation.z = -0.3 * sway
			}
			tail[0].position.x = sway * 0.36
			for (const { side, white, pupil, lid, shut } of eyes) {
				const closed = lids > 0.9
				shut.visible = closed
				lid.visible = !closed && lids > 0.05
				white.visible = pupil.visible = !closed
				lid.position.y = 0.13 - 0.2 * lids
				lid.rotation.z = side * 0.28
				pupil.position.y = -0.03 - 0.03 * lids
				pupil.scale.setScalar(gape ? 0.6 : 1)
			}
			grin.visible = !gape
			grin.rotation.z = frown ? Math.PI - 0.1 : 0.2
			gasp.visible = gape
			crown.visible = !bare
			crown.position.set(...crowned)
			crown.rotation.set(0.05, 0, -0.16 + tilt)
			points.forEach(({ point, home, a }, i) => {
				const off = i - left
				point.position.copy(home)
				point.rotation.set(0, 0, 0)
				point.visible = off < 0 || (off === 0 && snapped < 0.9)
				if (off < 0 || !point.visible) return
				// Off it spins, over your head.
				point.position.x += Math.sin(a) * snapped * 2.6
				point.position.y += 4.4 * snapped - 6 * snapped * snapped
				point.position.z += Math.cos(a) * snapped * 2.6
				point.rotation.set(snapped * 15, 0, snapped * 9)
			})
			jewel.visible = jewelled
			for (let idx = 0; idx < fringe.length; idx++) {
				const { side, i, x, z, length } = fringe[idx]
				const wave = Math.sin(t * 7 - i * 0.95)
				const thrash = Math.sin(t * 21 + i * 2.4 + side)
				const rz =
					side * (0.95 * splay + 0.42 * wave * splay * (1 - kick) + kick * (0.5 + 0.7 * thrash))
				const rx = kick * 0.4 * Math.cos(t * 19 + i * 1.7)
				fringeDummy.position.set(x, -0.22, z)
				fringeDummy.rotation.set(rx, 0, rz)
				fringeDummy.scale.set(side * 0.4, length, 1)
				fringeDummy.translateY(0.05)
				fringeDummy.updateMatrix()
				fringeMesh.setMatrixAt(idx, fringeDummy.matrix)
			}
			fringeMesh.instanceMatrix.needsUpdate = true
		},
		dispose: () => {
			for (const thing of owned) thing.dispose()
		},
	}
}
