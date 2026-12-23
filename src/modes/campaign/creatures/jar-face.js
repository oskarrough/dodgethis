import * as THREE from 'three'
import { clamp } from './motion.js'

// A face painted on fired clay: two eyes with lids and cheeks, under a brow of one stroke. Every mark is
// drawn on the pot's own facets, so it can slide about without sinking into the clay or leaving it.
// `body` is the pot's lathe profile, `first` and `facet` the angles of its front stave, `y` the height of
// the eyes and `size` the scale of everything on it.
const { sin, cos, min, max, abs, PI } = Math
const { lerp, mapLinear } = THREE.MathUtils
const COLUMNS = 14
const ROWS = 3

export function jarFace(parent, { body, first, facet, y: home, size, add, ink, eye }) {
	function radiusAt(y) {
		const i = max(
			1,
			body.findIndex((p) => p.y >= y),
		)
		const a = body[i - 1],
			b = body[i]
		return mapLinear(y, a.y, b.y, a.x, b.x)
	}
	// The shoulder falls away above the face. A lifted brow stands off it, or you would lose it from below.
	const least = 0.9 * radiusAt(home)

	// A patch of paint. `outline(u)` gives [across, bottom, top] for u from -1 to 1.
	function paint(material, proud) {
		const geometry = new THREE.PlaneGeometry(1, 1, COLUMNS, ROWS)
		const { position, normal } = geometry.attributes
		const mesh = add(geometry, material, parent)
		mesh.frustumCulled = false
		return (outline) => {
			for (let i = 0; i <= COLUMNS; i++) {
				const [across, bottom, top] = outline(sin((i / COLUMNS - 0.5) * PI))
				for (let j = 0; j <= ROWS; j++) {
					const y = home + lerp(top, bottom, j / ROWS)
					const r = max(least, radiusAt(y))
					const a = across / r
					const off = ((((a - first) % facet) + facet) % facet) - facet / 2
					const out = (r * cos(facet / 2)) / cos(off) + proud
					const k = j * (COLUMNS + 1) + i
					position.setXYZ(k, sin(a) * out, y, cos(a) * out)
					normal.setXYZ(k, sin(a), 0, cos(a))
				}
			}
			position.needsUpdate = normal.needsUpdate = true
			geometry.boundingSphere = geometry.boundingBox = null
			mesh.visible = true
			return mesh
		}
	}

	const eyes = [-1, 1].map((side) => ({
		side,
		rim: paint(ink, 0.018),
		white: paint(eye, 0.03),
		pupil: paint(ink, 0.042),
		glint: paint(eye, 0.054),
	}))
	const brows = [-1, 1].map((side) => ({ side, stroke: paint(ink, 0.06) }))

	return function look({
		bow = 0,
		brow = 0,
		bend = 0,
		cock = 0,
		open = 1,
		lid = 0,
		cheek = 0,
		wink = 0,
		pupil = 0,
		x = 0,
		y = 0,
	}) {
		for (const { side, rim, white, pupil: dot, glint } of eyes) {
			const tall = side < 0 ? lerp(open, 0.14, wink) : open
			const wide = clamp(tall - 1, 0, 2.4)
			const w = size * (0.13 + 0.036 * wide)
			const h = size * (0.046 * min(1, tall) + 0.073 * max(0, tall - 1))
			const middle = { x: side * size * 0.29 + size * 0.03 * x, y: size * 0.02 * y - bow }
			const round = (u) => max(0, 1 - abs(u) ** 2.5) ** 0.45
			// The upper lid slopes with the brow. The cheek rises in the middle, which is what a smile does.
			const over = (u) =>
				min(h * round(u), h * (1 - 2 * lid - 0.55 * abs(bend)) - 1.1 * bend * side * u * w)
			const under = (u) => max(-h * round(u), h * (-1 + 2 * cheek * (1 - 0.75 * u * u)))
			// Where the two meet the eye is shut, and only its line is left.
			const span = (u) => {
				const top = over(u),
					bottom = under(u)
				return top > bottom ? [bottom, top] : [(top + bottom) / 2, (top + bottom) / 2]
			}
			const edge = size * 0.034
			rim((u) => {
				const [bottom, top] = span(u)
				const line = edge * (1 - u ** 8) ** 0.5
				return [middle.x + u * (w + edge), middle.y + bottom - 0.7 * line, middle.y + top + line]
			})
			white((u) => {
				const [bottom, top] = span(u)
				return [middle.x + u * w, middle.y + bottom, middle.y + top]
			})
			const r = size * 0.1 * pupil * min(1, wide * 1.4)
			const at = { x: x * max(0, w - 0.75 * r) * 0.72, y: y * max(0, h - 0.6 * r) * 0.75 }
			const disc = (centre, radius) => (u) => {
				const across = clamp(centre.x + u * radius, -w, w)
				const [bottom, top] = span(across / w)
				const half = radius * max(0, 1 - u * u) ** 0.5
				const low = clamp(centre.y - half, bottom, top)
				return [
					middle.x + across,
					middle.y + low,
					middle.y + max(low, clamp(centre.y + half, bottom, top)),
				]
			}
			const seen = r > 0.004
			dot(disc(at, r)).visible = seen
			glint(disc({ x: at.x + 0.34 * r, y: at.y + 0.38 * r }, 0.3 * r)).visible = seen
		}
		for (const { side, stroke } of brows) {
			// `cock` lifts the far end of one side and leaves the other where it was.
			const lift = side > 0 ? cock : 0
			const length = size * 0.52
			stroke((u) => {
				const k = (u + 1) / 2
				const along = side > 0 ? k : 1 - k
				const middle =
					size * 0.2 +
					0.9 * brow +
					size * (0.2 * bend - along * 0.5 * Math.tan(bend)) +
					size * lift * (0.3 * along + 0.1 * sin(PI * along)) -
					bow
				const thick = size * (0.066 - 0.024 * along ** 3)
				return [side * (along * length - 0.012), middle - thick, middle + thick]
			})
		}
	}
}
