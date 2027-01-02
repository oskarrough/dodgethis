// Watches every creature in Studio move and names what a player would feel is wrong: a body that jumps
// between two frames, one that stands like a photograph, and a blow that hardly announces itself.
// `bun run motion snapper-hunt turn [now]` prints one movement and draws it as a strip of
// black shapes, from where you would stand, in runs/motion/. See .agents/skills/creature/SKILL.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import * as THREE from 'three'
import { FORWARD_LAYER } from '../src/core/stylepass.js'

// What was wrong when the check was made. Only ever take lines away: mend the creature and the check
// asks you to delete its line. A new creature gets none.
const known = new Set(
	readFileSync(`${import.meta.dir}/motion-faults.txt`, 'utf8')
		.split('\n')
		.filter(Boolean),
)

// The figures draw a few of their prints on a canvas, which nobody here will look at.
const blank = () =>
	new Proxy(function () {}, {
		get: (_, k) =>
			k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 << 20) : blank(),
		apply: blank,
		set: () => true,
	})
globalThis.document ??= {
	createElement: () => ({
		width: 1,
		height: 1,
		style: {},
		getContext: blank,
		addEventListener() {},
	}),
}
globalThis.Path2D ??= class {
	moveTo() {}
	lineTo() {}
	closePath() {}
}
const quiet = console.warn
console.warn = () => {}
const { collectSubjects } = await import('../src/studio-units/subjects.js')
const modules = {}
for (const path of new Bun.Glob('src/studio-units/subjects/*.js').scanSync())
	modules[path] = await import(`../${path}`)
const subjects = collectSubjects(modules)

const FRAME = 1 / 60
const JUMP = 0.08 // of its height, in one frame, when the frames beside it are three times calmer
const STILL = 1.5 // seconds that a living creature may hold a pose
const SWAY = 0.004 // of its height, which is as little as a breath may be
const WARNS = 0.3 // share of its outline that a wind-up must change before the blow
const over = new Set(['break', 'fall', 'pop']) // beaten, he may lie still

const v = new THREE.Vector3()
const m = new THREE.Matrix4()
const everyday = new THREE.Layers()

// The creature's own solid parts. What lies loose on the stage is the floor or the ball. A body that is
// blended only to sink into water says so with `userData.solid`.
function parts(stage) {
	const found = []
	const painted = []
	function walk(o) {
		if (!o.visible) return
		const material = [o.material].flat()[0]
		if (
			o.isMesh &&
			o.parent !== stage &&
			material.side !== THREE.BackSide &&
			(!material.transparent || o.userData.solid)
		) {
			if (o.layers.test(everyday)) found.push(o)
			else if (o.layers.isEnabled(FORWARD_LAYER)) painted.push(o)
		}
		o.children.forEach(walk)
	}
	stage.updateMatrixWorld(true)
	walk(stage)
	// A figure painted entirely in vertex colours, like the Lamp Moth, has no opaque pass.
	return found.length ? found : painted
}

function points(mesh, few = Infinity) {
	const n = mesh.geometry.attributes.position.count
	const step = Math.max(1, Math.ceil(n / few))
	const copies = mesh.isInstancedMesh ? mesh.count : 1
	const out = new Float32Array(Math.ceil(n / step) * 3 * copies)
	let k = 0
	for (let c = 0; c < copies; c++) {
		m.copy(mesh.matrixWorld)
		if (mesh.isInstancedMesh) {
			mesh.getMatrixAt(c, m)
			m.premultiply(mesh.matrixWorld)
		}
		for (let i = 0; i < n; i += step, k += 3)
			mesh.getVertexPosition(i, v).applyMatrix4(m).toArray(out, k)
	}
	return out
}

function sit(subject, take = subject.takes?.at(-1).id) {
	const stage = new THREE.Group()
	const sitter = subject.build(stage)
	return {
		stage,
		draw: (t, action) => sitter.draw(t, action, take),
		dispose: () => sitter.dispose(),
	}
}

// How far the body moves in each frame, and the longest it holds one pose. Nine tenths of it must stay
// under a distance, so a blink is no sign of life but a slow breath is.
function steps({ stage, draw }, clip, tall) {
	const frames = []
	for (let f = 0; f <= Math.round(clip.end * 60); f++) {
		draw(f * FRAME, clip.id)
		frames.push(new Map(parts(stage).map((mesh) => [mesh, points(mesh, 8)])))
	}
	// What never stirs while something else does is scenery.
	const first = new Map()
	const alive = new Set()
	for (const frame of frames)
		for (const [mesh, p] of frame) {
			if (!first.has(mesh)) first.set(mesh, p)
			else if (!alive.has(mesh) && first.get(mesh).some((x, i) => Math.abs(x - p[i]) > 1e-4))
				alive.add(mesh)
		}
	if (alive.size)
		for (const frame of frames)
			for (const mesh of frame.keys()) if (!alive.has(mesh)) frame.delete(mesh)
	const moved = []
	let since = 0
	let still = 0
	for (let f = 1; f < frames.length; f++) {
		moved.push(apart(frames[f - 1], frames[f]))
		// Out of sight he may do as he likes.
		if (!frames[f].size || apart(frames[since], frames[f]) > SWAY * tall) since = f
		still = Math.max(still, (f - since) * FRAME)
	}
	return { moved, still }
}
function apart(was, now) {
	const far = []
	for (const [mesh, p] of now) {
		const q = was.get(mesh)
		if (q?.length === p.length)
			for (let i = 0; i < p.length; i += 3)
				far.push(Math.hypot(p[i] - q[i], p[i + 1] - q[i + 1], p[i + 2] - q[i + 2]))
	}
	return far.sort((a, b) => a - b)[Math.floor(far.length * 0.9)] ?? 0
}

