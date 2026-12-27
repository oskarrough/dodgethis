import * as THREE from 'three'
import { clamp } from './motion.js'

// A face cut from flat cream and laid on fired clay: two eyes under a brow of one bar. Every edge is
// straight and every corner hard, as a knife would leave them. The pieces follow the pot's own facets,
// so they can slide about without sinking into the clay or leaving it.
// `body` is the pot's lathe profile, `first` and `facet` the angles of its front stave, `y` the height of
// the eyes and `size` the scale of everything on it.
const { sin, cos, min, max, abs } = Math
const { lerp, mapLinear } = THREE.MathUtils
const COLUMNS = 14
const ROWS = 3

export function jarFace(
	parent,
	{ body, first, facet, y: home, size, add, ink, eye, browed = true },
) {
	function radiusAt(y) {
		// A lifted brow can pass the top of a low head.
		const above = body.findIndex((p) => p.y >= y)
		const i = above < 0 ? body.length - 1 : max(1, above)
		const a = body[i - 1],
			b = body[i]
		return mapLinear(y, a.y, b.y, a.x, b.x)
	}
	// The shoulder falls away above the face. A lifted brow stands off it, or you would lose it from below.
	const least = 0.9 * radiusAt(home)

	// One piece. `outline(u)` gives [across, bottom, top] for u from -1 to 1.
	function paint(material, proud) {
		const geometry = new THREE.PlaneGeometry(1, 1, COLUMNS, ROWS)
		const { position, normal } = geometry.attributes
		const mesh = add(geometry, material, parent)
		mesh.frustumCulled = false
		return (outline) => {
			for (let i = 0; i <= COLUMNS; i++) {
				const [across, bottom, top] = outline((2 * i) / COLUMNS - 1)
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
		white: paint(eye, 0.03),
		pupil: paint(ink, 0.042),
	}))
	const brows = (browed ? [-1, 1] : []).map((side) => ({ side, stroke: paint(ink, 0.06) }))

	const pupilShown = (side, open, wink, pupil) => {
		const tall = lerp(open, 0.14, max(0, -side * wink))
		const wide = clamp(tall - 1, 0, 2.4)
		return size * 0.06 * pupil * min(1, wide * 1.4) > 0.004
	}

	let last = null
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
		const shownL = pupilShown(-1, open, wink, pupil)
		const shownR = pupilShown(1, open, wink, pupil)
		if (
			last &&
			last[11] === shownL &&
			last[12] === shownR &&
			abs(last[0] - bow) < 1e-4 &&
			abs(last[1] - brow) < 1e-4 &&
			abs(last[2] - bend) < 1e-4 &&
			abs(last[3] - cock) < 1e-4 &&
			abs(last[4] - open) < 1e-4 &&
			abs(last[5] - lid) < 1e-4 &&
			abs(last[6] - cheek) < 1e-4 &&
			abs(last[7] - wink) < 1e-4 &&
			abs(last[8] - pupil) < 1e-4 &&
			abs(last[9] - x) < 1e-4 &&
			abs(last[10] - y) < 1e-4
		)
			return
		last = [bow, brow, bend, cock, open, lid, cheek, wink, pupil, x, y, shownL, shownR]
		for (const { side, white, pupil: dot } of eyes) {
			const tall = lerp(open, 0.14, max(0, -side * wink))
			const wide = clamp(tall - 1, 0, 2.4)
			const w = size * (0.08 + 0.085 * min(1, wide) + 0.012 * wide)
			const h = size * (0.045 * min(1, tall) + 0.066 * max(0, tall - 1))
			const middle = { x: side * size * 0.29 + size * 0.03 * x, y: size * 0.02 * y - bow }
			// The upper lid is one cut that slopes with the brow. A smile cuts the eye to a gable.
			const over = (u) =>
				h * min(1, 1 - 2 * lid - 0.55 * abs(bend)) -
				1.1 * max(0, bend * side * u + abs(bend) * lid) * w -
				2 * h * cheek * cheek * abs(u)
			const under = (u) => h * (-1 + 2 * cheek * cheek * (1 - 0.8 * abs(u)))
			// Shut, there is still a sliver of it left.
			const sliver = size * 0.017
			const span = (u) => {
				const top = over(u),
					bottom = under(u)
				const centre = (top + bottom) / 2
				return top - bottom > 2 * sliver ? [bottom, top] : [centre - sliver, centre + sliver]
			}
			white((u) => {
				const [bottom, top] = span(u)
				return [middle.x + u * w, middle.y + bottom, middle.y + top]
			})
			const r = size * 0.06 * pupil * min(1, wide * 1.4)
			const at = { x: x * max(0, w - r), y: y * max(0, h - r) }
			dot((u) => {
				const across = clamp(at.x + u * r, -w, w)
				const [bottom, top] = span(across / w)
				const low = clamp(at.y - r, bottom, top)
				return [
					middle.x + across,
					middle.y + low,
					middle.y + max(low, clamp(at.y + r, bottom, top)),
				]
			}).visible = r > 0.004
		}
		for (const { side, stroke } of brows) {
			// `cock` lifts the far end of one side and leaves the other where it was. Below nothing it is
			// the other side's turn, and so it is with `wink`.
			const lift = max(0, side * cock)
			const length = size * 0.52
			stroke((u) => {
				const k = (u + 1) / 2
				const along = side > 0 ? k : 1 - k
				const middle =
					size * 0.2 +
					0.9 * brow +
					size * (0.2 * bend - along * 0.5 * Math.tan(bend)) +
					size * lift * 0.36 * along -
					bow
				const thick = size * 0.074
				// The far end is chipped off at a slant.
				const chip = size * 0.06 * max(0, 7 * along - 6)
				return [side * (along * length - 0.012), middle - thick, middle + thick - chip]
			})
		}
	}
}
