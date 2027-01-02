import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { fired, glazedParts } from './rosca.js'
import { skin, smooth, through } from './skin.js'

// One Mirror Twin (mirror-twins.js moves the pair): a squat jade body on a bare foot ring, a porcelain head set
// on it like a lid with a scalloped hem, a hooked terracotta beak, which is its one hard angle, two big ink eyes
// under one heavy brow, and two ink flippers it can throw up. It faces +z, 0.31 tall before its maker scales it.

const { PI, sin, cos, max } = Math
const sides = [-1, 1]
const id = (role) => `${styleId(role)}.`
const NECK = 0.185
const BROW = 0.104

const WET = {
	glsl: /* glsl */ `
float printId(vec2 uv) { return reflect(-uLightDir, normalize(vNormalV)).z > .965 ? ${id('cream')} : ${id('ink')}; }`,
}
// A stroke of slip across each flipper, short of its tip.
const FLIPPER = {
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float y = uv.y + .03 * cos(uv.x * 12.56637);
	return y > .7 && y < .76 ? ${id('cream')} : ${id('ink')};
}`,
}
// The line where the beak opens, and a nostril each side of its ridge.
const BEAK = {
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float side = abs(uv.x - .5);
	if (uv.y < .74 && abs(side - .29) < .022) return ${id('ink')};
	if (length(vec2((side - .13) * .6, uv.y - .42)) < .035) return ${id('ink')};
	return ${id('terracotta')};
}`,
}

const merged = (parts) => {
	const whole = mergeGeometries(parts)
	for (const g of parts) g.dispose()
	return whole
}

// Turned on the wheel from [how wide, how high], bottom first, then pushed about by `shape(point, phi)`.
function turned(profile, rows, around, shape) {
	const line = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)))
	const points = []
	const uv = []
	const index = []
	const row = around + 1
	const p = new THREE.Vector3()
	line.getPoints(rows).forEach(({ x, y }, i) => {
		const r = max(0.0002, x)
		for (let k = 0; k <= around; k++) {
			const phi = (k / around) * 2 * PI
			p.set(sin(phi) * r, y, cos(phi) * r)
			shape?.(p, phi)
			points.push(p.x, p.y, p.z)
			uv.push(k / around, i / rows)
			const a = i * row + k
			if (i < rows && k < around) index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
		}
	})
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	geometry.setIndex(index)
	return smooth(geometry, rows + 1, around)
}

const footRing = () =>
	turned(
		[
			[0, 0],
			[0.082, 0],
			[0.0925, 0.008],
			[0.091, 0.02],
			[0.08, 0.031],
			[0, 0.032],
		],
		12,
		32,
	)
const belly = () =>
	turned(
		[
			[0, 0.027],
			[0.072, 0.027],
			[0.096, 0.038],
			[0.11, 0.072],
			[0.1115, 0.11],
			[0.1, 0.148],
			[0.076, 0.178],
			[0.045, 0.191],
			[0, 0.193],
		],
		24,
		36,
		// A little more breast than back.
		(p) => (p.z *= p.z > 0 ? 1.04 : 0.98),
	)
// Its hem hangs in nine scallops, one of them in the middle of its back, and is fullest at the cheeks.
const lid = () =>
	turned(
		[
			[0, 0.024],
			[0.066, 0.02],
			[0.088, 0.008],
			[0.1, 0.014],
			[0.1005, 0.038],
			[0.095, 0.072],
			[0.08, 0.1],
			[0.052, 0.119],
			[0.022, 0.1255],
			[0, 0.126],
		],
		24,
		45,
		(p, phi) => {
			const hem =
				max(0, 1 - Math.abs(p.y - 0.012) / 0.03) * max(0, Math.hypot(p.x, p.z) / 0.1 - 0.6)
			const fold = Math.abs(cos(4.5 * phi + PI / 2 + PI * 4.5))
			p.y += 0.022 * hem * (0.5 - fold)
			p.x *= 1 + 0.07 * hem * (fold - 0.4)
			p.z *= 1 + 0.07 * hem * (fold - 0.4)
		},
	)

