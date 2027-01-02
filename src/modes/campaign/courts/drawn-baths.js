import * as THREE from 'three'

// Draw the two transfers once, on wet clay. The mould's marks stop at each scale;
// the potter's much longer strokes carry right across the courses of the wall.
function transfer(height, draw) {
	const canvas = document.createElement('canvas')
	canvas.width = 1024
	canvas.height = height
	const c = canvas.getContext('2d')
	let seed = 193
	const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
	// Print the very same marks on both sides of the seam.
	function repeat(x, y, paint, start = seed) {
		for (const offset of [0, x < 512 ? 1024 : -1024]) {
			seed = start
			c.save()
			c.translate(x + offset, y)
			paint()
			c.restore()
		}
	}
	function stroke(color, width, opacity = 1) {
		c.strokeStyle = color
		c.lineWidth = width
		c.globalAlpha = opacity
		c.stroke()
	}
	draw(c, roll, repeat, stroke)
	const t = new THREE.CanvasTexture(canvas)
	t.wrapS = t.wrapT = THREE.RepeatWrapping
	t.colorSpace = THREE.SRGBColorSpace
	t.anisotropy = 4
	return t
}

function scales(c, roll, repeat, stroke) {
	// Overlap a row at either end. The next row covers the straight ends of the last.
	for (let row = 0; row <= 9; row++) {
		for (let i = 0; i < 4; i++) {
			repeat(
				i * 256 + (row % 2) * 128,
				row * 128,
				() => {
					c.translate(roll() * 6 - 3, roll() * 9 - 5)
					c.beginPath()
					c.arc(0, 0, 143, Math.PI, 2 * Math.PI)
					c.lineTo(143, 106)
					c.lineTo(-143, 106)
					c.closePath()
					c.globalAlpha = 1
					c.fillStyle = ['#efd3b2', '#f7dab7', '#f3d9bb', '#edccac'][Math.floor(4 * roll())]
					c.fill()
					stroke('#a87760', 5, 0.54)
					c.clip()
					for (let j = 0; j < 80; j++) {
						const r = roll() * 125 + 8
						const a = Math.PI * (1 + roll())
						c.beginPath()
						c.arc(0, roll() * 6, r, a, a + 0.2 + roll() * 1.1)
						stroke(j % 3 ? '#fff6db' : '#c67c60', 1 + roll() ** 3 * 18, 0.18)
					}
					c.beginPath()
					c.arc(0, 0, 137, Math.PI, 2 * Math.PI)
					stroke('#fff7d7', 6, 0.47)
				},
				171 * i + (row % 8) * 907,
			)
		}
	}
}

function waves(c, roll, repeat, stroke) {
	c.fillStyle = '#edd0b8'
	c.fillRect(0, 0, 1024, 512)
	for (let i = 0; i < 400; i++) {
		repeat(roll() * 1024, roll() * 512 - 133, () => {
			const slant = 45 + roll() * 50
			const color = ['#fff8d8', '#eda87a', '#986b96', '#fff4dd'][i % 4]
			for (let j = 0; j < 9; j++) {
				const x = roll() * 37
				c.beginPath()
				c.moveTo(x, -roll() * 25)
				c.quadraticCurveTo(x - slant * 0.6, 58, x - slant, 119 + roll() * 60)
				stroke(color, j ? 1 + roll() * 4 : 45, 0.24)
			}
		})
	}
	// The ivory slip is combed through the blue before firing.
	c.globalAlpha = 1
	c.fillStyle = '#356479'
	c.fillRect(0, 404, 1024, 108)
	for (let i = 0; i < 4; i++) {
		repeat(i * 256, 410, () => {
			c.scale(1, 0.68 + 0.46 * roll())
			c.beginPath()
			c.moveTo(-20, 54)
			c.bezierCurveTo(63, 39, 81, -124, 189, -101)
			c.bezierCurveTo(246, -87, 206, -12, 176, -52)
			c.bezierCurveTo(145, -87, 116, 35, 245, 12)
			c.lineTo(265, 72)
			c.lineTo(-20, 72)
			c.fillStyle = '#46959a'
			c.fill()
			stroke('#37637e', 7)
			for (let j = 0; j < 35; j++) {
				const d = roll() ** 2 * 49
				c.beginPath()
				c.moveTo(roll() * 44, 44 + d * 0.5)
				c.bezierCurveTo(85 + d, 23, 88 + d, -122 + d, 183, -97 + d)
				stroke(j % 3 ? '#d2f3dd' : '#3a6289', 1 + roll() * 7, 0.58)
			}
			c.beginPath()
			c.moveTo(103, -65)
			c.bezierCurveTo(196, -160, 251, -60, 193, -51)
			c.bezierCurveTo(163, -47, 171, -84, 191, -70)
			stroke('#fff4d7', 10)
			for (let j = 0; j < 11; j++) {
				c.beginPath()
				c.arc(95 + roll() * 125, -112 - roll() * 30, 1 + roll() * 4, 0, 2 * Math.PI)
				c.fillStyle = '#fff5dd'
				c.fill()
			}
		})
	}
	c.fillStyle = '#315172'
	c.fillRect(0, 463, 1024, 49)
	c.fillStyle = '#96cec1'
	c.fillRect(0, 470, 1024, 6)
}

