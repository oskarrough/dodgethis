import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'
import { jarFigure } from '../creatures/jar-figure.js'
import { easeOver } from '../creatures/motion.js'

// What you see of the Wheel's home from the path: the pot's outline and paint, and who is in it.
export const tall = 3.6

// Height, the middle of the wall, and how much of its thickness is left there.
const outline = new THREE.CatmullRomCurve3(
	[
		[0, 1.5, 1],
		[0.5, 1.71, 1],
		[1.1, 1.8, 1],
		[1.8, 1.7, 1],
		[2.3, 1.43, 0.9],
		[2.75, 1.13, 0.65],
		[3.05, 1.06, 0.6],
		[3.25, 1.13, 0.8],
		[3.42, 1.25, 1],
		[tall, 1.22, 0.6],
	].map((p) => new THREE.Vector3(...p)),
).getPoints(90)

function wallAt(h) {
	const i = Math.max(
		1,
		outline.findIndex((p) => p.x >= h),
	)
	const a = outline[i - 1],
		b = outline[i]
	const u = THREE.MathUtils.clamp((h - a.x) / (b.x - a.x), 0, 1)
	return { middle: a.y + (b.y - a.y) * u, thick: a.z + (b.z - a.z) * u }
}

// Bend a straight wall of the Wheel to the pot's outline. Every bearing stays where it was, so the
// doorway and the windows do too. `uv` is turns round the pot and metres up it, or -1 on the inside.
export function throwPot(geometry, { from, to }, ring) {
	const { position, uv } = geometry.attributes
	const middle = ((from + to) / 2) * (Math.PI / 180)
	for (let i = 0; i < position.count; i++) {
		const x = position.getX(i),
			h = position.getY(i),
			z = position.getZ(i)
		const r = Math.hypot(x, z)
		const wall = wallAt(h)
		const k = (wall.middle + (r - ring) * wall.thick) / r
		position.setXYZ(i, x * k, h, z * k)
		const off = Math.atan2(x, z) - middle
		const bearing = middle + Math.atan2(Math.sin(off), Math.cos(off))
		uv.setXY(i, bearing / (2 * Math.PI), r < ring - 0.02 ? -1 : h)
	}
	const thrown = toCreasedNormals(geometry, 0.7)
	// The cut edges between inside and outside are bare clay, or the bands would smear across them.
	const paint = thrown.attributes.uv
	for (let i = 0; i < paint.count; i += 3) {
		const inside = [0, 1, 2].filter((k) => paint.getY(i + k) < 0).length
		if (inside % 3) for (let k = 0; k < 3; k++) paint.setY(i + k, 1.5)
	}
	return thrown
}

// A broad band of zigzag over the windows, where nothing interrupts it, and plain lines beside it.
const glsl = /* glsl */ `
uniform vec4 uRoles; // clay, band, figure, inside
float printId(vec2 uv) {
	float h = uv.y;
	if (h < 0.0) return uRoles.w;
	if (abs(h - 0.5) < 0.07 || abs(h - 2.96) < 0.06) return uRoles.y;
	if (h < 2.0 || h > 2.56) return uRoles.x;
	if (h < 2.06 || h > 2.5) return uRoles.z;
	float tooth = abs(fract(uv.x * 12.0) - 0.5) * 2.0;
	return h - 2.08 < tooth * 0.4 ? uRoles.z : uRoles.y;
}`
export const paintedClay = (...roles) =>
	makeStyleMaterial(roles[0], {
		print: { glsl, uniforms: { uRoles: { value: new THREE.Vector4(...roles.map(styleId)) } } },
	})

// One of the jars waits in the pot, and every so often she jumps to see who is on the path.
const leap = { every: 4.6, crouch: 0.35, air: 1.8, rise: 4.1 }
const size = 0.55
export const crown = 2 * size // the top of her head, standing

export function lodger(parent, { x, z }) {
	const figure = jarFigure('tinaja')
	figure.fracture.visible = false
	figure.root.position.set(x, 0, z)
	parent.add(figure.root)
	let clock = 0
	return {
		// How high she is off the wheel.
		draw(dt, player, home) {
			figure.root.visible = home
			if (!home) return 0
			clock = (clock + dt) % leap.every
			const up = (clock - leap.crouch) / leap.air
			const y = up > 0 && up < 1 ? 4 * leap.rise * up * (1 - up) : 0
			const down = clock - leap.crouch - leap.air
			const squash =
				0.22 * easeOver(clock, 0, leap.crouch) * (1 - easeOver(up, 0, 0.08)) +
				(down > 0 ? 0.2 * (1 - easeOver(down, 0, 0.4)) : 0)
			figure.root.position.y = y
			figure.root.rotation.y = Math.atan2(player.x - x, player.z - z)
			figure.root.scale.set(size * (1 + squash / 2), size * (1 - squash), size * (1 + squash / 2))
			return y
		},
		dispose: figure.dispose,
	}
}