// Three stout toes to a foot, spread on the ring.
const foot = () =>
	merged(
		[-0.42, 0, 0.42].map((turn, i) =>
			skin(
				through(
					[
						{ z: -0.02, y: 0.014, w: 0.008, up: 0.008 },
						{ z: 0, y: 0.017, w: 0.014, up: 0.014 },
						{ z: 0.026, y: 0.0135, w: 0.0115, up: 0.0115 },
						{ z: 0.042, y: 0.0125, w: 0.0125, up: 0.012 },
						{ z: 0.052, y: 0.01, w: 0.0085, up: 0.0075 },
						{ z: 0.056, y: 0.009, w: 0.0005, up: 0.0005 },
					],
					12,
				),
				10,
			)
				.scale(1, 1, i === 1 ? 1.08 : 0.94)
				.rotateY(turn),
		),
	)

// A flat petal out along z, `wide` at its fullest.
const petal = (long, wide, thick) =>
	skin(
		through(
			[
				[0, 0.5],
				[0.3, 0.85],
				[0.62, 1],
				[0.86, 0.74],
				[0.97, 0.36],
				[1, 0.02],
			].map(([k, w]) => ({
				z: long * k,
				y: -0.012 * k * k,
				w: (wide / 2) * w,
				up: thick * (k === 1 ? 0.05 : 0.4 + 0.6 * w),
			})),
			12,
		),
		12,
	)
const tail = () =>
	merged(
		[-0.5, 0.5, 0].map((turn, i) =>
			petal(i === 2 ? 0.078 : 0.066, 0.042, 0.0065)
				.rotateY(PI + turn)
				.translate(0, 0.004 * (i === 2), 0),
		),
	)

// From the shoulder at 0 down along -y: a broad blade, fuller behind, its tip turned out a little.
const flipper = (side) =>
	skin(
		through(
			[
				{ z: -0.014, x: 0.002, y: 0, w: 0.004, up: 0.01 },
				{ z: 0, x: 0.006, y: 0, w: 0.013, up: 0.023 },
				{ z: 0.034, x: 0.014, y: 0, w: 0.0175, up: 0.031, down: 0.032 },
				{ z: 0.068, x: 0.021, y: -0.002, w: 0.0165, up: 0.029, down: 0.034 },
				{ z: 0.094, x: 0.028, y: -0.006, w: 0.0115, up: 0.016, down: 0.022 },
				{ z: 0.109, x: 0.034, y: -0.01, w: 0.0055, up: 0.006, down: 0.009 },
				{ z: 0.114, x: 0.036, y: -0.011, w: 0.0004, up: 0.0004 },
			].map((s) => ({ ...s, x: s.x * side })),
			20,
		),
		16,
	).rotateX(PI / 2)
// The short jade cap it grows out of.
const cap = (side) =>
	skin(
		through(
			[
				{ z: -0.018, x: 0.002, y: 0, w: 0.002, up: 0.008 },
				{ z: -0.01, x: 0.006, y: 0, w: 0.014, up: 0.021 },
				{ z: 0.004, x: 0.01, y: 0, w: 0.0175, up: 0.029 },
				{ z: 0.017, x: 0.012, y: 0, w: 0.0165, up: 0.027 },
				{ z: 0.027, x: 0.014, y: 0, w: 0.012, up: 0.017 },
				{ z: 0.031, x: 0.015, y: 0, w: 0.003, up: 0.003 },
			].map((s) => ({ ...s, x: s.x * side })),
			16,
		),
		16,
	).rotateX(PI / 2)

const bill = () =>
	skin(
		through(
			[
				{ z: 0.074, y: 0.043, w: 0.029, up: 0.02, down: 0.017 },
				{ z: 0.1, y: 0.044, w: 0.0265, up: 0.0185, down: 0.014 },
				{ z: 0.126, y: 0.0415, w: 0.0185, up: 0.0145, down: 0.0105, tip: -0.2 },
				{ z: 0.147, y: 0.033, w: 0.0105, up: 0.0095, down: 0.007, tip: -0.7 },
				{ z: 0.156, y: 0.021, w: 0.0045, up: 0.0045, tip: -1.2 },
				{ z: 0.157, y: 0.012, w: 0.0004, up: 0.0004, tip: -1.5 },
			],
			18,
		),
		18,
	)

