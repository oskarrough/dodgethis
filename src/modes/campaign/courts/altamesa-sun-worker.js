import { crayonBox } from '../../../core/crayon.js'

// Unfold the north and east walls onto one sheet at 128 dots to the metre. The
// centre of the carving is just below the floor, six metres past the fold.
function drawSun() {
	const { mark, rnd, pick, stroke, arc } = crayonBox(73)
	const canvas = new OffscreenCanvas(1984, 1024)
	const ctx = canvas.getContext('2d', { willReadFrequently: true })
	const sheet = { ctx }
	const x = 1312,
		y = 704,
		radius = 635
	const drag = (points, c, w, press = 2, a = 1, hairs = 1) =>
		mark(sheet, points, { c, w, press, a, hairs, wob: 2 })

	// Rub the side of the stick across the red ground, then scratch through it.
	ctx.fillStyle = '#8d372c'
	ctx.save()
	ctx.beginPath()
	ctx.rect(0, 0, canvas.width, y)
	ctx.clip()
	ctx.fillRect(0, 0, canvas.width, y)
	ctx.fillStyle = '#762a2a'
	ctx.beginPath()
	ctx.arc(x, y, radius * 0.9, -Math.PI, 0)
	ctx.fill()
	for (let i = 0; i < 2450; i++) {
		const u = rnd(-80, canvas.width),
			v = rnd(0, y + 100)
		const pull = stroke(u, v, u + rnd(38, 94), v - rnd(45, 80), rnd(-0.17, 0.08))
		drag(
			pull,
			pick(['navy', 'vermilion', 'coral', 'vermilion', 'vermilion']),
			rnd(3, 10),
			2,
			rnd(0.18, 0.54),
			3,
		)
	}

	// Work round each groove in short overlapping pulls. Whoever drew the
	// last pale line carried it up over the picture on the other wall.
	function band(r, width, colour) {
		for (let a = -Math.PI; a < 0; a += 0.24) {
			const b = a + rnd(0.33, 0.54)
			drag(arc(x, y, r, r, a, b), colour, width, 2, 0.84, 5)
			drag(arc(x, y, r + 5, r + 2, a, b), colour, width * 0.44, 2, 0.8, 3)
		}
	}
	for (const [u, v] of [
		[529, 538],
		[1851, 330],
		[631, 140],
		[1788, 159],
		[1922, 88],
		[576, 390],
		[218, 643],
	]) {
		for (let k = 0; k < 15; k++) {
			const sx = u + rnd(-64, 32),
				sy = v + rnd(-3, 55)
			drag(
				stroke(sx, sy, sx + rnd(50, 165), sy - rnd(20, 64), -0.075),
				k % 4 ? 'vermilion' : 'apricot',
				rnd(4, 12),
				2,
				0.58,
				3,
			)
		}
	}
	band(radius * 0.345, 18, 'apricot')
	band(radius * 0.665, 17, 'peach')
	band(radius * 0.953, 23, 'apricot')
	const sweep = [
		[0, 152],
		[125, 62],
		[420, 54],
		[544, 94],
		[724, 150],
		[1060, 57],
		[1380, 42],
		[1680, 125],
		[1910, 235],
		[1990, 320],
	]
	drag(sweep, 'peach', 21, 2, 0.92, 7)
	drag(sweep, 'paleyellow', 6, 2, 0.9, 3)
	drag(stroke(20, 677, 570, 614, 0.024), 'apricot', 25, 2, 0.91, 9)

	// Follow the thirteen carved rays with the point, changing the slant of
	// the hatching at each turn. The wax wanders a little outside the edges.
	function hatch(outline, short, angle) {
		ctx.beginPath()
		for (const [u, v] of outline) ctx.lineTo(u, v)
		ctx.closePath()
		ctx.fillStyle = short ? '#d95920' : '#e48830'
		ctx.globalAlpha = 0.8
		ctx.fill()
		ctx.save()
		ctx.clip()
		const sticks = short
			? ['coral', 'vermilion', 'apricot']
			: ['cream', 'apricot', 'gold', 'paleyellow']
		ctx.rotate(angle)
		const h = short ? 94 : 190
		for (let i = -h; i < h; i += rnd(2, 5)) {
			const line = stroke(-h, i, h, i + rnd(-18, 18), rnd(-0.11, 0.04))
			drag(line, pick(sticks), rnd(2, 8), 2, 0.97, 3)
		}
		ctx.restore()
		drag([...outline, outline[0]], short ? 'coral' : 'peach', 10, 2, 1, 5)
	}
	ctx.translate(x, y)
	for (let i = 0; i <= 12; i++) {
		ctx.save()
		ctx.rotate(((i - 6) * Math.PI) / 12)
		const short = i % 2
		ctx.translate(0, short ? -474 : -389)
		hatch(
			short
				? [
						[0, 82],
						[-32, -34],
						[0, -90],
						[32, -34],
					]
				: [
						[0, 148],
						[-60, -75],
						[0, -183],
						[60, -75],
					],
			short,
			i < 3 || i > 7 ? -1.45 : -0.85,
		)
		ctx.restore()
	}
	hatch(arc(0, 0, radius * 0.29, radius * 0.29, -Math.PI, 0, 42), false, -0.65)
	// Fine curls where the sharp edge caught between the broad strokes.
	for (let i = 0; i < 250; i++) {
		const u = rnd(-800, 640),
			v = rnd(-650, 0)
		const line = stroke(u, v, u + rnd(23, 102), v - rnd(24, 80), -0.09)
		drag(line, pick(['peach', 'vermilion', 'apricot']), rnd(1, 2.4), 2, 0.53)
	}
	ctx.restore()

	// Unroll the upper flight, risers and all, below the wall. The two margins
	// wander in and out of the steps, with a few long slivers caught in the wax.
	ctx.translate(0, 864)
	for (const side of [-1, 1]) {
		ctx.save()
		ctx.scale(1, side)
		const line = [
			[18, 123],
			[138, 70],
			[286, 97],
			[500, 140],
			[685, 66],
			[865, 107],
			[990, 117],
			[1030, 88],
		]
		if (side < 0) line.reverse().forEach((p) => (p[0] = 1048 - p[0]))
		drag(line, 'vermilion', 66, 3, 1, 14)
		drag(line, 'apricot', 38, 3, 1, 9)
		drag(line, 'paleyellow', 9, 3, 1, 3)
		drag(
			line.map(([u, v]) => [u, v - 40]),
			'peach',
			5,
			2,
			1,
			2,
		)
		for (const u of side > 0 ? [240, 785] : [432]) {
			ctx.save()
			ctx.translate(u, 91)
			ctx.rotate(1.37)
			hatch(
				[
					[0, 134],
					[-32, -40],
					[0, -89],
					[29, -40],
				],
				false,
				-0.84,
			)
			ctx.restore()
		}
		ctx.restore()
	}
	return canvas.transferToImageBitmap()
}

const drawing = drawSun()
self.postMessage(drawing, [drawing])
self.close()