// Its black shape as you would see it from four paces in front.
const SIDE = 128
function shape(stage, eye) {
	const seen = new Uint8Array(SIDE * SIDE)
	for (const mesh of parts(stage)) {
		const p = points(mesh)
		const q = new Float32Array((p.length / 3) * 2)
		for (let i = 0; i < p.length / 3; i++) {
			v.fromArray(p, 3 * i).project(eye)
			q[2 * i] = ((v.x + 1) * SIDE) / 2
			q[2 * i + 1] = ((1 - v.y) * SIDE) / 2
		}
		const n = mesh.geometry.attributes.position.count
		const index = mesh.geometry.index?.array
		for (let c = 0; c < p.length / 3 / n; c++)
			for (let i = 0; i < (index?.length ?? n); i += 3) {
				const [a, b, d] = [0, 1, 2].map((j) => 2 * (c * n + (index ? index[i + j] : i + j)))
				fill(seen, q[a], q[a + 1], q[b], q[b + 1], q[d], q[d + 1])
			}
	}
	return seen
}
function fill(seen, ax, ay, bx, by, cx, cy) {
	const way = Math.sign((bx - ax) * (cy - ay) - (cx - ax) * (by - ay))
	const low = (...n) => Math.max(0, Math.floor(Math.min(...n)))
	const high = (...n) => Math.min(SIDE - 1, Math.ceil(Math.max(...n)))
	const within = (x0, y0, x1, y1, x, y) => way * ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) >= 0
	if (way)
		for (let y = low(ay, by, cy); y <= high(ay, by, cy); y++)
			for (let x = low(ax, bx, cx); x <= high(ax, bx, cx); x++)
				if (
					within(ax, ay, bx, by, x + 0.5, y + 0.5) &&
					within(bx, by, cx, cy, x + 0.5, y + 0.5) &&
					within(cx, cy, ax, ay, x + 0.5, y + 0.5)
				)
					seen[y * SIDE + x] = 1
}
// Far enough away to hold the whole of him at each of these moments.
function eyeFor({ stage, draw }, clip, times, facing = 0) {
	const box = new THREE.Box3()
	for (const t of times) {
		draw(t, clip.id)
		for (const mesh of parts(stage)) {
			const p = points(mesh, 60)
			for (let i = 0; i < p.length; i += 3) box.expandByPoint(v.fromArray(p, i))
		}
	}
	const top = box.max.y
	const wide = Math.max(top, 2 * box.max.x, -2 * box.min.x)
	const eye = new THREE.PerspectiveCamera(
		(360 / Math.PI) * Math.atan((0.62 * wide) / 4),
		1,
		0.1,
		100,
	)
	eye.position.set(5 * Math.sin(facing), 1.6, 5 * Math.cos(facing))
	eye.lookAt(0, top / 2, 0)
	eye.updateMatrixWorld()
	return eye
}
function changed(a, b) {
	const either = a.reduce((n, x, i) => n + (x | b[i]), 0)
	return either && 1 - a.reduce((n, x, i) => n + (x & b[i]), 0) / either
}

function judge(subject, clip, take) {
	const sitter = sit(subject, take)
	sitter.draw(0, clip.id)
	const tall = height(sitter.stage)
	const { moved, still } = steps(sitter, clip, tall)
	const faults = []
	// A blow that lands may throw him, but a warning ('crack') is no excuse.
	const marked = (t) =>
		clip.markers.some((k) => k.kind !== 'crack' && Math.abs(k.t - t) < 2.5 * FRAME)
	let jump = -1
	for (const [i, d] of moved.entries()) {
		const beside = Math.max(moved[i - 1] ?? 0, moved[i + 1] ?? 0)
		if (d > JUMP * tall && d > 3 * beside && !marked((i + 1) * FRAME) && !(d <= moved[jump]))
			jump = i
	}
	if (jump >= 0)
		faults.push([
			'jumps',
			`${(moved[jump] / tall).toFixed(2)} of its height in the frame at ${((jump + 1) * FRAME).toFixed(2)} s`,
		])
	if (!over.has(clip.id) && !clip.poses && still > STILL)
		faults.push(['freezes', `for ${still.toFixed(1)} s`])
	let warning
	if (clip.warns) {
		const [from, blow] = clip.warns
		const eye = eyeFor(sitter, clip, [from, blow - 0.001], subject.facing)
		sitter.draw(from, clip.id)
		const rest = shape(sitter.stage, eye)
		sitter.draw(blow - 0.001, clip.id)
		warning = changed(rest, shape(sitter.stage, eye))
		if (warning < WARNS)
			faults.push([
				'hardly warns',
				`${Math.round(100 * warning)}% of its outline has changed as the blow comes`,
			])
	}
	sitter.dispose()
	return { faults, most: Math.max(...moved) / tall, still, warning }
}
function height(stage) {
	let top = 0
	for (const mesh of parts(stage)) {
		const p = points(mesh, 60)
		for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i])
	}
	return top
}

