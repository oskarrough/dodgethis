import * as THREE from 'three'

// How a jar is thrown on the wheel: one smooth wall through the outline in measures.js, broken into
// staves along ragged seams, with real clay inside them. Nothing here decides what a ball can hit.
const { sin, cos, min, max, abs, ceil, hypot, atan2 } = Math
const WALL = 0.055 // how thick the clay is where it breaks

// A smooth outline through `points` ([radius, height]), with more rings where it turns.
export function thrown(points, { turn = 0.33, step = 0.16, floor = -Infinity } = {}) {
	const curve = new THREE.CatmullRomCurve3(
		points.map(([r, y]) => new THREE.Vector3(r, y, 0)),
		false,
		'centripetal',
	)
	const spans = points.length - 1
	const out = []
	for (let i = 0; i < spans; i++) {
		const bend = curve.getTangent(i / spans).angleTo(curve.getTangent((i + 1) / spans))
		const long = hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1])
		const rings = max(1, ceil(bend / turn), ceil(long / step))
		for (let k = 0; k < rings; k++) out.push(curve.getPoint((i + k / rings) / spans))
	}
	out.push(curve.getPoint(1))
	// The curve may not dip through the floor or cross the middle of the wheel.
	return out.map(({ x, y }) => new THREE.Vector2(max(0, x), max(floor, y)))
}

// Where the clay will part. Both staves at a seam follow the same teeth, so a whole pot stays closed.
const saw = (x) => 4 * abs(x - Math.floor(x) - 0.5) - 1
const tooth = (seam, y) => 0.034 * saw(2.3 * y + 0.37 * seam) + 0.016 * saw(6.1 * y + 0.71 * seam)
function angleAt({ i, staves }, u, y) {
	const span = (2 * Math.PI) / staves
	const ragged = tooth(i, y) * (1 - u) ** 6 + tooth((i + 1) % staves, y) * u ** 6
	return (i - 0.5 + u) * span + ragged
}

// Each ring's way out of the clay, in the plane of the outline.
const outward = (body) =>
	body.map((_, j) => {
		const a = body[max(0, j - 1)]
		const b = body[min(body.length - 1, j + 1)]
		return new THREE.Vector2(b.y - a.y, a.x - b.x).normalize()
	})

// The outside of stave `i`, `columns` wide. Vertices run up the wall, one column after another.
export function staveOutside(body, columns, stave) {
	const normals = outward(body)
	const position = []
	const normal = []
	const index = []
	const rows = body.length
	for (let c = 0; c <= columns; c++)
		for (let j = 0; j < rows; j++) {
			const a = angleAt(stave, c / columns, body[j].y)
			const { x: n, y: rise } = normals[j]
			position.push(sin(a) * body[j].x, body[j].y, cos(a) * body[j].x)
			normal.push(sin(a) * n, rise, cos(a) * n)
			if (c === columns || j === rows - 1) continue
			const k = c * rows + j
			index.push(k, k + rows, k + 1, k + rows + 1, k + 1, k + rows)
		}
	const geometry = new THREE.BufferGeometry()
	geometry.setIndex(index)
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
	return geometry
}

// The wall's inner face, ring for ring. A lip that is rolled over (above `lip`) is solid.
export function innerWall(body, lip = Infinity) {
	const normals = outward(body)
	let held
	return body.map((p, j) => {
		if (held) return held
		const inner = p.clone().addScaledVector(normals[j], -WALL)
		inner.set(max(0, inner.x), max(0, inner.y))
		if (p.y >= lip) held = inner
		return inner
	})
}

