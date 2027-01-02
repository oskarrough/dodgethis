import * as THREE from 'three'
import { makeStyleMaterial, styleId } from '../../../core/stylepass.js'

// Glaze on both faces. The long plume, the bill and the breast each come away in one piece.
const tiles = [
	[
		[106, 72],
		[80, 61],
		[91, 49],
		[72, 38],
		[93, 24],
		[63, 7],
		[37, 5],
		[6, 14],
		[38, 16],
		[57, 26],
		[28, 22],
		[7, 29],
		[0, 42],
		[30, 35],
		[49, 40],
		[19, 50],
		[8, 68],
		[33, 57],
		[56, 56],
		[39, 67],
		[27, 87],
		[33, 102],
		[61, 86],
		[78, 88],
	],
	[
		[106, 72],
		[80, 61],
		[91, 49],
		[72, 38],
		[93, 24],
		[112, 23],
		[131, 32],
		[199, 1],
		[190, 18],
		[141, 58],
		[127, 71],
		[133, 93],
		[110, 105],
		[114, 86],
		[94, 89],
	],
	[
		[33, 102],
		[61, 86],
		[78, 88],
		[106, 72],
		[94, 89],
		[114, 86],
		[110, 105],
		[133, 93],
		[166, 112],
		[183, 137],
		[178, 160],
		[150, 182],
		[52, 182],
		[13, 158],
		[1, 130],
		[6, 109],
	],
]
const paint = [
	[
		'ink',
		'M113 43 Q58 -11 14 13 Q48 8 77 39 Q24 12 6 39 Q47 25 76 52 Q31 38 14 64 Q54 45 76 68 Q48 57 32 91 Q68 66 109 64Z',
	],
	[
		'seaTeal',
		'M42 13 Q66 14 92 38 Q61 18 42 13 M26 31 Q54 29 78 46 Q50 34 26 31 M35 51 Q60 44 75 58Z',
	],
	[
		'ink',
		'M79 87 Q69 69 83 48 Q97 14 132 38 L193 7 L137 56 L122 65 Q126 97 153 111 Q196 146 141 180 H58 Q5 154 12 113 Q59 108 79 87Z',
	],
	[
		'cream',
		'M85 89 Q73 75 90 45 Q105 24 131 42 L134 54 L116 63 Q120 97 149 113 Q186 146 139 175 H88 L59 121Z',
	],
	['portalSpicy', 'M126 42 L193 7 L135 53 L116 57Z'],
	['ink', 'M119 54 L173 21 L134 48Z M77 53 Q97 28 126 41 Q105 43 94 58Z'],
	['ink', 'M100 48 A10 10 0 1 0 120 48 A10 10 0 1 0 100 48'],
	['portalSpicy', 'M103 48 A7 7 0 1 0 117 48 A7 7 0 1 0 103 48'],
	['ink', 'M110 46 A3 3 0 1 0 116 46 A3 3 0 1 0 110 46 M86 39 L121 38 L99 45Z'],
	['seaTeal', 'M92 66 Q88 98 133 119 Q83 112 74 152 L22 120 Q83 115 92 66'],
	['ink', 'M10 116 Q85 128 105 85 Q119 144 77 174 Q16 167 10 116'],
	[
		'seaTeal',
		'M15 121 Q79 131 101 99 Q96 135 15 121 M24 133 Q91 142 104 113 Q92 150 24 133 M37 147 Q89 152 101 133 Q84 161 37 147 M53 159 L94 153 Q75 169 53 159',
	],
	['portalSpicy', 'M118 131 L131 144 L118 157 L105 144Z'],
	['cream', 'M118 138 L124 144 L118 150 L112 144Z'],
]

function glaze() {
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = 600
	const ctx = canvas.getContext('2d')
	ctx.scale(3, 3)
	ctx.fillStyle = 'white'
	ctx.fillRect(0, 0, 200, 200)
	const masks = { ink: '#000', cream: '#fff', seaTeal: '#0f0', portalSpicy: '#f00' }
	for (const [role, path] of paint) {
		ctx.fillStyle = masks[role]
		ctx.fill(new Path2D(path))
	}
	const map = new THREE.CanvasTexture(canvas)
	const material = makeStyleMaterial('cream', {
		print: {
			uniforms: { picture: { value: map } },
			glsl: /* glsl */ `
			uniform sampler2D picture;
			float printId(vec2 uv) {
				vec3 c=texture2D(picture,uv).rgb;
				if(c.b>.5) return ${styleId('cream')}.0;
				if(c.r>.5) return ${styleId('portalSpicy')}.0;
				if(c.g>.5) return ${styleId('seaTeal')}.0;
				return ${styleId('ink')}.0;
			}`,
		},
	})
	material.addEventListener('dispose', () => map.dispose())
	return material
}

export function heronPortrait(tall) {
	const root = new THREE.Group()
	const face = glaze(),
		edge = makeStyleMaterial('terracotta')
	const width = tall ? 1.83 : 2.34,
		height = tall ? 2.45 : 1.96
	const pieces = tiles.map((points, i) => {
		const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x / 200, 1 - y / 200)))
		const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false })
		const cx = [0.29, 0.62, 0.48][i],
			cy = [0.73, 0.74, 0.34][i]
		geometry.translate(-cx, -cy, -0.06).scale(width, height, 1)
		const mesh = new THREE.Mesh(geometry, [face, edge])
		mesh.rotation.order = 'YXZ'
		root.add(mesh)
		return { mesh, x: (cx - 0.5) * width, y: cy * height }
	})
	const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.69, height * 0.1, 8), edge)
	foot.position.y = height * 0.05
	root.add(foot)
	return {
		root,
		draw(cracked, k) {
			pieces.forEach(({ mesh, x, y }, i) => {
				const side = i === 0 ? -1 : i === 1 ? 1 : 0
				mesh.rotation.x = ((i === 2 ? 1 : -1) * k * Math.PI) / 2
				mesh.rotation.y = 0.4 * side * k
				mesh.position.set(
					x + side * (k * 0.5 + (cracked ? 0.025 : 0)),
					y * (1 - k) + 0.075 * k + 0.26 * Math.sin(Math.PI * k),
					k * (i === 2 ? -0.83 : 0.86),
				)
			})
		},
		dispose() {
			for (const mesh of root.children) mesh.geometry.dispose()
			edge.dispose()
			face.dispose()
		},
	}
}