// One strip from temple to temple, bent round the head: a point over the beak, and ends that sweep up and out.
const browShape = () =>
	skin(
		through(
			[
				{ z: 0.108, y: 0.024, x: 0.056, w: 0.0004, up: 0.0004 },
				{ z: 0.094, y: 0.013, x: 0.043, w: 0.009, up: 0.01 },
				{ z: 0.068, y: 0.004, x: 0.024, w: 0.0165, up: 0.0165, down: 0.015 },
				{ z: 0.034, y: 0.001, x: 0.006, w: 0.019, up: 0.0185, down: 0.0165 },
				{ z: 0, y: -0.002, x: 0, w: 0.0195, up: 0.016, down: 0.021 },
				{ z: -0.034, y: 0.001, x: 0.006, w: 0.019, up: 0.0185, down: 0.0165 },
				{ z: -0.068, y: 0.004, x: 0.024, w: 0.0165, up: 0.0165, down: 0.015 },
				{ z: -0.094, y: 0.013, x: 0.043, w: 0.009, up: 0.01 },
				{ z: -0.108, y: 0.024, x: 0.056, w: 0.0004, up: 0.0004 },
			].reverse(),
			37,
		),
		14,
	).rotateY(PI / 2)

export function twinFigure() {
	const { own, part, glazed, dispose } = glazedParts()
	const printed = (role, print, flat) => own(makeStyleMaterial(role, { print, flat }))
	const wet = printed('ink', WET, true)
	const add = (geometry, material, parent, x = 0, y = 0, z = 0) => {
		const mesh = new THREE.Mesh(own(geometry), material)
		mesh.position.set(x, y, z)
		parent.add(mesh)
		return mesh
	}

	const root = new THREE.Group()
	root.name = 'mirror-twin'
	const shadow = part(new THREE.CircleGeometry(0.1, 24), 'courtShade', root, 0, 0.004, 0, true)
	shadow.rotation.x = -PI / 2

	const body = new THREE.Group()
	root.add(body)
	part(footRing(), 'driftwood', body)
	for (const side of sides) add(foot(), wet, body, side * 0.046, 0, 0.066).rotation.y = side * 0.16
	glazed(fired(belly()), 'jade', body)
	add(tail(), wet, body, 0, 0.066, -0.088).rotation.x = -0.25

	const head = new THREE.Group()
	head.position.y = NECK
	body.add(head)
	glazed(fired(lid()), 'porcelain', head, 0, 0, 0, 'cream')
	add(bill(), printed('terracotta', BEAK), head)
	const eyes = sides.map((side) => {
		const socket = new THREE.Group()
		socket.position.set(side * 0.046, 0.068, 0.083)
		socket.rotation.y = side * 0.4
		head.add(socket)
		part(new THREE.TorusGeometry(0.0315, 0.0045, 10, 32), 'cream', socket)
		const eye = part(
			new THREE.SphereGeometry(0.03, 28, 16).scale(1, 1, 0.45),
			'ink',
			socket,
			0,
			0,
			0,
			true,
		)
		part(
			new THREE.SphereGeometry(0.0088, 12, 8).scale(1, 1, 0.4),
			'cream',
			eye,
			0.009,
			0.011,
			0.0115,
			true,
		)
		return eye
	})
	const brow = add(browShape(), wet, head, 0, BROW, 0.078)
	brow.rotation.x = -0.4
	const blade = printed('ink', FLIPPER, true)
	const arms = sides.map((side) => {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.106, 0.15, 0)
		body.add(shoulder)
		add(flipper(side), blade, shoulder)
		glazed(fired(cap(side)), 'jade', shoulder)
		return shoulder
	})

	return {
		root,
		draw(p) {
			root.rotation.y = p.body
			body.position.y = p.hop
			body.rotation.x = p.lean
			body.scale.set(1 + p.squash * 0.5, 1 - p.squash, 1 + p.squash * 0.5)
			head.position.y = NECK - p.tuck
			head.rotation.set(p.nod, p.head, p.tilt, 'YXZ')
			eyes[0].scale.y = p.blink * p.wink
			eyes[1].scale.y = p.blink
			brow.position.y = BROW - p.brow * 0.02
			brow.rotation.z = p.brow * 0.1
			arms[0].rotation.z = -p.armL
			arms[1].rotation.z = p.armR
		},
		dispose,
	}
}