// Follow the local coordinates of the island even when a Challenge moves it to the origin.
const paint = /* glsl */ `
	vec2 drag = .018 * (vec2(tuft, fleck) - .5) + .038 * (vec2(bed, drip) - .5);
	vec3 flags = texture2D(shells, (p.xz + drag) / 5.1).rgb;
	vec2 uv = vec2((p.x + p.z)/6.6, p.y/3.2) + drag * .24;
	// High above the frieze, only the bare plaster with its long rake marks.
	if (uv.y > .72) uv.y = .72 + .24 * sin(4.17 * (uv.y - .72));
	vec3 mural = texture2D(breakers, uv).rgb;
	float tooth = (pore - .5) * .72 + (fleck - .5) * .22;
	if (lipHeight < -1.5) {
		vec3 floorLight = mix(vec3(.29,.26,.39), vec3(1.14,1.,.89), direct);
		col = flags * floorLight * (1. + tooth * .3);
	} else if (p.y > 0.) {
		float wash = smoothstep(.08, .58, light + tooth * .37) * direct;
		vec3 ink = mix(vec3(.16,.18,.32), vec3(1.08,.91,.86), .24 * sunlight + .76 * wash);
		vec3 pigment = mural * ink * (1. + tooth);
		if (glazed) pigment *= vec3(.36,.86,.98);
		pigment += vec3(.04,.023,.07) * (1. - wash);
		pigment += vec3(.44,.39,.28) * rim * smoothstep(.3,.7,tips) * sunlight;
		col = mix(col, pigment, .87 * (1. - up));
	}
`

export function drawnBaths(own) {
	const shells = own(transfer(1024, scales))
	const breakers = own(transfer(512, waves))
	breakers.wrapT = THREE.ClampToEdgeWrapping
	return {
		uniforms: { shells: { value: shells }, breakers: { value: breakers } },
		declarations: 'uniform sampler2D shells, breakers;\n',
		paint,
	}
}

// The wave stops below the tall lagoon arch. Leave the towers in plain slip.
export function kilnWaterline(baths) {
	return {
		...baths,
		paint: /* glsl */ `
			vec3 plaster = col;
			${baths.paint}
			col = mix(col, plaster, smoothstep(1.58, 2.14, p.y));
		`,
	}
}

// On Loggia's dry walk only the feet were dipped, just to jaw height.
export function loggiaFoot(baths) {
	return {
		...baths,
		paint: /* glsl */ `
			vec3 plaster = col;
			${baths.paint}
			float dipped = 1. - smoothstep(.83, .91, p.y + .05 * drip);
			col = mix(plaster, col, lipHeight < -1.5 ? 0. : dipped);
		`,
	}
}