function strip(subject, clip, take, path) {
	const sitter = sit(subject, take)
	const eye = eyeFor(
		sitter,
		clip,
		clip.warns ? [clip.warns[0], clip.warns[1] - 0.001] : [0],
		subject.facing,
	)
	const home = eye.position.clone()
	const n = 12
	const [w, h] = [n * SIDE, SIDE]
	const raw = Buffer.alloc(h * (w + 1), 235)
	for (let y = 0; y < h; y++) raw[y * (w + 1)] = 0
	const [from, to] = clip.warns ? [clip.warns[0] - 0.05, clip.warns[1] + 0.35] : [0, clip.end]
	for (let k = 0; k < n; k++) {
		sitter.draw(from + ((to - from) * k) / (n - 1), clip.id)
		const [body] = subject.follow ? parts(sitter.stage) : []
		const center = body && new THREE.Box3().setFromObject(body).getCenter(v.clone())
		if (center) eye.position.set(home.x + center.x, home.y, home.z + center.z)
		eye.updateMatrixWorld()
		const seen = shape(sitter.stage, eye)
		for (let i = 0; i < seen.length; i++)
			if (seen[i]) raw[Math.floor(i / SIDE) * (w + 1) + 1 + k * SIDE + (i % SIDE)] = 25
	}
	sitter.dispose()
	const chunk = (type, data) => {
		const b = Buffer.concat([Buffer.alloc(4), Buffer.from(type), data, Buffer.alloc(4)])
		b.writeUInt32BE(data.length, 0)
		b.writeUInt32BE(crc32(b.subarray(4, -4)), b.length - 4)
		return b
	}
	const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0])
	head.writeUInt32BE(w, 0)
	head.writeUInt32BE(h, 4)
	writeFileSync(
		path,
		Buffer.concat([
			Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
			chunk('IHDR', head),
			chunk('IDAT', deflateSync(raw)),
			chunk('IEND', Buffer.alloc(0)),
		]),
	)
}

const [who, what, take] = process.argv.slice(2)
if (who) {
	const subject = subjects.find((s) => s.id === who)
	if (!subject)
		throw new Error(
			`Nobody called '${who}' sits in Studio: ${subjects.map((s) => s.id).join(', ')}`,
		)
	mkdirSync('runs/motion', { recursive: true })
	for (const clip of subject.actions.filter((a) => !what || a.id === what)) {
		const { faults, most, still, warning } = judge(subject, clip, take)
		const path = `runs/motion/${[who, clip.id, take].filter(Boolean).join('-')}.png`
		strip(subject, clip, take, path)
		console.log(
			`${who} ${clip.id}: moves ${most.toFixed(2)} of its height in its quickest frame, stands still ${still.toFixed(2)} s at most${warning === undefined ? '' : `, warns with ${Math.round(100 * warning)}% of its outline`}. ${path}`,
		)
		for (const [fault, how] of faults) console.log(`  ${fault}: ${how}`)
	}
	process.exit()
}

const errors = []
const inStudio = [...new Bun.Glob('src/studio-units/**/*.js').scanSync()]
	.map((path) => readFileSync(path, 'utf8'))
	.join()
const met = new Set()
const report = (line, how) => {
	met.add(line)
	if (!known.has(line)) errors.push(`${line}: ${how}`)
}
const figures = ['src/core', 'src/modes/campaign'].flatMap((home) => [
	...new Bun.Glob(`${home}/creatures/*-figure.js`).scanSync(),
])
for (const path of figures) {
	const file = path.split('/').at(-1)
	if (!inStudio.includes(file))
		report(
			`${file} is not in Studio`,
			'give it a place in src/studio-units/subjects/, where it can be watched',
		)
}
for (const subject of subjects.filter((s) => s.group === 'world'))
	for (const clip of subject.actions)
		for (const [fault, how] of judge(subject, clip).faults)
			report(`${subject.id} ${clip.id} ${fault}`, how)
for (const line of known)
	if (!met.has(line))
		errors.push(`${line}: no longer. Delete the line from scripts/motion-faults.txt`)
console.warn = quiet
if (errors.length)
	console.error(
		`${errors.join('\n')}\nHow a creature should move: .agents/skills/creature/SKILL.md`,
	)
process.exit(errors.length ? 1 : 0)