// What you see once it is broken: the bare inside and the raw edges round it.
export function staveInside(body, inner, columns, stave) {
	const position = []
	const index = []
	const rows = body.length
	const put = (p, u, y) => {
		const a = angleAt(stave, u, y)
		return position.push(sin(a) * p.x, p.y, cos(a) * p.x) / 3 - 1
	}
	const quad = (a, b, c, d) => index.push(a, b, c, c, b, d)
	for (let c = 0; c <= columns; c++)
		for (let j = 0; j < rows; j++) {
			const k = put(inner[j], c / columns, body[j].y)
			if (c < columns && j < rows - 1) quad(k, k + 1, k + rows, k + rows + 1)
		}
	for (const u of [0, 1])
		for (let j = 0; j < rows; j++) {
			const out = put(body[j], u, body[j].y)
			const into = put(inner[j], u, body[j].y)
			if (j === rows - 1) continue
			if (u) quad(out, into, out + 2, into + 2)
			else quad(into, out, into + 2, out + 2)
		}
	for (let c = 0; c <= columns; c++) {
		const out = put(body.at(-1), c / columns, body.at(-1).y)
		const into = put(inner.at(-1), c / columns, body.at(-1).y)
		if (c < columns) quad(out, out + 2, into, into + 2)
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setIndex(index)
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.computeVertexNormals()
	return geometry
}

// Pull a spout out of the shoulder. An oval is opened in the wall between two heights and two columns,
// and the clay runs from its edge, along its own slope, to the end of the spout. `frame` stands at that
// end, with y along the spout and z on its lower side.
export function pullSpout(surface, body, { from, to, low, high, radius, frame, rings = 9 }) {
	const rows = body.length
	const r0 = body.findIndex((p) => p.y >= low)
	const r1 = body.findIndex((p) => p.y >= high)
	const index = []
	const old = surface.index.array
	for (let i = 0; i < old.length; i += 6) {
		const c = Math.floor(old[i] / rows)
		const j = old[i] % rows
		if (c < from || c >= to || j < r0 || j >= r1) index.push(...old.slice(i, i + 6))
	}

	// Round the edge of the gap, from the middle of the bottom by way of the right.
	const middle = Math.round((from + to) / 2)
	const loop = []
	for (let c = middle; c < to; c++) loop.push([c, r0])
	for (let j = r0; j < r1; j++) loop.push([to, j])
	for (let c = to; c > from; c--) loop.push([c, r1])
	for (let j = r1; j > r0; j--) loop.push([from, j])
	for (let c = from; c < middle; c++) loop.push([c, r0])

	// How far up the wall each ring is, along the clay.
	const along = [0]
	for (let j = 1; j < rows; j++) along.push(along[j - 1] + body[j].distanceTo(body[j - 1]))
	const normals = outward(body)
	const wallAt = (s) => {
		let j = r0
		while (j < r1 - 1 && along[j + 1] < s) j++
		const k = (s - along[j]) / (along[j + 1] - along[j])
		return {
			p: body[j].clone().lerp(body[j + 1], k),
			n: normals[j]
				.clone()
				.lerp(normals[j + 1], k)
				.normalize(),
		}
	}
	const { position, normal } = surface.attributes
	const angleOf = (c) => {
		const k = c * rows + r0
		return atan2(position.getX(k), position.getZ(k))
	}
	const [left, right] = [angleOf(from), angleOf(to)]
	const halfway = (along[r0] + along[r1]) / 2
	const place = (a, s) => {
		const { p, n } = wallAt(s)
		return {
			at: new THREE.Vector3(sin(a) * p.x, p.y, cos(a) * p.x),
			n: new THREE.Vector3(sin(a) * n.x, n.y, cos(a) * n.x),
		}
	}
	const centre = place((left + right) / 2, halfway).at
	const paths = loop.map(([c, j]) => {
		const across = (2 * (c - from)) / (to - from) - 1
		const up = (along[j] - halfway) / (along[r1] - halfway)
		const far = hypot(across, up)
		const { at, n } = place(
			(left + right) / 2 + ((across / far) * (right - left)) / 2,
			halfway + (up / far) * (along[r1] - halfway),
		)
		const k = c * rows + j
		position.setXYZ(k, at.x, at.y, at.z)
		normal.setXYZ(k, n.x, n.y, n.z)
		const round = atan2(across, -up)
		const end = (r, y) => new THREE.Vector3(sin(round) * r, y, cos(round) * r).applyMatrix4(frame)
		const slope = centre.clone().sub(at).projectOnPlane(n).multiplyScalar(0.42)
		return new THREE.CubicBezierCurve3(
			at,
			slope.add(at),
			end(radius - 0.004, -0.2),
			end(radius - 0.008, -0.01),
		)
	})
	const points = Array.from(position.array)
	let previous = loop.map(([c, j]) => c * rows + j)
	for (let step = 1; step <= rings; step++) {
		const ring = paths.map((path) => points.push(...path.getPoint(step / rings).toArray()) / 3 - 1)
		for (let i = 0; i < ring.length; i++) {
			const j = (i + 1) % ring.length
			index.push(previous[i], previous[j], ring[i], ring[i], previous[j], ring[j])
		}
		previous = ring
	}
	surface.setIndex(index)
	surface.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
	surface.deleteAttribute('normal')
	surface.computeVertexNormals()
	// Keep the turned normals everywhere but the newly drawn clay.
	surface.attributes.normal.array.set(normal.array)
}
